import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { ESLint } from 'eslint'

const root = fileURLToPath(new URL('../', import.meta.url))
const engines = [new ESLint({ cwd: root }), new ESLint({ cwd: path.join(root, 'frontend') })]
const [shared, frontend] = await Promise.all([
  engines[0].lintFiles(['backend', 'scripts', 'eslint.config.mjs']),
  engines[1].lintFiles(['.']),
])
const results = [...shared, ...frontend]
const failures = results.reduce((total, result) => total + result.messages.length, 0)
if (failures) {
  const formatter = await engines[0].loadFormatter('stylish')
  console.error(formatter.format(results))
}
console.log(`Strict lint: ${failures} issue(s).`)
process.exitCode = failures ? 1 : 0
