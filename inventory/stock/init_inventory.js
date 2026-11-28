
/*
 * Member 4 — Inventory Initialization
 * Project: Multi-Category Product Catalog
 * Database: marketplace_db
 * Environment: MongoDB Shell (mongosh)
 *
 * Purpose:
 * Initialize simulated inventory for products
 * already present in the products collection.
 *
 * Inventory schema:
 * {
 *   product_id: String,
 *   quantity: Number,
 *   reserved: Number,
 *   last_updated: Date,
 *   stock_source: "simulated"
 * }
 *
 * SAFETY:
 * - Does not modify products.
 * - Does not delete existing inventory.
 * - Does not overwrite existing stock quantities.
 * - Uses product_id from the real catalog.
 * - Dry-run mode is enabled by default.
 */

use("marketplace_db");

(() => {
  const productsCollection = db.getCollection("products");
  const inventoryCollection = db.getCollection("inventory");

  // CONFIGURATION
  const DRY_RUN = true;
  const MAX_PRODUCTS = 5;

  const INITIAL_QUANTITY = 20;
  const BATCH_SIZE = 250;

  if (
    !Number.isSafeInteger(INITIAL_QUANTITY) ||
    INITIAL_QUANTITY < 0
  ) {
    throw new Error("Invalid initial quantity");
  }

  // Verify the unique product_id index exists
  const indexes = inventoryCollection.getIndexes();

  const hasUniqueProductIdIndex = indexes.some(index =>
    index.unique === true &&
    Object.keys(index.key).length === 1 &&
    index.key.product_id === 1
  );

  if (!hasUniqueProductIdIndex) {
    throw new Error(
      "Missing unique index on inventory.product_id"
    );
  }

  const totalProducts = productsCollection.countDocuments({});

  print("Total catalog products: " + totalProducts);
  print("Inventory before: " +
    inventoryCollection.countDocuments({}));

  print("DRY_RUN: " + DRY_RUN);
  print("MAX_PRODUCTS: " + MAX_PRODUCTS);

  if (totalProducts === 0) {
    throw new Error("Products collection is empty");
  }

  const cursor = productsCollection
    .find(
      {
        product_id: {
          $type: "string",
          $ne: ""
        }
      },
      {
        _id: 0,
        product_id: 1
      }
    )
    .sort({ product_id: 1 })
    .limit(MAX_PRODUCTS);

  let scanned = 0;
  let inserted = 0;
  let alreadyExisting = 0;

  let operations = [];

  function flushBatch() {
    if (operations.length === 0) {
      return;
    }

    const result = inventoryCollection.bulkWrite(
      operations,
      { ordered: false }
    );

    inserted += result.upsertedCount;

    operations = [];
  }

  while (cursor.hasNext()) {
    const product = cursor.next();
    const productId = product.product_id;

    scanned++;

    if (DRY_RUN) {
      print("Would initialize: " + productId);
      continue;
    }

    const existing = inventoryCollection.findOne(
      { product_id: productId },
      { _id: 1 }
    );

    if (existing !== null) {
      alreadyExisting++;
      continue;
    }

    operations.push({
      updateOne: {
        filter: {
          product_id: productId
        },
        update: {
          $setOnInsert: {
            product_id: productId,
            quantity: INITIAL_QUANTITY,
            reserved: 0,
            last_updated: new Date(),
            stock_source: "simulated"
          }
        },
        upsert: true
      }
    });

    if (operations.length >= BATCH_SIZE) {
      flushBatch();
    }
  }

  if (!DRY_RUN) {
    flushBatch();
  }

  print("\n=== INVENTORY INITIALIZATION ===");
  print("Products scanned: " + scanned);
  print("New inventory records: " + inserted);
  print("Already existing: " + alreadyExisting);

  print("Inventory after: " +
    inventoryCollection.countDocuments({}));

  if (DRY_RUN) {
    print("DRY RUN ONLY — NO DATA MODIFIED");
  } else {
    print("Initialization completed");
  }
})();
