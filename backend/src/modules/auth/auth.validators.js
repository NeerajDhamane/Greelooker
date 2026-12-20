const { z } = require('zod')

const registerSchema = z
  .object({
    name: z.string().trim().min(1, 'Name is required'),
    phone: z.string().trim().min(6, 'Enter a valid phone number'),
    password: z.string().min(8, 'Password must be at least 8 characters'),
    confirmPassword: z.string().min(1, 'Please confirm your password'),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  })

const loginSchema = z.object({
  phone: z.string().trim().min(1, 'Phone is required'),
  password: z.string().min(1, 'Password is required'),
})

const googleAuthSchema = z.object({
  credential: z.string().min(1, 'Missing Google credential'),
})

const forgotPasswordSchema = z.object({
  phone: z.string().trim().min(1, 'Phone is required'),
})

const resetPasswordSchema = z
  .object({
    token: z.string().min(1, 'Missing reset token'),
    password: z.string().min(8, 'Password must be at least 8 characters'),
    confirmPassword: z.string().min(1, 'Please confirm your password'),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  })

module.exports = {
  registerSchema,
  loginSchema,
  googleAuthSchema,
  forgotPasswordSchema,
  resetPasswordSchema,
}
