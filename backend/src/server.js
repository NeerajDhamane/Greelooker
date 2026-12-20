const app=require('./app')
const pool=require('./config/database')
const {getAiClient}=require('./modules/recommendations/ai-client')
const gateway=require('./modules/orders/razorpay')
const {reconcile}=require('./modules/orders/order-service')
const notificationProvider=require('./modules/notifications/provider')
const {work}=require('./modules/notifications/worker')
const {schedule}=require('./modules/notifications/scheduler')
const {log}=require('./utils/logger')
const {REQUIRED_MIGRATION}=require('./middleware/health')
const {pruneRateLimits}=require('./middleware/shared-rate-store')

const timers=[]
const active=new Set()
let stopping=false
let server

function recurring(name,period,task){
  let running=false
  const tick=()=>{
    if(stopping||running)return
    running=true
    const job=Promise.resolve().then(task)
      .catch(()=>log('error',name+'_failed'))
      .finally(()=>{running=false;active.delete(job)})
    active.add(job)
  }
  timers.push(setInterval(tick,period))
  tick()
}

async function shutdown(signal){
  if(stopping)return
  stopping=true
  log('info','shutdown_started',{signal})
  for(const timer of timers)clearInterval(timer)
  const deadline=setTimeout(()=>process.exit(1),30000)
  deadline.unref()
  if(server)await new Promise(resolve=>server.close(resolve))
  await Promise.allSettled([...active])
  await pool.end()
  clearTimeout(deadline)
  log('info','shutdown_complete')
}

async function start(){
  getAiClient()
  const paymentsEnabled=Boolean(gateway.config())
  notificationProvider.settings()
  const result=await pool.query('SELECT EXISTS(SELECT 1 FROM schema_migrations WHERE version=$1) AS migrated',[REQUIRED_MIGRATION])
  if(!result.rows[0]?.migrated)throw Error('Required database migration has not been applied')
  if(stopping)return
  const port=Number(process.env.PORT||5000)
  if(!Number.isInteger(port)||port<1||port>65535)throw Error('Invalid PORT')
  server=app.listen(port,()=>{
    log('info','api_listening',{port})
    if(paymentsEnabled)recurring('commerce_reconciliation',30000,reconcile)
    if(process.env.RATE_LIMIT_SHARED==='true')recurring('rate_limit_prune',300000,pruneRateLimits)
    recurring('notification_dispatch',10000,work)
    recurring('notification_scheduler',300000,schedule)
  })
  server.requestTimeout=30000
  server.headersTimeout=10000
  server.on('error',()=>{log('error','api_listener_failed');process.exitCode=1;void shutdown('listener_error')})
}
for(const signal of ['SIGINT','SIGTERM'])process.once(signal,()=>{void shutdown(signal)})
start().catch(async()=>{
  log('error','api_start_failed')
  process.exitCode=1
  await shutdown('startup_error')
})
