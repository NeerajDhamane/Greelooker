const {z}=require('zod')
const pool=require('../../config/database')
const {transaction}=require('../../config/transaction')
const {ok,fail}=require('../../utils/api-response')
const asyncHandler=require('../../middleware/async-handler')

const NOTICE_VERSION='2026-12-v1'
const schema=z.strictObject({enabled:z.boolean(),noticeVersion:z.literal(NOTICE_VERSION)})
const publicConsent=row=>({enabled:Boolean(row?.ai_learning_since),noticeVersion:NOTICE_VERSION,changedAt:row?.ai_consent_changed_at||null})
const getConsent=asyncHandler(async(req,res)=>{
  const {rows}=await pool.query('SELECT ai_learning_since,ai_consent_changed_at FROM users WHERE id=$1',[req.user.id])
  if(!rows.length)return fail(res,404,'Account not found')
  ok(res,publicConsent(rows[0]))
})
const setConsent=asyncHandler(async(req,res)=>{
  const result=await transaction(async client=>{
    const {rows}=await client.query('SELECT ai_learning_since,ai_consent_changed_at FROM users WHERE id=$1 FOR UPDATE',[req.user.id])
    if(Boolean(rows[0].ai_learning_since)===req.body.enabled)return rows[0]
    const changed=(await client.query('UPDATE users SET ai_learning_since=CASE WHEN $2 THEN now() ELSE NULL END,ai_consent_changed_at=now() WHERE id=$1 RETURNING ai_learning_since,ai_consent_changed_at',[req.user.id,req.body.enabled])).rows[0]
    await client.query('INSERT INTO ai_consent_events(user_id,enabled,notice_version) VALUES ($1,$2,$3)',[req.user.id,req.body.enabled,NOTICE_VERSION])
    return changed
  })
  ok(res,publicConsent(result))
})
async function learningSince(userId){
  const {rows}=await pool.query('SELECT ai_learning_since FROM users WHERE id=$1',[userId])
  return rows[0]?.ai_learning_since||null
}
module.exports={schema,getConsent,setConsent,learningSince}
