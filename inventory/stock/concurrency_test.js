
/*
 * Member 4 — Stock Concurrency Demonstration
 * Project: Multi-Category Product Catalog
 * Database: marketplace_db
 * Environment: MongoDB Shell (mongosh)
 *
 * Purpose:
 * Demonstrate how conditional atomic updates
 * prevent double reservation and overselling.
 *
 * Scenario:
 * - One product has 1 unit in stock.
 * - Client A and Client B both read that 1 unit
 *   is available.
 * - Both attempt to reserve 1 unit.
 * - Exactly one reservation must succeed.
 *
 * IMPORTANT:
 * This is a deterministic stale-read simulation.
 * The two writes are executed sequentially.
 * It is NOT a real parallel load test.
 *
 * SAFETY:
 * - RUN_TEST is false by default.
 * - Uses a dedicated test collection.
 * - Never modifies real inventory or products.
 * - Only resets its own test document.
 */

use("marketplace_db");

(() => {
  const RUN_TEST = false;

  const TEST_COLLECTION = "inventory_concurrency_tests";
  const TEST_PRODUCT_ID = "CONCURRENT_TEST_001";

  if (!RUN_TEST) {
    print("Concurrency demonstration disabled.");
    print("No database modifications performed.");
    return;
  }

  const collection = db
    .getSiblingDB("marketplace_db")
    .getCollection(TEST_COLLECTION);

  function assertEqual(actual, expected, message) {
    if (actual !== expected) {
      throw new Error(
        "FAIL: " + message +
        " | Expected: " + expected +
        " | Actual: " + actual
      );
    }

    print("PASS: " + message);
  }

  function readStock() {
    const doc = collection.findOne({
      product_id: TEST_PRODUCT_ID
    });

    if (doc === null) {
      throw new Error("Test stock document not found");
    }

    return {
      quantity: doc.quantity,
      reserved: doc.reserved,
      available: doc.quantity - doc.reserved
    };
  }

  function reserveAtomically(clientName, amount) {
    if (!Number.isSafeInteger(amount) || amount <= 0) {
      throw new Error(
        "Amount must be a positive safe integer"
      );
    }

    const result = collection.updateOne(
      {
        product_id: TEST_PRODUCT_ID,

        // Ensure the existing stock is valid
        quantity: {
          $type: ["int", "long", "double", "decimal"],
          $gte: 0
        },
        reserved: {
          $type: ["int", "long", "double", "decimal"],
          $gte: 0
        },

        // Recheck availability atomically
        $expr: {
          $and: [
            {
              $lte: [
                "$reserved",
                "$quantity"
              ]
            },
            {
              $gte: [
                {
                  $subtract: [
                    "$quantity",
                    "$reserved"
                  ]
                },
                amount
              ]
            }
          ]
        }
      },
      {
        $inc: {
          reserved: amount
        },
        $currentDate: {
          last_updated: true
        }
      }
    );

    const succeeded = result.modifiedCount === 1;

    print(
      clientName + ": " +
      (succeeded ? "RESERVATION ACCEPTED" :
                   "RESERVATION REJECTED")
    );

    return succeeded;
  }

  print("==================================");
  print(" STOCK CONCURRENCY DEMONSTRATION");
  print("==================================");

  // Prepare the isolated test document
  collection.deleteOne({
    product_id: TEST_PRODUCT_ID
  });

  collection.insertOne({
    product_id: TEST_PRODUCT_ID,
    quantity: 1,
    reserved: 0,
    last_updated: new Date(),
    stock_source: "simulated_test"
  });

  print("\n=== INITIAL STATE ===");

  const initialStock = readStock();
  printjson(initialStock);

  assertEqual(
    initialStock.available,
    1,
    "Initially one unit is available"
  );

  // Both clients read the same initial state
  // before either tries to reserve stock.
  print("\n=== CLIENT READS ===");

  const clientAView = readStock();
  const clientBView = readStock();

  assertEqual(
    clientAView.available,
    1,
    "Client A sees one available unit"
  );

  assertEqual(
    clientBView.available,
    1,
    "Client B sees one available unit"
  );

  print(
    "Both clients believe the item is available."
  );

  // Client A attempts to reserve the item
  print("\n=== CLIENT A RESERVATION ===");

  const clientASuccess = reserveAtomically(
    "Client A",
    1
  );

  // Client B acts on its earlier observation.
  // The atomic filter checks current database
  // values rather than trusting that old read.
  print("\n=== CLIENT B RESERVATION ===");

  const clientBSuccess = reserveAtomically(
    "Client B",
    1
  );

  // Check outcomes
  print("\n=== ASSERTIONS ===");

  const successfulReservations =
    Number(clientASuccess) + Number(clientBSuccess);

  assertEqual(
    successfulReservations,
    1,
    "Exactly one reservation succeeds"
  );

  assertEqual(
    clientASuccess,
    true,
    "Client A reserves the unit"
  );

  assertEqual(
    clientBSuccess,
    false,
    "Client B cannot reserve the same unit"
  );

  const finalStock = readStock();

  assertEqual(
    finalStock.quantity,
    1,
    "Total stock remains one unit"
  );

  assertEqual(
    finalStock.reserved,
    1,
    "Exactly one unit is reserved"
  );

  assertEqual(
    finalStock.available,
    0,
    "Available stock is zero"
  );

  assertEqual(
    finalStock.reserved <= finalStock.quantity,
    true,
    "Reserved stock never exceeds quantity"
  );

  print("\n=== FINAL STATE ===");
  printjson(finalStock);

  print("\n=== CONCLUSION ===");

  print(
    "PASS: Atomic conditional updates prevented " +
    "double reservation in this simulation."
  );

  print(
    "LIMITATION: The reservation writes were " +
    "sequential, not simultaneously executed."
  );

  print(
    "A true concurrency benchmark requires " +
    "multiple independent clients."
  );

  // The isolated test document is retained
  // for inspection after an authorized run.
})();
