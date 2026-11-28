
/*
 * Member 4 — Stock Operations
 * Project: Multi-Category Product Catalog
 * Database: marketplace_db
 * Environment: MongoDB Shell (mongosh)
 *
 * Functions:
 * 1. checkStock(productId)
 * 2. addStock(productId, amount)
 * 3. removeStock(productId, amount)
 * 4. reserveStock(productId, amount)
 * 5. confirmSale(productId, amount)
 * 6. cancelReservation(productId, amount)
 *
 * TESTABILITY:
 * createStockOperations(collection) allows the same
 * production functions to work with an isolated
 * test collection.
 *
 * SAFETY:
 * - No stock modifications run automatically.
 * - Write operations require explicit function calls.
 * - Do not modify shared inventory without approval.
 *
 * Inventory fields:
 * product_id, quantity, reserved, last_updated
 */

use("marketplace_db");

// Factory: create stock operations for a collection
function createStockOperations(inventory) {
  if (
    !inventory ||
    typeof inventory.findOne !== "function" ||
    typeof inventory.updateOne !== "function"
  ) {
    throw new Error(
      "A valid MongoDB inventory collection is required"
    );
  }

  const RUN_READ_DEMO = false;

  // Validate product identifier
  function validateProductId(productId) {
    if (
      typeof productId !== "string" ||
      productId.trim() === ""
    ) {
      throw new Error(
        "productId must be a non-empty string"
      );
    }
  }

  // Only accept positive, safe integer quantities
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

  // Require a valid existing inventory record
  function validStockFilter(productId) {
    return {
      product_id: productId,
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

  // Q1 — Check current stock
  function checkStock(productId) {
    validateProductId(productId);

    const stock = inventory.findOne(
      { product_id: productId },
      {
        _id: 0,
        product_id: 1,
        quantity: 1,
        reserved: 1,
        last_updated: 1
      }
    );

    if (stock === null) {
      return null;
    }

    return {
      product_id: stock.product_id,
      quantity: stock.quantity,
      reserved: stock.reserved,
      available: stock.quantity - stock.reserved,
      last_updated: stock.last_updated
    };
  }

  // Q2 — Add available stock
  function addStock(productId, amount) {
    validateProductId(productId);
    validateAmount(amount);

    return inventory.updateOne(
      validStockFilter(productId),
      {
        $inc: {
          quantity: amount
        },
        $currentDate: {
          last_updated: true
        }
      }
    );
  }

  // Q3 — Remove stock if enough is available
  function removeStock(productId, amount) {
    validateProductId(productId);
    validateAmount(amount);

    return inventory.updateOne(
      {
        ...validStockFilter(productId),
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
          quantity: -amount
        },
        $currentDate: {
          last_updated: true
        }
      }
    );
  }

  // Q4 — Reserve available units atomically
  function reserveStock(productId, amount) {
    validateProductId(productId);
    validateAmount(amount);

    return inventory.updateOne(
      {
        ...validStockFilter(productId),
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
  }

  // Q5 — Confirm sale of reserved units
  function confirmSale(productId, amount) {
    validateProductId(productId);
    validateAmount(amount);

    return inventory.updateOne(
      {
        ...validStockFilter(productId),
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
        $currentDate: {
          last_updated: true
        }
      }
    );
  }

  // Q6 — Cancel an existing reservation
  function cancelReservation(productId, amount) {
    validateProductId(productId);
    validateAmount(amount);

    return inventory.updateOne(
      {
        ...validStockFilter(productId),
        reserved: {
          $type: ["int", "long", "double", "decimal"],
          $gte: amount
        }
      },
      {
        $inc: {
          reserved: -amount
        },
        $currentDate: {
          last_updated: true
        }
      }
    );
  }

  // Optional read-only demonstration
  if (RUN_READ_DEMO) {
    const sampleProductId = "B07L41H4G7";

    print("=== STOCK CHECK ===");
    printjson(checkStock(sampleProductId));
  }

  // Expose all stock operations
  return {
    checkStock,
    addStock,
    removeStock,
    reserveStock,
    confirmSale,
    cancelReservation
  };
}

// Production instance: real inventory collection
var stockOperations = createStockOperations(
  db.getSiblingDB("marketplace_db")
    .getCollection("inventory")
);

print("Stock operations loaded.");
print("No stock modifications executed.");

/*
 * ISOLATED TESTING EXAMPLE
 *
 * The following code is intentionally commented.
 * It will be used later by stock_tests.js.
 *
 * var testStockOperations = createStockOperations(
 *   db.getSiblingDB("marketplace_db")
 *     .getCollection("inventory_stock_tests")
 * );
 *
 * testStockOperations.addStock("TEST_STOCK_001", 5);
 *
 * WARNING:
 * Do not execute this example manually.
 */
