const assert = require('node:assert/strict')
const { test } = require('node:test')
const { execFileSync } = require('node:child_process')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const backend = path.resolve(__dirname, '..')
const envModule = path.join(backend, 'src/config/env.js')

for (const cwd of [path.dirname(backend), backend, os.tmpdir()]) {
  test(`environment loading is independent of cwd: ${path.basename(cwd)}`, () => {
    // Intercept dotenv to assert the exact path without reading local secrets.
    const script = `
      const assert = require('node:assert/strict');
      const dotenv = require.resolve('dotenv', { paths: [${JSON.stringify(backend)}] });
      let options;
      require.cache[dotenv] = { id: dotenv, filename: dotenv, loaded: true, exports: { config: (value) => { options = value } } };
      process.env.NODE_ENV = 'development';
      require(${JSON.stringify(envModule)});
      assert.deepEqual(options, { path: ${JSON.stringify(path.join(backend, '.env'))}, quiet: true });
    `
    execFileSync(process.execPath, ['-e', script], { cwd })
  })
}

test('tests never load a developer environment file', () => {
  const script = `
    const dotenv = require.resolve('dotenv', { paths: [${JSON.stringify(backend)}] });
    require.cache[dotenv] = { id: dotenv, filename: dotenv, loaded: true, exports: { config: () => { throw new Error('dotenv must not run') } } };
    process.env.NODE_ENV = 'test';
    require(${JSON.stringify(envModule)});
  `
  execFileSync(process.execPath, ['-e', script], { cwd: os.tmpdir() })
})

test('migration resolves the original schema and closes its pool from any cwd', () => {
  const script = `
    const assert = require('node:assert/strict');
    const fs = require('node:fs');
    const expected = fs.readFileSync(${JSON.stringify(path.join(backend, 'db/schema.sql'))}, 'utf8');
    const dbFile = ${JSON.stringify(path.join(backend, 'src/config/database.js'))};
    let queried = false;
    let ended = false;
    require.cache[dbFile] = { id: dbFile, filename: dbFile, loaded: true, exports: {
      connect: async () => ({ query: async (sql) => { if (sql === expected) queried = true; if (sql.includes('SELECT version')) return { rows: [{version:'002'},{version:'003-catalog'}] }; return { rows: [] } }, release: () => {} }),
      end: async () => { ended = true },
    } };
    require(${JSON.stringify(path.join(backend, 'scripts/migrate.js'))});
    process.on('beforeExit', () => { assert.equal(queried, true); assert.equal(ended, true) });
  `
  execFileSync(process.execPath, ['-e', script], { cwd: os.tmpdir(), stdio: 'pipe' })
  assert.ok(fs.statSync(path.join(backend, 'db/schema.sql')).size > 0)
})
