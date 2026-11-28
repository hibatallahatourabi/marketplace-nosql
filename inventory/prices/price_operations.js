
/*
 * Member 4 — Price Operations
 * Project: Multi-Category Product Catalog
 * Database: marketplace_db
 * Environment: MongoDB Shell (mongosh)
 *
 * Collections:
 * - products
 * - price_history
 *
 * Goals:
 * 1. Read a product's current price.
 * 2. Read its price history.
 * 3. Update the price and record the change.
 * 4. Keep both writes consistent using a transaction.
 *
 * SAFETY:
 * - No price changes are executed automatically.
 * - Only test on authorized products.
 * - RUN_DEMO is false by default.
 *
 * IMPORTANT:
 * Requires transaction support in MongoDB Atlas.
 */

use("marketplace_db");

(() => {
  const database = db.getSiblingDB("marketplace_db");

  const products = database.getCollection("products");
  const history = database.getCollection("price_history");

  const RUN_DEMO = false;

  // Validate product ID
  function validateProductId(productId) {
    if (
      typeof productId !== "string" ||
      productId.trim() === ""
    ) {
      throw new Error("productId must be a non-empty string");
    }
  }

  // Validate a monetary value as a decimal string
  function validatePrice(price) {
    if (
      typeof price !== "string" ||
      !/^(0|[1-9]\d*)(\.\d{1,2})?$/.test(price)
    ) {
      throw new Error(
        "Price must be a non-negative decimal string " +
        "with at most two decimal places, e.g. '49.99'"
      );
    }
  }

  // Q1. Read current price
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

  // Q2. Read price history, newest first
  function getPriceHistory(productId, limit = 10) {
    validateProductId(productId);

    if (!Number.isSafeInteger(limit) || limit <= 0) {
      throw new Error("limit must be a positive integer");
    }

    return history
      .find(
        { product_id: productId },
        {
          _id: 0,
          product_id: 1,
          old_price: 1,
          new_price: 1,
          changed_at: 1
        }
      )
      .sort({ changed_at: -1 })
      .limit(limit)
      .toArray();
  }

  // Q3. Change the price and record its history atomically
  function changeProductPrice(productId, newPriceString) {
    validateProductId(productId);
    validatePrice(newPriceString);

    const newPrice = NumberDecimal(newPriceString);

    const session = db.getMongo().startSession();

    try {
      const sessionDb = session.getDatabase("marketplace_db");
      const sessionProducts =
        sessionDb.getCollection("products");
      const sessionHistory =
        sessionDb.getCollection("price_history");

      let result = null;

      session.withTransaction(() => {
        const product = sessionProducts.findOne({
          product_id: productId
        });

        if (product === null) {
          throw new Error("Product not found: " + productId);
        }

        const oldPrice = product.price;

        if (oldPrice === null || oldPrice === undefined) {
          throw new Error(
            "Product has no current price. " +
            "Initial pricing requires a separate operation."
          );
        }

        if (oldPrice.toString() === newPrice.toString()) {
          result = {
            changed: false,
            reason: "Price unchanged",
            product_id: productId
          };
          return;
        }

        // Optimistic concurrency condition:
        // update only if the previous price still matches.
        const updateResult = sessionProducts.updateOne(
          {
            product_id: productId,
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
            "Price update failed or price changed concurrently"
          );
        }

        sessionHistory.insertOne({
          product_id: productId,
          old_price: oldPrice,
          new_price: newPrice,
          changed_at: new Date(),
          change_source: "member4_demo"
        });

        result = {
          changed: true,
          product_id: productId,
          old_price: oldPrice,
          new_price: newPrice
        };
      });

      return result;

    } finally {
      session.endSession();
    }
  }

  print("=== PRICE OPERATIONS ===");
  print("Database: marketplace_db");

  // Read-only example using an existing catalog product
  const sampleProductId = "B0B4W5DQHD";

  print("\nCurrent product price:");
  printjson(getProductPrice(sampleProductId));

  print("\nPrice history:");
  printjson(getPriceHistory(sampleProductId));

  if (!RUN_DEMO) {
    print("\nPrice modification disabled.");
    print("No product prices were changed.");
    return;
  }

  /*
   * DEMO — ENABLE ONLY WITH TEAM APPROVAL
   *
   * This updates the product price and writes
   * one document to price_history.
   *
   * Example:
   *
   * printjson(
   *   changeProductPrice(sampleProductId, "79.99")
   * );
   */

  print("Demo enabled, but no write call is configured.");
})();
