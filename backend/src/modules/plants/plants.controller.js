const pool=require('../../config/database')
const {transaction}=require('../../config/transaction')
const asyncHandler=require('../../middleware/async-handler')
const {ok,fail}=require('../../utils/api-response')
const {computeCareStatus}=require('../../utils/care-status')
const {problem}=require('../care/care.service')

const getAllPlants=asyncHandler(async(req,res)=>{
  const result=await pool.query('SELECT * FROM plants ORDER BY name ASC')
  ok(res,result.rows)
})
const getPlantById=asyncHandler(async(req,res)=>{
  if(!/^\d{1,10}$/.test(req.params.id)||Number(req.params.id)>2147483647)return fail(res,400,'Invalid plant ID')
  const result=await pool.query('SELECT * FROM plants WHERE id=$1',[req.params.id])
  if(!result.rows.length)return fail(res,404,'Plant not found')
  ok(res,result.rows[0])
})
const searchCatalog=asyncHandler(async(req,res)=>{
  const query=req.query.q??''
  if(typeof query!=='string'||query.length>100)return fail(res,400,'Invalid plant search')
  const value=query.trim()
  const {rows}=await pool.query(`SELECT id,name,scientific_name AS "scientificName",emoji,image_url AS "imageUrl"
    FROM plants WHERE position(lower($1) in lower(name))>0 OR position(lower($1) in lower(COALESCE(scientific_name,'')))>0
    ORDER BY CASE WHEN lower(name)=lower($1) THEN 0 WHEN position(lower($1) in lower(name))=1 THEN 1 ELSE 2 END,name,id LIMIT 30`,[value])
  ok(res,rows)
})

const addUserPlant=asyncHandler(async(req,res)=>{
  const {plant_id,room,nickname,notes,recommendation_request_id,acquisition_key,allow_duplicate}=req.body
  const userId=req.user.id
  const result=await transaction(async client=>{
    // Serialize duplicate detection and idempotent acquisition per owner.
    await client.query('SELECT pg_advisory_xact_lock(824003,$1)',[userId])
    if(acquisition_key){
      const previous=(await client.query('SELECT * FROM user_plants WHERE user_id=$1 AND acquisition_key=$2',[userId,acquisition_key])).rows[0]
      if(previous){
        if(previous.plant_id!==Number(plant_id)||previous.room!==room)throw problem(400,'This acquisition request was already used for a different plant')
        return previous
      }
    }
    const valid=await client.query(`SELECT id FROM plants WHERE id=$1 AND ($2::bigint IS NULL OR EXISTS(
      SELECT 1 FROM recommendation_requests req JOIN recommendation_results rr ON rr.request_id=req.id
      WHERE req.id=$2 AND req.user_id=$3 AND rr.plant_id=$1))`,[plant_id,recommendation_request_id??null,userId])
    if(!valid.rows.length)throw problem(400,'Invalid recommendation or plant')
    if(!allow_duplicate){
      const duplicate=await client.query(`SELECT id FROM user_plants WHERE user_id=$1 AND plant_id=$2 AND lower(btrim(room))=lower($3)
        AND ($4::text IS NULL OR lower(COALESCE(nickname,''))=lower($4)) LIMIT 1`,[userId,plant_id,room,nickname||null])
      if(duplicate.rows.length)return null
    }
    const {rows}=await client.query('INSERT INTO user_plants(user_id,plant_id,room,nickname,notes,acquisition_key) VALUES ($1,$2,$3,$4,$5,$6) RETURNING *',
      [userId,plant_id,room,nickname||null,notes||null,acquisition_key??null])
    if(recommendation_request_id)await client.query("INSERT INTO recommendation_events(request_id,plant_id,user_plant_id,event) VALUES ($1,$2,$3,'added')",[recommendation_request_id,plant_id,rows[0].id])
    return rows[0]
  })
  if(!result)return fail(res,409,'A similar plant is already in this room. Add another individual plant?',[{code:'duplicate_plant'}])
  ok(res,result,201)
})

const getUserPlants=asyncHandler(async(req,res)=>{
  const {rows}=await pool.query(`SELECT up.id,up.plant_id,up.room,up.nickname,up.notes,up.revision,up.added_at,o.survival,
    (up.added_at<=now()-interval '30 days') AS check_in_due,p.name,p.scientific_name,p.emoji,p.category,p.care_level,p.water_freq,p.sunlight,p.image_url,
    COALESCE(care.schedules,'[]'::jsonb) AS schedules
    FROM user_plants up JOIN plants p ON p.id=up.plant_id
    LEFT JOIN plant_outcomes o ON o.collection_id=up.id AND o.user_id=up.user_id
    LEFT JOIN LATERAL (
      SELECT jsonb_agg(jsonb_build_object('action',s.action,'intervalDays',s.interval_days,'usesDefault',s.uses_default,
      'lastPerformedAt',s.last_performed_at,'nextDueAt',s.next_due_at) ORDER BY CASE s.action WHEN 'watered' THEN 0 ELSE 1 END,s.action) AS schedules
      FROM plant_care_schedule_status s WHERE s.user_plant_id=up.id
    ) care ON true
    WHERE up.user_id=$1 ORDER BY up.added_at DESC,up.id DESC`,[req.user.id])
  const plants=rows.map(row=>{
    const schedules=row.schedules.map(schedule=>({...schedule,...computeCareStatus(schedule.nextDueAt,schedule.action),
      ...(row.survival==='died'?{state:'inactive',daysOverdue:null,healthScore:null,careText:'Plant marked as having died'}:{})}))
    const water=schedules.find(schedule=>schedule.action==='watered')
    return {
      id:row.id,plantId:row.plant_id,room:row.room,nickname:row.nickname,notes:row.notes,revision:row.revision,
      addedAt:row.added_at,survival:row.survival,checkInDue:row.check_in_due,
      name:row.name,scientificName:row.scientific_name,emoji:row.emoji,category:row.category,careLevel:row.care_level,
      waterFreq:row.water_freq,sunlight:row.sunlight,imageUrl:row.image_url,schedules,
      healthScore:water?.healthScore??null,daysOverdue:water?.daysOverdue??null,careText:water?.careText??'Schedule not set',
    }
  })
  ok(res,plants)
})
module.exports={getAllPlants,getPlantById,addUserPlant,getUserPlants,searchCatalog}
