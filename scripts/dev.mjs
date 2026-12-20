import { spawn } from 'node:child_process'
import { createRequire } from 'node:module'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../', import.meta.url))
const children = []
let stopping = false

const stopChild = (child) => new Promise((resolve) => {
  if (process.platform === 'win32') {
    // Kill only the process tree started here (nodemon also owns a Node child).
    const killer = spawn('taskkill', ['/PID', String(child.pid), '/T', '/F'], { stdio: 'ignore', windowsHide: true })
    killer.once('close', resolve)
    killer.once('error', resolve)
  } else {
    try { process.kill(-child.pid, 'SIGTERM') } catch { /* Already exited. */ }
    resolve()
  }
})

async function stop(code = 0) {
  if (stopping) return
  stopping = true
  await Promise.all(children.map(stopChild))
  process.exitCode = code
}

process.on('SIGINT', () => { void stop() })
process.on('SIGTERM', () => { void stop() })

// Resolve both tools before starting either process, so a missing dependency
// cannot leave half of the development environment running.
const commands = [
  ['frontend', 'vite', 'bin/vite.js', []],
  ['backend', 'nodemon', 'bin/nodemon.js', ['--exitcrash', '--watch', 'src', '--ext', 'js,json', 'src/server.js']],
].map(([workspace, packageName, bin, args]) => {
  const cwd = path.join(root, workspace)
  const require = createRequire(path.join(cwd, 'package.json'))
  const executable = path.join(path.dirname(require.resolve(`${packageName}/package.json`)), bin)
  return { workspace, cwd, executable, args }
})

for (const { workspace, cwd, executable, args } of commands) {
  const child = spawn(process.execPath, [executable, ...args], {
    cwd, stdio: 'inherit', windowsHide: true, detached: process.platform !== 'win32',
  })
  children.push(child)
  // An optional IPC parent (the launcher smoke test) can track only our PIDs.
  if (process.send) process.send({ workspace, pid: child.pid })
  child.once('error', (error) => {
    console.error(`${workspace} could not start: ${error.message}`)
    void stop(1)
  })
  child.once('exit', (code, signal) => {
    if (!stopping) {
      console.error(`${workspace} stopped (${signal || code}); stopping development processes.`)
      void stop(code || 1)
    }
  })
}
