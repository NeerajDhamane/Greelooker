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

const { growingConditionsSchema, getGrowingConditions, updateGrowingConditions } = require('./growing-conditions')
router.get('/growing-conditions', protect, getGrowingConditions)
router.put('/growing-conditions', protect, validateBody(growingConditionsSchema), updateGrowingConditions)

const consent=require('./ai-consent')
router.get('/ai-consent',protect,consent.getConsent)
router.put('/ai-consent',protect,validateBody(consent.schema),consent.setConsent)

router.get('/profile', protect, getProfile)
router.put('/profile', protect, validateBody(updateProfileSchema), updateProfile)
router.post('/care-log', protect, validateBody(logCareSchema), logCare)
router.get('/care-log', protect, getCareLog)
const {editLog,deleteLog}=require('../care/care.controller')
const {editLogSchema}=require('../care/care.validators')
router.put('/care-log/:id',protect,validateBody(editLogSchema),editLog)
router.delete('/care-log/:id',protect,deleteLog)
router.get('/care-tasks', protect, getCareTasks)

module.exports = router
