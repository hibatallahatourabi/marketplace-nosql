
/*
 * Member 4 — Price Operations
 * Project: Multi-Category Product Catalog
 * Database: marketplace_db
 * Environment: MongoDB Shell (mongosh)
 *
 * Functions:
 * 1. getProductPrice(productId)
 * 2. getPriceHistory(productId, limit)
 * 3. changeProductPrice(productId, newPriceString)
 *
 * TESTABILITY:
 * createPriceOperations("production")
 *   -> products / price_history
 *
 * createPriceOperations("test")
 *   -> products_price_tests / price_history_tests
 *
 * SAFETY:
 * - No database writes on script loading.
 * - Production updates require explicit calls.
 * - Test mode uses isolated collections.
 * - Price changes use MongoDB transactions.
 * - Existing prices must be Decimal128.
 *
 * Do not modify shared prices without approval.
 */

// Explicit database selection.
// No "use" command is needed.
var priceDatabase = db.getSiblingDB("marketplace_db");

// Create price operations for production or testing.
function createPriceOperations(mode = "production") {

  if (mode !== "production" && mode !== "test") {
    throw new Error(
      "Mode must be 'production' or 'test'"
    );
  }

  const productsCollectionName =
    mode === "test"
      ? "products_price_tests"
      : "products";

  const historyCollectionName =
    mode === "test"
      ? "price_history_tests"
      : "price_history";

  const products = priceDatabase.getCollection(
    productsCollectionName
  );

  const history = priceDatabase.getCollection(
    historyCollectionName
  );

  // -----------------------------------------
  // VALIDATION
  // -----------------------------------------

  function validateProductId(productId) {
    if (
      typeof productId !== "string" ||
      productId.trim() === ""
    ) {
      throw new Error(
        "productId must be a non-empty string"
      );
    }
  }

  function validatePrice(priceString) {
    if (
      typeof priceString !== "string" ||
      !/^(0|[1-9]\d*)(\.\d{1,2})?$/.test(priceString)
    ) {
      throw new Error(
        "Price must be a non-negative decimal " +
        "string with at most two decimal places."
      );
    }
  }

  // Convert an ordinary decimal string to cents.
  // BigInt avoids binary floating-point rounding.
  function toCents(priceString) {
    const parts = priceString.split(".");
    const whole = parts[0];
    const fraction = (parts[1] || "")
      .padEnd(2, "0");

    return (
      BigInt(whole) * 100n +
      BigInt(fraction)
    );
  }

  // Validate an existing Decimal128 monetary value.
  // This implementation accepts non-negative
  // plain decimal values with no fractional cents.
  function decimalToCents(decimalValue) {

    if (
      decimalValue === null ||
      decimalValue === undefined ||
      decimalValue._bsontype !== "Decimal128"
    ) {
      throw new Error(
        "Existing product price must be Decimal128"
      );
    }

    const text = decimalValue.toString();

    const match = text.match(
      /^(\d+)(?:\.(\d+))?$/
    );

    if (!match) {
      throw new Error(
        "Unsupported existing price format: " +
        text
      );
    }

    const whole = match[1];
    const fraction = match[2] || "";

    // Reject non-zero digits beyond two decimals.
    if (
      fraction.length > 2 &&
      /[1-9]/.test(fraction.slice(2))
    ) {
      throw new Error(
        "Existing price contains fractional cents"
      );
    }

    const normalized =
      whole + "." +
      fraction.slice(0, 2).padEnd(2, "0");

    return toCents(normalized);
  }

  // -----------------------------------------
  // Q1 — READ CURRENT PRODUCT PRICE
  // -----------------------------------------

  function getProductPrice(productId) {
    validateProductId(productId);

    return products.findOne(
      {
        product_id: productId
      },
      {
        _id: 0,
        product_id: 1,
        title: 1,
        price: 1
      }
    );
  }

  // -----------------------------------------
  // Q2 — READ PRICE HISTORY
  // -----------------------------------------

  function getPriceHistory(productId, limit = 10) {
    validateProductId(productId);

    if (
      !Number.isSafeInteger(limit) ||
      limit <= 0
    ) {
      throw new Error(
        "limit must be a positive integer"
      );
    }

    return history
      .find(
        {
          product_id: productId
        },
        {
          _id: 0,
          product_id: 1,
          old_price: 1,
          new_price: 1,
          changed_at: 1,
          change_source: 1
        }
      )
      .sort({
        changed_at: -1
      })
      .limit(limit)
      .toArray();
  }

  // -----------------------------------------
  // Q3 — TRANSACTIONAL PRICE UPDATE
  // -----------------------------------------

  function changeProductPrice(
    productId,
    newPriceString
  ) {
    validateProductId(productId);
    validatePrice(newPriceString);

    const newPrice = NumberDecimal(
      newPriceString
    );

    const newPriceCents = toCents(
      newPriceString
    );

    const session = db.getMongo().startSession();

    try {
      const sessionDb = session.getDatabase(
        "marketplace_db"
      );

      const sessionProducts =
        sessionDb.getCollection(
          productsCollectionName
        );

      const sessionHistory =
        sessionDb.getCollection(
          historyCollectionName
        );

      // Both writes must commit or abort together.
      const transactionResult =
        session.withTransaction(() => {

          // Read current product inside transaction.
          const product = sessionProducts.findOne({
            product_id: productId
          });

          if (product === null) {
            throw new Error(
              "Product not found: " + productId
            );
          }

          if (
            product.price === null ||
            product.price === undefined
          ) {
            throw new Error(
              "Product has no current price. " +
              "Initial pricing is a separate operation."
            );
          }

          const oldPrice = product.price;

          const oldPriceCents = decimalToCents(
            oldPrice
          );

          // Do not record an unchanged price.
          if (oldPriceCents === newPriceCents) {
            return {
              changed: false,
              product_id: productId,
              reason: "Price unchanged"
            };
          }

          // Conditional update.
          const updateResult =
            sessionProducts.updateOne(
              {
                _id: product._id,
                price: oldPrice
              },
              {
                $set: {
                  price: newPrice
                }
              }
            );

          if (updateResult.modifiedCount !== 1) {
            throw new Error(
              "Price update failed or " +
              "concurrent change detected"
            );
          }

          // Insert history in the SAME transaction.
          const insertResult =
            sessionHistory.insertOne({
              product_id: productId,
              old_price: oldPrice,
              new_price: newPrice,
              changed_at: new Date(),
              change_source:
                mode === "test"
                  ? "member4_test"
                  : "member4_demo"
            });

          if (!insertResult.acknowledged) {
            throw new Error(
              "Price history insertion failed"
            );
          }

          return {
            changed: true,
            product_id: productId,
            old_price: oldPrice,
            new_price: newPrice
          };

        }, {
          readConcern: {
            level: "snapshot"
          },
          writeConcern: {
            w: "majority"
          }
        });

      return transactionResult;

    } finally {
      // Always release the MongoDB session.
      session.endSession();
    }
  }

  // -----------------------------------------
  // EXPOSE FUNCTIONS
  // -----------------------------------------

  return {
    getProductPrice,
    getPriceHistory,
    changeProductPrice
  };
}

// -------------------------------------------
// DEFAULT PRODUCTION INSTANCE
// -------------------------------------------

// Creating this instance does not write data.
var priceOperations = createPriceOperations(
  "production"
);

print("Price operations loaded.");
print("No product prices were modified.");

/*
 * ISOLATED TESTING EXAMPLE
 *
 * To create an isolated test instance:
 *
 * var testPriceOperations =
 *   createPriceOperations("test");
 *
 * This instance targets:
 * - products_price_tests
 * - price_history_tests
 *
 * Do not call changeProductPrice() on the
 * production instance without team approval.
 */
