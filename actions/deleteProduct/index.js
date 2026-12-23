const jwt = require('jsonwebtoken')
const { Core } = require('@adobe/aio-sdk')
const { generateAccessToken } = Core.AuthClient
const libDb = require('@adobe/aio-lib-db')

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

    let user = null

    try {
      user = await users.findOne({
        email: decoded.email
      })
    } catch (error) {
      if (!error.message?.includes('Document not found')) {
        throw error
      }
    }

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

        // Step 6: Delete product
    const products = await client.collection('products')

    const result = await products.deleteOne({
      productId
    })

    if (result.deletedCount === 0) {
      return {
        statusCode: 404,
        body: { error: 'Product not found' }
      }
    }

    return {
      statusCode: 200,
      body: {
        success: true,
        message: 'Product deleted successfully'
      }
    }

  } catch (error) {
    console.error('Delete product failed:', error.message)

    return {
      statusCode: 500,
      body: { error: 'Product deletion failed' }
    }

  } finally {
    if (client) {
      await client.close()
    }
  }
}

exports.main = main