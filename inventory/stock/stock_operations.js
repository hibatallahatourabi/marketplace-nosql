
/*
 * Member 4 — Stock Operations
 * Project: Multi-Category Product Catalog
 * MongoDB Shell (mongosh)
 * Database: marketplace_db
 *
 * Inventory document:
 * {
 *   product_id: String,
 *   quantity: Number,
 *   reserved: Number,
 *   last_updated: Date,
 *   stock_source: "simulated"
 * }
 *
 * quantity: total units in stock, including reserved units
 * reserved: units reserved for pending orders
 * available: quantity - reserved
 *
 * IMPORTANT:
 * This file only defines functions.
 * No stock is modified automatically.
 */

use("marketplace_db");

const inventory = db.getCollection("inventory");

// Validate input amount
function validateAmount(amount) {
  if (!Number.isSafeInteger(amount) || amount <= 0) {
    throw new Error("Amount must be a positive integer");
  }
}

// Q1. Read current stock
function checkStock(productId) {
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
    ...stock,
    available: stock.quantity - stock.reserved
  };
}

// Q2. Add stock after restocking
function addStock(productId, amount) {
  validateAmount(amount);

  return inventory.updateOne(
    {
      product_id: productId,
      quantity: { $type: "number" },
      reserved: { $type: "number" }
    },
    {
      $inc: { quantity: amount },
      $currentDate: { last_updated: true }
    }
  );
}

// Q3. Remove stock safely
function removeStock(productId, amount) {
  validateAmount(amount);

  return inventory.updateOne(
    {
      product_id: productId,
      quantity: { $type: "number" },
      reserved: { $type: "number" },
      $expr: {
        $gte: [
          { $subtract: ["$quantity", "$reserved"] },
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

// Q4. Reserve available stock
function reserveStock(productId, amount) {
  validateAmount(amount);

  return inventory.updateOne(
    {
      product_id: productId,
      quantity: { $type: "number" },
      reserved: { $type: "number" },
      $expr: {
        $gte: [
          { $subtract: ["$quantity", "$reserved"] },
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

// Q5. Confirm a previously reserved sale
function confirmSale(productId, amount) {
  validateAmount(amount);

  return inventory.updateOne(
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

// Q6. Cancel a reservation
function cancelReservation(productId, amount) {
  validateAmount(amount);

  return inventory.updateOne(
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

/*
 * Q7. READ-ONLY EXAMPLE
 *
 * Use a product ID that exists in inventory.
 *
 * printjson(checkStock("B07L41H4G7"));
 *
 * WRITE EXAMPLES — DO NOT EXECUTE AUTOMATICALLY
 *
 * printjson(addStock("B07L41H4G7", 10));
 * printjson(removeStock("B07L41H4G7", 2));
 * printjson(reserveStock("B07L41H4G7", 3));
 * printjson(confirmSale("B07L41H4G7", 3));
 * printjson(cancelReservation("B07L41H4G7", 1));
 *
 * modifiedCount = 1: update succeeded
 * matchedCount = 0: product not found or condition failed
 *
 * Note:
 * This demonstration tracks reservations per product.
 * A production system should also track order IDs
 * to prevent duplicate sale confirmations.
 */
