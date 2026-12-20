const { z } = require('zod')

const updateProfileSchema = z.object({
  name: z.string().trim().min(1, 'Name is required').max(100),
  // Optional: accounts created via Google Sign-In may have no phone at
  // all, and shouldn't be forced to add one just to update their name.
  phone: z.string().trim().optional().nullable()
    .refine((v) => !v || v.length >= 6, 'Enter a valid phone number'),
})

const {logCareSchema}=require('../care/care.validators')
module.exports = { updateProfileSchema, logCareSchema }
