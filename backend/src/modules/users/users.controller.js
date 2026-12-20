const pool = require('../../config/database')
const asyncHandler = require('../../middleware/async-handler')
const { ok, fail } = require('../../utils/api-response')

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
  const { name, phone } = req.body
  const normalizedPhone = phone && phone.trim() !== '' ? phone.trim() : null

  if (normalizedPhone) {
    const exists = await pool.query(
      'SELECT id FROM users WHERE phone = $1 AND id != $2',
      [normalizedPhone, req.user.id]
    )
    if (exists.rows.length > 0) {
      return fail(res, 400, 'Phone already in use')
    }
  }

  const result = await pool.query(
    'UPDATE users SET name = $1, phone = $2 WHERE id = $3 RETURNING id, name, phone, email',
    [name, normalizedPhone, req.user.id]
  )
  ok(res, result.rows[0])
})

// ── LOG CARE ACTION ───────────────────────────────────────────
const logCare = asyncHandler(async (req, res) => {
  const { user_plant_id, action, note } = req.body

  // Ownership check (Bug #2 — IDOR): without this, any authenticated
  // user could log care against another user's plants by guessing IDs.
  const owns = await pool.query(
    'SELECT id FROM user_plants WHERE id = $1 AND user_id = $2',
    [user_plant_id, req.user.id]
  )
  if (owns.rows.length === 0) {
    return fail(res, 403, 'You do not have access to this plant')
  }

  const result = await pool.query(
    'INSERT INTO care_logs (user_plant_id, action, note) VALUES ($1, $2, $3) RETURNING *',
    [user_plant_id, action, note || null]
  )
  ok(res, result.rows[0], 201)
})

// ── GET CARE TASKS (DUE TODAY) ────────────────────────────────
// Real, computed tasks — not a stored/fake list. A task exists only if
// the plant's last "watered" log (or, if never watered, the date it was
// added) plus that species' watering interval has already passed.
const getCareTasks = asyncHandler(async (req, res) => {
  const result = await pool.query(
    `SELECT up.id AS user_plant_id, up.room, p.name, p.emoji, p.water_interval_days,
            COALESCE(lw.last_watered, up.added_at)
              + (p.water_interval_days || ' days')::interval AS due_date
     FROM user_plants up
     JOIN plants p ON up.plant_id = p.id
     LEFT JOIN LATERAL (
       SELECT MAX(logged_at) AS last_watered
       FROM care_logs cl
       WHERE cl.user_plant_id = up.id AND cl.action = 'watered'
     ) lw ON true
     WHERE up.user_id = $1 AND p.water_interval_days IS NOT NULL`,
    [req.user.id]
  )

  const now = Date.now()
  const tasks = result.rows
    .map((row) => {
      const dueDate = new Date(row.due_date)
      const daysOverdue = Math.floor((now - dueDate.getTime()) / 86400000)
      return {
        userPlantId: row.user_plant_id,
        name: row.name,
        emoji: row.emoji,
        room: row.room,
        daysOverdue,
      }
    })
    .filter((t) => t.daysOverdue >= 0) // only tasks actually due today or overdue
    .sort((a, b) => b.daysOverdue - a.daysOverdue)

  ok(res, tasks)
})
const getCareLog = asyncHandler(async (req, res) => {
  const result = await pool.query(
    `SELECT cl.id, cl.action, cl.note, cl.logged_at,
            p.name AS plant_name, p.emoji
     FROM care_logs cl
     JOIN user_plants up ON cl.user_plant_id = up.id
     JOIN plants p       ON up.plant_id = p.id
     WHERE up.user_id = $1
     ORDER BY cl.logged_at DESC`,
    [req.user.id]
  )
  ok(res, result.rows)
})

module.exports = { getProfile, updateProfile, logCare, getCareLog, getCareTasks }
