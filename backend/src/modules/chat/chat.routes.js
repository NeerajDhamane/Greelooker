const express = require('express')
const router = express.Router()
const { sendChat } = require('./chat.controller')
const { protect } = require('../../middleware/auth')
const validateBody = require('../../middleware/validate')
const { chatMessageSchema } = require('./chat.validators')

router.post('/', protect, validateBody(chatMessageSchema), sendChat)

module.exports = router
