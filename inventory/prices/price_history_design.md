# Price History — Data Modeling and Design

**Project:** Multi-Category Product Catalog for an Online Marketplace  
**Module:** Inventory & Price History — Member 4  
**Database:** `marketplace_db`  
**Technology:** MongoDB Atlas / mongosh

## 1. Objective

The price history module tracks product price changes over time.

Each product stores its current price in the `products` collection, while previous price changes are recorded in a separate `price_history` collection.

This allows the marketplace to retrieve the current price efficiently, consult historical prices, analyze price evolution, and maintain an audit trail of controlled price modifications.

## 2. Embedding vs Referencing

MongoDB supports two main approaches for modeling related data.

### Option A — Embedding

Price changes could be stored directly inside each product document.

Example:

```javascript
{
  product_id: "B0B4W5DQHD",
  price: NumberDecimal("79.99"),
  price_history: [
    {
      old_price: NumberDecimal("74.99"),
      new_price: NumberDecimal("79.99"),
      changed_at: ISODate("2026-11-28T10:00:00Z")
    }
  ]
}
```

**Advantages:**
- Product and price history can be retrieved together.
- A change to the current price and embedded history can be atomic within one document.
- No additional collection is required.

**Disadvantages:**
- The history array can grow indefinitely.
- Product documents become larger over time.
- Frequently changing prices cause repeated updates to product documents.
- Large historical arrays are inefficient for a simple current-price lookup.
- MongoDB documents are limited to 16 MiB.

### Option B — Referencing

Price changes are stored in a separate collection and connected to products through `product_id`.

**Collection: `products`**

```javascript
{
  product_id: "B0B4W5DQHD",
  price: NumberDecimal("79.99")
}
```

**Collection: `price_history`**

```javascript
{
  product_id: "B0B4W5DQHD",
  old_price: NumberDecimal("74.99"),
  new_price: NumberDecimal("79.99"),
  changed_at: ISODate("2026-11-28T10:00:00Z"),
  change_source: "member4_demo"
}
```

**Advantages:**
- Product documents remain compact.
- Historical changes can grow independently.
- The history collection can be indexed and queried separately.
- Price evolution can be analyzed without retrieving complete product documents.
- Historical records can be retained for audit and reporting.

**Disadvantages:**
- Reading a product together with its complete history requires multiple queries or `$lookup`.
- Updating the current price and inserting a history record involves two documents in two collections.
- A transaction is required to guarantee atomicity across both writes.

## 3. Selected Design

We selected **referencing**, using a separate `price_history` collection.

This choice is appropriate because price history is a potentially unbounded one-to-many relationship.

A product can have zero, one, or many price changes during its lifetime.

The relation is represented by:

`products.product_id` → `price_history.product_id`

The existing unique index on `products.product_id` identifies each catalog product.

The price history collection stores each change as a new document instead of overwriting previous changes.

## 4. Price History Schema

Each history document contains:

| Field | Type | Description |
|---|---|---|
| `_id` | ObjectId | Unique history record identifier |
| `product_id` | String | Reference to the product |
| `old_price` | Decimal128 | Price before modification |
| `new_price` | Decimal128 | Price after modification |
| `changed_at` | Date | Date and time of the change |
| `change_source` | String | Origin of the modification |

Prices use **Decimal128** instead of floating-point numbers to represent decimal monetary values accurately.

A valid history record must reference an existing product.

Historical prices are preserved even when the current price changes again.

## 5. Index Strategy

The planned compound index is:

```javascript
db.price_history.createIndex(
  { product_id: 1, changed_at: -1 },
  { name: "idx_price_history_product_date" }
);
```

This index supports queries such as:

```javascript
db.price_history
  .find({ product_id: "B0B4W5DQHD" })
  .sort({ changed_at: -1 })
  .limit(10);
```

The index allows MongoDB to locate the history of one product and retrieve the most recent changes efficiently.

It is a non-unique index because one product can have multiple history records.

## 6. Transactional Price Updates

A price change requires two operations:

1. Update the current price in `products`.
2. Insert a record in `price_history`.

These operations must succeed or fail together.

We use a MongoDB multi-document transaction to maintain consistency between the two collections.

If the product update fails, the history insertion must not be committed.

If the history insertion fails, the product price change must be rolled back.

The implementation is defined in:

`inventory/prices/price_operations.js`

**Important:** The script must be validated on the shared MongoDB Atlas deployment before transactional behavior is considered demonstrated.

## 7. Handling Missing Prices

In the selected Amazon Reviews 2023 sample of 5,000 products:

- 2,455 products have a Decimal128 price.
- 2,545 products have a null price.

The current demonstration operation rejects a product whose price is null because no previous monetary value is available.

Assigning an initial price is a separate business operation and should not be represented as an ordinary price change without defining the appropriate semantics.

## 8. Data Consistency

MongoDB does not automatically enforce a foreign key between `products` and `price_history`.

Referential consistency must therefore be maintained by the application logic and validation scripts.

The module includes checks to identify historical records whose `product_id` does not exist in the product catalog.

The validation script is:

`inventory/validation/consistency_checks.js`

## 9. Performance Evaluation

The module compares two execution strategies:

- Indexed lookup using `idx_price_history_product_date`.
- Collection scan using `.hint({ $natural: 1 })`.

The benchmark collects:

- `executionTimeMillis`
- `totalDocsExamined`
- `totalKeysExamined`
- `nReturned`

These statistics help explain how indexing affects query performance.

The benchmark script is:

`inventory/prices/price_history_benchmark.js`

No performance improvement is claimed until the benchmark has been executed and measured on Atlas.

## 10. Conclusion

Using a separate `price_history` collection provides a scalable and maintainable design for tracking product price changes.

It separates current operational data from historical data, supports efficient indexed queries, and allows historical records to grow independently.

The main trade-off is the need for multi-document transactions and explicit referential consistency checks.

This design demonstrates MongoDB data modeling, indexing, atomicity, consistency, and query performance in the marketplace project.
