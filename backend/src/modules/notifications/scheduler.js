const pool=require('../../config/database')
const {transaction}=require('../../config/transaction')
const {notify}=require('./notification.service')

async function schedule(at=new Date()) {
  const clock=(await pool.query(`SELECT to_char($1::timestamptz AT TIME ZONE 'Asia/Kolkata','YYYY-MM-DD') AS day,
    extract(hour from $1::timestamptz AT TIME ZONE 'Asia/Kolkata')::int AS hour,
    extract(dow from $1::timestamptz AT TIME ZONE 'Asia/Kolkata')::int AS weekday`,[at])).rows[0]
  if(clock.hour<9)return
  const daily='water:'+clock.day, weekly='weekly:'+clock.day, care='care:'+clock.day
  const {rows}=await pool.query(`WITH eligible AS (
    SELECT user_id,water_reminder,weekly_report,care_reminder FROM notification_preferences
    WHERE water_reminder OR care_reminder OR ($4 AND weekly_report)
  ), counts AS (
    SELECT e.user_id,e.water_reminder,e.weekly_report,e.care_reminder,
      (SELECT count(*)::int FROM user_plants up WHERE up.user_id=e.user_id) AS total,
      (SELECT count(*)::int FROM plant_care_schedule_status s WHERE s.user_id=e.user_id AND s.action='watered'
        AND s.survival IS DISTINCT FROM 'died' AND s.next_due_at<=$1) AS due,
      (SELECT count(*)::int FROM plant_care_schedule_status s WHERE s.user_id=e.user_id AND s.action<>'watered'
        AND s.survival IS DISTINCT FROM 'died' AND s.next_due_at<=$1) AS other_due
    FROM eligible e
  ), pending AS (
    SELECT c.*,
      (c.water_reminder AND c.due>0 AND NOT EXISTS(SELECT 1 FROM notification_inbox n WHERE n.user_id=c.user_id AND n.dedupe_key=$2)) AS daily,
      ($4 AND c.weekly_report AND NOT EXISTS(SELECT 1 FROM notification_inbox n WHERE n.user_id=c.user_id AND n.dedupe_key=$3)) AS weekly,
      (c.care_reminder AND c.other_due>0 AND NOT EXISTS(SELECT 1 FROM notification_inbox n WHERE n.user_id=c.user_id AND n.dedupe_key=$5)) AS other
    FROM counts c
  )
  SELECT * FROM pending WHERE daily OR weekly OR other ORDER BY user_id LIMIT 100`,[at,daily,weekly,clock.weekday===0,care])
  for(const row of rows)await transaction(async client=>{
    if(row.daily)await notify(client,row.user_id,{
      kind:'water_due',key:daily,title:'Watering reminder',body:row.due+' plant'+(row.due===1?' needs':'s need')+' watering. Open My Plants to review the care schedule.',
      link:'/myplants',variables:{COUNT:String(row.due)},
    })
    if(row.weekly)await notify(client,row.user_id,{
      kind:'weekly_report',key:weekly,title:'Weekly plant report',body:'You have '+row.total+' plants in your collection and '+row.due+' currently due for watering.',
      link:'/myplants',variables:{TOTAL:String(row.total),DUE:String(row.due)},
    })
    if(row.other)await notify(client,row.user_id,{
      kind:'care_due',key:care,title:'Plant care reminder',body:row.other_due+' scheduled care task'+(row.other_due===1?' is':'s are')+' due. Review your care schedules in My Plants.',
      link:'/myplants',
    })
  })
}
module.exports={schedule}
