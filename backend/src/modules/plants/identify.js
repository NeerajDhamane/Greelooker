const express = require('express')
const rateLimit = require('express-rate-limit')
const { protect } = require('../../middleware/auth')
const asyncHandler = require('../../middleware/async-handler')
const { ok, fail } = require('../../utils/api-response')
const pool = require('../../config/database')
const {serviceUrl}=require('../recommendations/ai-client')
const {sharedStore}=require('../../middleware/shared-rate-store')

const MAX_BYTES = 5 * 1024 * 1024
const TYPES = ['image/jpeg','image/png','image/webp']
const router = express.Router()
const limiter = rateLimit({ ...sharedStore('identify'),windowMs:60_000,limit:10,keyGenerator:req=>String(req.user.id),standardHeaders:'draft-8',legacyHeaders:false,message:{success:false,message:'Too many identification requests. Try again in a minute.'} })

function validSignature(buffer,type) {
  if (!Buffer.isBuffer(buffer) || buffer.length<12 || buffer.length>MAX_BYTES) return false
  if(type==='image/jpeg') return buffer[0]===0xff&&buffer[1]===0xd8&&buffer[2]===0xff
  if(type==='image/png') return buffer.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))
  return type==='image/webp'&&buffer.toString('ascii',0,4)==='RIFF'&&buffer.toString('ascii',8,12)==='WEBP'
}

function validatePrediction(data) {
  if(!data || !/^gl-vision-[a-f0-9]{16}$/.test(data.model_version)||!['identified','unknown'].includes(data.status)||!Array.isArray(data.predictions)||data.predictions.length>3) throw new Error('Invalid response')
  if(data.status==='unknown'&&data.predictions.length!==0 || data.status==='identified'&&!data.predictions.length) throw new Error('Invalid response')
  const seen=new Set()
  for(const p of data.predictions) {
    if(typeof p.scientific_name!=='string'||!p.scientific_name||p.scientific_name.length>200||typeof p.name!=='string'||!p.name||p.name.length>200||!Number.isFinite(p.confidence)||p.confidence<0||p.confidence>1||seen.has(p.scientific_name.toLowerCase())) throw new Error('Invalid prediction')
    seen.add(p.scientific_name.toLowerCase())
  }
  return data
}

let active=0
function serviceConfig() {
  if(process.env.AI_VISION_ENABLED!=='true') return null
  try {
    const url=new URL(serviceUrl())
    const token=process.env.GL_AI_TOKEN
    if(!['http:','https:'].includes(url.protocol)||url.username||url.password||url.pathname!=='/'||url.search||url.hash||!token||token.length<32) return null
    return {url,token}
  } catch { return null }
}

const info=asyncHandler(async(req,res)=>{
  const config=serviceConfig()
  if(!config)return ok(res,{status:'unavailable',species:[]})
  try {
    const response=await fetch(new URL('/vision-info',config.url),{redirect:'error',signal:AbortSignal.timeout(3000),headers:{authorization:`Bearer ${config.token}`}})
    const data=await response.json()
    if(!response.ok||data.status!=='ready'||!Array.isArray(data.species)||data.species.length>1000||data.species.some(name=>typeof name!=='string'||name.length>200))throw Error('Invalid model metadata')
    return ok(res,{status:'ready',species:data.species})
  } catch {return ok(res,{status:'unavailable',species:[]})}
})
const identify=asyncHandler(async (req,res)=>{
  const contentType=req.get('content-type')?.split(';')[0]
  if(!validSignature(req.body,contentType)) return fail(res,400,'Choose a valid JPEG, PNG or WebP image up to 5 MB')
  const config=serviceConfig()
  if(!config) return fail(res,503,'Plant identification is temporarily unavailable')
  if(active>=2) return fail(res,503,'Plant identification is busy. Try again shortly.')
  const {url,token}=config
  let data
  active++
  try {
    const response=await fetch(new URL('/predict/identify',url),{method:'POST',redirect:'error',signal:AbortSignal.timeout(10000),headers:{'content-type':contentType,authorization:`Bearer ${token}`},body:req.body})
    if(response.status===422) return fail(res,400,'The photo could not be decoded. Please try another image.')
    if(!response.ok) throw new Error('Vision unavailable')
    data=validatePrediction(await response.json())
  } catch { return fail(res,503,'Plant identification is temporarily unavailable. Try again.') }
  finally { active-- }
  if(data.status==='unknown') return ok(res,{status:'unknown',modelVersion:data.model_version,predictions:[]})
  // Exact species only. Never map a species prediction to an arbitrary cultivar.
  const names=data.predictions.map(p=>p.scientific_name.toLowerCase())
  const {rows}=await pool.query('SELECT p.id,p.scientific_name,s.available FROM plants p LEFT JOIN plant_shop_availability s ON s.plant_id=p.id WHERE lower(p.scientific_name)=ANY($1::text[]) ORDER BY p.id',[names])
  const predictions=data.predictions.map(p=>{
    const matches=rows.filter(row=>row.scientific_name.toLowerCase()===p.scientific_name.toLowerCase())
    const plant=matches.length===1?matches[0]:null
    return {name:p.name,scientificName:p.scientific_name,confidence:p.confidence,plantId:plant?.id??null,purchaseAvailable:plant?.available===true}
  })
  ok(res,{status:'identified',modelVersion:data.model_version,predictions})
})

router.post('/identify',protect,limiter,express.raw({type:TYPES,limit:MAX_BYTES}),identify)
router.get('/identify/info',protect,limiter,info)
module.exports={router,validSignature,validatePrediction,serviceConfig}
