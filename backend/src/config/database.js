const { Pool } = require('pg')
require('./env')
const {getDatabaseConfig}=require('./database-config')
const {log}=require('../utils/logger')

const pool=new Pool(getDatabaseConfig())
pool.on('error',()=>log('error','database_idle_connection_error'))
module.exports=pool
