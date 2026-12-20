const express = require('express')
const cors = require('cors')
require('./config/env')
const { notFound, errorHandler } = require('./middleware/error-handler')
const { generalLimiter } = require('./middleware/rate-limiters')

const app = express()

// ── CORS ─────────────────────────────────────────────────────
// Restricted to explicit allowed origin(s) instead of wide-open cors()
// (Bug #21). Set CORS_ORIGIN in .env as a single origin or a
// comma-separated list for multiple environments, e.g.:
//   CORS_ORIGIN=http://localhost:5173,https://greelooker.example.com
const allowedOrigins = (process.env.CORS_ORIGIN || 'http://localhost:5173')
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean)

app.use(
  cors({
    origin: (origin, callback) => {
      // Allow non-browser requests (no Origin header, e.g. curl/Postman)
      if (!origin || allowedOrigins.includes(origin)) {
        return callback(null, true)
      }
      return callback(new Error('Not allowed by CORS'))
    },
  })
)

// Middleware
app.use(express.json())
app.use(generalLimiter)

// Test route
app.get('/', (req, res) => {
  res.json({ success: true, data: { message: '🌿 GreeLooker API is running' } })
})

// Routes
app.use('/api/auth', require('./modules/auth/auth.routes'))
app.use('/api/plants', require('./modules/plants/plants.routes'))
app.use('/api/users', require('./modules/users/users.routes'))
app.use('/api/orders', require('./modules/orders/orders.routes'))
app.use('/api/gifting', require('./modules/gifting/gifting.routes'))
app.use('/api/recommend', require('./modules/recommendations/recommendations.routes'))
app.use('/api/commercials', require('./modules/commercials/commercials.routes'))
app.use('/api/chat', require('./modules/chat/chat.routes'))

// Error handling — must be last
app.use(notFound)
app.use(errorHandler)

module.exports = app
