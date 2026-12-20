const crypto=require('node:crypto')
const pool=require('../../config/database')
const provider=require('./provider')
const {transaction}=require('../orders/inventory')
const {error}=require('../orders/razorpay')

const securityKinds=new Set(['verify_contact','password_reset'])
const preferences={water_due:'water_reminder',weekly_report:'weekly_report',care_due:'care_reminder'}

async function enqueue(client,{userId,inboxId,kind,recipient,variables,guard,dedupeKey,expiresAt},config) {
  const normalized=provider.normalizePhone(recipient)
  if(!normalized)return false
  const recipientHash=provider.hashValue(config.key,'recipient:'+normalized)
  if(securityKinds.has(kind)) {
    await client.query('SELECT pg_advisory_xact_lock(hashtext($1))',['notification:'+recipientHash])
    const {rows}=await client.query(`SELECT count(*)::int AS count FROM notification_outbox
      WHERE (recipient_hash=$1 OR user_id=$3) AND kind=$2 AND created_at>now()-interval '1 hour'`,[recipientHash,kind,userId])
    if(rows[0].count>=5)return false
    if(kind==='password_reset'){
      const recent=await client.query("SELECT id FROM notification_outbox WHERE user_id=$1 AND kind='password_reset' AND created_at>now()-interval '1 minute' LIMIT 1",[userId])
      if(recent.rows.length)return false
    }
  }
  const id=crypto.randomUUID()
  const payload=provider.encrypt({recipient:normalized,variables,guard},config.key)
  const result=await client.query(`INSERT INTO notification_outbox(id,user_id,inbox_id,kind,provider,recipient_hash,encrypted_payload,dedupe_key,expires_at)
    VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) ON CONFLICT(dedupe_key) DO NOTHING`,[id,userId,inboxId??null,kind,config.provider,recipientHash,payload,dedupeKey,expiresAt])
  return result.rowCount===1
}

async function notify(client,userId,event) {
  const preference=preferences[event.kind]
  if(preference){
    const row=(await client.query('SELECT water_reminder,weekly_report,care_reminder FROM notification_preferences WHERE user_id=$1 FOR SHARE',[userId])).rows[0]
    if(row?.[preference]!==true)return
  }
  const {rows}=await client.query(`INSERT INTO notification_inbox(user_id,kind,title,body,link,dedupe_key)
    VALUES ($1,$2,$3,$4,$5,$6) ON CONFLICT(user_id,dedupe_key) DO NOTHING RETURNING id`,
  [userId,event.kind,event.title,event.body,event.link,event.key])
  if(!rows.length)return
  const config=provider.settings()
  if(!config||event.kind==='care_due')return
  const user=(await client.query(`SELECT u.phone,u.verified_phone,p.water_reminder,p.weekly_report,p.order_updates
    FROM users u LEFT JOIN notification_preferences p ON p.user_id=u.id WHERE u.id=$1`,[userId])).rows[0]
  if(!user?.verified_phone||provider.normalizePhone(user.phone)!==user.verified_phone)return
  if(preference?user[preference]!==true:user.order_updates===false)return
  await enqueue(client,{userId,inboxId:rows[0].id,kind:event.kind,recipient:user.verified_phone,variables:event.variables,
    dedupeKey:'inbox:'+rows[0].id,expiresAt:new Date(Date.now()+(preference?24:168)*60*60*1000)},config)
}

const orderMessages={
  paid:['Order confirmed','Payment received. Your order is confirmed.','Confirmed'],
  shipped:['Order shipped','Your order is on its way.','Shipped'],
  delivered:['Order delivered','Your order has been delivered.','Delivered'],
  refunded:['Order refunded','Your payment refund has been processed.','Refunded'],
}
async function notifyOrder(client,order,status) {
  if(order.gateway_mode!=='live'||!orderMessages[status])return
  const [title,body,label]=orderMessages[status]
  await notify(client,order.user_id,{kind:'order_'+status,key:'order:'+order.id+':'+status,
    title,body:'Order #'+order.id+' — '+body,link:'/orders',variables:{ORDER:String(order.id),STATUS:label}})
}

async function preferencesFor(userId) {
  const {rows}=await pool.query(`SELECT u.phone,u.verified_phone,u.phone_verified_at,
    COALESCE(p.water_reminder,false) AS "waterReminder",COALESCE(p.weekly_report,false) AS "weeklyReport",COALESCE(p.care_reminder,false) AS "careReminder",
    COALESCE(p.order_updates,true) AS "orderUpdates"
    FROM users u LEFT JOIN notification_preferences p ON p.user_id=u.id WHERE u.id=$1`,[userId])
  if(!rows.length)throw error(404,'User not found')
  const user=rows[0]
  const phone=provider.normalizePhone(user.phone)
  return {phone,verified:phone!==null&&phone===user.verified_phone,waterReminder:user.waterReminder,weeklyReport:user.weeklyReport,careReminder:user.careReminder,orderUpdates:user.orderUpdates,deliveryEnabled:Boolean(provider.settings())}
}
async function savePreferences(userId,input) {
  await pool.query(`INSERT INTO notification_preferences(user_id,water_reminder,weekly_report,order_updates,care_reminder) VALUES ($1,$2,$3,$4,COALESCE($5,false))
    ON CONFLICT(user_id) DO UPDATE SET water_reminder=EXCLUDED.water_reminder,weekly_report=EXCLUDED.weekly_report,order_updates=EXCLUDED.order_updates,care_reminder=COALESCE($5,notification_preferences.care_reminder),updated_at=now()`,
  [userId,input.waterReminder,input.weeklyReport,input.orderUpdates,input.careReminder??null])
  return preferencesFor(userId)
}

async function requestVerification(userId,targetPhone) {
  const config=provider.settings()
  if(!config)throw error(503,'SMS verification is currently unavailable')
  const result=await transaction(async client=>{
    const user=(await client.query('SELECT phone,verified_phone FROM users WHERE id=$1 FOR UPDATE',[userId])).rows[0]
    if(!user)throw error(404,'User not found')
    const phone=provider.normalizePhone(targetPhone??user.phone)
    if(!phone)throw error(400,'Add a valid Indian mobile number to your profile first')
    if(user.verified_phone===phone&&provider.normalizePhone(user.phone)===phone)return {verified:true}
    const local=phone.slice(2)
    const existing=await client.query('SELECT id FROM users WHERE id<>$1 AND (phone=ANY($2::text[]) OR verified_phone=$3)',[userId,[local,phone,'+'+phone],phone])
    if(existing.rows.length)throw error(409,'This mobile number cannot be linked to your account')
    const previous=(await client.query('SELECT created_at FROM contact_verification_challenges WHERE user_id=$1',[userId])).rows[0]
    if(previous&&Date.now()-new Date(previous.created_at)<60_000)return {limited:true}
    const code=String(crypto.randomInt(100000,1000000))
    const codeHash=provider.hashValue(config.key,'verify:'+userId+':'+phone+':'+code)
    const expiresAt=new Date(Date.now()+10*60_000)
    const accepted=await enqueue(client,{userId,kind:'verify_contact',recipient:phone,variables:{CODE:code},guard:codeHash,
      dedupeKey:'verify:'+crypto.randomUUID(),expiresAt},config)
    if(!accepted)return {limited:true}
    await client.query(`INSERT INTO contact_verification_challenges(user_id,phone,code_hash,expires_at,original_phone) VALUES ($1,$2,$3,$4,$5)
      ON CONFLICT(user_id) DO UPDATE SET phone=EXCLUDED.phone,code_hash=EXCLUDED.code_hash,expires_at=EXCLUDED.expires_at,original_phone=EXCLUDED.original_phone,attempts=0,created_at=now()`,
    [userId,phone,codeHash,expiresAt,user.phone??null])
    return {queued:true}
  })
  if(result.limited)throw error(429,'Please wait before requesting another verification code')
  return result
}

async function confirmVerification(userId,code) {
  const config=provider.settings()
  if(!config)throw error(503,'SMS verification is currently unavailable')
  let result
  try {
    result=await transaction(async client=>{
      const user=(await client.query('SELECT phone FROM users WHERE id=$1 FOR UPDATE',[userId])).rows[0]
      const challenge=(await client.query('SELECT * FROM contact_verification_challenges WHERE user_id=$1 FOR UPDATE',[userId])).rows[0]
      if(!user||!challenge||challenge.attempts>=5||new Date(challenge.expires_at)<=new Date()||(user.phone??null)!==(challenge.original_phone??null))return false
      const expected=provider.hashValue(config.key,'verify:'+userId+':'+challenge.phone+':'+code)
      if(!provider.equalSecret(expected,challenge.code_hash)){
        await client.query('UPDATE contact_verification_challenges SET attempts=attempts+1 WHERE user_id=$1',[userId])
        return false
      }
      const local=challenge.phone.slice(2)
      const existing=await client.query('SELECT id FROM users WHERE id<>$1 AND (phone=ANY($2::text[]) OR verified_phone=$3)',[userId,[local,challenge.phone,'+'+challenge.phone],challenge.phone])
      if(existing.rows.length)throw error(409,'This mobile number cannot be linked to your account')
      const changed=provider.normalizePhone(user.phone)!==challenge.phone
      await client.query('UPDATE users SET phone=$2,verified_phone=$3,phone_verified_at=now(),password_reset_token=NULL,password_reset_expires=NULL,session_version=session_version+$4 WHERE id=$1',[userId,local,challenge.phone,changed?1:0])
      await client.query('DELETE FROM contact_verification_challenges WHERE user_id=$1',[userId])
      return {changed}
    })
  }catch(err){if(err.code==='23505')throw error(409,'This mobile number is already verified by another account');throw err}
  if(!result)throw error(400,'Invalid or expired verification code')
  return {...await preferencesFor(userId),requiresLogin:result.changed}
}

async function queuePasswordReset(inputPhone) {
  const config=provider.settings()
  if(!config)return false
  const phone=provider.normalizePhone(inputPhone)
  if(!phone)return true
  const local=phone.slice(2)
  await transaction(async client=>{
    const {rows}=await client.query('SELECT id,phone FROM users WHERE phone=ANY($1::text[]) AND password IS NOT NULL FOR UPDATE',[[local,phone,'+'+phone]])
    if(rows.length!==1)return
    const user=rows[0]
    const token=crypto.randomBytes(24).toString('base64url')
    const hashed=crypto.createHash('sha256').update(token).digest('hex')
    const expiresAt=new Date(Date.now()+15*60_000)
    const queued=await enqueue(client,{userId:user.id,kind:'password_reset',recipient:phone,variables:{TOKEN:token},guard:hashed,
      dedupeKey:'reset:'+crypto.randomUUID(),expiresAt},config)
    if(queued)await client.query('UPDATE users SET password_reset_token=$1,password_reset_expires=$2 WHERE id=$3',[hashed,expiresAt,user.id])
  })
  return true
}

module.exports={enqueue,notify,notifyOrder,preferencesFor,savePreferences,requestVerification,confirmVerification,queuePasswordReset,securityKinds,preferences}
