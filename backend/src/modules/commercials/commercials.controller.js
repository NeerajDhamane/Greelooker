const pool = require('../../config/database')
const asyncHandler = require('../../middleware/async-handler')
const { ok } = require('../../utils/api-response')

// Public endpoint — the Commercials page is not behind a login wall, so
// req.user may be undefined; user_id is nullable in the schema for
// exactly this reason.
const submitQuote = asyncHandler(async (req, res) => {
  const { contactName, businessName, segment, spaceSizeSqft, city, phone, message } = req.body

  const result = await pool.query(
    `INSERT INTO commercial_enquiries
       (user_id, contact_name, business_name, segment, space_size_sqft, city, phone, message)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING *`,
    [req.user?.id || null, contactName, businessName || null, segment, spaceSizeSqft || null, city || null, phone, message || null]
  )

  ok(res, result.rows[0], 201)
})

module.exports = { submitQuote }
