const express = require('express')
const router = express.Router()
const { createOrder, getMyOrders } = require('./orders.controller')
const { protect } = require('../../middleware/auth')
const validateBody = require('../../middleware/validate')
const { createOrderSchema } = require('./orders.validators')

router.post('/', protect, validateBody(createOrderSchema), createOrder)
router.get('/', protect, getMyOrders)

module.exports = router
