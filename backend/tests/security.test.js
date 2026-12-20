const assert = require('node:assert/strict')
const { test, before, after } = require('node:test')
const { getSecurityConfig } = require('../src/config/security')

test('production requires explicit secure configuration', () => {
  assert.throws(() => getSecurityConfig({ NODE_ENV: 'production' }), /JWT_SECRET/)
  const env = { NODE_ENV: 'production', JWT_SECRET: 'x'.repeat(48) }
  assert.throws(() => getSecurityConfig(env), /CORS_ORIGIN/)
  assert.throws(() => getSecurityConfig({ ...env, CORS_ORIGIN: 'http://example.com' }), /HTTPS/)
  assert.throws(() => getSecurityConfig({ ...env, CORS_ORIGIN: '*' }), /CORS_ORIGIN/)
  assert.throws(() => getSecurityConfig({ ...env, CORS_ORIGIN: 'https://example.com/path' }), /CORS_ORIGIN/)
  assert.throws(() => getSecurityConfig({ ...env, CORS_ORIGIN: 'https://example.com', TRUST_PROXY_HOPS: 'true' }), /TRUST_PROXY_HOPS/)
  assert.deepEqual(getSecurityConfig({ ...env, CORS_ORIGIN: 'https://example.com, https://shop.example.com', TRUST_PROXY_HOPS: '1' }), {
    origins: ['https://example.com', 'https://shop.example.com'], trustProxyHops: 1,
  })
  assert.equal(getSecurityConfig({}).trustProxyHops, 0)
})

process.env.NODE_ENV = 'production'
process.env.JWT_SECRET = 'test-only-production-secret-'.repeat(3)
process.env.CORS_ORIGIN = 'https://example.com'
process.env.TRUST_PROXY_HOPS = '1'
const queries = []
const dbFile = require.resolve('../src/config/database')
require.cache[dbFile] = { id: dbFile, filename: dbFile, loaded: true, exports: {
  query: async (sql, params) => {
    queries.push({ sql, params })
    if (sql.startsWith('SELECT id FROM users')) return { rows: params[0] === '9876543210' ? [{ id: 1 }] : [] }
    if (sql.startsWith('UPDATE users SET password_reset_token')) return { rows: [] }
    throw new Error('Unexpected query')
  },
} }
const app = require('../src/app')
let server
let base
before(async () => {
  server = await new Promise(resolve => {
    const listener = app.listen(0, '127.0.0.1', () => resolve(listener))
  })
  base = `http://127.0.0.1:${server.address().port}`
})
after(async () => { await new Promise(resolve => server.close(resolve)) })

test('security headers, proxy configuration and CORS rejection', async () => {
  assert.equal(app.get('trust proxy'), 1)
  const allowed = await fetch(base, { headers: { Origin: 'https://example.com' } })
  assert.equal(allowed.status, 200)
  assert.equal(allowed.headers.get('x-content-type-options'), 'nosniff')
  assert.equal(allowed.headers.get('access-control-allow-origin'), 'https://example.com')
  const denied = await fetch(base, { headers: { Origin: 'https://other.example' } })
  assert.equal(denied.status, 403)
  assert.equal(denied.headers.get('access-control-allow-origin'), null)
  const body = await denied.json()
  assert.equal(body.success, false)
  assert.equal(body.stack, undefined)
})

test('password reset never exposes tokens in production or when environment is unset', async () => {
  const submit = phone => fetch(`${base}/api/auth/forgot-password`, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ phone }),
  }).then(response => response.json())
  const known = await submit('9876543210')
  const unknown = await submit('9123456789')
  assert.deepEqual(known, unknown)
  assert.equal(known.data.devResetLink, undefined)
  assert.equal(queries.some(query=>query.sql.startsWith('UPDATE users SET password_reset_token')),false)
  delete process.env.NODE_ENV
  try { assert.equal((await submit('9876543210')).data.devResetLink, undefined) }
  finally { process.env.NODE_ENV = 'production' }
})

test('explicit development mode retains the local reset link', async () => {
  process.env.NODE_ENV = 'development'
  try {
    const response = await fetch(`${base}/api/auth/forgot-password`, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ phone: '9876543210' }),
    })
    const body = await response.json()
    assert.match(body.data.devResetLink, /^https:\/\/example\.com\/reset-password\?token=[a-f0-9]{64}$/)
  } finally { process.env.NODE_ENV = 'production' }
})
