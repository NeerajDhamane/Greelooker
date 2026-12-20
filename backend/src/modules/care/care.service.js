const pool=require('../../config/database')
const {transaction}=require('../../config/transaction')
const {computeCareStatus}=require('../../utils/care-status')
const {ACTIONS}=require('./care.validators')

const problem=(status,message)=>Object.assign(new Error(message),{status})
async function lockPlant(client,id,userId) {
  const {rows}=await client.query('SELECT * FROM user_plants WHERE id=$1 AND user_id=$2 FOR UPDATE',[id,userId])
  if(!rows.length)throw problem(404,'Plant not found')
  return rows[0]
}
function publicLog(row) {
  return {
    id:row.id,userPlantId:row.user_plant_id,action:row.action,note:row.note,logged_at:row.logged_at,
    revision:row.revision,cursorAt:row.cursor_at,plant_name:row.plant_name,nickname:row.nickname,room:row.room,emoji:row.emoji,
  }
}
async function listTasks(userId) {
  const {rows}=await pool.query(`SELECT * FROM plant_care_schedule_status
    WHERE user_id=$1 AND survival IS DISTINCT FROM 'died' AND next_due_at<=now()
    ORDER BY next_due_at,user_plant_id,action`,[userId])
  return rows.map(row=>({
    userPlantId:row.user_plant_id,name:row.name,nickname:row.nickname,room:row.room,emoji:row.emoji,
    action:row.action,dueAt:row.next_due_at,daysOverdue:computeCareStatus(row.next_due_at,row.action).daysOverdue,
  }))
}
async function recordCare(userId,input) {
  return transaction(async client=>{
    const {user_plant_id,action,note,request_key,expected_due_at}=input
    const plant=await lockPlant(client,user_plant_id,userId)
    const previous=request_key?(await client.query('SELECT * FROM care_logs WHERE user_plant_id=$1 AND request_key=$2',[plant.id,request_key])).rows[0]:null
    if(previous){
      if(previous.action!==action||(previous.note||null)!==(note||null)||(input.performed_at&&new Date(previous.logged_at).getTime()!==Date.parse(input.performed_at)))throw problem(409,'This care request was already used for a different action')
      return publicLog(previous)
    }
    const outcome=(await client.query('SELECT survival FROM plant_outcomes WHERE collection_id=$1 AND user_id=$2',[plant.id,userId])).rows[0]
    if(outcome?.survival==='died')throw problem(409,'This plant was marked as having died. Update the check-in before logging new care.')
    if(expected_due_at){
      const schedule=(await client.query('SELECT next_due_at FROM plant_care_schedule_status WHERE user_plant_id=$1 AND action=$2',[plant.id,action])).rows[0]
      if(!schedule?.next_due_at||new Date(schedule.next_due_at).getTime()!==Date.parse(expected_due_at)||
        new Date(schedule.next_due_at)>new Date()||input.performed_at)throw problem(409,'This care task changed. Refresh your schedule.')
    }
    const {rows}=await client.query(`INSERT INTO care_logs(user_plant_id,action,note,logged_at,request_key)
      VALUES ($1,$2,$3,COALESCE($4::timestamptz,now()),$5) RETURNING *`,
    [plant.id,action,note||null,input.performed_at??null,request_key??null])
    return publicLog(rows[0])
  })
}
async function listLogs(userId,{plantId,before,beforeId,limit=50}={}) {
  const {rows}=await pool.query(`SELECT cl.*,to_char(cl.logged_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS cursor_at,p.name AS plant_name,p.emoji,up.nickname,up.room
    FROM care_logs cl JOIN user_plants up ON cl.user_plant_id=up.id JOIN plants p ON p.id=up.plant_id
    WHERE up.user_id=$1 AND ($2::integer IS NULL OR up.id=$2)
      AND ($3::timestamptz IS NULL OR (cl.logged_at,cl.id)<($3,$4::integer))
    ORDER BY cl.logged_at DESC,cl.id DESC LIMIT $5`,[userId,plantId??null,before??null,beforeId??null,limit])
  return rows.map(publicLog)
}
async function lockLog(client,id,userId) {
  const {rows}=await client.query('SELECT up.id FROM care_logs cl JOIN user_plants up ON up.id=cl.user_plant_id WHERE cl.id=$1 AND up.user_id=$2',[id,userId])
  if(!rows.length)throw problem(404,'Care log not found')
  await lockPlant(client,rows[0].id,userId)
  const result=await client.query('SELECT * FROM care_logs WHERE id=$1 AND user_plant_id=$2 FOR UPDATE',[id,rows[0].id])
  if(!result.rows.length)throw problem(404,'Care log not found')
  return result.rows[0]
}
async function editLog(userId,id,input) {
  return transaction(async client=>{
    const log=await lockLog(client,id,userId)
    if(log.revision!==input.revision)throw problem(409,'Care log changed. Refresh the history.')
    const {rows}=await client.query('UPDATE care_logs SET action=$2,note=$3,logged_at=$4,revision=revision+1 WHERE id=$1 RETURNING *',
      [id,input.action,input.note||null,input.performed_at])
    return publicLog(rows[0])
  })
}
async function deleteLog(userId,id,revision) {
  return transaction(async client=>{
    const log=await lockLog(client,id,userId)
    if(log.revision!==revision)throw problem(409,'Care log changed. Refresh the history.')
    await client.query('DELETE FROM care_logs WHERE id=$1',[id])
    return {removed:true}
  })
}
async function updatePlant(userId,id,input) {
  return transaction(async client=>{
    const plant=await lockPlant(client,id,userId)
    if(plant.revision!==input.revision)throw problem(409,'Plant changed. Refresh its details.')
    const {rows}=await client.query('UPDATE user_plants SET room=$2,nickname=$3,notes=$4,revision=revision+1 WHERE id=$1 RETURNING *',
      [id,input.room,input.nickname||null,input.notes||null])
    if(input.schedules){
      for(const action of ACTIONS){
        const interval=input.schedules[action]
        if(interval==='default'){
          await client.query('DELETE FROM user_plant_care_schedules WHERE user_plant_id=$1 AND action=$2',[id,action])
        }else{
          await client.query(`INSERT INTO user_plant_care_schedules(user_plant_id,action,interval_days) VALUES ($1,$2,$3)
            ON CONFLICT(user_plant_id,action) DO UPDATE SET interval_days=EXCLUDED.interval_days,
            started_at=CASE WHEN user_plant_care_schedules.interval_days IS NULL AND EXCLUDED.interval_days IS NOT NULL THEN now() ELSE user_plant_care_schedules.started_at END`,[id,action,interval])
        }
      }
    }
    return rows[0]
  })
}
module.exports={listTasks,recordCare,listLogs,editLog,deleteLog,updatePlant,lockPlant,problem}
