const { Core } = require('@adobe/aio-sdk')
const { generateAccessToken } = Core.AuthClient
const libDb = require('@adobe/aio-lib-db')

async function main(params) {
  let client

  try {
    // Step 1: Get product ID
    const productId = params.productId

    if (
      typeof productId !== 'string' ||
      !/^[A-Za-z0-9_-]{1,40}$/.test(productId)
    ) {
      return {
        statusCode: 400,
        body: {
          error: 'Valid product ID is required'
        }
      }
    }

    // Step 2: Generate Adobe IMS access token
    const token = await generateAccessToken(params)

    // Step 3: Connect to App Builder Database
    const db = await libDb.init({
      token: token.access_token,
      region: 'amer'
    })

    client = await db.connect()

    // Step 4: Access products collection
    const products = await client.collection('products')

    // Step 5: Find product by ID
    let product = null

    try {
      product = await products.findOne({
        productId: productId,
        isActive: true
      })
    } catch (error) {
      if (!error.message?.includes('Document not found')) {
        throw error
      }
    }

    // Step 6: Handle product not found
    if (!product) {
      return {
        statusCode: 404,
        body: {
          error: 'Product not found'
        }
      }
    }

    // Step 7: Return product details
    return {
      statusCode: 200,
      body: {
        success: true,
        product: {
          productId: product.productId,
          name: product.name,
          description: product.description,
                    category: product.category,
          price: product.price,
          currency: product.currency,
          stock: product.stock,
          imageUrl: product.imageUrl
        }
      }
    }

  } catch (error) {
    console.error('Get product details failed:', error.message)

    return {
      statusCode: 500,
      body: {
        success: false,
        error: 'Failed to retrieve product details'
      }
    }

  } finally {
    if (client) {
      await client.close()
    }
  }
}

exports.main = main
 