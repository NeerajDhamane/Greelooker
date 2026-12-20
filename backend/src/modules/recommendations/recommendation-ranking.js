const pool = require('../../config/database')
const { scorePlant } = require('./recommendation.engine')
const { rankWithAi } = require('./ai-client')
const { variantFor, personalize, getSignals } = require('./personalization')
const {learningSince}=require('../users/ai-consent')

function scoreImported(facts, answers) {
  if (!facts || facts.is_container_friendly !== 'true') return null
  const indoor = facts.category === 'houseplant'
  if (answers.room !== 'balcony' && !indoor) return null
  if (answers.room === 'balcony' && indoor) return null
  const sunlight = facts.sun_requirement.toLowerCase()
  const lightMatches = answers.sun === 'direct' ? sunlight.startsWith('full sun')
    : ['medium', 'bright'].includes(answers.sun) && /partial (shade|sun)|full shade/.test(sunlight)
  if (!lightMatches) return null
  // Source fields describe container and light suitability. Local climate,
  // indoor mature size and high-floor wind tolerance still need validation.
  if (answers.room === 'balcony' && answers.floor >= 10) return null
  const difficulty = facts.growing_difficulty?.toLowerCase() || ''
  const easyCare = /easy|beginner/.test(difficulty)
  const height = facts.plant_height?.match(/^(\d+(?:\.\d+)?)(?:\s*[-–]\s*(\d+(?:\.\d+)?))?\s*(feet|ft|inches|in\b)/i)
  const feet = height ? Number(height[2] || height[1]) / (/^in/i.test(height[3]) ? 12 : 1) : null
  if (feet !== null && answers.size === 'small' && feet > 4) return null
  const sizeFit = feet !== null && (answers.size === 'large' || feet <= (answers.size === 'small' ? 4 : 7))
  const score = 50 + (easyCare ? 5 : 0) + (sizeFit ? 10 : 0)
  return { score, why: `Container-friendly; source lists ${facts.sun_requirement}.${sizeFit ? ' Reported height fits the available space.' : ''} Check local climate before choosing.` }
}

async function rankPlants(answers, useFeedback = true) {
  const { rows } = await pool.query(`SELECT p.*, k.facts AS knowledge, s.available AS purchase_available FROM plants p
    LEFT JOIN plant_shop_availability s ON s.plant_id=p.id
    LEFT JOIN LATERAL (SELECT facts FROM plant_knowledge WHERE plant_id = p.id ORDER BY source_key LIMIT 1) k ON true
    WHERE p.light_requirement IS NOT NULL OR k.facts IS NOT NULL`)
  const candidates = rows.flatMap(plant => {
    const match = plant.light_requirement ? scorePlant(plant, answers) : scoreImported(plant.knowledge, answers)
    return match ? [{ plant, ...match }] : []
  })
  const aiRanked = await rankWithAi(answers, candidates, undefined, useFeedback)
  return aiRanked ?? candidates.sort((a,b) => b.score - a.score || a.plant.id - b.plant.id).slice(0, 50)
}

async function rankForUser(answers,userId) {
  const consent=await learningSince(userId)
  const variant=consent?variantFor(userId):'control'
  const ranked = await rankPlants(answers,variant==='personalized')
  return { ranked: variant === 'personalized' ? personalize(ranked,await getSignals(userId)) : ranked, variant }
}
module.exports = { rankPlants, rankForUser, scoreImported }
