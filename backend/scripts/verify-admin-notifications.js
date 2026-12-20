const assert=require('node:assert/strict')
const {randomUUID,createHash}=require('node:crypto')
const {once}=require('node:events')
const bcrypt=require('bcryptjs')
const jwt=require('jsonwebtoken')
if(process.env.NODE_ENV!=='test'||process.env.PHASE2_DISPOSABLE_DB!=='yes')throw Error('Disposable database required')
process.env.NOTIFICATIONS_ENABLED='true'
process.env.NOTIFICATIONS_PROVIDER='msg91'
process.env.NOTIFICATIONS_ORIGIN='https://example.invalid'
process.env.NOTIFICATIONS_ENCRYPTION_KEY='ab'.repeat(32)
process.env.MSG91_AUTH_KEY='test-only-msg91-auth-key'
process.env.MSG91_WEBHOOK_SECRET='test-only-webhook-secret-long-enough-123'
for(const name of ['RESET','VERIFY','ORDER','WATER','WEEKLY'])process.env['MSG91_'+name+'_TEMPLATE']='test_'+name.toLowerCase()
process.env.RAZORPAY_ENABLED='true'
process.env.RAZORPAY_KEY_ID='rzp_live_VerificationOnly'
process.env.RAZORPAY_KEY_SECRET='test-only-no-real-payment'
process.env.RAZORPAY_WEBHOOK_SECRET='test-only-webhook-secret-payment'
const pool=require('../src/config/database')
const app=require('../src/app')
const {setRole}=require('../src/modules/admin/admin.service')
const {work}=require('../src/modules/notifications/worker')
const {schedule}=require('../src/modules/notifications/scheduler')
const {applyPayment}=require('../src/modules/orders/order-service')
const realFetch=global.fetch
const messages=[]
let nextResponse='accepted'
global.fetch=async(input,options)=>{
  const url=new URL(input)
  if(url.hostname!=='control.msg91.com')return realFetch(input,options)
  assert.equal(url.pathname,'/api/v5/flow')
  assert.equal(options.headers.authkey,process.env.MSG91_AUTH_KEY)
  const body=JSON.parse(options.body)
  const message={template:body.template_id,recipient:body.recipients[0],requestId:'request'+(messages.length+1)}
  messages.push(message)
  if(nextResponse==='retry'){nextResponse='accepted';return new Response('',{status:429})}
  if(nextResponse==='uncertain'){nextResponse='accepted';throw Error('Simulated transport uncertainty')}
  return Response.json({type:'success',message:message.requestId})
}
const password='TestPassword123!'
const phone='9876543210'
const nextPhone='9876543211'
const adminPhone='9876543212'
const otherPhone='9876543213'
async function verify(){
  const server=app.listen(0,'127.0.0.1')
  let users=[],orderIds=[],originalProduct,originalRate,leadId
  try {
    await once(server,'listening')
    const base='http://127.0.0.1:'+server.address().port+'/api'
    const hashed=await bcrypt.hash(password,4)
    const {rows}=await pool.query("INSERT INTO users(name,phone,password) VALUES ('Notification buyer',$1,$4),('Operations admin',$2,$4),('Other customer',$3,$4) RETURNING id,phone",[phone,adminPhone,otherPhone,hashed])
    users=rows.map(row=>row.id)
    const [buyer,admin,other]=users
    const token=(id,sv=0)=>jwt.sign({id,sv,role:'admin'},process.env.JWT_SECRET)
    let buyerToken=token(buyer),adminToken=token(admin)
    const call=async(path,method='GET',body,auth=buyerToken,status=200)=>{
      const response=await realFetch(base+path,{method,headers:{'content-type':'application/json',...(auth?{authorization:'Bearer '+auth}:{})},body:body===undefined?undefined:JSON.stringify(body)})
      const data=await response.json()
      assert.equal(response.status,status,JSON.stringify(data))
      return data.data
    }
    await call('/admin/summary','GET',undefined,null,401)
    await call('/admin/summary','GET',undefined,buyerToken,403)
    await setRole(admin,'admin')
    await call('/admin/summary','GET',undefined,adminToken,401)
    adminToken=token(admin,1)
    assert.ok((await call('/admin/summary','GET',undefined,adminToken)).outOfStock>=0)
    originalProduct=(await pool.query("SELECT * FROM shop_products WHERE source='accessories' AND id=1")).rows[0]
    originalRate=(await pool.query("SELECT * FROM shipping_rates WHERE pincode='411002'")).rows[0]
    const inventory=await call('/admin/inventory','GET',undefined,adminToken)
    const product=inventory.find(row=>row.source==='accessories'&&row.id===1)
    const stockChange={stockOnHand:2,priceMinor:50500,active:true,version:product.version,reason:'Test warehouse count'}
    const edited=await call('/admin/inventory/accessories/1','PUT',stockChange,adminToken)
    assert.equal(edited.stockOnHand,2)
    assert.equal((await call('/orders/products/accessories'))[0].price,505)
    await call('/admin/inventory/accessories/1','PUT',stockChange,adminToken,409)
    const rate=await call('/admin/delivery/411002','PUT',{priceMinor:5000,active:true,version:null},adminToken)
    assert.equal(rate.priceMinor,5000)
    await call('/admin/delivery/411002','PUT',{priceMinor:5000,active:true,version:null},adminToken,409)
    const disabled=await call('/admin/delivery/411002','PUT',{priceMinor:5000,active:false,version:rate.version},adminToken)
    assert.equal(disabled.active,false)
    leadId=(await pool.query("INSERT INTO gifting_enquiries(user_id,occasion,budget,message) VALUES ($1,'Birthday','500','Test') RETURNING id",[buyer])).rows[0].id
    assert.ok((await call('/admin/enquiries/gifting','GET',undefined,adminToken)).leads.some(lead=>lead.id===leadId))
    await call('/admin/enquiries/gifting/'+leadId,'PUT',{status:'contacted',expectedStatus:'new'},adminToken)
    assert.ok((await pool.query('SELECT count(*)::int AS count FROM admin_activity WHERE actor_user_id=$1',[admin])).rows[0].count>=4)

    // Real verification and reset logic, with no real SMS sent to a recipient.
    await call('/users/profile','PUT',{name:'Notification buyer',phone:nextPhone},buyerToken,409)
    const requested=await call('/notifications/verify/request','POST',{phone},buyerToken)
    assert.deepEqual(requested,{queued:true})
    const queued=(await pool.query("SELECT encrypted_payload FROM notification_outbox WHERE user_id=$1 AND kind='verify_contact'",[buyer])).rows[0]
    assert.ok(queued.encrypted_payload&&!queued.encrypted_payload.includes(phone))
    await work()
    const verifyMessage=messages.find(message=>message.template==='test_verify')
    const code=verifyMessage.recipient.CODE
    assert.match(code,/^\d{6}$/)
    const wrong=code==='000000'?'111111':'000000'
    await call('/notifications/verify/confirm','POST',{code:wrong},buyerToken,400)
    const verified=await call('/notifications/verify/confirm','POST',{code},buyerToken)
    assert.equal(verified.verified,true)
    assert.equal(verified.requiresLogin,false)
    await call('/notifications/verify/confirm','POST',{code},buyerToken,400)
    const webhook=async(message,status='1',secret=process.env.MSG91_WEBHOOK_SECRET)=>{
      const response=await realFetch(base+'/notifications/webhook',{method:'POST',headers:{'content-type':'application/json','x-greelooker-notification-secret':secret},
        body:JSON.stringify({requestId:message.requestId,CRQID:message.recipient.CRQID,telNum:message.recipient.mobiles,status})})
      return response.status
    }
    assert.equal(await webhook(verifyMessage,'1','wrong'),401)
    assert.equal(await webhook(verifyMessage),200)
    assert.equal(await webhook(verifyMessage,'2'),200)
    assert.equal((await pool.query('SELECT status FROM notification_outbox WHERE provider_message_id=$1',[verifyMessage.requestId])).rows[0].status,'delivered')

    await call('/notifications/preferences','PUT',{waterReminder:true,weeklyReport:true,orderUpdates:true})
    const plant=(await pool.query('SELECT id FROM plants WHERE water_interval_days>0 ORDER BY id LIMIT 1')).rows[0]
    await pool.query("INSERT INTO user_plants(user_id,plant_id,room,added_at) VALUES ($1,$2,'Bedroom',now()-interval '100 days')",[buyer,plant.id])
    const sunday=new Date('2026-12-20T05:00:00Z')
    await Promise.all([schedule(sunday),schedule(sunday)])
    const inbox=await call('/notifications')
    assert.equal(inbox.notifications.filter(item=>item.kind==='water_due').length,1)
    assert.equal(inbox.notifications.filter(item=>item.kind==='weekly_report').length,1)
    await call('/notifications/'+inbox.notifications[0].id+'/read','PUT',undefined,token(other),404)
    await call('/notifications/'+inbox.notifications[0].id+'/read','PUT')
    assert.equal((await call('/notifications/unread')).unread,1)
    await call('/notifications/preferences','PUT',{waterReminder:false,weeklyReport:true,orderUpdates:true})
    nextResponse='retry'
    await work()
    const waterJob=(await pool.query("SELECT status FROM notification_outbox WHERE user_id=$1 AND kind='water_due'",[buyer])).rows[0]
    assert.equal(waterJob.status,'cancelled')
    await pool.query("UPDATE notification_outbox SET available_at=now() WHERE user_id=$1 AND status='queued'",[buyer])
    await work()
    assert.ok(messages.some(message=>message.template==='test_weekly'))
    await call('/notifications/read-all','PUT')
    assert.equal((await call('/notifications/unread')).unread,0)

    // A captured live-mode fixture produces one confirmation and fulfilment events.
    const address={name:'Notification buyer',phone,pincode:'411002',line1:'Example',city:'Pune',state:'Maharashtra',country:'IN'}
    const items=[{source:'accessories',id:1,name:'Monstera',qty:1,priceMinor:50500,lineTotalMinor:50500,personalMessage:''}]
    const paymentOrder='order_Admin'+randomUUID().replaceAll('-','')
    const paymentId='pay_Admin'+randomUUID().replaceAll('-','')
    await pool.query("UPDATE shop_products SET stock_reserved=1 WHERE source='accessories' AND id=1")
    const order=(await pool.query(`INSERT INTO orders(user_id,items,total,type,status,checkout_key,request_hash,address,subtotal_minor,shipping_minor,total_minor,currency,gateway_mode,receipt,gateway_order_id,expires_at,reservation_active)
      VALUES ($1,$2,505,'accessories','pending_payment',$3,'test',$4,50500,0,50500,'INR','live',$5,$6,now()+interval '30 minutes',true) RETURNING id`,
    [buyer,JSON.stringify(items),randomUUID(),JSON.stringify(address),'test'+randomUUID(),paymentOrder])).rows[0]
    orderIds.push(order.id)
    await call('/admin/orders/'+order.id+'/status','PUT',{status:'shipped'},adminToken,409)
    const captured={id:paymentId,order_id:paymentOrder,amount:50500,currency:'INR',captured:true,status:'captured'}
    await Promise.all([applyPayment(captured),applyPayment(captured)])
    assert.equal((await call('/admin/orders/'+order.id,'GET',undefined,adminToken)).status,'paid')
    await call('/admin/orders/'+order.id+'/status','PUT',{status:'shipped'},adminToken)
    await call('/admin/orders/'+order.id+'/status','PUT',{status:'delivered'},adminToken)
    assert.equal((await call('/notifications')).notifications.filter(item=>item.kind.startsWith('order_')).length,3)
    nextResponse='uncertain'
    await work()
    const uncertain=(await pool.query("SELECT id FROM notification_outbox WHERE user_id=$1 AND status='uncertain'",[buyer])).rows[0]
    assert.ok(uncertain)
    const uncertainMessage=messages.find(message=>message.recipient.CRQID===uncertain.id.replaceAll('-',''))
    assert.equal(await webhook(uncertainMessage),200)
    assert.equal((await pool.query('SELECT status FROM notification_outbox WHERE id=$1',[uncertain.id])).rows[0].status,'delivered')
    const monitor=await call('/admin/notifications','GET',undefined,adminToken)
    assert.ok(monitor.jobs.length)
    assert.ok(monitor.jobs.every(job=>!('encrypted_payload' in job)&&!('recipient_hash' in job)))
    await call('/admin/notifications','GET',undefined,buyerToken,403)

    const known=await call('/auth/forgot-password','POST',{phone},null)
    const unknown=await call('/auth/forgot-password','POST',{phone:'9000000000'},null)
    assert.deepEqual(known,unknown)
    assert.equal(known.devResetLink,undefined)
    await work()
    const reset=messages.find(message=>message.template==='test_reset')
    assert.match(reset.recipient.TOKEN,/^[a-zA-Z0-9_-]{32}$/)
    const stored=(await pool.query('SELECT password_reset_token FROM users WHERE id=$1',[buyer])).rows[0].password_reset_token
    assert.equal(stored,createHash('sha256').update(reset.recipient.TOKEN).digest('hex'))
    await call('/auth/reset-password','POST',{token:reset.recipient.TOKEN,password:'NewPassword123!',confirmPassword:'NewPassword123!'},null)
    await call('/auth/reset-password','POST',{token:reset.recipient.TOKEN,password:'NewPassword123!',confirmPassword:'NewPassword123!'},null,400)
    await call('/notifications','GET',undefined,buyerToken,401)
    buyerToken=token(buyer,1)
    assert.ok((await call('/notifications')).notifications.length)
    await setRole(admin,'customer')
    await call('/admin/summary','GET',undefined,adminToken,401)
    console.log('Admin RBAC, session revocation, stock concurrency checks, shipping, enquiries, phone verification, inbox isolation, scheduler dedupe, payment notifications, encrypted SMS queue, webhook and reset passed.')
  }finally{
    if(orderIds.length)await pool.query('DELETE FROM orders WHERE id=ANY($1::int[])',[orderIds])
    if(leadId)await pool.query('DELETE FROM gifting_enquiries WHERE id=$1',[leadId])
    if(users.length)await pool.query('DELETE FROM users WHERE id=ANY($1::int[])',[users])
    if(originalProduct)await pool.query("UPDATE shop_products SET stock_on_hand=$1,stock_reserved=$2,price_minor=$3,original_price_minor=$4,active=$5 WHERE source='accessories' AND id=1",[originalProduct.stock_on_hand,originalProduct.stock_reserved,originalProduct.price_minor,originalProduct.original_price_minor,originalProduct.active])
    await pool.query("DELETE FROM shipping_rates WHERE pincode='411002'")
    if(originalRate)await pool.query('INSERT INTO shipping_rates(pincode,price_minor,active,updated_at) VALUES ($1,$2,$3,$4)',[originalRate.pincode,originalRate.price_minor,originalRate.active,originalRate.updated_at])
    global.fetch=realFetch
    await new Promise(resolve=>server.close(resolve))
    await pool.end()
  }
}
verify().catch(error=>{console.error(error);process.exitCode=1})
