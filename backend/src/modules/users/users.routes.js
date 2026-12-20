const express = require('express')
const router = express.Router()
const {
  getProfile,
  updateProfile,
  logCare,
  getCareLog,
  getCareTasks,
} = require('./users.controller')
const { protect } = require('../../middleware/auth')
const validateBody = require('../../middleware/validate')
const { updateProfileSchema, logCareSchema } = require('./users.validators')

router.get('/profile', protect, getProfile)
router.put('/profile', protect, validateBody(updateProfileSchema), updateProfile)
router.post('/care-log', protect, validateBody(logCareSchema), logCare)
router.get('/care-log', protect, getCareLog)
router.get('/care-tasks', protect, getCareTasks)

module.exports = router
