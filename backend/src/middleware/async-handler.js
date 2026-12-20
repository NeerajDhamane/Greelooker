// Wraps an async route/controller handler so any thrown error (including a
// rejected promise from an awaited pg query) is forwarded to the global
// errorHandler middleware instead of every controller repeating its own
// try/catch { console.error; res.status(500)... } boilerplate.
const asyncHandler = (fn) => (req, res, next) => {
  Promise.resolve(fn(req, res, next)).catch(next)
}

module.exports = asyncHandler
