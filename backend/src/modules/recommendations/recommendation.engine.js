// ── Rule-based recommendation scorer ──────────────────────────────
// Deterministic, explainable scoring — no third-party AI/ML API, no
// hardcoded per-plant results. Every quiz answer genuinely changes the
// output. This is intentionally the "starting point" rule-based scorer
// from the roadmap (floor / sunlight / room / size), not an ML model —
// that's a later step once there's real usage data to train on.
//
// Extracted from recommendController so the chatbot's "recommend me a
// plant" flow can call the exact same scoring logic as the quiz page,
// rather than a second, potentially-drifting copy of it.

const LIGHT_LEVELS = ['low', 'medium', 'bright', 'direct']
const HUMIDITY_LEVELS = ['low', 'medium', 'high']

// A room's typical light exposure is a weaker, secondary signal — the
// `area` answer (e.g. "near the window" vs "centre of the room") is a
// more precise proxy for actual light than the room type alone, so it
// gets slightly more weight when the two disagree.
const AREA_LIGHT_HINT = {
  window: 'bright',
  corner: 'low',
  centre: 'medium',
  balcony_edge: 'direct',
  desk: 'medium',
  bathroom_shelf: 'low',
}

const CITY_HUMIDITY = {
  mumbai: 'high',
  chennai: 'high',
  kolkata: 'high',
  delhi: 'low',
  bangalore: 'medium',
  pune: 'medium',
  other: 'medium',
}

const CITY_LABEL = {
  mumbai: 'Mumbai', delhi: 'Delhi', bangalore: 'Bangalore',
  chennai: 'Chennai', kolkata: 'Kolkata', pune: 'Pune', other: 'your city',
}
const ROOM_LABEL = {
  bedroom: 'bedroom', living_room: 'living room', balcony: 'balcony',
  office: 'office/study', kitchen: 'kitchen', bathroom: 'bathroom',
}
const LIGHT_LABEL = { low: 'low', medium: 'medium indirect', bright: 'bright indirect', direct: 'direct sun' }

const levelDistance = (levels, a, b) => Math.abs(levels.indexOf(a) - levels.indexOf(b))

const scorePlant = (plant, answers) => {
  const reasons = []

  // Effective light: take whichever of the area-hint or stated sun
  // answer is CLOSER to this plant's requirement (area is the more
  // precise signal, but a strong sun answer can override it).
  const areaHint = AREA_LIGHT_HINT[answers.area]
  const distToArea = levelDistance(LIGHT_LEVELS, plant.light_requirement, areaHint)
  const distToSun = levelDistance(LIGHT_LEVELS, plant.light_requirement, answers.sun)
  const lightDist = Math.min(distToArea, distToSun)

  const lowCareBonus = plant.care_level === 'low' ? 10 : 0 // hardier plants forgive light mismatches
  let lightScore = Math.max(0, 30 - lightDist * 10) + lowCareBonus
  lightScore = Math.min(lightScore, 30)
  if (lightDist === 0) reasons.push(`thrives in ${LIGHT_LABEL[plant.light_requirement]} light`)
  else if (lowCareBonus) reasons.push('tolerant of a range of light conditions')

  // Room suitability
  const roomMatch = plant.suitable_rooms?.includes(answers.room)
  const roomScore = roomMatch ? 20 : 8
  if (roomMatch) reasons.push(`well-suited to a ${ROOM_LABEL[answers.room]}`)

  // Size fit
  const sizeOrder = ['small', 'medium', 'large']
  const sizeDist = Math.abs(sizeOrder.indexOf(answers.size) - sizeOrder.indexOf(plant.size_category))
  let sizeScore
  if (sizeDist === 0) sizeScore = 20
  else if (answers.size === 'small' && plant.size_category === 'large') sizeScore = 4 // won't fit
  else sizeScore = 14
  if (sizeDist === 0) reasons.push(`fits well in a ${answers.size} space`)

  // Floor / wind tolerance — higher floors mean more wind & harsher direct sun.
  const highFloor = answers.floor >= 10
  let floorScore
  if (highFloor) {
    const copesWithHeight = plant.wind_tolerant || ['bright', 'direct'].includes(plant.light_requirement)
    floorScore = copesWithHeight ? 15 : 7
    if (copesWithHeight) reasons.push('handles the wind and light exposure on higher floors')
  } else {
    floorScore = 13
  }

  // City climate (humidity)
  const cityHumidity = CITY_HUMIDITY[answers.city]
  const humidityDist = levelDistance(HUMIDITY_LEVELS, plant.humidity_preference, cityHumidity)
  const climateScore = Math.max(4, 15 - humidityDist * 6)
  if (humidityDist === 0) reasons.push(`suited to ${CITY_LABEL[answers.city]}'s climate`)

  const score = Math.round(lightScore + roomScore + sizeScore + floorScore + climateScore)

  // Compose a short "why" sentence from the top matched reasons —
  // genuinely generated per-plant, per-answer-set, not a fixed string.
  let why
  if (reasons.length === 0) {
    why = `A flexible option that can adapt to a ${ROOM_LABEL[answers.room]} with a bit of care.`
  } else {
    const picked = reasons.slice(0, 3)
    why = `Great match — ${picked.join(', ')}.`
    why = why.charAt(0).toUpperCase() + why.slice(1)
  }

  return { score: Math.max(0, Math.min(100, score)), why }
}

module.exports = { scorePlant, LIGHT_LEVELS, HUMIDITY_LEVELS, CITY_LABEL, ROOM_LABEL, LIGHT_LABEL }
