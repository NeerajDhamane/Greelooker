// Generate labels from the actual production fallback, never from guessed user outcomes.
process.env.NODE_ENV = 'test'
const fs = require('node:fs')
const path = require('node:path')
const { scorePlant } = require('../../backend/src/modules/recommendations/recommendation.engine')
const { scoreImported } = require('../../backend/src/modules/recommendations/recommendation-ranking')
const catalog = require('../data/plants.json')
const rooms = ['bedroom','living_room','balcony','office','kitchen','bathroom']
const light = ['low','medium','bright','direct']
const size = ['small','medium','large']
const humidity = ['low','medium','high']
const areas = ['window','corner','centre','balcony_edge','desk','bathroom_shelf']
const cities = ['mumbai','delhi','bangalore','chennai','kolkata','pune','other']
let seed = 314159
const random = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296 }
const pick = values => values[Math.floor(random() * values.length)]
const profiles = Array.from({length: 60}, (_, i) => ({ id:i+1, light_requirement:pick(light), size_category:pick(size), humidity_preference:pick(humidity), care_level:pick(humidity), wind_tolerant:random() > .5, suitable_rooms:rooms.filter(() => random() > .5) }))
const groups = []
const seen = new Set()
while (groups.length < 320) {
  const answers = {room:pick(rooms),floor:Math.floor(random()*101),sun:pick(light),size:pick(size),area:pick(areas),city:pick(cities)}
  const key = JSON.stringify(answers)
  if (seen.has(key)) continue
  seen.add(key)
  const candidates = profiles.map(p => ({ plant:p, score:scorePlant(p,answers).score }))
  catalog.forEach((facts,index) => {
    const result = scoreImported(facts,answers)
    if (result) candidates.push({plant:{id:1000+index,source_url:facts.url},score:result.score})
  })
  groups.push({answers,candidates,split:groups.length % 5 === 0 ? 'test' : 'train'})
}
const output = path.join(__dirname,'../runs/training_data.json')
fs.mkdirSync(path.dirname(output),{recursive:true})
fs.writeFileSync(output, JSON.stringify({schema_version:1,teacher:'rules-v2',groups}))
console.log(`Generated ${groups.length} independent query groups and ${groups.reduce((sum,g)=>sum+g.candidates.length,0)} labels.`)
