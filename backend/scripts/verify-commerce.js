const assert=require('node:assert/strict')
const {createHmac,randomUUID}=require('node:crypto')
const {once}=require('node:events')
const jwt=require('jsonwebtoken')
if(process.env.NODE_ENV!=='test'||process.env.PHASE2_DISPOSABLE_DB!=='yes')throw Error('Disposable database required')
process.env.RAZORPAY_ENABLED='true'
process.env.RAZORPAY_KEY_ID='rzp_test_GreeLooker'
process.env.RAZORPAY_KEY_SECRET='integration-test-key-secret'
process.env.RAZORPAY_WEBHOOK_SECRET='integration-test-webhook-secret'

const pool=require('../src/config/database')
const app=require('../src/app')
const {reconcile,resolveReview}=require('../src/modules/orders/order-service')
const realFetch=global.fetch
const providerOrders=new Map()
const providerPayments=new Map()
const providerRefunds=new Map()
let createCount=0,refundCount=0,loseNextResponse=false

// Use the actual Razorpay adapter against a deterministic substitute for the network.
global.fetch=async(input,options={})=>{
  const url=new URL(input)
  if(url.hostname!=='api.razorpay.com')return realFetch(input,options)
  assert.equal(options.headers.authorization,'Basic '+Buffer.from(process.env.RAZORPAY_KEY_ID+':'+process.env.RAZORPAY_KEY_SECRET).toString('base64'))
  const path=url.pathname
  const method=options.method||'GET'
  const body=options.body?JSON.parse(options.body):undefined
  const send=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{'content-type':'application/json'}})
  if(path==='/v1/orders'&&method==='GET')return send({items:[...providerOrders.values()].filter(order=>order.receipt===url.searchParams.get('receipt'))})
  if(path==='/v1/orders'&&method==='POST') {
    assert.equal(body.currency,'INR')
    assert.equal(body.partial_payment,false)
    assert.ok(body.receipt.length<=40)
    assert.ok(![...providerOrders.values()].some(order=>order.receipt===body.receipt))
    const order={id:'order_Test'+(++createCount),...body}
    providerOrders.set(order.id,order)
    if(loseNextResponse){loseNextResponse=false;return send({},503)}
    return send(order)
  }
  if(/^\/v1\/orders\/[^/]+\/payments$/.test(path))return send({items:[...providerPayments.values()].filter(payment=>payment.order_id===path.split('/')[3])})
  if(/^\/v1\/payments\/[^/]+$/.test(path))return send(providerPayments.get(path.split('/')[3])||{},providerPayments.has(path.split('/')[3])?200:404)
  if(path.endsWith('/refund')&&method==='POST') {
    const payment=providerPayments.get(path.split('/')[3])
    assert.equal(body.amount,payment.amount)
    const key=options.headers['X-Refund-Idempotency']
    assert.ok(key.length>=10)
    if(providerRefunds.has(key))return send(providerRefunds.get(key))
    const refund={id:'rfnd_Test'+(++refundCount),payment_id:payment.id,amount:body.amount,currency:'INR',status:'processed'}
    providerRefunds.set(key,refund)
    providerPayments.set(payment.id,{...payment,status:'refunded',amount_refunded:payment.amount})
    return send(refund)
  }
  if(path.includes('/refunds/'))return send([...providerRefunds.values()].find(refund=>refund.id===path.split('/').at(-1))||{})
  throw Error('Unexpected provider call')
}
const address={name:'Integration User',phone:'9876543210',line1:'123 Example Road',city:'Pune',state:'Maharashtra',pincode:'411001',country:'IN'}
const mixed=[{source:'accessories',id:1,qty:1},{source:'gifting',id:1,qty:1,personalMessage:'Happy birthday'}]

async function verify(){
  const server=app.listen(0,'127.0.0.1')
  let users=[],originalStock=[],originalShipping=[]
  try {
    await once(server,'listening')
    const base='http://127.0.0.1:'+server.address().port+'/api'
    users=(await pool.query("INSERT INTO users(name) VALUES ('Commerce test A'),('Commerce test B') RETURNING id")).rows.map(row=>row.id)
    const call=async(path,method='GET',body,user=users[0],status=200)=>{
      const response=await realFetch(base+path,{method,headers:{authorization:'Bearer '+jwt.sign({id:user},process.env.JWT_SECRET),'content-type':'application/json'},body:body===undefined?undefined:JSON.stringify(body)})
      const payload=await response.json()
      assert.equal(response.status,status,JSON.stringify(payload))
      return payload.data
    }
    const webhook=async(payment,valid=true)=>{
      const body=JSON.stringify({event:'payment.captured',payload:{payment:{entity:payment}}})
      const signature=valid?createHmac('sha256',process.env.RAZORPAY_WEBHOOK_SECRET).update(body).digest('hex'):'0'.repeat(64)
      const response=await realFetch(base+'/orders/webhook',{method:'POST',headers:{'content-type':'application/json','x-razorpay-signature':signature},body})
      assert.equal(response.status,valid?200:400,await response.text())
    }
    const create=async(items=mixed,user=users[0],key=randomUUID(),amount)=>{
      const quote=await call('/orders/quote','POST',{items,address},user)
      return call('/orders','POST',{items,address,checkoutKey:key,expectedTotalMinor:amount??quote.totalMinor},user,201)
    }
    const inventory=async()=> (await pool.query('SELECT source,stock_on_hand,stock_reserved FROM shop_products WHERE id=1 ORDER BY source')).rows
    originalStock=await inventory()
    originalShipping=(await pool.query("SELECT * FROM shipping_rates WHERE pincode='411001'")).rows
    assert.ok((await call('/orders/products/accessories')).length===14)
    await pool.query('UPDATE shop_products SET stock_on_hand=1,stock_reserved=0 WHERE id=1')
    await pool.query("INSERT INTO shipping_rates(pincode,price_minor) VALUES ('411001',5000) ON CONFLICT(pincode) DO UPDATE SET price_minor=5000,active=true")
    await call('/orders/quote','POST',{items:mixed,address:{...address,pincode:'999999'}},users[0],422)
    await call('/orders','POST',{items:[{...mixed[0],price:1}],address,checkoutKey:randomUUID(),expectedTotalMinor:100},users[0],400)
    const quote=await call('/orders/quote','POST',{items:mixed,address})
    assert.equal(quote.totalMinor,124800)
    assert.equal(quote.items[1].personalMessage,'Happy birthday')
    await call('/orders','POST',{items:mixed,address,checkoutKey:randomUUID(),expectedTotalMinor:100},users[0],409)
    const key=randomUUID()
    const request={items:mixed,address,checkoutKey:key,expectedTotalMinor:quote.totalMinor}
    const [a,b]=await Promise.all([call('/orders','POST',request,users[0],201),call('/orders','POST',request,users[0],201)])
    assert.equal(a.order.id,b.order.id)
    assert.equal(a.payment.orderId,b.payment.orderId)
    assert.equal(createCount,1)
    assert.deepEqual((await inventory()).map(row=>row.stock_reserved),[1,1])
    await call('/orders/quote','POST',{items:mixed,address},users[1],409)
    await call('/orders/'+a.order.id,'GET',undefined,users[1],404)
    assert.deepEqual((await call('/orders','GET',undefined,users[1])).orders,[])
    const payment={id:'pay_First',order_id:a.payment.orderId,amount:a.payment.amount,currency:'INR',status:'authorized',captured:false}
    providerPayments.set(payment.id,payment)
    const signature=createHmac('sha256',process.env.RAZORPAY_KEY_SECRET).update(payment.order_id+'|'+payment.id).digest('hex')
    const details={razorpay_order_id:payment.order_id,razorpay_payment_id:payment.id,razorpay_signature:signature}
    await call('/orders/'+a.order.id+'/verify','POST',{...details,razorpay_signature:'0'.repeat(64)},users[0],400)
    assert.equal((await call('/orders/'+a.order.id+'/verify','POST',details)).status,'pending_payment')
    const captured={...payment,status:'captured',captured:true}
    providerPayments.set(payment.id,captured)
    await webhook(captured,false)
    assert.equal((await call('/orders/'+a.order.id)).status,'pending_payment')
    await Promise.all([webhook(captured),webhook(captured),call('/orders/'+a.order.id+'/verify','POST',details)])
    assert.equal((await call('/orders/'+a.order.id)).status,'paid')
    assert.deepEqual((await inventory()).map(row=>[row.stock_on_hand,row.stock_reserved]),[[0,0],[0,0]])
    await pool.query('UPDATE shop_products SET stock_on_hand=1 WHERE id=1')
    const late=await create()
    assert.equal((await call('/orders/'+late.order.id+'/cancel','POST')).status,'cancelled')
    assert.deepEqual((await inventory()).map(row=>row.stock_reserved),[0,0])
    const latePayment={id:'pay_Late',order_id:late.payment.orderId,amount:late.payment.amount,currency:'INR',status:'captured',captured:true}
    providerPayments.set(latePayment.id,latePayment)
    await webhook(latePayment)
    await webhook(latePayment)
    assert.equal((await call('/orders/'+late.order.id)).status,'refunded')
    assert.equal(refundCount,1)
    assert.deepEqual((await inventory()).map(row=>[row.stock_on_hand,row.stock_reserved]),[[1,0],[1,0]])
    const expired=await create()
    await pool.query("UPDATE orders SET expires_at=now()-interval '1 minute' WHERE id=$1",[expired.order.id])
    await reconcile()
    assert.equal((await call('/orders/'+expired.order.id)).status,'expired')
    assert.deepEqual((await inventory()).map(row=>row.stock_reserved),[0,0])
    const recovery={...request,checkoutKey:randomUUID()}
    loseNextResponse=true
    const oldCount=createCount
    await call('/orders','POST',recovery,users[0],503)
    const recovered=await call('/orders','POST',recovery,users[0],201)
    assert.equal(createCount,oldCount+1)
    await call('/orders/'+recovered.order.id+'/cancel','POST')
    assert.equal((await call('/orders')).orders.length,4)
    assert.deepEqual((await inventory()).map(row=>row.stock_reserved),[0,0])
    // Competing customers race for the same final unit, using independent keys.
    const requestA={...request,checkoutKey:randomUUID()}
    const requestB={...request,checkoutKey:randomUUID()}
    const submit=(body,user)=>realFetch(base+'/orders',{method:'POST',headers:{authorization:'Bearer '+jwt.sign({id:user},process.env.JWT_SECRET),'content-type':'application/json'},body:JSON.stringify(body)})
    const contenders=await Promise.all([submit(requestA,users[0]),submit(requestB,users[1])])
    assert.deepEqual(contenders.map(response=>response.status).sort(),[201,409])
    const winnerIndex=contenders.findIndex(response=>response.status===201)
    const winner=(await contenders[winnerIndex].json()).data
    await call('/orders/'+winner.order.id+'/cancel','POST',undefined,users[winnerIndex])
    // Unexpected amount is isolated for staff review, never marked paid.
    const underReview=await create()
    const mismatch={id:'pay_Mismatch',order_id:underReview.payment.orderId,amount:underReview.payment.amount-100,currency:'INR',status:'captured',captured:true}
    providerPayments.set(mismatch.id,mismatch)
    await webhook(mismatch)
    assert.equal((await call('/orders/'+underReview.order.id)).status,'payment_review')
    await assert.rejects(resolveReview(underReview.order.id,users[0]),/outstanding payment/)
    providerPayments.set(mismatch.id,{...mismatch,status:'refunded',amount_refunded:mismatch.amount})
    assert.equal((await resolveReview(underReview.order.id,users[0])).status,'refunded')
    assert.deepEqual((await inventory()).map(row=>[row.stock_on_hand,row.stock_reserved]),[[1,0],[1,0]])
    console.log('Real PostgreSQL: server pricing, PIN rates, atomic mixed cart, idempotent checkout, stock holds, verified payment, duplicate webhooks, late refund, expiry, recovery and ownership passed.')
  } finally {
    if(users.length){
      await pool.query('DELETE FROM orders WHERE user_id=ANY($1::int[])',[users])
      await pool.query('DELETE FROM users WHERE id=ANY($1::int[])',[users])
    }
    for(const row of originalStock)await pool.query('UPDATE shop_products SET stock_on_hand=$2,stock_reserved=$3 WHERE source=$1 AND id=1',[row.source,row.stock_on_hand,row.stock_reserved])
    await pool.query("DELETE FROM shipping_rates WHERE pincode='411001'")
    for(const row of originalShipping)await pool.query('INSERT INTO shipping_rates(pincode,price_minor,active,updated_at) VALUES ($1,$2,$3,$4)',[row.pincode,row.price_minor,row.active,row.updated_at])
    await new Promise(resolve=>server.close(resolve))
    await pool.end()
    global.fetch=realFetch
  }
}
verify().catch(error=>{console.error(error);process.exitCode=1})
