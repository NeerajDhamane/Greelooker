const express = require('express')
const pool = require('../../config/database')
const { protect } = require('../../middleware/auth')
const asyncHandler = require('../../middleware/async-handler')
const { ok, fail } = require('../../utils/api-response')

const router = express.Router()
const validId = id => /^\d+$/.test(id) && Number(id) > 0 && Number(id) <= 2147483647

router.get('/wishlist', protect, asyncHandler(async (req, res) => {
  const { rows } = await pool.query(`SELECT p.id,p.name,p.scientific_name AS "scientificName",
    COALESCE(s.available,false) AS "purchaseAvailable"
    FROM plant_wishlist w JOIN plants p ON p.id=w.plant_id
    LEFT JOIN plant_shop_availability s ON s.plant_id=p.id
    WHERE w.user_id=$1 ORDER BY w.created_at DESC,p.id`, [req.user.id])
  ok(res, rows)
}))

router.put('/wishlist/:id', protect, asyncHandler(async (req, res) => {
  if (!validId(req.params.id)) return fail(res, 400, 'Invalid plant')
  const { rows } = await pool.query(`INSERT INTO plant_wishlist(user_id,plant_id)
    SELECT $1,id FROM plants WHERE id=$2
    ON CONFLICT (user_id,plant_id) DO UPDATE SET plant_id=EXCLUDED.plant_id RETURNING plant_id`, [req.user.id,req.params.id])
  if (!rows.length) return fail(res, 404, 'Plant not found')
  ok(res, { plantId: rows[0].plant_id })
}))

router.delete('/wishlist/:id', protect, asyncHandler(async (req, res) => {
  if (!validId(req.params.id)) return fail(res, 400, 'Invalid plant')
  await pool.query('DELETE FROM plant_wishlist WHERE user_id=$1 AND plant_id=$2', [req.user.id,req.params.id])
  ok(res, { removed: true })
}))

router.get('/:id/shop', asyncHandler(async (req,res) => {
  if (!validId(req.params.id)) return fail(res, 400, 'Invalid plant')
  const { rows } = await pool.query(`SELECT p.id AS "plantId",p.name,s.product_id AS "productId",
    COALESCE(s.available,false) AS "purchaseAvailable" FROM plants p
    LEFT JOIN plant_shop_availability s ON s.plant_id=p.id WHERE p.id=$1`, [req.params.id])
  if (!rows.length) return fail(res,404,'Plant not found')
  ok(res,rows[0])
}))

module.exports = router
