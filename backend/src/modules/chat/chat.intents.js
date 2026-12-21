// ── Rule-based chatbot intent engine ────────────────────────────────
// Pure keyword/pattern matching — no LLM, no external AI API. Every
// intent is matched against a list of trigger phrases/keywords found
// anywhere in the (lowercased) message. This is intentionally simple
// and will misclassify ambiguous phrasing; that's the honest trade-off
// of "rule-based" versus a real NLU model.

const INTENTS = {
  GREETING: ['hi', 'hello', 'hey', 'yo', 'sup', 'good morning', 'good afternoon', 'good evening'],
  HELP: ['help', 'what can you do', 'what can you help', 'commands', 'options'],
  MY_TASKS: ['my task', 'my tasks', 'what do i need to do', 'due today', 'todo', 'to-do', 'to do list', 'need to water', 'anything due'],
  MY_PLANTS: ['list my plants', 'show my plants', 'what plants do i have', 'how many plants do i have', 'how many plants'],
  PLANT_HEALTH: ['how is my', 'how\'s my', 'health of my', 'is my', 'doing well'],
  RECOMMEND_START: ['recommend', 'suggest a plant', 'suggest me', 'which plant should', 'help me choose', 'what plant should', 'find me a plant', 'plant for my'],
  WATERING_FAQ: ['water', 'watering', 'how often should i water', 'thirsty', 'soil moisture', 'how much moisture'],
  LIGHT_FAQ: ['light', 'sun', 'sunlight', 'shade', 'window', 'lighting', 'sun exposure'],
  PROBLEM_YELLOW: ['yellow leaves', 'leaves turning yellow', 'turning yellow', 'yellowing', 'leaf yellow', 'leaves yellow'],
  PROBLEM_BROWN: ['brown tips', 'brown leaves', 'browning', 'crispy leaves', 'turning brown'],
  PROBLEM_DROOPING: ['drooping', 'wilting', 'falling over', 'limp'],
  PROBLEM_PESTS: ['bugs', 'pest', 'insects', 'gnats', 'mites', 'spots on leaves'],
  THANKS: ['thanks', 'thank you', 'thx', 'appreciate it'],
}

// Matches keywords in order of specificity — problem-related intents
// checked before generic watering/light FAQ (since "why are my leaves
// turning yellow" would otherwise hit the generic watering keyword),
// and MY_PLANTS keywords deliberately avoid bare "my plants" — that
// phrase is a substring of far too many other valid messages ("water my
// plants", "my plants have yellow leaves", etc.) to be a safe trigger.
const INTENT_PRIORITY = [
  'PROBLEM_YELLOW', 'PROBLEM_BROWN', 'PROBLEM_DROOPING', 'PROBLEM_PESTS',
  'PLANT_HEALTH', 'MY_TASKS', 'RECOMMEND_START', 'MY_PLANTS',
  'WATERING_FAQ', 'LIGHT_FAQ', 'HELP', 'THANKS', 'GREETING',
]

// Match whole words and phrases so short greetings do not match inside names.
const hasPhrase = (text, phrase) => {
  const escaped = phrase.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  return new RegExp(`(?:^|[^a-z0-9])${escaped}(?=$|[^a-z0-9])`, 'i').test(text)
}

const classifyIntent = (message) => {
  const text = message.toLowerCase().trim()

  for (const intentName of INTENT_PRIORITY) {
    const keywords = INTENTS[intentName]
    if (keywords.some((kw) => hasPhrase(text, kw))) {
      return intentName
    }
  }

  return 'FALLBACK'
}

// ── Entity extraction for the guided recommend flow ─────────────────
// Free-text answers during the recommend flow are matched against the
// same category keywords the quiz UI uses, just more leniently (any
// matching keyword anywhere in the message, not an exact pill click).

const ROOM_KEYWORDS = {
  bedroom: ['bedroom', 'bed room'],
  living_room: ['living room', 'lounge', 'hall'],
  balcony: ['balcony', 'terrace'],
  office: ['office', 'study', 'workspace', 'desk'],
  kitchen: ['kitchen'],
  bathroom: ['bathroom', 'washroom', 'toilet'],
}

const SUN_KEYWORDS = {
  low: ['low', 'low light', 'dark', 'barely any light', 'no sun', 'shade'],
  medium: ['medium', 'indirect light', 'some light'],
  bright: ['bright', 'bright indirect light', 'bright indirect', 'lots of light', 'well lit'],
  direct: ['direct', 'direct sun', 'full sun', 'direct sunlight', 'all day sun'],
}

const SIZE_KEYWORDS = {
  small: ['small', 'tiny', 'compact'],
  medium: ['medium', 'average', 'normal size'],
  large: ['large', 'big', 'spacious', 'huge'],
}

const AREA_KEYWORDS = {
  window: ['window', 'windowsill'],
  corner: ['corner'],
  centre: ['centre', 'center', 'middle'],
  balcony_edge: ['balcony edge', 'railing'],
  desk: ['desk', 'table'],
  bathroom_shelf: ['bathroom shelf', 'shelf'],
}

const CITY_KEYWORDS = {
  mumbai: ['mumbai', 'bombay'],
  delhi: ['delhi', 'ncr'],
  bangalore: ['bangalore', 'bengaluru'],
  chennai: ['chennai', 'madras'],
  kolkata: ['kolkata', 'calcutta'],
  pune: ['pune'],
}

const extractFromKeywords = (message, keywordMap) => {
  const text = message.toLowerCase()
  const matches = Object.entries(keywordMap).flatMap(([value,keywords])=>keywords
    .filter(keyword=>hasPhrase(text,keyword)).map(keyword=>({value,keyword})))
  const specific = matches.filter(match=>!matches.some(other=>match.keyword!==other.keyword && hasPhrase(other.keyword,match.keyword)))
  const values = [...new Set(specific.map(match=>match.value))]
  return values.length === 1 ? values[0] : null
}

const extractFloor = (message) => {
  if (/^(?:ground(?: floor)?|zero)$/i.test(message.trim())) return 0
  const match = message.trim().match(/^(\d{1,3})(?:st|nd|rd|th)?(?:\s+floor)?$/i)
  if (match && Number(match[1]) <= 100) return Number(match[1])
  return null
}

const extractRecommendField = (field, message) => {
  switch (field) {
    case 'room':  return extractFromKeywords(message, ROOM_KEYWORDS)
    case 'sun':   return extractFromKeywords(message, SUN_KEYWORDS)
    case 'size':  return extractFromKeywords(message, SIZE_KEYWORDS)
    case 'area':  return extractFromKeywords(message, AREA_KEYWORDS)
    case 'city':  return extractFromKeywords(message, CITY_KEYWORDS) || (/^[a-z][a-z .'-]{1,59}$/i.test(message.trim()) ? 'other' : null)
    case 'floor': return extractFloor(message)
    default:      return null
  }
}

module.exports = { classifyIntent, extractRecommendField, hasPhrase }
