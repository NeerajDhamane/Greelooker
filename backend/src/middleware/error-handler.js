// 404 — route not found
const notFound = (req, res, next) => {
  const error = new Error(`Route not found: ${req.originalUrl}`)
  res.status(404)
  next(error)
}

// Global error handler
const errorHandler = (err, req, res, next) => {
  if (res.headersSent) return next(err)
  const status = err.status || err.statusCode || (res.statusCode === 200 ? 500 : res.statusCode)
  const statusCode = Number.isInteger(status) && status >= 400 && status <= 599 ? status : 500
  const body = {
    success: false,
    message: statusCode >= 500 && process.env.NODE_ENV !== 'development' ? 'Internal server error' : err.message,
  }
  if (process.env.NODE_ENV === 'development') {
    body.stack = err.stack
  }
  res.status(statusCode).json(body)
}

module.exports = { notFound, errorHandler }
