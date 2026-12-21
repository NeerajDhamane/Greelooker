const assert = require('node:assert/strict')
const { test } = require('node:test')
const { classifyIntent, extractRecommendField, hasPhrase } = require('../src/modules/chat/chat.intents')

for (const [message, expected] of [
  ['Hi there', 'GREETING'], ['How is my snake plant?', 'PLANT_HEALTH'],
  ['Why are my leaves turning yellow?', 'PROBLEM_YELLOW'], ['How often should I water my monstera?', 'WATERING_FAQ'],
  ['What light does it need?', 'LIGHT_FAQ'], ['This machine is bright', 'FALLBACK'],
  ['The sunlight is intense', 'LIGHT_FAQ'], ['shipping information', 'FALLBACK'],
]) test(`classifies ${message}`, () => assert.equal(classifyIntent(message), expected))

test('phrase matching escapes punctuation and respects word boundaries', () => {
  assert.equal(hasPhrase('a (test) plant', '(test)'), true)
  assert.equal(hasPhrase('shipping', 'hi'), false)
})

test('guided answers validate floor and city input', () => {
  assert.equal(extractRecommendField('floor', '12th floor'), 12)
  assert.equal(extractRecommendField('floor', 'ground floor'), 0)
  assert.equal(extractRecommendField('floor', 'I have 2 plants'), null)
  assert.equal(extractRecommendField('floor', '101'), null)
  assert.equal(extractRecommendField('city', 'Bengaluru'), 'bangalore')
  assert.equal(extractRecommendField('city', 'Pune'), 'pune')
  assert.equal(extractRecommendField('city', '123'), null)
})


test('guided light answers accept literal categories and resolve specificity', () => {
  for (const [input,expected] of [['low','low'],['direct','direct'],['bright indirect light','bright'],['medium indirect light','medium'],['low or bright',null]]) {
    assert.equal(extractRecommendField('sun',input),expected)
  }
  assert.equal(extractRecommendField('room','bedroom or office'),null)
  assert.equal(extractRecommendField('area','bathroom shelf'),'bathroom_shelf')
})
