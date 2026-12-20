// Cohort report from actual logged recommendation exposures and outcomes.
const pool=require('../src/config/database')
async function report() {
  try {
    const {rows}=await pool.query(`WITH per_request AS (
      SELECT r.id,r.user_id,r.experiment_variant,r.model_version,
        EXISTS(SELECT 1 FROM recommendation_events e WHERE e.request_id=r.id AND e.event='added') AS added,
        (SELECT count(*) FROM recommendation_feedback f WHERE f.request_id=r.id AND f.vote=1) AS helpful,
        (SELECT count(*) FROM recommendation_feedback f WHERE f.request_id=r.id AND f.vote=-1) AS unhelpful,
        (SELECT count(*) FROM plant_outcomes o WHERE o.request_id=r.id AND o.survival='alive') AS alive,
        (SELECT count(*) FROM plant_outcomes o WHERE o.request_id=r.id AND o.survival='died') AS died
      FROM recommendation_requests r JOIN users u ON u.id=r.user_id WHERE u.ai_learning_since IS NOT NULL AND r.created_at>=u.ai_learning_since AND r.created_at>=now()-interval '90 days'
        AND EXISTS(SELECT 1 FROM recommendation_results rr WHERE rr.request_id=r.id AND rr.learning_features IS NOT NULL)
    ) SELECT experiment_variant,model_version,count(DISTINCT user_id) AS users,count(*) AS requests,
      count(*) FILTER(WHERE added) AS requests_with_add,sum(helpful) AS helpful_votes,sum(unhelpful) AS unhelpful_votes,
      sum(alive) AS confirmed_alive,sum(died) AS confirmed_dead
      FROM per_request GROUP BY experiment_variant,model_version ORDER BY experiment_variant,model_version`)
    console.log(JSON.stringify(rows,null,2))
  } finally { await pool.end() }
}
report().catch(error=>{console.error(error.message);process.exitCode=1})
