const { z } = require('zod')

const updateProfileSchema = z.object({
  name: z.string().trim().min(1, 'Name is required'),
  // Optional: accounts created via Google Sign-In may have no phone at
  // all, and shouldn't be forced to add one just to update their name.
  phone: z.string().trim().optional().nullable()
    .refine((v) => !v || v.length >= 6, 'Enter a valid phone number'),
})

const logCareSchema = z.object({
  user_plant_id: z.union([z.string(), z.number()]).refine(
    (v) => String(v).trim().length > 0,
    'user_plant_id is required'
  ),
  action: z.string().trim().min(1, 'action is required'),
  note: z.string().trim().optional().nullable(),
})

module.exports = { updateProfileSchema, logCareSchema }
