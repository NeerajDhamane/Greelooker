const crypto=require('node:crypto')

function normalizePhone(value) {
  if(typeof value!=='string')return null
  const digits=value.trim().replace(/[\s()-]/g,'').replace(/^\+/,'')
  const phone=/^[6-9]\d{9}$/.test(digits)?'91'+digits:digits
  return /^91[6-9]\d{9}$/.test(phone)?phone:null
}

function settings() {
  if(process.env.NOTIFICATIONS_ENABLED!=='true')return null
  const provider=process.env.NOTIFICATIONS_PROVIDER||'msg91'
  const key=process.env.NOTIFICATIONS_ENCRYPTION_KEY
  const authKey=process.env.MSG91_AUTH_KEY
  const webhookSecret=process.env.MSG91_WEBHOOK_SECRET
  const templates={
    password_reset:process.env.MSG91_RESET_TEMPLATE,
    verify_contact:process.env.MSG91_VERIFY_TEMPLATE,
    order_paid:process.env.MSG91_ORDER_TEMPLATE,
    order_shipped:process.env.MSG91_ORDER_TEMPLATE,
    order_delivered:process.env.MSG91_ORDER_TEMPLATE,
    order_refunded:process.env.MSG91_ORDER_TEMPLATE,
    water_due:process.env.MSG91_WATER_TEMPLATE,
    weekly_report:process.env.MSG91_WEEKLY_TEMPLATE,
  }
  let origin
  try {
    origin=new URL(process.env.NOTIFICATIONS_ORIGIN)
    if(origin.origin!==process.env.NOTIFICATIONS_ORIGIN||origin.username||origin.password||origin.protocol!=='https:')throw Error()
  }catch{throw Error('NOTIFICATIONS_ORIGIN must be a trusted HTTPS origin')}
  if(provider!=='msg91'||!/^([a-fA-F0-9]{64})$/.test(key||'')||!authKey||authKey.length<10||
    !webhookSecret||webhookSecret.length<32||webhookSecret===authKey||Object.values(templates).some(value=>!value||!/^[a-zA-Z0-9_-]{1,100}$/.test(value))) {
    throw Error('Notification provider configuration is incomplete')
  }
  return {provider,key:Buffer.from(key,'hex'),authKey,webhookSecret,templates,origin:origin.origin}
}

function encrypt(payload,key) {
  const iv=crypto.randomBytes(12)
  const cipher=crypto.createCipheriv('aes-256-gcm',key,iv)
  const encrypted=Buffer.concat([cipher.update(JSON.stringify(payload),'utf8'),cipher.final()])
  return [iv,cipher.getAuthTag(),encrypted].map(value=>value.toString('base64url')).join('.')
}
function decrypt(value,key) {
  const [iv,tag,encrypted]=value.split('.').map(part=>Buffer.from(part,'base64url'))
  const decipher=crypto.createDecipheriv('aes-256-gcm',key,iv)
  decipher.setAuthTag(tag)
  return JSON.parse(Buffer.concat([decipher.update(encrypted),decipher.final()]).toString('utf8'))
}
const hashValue=(key,value)=>crypto.createHmac('sha256',key).update(value).digest('hex')
function equalSecret(actual,expected) {
  if(typeof actual!=='string'||typeof expected!=='string')return false
  const digest=value=>crypto.createHash('sha256').update(value).digest()
  return crypto.timingSafeEqual(digest(actual),digest(expected))
}

async function send(job,payload,config) {
  const variables=payload.variables
  if(!normalizePhone(payload.recipient)||Object.values(variables).some(value=>typeof value!=='string'||value.length>40))return {state:'failed',code:'invalid_payload'}
  let response
  try {
    response=await fetch('https://control.msg91.com/api/v5/flow',{
      method:'POST',redirect:'error',signal:AbortSignal.timeout(8000),
      headers:{accept:'application/json','content-type':'application/json',authkey:config.authKey},
      body:JSON.stringify({template_id:config.templates[job.kind],short_url:'0',recipients:[{mobiles:payload.recipient,...variables,CRQID:job.id.replaceAll('-','')}]}),
    })
  }catch{return {state:'uncertain',code:'transport_unknown'}}
  if(response.status===429)return {state:'retry',code:'rate_limited'}
  if(response.status>=500)return {state:'uncertain',code:'provider_unknown'}
  if(!response.ok)return {state:'failed',code:'provider_rejected'}
  let result
  try {result=await response.json()}catch{return {state:'uncertain',code:'invalid_response'}}
  if(typeof result?.type==='string'&&result.type.toLowerCase()==='success'&&typeof result.message==='string'&&/^[a-zA-Z0-9_-]{1,128}$/.test(result.message))return {state:'accepted',providerId:result.message}
  if(typeof result?.type==='string'&&result.type.toLowerCase()==='error')return {state:'failed',code:'provider_rejected'}
  return {state:'uncertain',code:'invalid_response'}
}
module.exports={settings,normalizePhone,encrypt,decrypt,hashValue,equalSecret,send}
