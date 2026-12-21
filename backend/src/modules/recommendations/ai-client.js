const { createHash } = require('node:crypto')
const sourceCatalog = new Map(require('../../../../ai/data/plants.json').map(row=>[row.url,row]))
const DEFAULT_TIMEOUT = 1500
const COOLDOWN = 30_000
const serviceUrl=()=>process.env.AI_SERVICE_URL||(process.env.AI_SERVICE_HOSTPORT?'http://'+process.env.AI_SERVICE_HOSTPORT:'http://127.0.0.1:8000')

function createAiClient({ url, token, timeout = DEFAULT_TIMEOUT, fetchImpl = fetch, clock = Date.now }) {
  const endpoint = new URL(url)
  if (!['http:', 'https:'].includes(endpoint.protocol) || endpoint.username || endpoint.password || endpoint.pathname !== '/' || endpoint.search || endpoint.hash) throw new Error('AI_SERVICE_URL must be an HTTP(S) origin')
  if (typeof token !== 'string' || token.length < 32) throw new Error('GL_AI_TOKEN must contain at least 32 characters')
  if (!Number.isInteger(timeout) || timeout < 100 || timeout > 10000) throw new Error('AI_TIMEOUT_MS must be between 100 and 10000')
  let failures = 0
  let openUntil = 0
  let probing = false

  async function request(route, body, validate) {
    if (clock() < openUntil || probing) return null
    const probe = failures >= 3
    if (probe) probing = true
    try {
      const response = await fetchImpl(new URL(route, endpoint), {
        method: 'POST', redirect: 'error', signal: AbortSignal.timeout(timeout),
        headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
        body: JSON.stringify(body),
      })
      if (!response.ok) throw new Error('AI service failed')
      const data = validate(await response.json())
      failures = 0
      openUntil = 0
      return data
    } catch {
      failures++
      if (failures >= 3) openUntil = clock() + COOLDOWN
      return null
    } finally {
      if (probe) probing = false
    }
  }

  return { request }
}

let client
function getAiClient() {
  if (process.env.AI_RECOMMENDER_ENABLED !== 'true') return null
  if (!client) client = createAiClient({ url:serviceUrl(), token:process.env.GL_AI_TOKEN, timeout:Number(process.env.AI_TIMEOUT_MS || DEFAULT_TIMEOUT) })
  return client
}

function candidateFor(plant) {
  if (!plant.light_requirement) {
    const facts = plant.knowledge
    const keys = ['category','is_container_friendly','sun_requirement','water_requirement','plant_height','growing_difficulty']
    const sourceDigest = createHash('sha256').update(JSON.stringify(keys.map(key => facts[key] ?? null))).digest('hex')
    return { id:plant.id, source_url:facts.url, source_digest:sourceDigest }
  }
  return { id:plant.id, light_requirement:plant.light_requirement, size_category:plant.size_category,
    humidity_preference:plant.humidity_preference, care_level:plant.care_level, wind_tolerant:plant.wind_tolerant,
    suitable_rooms:plant.suitable_rooms }
}

async function rankWithAi(answers, candidates, ai = getAiClient(), useFeedback = true) {
  if (!ai || !candidates.length || candidates.length > 1500) return null
  const byId = new Map(candidates.map(item => [item.plant.id, item]))
  return ai.request('/predict/recommend', { answers, candidates:candidates.map(item => candidateFor(item.plant)), limit:50, use_feedback:useFeedback }, data => {
    if (!/^gl-local-[a-f0-9]{16}$/.test(data?.model_version) || !Array.isArray(data.results) || data.results.length !== Math.min(candidates.length, 50)) throw new Error('Invalid model response')
    const seen = new Set()
    const results = data.results.map(result => {
      const original = byId.get(result.id)
      if (!original || seen.has(result.id) || !Number.isInteger(result.score) || result.score < 0 || result.score > 100) throw new Error('Invalid ranked candidate')
      seen.add(result.id)
      let why = original.why
      if (!original.plant.light_requirement) {
        const facts = original.plant.knowledge
        const evidenceKeys = ['url','name','scientific_name','sun_requirement','water_requirement','plant_height']
        if (evidenceKeys.some(key=>result.evidence?.[key] !== facts[key]) || result.why !== original.why) throw new Error('Invalid recommendation evidence')
        why = result.why
      }
      return { plant:original.plant, score:result.score, why, modelVersion:data.model_version }
    })
    return results.sort((a,b) => b.score-a.score || a.plant.id-b.plant.id)
  })
}

async function answerWithAi(query, field, ai = getAiClient()) {
  if (!ai) return null
  return ai.request('/answer/care', { query, field }, data => {
    if (data?.answer === null) return data.status === 'ambiguous' ? { ambiguous:true } : null
    const answer = data?.answer
    const source = sourceCatalog.get(answer?.evidence?.url)
    if (!source || !['water_requirement','sun_requirement'].includes(field) ||
        answer.evidence.name !== source.name || answer.evidence.scientific_name !== source.scientific_name ||
        answer.evidence[field] !== source[field] || answer.reply !== `${source.name}: ${source[field]}`) throw new Error('Invalid care answer')
    return answer
  })
}

module.exports = { createAiClient, rankWithAi, answerWithAi, getAiClient, candidateFor, serviceUrl }
