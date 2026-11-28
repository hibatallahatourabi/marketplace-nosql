
/*
 * Member 4 — Stock Performance Benchmark
 * Project: Multi-Category Product Catalog
 * Database: marketplace_db
 * Environment: MongoDB Shell (mongosh)
 *
 * Goal:
 * Compare inventory lookup performance:
 *
 * 1. Indexed query (IXSCAN)
 * 2. Collection scan (COLLSCAN)
 *
 * Metrics:
 * - executionTimeMillis
 * - totalDocsExamined
 * - totalKeysExamined
 * - nReturned
 *
 * SAFETY:
 * - Read-only operations.
 * - Does not create or delete indexes.
 * - Does not modify documents.
 * - Disabled by default.
 *
 * IMPORTANT:
 * Benchmark results depend on collection size,
 * server conditions and query planner behavior.
 */

use("marketplace_db");

(() => {
  const RUN_BENCHMARK = false;

  if (!RUN_BENCHMARK) {
    print("Stock benchmark disabled. No queries executed.");
    return;
  }

  const inventoryCollection = db.getCollection("inventory");

  const INDEX_NAME = "idx_inventory_product_id";

  const totalInventory = inventoryCollection.countDocuments({});

  print("=== STOCK BENCHMARK ===");
  print("Inventory documents: " + totalInventory);

  if (totalInventory === 0) {
    print("Inventory is empty. Benchmark skipped.");
    return;
  }

  // Verify the expected index exists
  const indexes = inventoryCollection.getIndexes();

  const hasIndex = indexes.some(index =>
    index.name === INDEX_NAME &&
    index.key.product_id === 1
  );

  if (!hasIndex) {
    print("Required index not found: " + INDEX_NAME);
    return;
  }

  // Choose an existing inventory product
  const sample = inventoryCollection.findOne(
    {},
    {
      _id: 0,
      product_id: 1
    }
  );

  if (!sample || typeof sample.product_id !== "string") {
    print("No valid product_id found.");
    return;
  }

  const productId = sample.product_id;

  print("Test product_id: " + productId);

  // Test 1: Force indexed lookup
  const indexedExplain = inventoryCollection
    .find({ product_id: productId })
    .hint(INDEX_NAME)
    .explain("executionStats");

  // Test 2: Force collection scan
  const collectionScanExplain = inventoryCollection
    .find({ product_id: productId })
    .hint({ $natural: 1 })
    .explain("executionStats");

  function summarizeExplain(explain) {
    const stats = explain.executionStats;

    if (!stats) {
      throw new Error("Missing execution statistics");
    }

    return {
      executionTimeMillis: stats.executionTimeMillis,
      totalDocsExamined: stats.totalDocsExamined,
      totalKeysExamined: stats.totalKeysExamined,
      nReturned: stats.nReturned
    };
  }

  const indexed = summarizeExplain(indexedExplain);
  const collectionScan = summarizeExplain(collectionScanExplain);

  print("\n=== INDEXED QUERY ===");
  printjson(indexed);

  print("\n=== COLLECTION SCAN ===");
  printjson(collectionScan);

  print("\n=== COMPARISON ===");

  printjson({
    product_id: productId,
    indexed: indexed,
    collection_scan: collectionScan
  });

  if (indexed.totalDocsExamined > 0) {
    const ratio =
      collectionScan.totalDocsExamined /
      indexed.totalDocsExamined;

    print(
      "Document examination ratio (scan/index): " +
      ratio.toFixed(2)
    );
  }

  print(
    "\nNOTE: executionTimeMillis may be 0 " +
    "for small collections."
  );

  print(
    "Use documents examined and keys examined " +
    "to interpret index efficiency."
  );
})();
