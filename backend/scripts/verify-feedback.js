// Real authenticated API and database regression test. Use a disposable DB only.
const assert = require('node:assert/strict')
const { once } = require('node:events')
const { execFileSync } = require('node:child_process')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const jwt = require('jsonwebtoken')
if (process.env.NODE_ENV!=='test'||process.env.PHASE2_DISPOSABLE_DB!=='yes') throw new Error('Disposable test database required')
process.env.AI_CONTROL_PERCENT='0'
process.env.AI_RECOMMENDER_ENABLED='false'
const pool=require('../src/config/database')
const app=require('../src/app')

async function verify() {
  const server=app.listen(0,'127.0.0.1')
  const users=[]
  const temp=fs.mkdtempSync(path.join(os.tmpdir(),'gl-feedback-test-'))
  try {
    await once(server,'listening')
    for(const name of ['Feedback integration','Other integration']) {
      const {rows}=await pool.query('INSERT INTO users(name) VALUES ($1) RETURNING id',[name]); users.push(rows[0].id)
    }
    const tokens=users.map(id=>jwt.sign({id},process.env.JWT_SECRET))
    const call=async(route,method,body,expected=200,index=0)=>{
      const response=await fetch(`http://127.0.0.1:${server.address().port}/api${route}`,{method,headers:{authorization:`Bearer ${tokens[index]}`,'content-type':'application/json'},body:body===undefined?undefined:JSON.stringify(body)})
      const data=await response.json(); assert.equal(response.status,expected,JSON.stringify(data)); return data.data
    }
    const answers={room:'bedroom',floor:2,sun:'medium',size:'small',area:'window',city:'pune'}
    assert.equal((await call('/users/ai-consent','GET')).enabled,false)
    const beforeConsent=await call('/recommend','POST',answers)
    assert.equal((await pool.query('SELECT count(*)::int AS count FROM recommendation_results WHERE request_id=$1 AND learning_features IS NOT NULL',[beforeConsent[0].recommendationRequestId])).rows[0].count,0)
    await call('/users/ai-consent','PUT',{enabled:true,noticeVersion:'2026-12-v1'})
    const initial=await call('/recommend','POST',answers)
    assert.ok(initial.length>1)
    const plant=initial[0], other=initial[1]
    const vote=(p,value)=>({request_id:p.recommendationRequestId,plant_id:p.id,vote:value})
    await call('/recommend/feedback','PUT',vote(plant,-1),404,1)
    await call('/recommend/feedback','PUT',vote(plant,-1))
    await call('/recommend/feedback','PUT',vote(plant,-1))
    await call('/recommend/feedback','PUT',vote(other,1))
    const after=await call('/recommend','POST',answers)
    assert.ok(after.some(p=>p.id===other.id))
    const added=await call('/plants/user-plants','POST',{plant_id:other.id,room:'Bedroom',recommendation_request_id:other.recommendationRequestId},201)
    await call(`/plants/user-plants/${added.id}/check-in`,'PUT',{status:'alive'},404)
    await pool.query("UPDATE user_plants SET added_at=now()-interval '31 days' WHERE id=$1",[added.id])
    await call(`/plants/user-plants/${added.id}/check-in`,'PUT',{status:'alive'},404,1)
    const listed=await call('/plants/user-plants/me','GET')
    assert.equal(listed.find(p=>p.id===added.id).checkInDue,true)
    await call(`/plants/user-plants/${added.id}/check-in`,'PUT',{status:'alive'})
    await call(`/plants/user-plants/${added.id}`,'DELETE',undefined,404,1)
    await call(`/plants/user-plants/${added.id}`,'DELETE')
    const saved=await pool.query('SELECT survival,removed_at FROM plant_outcomes WHERE collection_id=$1',[added.id])
    assert.equal(saved.rows[0].survival,'alive'); assert.ok(saved.rows[0].removed_at)
    const exportPath=path.join(temp,'feedback.json')
    execFileSync(process.execPath,[path.join(__dirname,'export-feedback.js')],{env:{...process.env,AI_EXPORT_SECRET:'test-only-export-secret-123456789012345',AI_FEEDBACK_EXPORT_PATH:exportPath},stdio:'inherit'})
    const data=JSON.parse(fs.readFileSync(exportPath,'utf8'))
    const group=data.groups.find(g=>g.candidates.some(p=>p.plant.id===plant.id&&p.label===0)&&g.candidates.some(p=>p.plant.id===other.id&&p.signal==='survival'))
    assert.ok(group,'Observed labels linked to same request'); assert.match(group.user,/^[a-f0-9]{64}$/)
    assert.equal(group.user_id,undefined)
    execFileSync(process.execPath,[path.join(__dirname,'run-feedback-cycle.js'),'--promote'],{env:{...process.env,AI_EXPORT_SECRET:'test-only-export-secret-123456789012345',AI_FEEDBACK_EXPORT_PATH:exportPath,AI_FEEDBACK_REPORT_PATH:path.join(temp,'report.json'),GL_FEEDBACK_MODEL_DIR:temp},stdio:'inherit'})
    assert.equal(JSON.parse(fs.readFileSync(path.join(temp,'report.json'),'utf8')).status,'insufficient_feedback')
    assert.equal(fs.existsSync(path.join(temp,'feedback-active.json')),false)
    const report=JSON.parse(execFileSync(process.execPath,[path.join(__dirname,'feedback-report.js')],{encoding:'utf8',env:process.env}))
    assert.ok(report.some(row=>row.experiment_variant==='personalized'&&Number(row.confirmed_alive)>0))
    await call('/users/ai-consent','PUT',{enabled:false,noticeVersion:'2026-12-v1'})
    execFileSync(process.execPath,[path.join(__dirname,'export-feedback.js')],{env:{...process.env,AI_EXPORT_SECRET:'test-only-export-secret-123456789012345',AI_FEEDBACK_EXPORT_PATH:exportPath},stdio:'inherit'})
    assert.ok(!JSON.parse(fs.readFileSync(exportPath,'utf8')).groups.some(g=>g.user===group.user))
    console.log('Real feedback ownership, idempotency, 30-day survival, removal, export and insufficient-data guard passed.')
  } finally {
    if(users.length) await pool.query('DELETE FROM users WHERE id=ANY($1::integer[])',[users])
    await new Promise(resolve=>server.close(resolve)); await pool.end()
  }
}
verify().catch(error=>{console.error(error);process.exitCode=1})
