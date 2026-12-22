const { main: bulkIngestProducts } = require('../bulkIngestProducts/index.js')

async function main(params) {
  // Accept one product instead of an array
  const product = params.product

  if (!product || typeof product !== 'object' || Array.isArray(product)) {
    return {
      statusCode: 400,
      body: {
        error: 'Valid product data is required'
      }
    }
  }

  // Reuse existing admin authorization and validation
  const result = await bulkIngestProducts({
    ...params,
    products: [product]
  })

  // Return a response specific to adding one product
  if (result.statusCode === 201) {
    return {
      statusCode: 201,
      body: {
        success: true,
        message: 'Product added successfully'
      }
    }
  }

  return result
}

exports.main = main