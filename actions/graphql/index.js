const { Core } = require("@adobe/aio-sdk");
const { generateAccessToken } = Core.AuthClient;
const libDb = require("@adobe/aio-lib-db");

const {
  buildSchema,
  parse,
  validate,
  execute,
  GraphQLError,
} = require("graphql");

// Query limits (prevent alias / fragment amplification)
const MAX_QUERY_COST = 60; // nodes visited, with fragments expanded
const MAX_ROOT_FIELDS = 3; // top-level fields per operation
const MAX_DEPTH = 4;
const MAX_PRODUCT_ID_LENGTH = 40;

// Measure an operation with fragment spreads expanded. Stops as soon as a
// limit is exceeded, so hostile queries cannot make this check expensive.
// Call only after validate() succeeds (it rules out fragment cycles).
function checkComplexity(document) {
  const fragments = {};

  for (const def of document.definitions) {
    if (def.kind === "FragmentDefinition") {
      fragments[def.name.value] = def;
    }
  }

  for (const def of document.definitions) {
    if (def.kind !== "OperationDefinition") continue;

    if (def.operation !== "query") {
      return "Only query operations are supported";
    }

    let cost = 0;
    let rootFields = 0;

    const walk = (selectionSet, depth) => {
      for (const selection of selectionSet.selections) {
        if (++cost > MAX_QUERY_COST) {
          return "Query is too complex";
        }

        if (selection.kind === "Field") {
          if (depth === 1 && ++rootFields > MAX_ROOT_FIELDS) {
            return "Too many top-level fields in query";
          }

          if (depth > MAX_DEPTH) {
            return "Query is nested too deeply";
          }

          if (selection.selectionSet) {
            const problem = walk(selection.selectionSet, depth + 1);
            if (problem) return problem;
          }
        } else if (selection.kind === "InlineFragment") {
          const problem = walk(selection.selectionSet, depth);
          if (problem) return problem;
        } else if (selection.kind === "FragmentSpread") {
          const fragment = fragments[selection.name.value];
          if (fragment) {
            const problem = walk(fragment.selectionSet, depth);
            if (problem) return problem;
          }
        }
      }

      return null;
    };

    const problem = walk(def.selectionSet, 1);
    if (problem) return problem;
  }

  return null;
}

// Step 1: Define GraphQL schema
const schema = buildSchema(`
  type Product {
    productId: String!
    name: String
    description: String
    category: String
    price: Float
    stock: Int
    imageUrl: String
    isActive: Boolean
  }

  type Query {
    products(search: String, category: String): [Product!]!
    product(productId: String!): Product
  }
`);

async function main(params) {
  let client;

  try {
    // Step 2: Read GraphQL request
    let request = params.body || params;

    if (typeof request === "string") {
      try {
        request = JSON.parse(request);
      } catch {
        return {
          statusCode: 400,
          body: { errors: [{ message: "Invalid JSON body" }] },
        };
      }
    }

    const { query, variables, operationName } = request;

    if (
      typeof query !== "string" ||
      !query.trim() ||
      query.length > 4000 ||
      (variables != null &&
        (typeof variables !== "object" ||
          Array.isArray(variables)))
    ) {
      return {
        statusCode: 400,
        body: {
          errors: [{ message: "Invalid GraphQL request" }],
        },
      };
    }

    // Step 3: Parse, validate and measure the query BEFORE any
    // IMS token is generated or database connection is opened
    let document;

    try {
      document = parse(query);
    } catch (error) {
      return {
        statusCode: 400,
        body: { errors: [{ message: error.message }] },
      };
    }

    const validationErrors = validate(schema, document);

    if (validationErrors.length > 0) {
      return {
        statusCode: 400,
        body: { errors: validationErrors },
      };
    }

    const complexityProblem = checkComplexity(document);

    if (complexityProblem) {
      return {
        statusCode: 400,
        body: { errors: [{ message: complexityProblem }] },
      };
    }

    // Step 3b: Connect to App Builder Database
    const token = await generateAccessToken(params);

    const db = await libDb.init({
      token: token.access_token,
      region: "amer",
    });

    client = await db.connect();

    const productsCollection = await client.collection("products");

    // Step 4: Define GraphQL resolvers
    const root = {
      products: async ({ search = "", category = "" }) => {
        const filter = { isActive: true };

        if (category && category !== "All") {
          filter.category = category;
        }

        if (search) {
          const safeSearch = search
            .trim()
            .slice(0, 100)
            .replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

          if (safeSearch) {
            filter.name = {
              $regex: safeSearch,
              $options: "i",
            };
          }
        }

        return await productsCollection
          .find(filter)
          .sort({ name: 1, productId: 1 })
          .limit(50)
          .toArray();
      },

      product: async ({ productId }) => {
        if (productId.length > MAX_PRODUCT_ID_LENGTH) {
          throw new GraphQLError(
            `productId must be at most ${MAX_PRODUCT_ID_LENGTH} characters`
          );
        }

        return await productsCollection.findOne({
          productId,
          isActive: true,
        });
      },
    };

    // Step 5: Execute GraphQL query
    const executed = await execute({
      schema,
      document,
      rootValue: root,
      variableValues: variables,
      operationName,
    });

    // Hide internal (e.g. database) failures behind a generic message.
    // Errors we raised ourselves, and GraphQL input errors, pass through.
    let internalFailure = false;
    const result = { ...executed };

    if (executed.errors) {
      result.errors = executed.errors.map((error) => {
        const cause = error.originalError;

        if (cause && !(cause instanceof GraphQLError)) {
          internalFailure = true;
          console.error("GraphQL resolver failed:", cause.message);

          return { message: "Internal server error", path: error.path };
        }

        return error;
      });
    }

    let statusCode = 200;

    if (result.errors && !result.data) {
      statusCode = internalFailure ? 500 : 400;
    }

    return {
      statusCode,
      body: result,
    };

  } catch (error) {
    console.error("GraphQL action failed:", error.message);

    return {
      statusCode: 500,
      body: {
        errors: [{ message: "GraphQL request failed" }],
      },
    };

  } finally {
    if (client) {
      await client.close();
    }
  }
}

exports.main = main;