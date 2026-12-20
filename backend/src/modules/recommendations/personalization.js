const { createHash } = require('node:crypto')
const pool = require('../../config/database')

function variantFor(userId, controlPercent = Number(process.env.AI_CONTROL_PERCENT ?? 10)) {
  if (!Number.isInteger(controlPercent) || controlPercent < 0 || controlPercent > 100) throw new Error('AI_CONTROL_PERCENT must be an integer from 0 to 100')
  const bucket = createHash('sha256').update(`feedback-v1:${userId}`).digest().readUInt32BE(0) % 100
  return bucket < controlPercent ? 'control' : 'personalized'
}

function personalize(ranked, signals) {
  const plants = new Map(), categories = new Map()
  for (const signal of signals) {
    for (const [map,key] of [[plants,signal.plant_id],[categories,signal.category]]) {
      if (key == null) continue
      const old = map.get(key) || {sum:0,n:0}
      map.set(key,{sum:old.sum+Number(signal.value),n:old.n+1})
    }
  }
  const adjustment = (map,key,max) => { const value=map.get(key); return value ? max*value.sum/(value.n+3) : 0 }
  return ranked.map(item => ({...item,preference:adjustment(plants,item.plant.id,5)+adjustment(categories,item.plant.category,3)}))
    .sort((a,b)=>(b.score+b.preference)-(a.score+a.preference)||a.plant.id-b.plant.id)
}

async function getSignals(userId) {
  const {rows}=await pool.query(`WITH consent AS (SELECT ai_learning_since AS since FROM users WHERE id=$1), signals AS (
    SELECT f.plant_id,f.vote::float AS value,f.updated_at AS at FROM recommendation_feedback f
    JOIN recommendation_requests r ON r.id=f.request_id WHERE r.user_id=$1 AND r.created_at>=(SELECT since FROM consent)
    UNION ALL
    SELECT plant_id,CASE survival WHEN 'alive' THEN 1.0 ELSE -1.0 END,checked_at FROM plant_outcomes
    WHERE user_id=$1 AND survival IS NOT NULL AND checked_at>=(SELECT since FROM consent)
    UNION ALL
    SELECT e.plant_id,0.5,e.created_at FROM recommendation_events e JOIN recommendation_requests r ON r.id=e.request_id
    WHERE r.user_id=$1 AND r.created_at>=(SELECT since FROM consent)
  ), latest AS (SELECT DISTINCT ON (plant_id) plant_id,value,at FROM signals ORDER BY plant_id,at DESC,value ASC)
  SELECT l.plant_id,l.value,p.category FROM latest l JOIN plants p ON p.id=l.plant_id ORDER BY l.at DESC LIMIT 200`,[userId])
  return rows
}
module.exports = {variantFor,personalize,getSignals}
