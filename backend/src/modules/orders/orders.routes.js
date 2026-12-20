const express = require('express')
const router = express.Router()
const controller=require('./orders.controller')
const { protect } = require('../../middleware/auth')
const validateBody = require('../../middleware/validate')
const { createOrderSchema,quoteSchema,verifySchema } = require('./orders.validators')

router.get('/products/:source',controller.getProducts)
router.post('/quote',protect,validateBody(quoteSchema),controller.quote)
router.post('/',protect,validateBody(createOrderSchema),controller.createOrder)
router.get('/',protect,controller.getMyOrders)
router.get('/:id',protect,controller.getOrder)
router.post('/:id/payment',protect,controller.paymentSession)
router.post('/:id/verify',protect,validateBody(verifySchema),controller.verify)
router.post('/:id/cancel',protect,controller.cancel)
router.post('/:id/refresh',protect,controller.refresh)

module.exports = router
