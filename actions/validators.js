const userSchema = require('../schemas/users.schema')
const productSchema = require('../schemas/products.schema')

// Validate a document against our basic schema rules
function validateSchema(data, schema) {
  const errors = []

  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    return { valid: false, errors: ['Input must be an object'] }
  }

  for (const field of schema.required || []) {
    if (data[field] === undefined || data[field] === null) {
      errors.push(`${field} is required`)
    }
  }

  for (const [field, rules] of Object.entries(schema.properties || {})) {
    const value = data[field]

    if (value === undefined || value === null) continue

    if (rules.type === 'string') {
      if (typeof value !== 'string') {
        errors.push(`${field} must be a string`)
        continue
      }

      if (rules.minLength !== undefined &&
          value.length < rules.minLength) {
        errors.push(`${field} must have at least ${rules.minLength} characters`)
      }

      if (rules.pattern && !new RegExp(rules.pattern).test(value)) {
        errors.push(`${field} has an invalid format`)
      }
    }

    if (rules.type === 'number' || rules.type === 'integer') {
      if (typeof value !== 'number' ||
          !Number.isFinite(value) ||
          (rules.type === 'integer' && !Number.isInteger(value))) {
        errors.push(`${field} must be a valid ${rules.type}`)
        continue
      }

      if (rules.minimum !== undefined && value < rules.minimum) {
        errors.push(`${field} must be at least ${rules.minimum}`)
      }
    }
  }

  return {
    valid: errors.length === 0,
    errors
  }
}

function validateUser(user) {
  return validateSchema(user, userSchema)
}

function validateProduct(product) {
  return validateSchema(product, productSchema)
}

module.exports = {
  validateUser,
  validateProduct
}