const pool = require('../../config/database')
const bcrypt = require('bcryptjs')
const jwt = require('jsonwebtoken')
const crypto = require('crypto')
const { OAuth2Client } = require('google-auth-library')
const asyncHandler = require('../../middleware/async-handler')
const { ok, fail } = require('../../utils/api-response')
const {queuePasswordReset}=require('../notifications/notification.service')
const {normalizePhone}=require('../notifications/provider')
const {transaction}=require('../../config/transaction')

const googleClient = new OAuth2Client(process.env.GOOGLE_CLIENT_ID)

// ── Generate JWT ──────────────────────────────────────────────
const generateToken = (id, sessionVersion=0) =>
  jwt.sign({ id, sv:sessionVersion }, process.env.JWT_SECRET, { expiresIn: '7d' })

const publicUser = (user) => ({
  id: user.id,
  name: user.name,
  phone: user.phone,
  email: user.email,
  role: user.role || 'customer',
})

// ── REGISTER ─────────────────────────────────────────────────
const register = asyncHandler(async (req, res) => {
  const { name, password } = req.body
  const canonical=normalizePhone(req.body.phone)
  if(!canonical)return fail(res,400,'Enter a valid Indian mobile number')
  const phone=canonical.slice(2)

  const exists = await pool.query('SELECT id FROM users WHERE phone=ANY($1::text[]) OR verified_phone=$2',[[phone,canonical,'+'+canonical],canonical])
  if (exists.rows.length > 0) {
    return fail(res, 400, 'Phone already registered')
  }

  const hashed = await bcrypt.hash(password, 10)

  const result = await pool.query(
    'INSERT INTO users (name, phone, password) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING RETURNING id, name, phone, email, role, session_version',
    [name, phone, hashed]
  )

  const user = result.rows[0]
  if(!user)return fail(res,400,'Phone already registered')

  ok(res, { ...publicUser(user), token: generateToken(user.id,user.session_version) }, 201)
})

// ── LOGIN ─────────────────────────────────────────────────────
const login = asyncHandler(async (req, res) => {
  const { phone, password } = req.body

  const canonical=normalizePhone(phone)
  const candidates=canonical?[phone,canonical.slice(2),canonical,'+'+canonical]:[phone]
  const result = await pool.query('SELECT * FROM users WHERE phone=ANY($1::text[])',[candidates])

  if (result.rows.length !== 1) {
    return fail(res, 401, 'Invalid phone or password')
  }

  const user = result.rows[0]

  // Google-only accounts have no password set.
  if (!user.password) {
    return fail(res, 401, 'This account uses Google Sign-In. Please continue with Google.')
  }

  const match = await bcrypt.compare(password, user.password)
  if (!match) {
    return fail(res, 401, 'Invalid phone or password')
  }

  ok(res, { ...publicUser(user), token: generateToken(user.id,user.session_version) })
})

// ── GOOGLE SIGN-IN ─────────────────────────────────────────────
// Frontend sends the ID token (credential) it got from Google Identity
// Services. We verify it server-side against our Client ID, then
// find-or-create the matching user and issue our own JWT — Google is
// only used to prove identity, our app's session is still our own JWT.
const googleAuth = asyncHandler(async (req, res) => {
  const { credential } = req.body
  if(!process.env.GOOGLE_CLIENT_ID)return fail(res,503,'Google sign-in is unavailable')

  let payload
  try {
    const ticket = await googleClient.verifyIdToken({
      idToken: credential,
      audience: process.env.GOOGLE_CLIENT_ID,
    })
    payload = ticket.getPayload()
  } catch (err) {
    return fail(res, 401, 'Invalid Google credential')
  }

  const { sub: googleId, email, name } = payload
  const verifiedEmail = payload.email_verified === true ? email : null

  if (!googleId) return fail(res,401,'Invalid Google credential')
  // Only a verified provider subject identifies an already linked account.
  // A matching email alone is insufficient to take control of another account.
  const user = await transaction(async client => {
    await client.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))',['google:'+googleId])
    const existing=(await client.query('SELECT * FROM users WHERE google_id=$1',[googleId])).rows[0]
    if(existing)return existing
    if(verifiedEmail){
      await client.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))',['google-email:'+verifiedEmail.toLowerCase()])
      const collision=await client.query('SELECT id FROM users WHERE lower(email)=lower($1)',[verifiedEmail])
      if(collision.rows.length)return null
    }
    return (await client.query(
      'INSERT INTO users(name,email,google_id) VALUES ($1,$2,$3) ON CONFLICT DO NOTHING RETURNING *',
      [String(name||'GreeLooker User').slice(0,100),verifiedEmail||null,googleId]
    )).rows[0]||null
  })
  if(!user)return fail(res,409,'An account with this email already exists. Sign in using your existing method.')
  ok(res, { ...publicUser(user), token: generateToken(user.id,user.session_version) })
})

// ── FORGOT PASSWORD ────────────────────────────────────────────
const forgotPassword = asyncHandler(async (req, res) => {
  const {phone}=req.body
  const message='If that phone number is registered, reset instructions will be sent when delivery is available.'
  if(await queuePasswordReset(phone))return ok(res,{message})
  // The provider can be disabled in local development. Only that explicit
  // environment can return a development reset link.
  if(process.env.NODE_ENV!=='development')return ok(res,{message})
  const {rows}=await pool.query('SELECT id FROM users WHERE phone = $1',[phone])
  if(!rows.length)return ok(res,{message})
  const rawToken=crypto.randomBytes(32).toString('hex')
  const hashedToken=crypto.createHash('sha256').update(rawToken).digest('hex')
  const expires=new Date(Date.now()+15*60_000)
  await pool.query('UPDATE users SET password_reset_token = $1, password_reset_expires = $2 WHERE id = $3',[hashedToken,expires,rows[0].id])
  const origin=process.env.CORS_ORIGIN?.split(',')[0].trim()||'http://localhost:5173'
  ok(res,{message,devResetLink:origin+'/reset-password?token='+rawToken})
})

// ── RESET PASSWORD ────────────────────────────────────────────
const resetPassword = asyncHandler(async (req, res) => {
  const { token, password } = req.body

  const hashedToken = crypto.createHash('sha256').update(token).digest('hex')

  const result = await pool.query(
    'SELECT id FROM users WHERE password_reset_token = $1 AND password_reset_expires > now()',
    [hashedToken]
  )

  if (result.rows.length === 0) {
    return fail(res, 400, 'Reset link is invalid or has expired')
  }

  const hashed = await bcrypt.hash(password, 10)

  const changed=await pool.query(
    'UPDATE users SET password=$1,password_reset_token=NULL,password_reset_expires=NULL,session_version=session_version+1 WHERE id=$2 AND password_reset_token=$3 AND password_reset_expires>now()',
    [hashed,result.rows[0].id,hashedToken]
  )
  if(!changed.rowCount)return fail(res,400,'Reset link is invalid or has expired')
  ok(res, { message: 'Password updated. You can now log in.' })
})

// ── ME (get logged in user) ───────────────────────────────────
const getMe = asyncHandler(async (req, res) => {
  const result = await pool.query(
    'SELECT id, name, phone, email, role, created_at FROM users WHERE id = $1',
    [req.user.id]
  )

  if (result.rows.length === 0) {
    return fail(res, 404, 'User not found')
  }

  ok(res, result.rows[0])
})

module.exports = { register, login, googleAuth, forgotPassword, resetPassword, getMe }
