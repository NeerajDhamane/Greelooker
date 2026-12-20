const pool = require('../../config/database')
const asyncHandler = require('../../middleware/async-handler')
const {ok,fail}=require('../../utils/api-response')
const service=require('./order-service')
const inventory=require('./inventory')
const gateway=require('./razorpay')

const getProducts=asyncHandler(async(req,res)=>{
  if(!['accessories','gifting'].includes(req.params.source))return fail(res,404,'Shop not found')
  ok(res,await inventory.products(req.params.source))
})
const quote=asyncHandler(async(req,res)=>{
  const items=inventory.normalizeItems(req.body.items)
  const priced=await inventory.quote(pool,items,req.body.address)
  const config=gateway.config()
  ok(res,{...priced,paymentsAvailable:Boolean(config),paymentMode:config?.mode??null})
})
const createOrder=asyncHandler(async(req,res)=>{
  gateway.requireConfig()
  const order=await service.reserve(req.user.id,req.body)
  ok(res,await service.paymentSession(order.id,req.user.id),201)
})
const getMyOrders=asyncHandler(async(req,res)=>{
  const before=req.query.before
  if(before!==undefined&&!service.validId(before))return fail(res,400,'Invalid order cursor')
  const {rows}=await pool.query('SELECT * FROM orders WHERE user_id=$1 AND ($2::integer IS NULL OR id<$2) ORDER BY id DESC LIMIT 51',[req.user.id,before??null])
  ok(res,{orders:rows.slice(0,50).map(service.publicOrder),next:rows.length>50?rows[49].id:null})
})
const getOrder=asyncHandler(async(req,res)=>ok(res,service.publicOrder(await service.owned(req.params.id,req.user.id))))
const paymentSession=asyncHandler(async(req,res)=>ok(res,await service.paymentSession(req.params.id,req.user.id)))
const verify=asyncHandler(async(req,res)=>ok(res,await service.verify(req.params.id,req.user.id,req.body)))
const cancel=asyncHandler(async(req,res)=>ok(res,await service.cancel(req.params.id,req.user.id)))
const refresh=asyncHandler(async(req,res)=>ok(res,await service.refresh(req.params.id,req.user.id)))
const webhook=asyncHandler(async(req,res)=>{
  const config=gateway.requireConfig()
  if(!Buffer.isBuffer(req.body)||!gateway.verifySignature(req.body,req.get('x-razorpay-signature'),config.webhookSecret))return fail(res,400,'Invalid webhook signature')
  let event
  try {event=JSON.parse(req.body)}catch{return fail(res,400,'Invalid webhook body')}
  if(['payment.captured','order.paid'].includes(event?.event))await service.webhookPayment(event.payload?.payment?.entity)
  if(['refund.processed','refund.failed','refund.created'].includes(event?.event))await service.applyRefund(event.payload?.refund?.entity)
  ok(res,{received:true})
})

module.exports={getProducts,quote,createOrder,getMyOrders,getOrder,paymentSession,verify,cancel,refresh,webhook}
