const { z } = require('zod')

const addUserPlantSchema = z.object({
  plant_id: z.union([z.string(), z.number()]).refine(
    (v) => /^\d+$/.test(String(v)) && Number(v) > 0 && Number(v) <= 2147483647,
    'plant_id is required'
  ),
  recommendation_request_id: z.string().regex(/^\d+$/).optional(),
  room: z.string().trim().min(1, 'room is required').max(100),
  nickname:z.string().trim().max(100).nullable().optional(),
  notes:z.string().trim().max(1000).nullable().optional(),
  allow_duplicate:z.boolean().optional(),
  acquisition_key: z.string().regex(/^[a-zA-Z0-9_-]{1,160}$/).optional(),
})

module.exports = { addUserPlantSchema }
