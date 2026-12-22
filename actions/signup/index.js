const { randomBytes, scrypt: scryptCallback } = require("node:crypto");
const { promisify } = require("node:util");
const { Core } = require("@adobe/aio-sdk");
const { generateAccessToken } = Core.AuthClient;
const libDb = require("@adobe/aio-lib-db");

const { validateUser } = require("../validators");

const scrypt = promisify(scryptCallback);

async function main(params) {
  let client;

  try {
    const { name, email, password } = params;

    // Step 1: Validate signup input
    if (
      typeof name !== "string" ||
      typeof email !== "string" ||
      typeof password !== "string"
    ) {
      return {
        statusCode: 400,
        body: { error: "Name, email and password are required" },
      };
    }

    const normalizedName = name.trim();
    const normalizedEmail = email.trim().toLowerCase();

    if (password.length < 12 || password.length > 128) {
      return {
        statusCode: 400,
        body: { error: "Password must contain 12 to 128 characters" },
      };
    }

    // Step 2: Hash password
    const salt = randomBytes(16).toString("hex");
    const hash = await scrypt(password, salt, 64);

    const passwordHash = `scrypt:${salt}:${hash.toString("hex")}`;

    // Step 3: Prepare user document
    const user = {
      name: normalizedName,
      email: normalizedEmail,
      passwordHash,
      role: "customer",
      createdAt: new Date().toISOString(),
    };

    // Step 4: Validate user document
    const validation = validateUser(user);

    if (!validation.valid) {
      return {
        statusCode: 400,
        body: { errors: validation.errors },
      };
    }

    // Step 5: Generate Adobe IMS access token
    const token = await generateAccessToken(params);

    // Step 6: Connect to App Builder Database
    const db = await libDb.init({
      token: token.access_token,
      region: "amer",
    });

    client = await db.connect();

    // Step 7: Access users collection
    const users = await client.collection("users");

    // Step 8: Check whether the email already exists
    let existingUser = null;

    try {
      existingUser = await users.findOne({
        email: normalizedEmail,
      });
    } catch (error) {
      if (error.message?.includes("Document not found")) {
        existingUser = null;
      } else {
        throw error;
      }
    }

    if (existingUser) {
      return {
        statusCode: 409,
        body: {
          error: "Email already registered",
        },
      };
    }

    // Step 9: Insert new user
    await users.insertOne(user);

    return {
      statusCode: 201,
      body: {
        message: "User registered successfully",
      },
    };
  } catch (error) {
    // Duplicate email index violation
    if (
      error.code === 11000 ||
      (error.name === "DbError" &&
        error.message?.includes("E11000 duplicate key error"))
    ) {
      return {
        statusCode: 409,
        body: { error: "Email already registered" },
      };
    }

    console.error("Signup error details:", {
      name: error.name,
      code: error.code,
      message: error.message,
    });

    return {
      statusCode: 500,
      body: { error: "Registration failed" },
    };
  } finally {
    if (client) {
      await client.close();
    }
  }
}

exports.main = main;
