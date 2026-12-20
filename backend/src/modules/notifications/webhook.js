const asyncHandler=require('../../middleware/async-handler')
const {ok,fail}=require('../../utils/api-response')
const {deliveryReport}=require('./worker')
module.exports=asyncHandler(async(req,res)=>{
  if(!await deliveryReport(req.body,req.get('x-greelooker-notification-secret')))return fail(res,401,'Invalid delivery webhook')
  ok(res,{received:true})
})
