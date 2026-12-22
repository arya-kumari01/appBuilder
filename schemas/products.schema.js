const productSchema = {
  type: 'object',

  required: [
    'productId',
    'name',
    'price',
    'category',
    'stock'
  ],

  properties: {
    productId: {
      type: 'string',
      minLength: 1
    },

    name: {
      type: 'string',
      minLength: 1
    },

    description: {
      type: 'string'
    },

    price: {
      type: 'number',
      minimum: 0
    },

    category: {
      type: 'string',
      minLength: 1
    },

    imageUrl: {
      type: 'string'
    },

    stock: {
      type: 'integer',
      minimum: 0
    }
  }
}

module.exports = productSchema