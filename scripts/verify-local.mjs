import { spawnSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../', import.meta.url))
const args = ['compose', '--env-file', 'deploy/.env.local', '-f', 'deploy/compose.local.yaml']
function compose(...command) {
  const result = spawnSync('docker', [...args, ...command], {cwd:root,stdio:'inherit',windowsHide:true})
  if (result.error || result.status !== 0) throw Error('Local verification command failed: '+command[0])
}
const database = 'verify_' + randomBytes(8).toString('hex')
let created = false
try {
  compose('exec','-T','-e','GL_VERIFY_LOCAL_STACK=yes','backend','node','backend/scripts/verify-local-stack.js')
  // Payment and SMS tests create fixture records in a different database and
  // substitute provider transport. The backend has no external network access.
  compose('exec','-T','db','createdb','-U','greelooker',database)
  created = true
  const test = ['exec','-T','-e','NODE_ENV=test','-e','DB_NAME='+database,'-e','PHASE2_DISPOSABLE_DB=yes','-e','RATE_LIMIT_SHARED=false','backend','node']
  for (const script of ['migrate','verify-commerce','verify-admin-notifications','verify-care','verify-rate-limits']) {
    compose(...test,'backend/scripts/'+script+'.js')
  }
  console.log('Local verification completed with simulated payment and SMS providers. No money was charged.')
} catch (error) {
  console.error(error.message)
  process.exitCode = 1
} finally {
  if (created) {
    try { compose('exec','-T','db','dropdb','-U','greelooker',database) }
    catch { process.exitCode = 1 }
  }
}
