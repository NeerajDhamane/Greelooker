const rateLimit = require('express-rate-limit')
const { fail } = require('../utils/api-response')
const {sharedStore}=require('./shared-rate-store')

// Shared handler so rate-limit rejections use the same response envelope
// as the rest of the API instead of express-rate-limit's default body.
const limitHandler = (req, res) => {
  fail(res, 429, 'Too many requests. Please try again later.')
}

// General limiter — applied to the whole API.
const generalLimiter = rateLimit({
  ...sharedStore('general'),
  windowMs: 15 * 60 * 1000, // 15 minutes
  limit: 300,
  standardHeaders: true,
  legacyHeaders: false,
  handler: limitHandler,
})

// Stricter limiter for auth routes — brute-force / credential-stuffing
// protection on /api/auth/register and /api/auth/login (Bug #21).
const authLimiter = rateLimit({
  ...sharedStore('auth'),
  windowMs: 15 * 60 * 1000, // 15 minutes
  limit: 20,
  standardHeaders: true,
  legacyHeaders: false,
  handler: limitHandler,
})

const webhookLimiter=rateLimit({ ...sharedStore('webhooks'),windowMs:15*60*1000,limit:3000,standardHeaders:true,legacyHeaders:false,handler:limitHandler })
module.exports = { generalLimiter, authLimiter, webhookLimiter }
