
/*
 * Member 4 — Data Consistency Checks
 * Project: Multi-Category Product Catalog
 * Database: marketplace_db
 * Environment: MongoDB Shell (mongosh)
 *
 * Purpose:
 * Q1. Find inventory records without a product.
 * Q2. Find price history records without a product.
 * Q3. Detect invalid inventory quantities.
 * Q4. Detect invalid reserved quantities.
 * Q5. Validate inventory date and required fields.
 * Q6. Validate price history fields and types.
 *
 * SAFETY:
 * - Read-only operations.
 * - Does not modify any collection.
 * - RUN_CHECKS is false by default.
 */

use("marketplace_db");

(() => {
  const RUN_CHECKS = false;
  const SAMPLE_LIMIT = 10;

  if (!RUN_CHECKS) {
    print("Consistency checks disabled.");
    print("No database queries executed.");
    return;
  }

  const products = db.getCollection("products");
  const inventory = db.getCollection("inventory");
  const history = db.getCollection("price_history");

  function report(title, collection, pipeline) {
    const results = collection.aggregate([
      ...pipeline,
      { $limit: SAMPLE_LIMIT }
    ]).toArray();

    print("\n" + title);
    print("Examples found: " + results.length);
    printjson(results);
  }

  print("================================");
  print(" MARKETPLACE CONSISTENCY CHECKS");
  print("================================");

  // Q1. Inventory records without a matching product
  report(
    "Q1 — Orphan inventory records",
    inventory,
    [
      {
        $lookup: {
          from: "products",
          localField: "product_id",
          foreignField: "product_id",
          as: "matching_products"
        }
      },
      {
        $match: {
          "matching_products.0": { $exists: false }
        }
      },
      {
        $project: {
          _id: 0,
          product_id: 1,
          quantity: 1,
          reserved: 1
        }
      }
    ]
  );

  // Q2. Price history records without a matching product
  report(
    "Q2 — Orphan price history records",
    history,
    [
      {
        $lookup: {
          from: "products",
          localField: "product_id",
          foreignField: "product_id",
          as: "matching_products"
        }
      },
      {
        $match: {
          "matching_products.0": { $exists: false }
        }
      },
      {
        $project: {
          _id: 0,
          product_id: 1,
          old_price: 1,
          new_price: 1,
          changed_at: 1
        }
      }
    ]
  );

  // Q3. Inventory quantity must be
  // a non-negative integer
  report(
    "Q3 — Invalid inventory quantity",
    inventory,
    [
      {
        $match: {
          $expr: {
            $not: [
              {
                $and: [
                  {
                    $in: [
                      { $type: "$quantity" },
                      ["int", "long", "double", "decimal"]
                    ]
                  },
                  { $gte: ["$quantity", 0] },
                  {
                    $eq: [
                      "$quantity",
                      { $trunc: "$quantity" }
                    ]
                  }
                ]
              }
            ]
          }
        }
      },
      {
        $project: {
          _id: 0,
          product_id: 1,
          quantity: 1
        }
      }
    ]
  );

  // Q4. Reserved must be non-negative,
  // integer, and <= quantity
  report(
    "Q4 — Invalid reserved stock",
    inventory,
    [
      {
        $match: {
          $expr: {
            $not: [
              {
                $and: [
                  {
                    $in: [
                      { $type: "$reserved" },
                      ["int", "long", "double", "decimal"]
                    ]
                  },
                  { $gte: ["$reserved", 0] },
                  {
                    $eq: [
                      "$reserved",
                      { $trunc: "$reserved" }
                    ]
                  },
                  { $lte: ["$reserved", "$quantity"] }
                ]
              }
            ]
          }
        }
      },
      {
        $project: {
          _id: 0,
          product_id: 1,
          quantity: 1,
          reserved: 1
        }
      }
    ]
  );

  // Q5. Required inventory fields
  report(
    "Q5 — Missing or invalid inventory fields",
    inventory,
    [
      {
        $match: {
          $or: [
            {
              product_id: {
                $not: { $type: "string" }
              }
            },
            { product_id: "" },
            {
              last_updated: {
                $not: { $type: "date" }
              }
            },
            {
              stock_source: {
                $not: { $type: "string" }
              }
            }
          ]
        }
      },
      {
        $project: {
          _id: 0,
          product_id: 1,
          last_updated: 1,
          stock_source: 1
        }
      }
    ]
  );

  // Q6. Price history structure
  report(
    "Q6 — Invalid price history records",
    history,
    [
      {
        $match: {
          $or: [
            { product_id: { $not: { $type: "string" } } },
            { product_id: "" },
            { old_price: { $not: { $type: "decimal" } } },
            { new_price: { $not: { $type: "decimal" } } },
            { changed_at: { $not: { $type: "date" } } },
            { old_price: { $lt: NumberDecimal("0") } },
            { new_price: { $lt: NumberDecimal("0") } }
          ]
        }
      },
      {
        $project: {
          _id: 0,
          product_id: 1,
          old_price: 1,
          new_price: 1,
          changed_at: 1
        }
      }
    ]
  );

  print("\n=== CONSISTENCY CHECKS COMPLETED ===");
  print("Only sample anomalies are displayed.");
  print("No database records were modified.");
})();
