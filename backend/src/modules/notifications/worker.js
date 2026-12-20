const pool=require('../../config/database')
const provider=require('./provider')
const service=require('./notification.service')
const {transaction}=require('../orders/inventory')

async function validJob(job,payload,client=pool) {
  const user=(await client.query(`SELECT u.phone,u.verified_phone,u.password_reset_token,u.password_reset_expires,
    p.water_reminder,p.weekly_report,p.order_updates FROM users u
    LEFT JOIN notification_preferences p ON p.user_id=u.id WHERE u.id=$1`,[job.user_id])).rows[0]
  if(!user)return false
  if(job.kind==='password_reset')return provider.normalizePhone(user.phone)===payload.recipient&&
    user.password_reset_token===payload.guard&&new Date(user.password_reset_expires)>new Date()
  if(job.kind==='verify_contact') {
    const challenge=(await client.query('SELECT * FROM contact_verification_challenges WHERE user_id=$1',[job.user_id])).rows[0]
    return Boolean(challenge&&challenge.phone===payload.recipient&&challenge.code_hash===payload.guard&&challenge.attempts<5&&
      (challenge.original_phone??null)===(user.phone??null)&&new Date(challenge.expires_at)>new Date())
  }
  if(user.verified_phone!==payload.recipient||provider.normalizePhone(user.phone)!==payload.recipient)return false
  const preference=service.preferences[job.kind]
  if(preference?user[preference]!==true:user.order_updates===false)return false
  if(job.kind==='water_due') {
    const {rows}=await client.query(`SELECT count(*)::int AS count FROM plant_care_schedule_status
      WHERE user_id=$1 AND action='watered' AND survival IS DISTINCT FROM 'died' AND next_due_at<=now()`,[job.user_id])
    if(!rows[0].count)return false
    payload.variables.COUNT=String(rows[0].count)
  }
  return true
}

async function claim(config) {
  return transaction(async client=>{
    await client.query("UPDATE notification_outbox SET status='cancelled',encrypted_payload=NULL,last_error_code='expired',updated_at=now() WHERE status='queued' AND expires_at<=now()")
    await client.query("UPDATE notification_outbox SET status='uncertain',encrypted_payload=NULL,last_error_code='lease_expired',updated_at=now() WHERE status='sending' AND lease_until<=now()")
    const {rows}=await client.query(`SELECT * FROM notification_outbox WHERE status='queued' AND provider=$1 AND available_at<=now() AND expires_at>now()
      ORDER BY CASE WHEN kind IN ('password_reset','verify_contact') THEN 0 ELSE 1 END,created_at
      LIMIT 1 FOR UPDATE SKIP LOCKED`,[config.provider])
    if(!rows.length)return null
    const {rows:claimed}=await client.query(`UPDATE notification_outbox SET status='sending',attempts=attempts+1,
      lease_until=now()+interval '2 minutes',updated_at=now() WHERE id=$1 RETURNING *`,[rows[0].id])
    return claimed[0]
  })
}

async function finish(job,result) {
  let state=result.state
  if(state==='retry')state=job.attempts>=5?'failed':'queued'
  await pool.query(`UPDATE notification_outbox SET status=$3,provider_message_id=COALESCE($4,provider_message_id),last_error_code=$5,
    encrypted_payload=CASE WHEN $3='queued' THEN encrypted_payload ELSE NULL END,
    available_at=CASE WHEN $3='queued' THEN now()+$6*interval '1 second' ELSE available_at END,lease_until=NULL,updated_at=now()
    WHERE id=$1 AND attempts=$2 AND status='sending'`,[job.id,job.attempts,state,result.providerId??null,result.code??null,Math.min(300,15*2**job.attempts)])
}

async function work(limit=25) {
  const config=provider.settings()
  if(!config)return 0
  let processed=0
  for(let index=0;index<limit;index++){
    const job=await claim(config)
    if(!job)break
    processed++
    let payload
    try {payload=provider.decrypt(job.encrypted_payload,config.key)}
    catch {await finish(job,{state:'failed',code:'payload_unreadable'});continue}
    // The recipient and preference are checked immediately before delivery.
    if(!await validJob(job,payload)){
      await finish(job,{state:'cancelled',code:'no_longer_current'})
      continue
    }
    const result=await provider.send(job,payload,config)
    await finish(job,result)
  }
  return processed
}

async function deliveryReport(body,secret) {
  const config=provider.settings()
  if(!config||!provider.equalSecret(secret,config.webhookSecret))return false
  const requestId=body?.requestId
  const correlation=body?.CRQID
  const phone=provider.normalizePhone(body?.telNum)
  if(typeof requestId!=='string'||!/^[a-zA-Z0-9_-]{1,128}$/.test(requestId)||!phone)return true
  const status=String(body.status)
  const next=status==='1'?'delivered':status==='0'?'accepted':['2','9','16','17','20','25'].includes(status)?'failed':null
  if(!next)return true
  const id=typeof correlation==='string'&&/^[a-fA-F0-9]{32}$/.test(correlation)
    ?correlation.replace(/^(........)(....)(....)(....)(............)$/,'$1-$2-$3-$4-$5'):null
  await transaction(async client=>{
    const {rows}=await client.query(`SELECT * FROM notification_outbox WHERE provider='msg91'
      AND (provider_message_id=$1 OR ($2::uuid IS NOT NULL AND id=$2)) FOR UPDATE`,[requestId,id])
    if(rows.length!==1)return
    const row=rows[0]
    if(!['sending','uncertain','accepted','failed'].includes(row.status)||row.recipient_hash!==provider.hashValue(config.key,'recipient:'+phone)||
      (row.provider_message_id&&row.provider_message_id!==requestId)||(row.status==='failed'&&next==='accepted'))return
    await client.query(`UPDATE notification_outbox SET status=$2,provider_message_id=$3,encrypted_payload=NULL,lease_until=NULL,
      last_error_code=$4,updated_at=now() WHERE id=$1`,[row.id,next,requestId,next==='failed'?'delivery_'+status:null])
  })
  return true
}

module.exports={work,deliveryReport,validJob}
