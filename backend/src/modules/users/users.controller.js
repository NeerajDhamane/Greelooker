const pool = require('../../config/database')
const asyncHandler = require('../../middleware/async-handler')
const { ok, fail } = require('../../utils/api-response')
const {normalizePhone}=require('../notifications/provider')

// ── GET PROFILE ───────────────────────────────────────────────
const getProfile = asyncHandler(async (req, res) => {
  const result = await pool.query(
    'SELECT id, name, phone, created_at FROM users WHERE id = $1',
    [req.user.id]
  )
  if (result.rows.length === 0) {
    return fail(res, 404, 'User not found')
  }
  ok(res, result.rows[0])
})

// ── UPDATE PROFILE ────────────────────────────────────────────
const updateProfile = asyncHandler(async (req, res) => {
  const {name,phone}=req.body
  const current=(await pool.query('SELECT phone FROM users WHERE id=$1',[req.user.id])).rows[0]
  if(!current)return fail(res,404,'User not found')
  if(phone!==undefined&&phone!==current.phone) {
    const normalized=normalizePhone(phone)
    if(!normalized||normalized!==normalizePhone(current.phone))return fail(res,409,'Verify your new mobile number in notification settings before changing it')
  }
  const result=await pool.query('UPDATE users SET name=$1 WHERE id=$2 RETURNING id,name,phone,email,role',[name,req.user.id])
  ok(res, result.rows[0])
})

const {logCare,getCareTasks,getCareLog}=require('../care/care.controller')
module.exports = { getProfile, updateProfile, logCare, getCareLog, getCareTasks }
