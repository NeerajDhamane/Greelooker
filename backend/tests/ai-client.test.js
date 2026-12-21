const assert = require('node:assert/strict')
const { test } = require('node:test')
const { createAiClient, rankWithAi, answerWithAi } = require('../src/modules/recommendations/ai-client')
const token = 'test-only-local-inference-token-12345'
const version = 'gl-local-0123456789abcdef'
const answers = {room:'bedroom',floor:2,sun:'medium',size:'small',area:'window',city:'pune'}
const candidates = [{plant:{id:1,light_requirement:'low',size_category:'small',humidity_preference:'medium',care_level:'low',wind_tolerant:true,suitable_rooms:['bedroom']},score:98,why:'Local reason'}]
const config = {url:'http://127.0.0.1:8000',token}

test('AI rank validates results and never sends rule scores or user identity', async () => {
  const client = createAiClient({...config, fetchImpl:async (url,options) => {
    assert.equal(url.pathname,'/predict/recommend')
    assert.equal(options.headers.authorization,`Bearer ${token}`)
    const body = JSON.parse(options.body)
    assert.equal(body.candidates[0].score,undefined)
    assert.equal(body.user_id,undefined)
    return Response.json({model_version:version,results:[{id:1,score:97}]})
  }})
  const results = await rankWithAi(answers,candidates,client)
  assert.equal(results[0].score,97)
  assert.equal(results[0].modelVersion,version)
})

test('invalid response triggers fallback and circuit opens then recovers', async () => {
  let calls=0, now=0
  const client = createAiClient({...config,clock:()=>now,fetchImpl:async()=>{
    calls++
    return Response.json({model_version:version,results:[{id:calls<=3?999:1,score:98}]})
  }})
  for(let i=0;i<4;i++) assert.equal(await rankWithAi(answers,candidates,client),null)
  assert.equal(calls,3)
  now=30001
  assert.equal((await rankWithAi(answers,candidates,client))[0].score,98)
  assert.equal(calls,4)
})

test('slow service aborts and returns fallback sentinel', async () => {
  const client = createAiClient({...config,timeout:100,fetchImpl:async (_,options)=>new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>resolve(Response.json({})),1000)
    options.signal.addEventListener('abort',()=>{clearTimeout(timer);reject(options.signal.reason)},{once:true})
  })})
  assert.equal(await rankWithAi(answers,candidates,client),null)
})


test('grounded care rejects invented evidence even when the source URL is real', async () => {
  const source = require('../../ai/data/plants.json')[0]
  const answer = {reply:`${source.name}: ${source.water_requirement}`,evidence:source}
  const client = createAiClient({...config,fetchImpl:async()=>Response.json({answer})})
  assert.deepEqual(await answerWithAi('water Alocasia Amazonica','water_requirement',client),answer)
  answer.reply = 'Water daily without checking the soil.'
  assert.equal(await answerWithAi('water Alocasia Amazonica','water_requirement',client),null)
})
