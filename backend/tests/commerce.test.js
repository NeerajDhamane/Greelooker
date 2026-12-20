const test=require('node:test')
const assert=require('node:assert/strict')
const {createHmac}=require('node:crypto')
const {createOrderSchema,quoteSchema}=require('../src/modules/orders/orders.validators')
const {normalizeItems}=require('../src/modules/orders/inventory')
const {verifySignature}=require('../src/modules/orders/razorpay')

const address={name:'Test User',phone:'9876543210',line1:'123 Example Lane',city:'Pune',state:'Maharashtra',pincode:'411001',country:'IN'}
const item={source:'accessories',id:1,qty:1}
test('checkout accepts only SKU, quantity, Indian address, expected server total and UUID',()=>{
  const valid={items:[item],address,expectedTotalMinor:49900,checkoutKey:'f34c123a-698d-45a8-b245-dacd1b4f0753'}
  assert.ok(createOrderSchema.safeParse(valid).success)
  for(const input of [{...valid,total:1},{...valid,items:[{...item,price:1}]},{...valid,items:[{...item,qty:1.5}]},
    {...valid,address:{...address,country:'US'}},{...valid,address:{...address,pincode:'000000'}},{...valid,items:[{...item,personalMessage:'hello'}]}]) {
    assert.equal(createOrderSchema.safeParse(input).success,false)
  }
  assert.ok(quoteSchema.safeParse({items:[{source:'gifting',id:1,qty:2,personalMessage:'Happy birthday'}],address}).success)
})

test('cart normalizes duplicate lines and enforces total stock quantity per SKU',()=>{
  const gift={source:'gifting',id:1,qty:1,personalMessage:'Hello'}
  assert.deepEqual(normalizeItems([gift,item,gift]),[{...item,personalMessage:''},{...gift,qty:2}])
  assert.throws(()=>normalizeItems([{...gift,qty:99},{...gift,personalMessage:'Another'}]),/maximum/)
})

test('Razorpay HMAC uses the exact bytes and rejects malformed or altered signatures',()=>{
  const secret='test-only-signature-secret'
  const body=Buffer.from('{"event": "order.paid"}')
  const signature=createHmac('sha256',secret).update(body).digest('hex')
  assert.equal(verifySignature(body,signature,secret),true)
  assert.equal(verifySignature(Buffer.from('{"event":"order.paid"}'),signature,secret),false)
  assert.equal(verifySignature(body,'0'.repeat(64),secret),false)
  assert.equal(verifySignature(body,'invalid',secret),false)
})
