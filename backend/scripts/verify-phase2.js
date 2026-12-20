// Run against an explicitly configured disposable Postgres database after migrations.
const assert = require('node:assert/strict')
const jwt = require('jsonwebtoken')
if (process.env.NODE_ENV !== 'test' || process.env.PHASE2_DISPOSABLE_DB !== 'yes') throw new Error('Disposable test database required')
const pool = require('../src/config/database')
const app = require('../src/app')

async function verify() {
  const server = app.listen(0, '127.0.0.1')
  let userId
  try {
    await new Promise(resolve => server.once('listening', resolve))
    const { rows } = await pool.query("INSERT INTO users(name) VALUES ('Phase 2 integration test') RETURNING id")
    userId = rows[0].id
    const token = jwt.sign({ id:userId }, process.env.JWT_SECRET)
    const base = `http://127.0.0.1:${server.address().port}/api`
    const call = async (path, method, body) => {
      const response = await fetch(base + path, { method, headers: { authorization:`Bearer ${token}`, 'content-type':'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) })
      const payload = await response.json()
      assert.ok(response.ok, JSON.stringify(payload))
      return payload.data
    }
    const answers = {room:'bedroom',floor:2,sun:'medium',size:'small',area:'window',city:'pune'}
    assert.deepEqual(await call('/users/growing-conditions','PUT',answers), answers)
    assert.deepEqual(await call('/users/growing-conditions','GET'), answers)
    const quiz = await call('/recommend','POST',answers)
    assert.ok(quiz.length > 0)
    const chat = await call('/chat','POST',{message:'Pune',flowState:{flow:'recommend',step:'city',answers}})
    assert.equal(chat.recommendations[0].id,quiz[0].id)
    for (const plant of [quiz[0],chat.recommendations[0]]) {
      await call('/plants/user-plants','POST',{plant_id:plant.id,room:'Bedroom',recommendation_request_id:plant.recommendationRequestId,allow_duplicate:true})
    }
    const tracked = await pool.query(`SELECT r.source, count(*)::int AS count FROM recommendation_events e JOIN recommendation_requests r ON r.id=e.request_id WHERE r.user_id=$1 GROUP BY r.source ORDER BY r.source`,[userId])
    assert.deepEqual(tracked.rows,[{source:'chat',count:1},{source:'quiz',count:1}])
    const searched = await pool.query("SELECT scientific_name FROM plant_knowledge WHERE search_document @@ plainto_tsquery('simple','Monstera')")
    assert.ok(searched.rows.length > 0)
    console.log('Real PostgreSQL profile, quiz, chat, linked events and retrieval passed.')
  } finally {
    if (userId) await pool.query('DELETE FROM users WHERE id=$1',[userId])
    await new Promise(resolve => server.close(resolve))
    await pool.end()
  }
}
verify().catch(error => { console.error(error); process.exitCode=1 })
