// Exports observed outcomes only, using pseudonymous groups for user holdout.
const fs = require('node:fs')
const path = require('node:path')
const { createHmac } = require('node:crypto')
const pool = require('../src/config/database')

async function run() {
  try {
    const key=process.env.AI_EXPORT_SECRET
    if (!key || key.length<32) throw new Error('AI_EXPORT_SECRET must contain at least 32 characters')
    const hash=value=>createHmac('sha256',key).update(String(value)).digest('hex')
    const { rows } = await pool.query(`WITH outcome AS (
      SELECT DISTINCT ON (request_id,plant_id) request_id,plant_id,survival,checked_at
      FROM plant_outcomes WHERE request_id IS NOT NULL AND survival IS NOT NULL
      ORDER BY request_id,plant_id,checked_at DESC,collection_id DESC
    ), additions AS (
      SELECT request_id,plant_id,min(created_at) AS at FROM recommendation_events WHERE event='added' GROUP BY request_id,plant_id
    ) SELECT r.user_id,r.id AS request_id,r.answers,r.created_at,rr.learning_features,
      CASE WHEN o.survival='alive' THEN 1 WHEN o.survival='died' THEN 0
        WHEN f.vote=1 THEN 1 WHEN f.vote=-1 THEN 0 WHEN a.at IS NOT NULL THEN 0.7 END AS label,
      CASE WHEN o.survival IS NOT NULL THEN 'survival' WHEN f.vote IS NOT NULL THEN 'vote' ELSE 'added' END AS signal
      FROM recommendation_results rr JOIN recommendation_requests r ON r.id=rr.request_id JOIN users u ON u.id=r.user_id
      LEFT JOIN recommendation_feedback f ON f.request_id=rr.request_id AND f.plant_id=rr.plant_id
      LEFT JOIN outcome o ON o.request_id=rr.request_id AND o.plant_id=rr.plant_id
      LEFT JOIN additions a ON a.request_id=rr.request_id AND a.plant_id=rr.plant_id
      WHERE u.ai_learning_since IS NOT NULL AND r.created_at>=u.ai_learning_since AND rr.learning_features IS NOT NULL AND (o.survival IS NOT NULL OR f.vote IS NOT NULL OR a.at IS NOT NULL)
      ORDER BY r.created_at DESC,r.id,rr.rank LIMIT 200000`)
    const groups=new Map()
    for (const row of rows) {
      const id=hash(`request:${row.request_id}`)
      if(!groups.has(id)) groups.set(id,{user:hash(`user:${row.user_id}`),request:id,answers:row.answers,candidates:[]})
      groups.get(id).candidates.push({plant:row.learning_features,label:Number(row.label),signal:row.signal})
    }
    const target=process.env.AI_FEEDBACK_EXPORT_PATH ? path.resolve(process.env.AI_FEEDBACK_EXPORT_PATH) : path.resolve(__dirname,'../../ai/runs/feedback.json')
    fs.mkdirSync(path.dirname(target),{recursive:true})
    const temporary=`${target}.${process.pid}.tmp`
    fs.writeFileSync(temporary,JSON.stringify({schema_version:1,groups:[...groups.values()]}),{mode:0o600})
    fs.renameSync(temporary,target)
    console.log(`Exported ${groups.size} observed-feedback requests; ${rows.length} labels.`)
  } finally { await pool.end() }
}
run().catch(error=>{console.error(error.message);process.exitCode=1})
