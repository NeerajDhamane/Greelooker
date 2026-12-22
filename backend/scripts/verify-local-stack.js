const assert = require('node:assert/strict')
const fs = require('node:fs')
const {randomInt,randomBytes} = require('node:crypto')

if (process.env.NODE_ENV !== 'development' || process.env.GL_VERIFY_LOCAL_STACK !== 'yes' ||
    process.env.DB_HOST !== 'db' || process.env.DB_NAME !== 'greelooker' ||
    process.env.RAZORPAY_ENABLED !== 'false' || process.env.NOTIFICATIONS_ENABLED !== 'false') {
  throw Error('Isolated no-charge local stack required')
}
const pool = require('../src/config/database')

async function verify() {
  let userId
  try {
    const root = 'http://frontend:8080'
    const home = await fetch(root)
    assert.ok(home.ok && (await home.text()).includes('GreeLooker'))
    const health = await fetch(root + '/health/ready')
    assert.equal((await health.json()).status, 'ready')
    // Exercise the real signup and password authentication routes; no SMS is enabled.
    const phone = '9'+String(randomInt(0, 1_000_000_000)).padStart(9,'0')
    const password = randomBytes(18).toString('hex')
    let token
    const auth = async (route,body) => {
      const response = await fetch(root+'/api/auth/'+route,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)})
      assert.ok(response.ok, 'Authentication failed: '+route+' '+response.status)
      return (await response.json()).data
    }
    const registered=await auth('register',{name:'Disposable local smoke test',phone,password,confirmPassword:password})
    userId=registered.id
    const signedIn=await auth('login',{phone,password})
    assert.equal(signedIn.id,userId)
    assert.equal(signedIn.role,'customer')
    token=signedIn.token
    const forbidden=await fetch(root+'/api/admin/summary',{headers:{authorization:'Bearer '+token}})
    assert.equal(forbidden.status,403)
    const call = async (route, method='GET', body, contentType='application/json') => {
      const response = await fetch(root + '/api' + route, {
        method, headers:{authorization:'Bearer '+token,'content-type':contentType},
        body:body === undefined ? undefined : contentType === 'application/json' ? JSON.stringify(body) : body,
      })
      const payload = await response.json()
      assert.ok(response.ok, JSON.stringify(payload))
      return payload.data
    }
    const catalog = await call('/plants/catalog/search?q=Ficus')
    assert.ok(catalog.length)
    const answers = {room:'bedroom',floor:2,sun:'medium',size:'small',area:'window',city:'pune'}
    const recommendations = await call('/recommend','POST',answers)
    assert.ok(recommendations.length && recommendations.some(plant=>plant.sourceUrl))
    const result = await pool.query('SELECT model_version FROM recommendation_requests WHERE user_id=$1 ORDER BY id DESC LIMIT 1',[userId])
    assert.match(result.rows[0].model_version,/^gl-local-/)
    // Toggle only this verification process. The serving backend and its
    // configuration remain available throughout the outage simulation.
    const {rankPlants}=require('../src/modules/recommendations/recommendation-ranking')
    process.env.AI_RECOMMENDER_ENABLED='false'
    const fallback=await rankPlants(answers,false)
    assert.deepEqual(fallback.map(item=>[item.plant.id,item.score]),recommendations.map(item=>[item.id,item.matchScore]))
    process.env.AI_SERVICE_URL='http://127.0.0.1:1'
    process.env.AI_TIMEOUT_MS='100'
    process.env.AI_RECOMMENDER_ENABLED='true'
    const outage=await rankPlants(answers,false)
    assert.deepEqual(outage.map(item=>[item.plant.id,item.score]),fallback.map(item=>[item.plant.id,item.score]))
    const chat = await call('/chat','POST',{message:'Pune',flowState:{flow:'recommend',step:'city',answers}})
    assert.deepEqual(chat.recommendations.map(plant=>plant.id),recommendations.slice(0,3).map(plant=>plant.id))
    const care = await call('/chat','POST',{message:'How often should I water Fidle Leaf Fig?'})
    assert.match(care.reply,/Fiddle Leaf Fig:.*Source: https:\/\/plants\.windrivergreens\.com\//)
    const ambiguous = await call('/chat','POST',{message:'How often should I water Pothos and Snake Plant?'})
    assert.match(ambiguous.reply,/Which plant do you mean/)
    const mixedTypo = await call('/chat','POST',{message:'How often should I water Pothos and Fidle Leaf Fig?'})
    assert.match(mixedTypo.reply,/Which plant do you mean/)
    const low = await call('/recommend','POST',{...answers,sun:'low'})
    const direct = await call('/recommend','POST',{...answers,sun:'direct'})
    assert.ok(!direct.some(plant=>low.some(other=>other.id===plant.id)), 'Low-light and direct-sun candidates must not overlap')
    const vision = await call('/plants/identify/info')
    assert.equal(vision.status,'ready')
    assert.ok(vision.species.length>=37)
    const identified = await call('/plants/identify','POST',fs.readFileSync('/fixtures/747.jpg'),'image/jpeg')
    assert.equal(identified.status,'identified')
    assert.equal(identified.predictions[0].scientificName,'Psidium guajava')
    for (const fixture of JSON.parse(fs.readFileSync('/fixtures/catalog-fixtures.json','utf8'))) {
      const prediction=await call('/plants/identify','POST',fs.readFileSync('/fixtures/'+fixture.file),'image/jpeg')
      assert.equal(prediction.status,'identified')
      assert.equal(prediction.predictions[0].scientificName,fixture.scientificName)
      assert.ok(prediction.predictions[0].plantId,'Expected exact catalog match')
    }
    for (const fixture of JSON.parse(fs.readFileSync('/fixtures/batch-fixtures.json','utf8'))) {
      const result = await call('/plants/identify','POST',fs.readFileSync('/fixtures/'+fixture.file),'image/jpeg')
      const expected=fixture.expectedStatus ?? 'identified'
      assert.equal(result.status,expected)
      if(expected==='unknown'){
        assert.deepEqual(result.predictions,[])
        continue
      }
      const prediction = result.predictions[0]
      assert.equal(prediction.scientificName,fixture.scientificName)
      const matches = await pool.query('SELECT id FROM plants WHERE lower(scientific_name)=lower($1)', [fixture.scientificName])
      if (matches.rows.length===1) assert.equal(prediction.plantId,matches.rows[0].id)
      else {
        assert.equal(prediction.plantId,null,'Species-level evidence cannot identify a specific cultivar')
        assert.equal(prediction.purchaseAvailable,false)
      }
    }
    const unknown = await call('/plants/identify','POST',fs.readFileSync('/fixtures/1657.jpg'),'image/jpeg')
    assert.equal(unknown.status,'unknown')
    const preferences = await call('/notifications/preferences')
    assert.equal(preferences.deliveryEnabled,false)
    assert.equal((await call('/users/ai-consent')).enabled,false)
    // Elevate only the disposable account, verify the real role guard and sign in again.
    await pool.query("UPDATE users SET role='admin',session_version=session_version+1 WHERE id=$1",[userId])
    const admin=await auth('login',{phone,password})
    assert.equal(admin.role,'admin')
    token=admin.token
    assert.ok(await call('/admin/summary'))
    assert.ok(Array.isArray(await call('/admin/inventory')))
    console.log('Signup, password sign-in, customer access denial and administrator API passed.')
    console.log('Local frontend, API, database, catalog, real recommendation model and outage fallback, chat RAG, ambiguous queries, light constraints, photo recognition and unknown rejection passed.')
    console.log('Live payment and SMS delivery are disabled. No external AI API was used.')
  } finally {
    if(userId)await pool.query('DELETE FROM users WHERE id=$1',[userId])
    await pool.end()
  }
}
verify().catch(error=>{console.error(error);process.exitCode=1})
