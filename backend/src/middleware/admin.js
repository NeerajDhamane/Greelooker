const pool=require('../config/database')
const asyncHandler=require('./async-handler')
const {fail}=require('../utils/api-response')

const requireAdmin=asyncHandler(async(req,res,next)=>{
  const {rows}=await pool.query('SELECT role,session_version FROM users WHERE id=$1',[req.user.id])
  if(rows[0]?.role!=='admin'||(req.user.sv??0)!==rows[0].session_version)return fail(res,403,'Administrator access required. Sign in again if your role changed.')
  next()
})
module.exports={requireAdmin}
