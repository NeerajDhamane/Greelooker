// Runs db/schema.sql against whichever database src/config/database.js resolves
// (DATABASE_URL, or the discrete DB_* vars). Usage: npm run migrate
const fs = require('fs')
const path = require('path')
const pool = require('../src/config/database')

const run = async () => {
  const schemaPath = path.join(__dirname, '..', 'db', 'schema.sql')
  const sql = fs.readFileSync(schemaPath, 'utf8')

  console.log('Running schema.sql...')
  try {
    await pool.query(sql)
    console.log('✅ Schema is up to date.')
  } catch (err) {
    console.error('❌ Migration failed:', err.message)
    process.exitCode = 1
  } finally {
    await pool.end()
  }
}

run()
