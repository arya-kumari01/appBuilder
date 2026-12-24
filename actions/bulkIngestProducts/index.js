const jwt = require("jsonwebtoken");
const { Core } = require("@adobe/aio-sdk");
const { generateAccessToken } = Core.AuthClient;
const libDb = require("@adobe/aio-lib-db");

const { isValidImageUrl } = require("../validators");

async function main(params) {
  let client;

  try {
    // Step 1: Extract customer JWT
    const headers = params.__ow_headers || {};

    const authorization =
      headers["x-customer-token"] || headers["X-Customer-Token"] || "";

    const match = /^Bearer\s+(\S+)$/i.exec(authorization);

    if (!match) {
      return {
        statusCode: 401,
        body: { error: "Authentication token required" },
      };
    }

    // Step 2: Verify JWT
    if (
      typeof params.JWT_SECRET !== "string" ||
      params.JWT_SECRET.length < 32
    ) {
      return {
        statusCode: 500,
        body: { error: "Authentication configuration error" },
      };
    }

    let decoded;

    try {
      decoded = jwt.verify(match[1], params.JWT_SECRET, {
        algorithms: ["HS256"],
        issuer: "aryaEcommAppBuilder",
        audience: "aryaEcommCustomers",
        maxAge: "1h",
      });
    } catch (error) {
      return {
        statusCode: 401,
        body: { error: "Invalid or expired token" },
      };
    }

    if (
      !decoded ||
      typeof decoded.sub !== "string" ||
      !decoded.sub ||
      typeof decoded.exp !== "number" ||
      !Number.isFinite(decoded.exp)
    ) {
      return {
        statusCode: 401,
        body: { error: "Invalid token identity" },
      };
    }

    // Step 3: Connect to App Builder Database
    const token = await generateAccessToken(params);

    const db = await libDb.init({
      token: token.access_token,
      region: "amer",
    });

    client = await db.connect();

    // Step 4: Verify current admin role
    const users = await client.collection("users");

    let user;

    try {
      user = await users.findOne({
        email: decoded.email,
      });
    } catch (error) {
      if (!error.message?.includes("Document not found")) {
        throw error;
      }
    }

    if (!user || user.role !== "admin") {
      return {
        statusCode: 403,
        body: { error: "Admin access required" },
      };
    }

    // Step 5: Validate product data
    const productsData = params.products;

    if (
      !Array.isArray(productsData) ||
      productsData.length < 1 ||
      productsData.length > 100
    ) {
      return {
        statusCode: 400,
        body: {
          error: "Provide 1 to 100 products",
        },
      };
    }

    const productIds = new Set();

    for (const product of productsData) {
      if (
        !product ||
        typeof product.productId !== "string" ||
        !/^[A-Za-z0-9_-]{1,40}$/.test(product.productId) ||
        productIds.has(product.productId) ||
        typeof product.name !== "string" ||
        !product.name.trim() ||
        typeof product.description !== "string" ||
        typeof product.category !== "string" ||
        !product.category.trim() ||
        typeof product.price !== "number" ||
        !Number.isFinite(product.price) ||
        product.price < 0 ||
        !Number.isSafeInteger(product.stock) ||
        product.stock < 0 ||
        !isValidImageUrl(product.imageUrl)
      ) {
        return {
          statusCode: 400,
          body: { error: "Invalid or duplicate product data" },
        };
      }

      productIds.add(product.productId);
    }

    // Step 6: Prepare product documents
    const products = await client.collection("products");

    const documents = productsData.map((product) => ({
      productId: product.productId,
      name: product.name.trim(),
      description: product.description.trim(),
      category: product.category.trim(),
      price: product.price,
      currency: "INR",
      stock: product.stock,
      imageUrl: product.imageUrl,
      isActive: true,
      createdAt: new Date().toISOString(),
    }));

    // Step 7: Bulk insert
    // Step 7: Bulk insert
    const result = await products.insertMany(documents);

    return {
      statusCode: 201,
      body: {
        message: "Products inserted successfully",
        result,
      },
    };
  } catch (error) {
    console.error("Bulk ingestion failed:", {
      name: error.name,
      code: error.code,
      message: error.message,
    });

    // Handle duplicate product IDs
    if (error.code === 11000 || error.message?.includes("E11000")) {
      return {
        statusCode: 409,
        body: {
          error: "Duplicate product ID",
        },
      };
    }

    return {
      statusCode: 500,
      body: {
        error: "Product ingestion failed",
      },
    };
  } finally {
    // Close database connection
    if (client) {
      await client.close();
    }
  }
}

exports.main = main;
