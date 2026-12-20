const assert=require('node:assert/strict')
const {once}=require('node:events')
const {randomUUID}=require('node:crypto')
if(process.env.NODE_ENV!=='test'||process.env.PHASE2_DISPOSABLE_DB!=='yes')throw Error('Disposable test database required')
process.env.GOOGLE_CLIENT_ID='mock-only.apps.googleusercontent.com'
const {OAuth2Client}=require('google-auth-library')
let payload
OAuth2Client.prototype.verifyIdToken=async()=>({getPayload:()=>payload})
const pool=require('../src/config/database')
const app=require('../src/app')
async function verify(){
  const server=app.listen(0,'127.0.0.1')
  const ids=[]
  const nonce=randomUUID()
  try{
    await once(server,'listening')
    const email='launch-'+nonce+'@example.invalid'
    const {rows}=await pool.query('INSERT INTO users(name,email) VALUES ($1,$2) RETURNING id',['Existing account',email])
    ids.push(rows[0].id)
    const call=async(expected)=>{
      const response=await fetch('http://127.0.0.1:'+server.address().port+'/api/auth/google',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({credential:'mock'})})
      const body=await response.json()
      assert.equal(response.status,expected,JSON.stringify(body))
      return body.data
    }
    payload={sub:'different-subject-'+nonce,email,email_verified:true,name:'Different subject'}
    await call(409)
    assert.equal((await pool.query('SELECT google_id FROM users WHERE id=$1',[ids[0]])).rows[0].google_id,null)
    payload={sub:'new-subject-'+nonce,email:'new-'+nonce+'@example.invalid',email_verified:true,name:'Google account'}
    const created=await call(200)
    ids.push(created.id)
    assert.equal((await call(200)).id,created.id)
    payload={sub:'third-subject-'+nonce,email:payload.email.toUpperCase(),email_verified:true,name:'Collision'}
    await call(409)
    delete process.env.GOOGLE_CLIENT_ID
    await call(503)
    console.log('Google subject identity, verified email collision, case normalization and disabled configuration passed.')
  }finally{
    if(ids.length)await pool.query('DELETE FROM users WHERE id=ANY($1::int[])',[ids])
    await new Promise(resolve=>server.close(resolve))
    await pool.end()
  }
}
verify().catch(error=>{console.error(error);process.exitCode=1})
