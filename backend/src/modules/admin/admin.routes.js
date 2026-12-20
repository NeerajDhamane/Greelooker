const express=require('express')
const {z}=require('zod')
const {protect}=require('../../middleware/auth')
const {requireAdmin}=require('../../middleware/admin')
const validateBody=require('../../middleware/validate')
const asyncHandler=require('../../middleware/async-handler')
const {ok,fail}=require('../../utils/api-response')
const service=require('./admin.service')
const router=express.Router()
router.use(protect,requireAdmin)

const id=value=>typeof value==='string'&&/^\d+$/.test(value)&&Number(value)>0&&Number(value)<=2147483647
const pin=value=>typeof value==='string'&&/^[1-9]\d{5}$/.test(value)
const orderStatuses=['legacy_unverified','pending_payment','paid','expired','cancelled','refund_pending','refunded','shipped','delivered','payment_review']
const leadStatus=z.enum(['new','contacted','closed'])
const version=z.string().min(1).max(100)
const productSchema=z.strictObject({stockOnHand:z.number().int().min(0).max(1000000),priceMinor:z.number().int().min(100).max(100000000),active:z.boolean(),version,reason:z.string().trim().min(1).max(300)})
const shippingSchema=z.strictObject({priceMinor:z.number().int().min(0).max(100000000),active:z.boolean(),version:version.nullable()})
const statusSchema=z.strictObject({status:z.enum(['shipped','delivered'])})
const leadSchema=z.strictObject({status:leadStatus,expectedStatus:leadStatus})

router.get('/summary',asyncHandler(async(req,res)=>ok(res,await service.summary())))
router.get('/inventory',asyncHandler(async(req,res)=>ok(res,await service.inventoryList())))
router.put('/inventory/:source/:id',validateBody(productSchema),asyncHandler(async(req,res)=>{
  if(!['accessories','gifting'].includes(req.params.source)||!id(req.params.id))return fail(res,400,'Invalid product')
  ok(res,await service.updateProduct(req.user.id,req.params.source,Number(req.params.id),req.body))
}))
router.get('/delivery',asyncHandler(async(req,res)=>{
  const {after='',search=''}=req.query
  if((after&&!pin(after))||typeof search!=='string'||!/^[0-9]{0,6}$/.test(search))return fail(res,400,'Invalid delivery filter')
  ok(res,await service.shippingList(after,search))
}))
router.put('/delivery/:pincode',validateBody(shippingSchema),asyncHandler(async(req,res)=>{
  if(!pin(req.params.pincode))return fail(res,400,'Invalid PIN code')
  ok(res,await service.updateShipping(req.user.id,req.params.pincode,req.body))
}))
router.get('/orders',asyncHandler(async(req,res)=>{
  const {before,status}=req.query
  if((before!==undefined&&!id(before))||(status!==undefined&&!orderStatuses.includes(status)))return fail(res,400,'Invalid order filter')
  ok(res,await service.listOrders(before,status))
}))
router.get('/orders/:id',asyncHandler(async(req,res)=>{
  if(!id(req.params.id))return fail(res,400,'Invalid order')
  ok(res,await service.orderDetail(req.params.id))
}))
router.put('/orders/:id/status',validateBody(statusSchema),asyncHandler(async(req,res)=>{
  if(!id(req.params.id))return fail(res,400,'Invalid order')
  ok(res,await service.fulfil(req.user.id,req.params.id,req.body.status))
}))
router.post('/orders/:id/reconcile',asyncHandler(async(req,res)=>{
  if(!id(req.params.id))return fail(res,400,'Invalid order')
  ok(res,await service.reconcileOrder(req.user.id,req.params.id))
}))
router.post('/orders/:id/resolve-review',asyncHandler(async(req,res)=>{
  if(!id(req.params.id))return fail(res,400,'Invalid order')
  ok(res,await service.reconcileOrder(req.user.id,req.params.id,true))
}))
router.get('/enquiries/:kind',asyncHandler(async(req,res)=>{
  const {before,status}=req.query
  if((before!==undefined&&!id(before))||(status!==undefined&&!leadStatus.safeParse(status).success))return fail(res,400,'Invalid enquiry filter')
  ok(res,await service.listLeads(req.params.kind,before,status))
}))
router.put('/enquiries/:kind/:id',validateBody(leadSchema),asyncHandler(async(req,res)=>{
  if(!id(req.params.id))return fail(res,400,'Invalid enquiry')
  ok(res,await service.updateLead(req.user.id,req.params.kind,req.params.id,req.body.status,req.body.expectedStatus))
}))
router.get('/notifications',asyncHandler(async(req,res)=>{
  const status=req.query.status
  if(status!==undefined&&!['queued','sending','accepted','delivered','failed','uncertain','cancelled'].includes(status))return fail(res,400,'Invalid notification filter')
  ok(res,await service.listNotifications(status))
}))
module.exports=router
