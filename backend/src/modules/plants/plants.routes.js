const express = require('express')
const router = express.Router()
const {
  getAllPlants,
  getPlantById,
  addUserPlant,
  getUserPlants,
  searchCatalog,
} = require('./plants.controller')
const { protect } = require('../../middleware/auth')
const validateBody = require('../../middleware/validate')
const { addUserPlantSchema } = require('./plants.validators')
const { survivalSchema, checkIn, removePlant } = require('../recommendations/feedback')
const { router: identifyRouter } = require('./identify')

router.use(identifyRouter)
router.use(require('./acquisition'))
const {editPlant}=require('../care/care.controller')
const {editPlantSchema}=require('../care/care.validators')
router.put('/user-plants/:id',protect,validateBody(editPlantSchema),editPlant)
router.get('/catalog/search',searchCatalog)
router.put('/user-plants/:id/check-in', protect, validateBody(survivalSchema), checkIn)
router.delete('/user-plants/:id', protect, removePlant)
router.get('/', getAllPlants)
router.get('/:id', getPlantById)
router.post('/user-plants', protect, validateBody(addUserPlantSchema), addUserPlant)
router.get('/user-plants/me', protect, getUserPlants)

module.exports = router
