const pool = require('../../config/database')
const asyncHandler = require('../../middleware/async-handler')
const { ok, fail } = require('../../utils/api-response')
const { computeCareStatus } = require('../../utils/care-status')

// ── GET ALL PLANTS ────────────────────────────────────────────
const getAllPlants = asyncHandler(async (req, res) => {
  const result = await pool.query('SELECT * FROM plants ORDER BY name ASC')
  ok(res, result.rows)
})

// ── GET SINGLE PLANT ──────────────────────────────────────────
const getPlantById = asyncHandler(async (req, res) => {
  const result = await pool.query('SELECT * FROM plants WHERE id = $1', [req.params.id])
  if (result.rows.length === 0) {
    return fail(res, 404, 'Plant not found')
  }
  ok(res, result.rows[0])
})

// ── ADD PLANT TO MY COLLECTION ────────────────────────────────
const addUserPlant = asyncHandler(async (req, res) => {
  const { plant_id, room } = req.body
  const user_id = req.user.id

  const result = await pool.query(
    'INSERT INTO user_plants (user_id, plant_id, room) VALUES ($1, $2, $3) RETURNING *',
    [user_id, plant_id, room]
  )
  ok(res, result.rows[0], 201)
})

// ── GET MY PLANTS ─────────────────────────────────────────────
const getUserPlants = asyncHandler(async (req, res) => {
  const user_id = req.user.id

  const result = await pool.query(
    `SELECT up.id, up.room, up.added_at,
            p.name, p.emoji, p.category, p.care_level, p.water_freq, p.sunlight, p.water_interval_days,
            COALESCE(lw.last_watered, up.added_at)
              + (p.water_interval_days || ' days')::interval AS due_date
     FROM user_plants up
     JOIN plants p ON up.plant_id = p.id
     LEFT JOIN LATERAL (
       SELECT MAX(logged_at) AS last_watered
       FROM care_logs cl
       WHERE cl.user_plant_id = up.id AND cl.action = 'watered'
     ) lw ON true
     WHERE up.user_id = $1
     ORDER BY up.added_at DESC`,
    [user_id]
  )

  const plants = result.rows.map((row) => {
    const status = computeCareStatus(row.water_interval_days ? row.due_date : null)
    return {
      id: row.id,
      room: row.room,
      addedAt: row.added_at,
      name: row.name,
      emoji: row.emoji,
      category: row.category,
      careLevel: row.care_level,
      waterFreq: row.water_freq,
      sunlight: row.sunlight,
      healthScore: status.healthScore,
      daysOverdue: status.daysOverdue,
      careText: status.careText,
    }
  })

  ok(res, plants)
})

module.exports = { getAllPlants, getPlantById, addUserPlant, getUserPlants }
