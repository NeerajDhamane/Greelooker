const pool = require('../../config/database')
const bcrypt = require('bcryptjs')
const jwt = require('jsonwebtoken')
const crypto = require('crypto')
const { OAuth2Client } = require('google-auth-library')
const asyncHandler = require('../../middleware/async-handler')
const { ok, fail } = require('../../utils/api-response')

const googleClient = new OAuth2Client(process.env.GOOGLE_CLIENT_ID)

// ── Generate JWT ──────────────────────────────────────────────
const generateToken = (id) =>
  jwt.sign({ id }, process.env.JWT_SECRET, { expiresIn: '7d' })

const publicUser = (user) => ({
  id: user.id,
  name: user.name,
  phone: user.phone,
  email: user.email,
})

// ── REGISTER ─────────────────────────────────────────────────
const register = asyncHandler(async (req, res) => {
  const { name, phone, password } = req.body

  const exists = await pool.query('SELECT id FROM users WHERE phone = $1', [phone])
  if (exists.rows.length > 0) {
    return fail(res, 400, 'Phone already registered')
  }

  const hashed = await bcrypt.hash(password, 10)

  const result = await pool.query(
    'INSERT INTO users (name, phone, password) VALUES ($1, $2, $3) RETURNING id, name, phone, email',
    [name, phone, hashed]
  )

  const user = result.rows[0]

  ok(res, { ...publicUser(user), token: generateToken(user.id) }, 201)
})

// ── LOGIN ─────────────────────────────────────────────────────
const login = asyncHandler(async (req, res) => {
  const { phone, password } = req.body

  const result = await pool.query('SELECT * FROM users WHERE phone = $1', [phone])

  if (result.rows.length === 0) {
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

  ok(res, { ...publicUser(user), token: generateToken(user.id) })
})

// ── GOOGLE SIGN-IN ─────────────────────────────────────────────
// Frontend sends the ID token (credential) it got from Google Identity
// Services. We verify it server-side against our Client ID, then
// find-or-create the matching user and issue our own JWT — Google is
// only used to prove identity, our app's session is still our own JWT.
const googleAuth = asyncHandler(async (req, res) => {
  const { credential } = req.body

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

  // 1. Already linked to this Google account?
  let result = await pool.query('SELECT * FROM users WHERE google_id = $1', [googleId])

  // 2. Existing account with the same email (password-based) — link it.
  if (result.rows.length === 0 && email) {
    result = await pool.query('SELECT * FROM users WHERE email = $1', [email])
    if (result.rows.length > 0) {
      result = await pool.query(
        'UPDATE users SET google_id = $1 WHERE id = $2 RETURNING *',
        [googleId, result.rows[0].id]
      )
    }
  }

  // 3. Brand new user.
  if (result.rows.length === 0) {
    result = await pool.query(
      `INSERT INTO users (name, email, google_id)
       VALUES ($1, $2, $3) RETURNING *`,
      [name || 'GreeLooker User', email || null, googleId]
    )
  }

  const user = result.rows[0]
  ok(res, { ...publicUser(user), token: generateToken(user.id) })
})

// ── FORGOT PASSWORD ────────────────────────────────────────────
// NOTE: this app has no SMS/email provider configured yet. The reset
// token is generated and stored exactly as it would be in a real flow,
// but "delivery" is a console.log stand-in for now, plus the raw link is
// returned directly in the response — ONLY outside production — so the
// flow is fully testable locally. Swap the block marked below for a
// real provider (Twilio/SendGrid/etc.) when one is available.
const forgotPassword = asyncHandler(async (req, res) => {
  const { phone } = req.body

  const result = await pool.query('SELECT id FROM users WHERE phone = $1', [phone])

  // Always respond with the same generic message whether or not the
  // phone exists, so this endpoint can't be used to enumerate accounts.
  const genericMessage = 'If that phone number is registered, a reset link has been generated.'

  if (result.rows.length === 0) {
    return ok(res, { message: genericMessage })
  }

  const userId = result.rows[0].id

  const rawToken = crypto.randomBytes(32).toString('hex')
  const hashedToken = crypto.createHash('sha256').update(rawToken).digest('hex')
  const expires = new Date(Date.now() + 15 * 60 * 1000) // 15 minutes

  await pool.query(
    'UPDATE users SET password_reset_token = $1, password_reset_expires = $2 WHERE id = $3',
    [hashedToken, expires, userId]
  )

  // ── Stand-in for a real SMS/email provider ──
  const resetLink = `${process.env.CORS_ORIGIN?.split(',')[0] || 'http://localhost:5173'}/reset-password?token=${rawToken}`
  console.log(`[password reset] link for user ${userId}: ${resetLink}`)
  // ── end stand-in ──

  const responseData = { message: genericMessage }
  if (process.env.NODE_ENV !== 'production') {
    responseData.devResetLink = resetLink // remove once a real provider sends this instead
  }

  ok(res, responseData)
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

  await pool.query(
    'UPDATE users SET password = $1, password_reset_token = NULL, password_reset_expires = NULL WHERE id = $2',
    [hashed, result.rows[0].id]
  )

  ok(res, { message: 'Password updated. You can now log in.' })
})

// ── ME (get logged in user) ───────────────────────────────────
const getMe = asyncHandler(async (req, res) => {
  const result = await pool.query(
    'SELECT id, name, phone, email, created_at FROM users WHERE id = $1',
    [req.user.id]
  )

  if (result.rows.length === 0) {
    return fail(res, 404, 'User not found')
  }

  ok(res, result.rows[0])
})

module.exports = { register, login, googleAuth, forgotPassword, resetPassword, getMe }
