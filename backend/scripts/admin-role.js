const pool=require('../src/config/database')
const {setRole}=require('../src/modules/admin/admin.service')
const [id,role]=process.argv.slice(2)
async function run(){
  if(!/^\d+$/.test(id||'')||Number(id)<1||Number(id)>2147483647||!['customer','admin'].includes(role))throw Error('Usage: node backend/scripts/admin-role.js USER_ID admin|customer')
  console.log(await setRole(Number(id),role))
}
run().catch(error=>{console.error(error.message);process.exitCode=1}).finally(()=>pool.end())
