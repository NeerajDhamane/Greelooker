const {getDatabaseConfig}=require('../src/config/database-config')
const {getSecurityConfig}=require('../src/config/security')
const {getAiClient}=require('../src/modules/recommendations/ai-client')
const {serviceConfig}=require('../src/modules/plants/identify')
const gateway=require('../src/modules/orders/razorpay')
const notifications=require('../src/modules/notifications/provider')
const pool=require('../src/config/database')
const {REQUIRED_MIGRATION}=require('../src/middleware/health')

async function main(){
  const checks=[]
  async function check(name,fn){
    try{checks.push({name,passed:Boolean(await fn())})}
    catch{checks.push({name,passed:false})}
  }
  await check('production mode and HTTPS origins',()=>process.env.NODE_ENV==='production'&&Boolean(getSecurityConfig()))
  await check('required database TLS policy',()=>Boolean(getDatabaseConfig().ssl))
  await check('migration and encrypted connection',async()=>{
    const {rows}=await pool.query('SELECT EXISTS(SELECT 1 FROM schema_migrations WHERE version=$1) AS migrated, (SELECT ssl FROM pg_stat_ssl WHERE pid=pg_backend_pid()) AS ssl',[REQUIRED_MIGRATION])
    return rows[0]?.migrated&&rows[0]?.ssl
  })
  await check('local recommendation and vision availability',async()=>{
    if(!getAiClient())return false
    const config=serviceConfig()
    if(!config)return false
    const headers={authorization:'Bearer '+config.token}
    const response=await fetch(new URL('/vision-info',config.url),{headers,signal:AbortSignal.timeout(5000),redirect:'error'})
    const vision=await response.json()
    const health=await fetch(new URL('/health',config.url),{signal:AbortSignal.timeout(5000),redirect:'error'})
    return response.ok&&vision.status==='ready'&&vision.species?.length>0&&health.ok&&(await health.json()).status==='ok'
  })
  await check('live Razorpay configuration',()=>gateway.config()?.mode==='live')
  await check('approved notification configuration',()=>Boolean(notifications.settings()))
  await check('configured inventory and shipping',async()=>{
    const {rows}=await pool.query('SELECT EXISTS(SELECT 1 FROM shop_products WHERE active AND stock_on_hand>stock_reserved) AS stock, EXISTS(SELECT 1 FROM shipping_rates WHERE active) AS delivery')
    return rows[0]?.stock&&rows[0]?.delivery
  })
  await check('administrator account',async()=>(await pool.query("SELECT EXISTS(SELECT 1 FROM users WHERE role='admin') AS present")).rows[0].present)
  await check('privacy contact',()=>/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(process.env.PRIVACY_CONTACT||''))
  await check('Google client ID configured',()=>/^[a-zA-Z0-9_-]+\.apps\.googleusercontent\.com$/.test(process.env.GOOGLE_CLIENT_ID||'')&&!process.env.GOOGLE_CLIENT_ID.startsWith('your_'))
  console.log(JSON.stringify({checks,databaseTlsPolicy:process.env.DB_SSL_MODE||'verify-full',configurationReady:checks.every(item=>item.passed)},null,2))
  if(checks.some(item=>!item.passed))process.exitCode=1
}
main().catch(()=>{console.error('Launch preflight failed');process.exitCode=1}).finally(()=>pool.end())
