const assert = require('node:assert/strict')
const jwt = require('jsonwebtoken')
const { once } = require('node:events')
if (process.env.NODE_ENV !== 'test' || process.env.PHASE2_DISPOSABLE_DB !== 'yes') throw Error('Disposable test database required')
const pool = require('../src/config/database')
const app = require('../src/app')

async function verify() {
  const server = app.listen(0, '127.0.0.1')
  let users = []
  try {
    await once(server, 'listening')
    users = (await pool.query("INSERT INTO users(name) VALUES ('Acquisition A'),('Acquisition B') RETURNING id")).rows.map(row => row.id)
    const call = async (path, method='GET', body, user=users[0], status=200) => {
      const response = await fetch('http://127.0.0.1:'+server.address().port+'/api'+path, {
        method, headers:{authorization:'Bearer '+jwt.sign({id:user},process.env.JWT_SECRET),'content-type':'application/json'},
        body:body === undefined ? undefined : JSON.stringify(body)
      })
      const payload = await response.json()
      assert.equal(response.status,status,JSON.stringify(payload))
      return payload.data
    }
    const {rows} = await pool.query("SELECT id,scientific_name FROM plants WHERE scientific_name IN ('Malus domestica','Ficus carica','Psidium guajava','Citrus sinensis','Solanum lycopersicum','Zamioculcas zamiifolia','Lavandula angustifolia','Pelargonium zonale')")
    assert.equal(new Set(rows.map(row=>row.scientific_name)).size,8)
    const guava = rows.find(row=>row.scientific_name==='Psidium guajava').id
    assert.equal((await call('/plants/'+guava+'/shop')).purchaseAvailable,false)
    const offers = (await pool.query('SELECT plant_id,product_id,available FROM plant_shop_availability ORDER BY product_id')).rows
    assert.deepEqual(offers.map(row=>row.product_id),[1,2,3])
    for (const offer of offers) {
      const shop=await call('/plants/'+offer.plant_id+'/shop')
      assert.equal(shop.productId,offer.product_id)
      assert.equal(shop.purchaseAvailable,offer.available)
    }
    await call('/plants/wishlist/'+guava,'PUT')
    await call('/plants/wishlist/'+guava,'PUT')
    assert.equal((await call('/plants/wishlist')).length,1)
    assert.deepEqual(await call('/plants/wishlist','GET',undefined,users[1]),[])
    await call('/plants/wishlist/'+guava,'DELETE',undefined,users[1])
    assert.equal((await call('/plants/wishlist')).length,1)
    await call('/plants/wishlist/'+guava,'DELETE')
    assert.deepEqual(await call('/plants/wishlist'),[])
    const body={plant_id:guava,room:'Balcony',acquisition_key:'photo-test'}
    const added = await call('/plants/user-plants','POST',body,users[0],201)
    const replay = await call('/plants/user-plants','POST',body,users[0],201)
    assert.equal(added.id,replay.id)
    assert.equal((await call('/plants/user-plants/me')).length,1)
    await call('/plants/user-plants','POST',{...body,room:'Bedroom'},users[0],400)
    const recommendations=await call('/recommend','POST',{room:'bedroom',floor:2,sun:'medium',size:'small',area:'window',city:'pune'})
    assert.ok(recommendations.length)
    const plant=recommendations[0]
    const recBody={plant_id:plant.id,room:'Bedroom',recommendation_request_id:plant.recommendationRequestId,acquisition_key:'quiz-test'}
    const rec = await call('/plants/user-plants','POST',recBody,users[0],201)
    await call('/plants/user-plants','POST',recBody,users[0],201)
    assert.equal((await pool.query('SELECT count(*)::int AS count FROM recommendation_events WHERE user_plant_id=$1',[rec.id])).rows[0].count,1)
    console.log('Eight identified species, three shop mappings, wishlist isolation, collection replay and recommendation tracking passed.')
  } finally {
    if(users.length) await pool.query('DELETE FROM users WHERE id=ANY($1::int[])',[users])
    await new Promise(resolve=>server.close(resolve))
    await pool.end()
  }
}
verify().catch(error=>{console.error(error);process.exitCode=1})
