const pool = require('../../config/database')
const asyncHandler = require('../../middleware/async-handler')
const { ok } = require('../../utils/api-response')
const { classifyIntent, extractRecommendField, hasPhrase } = require('./chat.intents')
const { rankForUser } = require('../recommendations/recommendation-ranking')
const { answerWithAi, candidateFor } = require('../recommendations/ai-client')
const { recordRecommendations } = require('../recommendations/recommendation-tracking')
const { recommendSchema } = require('../recommendations/recommendations.validators')
const {listTasks}=require('../care/care.service')
const { computeCareStatus, ACTION_LABELS } = require('../../utils/care-status')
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
  const matches = plants.filter((p) => hasPhrase(text, p.name.toLowerCase()))
  if (!matches.length) {
    const aliases = plants.filter((p) => {
      const first = p.name.toLowerCase().split(' ')[0]
      return first.length >= 4 && hasPhrase(text, first)
    })
    return aliases.length === 1 ? aliases[0] : null
  }
  return matches.sort((a, b) => b.name.length - a.name.length)[0]
}

const askStep = (step) => STEP_QUESTIONS[step]

const runRecommendFlow = async (message, flowState, userId) => {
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

  const validated = recommendSchema.safeParse(newAnswers)
  if (!validated.success) {
    return { reply: 'Let’s start the recommendation again. ' + askStep('room'), flowState: { flow: 'recommend', step: 'room', answers: {} } }
  }

  const { ranked, variant } = await rankForUser(validated.data,userId)
  const scored = ranked.slice(0, 3)
  const requestId = await recordRecommendations(userId, 'chat', validated.data, scored.map(({ plant, score, why }) => ({ id: plant.id, score, why, features:candidateFor(plant) })), scored[0]?.modelVersion, variant)

  if (!scored.length) return { reply: 'I could not find a verified match for those conditions. Try another placement or light level.', flowState: null, recommendations: [] }

  const lines = scored.map(
    (s, i) => `${i + 1}. ${s.plant.emoji} **${s.plant.name}** — ${s.score}% match. ${s.why}`
  )

  return {
    reply: `Here's what I'd suggest based on your space:\n\n${lines.join('\n')}\n\nYou can add these to My Plants below, or ask me something else!`,
    flowState: null,
    recommendations: scored.map(({ plant, score, why }) => ({ id: plant.id, name: plant.name, score, why, recommendationRequestId: requestId, purchaseAvailable: plant.purchase_available === true, sourceUrl: plant.knowledge?.url })),
  }
}

const sendChat = asyncHandler(async (req, res) => {
  const { message, flowState } = req.body

  if (flowState && /^(?:cancel|stop|exit|cancel recommendation)[.! ]*$/i.test(message)) {
    return ok(res, { reply: 'Recommendation cancelled. What else can I help with?', flowState: null })
  }
  if (flowState && /^(?:restart|start over|restart recommendation)[.! ]*$/i.test(message)) {
    return ok(res, { reply: askStep('room'), flowState: { flow: 'recommend', step: 'room', answers: {} } })
  }

  if (flowState && flowState.flow === 'recommend') {
    const result = await runRecommendFlow(message, flowState, req.user.id)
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
    const due=await listTasks(req.user.id)
    if(!due.length)return ok(res,{reply:'No scheduled care tasks are due right now. Check My Plants for your individual schedules.',flowState:null})
    const lines=due.map(task=>'• '+ACTION_LABELS[task.action]+' '+(task.nickname||task.name)+' ('+task.room+')')
    return ok(res,{reply:'You have '+due.length+' care task'+(due.length===1?'':'s')+' due:\n'+lines.join('\n'),flowState:null})
  }

  if (intent === 'MY_PLANTS') {
    const result = await pool.query(
      `SELECT p.name, p.emoji, up.room,up.nickname FROM user_plants up
       JOIN plants p ON up.plant_id = p.id WHERE up.user_id = $1
       ORDER BY up.added_at DESC`,
      [req.user.id]
    )
    if (result.rows.length === 0) {
      return ok(res, { reply: "You don't have any plants added yet — want me to recommend one?", flowState: null })
    }
    const lines = result.rows.map(r=>'• '+(r.nickname||r.name)+' ('+r.room+')')
    return ok(res, {
      reply: `You have ${result.rows.length} plant${result.rows.length > 1 ? 's' : ''}:\n${lines.join('\n')}`,
      flowState: null,
    })
  }

  if (intent === 'PLANT_HEALTH') {
    const owned=await pool.query(`SELECT up.id,up.room,p.name,up.nickname,p.emoji,s.next_due_at,s.survival
      FROM user_plants up JOIN plants p ON up.plant_id=p.id
      LEFT JOIN plant_care_schedule_status s ON s.user_plant_id=up.id AND s.action='watered'
      WHERE up.user_id=$1`,[req.user.id])
    if(!owned.rows.length)return ok(res,{reply:"You don't have plants yet. Add a plant to My Plants to track its care.",flowState:null})
    const named=owned.rows.filter(plant=>plant.nickname&&hasPhrase(message.toLowerCase(),plant.nickname.toLowerCase()))
    let mentioned=named.length===1?named[0]:findPlantMention(message,owned.rows)
    if(!mentioned||named.length>1)return ok(res,{reply:'Which plant do you mean? '+owned.rows.map(plant=>(plant.nickname||plant.name)+' ('+plant.room+')').join(', '),flowState:null})
    const same=owned.rows.filter(plant=>plant.name===mentioned.name)
    if(named.length!==1&&same.length>1){
      const located=same.filter(plant=>hasPhrase(message.toLowerCase(),plant.room.toLowerCase()))
      if(located.length!==1)return ok(res,{reply:'Which individual plant? '+same.map(plant=>(plant.nickname||plant.name)+' ('+plant.room+')').join(', '),flowState:null})
      mentioned=located[0]
    }
    const name=mentioned.nickname||mentioned.name
    if(mentioned.survival==='died')return ok(res,{reply:name+' is marked as having died in your collection.',flowState:null})
    const status=computeCareStatus(mentioned.next_due_at)
    return ok(res,{reply:name+' in '+mentioned.room+' — '+status.careText+'. This is the watering schedule; check the plant itself for its condition.',flowState:null})
  }

  if (intent === 'WATERING_FAQ' || intent === 'LIGHT_FAQ') {
    const field = intent === 'WATERING_FAQ' ? 'water_requirement' : 'sun_requirement'
    const grounded = await answerWithAi(message, field)
    if (grounded?.ambiguous) return ok(res, { reply: 'Which plant do you mean? Please give one full common or scientific name at a time.', flowState: null })
    if (grounded) return ok(res, { reply: grounded.reply + ' Source: ' + grounded.evidence.url, flowState: null })

    // Offline fallback uses complete, unambiguous names and original facts.
    // Imported plants have truncated display columns, so use their source record.
    const catalog = await pool.query(`SELECT p.name, p.scientific_name, p.emoji, p.water_freq, p.sunlight,
      p.light_requirement, k.facts AS knowledge FROM plants p
      LEFT JOIN LATERAL (SELECT facts FROM plant_knowledge WHERE plant_id=p.id ORDER BY source_key LIMIT 1) k ON true`)
    const text = message.toLowerCase()
    const matches = catalog.rows.flatMap(plant => [plant.name, plant.scientific_name, plant.knowledge?.name, plant.knowledge?.scientific_name]
      .filter(Boolean).filter(name => hasPhrase(text,name.toLowerCase())).map(name => ({plant,name:name.toLowerCase()})))
    const maximal = matches.filter(item => !matches.some(other => item.name !== other.name && hasPhrase(other.name,item.name)))
    const unique = [...new Set(maximal.map(item => item.plant))]
    const mentioned = unique.length === 1 ? unique[0] : unique.length === 0 && !matches.length ? findPlantMention(message,catalog.rows.filter(plant=>plant.light_requirement)) : null
    if (unique.length > 1) return ok(res, { reply: 'Which plant do you mean? Please give one full common or scientific name at a time.', flowState: null })
    if (mentioned) {
      const detail = mentioned.knowledge?.[field] || (field === 'water_requirement' ? mentioned.water_freq : mentioned.sunlight)
      if (detail) {
        const source = mentioned.knowledge?.url ? ' Source: ' + mentioned.knowledge.url : ''
        return ok(res, { reply: `${mentioned.emoji} ${mentioned.knowledge?.name || mentioned.name}: ${detail}${source}`, flowState: null })
      }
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
