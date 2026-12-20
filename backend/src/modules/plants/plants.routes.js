const express = require('express')
const router = express.Router()
const {
  getAllPlants,
  getPlantById,
  addUserPlant,
  getUserPlants,
} = require('./plants.controller')
const { protect } = require('../../middleware/auth')
const validateBody = require('../../middleware/validate')
const { addUserPlantSchema } = require('./plants.validators')

router.get('/', getAllPlants)
router.get('/:id', getPlantById)
router.post('/user-plants', protect, validateBody(addUserPlantSchema), addUserPlant)
router.get('/user-plants/me', protect, getUserPlants)

module.exports = router
