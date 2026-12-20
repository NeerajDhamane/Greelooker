const path = require('node:path')

// Resolve from this file, never the caller's working directory. Deployment
// variables take precedence; tests do not load a developer's local secrets.
const envFile = path.resolve(__dirname, '../../.env')
if (process.env.NODE_ENV !== 'test') {
  require('dotenv').config({ path: envFile, quiet: true })
}

module.exports = { envFile }
