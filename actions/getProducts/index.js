const { Core } = require("@adobe/aio-sdk");
const { generateAccessToken } = Core.AuthClient;
const libDb = require("@adobe/aio-lib-db");

async function main(params) {
  let client;

  try {
    // Step 1: Read and validate query parameters
    const search =
      typeof params.search === "string"
        ? params.search.trim().slice(0, 100)
        : "";

    const category =
      typeof params.category === "string" ? params.category.trim() : "";

    const page = Math.max(1, Math.min(10000, parseInt(params.page, 10) || 1));

    const limit = Math.max(1, Math.min(50, parseInt(params.limit, 10) || 6));

    const allowedSortFields = ["name", "price", "createdAt"];

    const sortBy = allowedSortFields.includes(params.sortBy)
      ? params.sortBy
      : "name";

    const sortOrder = params.sortOrder === "desc" ? -1 : 1;

    // Step 2: Connect to App Builder Database
    const token = await generateAccessToken(params);

    const db = await libDb.init({
      token: token.access_token,
      region: "amer",
    });

    client = await db.connect();

    // Step 3: Access products collection
    const products = await client.collection("products");

    // Step 4: Build product filters
    const filter = {
      isActive: true,
    };

    if (category && category !== "All") {
      filter.category = category;
    }

    if (search) {
      const escapedSearch = search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

      filter.name = {
        $regex: escapedSearch,
        $options: "i",
      };
    }

    // Step 5: Count matching products
    const totalProducts = await products.countDocuments(filter);

    // Step 6: Apply sorting and pagination
    const skip = (page - 1) * limit;

    const result = await products
      .find(filter)
      .sort({
        [sortBy]: sortOrder,
        productId: 1,
      })
      .skip(skip)
      .limit(limit)
      .toArray();

    // Step 7: Return product data
    return {
      statusCode: 200,
      body: {
        success: true,
        products: result,
        pagination: {
          currentPage: page,
          pageSize: limit,
          totalProducts,
          totalPages: Math.ceil(totalProducts / limit),
        },
      },
    };
  } catch (error) {
    console.error("Get products failed:", error.message);

    return {
      statusCode: 500,
      body: {
        success: false,
        error: "Failed to retrieve products",
      },
    };
  } finally {
    if (client) {
      await client.close();
    }
  }
}

exports.main = main;
