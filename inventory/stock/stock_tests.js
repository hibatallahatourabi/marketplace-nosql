
/*
 * Member 4 — Stock Tests
 * Project: Multi-Category Product Catalog
 * MongoDB Shell (mongosh)
 *
 * Tests:
 * 1. Initial stock
 * 2. Add stock
 * 3. Remove stock
 * 4. Reject overselling
 * 5. Reserve stock
 * 6. Reject excessive reservation
 * 7. Confirm sale
 * 8. Cancel reservation
 *
 * SAFETY:
 * Tests use a dedicated collection.
 * Real inventory and products are not modified.
 *
 * RUN_TESTS is false by default.
 */

use("marketplace_db");

(() => {
  const RUN_TESTS = false;

  if (!RUN_TESTS) {
    print("Stock tests disabled. No data modified.");
    return;
  }

  const testCollection = db.getCollection(
    "inventory_stock_tests"
  );

  const productId = "TEST_STOCK_001";

  // Remove only the previous test document
  testCollection.deleteOne({
    product_id: productId
  });

  // Create initial simulated stock
  testCollection.insertOne({
    product_id: productId,
    quantity: 20,
    reserved: 0,
    last_updated: new Date(),
    stock_source: "simulated_test"
  });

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

  function getStock() {
    return testCollection.findOne({
      product_id: productId
    });
  }

  function add(amount) {
    return testCollection.updateOne(
      { product_id: productId },
      {
        $inc: { quantity: amount },
        $currentDate: { last_updated: true }
      }
    );
  }

  function remove(amount) {
    return testCollection.updateOne(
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
            amount
          ]
        }
      },
      {
        $inc: { quantity: -amount },
        $currentDate: { last_updated: true }
      }
    );
  }

  function reserve(amount) {
    return testCollection.updateOne(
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
            amount
          ]
        }
      },
      {
        $inc: { reserved: amount },
        $currentDate: { last_updated: true }
      }
    );
  }

  function confirm(amount) {
    return testCollection.updateOne(
      {
        product_id: productId,
        quantity: { $gte: amount },
        reserved: { $gte: amount }
      },
      {
        $inc: {
          quantity: -amount,
          reserved: -amount
        },
        $currentDate: { last_updated: true }
      }
    );
  }

  function cancel(amount) {
    return testCollection.updateOne(
      {
        product_id: productId,
        reserved: { $gte: amount }
      },
      {
        $inc: { reserved: -amount },
        $currentDate: { last_updated: true }
      }
    );
  }

  // TEST 1 — Initial stock
  assertEqual(getStock().quantity, 20, "Initial quantity");
  assertEqual(getStock().reserved, 0, "Initial reserved");

  // TEST 2 — Add 5 units
  add(5);
  assertEqual(getStock().quantity, 25, "Add stock");

  // TEST 3 — Remove 2 units
  remove(2);
  assertEqual(getStock().quantity, 23, "Remove stock");

  // TEST 4 — Reject overselling
  const oversell = remove(100);
  assertEqual(
    oversell.modifiedCount,
    0,
    "Reject overselling"
  );

  // TEST 5 — Reserve 3 units
  reserve(3);
  assertEqual(getStock().reserved, 3, "Reserve stock");

  // TEST 6 — Reject excessive reservation
  const excessive = reserve(100);
  assertEqual(
    excessive.modifiedCount,
    0,
    "Reject excessive reservation"
  );

  // TEST 7 — Confirm sale of 2 reserved units
  confirm(2);
  assertEqual(
    getStock().quantity,
    21,
    "Confirm sale quantity"
  );
  assertEqual(
    getStock().reserved,
    1,
    "Confirm sale reserved"
  );

  // TEST 8 — Cancel remaining reservation
  cancel(1);
  assertEqual(
    getStock().reserved,
    0,
    "Cancel reservation"
  );

  print("\n=== FINAL STOCK ===");
  printjson(getStock());

  print("\nAll stock tests passed.");

  // Test document intentionally retained for inspection.
})();
