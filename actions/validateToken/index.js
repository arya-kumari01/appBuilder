const jwt = require('jsonwebtoken')

async function main(params) {
  try {
    // Step 1: Extract customer token
    const headers = params.__ow_headers || {}

    const authorization =
      headers['x-customer-token'] ||
      headers['X-Customer-Token'] ||
      params.customerToken ||
      ''

    const token = authorization.startsWith('Bearer ')
      ? authorization.slice(7).trim()
      : null

    // Step 2: Check whether token exists
    if (!token) {
      return {
        statusCode: 401,
        body: {
          valid: false,
          error: 'Authentication token is required'
        }
      }
    }

    // Step 3: Check JWT secret configuration
    if (
      typeof params.JWT_SECRET !== 'string' ||
      params.JWT_SECRET.length < 32
    ) {
      console.error('JWT secret is not configured')

      return {
        statusCode: 500,
        body: {
          error: 'Token validation service configuration error'
        }
      }
    }

    // Step 4: Verify JWT signature and claims
    const decoded = jwt.verify(
      token,
      params.JWT_SECRET,
      {
        algorithms: ['HS256'],
        issuer: 'aryaEcommAppBuilder',
        audience: 'aryaEcommCustomers',
        maxAge: '1h'
      }
    )

    // Reject tokens without a valid numeric expiration claim
    if (typeof decoded.exp !== 'number' || !Number.isFinite(decoded.exp)) {
      throw new jwt.JsonWebTokenError('exp claim required')
    }

    // Step 5: Return validation result
    return {
      statusCode: 200,
      body: {
        valid: true,
        message: 'Token is valid',
        user: {
          id: decoded.sub,
          email: decoded.email
        }
      }
    }

  } catch (error) {

    if (error.name === 'TokenExpiredError') {
      return {
        statusCode: 401,
        body: {
          valid: false,
          error: 'Token has expired'
        }
      }
    }

    if (error.name === 'JsonWebTokenError' ||
        error.name === 'NotBeforeError') {
      return {
        statusCode: 401,
        body: {
          valid: false,
          error: 'Invalid authentication token'
        }
      }
    }

    console.error('Token validation failed:', error.name)

    return {
      statusCode: 500,
      body: {
        error: 'Token validation failed'
      }
    }
  }
}

exports.main = main