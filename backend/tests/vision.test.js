const assert=require('node:assert/strict')
const {test}=require('node:test')
process.env.NODE_ENV='test'
const {validSignature,validatePrediction}=require('../src/modules/plants/identify')
const fs=require('node:fs')
const path=require('node:path')
const raw=fs.readFileSync(path.resolve(__dirname,'../../ai/tests/fixtures/vision/747.jpg'))

test('image signature validates the actual bytes and declared MIME',()=>{
  assert.equal(validSignature(raw,'image/jpeg'),true)
  assert.equal(validSignature(raw,'image/png'),false)
  assert.equal(validSignature(Buffer.alloc(5*1024*1024+1),'image/jpeg'),false)
  assert.equal(validSignature(Buffer.from('not an image'),'image/jpeg'),false)
})
test('unknown results cannot leak speculative species',()=>{
  const model_version='gl-vision-0123456789abcdef'
  assert.deepEqual(validatePrediction({status:'unknown',model_version,predictions:[]}).predictions,[])
  assert.throws(()=>validatePrediction({status:'unknown',model_version,predictions:[{name:'x',scientific_name:'x',confidence:.5}]}))
  assert.throws(()=>validatePrediction({status:'identified',model_version,predictions:[{name:'x',scientific_name:'x',confidence:1.1}]}))
})


test('species names differing only by case cannot be duplicated in predictions',()=>{
  const model_version='gl-vision-0123456789abcdef'
  assert.throws(()=>validatePrediction({status:'identified',model_version,predictions:[
    {name:'Guava',scientific_name:'Psidium guajava',confidence:.9},
    {name:'Guava',scientific_name:'psidium guajava',confidence:.8}
  ]}))
})
