const jwt = require('jsonwebtoken')
const { Core } = require('@adobe/aio-sdk')
const { generateAccessToken } = Core.AuthClient
const libDb = require('@adobe/aio-lib-db')

const { isValidImageUrl } = require('../validators')

async function main(params) {
  let client

  try {
    // Step 1: Extract JWT
    const headers = params.__ow_headers || {}

    const authorization =
      headers['x-customer-token'] ||
      headers['X-Customer-Token'] ||
      ''

    const match = /^Bearer\s+(\S+)$/i.exec(authorization)

    if (!match) {
      return {
        statusCode: 401,
        body: { error: 'Authentication token required' }
      }
    }

    // Step 2: Verify JWT
    if (
      typeof params.JWT_SECRET !== 'string' ||
      params.JWT_SECRET.length < 32
    ) {
      return {
        statusCode: 500,
        body: { error: 'Authentication configuration error' }
      }
    }

    let decoded

    try {
      decoded = jwt.verify(match[1], params.JWT_SECRET, {
        algorithms: ['HS256'],
        issuer: 'aryaEcommAppBuilder',
        audience: 'aryaEcommCustomers',
        maxAge: '1h'
      })
    } catch (error) {
      return {
        statusCode: 401,
        body: { error: 'Invalid or expired token' }
      }
    }

    if (
      !decoded ||
      typeof decoded.email !== 'string' ||
      !decoded.email ||
      typeof decoded.exp !== 'number' ||
      !Number.isFinite(decoded.exp)
    ) {
      return {
        statusCode: 401,
        body: { error: 'Invalid token identity' }
      }
    }

    // Step 3: Connect to database
    const token = await generateAccessToken(params)

    const db = await libDb.init({
      token: token.access_token,
      region: 'amer'
    })

    client = await db.connect()

    // Step 4: Verify admin role
    const users = await client.collection('users')

    const user = await users.findOne({
      email: decoded.email
    })

    if (!user || user.role !== 'admin') {
      return {
        statusCode: 403,
        body: { error: 'Admin access required' }
      }
    }

    // Step 5: Validate product ID
    const productId = params.productId

    if (
      typeof productId !== 'string' ||
      !/^[A-Za-z0-9_-]{1,40}$/.test(productId)
    ) {
      return {
        statusCode: 400,
        body: { error: 'Valid product ID required' }
      }
    }

    // Step 6: Validate allowed updates
    const updates = params.updates

    if (
      !updates ||
      typeof updates !== 'object' ||
      Array.isArray(updates)
    ) {
      return {
        statusCode: 400,
        body: { error: 'Valid updates required' }
      }
    }

    const allowedFields = [
      'name',
      'description',
      'category',
      'price',
      'stock',
      'imageUrl'
    ]

    const fields = Object.keys(updates)

    if (
      fields.length === 0 ||
      fields.some(field => !allowedFields.includes(field))
    ) {
      return {
        statusCode: 400,
        body: { error: 'Invalid update fields' }
      }
    }

    for (const field of fields) {
      const value = updates[field]

      if (['name', 'category', 'description', 'imageUrl'].includes(field)) {
        if (typeof value !== 'string' || !value.trim()) {
          return {
            statusCode: 400,
            body: { error: `Invalid ${field}` }
          }
        }

        updates[field] = value.trim()

        if (field === 'imageUrl' && !isValidImageUrl(updates[field])) {
          return {
            statusCode: 400,
            body: { error: 'Invalid imageUrl' }
          }
        }
      }

      if (field === 'price') {
        if (
          typeof value !== 'number' ||
          !Number.isFinite(value) ||
          value < 0
        ) {
          return {
            statusCode: 400,
            body: { error: 'Invalid price' }
          }
        }
      }

      if (field === 'stock') {
        if (!Number.isSafeInteger(value) || value < 0) {
          return {
            statusCode: 400,
            body: { error: 'Invalid stock' }
          }
        }
      }
    }

    // Step 7: Update product
    const products = await client.collection('products')

    const result = await products.updateOne(
      { productId },
      {
        $set: {
          ...updates,
          updatedAt: new Date().toISOString()
        }
      }
    )

    if (result.matchedCount === 0) {
      return {
        statusCode: 404,
        body: { error: 'Product not found' }
      }
    }

    return {
      statusCode: 200,
      body: {
        success: true,
        message: 'Product updated successfully'
      }
    }

  } catch (error) {
    console.error('Update product failed:', error.message)

    return {
      statusCode: 500,
      body: { error: 'Product update failed' }
    }

  } finally {
    if (client) {
      await client.close()
    }
  }
}

exports.main = main