const express = require('express')
const router = express.Router()
const { submitQuote } = require('./commercials.controller')
const validateBody = require('../../middleware/validate')
const { commercialQuoteSchema } = require('./commercials.validators')

// Public — no `protect` middleware, since the Commercials page itself
// is a public marketing/lead-gen page, not behind login.
router.post('/quote', validateBody(commercialQuoteSchema), submitQuote)

module.exports = router
