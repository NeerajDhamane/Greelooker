const assert = require('node:assert/strict')
const { before, after, test } = require('node:test')

process.env.NODE_ENV = 'test'
process.env.JWT_SECRET = 'migration-tests-only-not-a-deployment-secret'
process.env.CORS_ORIGIN = 'http://localhost:5173'

// Exercise real Express routing, auth, validators and response formatting.
// Only the database boundary is replaced; no developer database is contacted.
const plant = {
  id: 1, name: 'Snake Plant', emoji: '🌿', care_level: 'low',
  light_requirement: 'low', humidity_preference: 'low', size_category: 'small',
  suitable_rooms: ['bedroom'], wind_tolerant: true,
}
const queries = []
const dbFile = require.resolve('../src/config/database')
require.cache[dbFile] = {
  id: dbFile, filename: dbFile, loaded: true,
  exports: {
    query: async (sql, params) => {
      queries.push({ sql, params })
      if (/FROM plants/.test(sql)) return { rows: [plant] }
      throw new Error('Unexpected database operation in migration smoke test')
    },
  },
}
const app = require('../src/app')
const jwt = require('jsonwebtoken')
const token = jwt.sign({ id: 123 }, process.env.JWT_SECRET, { expiresIn: '5m' })
let server
let base

before(async () => {
  server = await new Promise((resolve) => {
    const listener = app.listen(0, '127.0.0.1', () => resolve(listener))
  })
  base = `http://127.0.0.1:${server.address().port}`
})
after(async () => {
  await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()))
})

async function request(url, { method = 'GET', body, authenticated = false, headers = {} } = {}) {
  const response = await fetch(base + url, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(authenticated ? { Authorization: `Bearer ${token}` } : {}),
      ...headers,
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  })
  return { response, data: await response.json() }
}

test('health response and allowed CORS origin survive the move', async () => {
  const { response, data } = await request('/', { headers: { Origin: 'http://localhost:5173' } })
  assert.equal(response.status, 200)
  assert.equal(response.headers.get('access-control-allow-origin'), 'http://localhost:5173')
  assert.deepEqual(data, { success: true, data: { message: '🌿 GreeLooker API is running' } })
})

test('unknown routes preserve the error envelope', async () => {
  const { response, data } = await request('/missing-route')
  assert.equal(response.status, 404)
  assert.equal(data.success, false)
  assert.equal(data.message, 'Route not found: /missing-route')
})

for (const [method, route] of [
  ['GET', '/api/auth/me'], ['GET', '/api/plants/user-plants/me'],
  ['GET', '/api/users/profile'], ['GET', '/api/users/care-tasks'],
  ['GET', '/api/orders'], ['GET', '/api/gifting/enquiry'],
  ['POST', '/api/recommend'], ['POST', '/api/chat'],
]) {
  test(`${method} ${route} still requires authentication`, async () => {
    const beforeCount = queries.length
    const { response, data } = await request(route, { method })
    assert.equal(response.status, 401)
    assert.equal(data.success, false)
    assert.equal(queries.length, beforeCount)
  })
}

for (const route of ['/api/auth/login', '/api/auth/register', '/api/commercials/quote']) {
  test(`${route} rejects invalid input before accessing the database`, async () => {
    const beforeCount = queries.length
    const { response, data } = await request(route, { method: 'POST', body: {} })
    assert.equal(response.status, 400)
    assert.equal(data.success, false)
    assert.ok(data.errors.length > 0)
    assert.equal(queries.length, beforeCount)
  })
}

test('catalog route reaches the relocated controller', async () => {
  const { response, data } = await request('/api/plants')
  assert.equal(response.status, 200)
  assert.deepEqual(data, { success: true, data: [plant] })
})

test('quiz and final chat recommendation share the relocated scoring engine', async () => {
  const answers = { room: 'bedroom', floor: 2, sun: 'low', size: 'small', area: 'corner', city: 'delhi' }
  const quiz = await request('/api/recommend', { method: 'POST', body: answers, authenticated: true })
  assert.equal(quiz.response.status, 200)
  assert.equal(quiz.data.data[0].matchScore, 98)
  assert.equal(quiz.data.data[0].name, 'Snake Plant')
  const chat = await request('/api/chat', {
    method: 'POST', authenticated: true,
    body: { message: 'Delhi', flowState: { flow: 'recommend', step: 'city', answers } },
  })
  assert.equal(chat.response.status, 200)
  assert.match(chat.data.data.reply, /Snake Plant.*98% match/)
  assert.equal(chat.data.data.flowState, null)
})

test('uncommitted chatbot greeting and validation remain available', async () => {
  const valid = await request('/api/chat', { method: 'POST', authenticated: true, body: { message: 'hello' } })
  assert.equal(valid.response.status, 200)
  assert.match(valid.data.data.reply, /Hey!/)
  const invalid = await request('/api/chat', { method: 'POST', authenticated: true, body: { message: '' } })
  assert.equal(invalid.response.status, 400)
})
