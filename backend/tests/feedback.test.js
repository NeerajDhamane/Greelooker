const assert = require('node:assert/strict')
const { test } = require('node:test')
process.env.NODE_ENV='test'
const { personalize, variantFor } = require('../src/modules/recommendations/personalization')
const { feedbackSchema } = require('../src/modules/recommendations/feedback')

test('feedback validation requires a real recommendation and explicit vote',()=>{
  assert.ok(feedbackSchema.safeParse({request_id:'9',plant_id:1,vote:1}).success)
  assert.ok(feedbackSchema.safeParse({request_id:'9',plant_id:1,vote:0}).success)
  assert.equal(feedbackSchema.safeParse({request_id:'9',plant_id:1,vote:4}).success,false)
})
test('personalization changes ordering without altering compatibility scores',()=>{
  const ranked=[{plant:{id:1,category:'indoor'},score:80},{plant:{id:2,category:'indoor'},score:80}]
  assert.equal(personalize(ranked,[{plant_id:2,category:'indoor',value:1}])[0].plant.id,2)
  assert.equal(personalize(ranked,[{plant_id:1,category:'indoor',value:-1}])[0].score,80)
  assert.deepEqual(personalize(ranked,[]).map(p=>p.plant.id),[1,2])
  assert.equal(variantFor(12,100),'control'); assert.equal(variantFor(12,0),'personalized')
  assert.equal(variantFor(12),variantFor(12))
})
