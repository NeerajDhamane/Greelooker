const assert = require('node:assert/strict')
const fs = require('node:fs')
const jwt = require('jsonwebtoken')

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
    const {rows} = await pool.query("INSERT INTO users(name) VALUES ('Disposable local smoke test') RETURNING id")
    userId = rows[0].id
    const token = jwt.sign({id:userId}, process.env.JWT_SECRET)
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
    const vision = await call('/plants/identify/info')
    assert.equal(vision.status,'ready')
    assert.ok(vision.species.length>=8)
    const identified = await call('/plants/identify','POST',fs.readFileSync('/fixtures/747.jpg'),'image/jpeg')
    assert.equal(identified.status,'identified')
    assert.equal(identified.predictions[0].scientificName,'Psidium guajava')
    const unknown = await call('/plants/identify','POST',fs.readFileSync('/fixtures/1657.jpg'),'image/jpeg')
    assert.equal(unknown.status,'unknown')
    const preferences = await call('/notifications/preferences')
    assert.equal(preferences.deliveryEnabled,false)
    assert.equal((await call('/users/ai-consent')).enabled,false)
    console.log('Local frontend, API, database, catalog, real recommendation model, photo recognition and unknown rejection passed.')
    console.log('Live payment and SMS delivery are disabled. No external AI API was used.')
  } finally {
    if(userId)await pool.query('DELETE FROM users WHERE id=$1',[userId])
    await pool.end()
  }
}
verify().catch(error=>{console.error(error);process.exitCode=1})
