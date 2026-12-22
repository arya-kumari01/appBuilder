const userSchema = {
  type: 'object',

  required: [
    'name',
    'email',
    'passwordHash',
    'createdAt'
  ],

  properties: {
    name: {
      type: 'string',
      minLength: 2
    },

    email: {
      type: 'string',
      minLength: 5,
      pattern: '^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$'
    },

    passwordHash: {
      type: 'string',
      minLength: 1
    },

    createdAt: {
      type: 'string'
    }
  }
}

module.exports = userSchema