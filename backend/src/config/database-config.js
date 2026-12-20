const fs = require('node:fs')

function getDatabaseConfig(env = process.env) {
  const production = env.NODE_ENV === 'production'
  const mode = env.DB_SSL_MODE || (production || env.DATABASE_URL ? 'verify-full' : 'disable')
  if (!['disable', 'verify-full','render-private'].includes(mode) || (production && mode==='disable')) {
    throw new Error('Production databases require verified TLS or the explicitly scoped Render private TLS mode')
  }
  const config = {}
  if (env.DATABASE_URL) {
    const uri = new URL(env.DATABASE_URL)
    if (!['postgres:', 'postgresql:'].includes(uri.protocol)) throw new Error('Invalid DATABASE_URL protocol')
    // pg connection-string SSL options override the explicit SSL configuration.
    for (const key of ['sslmode', 'sslcert', 'sslkey', 'sslrootcert', 'ssl', 'uselibpqcompat']) {
      if (uri.searchParams.has(key)) throw new Error('Set database TLS using DB_SSL_MODE and DB_SSL_CA_FILE')
    }
    if(mode==='render-private'&&(env.RENDER!=='true'||!/^dpg-[a-z0-9]+-a$/.test(uri.hostname)))throw new Error('render-private TLS is restricted to Render internal database hosts')
    config.connectionString = env.DATABASE_URL
  } else {
    if(mode==='render-private')throw new Error('render-private TLS requires the Render internal DATABASE_URL')
    if (production && (!env.DB_HOST || !env.DB_NAME || !env.DB_USER || !env.DB_PASSWORD)) {
      throw new Error('Production requires DATABASE_URL or explicit database credentials')
    }
    Object.assign(config, {user:env.DB_USER, host:env.DB_HOST, database:env.DB_NAME, password:env.DB_PASSWORD, port:env.DB_PORT})
  }
  const max = Number(env.DB_POOL_MAX || 10)
  if (!Number.isInteger(max) || max < 1 || max > 50) throw new Error('DB_POOL_MAX must be between 1 and 50')
  const ca = env.DB_SSL_CA_FILE ? fs.readFileSync(env.DB_SSL_CA_FILE, 'utf8') : undefined
  return {
    ...config, ssl:mode==='verify-full'?{rejectUnauthorized:true,...(ca?{ca}:{})}:mode==='render-private'?{rejectUnauthorized:false}:false,
    max, connectionTimeoutMillis:5000, idleTimeoutMillis:30000,
    statement_timeout:30000, lock_timeout:10000, application_name:'greelooker',
  }
}

module.exports = {getDatabaseConfig}
