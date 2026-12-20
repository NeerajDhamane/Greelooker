const test=require('node:test')
const assert=require('node:assert/strict')
const {randomBytes}=require('node:crypto')
const {normalizePhone,encrypt,decrypt,equalSecret,hashValue,send}=require('../src/modules/notifications/provider')

test('Indian phone numbers normalize consistently and reject unsupported numbers',()=>{
  assert.equal(normalizePhone('9876543210'),'919876543210')
  assert.equal(normalizePhone('+91 98765 43210'),'919876543210')
  assert.equal(normalizePhone('919876543210'),'919876543210')
  assert.equal(normalizePhone('+1 555 1234567'),null)
  assert.equal(normalizePhone('1234567890'),null)
})
test('notification payload encryption is authenticated and uses a new nonce',()=>{
  const key=randomBytes(32)
  const payload={recipient:'919876543210',variables:{TOKEN:'secret-reset-token'}}
  const a=encrypt(payload,key),b=encrypt(payload,key)
  assert.notEqual(a,b)
  assert.ok(!a.includes(payload.variables.TOKEN))
  assert.deepEqual(decrypt(a,key),payload)
  assert.throws(()=>decrypt(a,randomBytes(32)))
  assert.equal(equalSecret(hashValue(key,'code'),hashValue(key,'code')),true)
  assert.equal(equalSecret('a','b'),false)
})
test('MSG91 submission distinguishes accepted, explicit retry and ambiguous transport',async()=>{
  const original=global.fetch
  const config={authKey:'test',templates:{verify_contact:'test_template'}}
  const job={kind:'verify_contact',id:'a1b2c3d4-1234-1234-1234-123456789012'}
  const payload={recipient:'919876543210',variables:{CODE:'123456'}}
  try {
    global.fetch=async(url,options)=>{
      assert.equal(url,'https://control.msg91.com/api/v5/flow')
      const body=JSON.parse(options.body)
      assert.equal(body.recipients[0].CODE,'123456')
      assert.equal(body.recipients[0].CRQID,job.id.replaceAll('-',''))
      return Response.json({type:'success',message:'request123'})
    }
    assert.deepEqual(await send(job,payload,config),{state:'accepted',providerId:'request123'})
    global.fetch=async()=>new Response('',{status:429})
    assert.equal((await send(job,payload,config)).state,'retry')
    global.fetch=async()=>{throw Error('timeout')}
    assert.equal((await send(job,payload,config)).state,'uncertain')
  }finally{global.fetch=original}
})
