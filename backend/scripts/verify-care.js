const assert = require('node:assert/strict')
const jwt = require('jsonwebtoken')
const { once } = require('node:events')
if (process.env.NODE_ENV !== 'test' || process.env.PHASE2_DISPOSABLE_DB !== 'yes') throw Error('Disposable test database required')
const pool = require('../src/config/database')
const app = require('../src/app')
const { schedule } = require('../src/modules/notifications/scheduler')
const actions = ['watered', 'fertilised', 'misted', 'rotated', 'repotted']

async function verify() {
  const server = app.listen(0, '127.0.0.1')
  let users = []
  try {
    await once(server, 'listening')
    users = (await pool.query("INSERT INTO users(name) VALUES ('Care A'),('Care B') RETURNING id")).rows.map(row => row.id)
    const call = async (path, method = 'GET', body, status = 200, user = users[0]) => {
      const response = await fetch('http://127.0.0.1:' + server.address().port + '/api' + path, {
        method,
        headers: { authorization: 'Bearer ' + jwt.sign({ id: user }, process.env.JWT_SECRET), 'content-type': 'application/json' },
        body: body === undefined ? undefined : JSON.stringify(body),
      })
      const payload = await response.json()
      assert.equal(response.status, status, JSON.stringify(payload))
      return payload.data
    }
    const catalog = await call('/plants/catalog/search?q=Ficus')
    assert.ok(catalog.length)
    const species = (await pool.query('SELECT id,water_interval_days FROM plants WHERE water_interval_days>0 LIMIT 1')).rows[0]
    const input = { plant_id: species.id, room: 'Balcony', nickname: 'Fern friend', acquisition_key: 'care1' }
    const first = await call('/plants/user-plants', 'POST', input, 201)
    assert.equal((await call('/plants/user-plants', 'POST', input, 201)).id, first.id)
    await call('/plants/user-plants', 'POST', {...input, acquisition_key: 'care2'}, 409)
    const duplicate = await call('/plants/user-plants', 'POST', {...input, acquisition_key: 'care2', allow_duplicate: true}, 201)
    assert.notEqual(duplicate.id, first.id)
    await call('/plants/user-plants', 'POST', {...input, nickname: 'Other', acquisition_key: 'care3'}, 201)
    const collection = '/plants/user-plants/me'
    const plant = async () => (await call(collection)).find(row => row.id === first.id)
    assert.equal((await plant()).schedules.find(row => row.action === 'watered').intervalDays, species.water_interval_days)
    const update = { room: 'Bedroom', nickname: 'Window plant', notes: 'Clay pot', revision: 0, schedules: Object.fromEntries(actions.map(action => [action, 2])) }
    const endpoint = '/plants/user-plants/' + first.id
    await call(endpoint, 'PUT', update, 404, users[1])
    await call(endpoint, 'PUT', update)
    await call(endpoint, 'PUT', update, 409)
    assert.equal((await plant()).room, 'Bedroom')
    assert.equal((await plant()).notes, 'Clay pot')
    const logEndpoint = '/users/care-log'
    const performed = new Date(Date.now() - 5 * 86400000).toISOString()
    const logs = []
    for (const action of actions) {
      const body = { user_plant_id: first.id, action, performed_at: performed, request_key: action }
      const log = await call(logEndpoint, 'POST', body, 201)
      assert.equal((await call(logEndpoint, 'POST', body, 201)).id, log.id)
      logs.push(log)
    }
    await call(logEndpoint, 'POST', {user_plant_id: first.id,action:'watered'}, 404, users[1])
    assert.equal((await call(logEndpoint, 'GET', undefined, 200, users[1])).length, 0)
    let page = await call(logEndpoint + '?limit=2&plantId=' + first.id)
    assert.equal(page.length, 2)
    const cursor = page.at(-1)
    const next = await call(logEndpoint + '?limit=2&plantId=' + first.id + '&before=' + encodeURIComponent(cursor.cursorAt) + '&beforeId=' + cursor.id)
    assert.equal(next.length, 2)
    assert.ok(next.every(row => !page.some(old => old.id === row.id)))
    const edit = { action:'repotted',note:'New pot',performed_at:performed,revision:0 }
    await call(logEndpoint+'/'+logs[4].id,'PUT',edit,404,users[1])
    const changed = await call(logEndpoint+'/'+logs[4].id,'PUT',edit)
    assert.equal(changed.revision,1)
    await call(logEndpoint+'/'+logs[4].id,'DELETE',undefined,400)
    await call(logEndpoint+'/'+logs[4].id+'?revision=0','DELETE',undefined,409)
    await call(logEndpoint+'/'+logs[4].id+'?revision=1','DELETE')
    const tasks = await call('/users/care-tasks')
    const task = tasks.find(row => row.userPlantId===first.id && row.action==='misted')
    assert.ok(task)
    const done = {user_plant_id:first.id,action:'misted',expected_due_at:task.dueAt,request_key:'task-mist'}
    const results = await Promise.all([call(logEndpoint,'POST',done,201),call(logEndpoint,'POST',done,201)])
    assert.equal(results[0].id,results[1].id)
    await call(logEndpoint,'POST',{...done,request_key:'another-mist'},409)
    await pool.query('INSERT INTO notification_preferences(user_id,care_reminder) VALUES ($1,true) ON CONFLICT(user_id) DO UPDATE SET care_reminder=true',[users[0]])
    const at = new Date(Date.now()+86400000)
    at.setUTCHours(10,0,0,0)
    await schedule(at); await schedule(at)
    assert.equal((await pool.query("SELECT count(*)::int AS count FROM notification_inbox WHERE user_id=$1 AND kind='care_due'",[users[0]])).rows[0].count,1)
    await call(endpoint,'PUT',{...update,revision:1,schedules:{...update.schedules,watered:null}})
    assert.equal((await plant()).schedules.find(row=>row.action==='watered').nextDueAt,null)
    assert.ok(!(await call('/users/care-tasks')).some(row=>row.userPlantId===first.id&&row.action==='watered'))
    console.log('Care API: catalog, duplicates, isolation, default/custom schedules, five care actions, exact pagination, optimistic edits, task replay and reminder deduplication passed.')
  } finally {
    if (users.length) await pool.query('DELETE FROM users WHERE id=ANY($1::int[])',[users])
    await new Promise(resolve => server.close(resolve))
    await pool.end()
  }
}
verify().catch(error=>{console.error(error);process.exitCode=1})
