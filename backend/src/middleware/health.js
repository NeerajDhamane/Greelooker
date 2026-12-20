const pool=require('../config/database')

const REQUIRED_MIGRATION='012-rate-limits'
const live=(req,res)=>res.json({status:'ok'})
async function ready(req,res) {
  try {
    const result=await pool.query('SELECT EXISTS(SELECT 1 FROM schema_migrations WHERE version=$1) AS migrated',[REQUIRED_MIGRATION])
    if(!result.rows[0]?.migrated)throw Error('Migration required')
    // When enabled, inference is a separately monitored dependency. The API
    // may still serve checkout, care and rule-backed recommendations during downtime.
    res.json({status:'ready'})
  } catch {
    res.status(503).json({status:'unavailable'})
  }
}
module.exports={live,ready,REQUIRED_MIGRATION}
