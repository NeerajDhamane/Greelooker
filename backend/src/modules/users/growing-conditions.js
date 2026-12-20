const pool = require('../../config/database')
const asyncHandler = require('../../middleware/async-handler')
const { ok } = require('../../utils/api-response')
const { recommendSchema } = require('../recommendations/recommendations.validators')

const growingConditionsSchema = recommendSchema.partial()
const getGrowingConditions = asyncHandler(async (req, res) => {
  const { rows } = await pool.query('SELECT growing_conditions FROM user_profile WHERE user_id = $1', [req.user.id])
  ok(res, rows[0]?.growing_conditions ?? {})
})
const updateGrowingConditions = asyncHandler(async (req, res) => {
  const { rows } = await pool.query(`INSERT INTO user_profile (user_id, growing_conditions) VALUES ($1,$2)
    ON CONFLICT (user_id) DO UPDATE SET growing_conditions = EXCLUDED.growing_conditions, updated_at = now()
    RETURNING growing_conditions`, [req.user.id, JSON.stringify(req.body)])
  ok(res, rows[0].growing_conditions)
})
module.exports = { growingConditionsSchema, getGrowingConditions, updateGrowingConditions }
