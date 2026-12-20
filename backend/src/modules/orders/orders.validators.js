const { z } = require('zod')

// total uses z.number().min(0) rather than a truthy check, so a
// legitimately free order (total: 0, e.g. a fully-discounted gift) is
// accepted instead of rejected — fixes Bug #19 (`!total` treats 0 as
// "missing").
const createOrderSchema = z.object({
  items: z
    .array(
      z.object({
        name: z.string().trim().min(1, 'item name is required'),
        qty: z.number().positive('item qty must be greater than 0'),
        price: z.number().min(0, 'item price cannot be negative'),
      })
    )
    .min(1, 'items must contain at least one item'),
  total: z.number().min(0, 'total cannot be negative'),
  type: z.string().trim().min(1, 'type is required'),
})

module.exports = { createOrderSchema }
