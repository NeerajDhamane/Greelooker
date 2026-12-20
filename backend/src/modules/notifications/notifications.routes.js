const express=require('express')
const {z}=require('zod')
const pool=require('../../config/database')
const {protect}=require('../../middleware/auth')
const validateBody=require('../../middleware/validate')
const asyncHandler=require('../../middleware/async-handler')
const {ok,fail}=require('../../utils/api-response')
const service=require('./notification.service')
const router=express.Router()
const preferences=z.strictObject({waterReminder:z.boolean(),weeklyReport:z.boolean(),orderUpdates:z.boolean(),careReminder:z.boolean().optional()})
const verify=z.strictObject({code:z.string().regex(/^\d{6}$/)})
const request=z.strictObject({phone:z.string().trim().min(10).max(20).optional()})
const validId=id=>typeof id==='string'&&/^\d{1,18}$/.test(id)&&BigInt(id)>0n

router.use(protect)
router.get('/preferences',asyncHandler(async(req,res)=>ok(res,await service.preferencesFor(req.user.id))))
router.put('/preferences',validateBody(preferences),asyncHandler(async(req,res)=>ok(res,await service.savePreferences(req.user.id,req.body))))
router.post('/verify/request',validateBody(request),asyncHandler(async(req,res)=>ok(res,await service.requestVerification(req.user.id,req.body.phone))))
router.post('/verify/confirm',validateBody(verify),asyncHandler(async(req,res)=>ok(res,await service.confirmVerification(req.user.id,req.body.code))))
router.get('/unread',asyncHandler(async(req,res)=>{
  const {rows}=await pool.query('SELECT count(*)::int AS unread FROM notification_inbox WHERE user_id=$1 AND read_at IS NULL',[req.user.id])
  ok(res,rows[0])
}))
router.get('/',asyncHandler(async(req,res)=>{
  const before=req.query.before
  if(before!==undefined&&!validId(before))return fail(res,400,'Invalid notification cursor')
  const {rows}=await pool.query(`SELECT id,kind,title,body,link,created_at AS "createdAt",read_at AS "readAt"
    FROM notification_inbox WHERE user_id=$1 AND ($2::bigint IS NULL OR id<$2) ORDER BY id DESC LIMIT 51`,[req.user.id,before??null])
  const count=(await pool.query('SELECT count(*)::int AS count FROM notification_inbox WHERE user_id=$1 AND read_at IS NULL',[req.user.id])).rows[0].count
  ok(res,{notifications:rows.slice(0,50),next:rows.length>50?rows[49].id:null,unread:count})
}))
router.put('/read-all',asyncHandler(async(req,res)=>{
  await pool.query('UPDATE notification_inbox SET read_at=now() WHERE user_id=$1 AND read_at IS NULL',[req.user.id])
  ok(res,{read:true})
}))
router.put('/:id/read',asyncHandler(async(req,res)=>{
  if(!validId(req.params.id))return fail(res,400,'Invalid notification')
  const {rowCount}=await pool.query('UPDATE notification_inbox SET read_at=COALESCE(read_at,now()) WHERE user_id=$1 AND id=$2',[req.user.id,req.params.id])
  if(!rowCount)return fail(res,404,'Notification not found')
  ok(res,{read:true})
}))
module.exports=router
