const express = require('express')
const router = express.Router()
const {
  register,
  login,
  googleAuth,
  forgotPassword,
  resetPassword,
  getMe,
} = require('./auth.controller')
const { protect } = require('../../middleware/auth')
const validateBody = require('../../middleware/validate')
const {
  registerSchema,
  loginSchema,
  googleAuthSchema,
  forgotPasswordSchema,
  resetPasswordSchema,
} = require('./auth.validators')
const { authLimiter } = require('../../middleware/rate-limiters')

router.post('/register', authLimiter, validateBody(registerSchema), register)
router.post('/login', authLimiter, validateBody(loginSchema), login)
router.post('/google', authLimiter, validateBody(googleAuthSchema), googleAuth)
router.post('/forgot-password', authLimiter, validateBody(forgotPasswordSchema), forgotPassword)
router.post('/reset-password', authLimiter, validateBody(resetPasswordSchema), resetPassword)
router.get('/me', protect, getMe)

module.exports = router
