const { z } = require('zod')

// Values match the normalized codes the frontend sends (see the
// ANSWER_CODE_MAPS in Recommend.jsx — the UI still shows friendly
// labels/emoji, this is just the underlying value sent to the API).
const recommendSchema = z.object({
  room:  z.enum(['bedroom', 'living_room', 'balcony', 'office', 'kitchen', 'bathroom']),
  floor: z.number().int().min(0).max(100),
  sun:   z.enum(['low', 'medium', 'bright', 'direct']),
  size:  z.enum(['small', 'medium', 'large']),
  area:  z.enum(['window', 'corner', 'centre', 'balcony_edge', 'desk', 'bathroom_shelf']),
  city:  z.enum(['mumbai', 'delhi', 'bangalore', 'chennai', 'kolkata', 'pune', 'other']),
})

module.exports = { recommendSchema }
