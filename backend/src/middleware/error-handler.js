// 404 — route not found
const notFound = (req, res, next) => {
  const error = new Error(`Route not found: ${req.originalUrl}`)
  res.status(404)
  next(error)
}

// Global error handler
const errorHandler = (err, req, res, next) => {
  const statusCode = res.statusCode === 200 ? 500 : res.statusCode
  const body = {
    success: false,
    message: err.message,
  }
  if (process.env.NODE_ENV !== 'production') {
    body.stack = err.stack
  }
  res.status(statusCode).json(body)
}

module.exports = { notFound, errorHandler }