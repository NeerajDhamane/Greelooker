// Single, consistent response envelope for the whole API.
//
// Success:  { success: true,  data: <payload> }
// Error:    { success: false, message: <string>, errors?: <details> }
//
// Every controller should respond via these helpers (or let an unexpected
// error propagate to the global errorHandler, which uses the same shape)
// rather than calling res.json()/res.status().json() directly, so the
// contract is identical across every route (Bug #15).

const ok = (res, data, statusCode = 200) => {
  return res.status(statusCode).json({ success: true, data })
}

const fail = (res, statusCode, message, errors) => {
  const body = { success: false, message }
  if (errors) body.errors = errors
  return res.status(statusCode).json(body)
}

module.exports = { ok, fail }
