const { z } = require('zod')

const chatMessageSchema = z.object({
  message: z.string().trim().min(1, 'Message cannot be empty').max(500, 'Message is too long'),
  flowState: z
    .object({
      flow: z.literal('recommend'),
      step: z.enum(['room', 'floor', 'sun', 'size', 'area', 'city']),
      answers: z.record(z.string(), z.any()),
    })
    .optional()
    .nullable(),
})

module.exports = { chatMessageSchema }
