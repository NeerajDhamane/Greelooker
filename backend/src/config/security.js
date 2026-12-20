// Only trust the explicitly configured number of proxy hops. The default is
// direct connections, which prevents clients from spoofing forwarded IPs.
function getSecurityConfig(env = process.env) {
  const production = env.NODE_ENV === 'production'
  const rawHops = env.TRUST_PROXY_HOPS || '0'
  if (!/^[0-5]$/.test(rawHops)) throw new Error('TRUST_PROXY_HOPS must be an integer from 0 to 5')

  if (production) {
    if (!env.JWT_SECRET || env.JWT_SECRET.length < 32 || env.JWT_SECRET.startsWith('replace_')) {
      throw new Error('Production requires a JWT_SECRET of at least 32 characters')
    }
    if (!env.CORS_ORIGIN) throw new Error('Production requires CORS_ORIGIN')
  }

  const origins = (env.CORS_ORIGIN || 'http://localhost:5173').split(',').map(value => value.trim()).filter(Boolean)
  if (!origins.length) throw new Error('CORS_ORIGIN must contain at least one origin')
  for (const origin of origins) {
    let url
    try { url = new URL(origin) } catch { throw new Error('CORS_ORIGIN must contain valid origins') }
    if (!['http:', 'https:'].includes(url.protocol) || url.origin !== origin || (production && url.protocol !== 'https:')) {
      throw new Error('CORS_ORIGIN must contain origins without paths; production requires HTTPS')
    }
  }
  return { origins, trustProxyHops: Number(rawHops) }
}

module.exports = { getSecurityConfig }
