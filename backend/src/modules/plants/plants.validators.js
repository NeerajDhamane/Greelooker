const { z } = require('zod')

const addUserPlantSchema = z.object({
  plant_id: z.union([z.string(), z.number()]).refine(
    (v) => String(v).trim().length > 0,
    'plant_id is required'
  ),
  room: z.string().trim().min(1, 'room is required'),
})

module.exports = { addUserPlantSchema }
