const pool = require('../../config/database')
const asyncHandler = require('../../middleware/async-handler')
const { ok } = require('../../utils/api-response')
const { classifyIntent, extractRecommendField } = require('./chat.intents')
const { scorePlant } = require('../recommendations/recommendation.engine')
const { computeCareStatus } = require('../../utils/care-status')
const { GENERIC_WATERING_TIP, GENERIC_LIGHT_TIP, PROBLEM_TIPS } = require('./chat.faq')

const STEP_ORDER = ['room', 'floor', 'sun', 'size', 'area', 'city']

const STEP_QUESTIONS = {
  room:  "What kind of room is it for? (e.g. bedroom, living room, office, kitchen, bathroom, balcony)",
  floor: "Which floor are you on? (just the number, or 'ground')",
  sun:   "How much sunlight does the space get — low, medium, bright, or direct sun?",
  size:  "How big is the space — small, medium, or large?",
  area:  "Where would the plant sit — near a window, in a corner, centre of the room, on a desk, balcony edge, or bathroom shelf?",
  city:  "Which city are you in?",
}

// Finds the longest catalog/owned-plant name that appears in the
// message, so "how do I care for my snake plant" doesn't accidentally
// match a shorter unrelated name first.
const findPlantMention = (message, plants) => {
  const text = message.toLowerCase()
  const matches = plants.filter((p) => text.includes(p.name.toLowerCase()))
  if (matches.length === 0) return null
  return matches.sort((a, b) => b.name.length - a.name.length)[0]
}

const askStep = (step) => STEP_QUESTIONS[step]

const runRecommendFlow = async (message, flowState) => {
  const { step, answers } = flowState
  const value = extractRecommendField(step, message)

  if (value === null) {
    return {
      reply: `Sorry, I didn't quite catch that. ${askStep(step)}`,
      flowState,
    }
  }

  const newAnswers = { ...answers, [step]: value }
  const nextIndex = STEP_ORDER.indexOf(step) + 1

  if (nextIndex < STEP_ORDER.length) {
    const nextStep = STEP_ORDER[nextIndex]
    return {
      reply: askStep(nextStep),
      flowState: { flow: 'recommend', step: nextStep, answers: newAnswers },
    }
  }

  // All answers collected — score against the real catalog, same logic
  // the /recommend quiz page uses.
  const result = await pool.query(
    `SELECT id, name, emoji, care_level, size_category, light_requirement,
            humidity_preference, wind_tolerant, suitable_rooms
     FROM plants
     WHERE light_requirement IS NOT NULL`
  )

  const scored = result.rows
    .map((plant) => ({ plant, ...scorePlant(plant, newAnswers) }))
    .sort((a, b) => b.score - a.score)
    .slice(0, 3)

  const lines = scored.map(
    (s, i) => `${i + 1}. ${s.plant.emoji} **${s.plant.name}** — ${s.score}% match. ${s.why}`
  )

  return {
    reply: `Here's what I'd suggest based on your space:\n\n${lines.join('\n')}\n\nYou can add any of these from the Recommend page, or ask me something else!`,
    flowState: null,
  }
}

const sendChat = asyncHandler(async (req, res) => {
  const { message, flowState } = req.body

  if (flowState && flowState.flow === 'recommend') {
    const result = await runRecommendFlow(message, flowState)
    return ok(res, result)
  }

  const intent = classifyIntent(message)

  if (intent === 'GREETING') {
    return ok(res, {
      reply: "Hey! 🌿 I can help with watering/light tips, tell you what's due today, or recommend a plant for your space. What would you like?",
      flowState: null,
    })
  }

  if (intent === 'HELP') {
    return ok(res, {
      reply: "Here's what I can do:\n• Answer watering & light questions\n• Tell you what care tasks are due today\n• List your plants and how they're doing\n• Recommend a plant for your space — just say \"recommend a plant\"\n• Help with common problems (yellow leaves, brown tips, drooping, pests)",
      flowState: null,
    })
  }

  if (intent === 'THANKS') {
    return ok(res, { reply: "Anytime! 🌱 Let me know if you need anything else.", flowState: null })
  }

  if (intent === 'RECOMMEND_START') {
    const firstStep = STEP_ORDER[0]
    return ok(res, {
      reply: `I'd love to help you find a plant! ${askStep(firstStep)}`,
      flowState: { flow: 'recommend', step: firstStep, answers: {} },
    })
  }

  if (intent === 'MY_TASKS') {
    const result = await pool.query(
      `SELECT up.id AS user_plant_id, up.room, p.name, p.emoji, p.water_interval_days,
              COALESCE(lw.last_watered, up.added_at)
                + (p.water_interval_days || ' days')::interval AS due_date
       FROM user_plants up
       JOIN plants p ON up.plant_id = p.id
       LEFT JOIN LATERAL (
         SELECT MAX(logged_at) AS last_watered
         FROM care_logs cl
         WHERE cl.user_plant_id = up.id AND cl.action = 'watered'
       ) lw ON true
       WHERE up.user_id = $1 AND p.water_interval_days IS NOT NULL`,
      [req.user.id]
    )
    const now = Date.now()
    const due = result.rows.filter((r) => now >= new Date(r.due_date).getTime())

    if (due.length === 0) {
      return ok(res, { reply: "Nothing due today — all your plants are watered on schedule! 🌿", flowState: null })
    }
    const lines = due.map((r) => `• ${r.emoji} ${r.name} (${r.room})`)
    return ok(res, {
      reply: `You've got ${due.length} plant${due.length > 1 ? 's' : ''} due for water:\n${lines.join('\n')}`,
      flowState: null,
    })
  }

  if (intent === 'MY_PLANTS') {
    const result = await pool.query(
      `SELECT p.name, p.emoji, up.room FROM user_plants up
       JOIN plants p ON up.plant_id = p.id WHERE up.user_id = $1
       ORDER BY up.added_at DESC`,
      [req.user.id]
    )
    if (result.rows.length === 0) {
      return ok(res, { reply: "You don't have any plants added yet — want me to recommend one?", flowState: null })
    }
    const lines = result.rows.map((r) => `• ${r.emoji} ${r.name} (${r.room})`)
    return ok(res, {
      reply: `You have ${result.rows.length} plant${result.rows.length > 1 ? 's' : ''}:\n${lines.join('\n')}`,
      flowState: null,
    })
  }

  if (intent === 'PLANT_HEALTH') {
    const owned = await pool.query(
      `SELECT up.id, up.room, p.name, p.emoji, p.water_interval_days,
              COALESCE(lw.last_watered, up.added_at)
                + (p.water_interval_days || ' days')::interval AS due_date
       FROM user_plants up
       JOIN plants p ON up.plant_id = p.id
       LEFT JOIN LATERAL (
         SELECT MAX(logged_at) AS last_watered
         FROM care_logs cl
         WHERE cl.user_plant_id = up.id AND cl.action = 'watered'
       ) lw ON true
       WHERE up.user_id = $1`,
      [req.user.id]
    )

    if (owned.rows.length === 0) {
      return ok(res, { reply: "You don't have any plants added yet, so I can't check on one — want a recommendation instead?", flowState: null })
    }

    const mentioned = findPlantMention(message, owned.rows)
    if (!mentioned) {
      const names = owned.rows.map((r) => `${r.emoji} ${r.name}`).join(', ')
      return ok(res, { reply: `Which plant do you mean? You have: ${names}`, flowState: null })
    }

    const status = computeCareStatus(mentioned.water_interval_days ? mentioned.due_date : null)
    return ok(res, {
      reply: `${mentioned.emoji} ${mentioned.name} in your ${mentioned.room} — health score ${status.healthScore}%. ${status.careText}`,
      flowState: null,
    })
  }

  if (intent === 'WATERING_FAQ' || intent === 'LIGHT_FAQ') {
    const catalog = await pool.query('SELECT name, emoji, water_freq, sunlight FROM plants')
    const mentioned = findPlantMention(message, catalog.rows)

    if (mentioned) {
      const detail = intent === 'WATERING_FAQ' ? mentioned.water_freq : mentioned.sunlight
      return ok(res, { reply: `${mentioned.emoji} ${mentioned.name}: ${detail}`, flowState: null })
    }

    return ok(res, {
      reply: intent === 'WATERING_FAQ' ? GENERIC_WATERING_TIP : GENERIC_LIGHT_TIP,
      flowState: null,
    })
  }

  if (['PROBLEM_YELLOW', 'PROBLEM_BROWN', 'PROBLEM_DROOPING', 'PROBLEM_PESTS'].includes(intent)) {
    return ok(res, { reply: PROBLEM_TIPS[intent], flowState: null })
  }

  return ok(res, {
    reply: "I didn't quite catch that — try asking about watering, light, your plants, what's due today, or say \"recommend a plant\".",
    flowState: null,
  })
})

module.exports = { sendChat }
