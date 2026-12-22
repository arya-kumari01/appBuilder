const { scrypt, timingSafeEqual } = require('node:crypto')
const { promisify } = require('node:util')
const jwt = require('jsonwebtoken')
const { Core } = require('@adobe/aio-sdk')
const libDb = require('@adobe/aio-lib-db')

const { generateAccessToken } = Core.AuthClient

const scryptAsync = promisify(scrypt)

// Verify password against stored scrypt hash
async function verifyPassword(password, storedHash) {
  try {
    const [algorithm, salt, hash] = storedHash.split(':')

    if (algorithm !== 'scrypt' || !salt || !hash) {
      return false
    }

    const storedBuffer = Buffer.from(hash, 'hex')

    if (
      storedBuffer.length !== 64 ||
      !/^[0-9a-f]{128}$/i.test(hash)
    ) {
      return false
    }

    const suppliedBuffer = await scryptAsync(
      password,
      salt,
      storedBuffer.length
    )

    return timingSafeEqual(storedBuffer, suppliedBuffer)
  } catch (error) {
    return false
  }
}

// Main Adobe I/O Runtime action
async function main(params) {
  let client

  try {
    const { email, password } = params

    // Step 1: Validate login input
    if (
      typeof email !== 'string' ||
      typeof password !== 'string' ||
      !email.trim() ||
      !password
    ) {
      return {
        statusCode: 400,
        body: {
          error: 'Email and password are required'
        }
      }
    }

    const normalizedEmail = email.trim().toLowerCase()

    // Step 2: Verify JWT configuration
    if (
      typeof params.JWT_SECRET !== 'string' ||
      params.JWT_SECRET.length < 32
    ) {
      console.error('JWT signing secret is not configured')

      return {
        statusCode: 500,
        body: {
          error: 'Login service configuration error'
        }
      }
    }

    // Step 3: Generate Adobe IMS token
    const token = await generateAccessToken(params)

    // Step 4: Connect to App Builder Database
    const db = await libDb.init({
      token: token.access_token,
      region: 'amer'
    })

    client = await db.connect()

    // Step 5: Access users collection
    const users = await client.collection('users')

    // Step 6: Find user by email
    const user = await users.findOne({
      email: normalizedEmail
    })

    // Step 7: Verify user credentials
    if (!user || typeof user.passwordHash !== 'string') {
      return {
        statusCode: 401,
        body: {
          error: 'Invalid email or password'
        }
      }
    }

    const passwordValid = await verifyPassword(
      password,
      user.passwordHash
    )

    if (!passwordValid) {
      return {
        statusCode: 401,
        body: {
          error: 'Invalid email or password'
        }
      }
    }

    // Step 8: Generate customer authentication token
    // Step 8: Generate customer authentication token
const customerToken = jwt.sign(
  {
    sub: String(user._id),
    email: user.email,
    role: user.role === 'admin' ? 'admin' : 'customer'
  },
  params.JWT_SECRET,
  {
    algorithm: 'HS256',
    expiresIn: '1h',
    issuer: 'aryaEcommAppBuilder',
    audience: 'aryaEcommCustomers'
  }
)

    // Step 9: Return successful login response
    return {
      statusCode: 200,
      body: {
        message: 'Login successful',
        token: customerToken,
        tokenType: 'Bearer',
        expiresIn: 3600
      }
    }

  } catch (error) {
    console.error('Login failed:', error.name)

    return {
      statusCode: 500,
      body: {
        error: 'Login failed'
      }
    }

  } finally {
    if (client) {
      await client.close()
    }
  }
}

exports.main = main