const {spawnSync}=require('node:child_process')
const fs=require('node:fs')
const path=require('node:path')
const {setTimeout:delay}=require('node:timers/promises')
const pool=require('../src/config/database')
const root=path.resolve(__dirname,'../..')
const runDir=path.join(root,'ai/runs')
fs.mkdirSync(runDir,{recursive:true})
const ephemeral=process.argv.includes('--ephemeral')
let stopping=false
for(const signal of ['SIGINT','SIGTERM'])process.once(signal,()=>{stopping=true})

async function cycle(){
  let connection
  let locked=false
  try{
    connection=await pool.connect()
    locked=(await connection.query('SELECT pg_try_advisory_lock(824019) AS acquired')).rows[0].acquired
    if(!locked){
      console.log('Another feedback cycle is active.')
      return true
    }
    const environment={...process.env}
    if(ephemeral)environment.AI_FEEDBACK_EXPORT_PATH=path.join(runDir,'feedback-'+process.pid+'.json')
    try{
      const commands=[
        [process.execPath,['backend/scripts/export-feedback.js']],
        [environment.PYTHON_EXECUTABLE||'python',['ai/training/train_feedback.py',...(environment.AI_FEEDBACK_EXPORT_PATH?['--dataset',environment.AI_FEEDBACK_EXPORT_PATH]:[]),...(environment.AI_FEEDBACK_REPORT_PATH?['--report',environment.AI_FEEDBACK_REPORT_PATH]:[]),...(process.argv.includes('--promote')?['--promote']:[])]],
      ]
      for(const [command,args] of commands){
        if(stopping)return false
        const result=spawnSync(command,args,{cwd:root,stdio:'inherit',env:environment})
        if(result.error||result.status!==0)throw Error('Feedback cycle subprocess failed')
      }
      return true
    }finally{
      if(ephemeral&&fs.existsSync(environment.AI_FEEDBACK_EXPORT_PATH))fs.unlinkSync(environment.AI_FEEDBACK_EXPORT_PATH)
    }
  }catch(error){console.error(error.message);return false}
  finally{
    try{if(locked)await connection.query('SELECT pg_advisory_unlock(824019)')}
    finally{connection?.release()}
  }
}
async function run(){
  try{
    if(!process.argv.includes('--watch')){if(!await cycle())process.exitCode=1;return}
    const hours=Number(process.env.AI_RETRAIN_INTERVAL_HOURS||24)
    if(!Number.isFinite(hours)||hours<1||hours>168)throw Error('Retraining interval must be 1–168 hours')
    while(!stopping){
      await cycle()
      // Sleep in short intervals so a deployment can shut down cleanly.
      const until=Date.now()+hours*3600000
      while(!stopping&&Date.now()<until)await delay(Math.min(1000,until-Date.now()))
    }
  }finally{await pool.end()}
}
run().catch(error=>{console.error(error.message);process.exitCode=1})
