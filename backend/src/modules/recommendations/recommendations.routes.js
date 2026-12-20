const express = require('express')
const router = express.Router()
const { getRecommendations } = require('./recommendations.controller')
const { protect } = require('../../middleware/auth')
const validateBody = require('../../middleware/validate')
const { recommendSchema } = require('./recommendations.validators')

router.post('/', protect, validateBody(recommendSchema), getRecommendations)

module.exports = router
