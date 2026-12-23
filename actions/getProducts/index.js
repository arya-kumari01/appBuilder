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

    // Step 5 & 6: Count matching products and fetch the requested page
    // concurrently. allSettled makes sure BOTH have finished (successfully or
    // not) before we continue, so client.close() in `finally` never runs
    // while a request is still in flight.
    const skip = (page - 1) * limit;

    const [countOutcome, findOutcome] = await Promise.allSettled([
      products.countDocuments(filter),
      products
        .find(filter)
        .sort({
          [sortBy]: sortOrder,
          productId: 1,
        })
        .skip(skip)
        .limit(limit)
        .toArray(),
    ]);

    if (countOutcome.status === "rejected") {
      throw countOutcome.reason;
    }

    if (findOutcome.status === "rejected") {
      throw findOutcome.reason;
    }

    const totalProducts = countOutcome.value;
    const result = findOutcome.value;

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
