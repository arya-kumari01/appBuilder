const { Core } = require('@adobe/aio-sdk')
const { generateAccessToken } = Core.AuthClient
const libDb = require('@adobe/aio-lib-db')

async function main(params) {
  let client

  try {
    // Step 1: Restrict access to approved administrators
    const callerId = params.__ow_headers?.['x-gw-ims-org-id']

    if (
      !params.ADMIN_IMS_ORG_ID ||
      callerId !== params.ADMIN_IMS_ORG_ID
    ) {
      return {
        statusCode: 403,
        body: { error: 'Administrator access required' }
      }
    }

    // Step 2: Validate incoming products
    const productsData = params.products

    if (
      !Array.isArray(productsData) ||
      productsData.length === 0 ||
      productsData.length > 100
    ) {
      return {
        statusCode: 400,
        body: {
          error: 'Provide an array of 1 to 100 products'
        }
      }
    }

    const productIds = new Set()

    for (const product of productsData) {
      if (
        !product ||
        typeof product.productId !== 'string' ||
        !/^[A-Za-z0-9_-]{1,40}$/.test(product.productId) ||
        productIds.has(product.productId) ||
        typeof product.name !== 'string' ||
        !product.name.trim() ||
        typeof product.description !== 'string' ||
        typeof product.category !== 'string' ||
        !product.category.trim() ||
        typeof product.price !== 'number' ||
        !Number.isFinite(product.price) ||
        product.price < 0 ||
        !Number.isSafeInteger(product.stock) ||
        product.stock < 0 ||
        typeof product.imageUrl !== 'string'
      ) {
        return {
          statusCode: 400,
          body: {
            error: 'Invalid or duplicate product data'
          }
        }
      }

      productIds.add(product.productId)
    }

    // Step 3: Generate Adobe IMS access token
    const token = await generateAccessToken(params)

    // Step 4: Connect to App Builder Database
    const db = await libDb.init({
      token: token.access_token,
      region: 'amer'
    })

    client = await db.connect()

    // Step 5: Access products collection
    const products = await client.collection('products')

    // Step 6: Prepare product documents
    const documents = productsData.map(product => ({
      productId: product.productId,
      name: product.name.trim(),
      description: product.description.trim(),
      category: product.category.trim(),
      price: product.price,
      currency: 'INR',
      stock: product.stock,
      imageUrl: product.imageUrl,
      isActive: true,
      createdAt: new Date().toISOString()
    }))

    // Step 7: Insert products
    // Requires a unique index on productId.
    const result = await products.insertMany(documents)

    return {
      statusCode: 201,
      body: {
        message: 'Products inserted successfully',
        insertedCount: result.insertedCount
      }
    }

  } catch (error) {
    console.error('Bulk ingestion failed:', {
      name: error.name,
      code: error.code,
      message: error.message
    })

    if (
      error.code === 11000 ||
      error.message?.includes('E11000')
    ) {
      return {
        statusCode: 409,
        body: { error: 'Duplicate product ID' }
      }
    }

    return {
      statusCode: 500,
      body: { error: 'Product ingestion failed' }
    }

  } finally {
    if (client) {
      await client.close()
    }
  }
}

exports.main = main