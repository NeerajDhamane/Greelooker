const fs=require('node:fs')
const path=require('node:path')
const {spawnSync}=require('node:child_process')
require('../src/config/env')
const {getDatabaseConfig}=require('../src/config/database-config')

function run(){
  const config=getDatabaseConfig()
  const env={...process.env}
  // Use libpq environment variables rather than placing credentials in argv.
  if(config.connectionString){
    const uri=new URL(config.connectionString)
    env.PGHOST=uri.hostname
    env.PGPORT=uri.port||'5432'
    env.PGUSER=decodeURIComponent(uri.username)
    env.PGPASSWORD=decodeURIComponent(uri.password)
    env.PGDATABASE=decodeURIComponent(uri.pathname.slice(1))
  }else{
    Object.assign(env,{PGHOST:config.host||'localhost',PGPORT:String(config.port||5432),PGUSER:config.user,PGPASSWORD:config.password||'',PGDATABASE:config.database})
  }
  if(!env.PGDATABASE||!env.PGUSER)throw Error('Explicit backup database and user are required')
  env.PGSSLMODE=config.ssl?(config.ssl.rejectUnauthorized?'verify-full':'require'):'disable'
  if(process.env.DB_SSL_CA_FILE)env.PGSSLROOTCERT=process.env.DB_SSL_CA_FILE
  else if(config.ssl?.rejectUnauthorized)env.PGSSLROOTCERT='system'
  env.PGCONNECT_TIMEOUT='10'
  const directory=process.env.GL_BACKUP_DIR
  if(!directory)throw Error('GL_BACKUP_DIR must refer to the protected backup destination')
  fs.mkdirSync(directory,{recursive:true,mode:0o700})
  const target=path.resolve(directory,'greelooker-'+new Date().toISOString().replace(/[:.]/g,'-')+'.dump')
  const temporary=target+'.partial'
  try{
    const file=fs.openSync(temporary,'wx',0o600)
    try{
      const dump=spawnSync(process.env.PG_DUMP_BINARY||'pg_dump',['--format=custom','--no-password'],{env,stdio:['ignore',file,'ignore']})
      if(dump.error||dump.status!==0)throw Error('pg_dump failed')
    }finally{fs.closeSync(file)}
    const validate=spawnSync(process.env.PG_RESTORE_BINARY||'pg_restore',['--list',temporary],{stdio:'ignore'})
    if(validate.error||validate.status!==0||!fs.statSync(temporary).size)throw Error('Backup archive could not be validated')
    fs.renameSync(temporary,target)
    console.log('Validated database archive created:',path.basename(target))
  }finally{if(fs.existsSync(temporary))fs.unlinkSync(temporary)}
}
try{run()}catch(error){console.error(error.message);process.exitCode=1}
