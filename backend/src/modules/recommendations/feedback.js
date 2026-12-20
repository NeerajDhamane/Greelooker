const { z } = require('zod')
const pool = require('../../config/database')
const asyncHandler = require('../../middleware/async-handler')
const { ok, fail } = require('../../utils/api-response')

const feedbackSchema = z.object({
  request_id: z.string().regex(/^[1-9]\d{0,17}$/),
  plant_id: z.number().int().positive().max(2147483647),
  vote: z.union([z.literal(1), z.literal(-1), z.literal(0)]),
})
const saveFeedback = asyncHandler(async (req,res) => {
  const { request_id, plant_id, vote } = req.body
  const params = [request_id,plant_id,req.user.id]
  const owned = `SELECT rr.request_id, rr.plant_id FROM recommendation_results rr
    JOIN recommendation_requests r ON r.id=rr.request_id
    WHERE rr.request_id=$1 AND rr.plant_id=$2 AND r.user_id=$3`
  const result = vote === 0
    ? await pool.query(`WITH owned AS (${owned}), removed AS (DELETE FROM recommendation_feedback f USING owned o WHERE f.request_id=o.request_id AND f.plant_id=o.plant_id) SELECT * FROM owned`,params)
    : await pool.query(`INSERT INTO recommendation_feedback(request_id,plant_id,vote)
       SELECT request_id,plant_id,$4 FROM (${owned}) owned
       ON CONFLICT (request_id,plant_id) DO UPDATE SET vote=EXCLUDED.vote,updated_at=now() RETURNING request_id`,[...params,vote])
  if (!result.rows.length) return fail(res,404,'Recommendation not found')
  ok(res,{vote})
})

const survivalSchema = z.object({ status:z.enum(['alive','died']) })
const validCollectionId = id => /^[1-9]\d{0,9}$/.test(id) && Number(id)<=2147483647
const checkIn = asyncHandler(async (req,res) => {
  if (!validCollectionId(req.params.id)) return fail(res,400,'Invalid plant ID')
  const { rows } = await pool.query(`INSERT INTO plant_outcomes(collection_id,user_id,plant_id,request_id,survival,checked_at)
    SELECT up.id,up.user_id,up.plant_id,e.request_id,$3,now() FROM user_plants up
    LEFT JOIN LATERAL (SELECT request_id FROM recommendation_events WHERE user_plant_id=up.id ORDER BY id LIMIT 1) e ON true
    WHERE up.id=$1 AND up.user_id=$2 AND up.added_at <= now()-interval '30 days'
    ON CONFLICT(collection_id) DO UPDATE SET survival=EXCLUDED.survival,checked_at=now()
    RETURNING survival`,[req.params.id,req.user.id,req.body.status])
  if (!rows.length) return fail(res,404,'Plant not found or check-in is not yet due')
  ok(res,{status:rows[0].survival})
})
const removePlant = asyncHandler(async (req,res) => {
  if (!validCollectionId(req.params.id)) return fail(res,400,'Invalid plant ID')
  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    const { rows } = await client.query(`SELECT up.id,up.user_id,up.plant_id,e.request_id FROM user_plants up
      LEFT JOIN LATERAL (SELECT request_id FROM recommendation_events WHERE user_plant_id=up.id ORDER BY id LIMIT 1) e ON true
      WHERE up.id=$1 AND up.user_id=$2 FOR UPDATE OF up`,[req.params.id,req.user.id])
    if (!rows.length) { await client.query('ROLLBACK'); return fail(res,404,'Plant not found') }
    const p = rows[0]
    await client.query(`INSERT INTO plant_outcomes(collection_id,user_id,plant_id,request_id,removed_at)
      VALUES ($1,$2,$3,$4,now()) ON CONFLICT(collection_id) DO UPDATE SET removed_at=now()`,[p.id,p.user_id,p.plant_id,p.request_id])
    await client.query('DELETE FROM user_plants WHERE id=$1',[p.id])
    await client.query('COMMIT')
    ok(res,{removed:true})
  } catch(error) { await client.query('ROLLBACK'); throw error }
  finally { client.release() }
})
module.exports = { feedbackSchema, saveFeedback, survivalSchema, checkIn, removePlant }
