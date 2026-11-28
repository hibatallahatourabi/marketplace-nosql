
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
 * SAFETY:
 * - No writes are executed automatically.
 * - Read-only demonstration is disabled.
 * - Price changes require an explicit function call.
 * - Uses a transaction for price + history.
 * - Accepts existing Decimal128 prices only.
 *
 * Do not change shared product prices without
 * authorization from the team.
 */

use("marketplace_db");

var priceOperations = (() => {
  const database = db.getSiblingDB("marketplace_db");

  const products = database.getCollection("products");
  const history = database.getCollection("price_history");

  const RUN_READ_DEMO = false;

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

  // Validate a price supplied as a decimal string
  function validatePrice(priceString) {
    if (
      typeof priceString !== "string" ||
      !/^(0|[1-9]\d*)(\.\d{1,2})?$/.test(priceString)
    ) {
      throw new Error(
        "Price must be a non-negative decimal string, " +
        "for example '49.99'"
      );
    }
  }

  // Convert a price string to an integer number of cents.
  // Uses BigInt to avoid floating-point rounding.
  function toCents(priceString) {
    const parts = priceString.split(".");
    const whole = parts[0];
    const fraction = (parts[1] || "").padEnd(2, "0");

    return BigInt(whole) * 100n + BigInt(fraction);
  }

  // Normalize an existing Decimal128 monetary value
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

    // Accept prices with additional trailing zeroes,
    // but reject values requiring fractional cents.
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

    if (
      fraction.length > 2 &&
      /[1-9]/.test(fraction.slice(2))
    ) {
      throw new Error(
        "Existing price has fractional cents"
      );
    }

    return toCents(
      whole + "." + fraction.slice(0, 2).padEnd(2, "0")
    );
  }

  // Q1. Read the current product price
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

  // Q2. Read price history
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

  // Q3. Change price and record history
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
        sessionDb.getCollection("products");

      const sessionHistory =
        sessionDb.getCollection("price_history");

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
            "Initial pricing is a separate operation."
          );
        }

        const oldPrice = product.price;
        const oldPriceCents = decimalToCents(oldPrice);

        // No change needed
        if (oldPriceCents === newPriceCents) {
          return {
            changed: false,
            product_id: productId,
            reason: "Price unchanged"
          };
        }

        // Conditional update protects against
        // unexpected changes to the previous price.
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
            "Price update failed"
          );
        }

        // Record historical price change
        const insertResult =
          sessionHistory.insertOne({
            product_id: productId,
            old_price: oldPrice,
            new_price: newPrice,
            changed_at: new Date(),
            change_source: "member4_demo"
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

  // Optional read-only demonstration
  if (RUN_READ_DEMO) {
    const sampleProductId = "B07L41H4G7";

    print("=== PRODUCT PRICE ===");
    printjson(getProductPrice(sampleProductId));

    print("=== PRICE HISTORY ===");
    printjson(getPriceHistory(sampleProductId));
  }

  print("Price operations loaded.");
  print("No price modifications executed.");

  // Make functions accessible after loading this file
  return {
    getProductPrice,
    getPriceHistory,
    changeProductPrice
  };
})();
