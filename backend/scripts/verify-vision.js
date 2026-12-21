const assert=require('node:assert/strict')
const {spawn}=require('node:child_process')
const {once}=require('node:events')
const {setTimeout:delay}=require('node:timers/promises')
const fs=require('node:fs')
const path=require('node:path')
const jwt=require('jsonwebtoken')
if(process.env.NODE_ENV!=='test'||process.env.PHASE2_DISPOSABLE_DB!=='yes') throw new Error('Disposable database required')
process.env.AI_VISION_ENABLED='true'
process.env.GL_AI_TOKEN='vision-integration-test-only-token-123456789'
process.env.AI_SERVICE_URL='http://127.0.0.1:18084'
const pool=require('../src/config/database')
const app=require('../src/app')
const fixture=name=>fs.readFileSync(path.resolve(__dirname,'../../ai/tests/fixtures/vision',name))

async function verify() {
  const server=app.listen(0,'127.0.0.1');let child,userId
  try {
    await once(server,'listening')
    const {rows}=await pool.query("INSERT INTO users(name) VALUES ('Vision test user') RETURNING id")
    userId=rows[0].id
    const token=jwt.sign({id:userId},process.env.JWT_SECRET)
    const call=async(body,type='image/jpeg',expected=200,authorized=true)=>{
      const response=await fetch(`http://127.0.0.1:${server.address().port}/api/plants/identify`,{method:'POST',headers:{'content-type':type,...(authorized?{authorization:`Bearer ${token}`}:{})},body})
      const payload=await response.json(); assert.equal(response.status,expected,JSON.stringify(payload)); return payload.data
    }
    await call(fixture('747.jpg'),'image/jpeg',401,false)
    await call(Buffer.from('not an image'),'image/jpeg',400)
    child=spawn(process.env.PYTHON_EXECUTABLE||'python',['-m','uvicorn','app.main:create_app','--factory','--host','127.0.0.1','--port','18084'],{cwd:path.resolve(__dirname,'../../ai'),env:process.env,stdio:'inherit',windowsHide:true})
    const exited=once(child,'exit');let ready=false
    for(let i=0;i<80;i++) {
      if(child.exitCode!==null) throw Error('Python service stopped')
      try { const res=await fetch(`${process.env.AI_SERVICE_URL}/vision-info`,{headers:{authorization:`Bearer ${process.env.GL_AI_TOKEN}`},signal:AbortSignal.timeout(500)});ready=(await res.json()).status==='ready' } catch { /* Service startup. */ }
      if(ready)break
      await delay(250)
    }
    assert.ok(ready)
    const guava=await call(fixture('747.jpg'))
    assert.equal(guava.status,'identified');assert.equal(guava.predictions[0].scientificName,'Psidium guajava');assert.ok(guava.predictions[0].plantId)
    for(const sample of JSON.parse(fixture('catalog-fixtures.json').toString('utf8'))){
      const identified=await call(fixture(sample.file));assert.equal(identified.status,'identified');assert.equal(identified.predictions[0].scientificName,sample.scientificName);assert.ok(identified.predictions[0].plantId)
    }
    const unknown=await call(fixture('1657.jpg'));assert.equal(unknown.status,'unknown');assert.deepEqual(unknown.predictions,[])
    await call(fixture('747.jpg'),'image/png',400)
    child.kill();await exited;child=undefined
    await call(fixture('747.jpg'),'image/jpeg',503)
    console.log('Actual Node, Python ONNX model, catalog mapping, unknown rejection, auth, MIME and outage passed.')
  } finally {
    if(child&&child.exitCode===null){const exited=once(child,'exit');child.kill();await exited}
    if(userId)await pool.query('DELETE FROM users WHERE id=$1',[userId])
    await new Promise(resolve=>server.close(resolve));await pool.end()
  }
}
verify().catch(error=>{console.error(error);process.exitCode=1})
