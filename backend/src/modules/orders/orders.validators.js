const { z } = require('zod')

const source = z.enum(['accessories','gifting'])
const item = z.strictObject({
  source,
  id: z.number().int().positive().max(2147483647),
  qty: z.number().int().min(1).max(99),
  personalMessage: z.string().trim().max(300).optional(),
}).refine(value => value.source === 'gifting' || !value.personalMessage, 'Gift messages are available for gifts')

const address = z.strictObject({
  name: z.string().trim().min(2).max(100),
  phone: z.string().trim().regex(/^[6-9]\d{9}$/, 'Enter a 10-digit Indian mobile number'),
  line1: z.string().trim().min(5).max(180),
  line2: z.string().trim().max(180).optional(),
  city: z.string().trim().min(2).max(100),
  state: z.string().trim().min(2).max(100),
  pincode: z.string().trim().regex(/^[1-9]\d{5}$/, 'Enter a six-digit PIN code'),
  country: z.literal('IN'),
})

const quoteSchema = z.strictObject({items:z.array(item).min(1).max(50),address})
const createOrderSchema = quoteSchema.extend({
  checkoutKey:z.uuid(),
  expectedTotalMinor:z.number().int().min(100).max(100000000),
})
const verifySchema = z.strictObject({
  razorpay_order_id:z.string().regex(/^order_[a-zA-Z0-9]+$/).max(100),
  razorpay_payment_id:z.string().regex(/^pay_[a-zA-Z0-9]+$/).max(100),
  razorpay_signature:z.string().regex(/^[a-fA-F0-9]{64}$/),
})

module.exports={quoteSchema,createOrderSchema,verifySchema,source}
