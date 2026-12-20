const pool = require('../../config/database')
const asyncHandler = require('../../middleware/async-handler')
const { ok } = require('../../utils/api-response')

// ── CREATE ORDER ──────────────────────────────────────────────
// Body is already validated by validateBody(createOrderSchema) — total
// uses z.number().min(0), so a free (total: 0) order is accepted (Bug #19).
const createOrder = asyncHandler(async (req, res) => {
  const { items, total, type } = req.body

  const result = await pool.query(
    'INSERT INTO orders (user_id, items, total, type) VALUES ($1, $2, $3, $4) RETURNING *',
    [req.user.id, JSON.stringify(items), total, type]
  )
  ok(res, result.rows[0], 201)
})

// ── GET MY ORDERS ─────────────────────────────────────────────
const getMyOrders = asyncHandler(async (req, res) => {
  const result = await pool.query(
    'SELECT * FROM orders WHERE user_id = $1 ORDER BY created_at DESC',
    [req.user.id]
  )
  ok(res, result.rows)
})

module.exports = { createOrder, getMyOrders }
