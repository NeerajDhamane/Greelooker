const { z } = require('zod')

const enquirySchema = z.object({
  occasion: z.string().trim().min(1, 'occasion is required'),
  budget: z.union([z.string(), z.number()]).refine(
    (v) => String(v).trim().length > 0,
    'budget is required'
  ),
  message: z.string().trim().optional().nullable(),
})

module.exports = { enquirySchema }
