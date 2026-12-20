const asyncHandler=require('../../middleware/async-handler')
const {ok,fail}=require('../../utils/api-response')
const service=require('./care.service')
const {validId}=require('./care.validators')
const {z}=require('zod')

const logCare=asyncHandler(async(req,res)=>ok(res,await service.recordCare(req.user.id,req.body),201))
const getCareTasks=asyncHandler(async(req,res)=>ok(res,await service.listTasks(req.user.id)))
const getCareLog=asyncHandler(async(req,res)=>{
  const {plantId,before,beforeId,limit='50'}=req.query
  if((plantId!==undefined&&!validId(plantId))||typeof limit!=='string'||!/^\d+$/.test(limit)||Number(limit)<1||Number(limit)>100||
    ((before!==undefined||beforeId!==undefined)&&(!z.iso.datetime({offset:true}).safeParse(before).success||!validId(beforeId))))return fail(res,400,'Invalid care log filters')
  ok(res,await service.listLogs(req.user.id,{plantId,before,beforeId,limit:Number(limit)}))
})
const editLog=asyncHandler(async(req,res)=>{
  if(!validId(req.params.id))return fail(res,400,'Invalid care log ID')
  ok(res,await service.editLog(req.user.id,req.params.id,req.body))
})
const deleteLog=asyncHandler(async(req,res)=>{
  if(!validId(req.params.id)||typeof req.query.revision!=='string'||!/^\d+$/.test(req.query.revision)||Number(req.query.revision)>2147483647)return fail(res,400,'Invalid care log revision')
  ok(res,await service.deleteLog(req.user.id,req.params.id,Number(req.query.revision)))
})
const editPlant=asyncHandler(async(req,res)=>{
  if(!validId(req.params.id))return fail(res,400,'Invalid plant ID')
  ok(res,await service.updatePlant(req.user.id,req.params.id,req.body))
})
module.exports={logCare,getCareTasks,getCareLog,editLog,deleteLog,editPlant}
