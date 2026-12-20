import assert from 'node:assert/strict'
import { readdir, readFile, stat } from 'node:fs/promises'
import path from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../../', import.meta.url))
async function files(dir) {
  const entries = await readdir(dir, { withFileTypes: true })
  return (await Promise.all(entries.map((entry) => entry.isDirectory()
    ? files(path.join(dir, entry.name))
    : [path.join(dir, entry.name)]))).flat()
}

for (const workspace of ['frontend', 'backend']) {
  test(`${workspace} relative source imports exist with exact casing for Linux`, async () => {
    const sourceRoot = path.join(root, workspace, 'src')
    for (const file of await files(sourceRoot)) {
      if (!/\.(jsx?|mjs)$/.test(file)) continue
      const content = await readFile(file, 'utf8')
      const imports = content.matchAll(/(?:from\s*|import\s*|require\(\s*)['"](\.[^'"]+)['"]/g)
      for (const [, specifier] of imports) {
        const base = path.resolve(path.dirname(file), specifier)
        let found
        for (const candidate of [base, `${base}.js`, `${base}.jsx`]) {
          try { if ((await stat(candidate)).isFile()) { found = candidate; break } } catch { /* Try extension. */ }
        }
        assert.ok(found, `${file}: unresolved ${specifier}`)
        const relative = path.relative(root, found).split(path.sep)
        let parent = root
        for (const part of relative) {
          assert.ok((await readdir(parent)).includes(part), `Wrong case in ${found}: ${part}`)
          parent = path.join(parent, part)
        }
      }
    }
  })
}

test('all existing browser URLs, including the uncommitted chat page, remain registered', async () => {
  const app = await readFile(path.join(root, 'frontend/src/app/App.jsx'), 'utf8')
  const routes = [...app.matchAll(/<Route\s+path="([^"]+)"/g)].map((match) => match[1]).sort()
  assert.deepEqual(routes, [
    '/', '/login', '/register', '/forgot-password', '/reset-password', '/commercials',
    '/gifting', '/accessories', '/dashboard', '/recommend', '/myplants', '/settings', '/chatbot', '/checkout', '/orders', '/admin', '/notifications', '/privacy', '*',
  ].sort())
  for (const route of ['/dashboard', '/recommend', '/myplants', '/settings', '/chatbot', '/checkout', '/orders', '/admin', '/notifications']) {
    assert.ok(app.split('\n').some((line) => line.includes(`path="${route}"`) && line.includes('<PrivateRoute>')))
  }
})
