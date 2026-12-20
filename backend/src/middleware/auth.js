const jwt = require('jsonwebtoken')
const { fail } = require('../utils/api-response')

const protect = (req, res, next) => {
  const authHeader = req.headers.authorization

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return fail(res, 401, 'No token, not authorised')
  }

  const token = authHeader.split(' ')[1]

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET)
    req.user = decoded
    next()
  } catch (err) {
    return fail(res, 401, 'Token invalid or expired')
  }
}

module.exports = { protect }