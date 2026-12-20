const assert=require('node:assert/strict')
if(process.env.NODE_ENV!=='test'||process.env.PHASE2_DISPOSABLE_DB!=='yes')throw Error('Disposable test database required')
const pool=require('../src/config/database')
const {PostgresRateStore}=require('../src/middleware/shared-rate-store')
const {randomUUID}=require('node:crypto')
async function verify(){
  const scope='phase10-test-'+randomUUID()
  const a=new PostgresRateStore(scope),b=new PostgresRateStore(scope)
  a.init({windowMs:60000})
  b.init({windowMs:60000})
  try{
    const responses=await Promise.all(Array.from({length:10},(_,i)=>(i%2?a:b).increment('test-key')))
    assert.deepEqual(responses.map(r=>r.totalHits).sort((x,y)=>x-y),[1,2,3,4,5,6,7,8,9,10])
    assert.equal(new Set(responses.map(r=>r.resetTime.getTime())).size,1)
    await b.decrement('test-key')
    assert.equal((await a.increment('test-key')).totalHits,10)
    await pool.query("UPDATE api_rate_limits SET expires_at=now()-interval '1 second' WHERE scope=$1",[scope])
    assert.equal((await a.increment('test-key')).totalHits,1)
    await a.resetKey('test-key')
    assert.equal((await b.increment('test-key')).totalHits,1)
    console.log('Concurrent shared rate limits, expiry, decrement and reset passed.')
  }finally{
    await pool.query('DELETE FROM api_rate_limits WHERE scope=$1',[scope])
    await pool.end()
  }
}
verify().catch(error=>{console.error(error);process.exitCode=1})
