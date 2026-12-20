const {z}=require('zod')
const ACTIONS=['watered','fertilised','misted','rotated','repotted']
const actionSchema=z.enum(ACTIONS)
const idSchema=z.union([z.string(),z.number()]).refine(value=>/^[1-9]\d*$/.test(String(value))&&Number(value)<=2147483647,'Invalid plant ID')
const dateSchema=z.iso.datetime({offset:true}).refine(value=>Date.parse(value)<=Date.now(),'Care time cannot be in the future')
const noteSchema=z.string().trim().max(1000).nullable().optional()
const logCareSchema=z.strictObject({
  user_plant_id:idSchema,action:actionSchema,note:noteSchema,performed_at:dateSchema.optional(),
  request_key:z.string().regex(/^[A-Za-z0-9_-]{1,160}$/).optional(),
  expected_due_at:z.iso.datetime({offset:true}).optional(),
})
const editLogSchema=z.strictObject({action:actionSchema,note:noteSchema,performed_at:dateSchema,revision:z.number().int().nonnegative()})
const interval=z.number().int().min(1).max(3650).nullable()
const schedulesSchema=z.strictObject({
  watered:z.union([z.literal('default'),interval]),fertilised:interval,misted:interval,rotated:interval,repotted:interval,
})
const editPlantSchema=z.strictObject({
  room:z.string().trim().min(1).max(100),
  nickname:z.string().trim().max(100).nullable(),
  notes:z.string().trim().max(1000).nullable(),
  revision:z.number().int().nonnegative(),
  schedules:schedulesSchema.optional(),
})
const validId=value=>typeof value==='string'&&/^[1-9]\d{0,9}$/.test(value)&&Number(value)<=2147483647

module.exports={ACTIONS,logCareSchema,editLogSchema,editPlantSchema,validId}
