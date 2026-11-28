
/*
 * Member 4 — Price History Performance Benchmark
 * Project: Multi-Category Product Catalog
 * Database: marketplace_db
 * Environment: MongoDB Shell (mongosh)
 *
 * Goal:
 * Compare two execution strategies:
 * 1. Indexed price history lookup (IXSCAN)
 * 2. Full collection scan (COLLSCAN)
 *
 * Query:
 * Find the latest price changes for one product.
 *
 * Metrics:
 * - executionTimeMillis
 * - totalDocsExamined
 * - totalKeysExamined
 * - nReturned
 *
 * SAFETY:
 * - Read-only queries.
 * - Does not modify any price or history.
 * - Does not create or delete indexes.
 * - Disabled by default.
 */

use("marketplace_db");

(() => {
  const RUN_BENCHMARK = false;
  const INDEX_NAME = "idx_price_history_product_date";
  const RESULT_LIMIT = 10;

  if (!RUN_BENCHMARK) {
    print("Price history benchmark disabled.");
    print("No database queries executed.");
    return;
  }

  const history = db.getCollection("price_history");

  print("=== PRICE HISTORY BENCHMARK ===");

  // Verify that the collection contains data
  const totalHistory = history.countDocuments({});

  print("Price history documents: " + totalHistory);

  if (totalHistory === 0) {
    print("Price history is empty.");
    print("Benchmark skipped.");
    return;
  }

  // Verify the compound index
  const indexes = history.getIndexes();

  const hasIndex = indexes.some(index =>
    index.name === INDEX_NAME &&
    index.key.product_id === 1 &&
    index.key.changed_at === -1 &&
    Object.keys(index.key).length === 2
  );

  if (!hasIndex) {
    print("Required compound index not found:");
    print(INDEX_NAME);
    return;
  }

  // Choose an existing product with price history
  const sample = history.findOne(
    { product_id: { $type: "string" } },
    { _id: 0, product_id: 1 }
  );

  if (sample === null) {
    print("No valid product_id found.");
    return;
  }

  const productId = sample.product_id;

  print("Benchmark product_id: " + productId);
  print("Result limit: " + RESULT_LIMIT);

  // Identical query for both benchmarks
  const query = {
    product_id: productId
  };

  const projection = {
    _id: 0,
    product_id: 1,
    old_price: 1,
    new_price: 1,
    changed_at: 1
  };

  // Q1. Force the compound index
  const indexedExplain = history
    .find(query, projection)
    .sort({ changed_at: -1 })
    .limit(RESULT_LIMIT)
    .hint(INDEX_NAME)
    .explain("executionStats");

  // Q2. Force a collection scan
  const scanExplain = history
    .find(query, projection)
    .sort({ changed_at: -1 })
    .limit(RESULT_LIMIT)
    .hint({ $natural: 1 })
    .explain("executionStats");

  function getMetrics(explainResult) {
    const stats = explainResult.executionStats;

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

  const indexedMetrics = getMetrics(indexedExplain);
  const scanMetrics = getMetrics(scanExplain);

  print("\n=== INDEXED QUERY ===");
  printjson(indexedMetrics);

  print("\n=== COLLECTION SCAN ===");
  printjson(scanMetrics);

  print("\n=== FINAL COMPARISON ===");

  printjson({
    collection: "price_history",
    product_id: productId,
    index: INDEX_NAME,
    indexed: indexedMetrics,
    collection_scan: scanMetrics
  });

  // Compare document examination counts
  if (indexedMetrics.totalDocsExamined > 0) {
    const ratio =
      scanMetrics.totalDocsExamined /
      indexedMetrics.totalDocsExamined;

    print(
      "\nDocuments examined ratio (scan/index): " +
      ratio.toFixed(2)
    );
  }

  print("\nBenchmark completed.");
  print(
    "NOTE: Execution times can be very small " +
    "and vary between runs."
  );
  print(
    "Use documents examined, keys examined " +
    "and execution plans to explain performance."
  );
})();
