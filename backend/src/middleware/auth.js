const jwt = require('jsonwebtoken')
const pool = require('../config/database')
const { fail } = require('../utils/api-response')
const asyncHandler=require('./async-handler')

const protect=asyncHandler(async(req,res,next)=>{
  const authHeader=req.headers.authorization
  if(!authHeader?.startsWith('Bearer '))return fail(res,401,'No token, not authorised')
  let decoded
  try {decoded=jwt.verify(authHeader.slice(7),process.env.JWT_SECRET,{algorithms:['HS256']})}
  catch {return fail(res,401,'Token invalid or expired')}
  if(!Number.isInteger(decoded.id)||decoded.id<1||decoded.id>2147483647)return fail(res,401,'Token invalid or expired')
  const {rows}=await pool.query('SELECT session_version FROM users WHERE id=$1',[decoded.id])
  if(!rows.length||rows[0].session_version!==(decoded.sv??0))return fail(res,401,'Session expired. Log in again.')
  req.user=decoded
  next()
})
module.exports={protect}
