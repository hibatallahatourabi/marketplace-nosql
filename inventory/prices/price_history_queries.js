
/*
 * Member 4 — Price History Queries
 * Project: Multi-Category Product Catalog
 * Database: marketplace_db
 * Environment: MongoDB Shell (mongosh)
 *
 * Purpose:
 * Q1. Read price history for a product.
 * Q2. Get the latest price change.
 * Q3. Count price changes for a product.
 * Q4. Find price increases and decreases.
 * Q5. Calculate price evolution.
 * Q6. Find products with the most price changes.
 *
 * SAFETY:
 * - Read-only operations.
 * - Does not modify products or price_history.
 * - RUN_QUERIES is false by default.
 *
 * Expected price_history document:
 * {
 *   product_id: String,
 *   old_price: Decimal128,
 *   new_price: Decimal128,
 *   changed_at: Date,
 *   change_source: String
 * }
 */

use("marketplace_db");

(() => {
  const RUN_QUERIES = false;

  if (!RUN_QUERIES) {
    print("Price history queries disabled.");
    print("No database queries executed.");
    return;
  }

  const history = db.getCollection("price_history");

  // Select a product that actually has price history
  const sample = history.findOne(
    {},
    { _id: 0, product_id: 1 }
  );

  if (sample === null) {
    print("Price history is empty.");
    print("Run authorized price-change tests first.");
    return;
  }

  const productId = sample.product_id;

  print("=== PRICE HISTORY QUERIES ===");
  print("Product ID: " + productId);

  // Q1. All price changes, newest first
  print("\nQ1 — Price history (newest first)");

  printjson(
    history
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
      .toArray()
  );

  // Q2. Most recent price change
  print("\nQ2 — Latest price change");

  printjson(
    history.findOne(
      { product_id: productId },
      {
        _id: 0,
        product_id: 1,
        old_price: 1,
        new_price: 1,
        changed_at: 1
      },
      {
        sort: { changed_at: -1 }
      }
    )
  );

  // Q3. Number of price changes for this product
  print("\nQ3 — Price change count");

  printjson({
    product_id: productId,
    changes: history.countDocuments({
      product_id: productId
    })
  });

  // Q4. Price increases and decreases
  print("\nQ4 — Price increases and decreases");

  printjson(
    history.aggregate([
      {
        $match: {
          product_id: productId
        }
      },
      {
        $project: {
          _id: 0,
          product_id: 1,
          old_price: 1,
          new_price: 1,
          changed_at: 1,
          direction: {
            $switch: {
              branches: [
                {
                  case: {
                    $gt: ["$new_price", "$old_price"]
                  },
                  then: "increase"
                },
                {
                  case: {
                    $lt: ["$new_price", "$old_price"]
                  },
                  then: "decrease"
                }
              ],
              default: "unchanged"
            }
          }
        }
      },
      {
        $sort: {
          changed_at: -1
        }
      }
    ]).toArray()
  );

  // Q5. Price difference per change
  print("\nQ5 — Price evolution");

  printjson(
    history.aggregate([
      {
        $match: {
          product_id: productId
        }
      },
      {
        $project: {
          _id: 0,
          product_id: 1,
          changed_at: 1,
          old_price: 1,
          new_price: 1,
          price_difference: {
            $subtract: [
              "$new_price",
              "$old_price"
            ]
          }
        }
      },
      {
        $sort: {
          changed_at: 1
        }
      }
    ]).toArray()
  );

  // Q6. Products with the most price changes
  print("\nQ6 — Most frequently updated products");

  printjson(
    history.aggregate([
      {
        $group: {
          _id: "$product_id",
          change_count: {
            $sum: 1
          }
        }
      },
      {
        $sort: {
          change_count: -1,
          _id: 1
        }
      },
      {
        $limit: 10
      },
      {
        $project: {
          _id: 0,
          product_id: "$_id",
          change_count: 1
        }
      }
    ]).toArray()
  );

  print("\nAll price history queries completed.");
})();
