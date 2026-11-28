
/*
 * Member 4 — Stock Concurrency Test
 * Project: Multi-Category Product Catalog
 * Database: marketplace_db
 * Environment: MongoDB Shell (mongosh)
 *
 * Goal:
 * Demonstrate how conditional atomic updates
 * prevent overselling.
 *
 * IMPORTANT:
 * This script simulates two competing clients
 * sequentially. It is NOT a true parallel test.
 *
 * SAFETY:
 * - Uses a dedicated test collection.
 * - Does not modify real inventory or products.
 * - Disabled by default.
 */

use("marketplace_db");

(() => {
  const RUN_TEST = false;

  if (!RUN_TEST) {
    print("Concurrency test disabled. No data modified.");
    return;
  }

  const collection = db.getCollection(
    "inventory_concurrency_tests"
  );

  const productId = "CONCURRENT_TEST_001";

  function assertEqual(actual, expected, message) {
    if (actual !== expected) {
      throw new Error(
        message +
        " | expected: " + expected +
        ", actual: " + actual
      );
    }

    print("PASS: " + message);
  }

  // Reset only our dedicated test document
  collection.deleteOne({
    product_id: productId
  });

  // Only one unit is available
  collection.insertOne({
    product_id: productId,
    quantity: 1,
    reserved: 0,
    last_updated: new Date(),
    stock_source: "simulated_test"
  });

  print("=== INITIAL STOCK ===");
  printjson(
    collection.findOne({ product_id: productId })
  );

  // Two clients both want one unit
  function attemptReservation(clientName) {
    const result = collection.updateOne(
      {
        product_id: productId,
        $expr: {
          $gte: [
            {
              $subtract: [
                "$quantity",
                "$reserved"
              ]
            },
            1
          ]
        }
      },
      {
        $inc: { reserved: 1 },
        $currentDate: { last_updated: true }
      }
    );

    print(
      clientName +
      " reservation result: " +
      result.modifiedCount
    );

    return result.modifiedCount;
  }

  // Competing requests, executed sequentially
  const clientA = attemptReservation("Client A");
  const clientB = attemptReservation("Client B");

  assertEqual(
    clientA + clientB,
    1,
    "Exactly one reservation succeeds"
  );

  const finalStock = collection.findOne({
    product_id: productId
  });

  assertEqual(
    finalStock.quantity,
    1,
    "Total stock remains 1"
  );

  assertEqual(
    finalStock.reserved,
    1,
    "Exactly one unit is reserved"
  );

  assertEqual(
    finalStock.quantity - finalStock.reserved,
    0,
    "Available stock is 0"
  );

  print("\n=== FINAL STOCK ===");
  printjson(finalStock);

  print(
    "\nPASS: Conditional atomic updates " +
    "prevent overselling in this scenario."
  );

  print(
    "NOTE: Requests were sequential. " +
    "This is not proof of parallel execution."
  );
})();
