const pool = require('../../config/database')
const asyncHandler = require('../../middleware/async-handler')
const { ok } = require('../../utils/api-response')

// ── SUBMIT GIFTING ENQUIRY ────────────────────────────────────
const submitEnquiry = asyncHandler(async (req, res) => {
  const { occasion, budget, message } = req.body

  const result = await pool.query(
    'INSERT INTO gifting_enquiries (user_id, occasion, budget, message) VALUES ($1, $2, $3, $4) RETURNING *',
    [req.user.id, occasion, budget, message || null]
  )
  ok(res, result.rows[0], 201)
})

// ── GET MY ENQUIRIES ──────────────────────────────────────────
const getMyEnquiries = asyncHandler(async (req, res) => {
  const result = await pool.query(
    'SELECT * FROM gifting_enquiries WHERE user_id = $1 ORDER BY created_at DESC',
    [req.user.id]
  )
  ok(res, result.rows)
})

module.exports = { submitEnquiry, getMyEnquiries }
