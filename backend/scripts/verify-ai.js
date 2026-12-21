// Integration test: real Express, Python HTTP service and disposable Postgres.
const assert = require('node:assert/strict')
const { spawn } = require('node:child_process')
const { once } = require('node:events')
const { setTimeout: delay } = require('node:timers/promises')
const path = require('node:path')
const jwt = require('jsonwebtoken')
if (process.env.NODE_ENV !== 'test' || process.env.PHASE2_DISPOSABLE_DB !== 'yes') throw new Error('Disposable test database required')
process.env.GL_AI_TOKEN = 'integration-test-local-model-token-12345'
process.env.AI_SERVICE_URL = 'http://127.0.0.1:18083'
process.env.AI_TIMEOUT_MS = '1500'
process.env.AI_RECOMMENDER_ENABLED = 'false'
const pool = require('../src/config/database')
const app = require('../src/app')

async function verify() {
  const server = app.listen(0,'127.0.0.1')
  let userId, child
  try {
    await once(server,'listening')
    const { rows } = await pool.query("INSERT INTO users(name) VALUES ('Local AI integration test') RETURNING id")
    userId = rows[0].id
    const token = jwt.sign({id:userId},process.env.JWT_SECRET)
    const call = async (route,body) => {
      const response = await fetch(`http://127.0.0.1:${server.address().port}/api${route}`,{method:'POST',headers:{authorization:`Bearer ${token}`,'content-type':'application/json'},body:JSON.stringify(body)})
      const data = await response.json()
      assert.ok(response.ok,JSON.stringify(data))
      return data.data
    }
    const answers = {room:'bedroom',floor:2,sun:'medium',size:'small',area:'window',city:'pune'}
    const rules = await call('/recommend',answers)
    assert.ok(rules.length>0)
    child = spawn(process.env.PYTHON_EXECUTABLE || 'python',['-m','uvicorn','app.main:create_app','--factory','--host','127.0.0.1','--port','18083'],{cwd:path.resolve(__dirname,'../../ai'),env:process.env,stdio:'inherit',windowsHide:true})
    const exited = once(child,'exit')
    let healthy = false
    for(let i=0;i<80;i++) {
      if(child.exitCode!==null) throw Error('Python service exited during startup')
      try { healthy=(await fetch(`${process.env.AI_SERVICE_URL}/health`,{signal:AbortSignal.timeout(500)})).ok } catch { /* startup */ }
      if(healthy) break
      await delay(250)
    }
    assert.ok(healthy,'Python service did not become ready')
    process.env.AI_RECOMMENDER_ENABLED = 'true'
    const predicted = await call('/recommend',answers)
    const pairs = rows => rows.map(p=>[p.id,p.matchScore])
    assert.deepEqual(pairs(predicted),pairs(rules))
    assert.ok(predicted.some(p=>p.sourceUrl),'Recommendation source missing')
    const chat = await call('/chat',{message:'Pune',flowState:{flow:'recommend',step:'city',answers}})
    assert.deepEqual(chat.recommendations.map(p=>p.id),predicted.slice(0,3).map(p=>p.id))
    const care = await call('/chat',{message:'How often should I water Fiddle Leaf Fig?'})
    assert.match(care.reply,/Fiddle Leaf Fig:.*Source: https:\/\/plants\.windrivergreens\.com\//)
    const tracked = await pool.query('SELECT model_version FROM recommendation_requests WHERE user_id=$1 ORDER BY id',[userId])
    assert.equal(tracked.rows[0].model_version,'rules-v3')
    assert.match(tracked.rows[1].model_version,/^gl-local-/)
    assert.equal(tracked.rows[2].model_version,tracked.rows[1].model_version)
    child.kill(); await exited; child=undefined
    const recovered = await call('/recommend',answers)
    assert.deepEqual(pairs(recovered),pairs(rules))
    const latest = await pool.query('SELECT model_version FROM recommendation_requests WHERE user_id=$1 ORDER BY id DESC LIMIT 1',[userId])
    assert.equal(latest.rows[0].model_version,'rules-v3')
    console.log('Real quiz and chat used local model, recorded model version, matched baseline, and fell back after Python stopped.')
  } finally {
    if(child && child.exitCode===null) { const exited=once(child,'exit'); child.kill(); await exited }
    if(userId) await pool.query('DELETE FROM users WHERE id=$1',[userId])
    await new Promise(resolve=>server.close(resolve))
    await pool.end()
  }
}
verify().catch(error=>{console.error(error);process.exitCode=1})
