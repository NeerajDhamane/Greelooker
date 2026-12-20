const {createHmac}=require('node:crypto')
const pool=require('../config/database')

class PostgresRateStore {
  constructor(scope){
    this.scope=scope
    this.localKeys=false
  }
  init(options){this.windowMs=options.windowMs}
  key(value){return createHmac('sha256',process.env.JWT_SECRET).update(this.scope+':'+value).digest('hex')}
  async increment(value){
    const {rows}=await pool.query(`INSERT INTO api_rate_limits(scope,key_hash,hits,expires_at)
      VALUES ($1,$2,1,now()+$3::bigint*interval '1 millisecond')
      ON CONFLICT(scope,key_hash) DO UPDATE SET
        hits=CASE WHEN api_rate_limits.expires_at<=now() THEN 1 ELSE api_rate_limits.hits+1 END,
        expires_at=CASE WHEN api_rate_limits.expires_at<=now() THEN EXCLUDED.expires_at ELSE api_rate_limits.expires_at END
      RETURNING hits,expires_at`,[this.scope,this.key(value),this.windowMs])
    return {totalHits:rows[0].hits,resetTime:rows[0].expires_at}
  }
  async decrement(value){
    await pool.query('UPDATE api_rate_limits SET hits=GREATEST(hits-1,0) WHERE scope=$1 AND key_hash=$2 AND expires_at>now()',[this.scope,this.key(value)])
  }
  async resetKey(value){
    await pool.query('DELETE FROM api_rate_limits WHERE scope=$1 AND key_hash=$2',[this.scope,this.key(value)])
  }
}
function sharedStore(scope){
  return process.env.RATE_LIMIT_SHARED==='true'?{store:new PostgresRateStore(scope)}:{}
}
async function pruneRateLimits(){
  await pool.query('DELETE FROM api_rate_limits WHERE expires_at<now()')
}
module.exports={PostgresRateStore,sharedStore,pruneRateLimits}
