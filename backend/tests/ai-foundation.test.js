const assert = require('node:assert/strict')
const { test } = require('node:test')
process.env.NODE_ENV = 'test'
const plants = require('../../ai/data/plants.json')
const { scoreImported } = require('../src/modules/recommendations/recommendation-ranking')
const { growingConditionsSchema } = require('../src/modules/users/growing-conditions')

test('1000 unique sourced plant records contain light and water facts', () => {
  assert.equal(plants.length, 1000)
  assert.equal(new Set(plants.map(p => p.scientific_name.toLowerCase())).size, 1000)
  assert.equal(new Set(plants.map(p => p.url)).size, 1000)
  for (const p of plants) {
    assert.ok(p.name && p.scientific_name && p.sun_requirement && p.water_requirement)
    assert.match(p.url, /^https:\/\/plants\.windrivergreens\.com\//)
  }
})
test('unverified outdoor plants never rank for indoor rooms', () => {
  const facts = { category: 'flower', is_container_friendly: 'true', sun_requirement: 'Full sun' }
  assert.equal(scoreImported(facts, { room: 'bedroom', sun: 'direct', floor: 0 }), null)
  assert.equal(scoreImported(facts, { room: 'balcony', sun: 'direct', floor: 10 }), null)
  assert.ok(scoreImported(facts, { room: 'balcony', sun: 'direct', floor: 0 }))
  assert.equal(scoreImported({ ...facts, is_container_friendly: '' }, { room: 'balcony', sun: 'direct', floor: 0 }), null)
})
test('profile accepts partial conditions and validates floor', () => {
  assert.equal(growingConditionsSchema.safeParse({city:'pune',floor:0}).success, true)
  assert.equal(growingConditionsSchema.safeParse({floor:101}).success, false)
})
