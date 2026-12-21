const pool = require('../../config/database')
const { RULE_MODEL_VERSION } = require('./recommendation.engine')

async function recordRecommendations(userId, source, answers, results, modelVersion = RULE_MODEL_VERSION, variant = 'control') {
  const payload = results.map((item, index) => ({plant_id:item.id,rank:index+1,score:item.matchScore??item.score,explanation:item.why,features:item.features??null}))
  const {rows}=await pool.query(`WITH request AS (
    INSERT INTO recommendation_requests(user_id,source,answers,model_version,experiment_variant)
    SELECT id,$2,$3,$5,CASE WHEN ai_learning_since IS NULL THEN 'control' ELSE $6 END FROM users WHERE id=$1
    RETURNING id,user_id
  ), results AS (
    INSERT INTO recommendation_results(request_id,plant_id,rank,score,explanation,learning_features)
    SELECT request.id,item.plant_id,item.rank,item.score,item.explanation,CASE WHEN u.ai_learning_since IS NOT NULL THEN item.features ELSE NULL END
    FROM request JOIN users u ON u.id=request.user_id
    CROSS JOIN jsonb_to_recordset($4::jsonb) AS item(plant_id integer,rank integer,score integer,explanation text,features jsonb)
  ) SELECT id FROM request`,[userId,source,JSON.stringify(answers),JSON.stringify(payload),modelVersion,variant])
  return rows[0].id
}
module.exports={recordRecommendations}
