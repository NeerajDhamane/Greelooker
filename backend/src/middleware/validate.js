const { fail } = require('../utils/api-response')

// Generic request-body validator. Pass a zod schema; on failure it
// responds with a consistent 400 + field-level error details instead of
// each route hand-rolling its own "if (!field) ..." checks (Bug #21).
const validateBody = (schema) => (req, res, next) => {
  const result = schema.safeParse(req.body)

  if (!result.success) {
    const errors = result.error.issues.map((issue) => ({
      field: issue.path.join('.'),
      message: issue.message,
    }))
    return fail(res, 400, 'Invalid request data', errors)
  }

  // Use the parsed (and coerced/defaulted) data going forward.
  req.body = result.data
  next()
}

module.exports = validateBody
