
/*
 * Member 4 — Database Validation Queries
 * Project: Multi-Category Product Catalog
 * Database: marketplace_db
 * Environment: MongoDB Shell (mongosh)
 *
 * Purpose:
 * Q1. Check collection counts.
 * Q2. Check existing indexes.
 * Q3. Verify product and inventory documents.
 * Q4. Verify stock structure.
 * Q5. Verify price history structure.
 * Q6. Verify index configuration.
 *
 * SAFETY:
 * - All operations are read-only.
 * - No data is inserted, modified or deleted.
 * - RUN_VALIDATION is false by default.
 */

use("marketplace_db");

(() => {
  const RUN_VALIDATION = false;

  if (!RUN_VALIDATION) {
    print("Validation disabled.");
    print("No database queries executed.");
    return;
  }

  const products = db.getCollection("products");
  const inventory = db.getCollection("inventory");
  const history = db.getCollection("price_history");
  const categories = db.getCollection("categories");
  const reviews = db.getCollection("reviews");

  print("=================================");
  print(" MARKETPLACE DATABASE VALIDATION");
  print("=================================");

  // Q1. Check collection counts
  print("\nQ1 — Collection counts");

  printjson({
    products: products.countDocuments({}),
    inventory: inventory.countDocuments({}),
    price_history: history.countDocuments({}),
    categories: categories.countDocuments({}),
    reviews: reviews.countDocuments({})
  });

  // Q2. List indexes
  print("\nQ2 — Inventory indexes");
  printjson(inventory.getIndexes());

  print("\nPrice history indexes");
  printjson(history.getIndexes());

  // Q3. Verify a catalog product
  print("\nQ3 — Sample product");

  const sampleProduct = products.findOne(
    { product_id: { $type: "string" } },
    {
      _id: 0,
      product_id: 1,
      title: 1,
      price: 1,
      category: 1
    }
  );

  printjson(sampleProduct);

  // Q4. Verify an inventory record
  print("\nQ4 — Sample inventory");

  const sampleInventory = inventory.findOne(
    {},
    {
      _id: 0,
      product_id: 1,
      quantity: 1,
      reserved: 1,
      last_updated: 1,
      stock_source: 1
    }
  );

  printjson(sampleInventory);

  if (sampleInventory !== null) {
    printjson({
      product_id: sampleInventory.product_id,
      available:
        sampleInventory.quantity -
        sampleInventory.reserved
    });

    const referencedProduct = products.findOne(
      { product_id: sampleInventory.product_id },
      { _id: 0, product_id: 1 }
    );

    print("Referenced product:");
    printjson(referencedProduct);
  } else {
    print("Inventory is currently empty.");
  }

  // Q5. Verify price history
  print("\nQ5 — Sample price history");

  const sampleHistory = history.findOne(
    {},
    {
      _id: 0,
      product_id: 1,
      old_price: 1,
      new_price: 1,
      changed_at: 1,
      change_source: 1
    }
  );

  printjson(sampleHistory);

  if (sampleHistory === null) {
    print("No price changes recorded yet.");
  }

  // Q6. Verify required indexes
  print("\nQ6 — Required indexes");

  const inventoryIndexes = inventory.getIndexes();
  const historyIndexes = history.getIndexes();

  const inventoryIndexValid = inventoryIndexes.some(
    index =>
      index.key.product_id === 1 &&
      Object.keys(index.key).length === 1 &&
      index.unique === true
  );

  const priceHistoryIndexValid = historyIndexes.some(
    index =>
      index.key.product_id === 1 &&
      index.key.changed_at === -1 &&
      Object.keys(index.key).length === 2
  );

  printjson({
    inventory_unique_product_id_index: inventoryIndexValid,
    price_history_compound_index: priceHistoryIndexValid
  });

  // Summary
  print("\n=== VALIDATION COMPLETED ===");
  print("All checks were read-only.");

})();
