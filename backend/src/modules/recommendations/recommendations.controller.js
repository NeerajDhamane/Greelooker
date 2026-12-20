const pool = require('../../config/database')
const asyncHandler = require('../../middleware/async-handler')
const { ok } = require('../../utils/api-response')
const { scorePlant } = require('./recommendation.engine')

// ── GET RECOMMENDATIONS ───────────────────────────────────────────
const getRecommendations = asyncHandler(async (req, res) => {
  const answers = req.body

  const result = await pool.query(
    `SELECT id, name, emoji, scientific_name, image_url, description, category, care_level,
            water_freq, sunlight, size_category, light_requirement, humidity_preference,
            air_purifying, wind_tolerant, suitable_rooms, placement_tips
     FROM plants
     WHERE light_requirement IS NOT NULL` // excludes rows without full recommendation attributes
  )

  const scored = result.rows
    .map((plant) => {
      const { score, why } = scorePlant(plant, answers)
      return {
        id: plant.id,
        name: plant.name,
        emoji: plant.emoji,
        scientificName: plant.scientific_name,
        imageUrl: plant.image_url,
        description: plant.description,
        careLevel: plant.care_level,
        waterFreq: plant.water_freq,
        sunlight: plant.sunlight,
        sizeCategory: plant.size_category,
        airPurifying: plant.air_purifying,
        placementTips: plant.placement_tips,
        matchScore: score,
        why,
      }
    })
    .sort((a, b) => b.matchScore - a.matchScore)

  ok(res, scored)
})

module.exports = { getRecommendations }
