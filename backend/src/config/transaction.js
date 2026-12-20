const pool=require('./database')

async function transaction(operation) {
  const client=await pool.connect()
  try {
    await client.query('BEGIN')
    const result=await operation(client)
    await client.query('COMMIT')
    return result
  } catch(err) {
    await client.query('ROLLBACK')
    throw err
  } finally { client.release() }
}

module.exports={transaction}
