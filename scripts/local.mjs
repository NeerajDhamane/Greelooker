import fs from 'node:fs'
import path from 'node:path'
import { randomBytes } from 'node:crypto'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../', import.meta.url))
const config = path.join(root, 'deploy', 'compose.local.yaml')
const secrets = path.join(root, 'deploy', '.env.local')
const action = process.argv[2] || 'up'

if (!['up', 'stop', 'status', 'logs'].includes(action)) {
  console.error('Usage: npm run local -- [up|stop|status|logs]')
  process.exitCode = 1
} else {
  if (action === 'up') {
    const names = ['GL_LOCAL_DB_PASSWORD', 'GL_LOCAL_JWT_SECRET', 'GL_LOCAL_AI_TOKEN', 'GL_LOCAL_EXPORT_SECRET']
    const existing = fs.existsSync(secrets) ? fs.readFileSync(secrets, 'utf8') : ''
    const missing = names.filter(name => !existing.split(/\r?\n/).some(line => line.startsWith(name + '=')))
    if (missing.length) {
      const values = missing.map(name => name + '=' + randomBytes(32).toString('hex')).join('\n')
      fs.appendFileSync(secrets, (existing && !existing.endsWith('\n') ? '\n' : '') + values + '\n', { mode: 0o600 })
    }
  }
  if (!fs.existsSync(secrets)) {
    console.error('Start GreeLooker with npm run local first.')
    process.exitCode = 1
  } else {
    const commands = {
      up: ['up', '-d', '--build', '--wait'],
      stop: ['stop'],
      status: ['ps', '-a'],
      logs: ['logs', '--tail', '100'],
    }
    const result = spawnSync('docker', ['compose', '--env-file', secrets, '-f', config, ...commands[action]], {
      cwd: root, stdio: 'inherit', windowsHide: true,
    })
    if (result.error) console.error('Docker could not be started. Open Docker Desktop and retry.')
    process.exitCode = result.status ?? 1
    if (result.status === 0 && action === 'up') console.log('GreeLooker is ready at http://localhost:8080')
  }
}
