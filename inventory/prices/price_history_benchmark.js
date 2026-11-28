
/*
 * Member 4 — Price History Performance Benchmark
 * Project: Multi-Category Product Catalog
 * Database: marketplace_db
 * Environment: MongoDB Shell (mongosh)
 *
 * Compare:
 * 1. Indexed lookup (IXSCAN)
 * 2. Collection scan (COLLSCAN)
 *
 * SAFETY:
 * - Read-only
 * - Does not create or drop indexes
 * - Does not modify data
 * - Disabled by default
 */

use("marketplace_db");

(() => {
  const RUN_BENCHMARK = false;
  const RESULT_LIMIT = 10;

  if (!RUN_BENCHMARK) {
    print("Price history benchmark disabled.");
    print("No database queries executed.");
    return;
  }

  const history = db.getCollection("price_history");

  print("=== PRICE HISTORY BENCHMARK ===");

  const total = history.countDocuments({});

  print("Price history documents: " + total);

  if (total === 0) {
    print("Collection is empty. Benchmark skipped.");
    return;
  }

  // Find the compound index by its key pattern,
  // regardless of its actual name.
  const matchingIndex = history.getIndexes().find(index => {
    const keys = Object.keys(index.key);

    return (
      keys.length === 2 &&
      index.key.product_id === 1 &&
      index.key.changed_at === -1
    );
  });

  if (!matchingIndex) {
    print("Required compound index not found.");
    print("Expected: { product_id: 1, changed_at: -1 }");
    return;
  }

  const indexName = matchingIndex.name;

  print("Detected index: " + indexName);

  // Select an existing record for the benchmark
  const sample = history.findOne(
    { product_id: { $type: "string", $ne: "" } },
    { _id: 0, product_id: 1 }
  );

  if (!sample) {
    print("No valid product_id found.");
    return;
  }

  const query = { product_id: sample.product_id };

  const projection = {
    _id: 0,
    product_id: 1,
    old_price: 1,
    new_price: 1,
    changed_at: 1
  };

  // Indexed execution
  const indexedExplain = history
    .find(query, projection)
    .sort({ changed_at: -1 })
    .limit(RESULT_LIMIT)
    .hint(indexName)
    .explain("executionStats");

  // Force a collection scan
  const scanExplain = history
    .find(query, projection)
    .sort({ changed_at: -1 })
    .limit(RESULT_LIMIT)
    .hint({ $natural: 1 })
    .explain("executionStats");

  function metrics(explain) {
    const stats = explain.executionStats;

    if (!stats) {
      throw new Error("Execution statistics unavailable");
    }

    return {
      executionTimeMillis: stats.executionTimeMillis,
      totalDocsExamined: stats.totalDocsExamined,
      totalKeysExamined: stats.totalKeysExamined,
      nReturned: stats.nReturned
    };
  }

  const indexed = metrics(indexedExplain);
  const collectionScan = metrics(scanExplain);

  print("\n=== INDEXED QUERY ===");
  printjson(indexed);

  print("\n=== COLLECTION SCAN ===");
  printjson(collectionScan);

  print("\n=== COMPARISON ===");

  printjson({
    product_id: sample.product_id,
    detected_index: indexName,
    indexed: indexed,
    collection_scan: collectionScan
  });

  if (indexed.totalDocsExamined > 0) {
    const ratio =
      collectionScan.totalDocsExamined /
      indexed.totalDocsExamined;

    print(
      "Documents examined ratio: " +
      ratio.toFixed(2)
    );
  }

  print("\nBenchmark completed.");
  print("No database modifications performed.");
})();
