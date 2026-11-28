
/*
 * Member 4 — Stock Operations Tests
 * Project: Multi-Category Product Catalog
 * Database: marketplace_db
 * Environment: MongoDB Shell (mongosh)
 *
 * Tests:
 * 1. Initial stock
 * 2. Add stock
 * 3. Remove stock
 * 4. Reject overselling
 * 5. Reserve stock
 * 6. Reject excessive reservation
 * 7. Confirm a sale
 * 8. Reject excessive sale confirmation
 * 9. Cancel reservation
 * 10. Reject excessive cancellation
 * 11. Reject invalid amounts
 *
 * SAFETY:
 * - Disabled by default.
 * - Uses a dedicated test collection.
 * - Does not modify the real inventory.
 * - Does not modify product documents.
 *
 * LIMITATION:
 * This tests the same stock update rules as
 * stock_operations.js on an isolated fixture.
 * It does not invoke stockOperations directly.
 */

use("marketplace_db");

(() => {
  const RUN_TESTS = false;
  const TEST_PRODUCT_ID = "TEST_STOCK_001";

  if (!RUN_TESTS) {
    print("Stock tests disabled.");
    print("No database modifications performed.");
    return;
  }

  const collection = db
    .getSiblingDB("marketplace_db")
    .getCollection("inventory_stock_tests");

  let passed = 0;
  let failed = 0;

  function assertEqual(actual, expected, message) {
    if (actual === expected) {
      passed++;
      print("PASS: " + message);
    } else {
      failed++;
      print("FAIL: " + message);
      print("Expected: " + expected);
      print("Actual: " + actual);
    }
  }

  function validateAmount(amount) {
    if (
      !Number.isSafeInteger(amount) ||
      amount <= 0
    ) {
      throw new Error(
        "amount must be a positive safe integer"
      );
    }
  }

  function stockFilter() {
    return {
      product_id: TEST_PRODUCT_ID,
      quantity: {
        $type: ["int", "long", "double", "decimal"],
        $gte: 0
      },
      reserved: {
        $type: ["int", "long", "double", "decimal"],
        $gte: 0
      },
      $expr: {
        $lte: ["$reserved", "$quantity"]
      }
    };
  }

  function availableFilter(amount) {
    return {
      ...stockFilter(),
      $expr: {
        $and: [
          {
            $lte: ["$reserved", "$quantity"]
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
    };
  }

  function getStock() {
    const stock = collection.findOne({
      product_id: TEST_PRODUCT_ID
    });

    if (!stock) {
      return null;
    }

    return {
      quantity: stock.quantity,
      reserved: stock.reserved,
      available: stock.quantity - stock.reserved
    };
  }

  function addStock(amount) {
    validateAmount(amount);

    return collection.updateOne(
      stockFilter(),
      {
        $inc: { quantity: amount },
        $currentDate: { last_updated: true }
      }
    );
  }

  function removeStock(amount) {
    validateAmount(amount);

    return collection.updateOne(
      availableFilter(amount),
      {
        $inc: { quantity: -amount },
        $currentDate: { last_updated: true }
      }
    );
  }

  function reserveStock(amount) {
    validateAmount(amount);

    return collection.updateOne(
      availableFilter(amount),
      {
        $inc: { reserved: amount },
        $currentDate: { last_updated: true }
      }
    );
  }

  function confirmSale(amount) {
    validateAmount(amount);

    return collection.updateOne(
      {
        ...stockFilter(),
        quantity: {
          $type: ["int", "long", "double", "decimal"],
          $gte: amount
        },
        reserved: {
          $type: ["int", "long", "double", "decimal"],
          $gte: amount
        }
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

  function cancelReservation(amount) {
    validateAmount(amount);

    return collection.updateOne(
      {
        ...stockFilter(),
        reserved: {
          $type: ["int", "long", "double", "decimal"],
          $gte: amount
        }
      },
      {
        $inc: { reserved: -amount },
        $currentDate: { last_updated: true }
      }
    );
  }

  function assertStock(
    expectedQuantity,
    expectedReserved,
    expectedAvailable,
    label
  ) {
    const stock = getStock();

    assertEqual(
      stock.quantity,
      expectedQuantity,
      label + " — quantity"
    );

    assertEqual(
      stock.reserved,
      expectedReserved,
      label + " — reserved"
    );

    assertEqual(
      stock.available,
      expectedAvailable,
      label + " — available"
    );
  }

  function assertInvalidAmount(amount, label) {
    try {
      addStock(amount);
      failed++;
      print("FAIL: " + label);
    } catch (error) {
      passed++;
      print("PASS: " + label);
    }
  }

  print("================================");
  print(" STOCK OPERATIONS TEST SUITE");
  print("================================");

  // Reset only our dedicated fixture
  collection.deleteOne({
    product_id: TEST_PRODUCT_ID
  });

  collection.insertOne({
    product_id: TEST_PRODUCT_ID,
    quantity: 20,
    reserved: 0,
    last_updated: new Date(),
    stock_source: "simulated_test"
  });

  // TEST 1 — Initial stock
  print("\nTEST 1 — Initial stock");
  assertStock(20, 0, 20, "Initial stock");

  // TEST 2 — Add 5 units
  print("\nTEST 2 — Add stock");
  const addResult = addStock(5);

  assertEqual(
    addResult.modifiedCount,
    1,
    "Add operation succeeds"
  );

  assertStock(25, 0, 25, "After adding 5");

  // TEST 3 — Remove 2 units
  print("\nTEST 3 — Remove stock");
  const removeResult = removeStock(2);

  assertEqual(
    removeResult.modifiedCount,
    1,
    "Remove operation succeeds"
  );

  assertStock(23, 0, 23, "After removing 2");

  // TEST 4 — Reject overselling
  print("\nTEST 4 — Reject overselling");
  const oversellResult = removeStock(100);

  assertEqual(
    oversellResult.modifiedCount,
    0,
    "Overselling rejected"
  );

  assertStock(23, 0, 23, "After rejected removal");

  // TEST 5 — Reserve 3 units
  print("\nTEST 5 — Reserve stock");
  const reserveResult = reserveStock(3);

  assertEqual(
    reserveResult.modifiedCount,
    1,
    "Reservation succeeds"
  );

  assertStock(23, 3, 20, "After reserving 3");

  // TEST 6 — Reject excessive reservation
  print("\nTEST 6 — Reject excessive reservation");
  const excessiveReserve = reserveStock(100);

  assertEqual(
    excessiveReserve.modifiedCount,
    0,
    "Excessive reservation rejected"
  );

  assertStock(
    23,
    3,
    20,
    "After rejected reservation"
  );

  // TEST 7 — Confirm sale of 2 reserved units
  print("\nTEST 7 — Confirm sale");
  const saleResult = confirmSale(2);

  assertEqual(
    saleResult.modifiedCount,
    1,
    "Sale confirmation succeeds"
  );

  assertStock(21, 1, 20, "After confirming 2");

  // TEST 8 — Reject confirmation without
  // sufficient reserved stock
  print("\nTEST 8 — Reject excessive confirmation");
  const excessiveSale = confirmSale(5);

  assertEqual(
    excessiveSale.modifiedCount,
    0,
    "Excessive confirmation rejected"
  );

  assertStock(
    21,
    1,
    20,
    "After rejected confirmation"
  );

  // TEST 9 — Cancel remaining reservation
  print("\nTEST 9 — Cancel reservation");
  const cancelResult = cancelReservation(1);

  assertEqual(
    cancelResult.modifiedCount,
    1,
    "Reservation cancellation succeeds"
  );

  assertStock(21, 0, 21, "After cancellation");

  // TEST 10 — Reject excessive cancellation
  print("\nTEST 10 — Reject excessive cancellation");
  const excessiveCancel = cancelReservation(1);

  assertEqual(
    excessiveCancel.modifiedCount,
    0,
    "Excessive cancellation rejected"
  );

  assertStock(
    21,
    0,
    21,
    "After rejected cancellation"
  );

  // TEST 11 — Reject invalid amounts
  print("\nTEST 11 — Invalid amounts");

  assertInvalidAmount(0, "Reject zero");
  assertInvalidAmount(-2, "Reject negative amount");
  assertInvalidAmount(1.5, "Reject fractional amount");
  assertInvalidAmount("5", "Reject string amount");

  assertStock(21, 0, 21, "Final stock unchanged");

  print("\n=== FINAL TEST DOCUMENT ===");
  printjson(
    collection.findOne({
      product_id: TEST_PRODUCT_ID
    })
  );

  print("\n=== TEST SUMMARY ===");
  print("Passed assertions: " + passed);
  print("Failed assertions: " + failed);

  if (failed > 0) {
    throw new Error(
      failed + " stock assertions failed"
    );
  }

  print("All stock assertions passed.");

  // The test fixture remains available for
  // inspection in inventory_stock_tests.
})();

