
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
 * - No writes are executed automatically.
 * - Production prices remain unchanged on load.
 * - Price changes require explicit function calls.
 * - Uses a multi-document transaction.
 * - Accepts existing Decimal128 prices only.
 *
 * Do not modify shared products without team approval.
 */

use("marketplace_db");

// Factory for production and isolated test operations
function createPriceOperations(mode = "production") {
  if (mode !== "production" && mode !== "test") {
    throw new Error(
      "Mode must be 'production' or 'test'"
    );
  }

  const database = db.getSiblingDB("marketplace_db");

  const productsCollectionName =
    mode === "test"
      ? "products_price_tests"
      : "products";

  const historyCollectionName =
    mode === "test"
      ? "price_history_tests"
      : "price_history";

  const products = database.getCollection(
    productsCollectionName
  );

  const history = database.getCollection(
    historyCollectionName
  );

  // Validate product identifier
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

  // Validate a new monetary value
  function validatePrice(priceString) {
    if (
      typeof priceString !== "string" ||
      !/^(0|[1-9]\d*)(\.\d{1,2})?$/.test(priceString)
    ) {
      throw new Error(
        "Price must be a non-negative decimal string " +
        "with at most two decimal places."
      );
    }
  }

  // Convert valid price strings into cents
  // without floating-point rounding errors.
  function toCents(priceString) {
    const parts = priceString.split(".");
    const whole = parts[0];
    const fraction = (parts[1] || "").padEnd(2, "0");

    return (
      BigInt(whole) * 100n +
      BigInt(fraction)
    );
  }

  // Validate an existing Decimal128 price
  function decimalToCents(decimalValue) {
    if (
      !decimalValue ||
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
        "Unsupported existing price format: " + text
      );
    }

    const whole = match[1];
    const fraction = match[2] || "";

    // Reject values with non-zero fractional cents
    if (
      fraction.length > 2 &&
      /[1-9]/.test(fraction.slice(2))
    ) {
      throw new Error(
        "Existing price has fractional cents"
      );
    }

    return toCents(
      whole + "." +
      fraction.slice(0, 2).padEnd(2, "0")
    );
  }

  // Q1 — Read the current product price
  function getProductPrice(productId) {
    validateProductId(productId);

    return products.findOne(
      { product_id: productId },
      {
        _id: 0,
        product_id: 1,
        title: 1,
        price: 1
      }
    );
  }

  // Q2 — Read price history, newest first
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
        { product_id: productId },
        {
          _id: 0,
          product_id: 1,
          old_price: 1,
          new_price: 1,
          changed_at: 1,
          change_source: 1
        }
      )
      .sort({ changed_at: -1 })
      .limit(limit)
      .toArray();
  }

  // Q3 — Change price and record history atomically
  function changeProductPrice(productId, newPriceString) {
    validateProductId(productId);
    validatePrice(newPriceString);

    const newPrice = NumberDecimal(newPriceString);
    const newPriceCents = toCents(newPriceString);

    const session = db.getMongo().startSession();

    try {
      const sessionDb = session.getDatabase(
        "marketplace_db"
      );

      const sessionProducts =
        sessionDb.getCollection(productsCollectionName);

      const sessionHistory =
        sessionDb.getCollection(historyCollectionName);

      const result = session.withTransaction(() => {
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
            "Initial pricing requires a separate operation."
          );
        }

        const oldPrice = product.price;
        const oldPriceCents = decimalToCents(oldPrice);

        // Avoid recording an unchanged price
        if (oldPriceCents === newPriceCents) {
          return {
            changed: false,
            product_id: productId,
            reason: "Price unchanged"
          };
        }

        // Update only if the previous price still matches
        const updateResult = sessionProducts.updateOne(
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
            "Price update failed or changed concurrently"
          );
        }

        // Record the price change in the same transaction
        const insertResult = sessionHistory.insertOne({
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
        readConcern: { level: "snapshot" },
        writeConcern: { w: "majority" }
      });

      return result;

    } finally {
      session.endSession();
    }
  }

  // Expose the same functions in both modes
  return {
    getProductPrice,
    getPriceHistory,
    changeProductPrice
  };
}

// Default instance uses real collections.
// No database writes occur when this is created.
var priceOperations = createPriceOperations(
  "production"
);

print("Price operations loaded.");
print("No product prices were modified.");

/*
 * ISOLATED TRANSACTION TESTING
 *
 * After loading this file:
 *
 * var testPriceOperations =
 *   createPriceOperations("test");
 *
 * Test collections:
 * - products_price_tests
 * - price_history_tests
 *
 * No price changes happen until
 * changeProductPrice() is explicitly called.
 */
