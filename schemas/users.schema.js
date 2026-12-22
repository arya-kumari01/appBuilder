const userSchema = {
  type: "object",

  required: ["name", "email", "passwordHash", "role", "createdAt"],

  properties: {
    name: {
      type: "string",
      minLength: 2,
    },

    email: {
      type: "string",
      minLength: 5,
      pattern: "^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$",
    },

    passwordHash: {
      type: "string",
      minLength: 1,
    },

    role: {
      type: "string",
      enum: ["admin", "customer"],
    },

    createdAt: {
      type: "string",
    },
  },
};

module.exports = userSchema;
