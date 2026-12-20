const asyncHandler = require('../../middleware/async-handler')
const { ok } = require('../../utils/api-response')
const { rankForUser } = require('./recommendation-ranking')
const { candidateFor } = require('./ai-client')
const { recordRecommendations } = require('./recommendation-tracking')

const getRecommendations = asyncHandler(async (req, res) => {
  const { ranked, variant } = await rankForUser(req.body,req.user.id)
  const results = ranked.map(({ plant, score, why }) => ({
    id: plant.id, name: plant.name, emoji: plant.emoji, scientificName: plant.scientific_name,
    imageUrl: plant.image_url, description: plant.description, careLevel: plant.care_level,
    waterFreq: plant.water_freq, sunlight: plant.sunlight, sizeCategory: plant.size_category,
    airPurifying: plant.air_purifying, placementTips: plant.placement_tips,
    matchScore: score, why, purchaseAvailable: plant.purchase_available === true, sourceUrl: plant.knowledge?.url,
  }))
  const requestId = await recordRecommendations(req.user.id, 'quiz', req.body, results.map((item,index)=>({...item,features:candidateFor(ranked[index].plant)})), ranked[0]?.modelVersion, variant)
  ok(res, results.map(result => ({ ...result, recommendationRequestId: requestId })))
})

module.exports = { getRecommendations }
