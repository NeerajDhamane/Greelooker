const { z } = require('zod')

const commercialQuoteSchema = z.object({
  contactName: z.string().trim().min(1, 'Your name is required'),
  businessName: z.string().trim().optional().nullable(),
  segment: z.string().trim().min(1, 'Please select a business type'),
  spaceSizeSqft: z.number().positive().optional().nullable(),
  city: z.string().trim().optional().nullable(),
  phone: z.string().trim().min(6, 'Enter a valid phone number'),
  message: z.string().trim().optional().nullable(),
})

module.exports = { commercialQuoteSchema }
