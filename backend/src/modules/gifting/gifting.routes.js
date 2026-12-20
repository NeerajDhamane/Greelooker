const express = require('express')
const router = express.Router()
const { submitEnquiry, getMyEnquiries } = require('./gifting.controller')
const { protect } = require('../../middleware/auth')
const validateBody = require('../../middleware/validate')
const { enquirySchema } = require('./gifting.validators')

router.post('/enquiry', protect, validateBody(enquirySchema), submitEnquiry)
router.get('/enquiry', protect, getMyEnquiries)

module.exports = router
