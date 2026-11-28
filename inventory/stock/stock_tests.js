
/*
 * Member 4 — Stock Operations Tests
 * Project: Multi-Category Product Catalog
 * Database: marketplace_db
 * Environment: MongoDB Shell (mongosh)
 *
 * PURPOSE:
 * Test the REAL functions from stock_operations.js
 * using an isolated MongoDB collection.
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
 * - RUN_TESTS = false by default.
 * - Uses inventory_stock_tests, never inventory.
 * - Does not modify products.
 * - Does not overwrite an existing test fixture.
 * - Removes only the fixture created by this run.
 *
 * REQUIREMENT:
 * stock_operations.js must define:
 * createStockOperations(collection)
 */

use("marketplace_db");

(() => {
  const RUN_TESTS = false;

  const TEST_COLLECTION = "inventory_stock_tests";
  const TEST_PRODUCT_ID = "TEST_STOCK_MEMBER4_001";
  const TEST_DOCUMENT_ID = "MEMBER4_STOCK_TEST_V1";

  // Disabled by default
  if (!RUN_TESTS) {
    print("Stock tests disabled.");
    print("No database modifications performed.");
    return;
  }

  const database = db.getSiblingDB("marketplace_db");

  const collection = database.getCollection(
    TEST_COLLECTION
  );

  /*
   * Load the actual production functions.
   *
   * This path assumes mongosh is launched from
   * the root of the locally available GitHub repo.
   *
   * GitHub files must be available locally
   * before using load().
   */
  if (typeof createStockOperations !== "function") {
    load("inventory/stock/stock_operations.js");
  }

  if (typeof createStockOperations !== "function") {
    throw new Error(
      "createStockOperations is unavailable. " +
      "Check stock_operations.js."
    );
  }

  // Real production functions, isolated collection
  const operations = createStockOperations(collection);

  let passed = 0;
  let failed = 0;
  let fixtureCreated = false;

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

  function assertThrows(callback, message) {
    try {
      callback();

      failed++;
      print("FAIL: " + message);
      print("Expected an error, but none occurred.");

    } catch (error) {
      passed++;
      print("PASS: " + message);
    }
  }

  function getStock() {
    return operations.checkStock(TEST_PRODUCT_ID);
  }

  function assertStock(
    expectedQuantity,
    expectedReserved,
    expectedAvailable,
    label
  ) {
    const stock = getStock();

    if (stock === null) {
      failed++;
      print("FAIL: " + label + " — stock missing");
      return;
    }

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

  print("================================");
  print(" REAL STOCK OPERATIONS TEST SUITE");
  print("================================");

  print("Database: marketplace_db");
  print("Collection: " + TEST_COLLECTION);
  print("Test product: " + TEST_PRODUCT_ID);

  // Avoid overwriting any existing fixture.
  const existingFixture = collection.findOne({
    $or: [
      { _id: TEST_DOCUMENT_ID },
      { product_id: TEST_PRODUCT_ID }
    ]
  });

  if (existingFixture !== null) {
    throw new Error(
      "Test fixture already exists. " +
      "Nothing was overwritten or deleted."
    );
  }

  try {
    // Create a dedicated simulated stock document
    collection.insertOne({
      _id: TEST_DOCUMENT_ID,
      product_id: TEST_PRODUCT_ID,
      quantity: 20,
      reserved: 0,
      last_updated: new Date(),
      stock_source: "simulated_test"
    });

    fixtureCreated = true;

    // TEST 1 — Initial stock
    print("\nTEST 1 — Initial stock");

    assertStock(20, 0, 20, "Initial stock");

    // TEST 2 — Add 5 units
    print("\nTEST 2 — Add stock");

    const addResult = operations.addStock(
      TEST_PRODUCT_ID,
      5
    );

    assertEqual(
      addResult.modifiedCount,
      1,
      "Add stock succeeds"
    );

    assertStock(25, 0, 25, "After adding 5");

    // TEST 3 — Remove 2 units
    print("\nTEST 3 — Remove stock");

    const removeResult = operations.removeStock(
      TEST_PRODUCT_ID,
      2
    );

    assertEqual(
      removeResult.modifiedCount,
      1,
      "Remove stock succeeds"
    );

    assertStock(23, 0, 23, "After removing 2");

    // TEST 4 — Reject overselling
    print("\nTEST 4 — Reject overselling");

    const oversell = operations.removeStock(
      TEST_PRODUCT_ID,
      100
    );

    assertEqual(
      oversell.modifiedCount,
      0,
      "Overselling rejected"
    );

    assertStock(
      23, 0, 23,
      "Stock unchanged after rejected removal"
    );

    // TEST 5 — Reserve 3 units
    print("\nTEST 5 — Reserve stock");

    const reserveResult = operations.reserveStock(
      TEST_PRODUCT_ID,
      3
    );

    assertEqual(
      reserveResult.modifiedCount,
      1,
      "Reservation succeeds"
    );

    assertStock(23, 3, 20, "After reserving 3");

    // TEST 6 — Reject excessive reservation
    print("\nTEST 6 — Reject excessive reservation");

    const excessiveReserve = operations.reserveStock(
      TEST_PRODUCT_ID,
      100
    );

    assertEqual(
      excessiveReserve.modifiedCount,
      0,
      "Excessive reservation rejected"
    );

    assertStock(
      23, 3, 20,
      "Stock unchanged after rejected reservation"
    );

    // TEST 7 — Confirm sale
    print("\nTEST 7 — Confirm sale");

    const saleResult = operations.confirmSale(
      TEST_PRODUCT_ID,
      2
    );

    assertEqual(
      saleResult.modifiedCount,
      1,
      "Sale confirmation succeeds"
    );

    assertStock(21, 1, 20, "After confirming 2");

    // TEST 8 — Reject excessive confirmation
    print("\nTEST 8 — Reject excessive confirmation");

    const excessiveSale = operations.confirmSale(
      TEST_PRODUCT_ID,
      5
    );

    assertEqual(
      excessiveSale.modifiedCount,
      0,
      "Excessive confirmation rejected"
    );

    assertStock(
      21, 1, 20,
      "Stock unchanged after rejected sale"
    );

    // TEST 9 — Cancel remaining reservation
    print("\nTEST 9 — Cancel reservation");

    const cancelResult = operations.cancelReservation(
      TEST_PRODUCT_ID,
      1
    );

    assertEqual(
      cancelResult.modifiedCount,
      1,
      "Reservation cancellation succeeds"
    );

    assertStock(21, 0, 21, "After cancellation");

    // TEST 10 — Reject excessive cancellation
    print("\nTEST 10 — Reject excessive cancellation");

    const excessiveCancel =
      operations.cancelReservation(
        TEST_PRODUCT_ID,
        1
      );

    assertEqual(
      excessiveCancel.modifiedCount,
      0,
      "Excessive cancellation rejected"
    );

    assertStock(
      21, 0, 21,
      "Stock unchanged after rejected cancellation"
    );

    // TEST 11 — Reject invalid amounts
    print("\nTEST 11 — Invalid amounts");

    assertThrows(
      () => operations.addStock(TEST_PRODUCT_ID, 0),
      "Reject zero"
    );

    assertThrows(
      () => operations.removeStock(TEST_PRODUCT_ID, -2),
      "Reject negative amount"
    );

    assertThrows(
      () => operations.reserveStock(TEST_PRODUCT_ID, 1.5),
      "Reject fractional amount"
    );

    assertThrows(
      () => operations.confirmSale(TEST_PRODUCT_ID, "5"),
      "Reject string amount"
    );

    assertThrows(
      () => operations.cancelReservation(TEST_PRODUCT_ID, true),
      "Reject boolean amount"
    );

    assertStock(
      21, 0, 21,
      "Final stock unchanged"
    );

    print("\n=== FINAL TEST STOCK ===");
    printjson(getStock());

    print("\n=== TEST SUMMARY ===");
    print("Passed assertions: " + passed);
    print("Failed assertions: " + failed);

    if (failed > 0) {
      throw new Error(
        failed + " stock assertions failed"
      );
    }

    print("All production stock assertions passed.");

  } finally {
    // Clean up only the document this run created.
    // Never delete the team's actual inventory.
    if (fixtureCreated) {
      const cleanup = collection.deleteOne({
        _id: TEST_DOCUMENT_ID,
        product_id: TEST_PRODUCT_ID
      });

      print(
        "\nTest fixture cleanup: " +
        cleanup.deletedCount + " document removed."
      );
    }
  }
})();

*
