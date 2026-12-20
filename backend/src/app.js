const express = require('express')
const cors = require('cors')
const helmet = require('helmet')
require('./config/env')
const { getSecurityConfig } = require('./config/security')
const { notFound, errorHandler } = require('./middleware/error-handler')
const { generalLimiter, webhookLimiter } = require('./middleware/rate-limiters')

const app = express()
const { origins: allowedOrigins, trustProxyHops } = getSecurityConfig()
app.set('trust proxy', trustProxyHops || false)
app.use(require('./utils/logger').requestContext)
app.use(helmet())
const health=require('./middleware/health')
app.get('/health/live',health.live)
app.get('/health/ready',health.ready)


// ── CORS ─────────────────────────────────────────────────────
// Restricted to explicit allowed origin(s) instead of wide-open cors()
// (Bug #21). Set CORS_ORIGIN in .env as a single origin or a
// comma-separated list for multiple environments, e.g.:
//   CORS_ORIGIN=http://localhost:5173,https://greelooker.example.com
app.use(
  cors({
    exposedHeaders: ['X-Request-ID'],
    origin: (origin, callback) => {
      // Allow non-browser requests (no Origin header, e.g. curl/Postman)
      if (!origin || allowedOrigins.includes(origin)) {
        return callback(null, true)
      }
      const error = new Error('Origin not allowed')
      error.status = 403
      return callback(error)
    },
  })
)

// Razorpay signs the original request bytes. Register before JSON parsing.
app.post('/api/orders/webhook', webhookLimiter, express.raw({type:'application/json',limit:'100kb'}), require('./modules/orders/orders.controller').webhook)

app.post('/api/notifications/webhook', webhookLimiter, express.json({limit:'32kb'}), require('./modules/notifications/webhook'))

// Middleware
app.use('/api',generalLimiter)
app.use(express.json())


// Test route
app.get('/', (req, res) => {
  res.json({ success: true, data: { message: '🌿 GreeLooker API is running' } })
})

// Routes
app.use('/api/auth', require('./modules/auth/auth.routes'))
app.use('/api/admin', require('./modules/admin/admin.routes'))
app.use('/api/notifications', require('./modules/notifications/notifications.routes'))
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
