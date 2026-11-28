# Inventory, Stock Management & Price History

**Project:** Multi-Category Product Catalog for an Online Marketplace  
**Module:** Inventory, Stock Management, Price History & Distribution  
**Member:** Member 4  
**Database:** `marketplace_db`  
**Platform:** MongoDB Atlas  
**Language:** JavaScript (mongosh)

## 1. Module Overview

This module implements the inventory and price-history components of the marketplace project.

It focuses on five main areas:

1. **Inventory initialization** — Creating simulated stock records for catalog products.
2. **Stock management** — Adding, removing, reserving and confirming stock.
3. **Price history** — Tracking product price changes.
4. **Consistency and performance** — Validating data and evaluating indexes.
5. **Distribution** — Documenting replication, sharding and the CAP theorem.

All scripts are designed for the MongoDB Shell (`mongosh`).

## 2. Project Collections

The module interacts with the following MongoDB collections:

| Collection | Purpose |
|---|---|
| `products` | Main product catalog, shared with teammates |
| `inventory` | Product stock quantities and reservations |
| `price_history` | Historical product price changes |
| `categories` | Product categories, managed by another team member |
| `reviews` | Product reviews, managed by another team member |

The stock module uses simulated quantities because the source catalog does not contain physical warehouse-stock information.

The database is shared by the team. Scripts must not modify another member's work without authorization.

## 3. Folder Structure

```text
inventory/
├── stock/
│   ├── init_inventory.js
│   ├── stock_operations.js
│   ├── stock_tests.js
│   ├── concurrency_test.js
│   └── stock_benchmark.js
│
├── prices/
│   ├── price_operations.js
│   ├── price_history_queries.js
│   ├── price_history_benchmark.js
│   └── price_history_design.md
│
├── validation/
│   ├── validation_queries.js
│   └── consistency_checks.js
│
├── distribution/
│   ├── distribution_analysis.js
│   └── distribution_cap.md
│
└── README.md
```

## 4. Inventory Data Model

Each inventory document is associated with one product through `product_id`.

Example:

```javascript
{
  product_id: "B07L41H4G7",
  quantity: 20,
  reserved: 0,
  last_updated: ISODate("2026-11-28T10:00:00Z"),
  stock_source: "simulated"
}
```

**Field descriptions:**

| Field | Type | Description |
|---|---|---|
| `product_id` | String | Reference to a catalog product |
| `quantity` | Integer | Total stock quantity |
| `reserved` | Integer | Quantity reserved for pending sales |
| `last_updated` | Date | Timestamp of the last stock update |
| `stock_source` | String | Origin of stock quantities |

The available stock is calculated as:

`available = quantity - reserved`

The following invariants should always hold:

- `quantity >= 0`
- `reserved >= 0`
- `reserved <= quantity`

A unique index on `inventory.product_id` prevents multiple inventory records for the same product.

## 5. Inventory Initialization

**File:** `stock/init_inventory.js`

The initialization script prepares inventory records from the `products` collection.

Its design includes:

- A dry-run mode enabled by default.
- A configurable maximum number of products.
- A configurable initial simulated quantity.
- An existing unique-index check.
- Upsert operations that do not overwrite existing inventory records.

The initial configuration is:

```javascript
const DRY_RUN = true;
const MAX_PRODUCTS = 5;
const INITIAL_QUANTITY = 20;
```

The script must be reviewed and authorized before any inventory records are inserted into the shared database.

## 6. Stock Operations

**File:** `stock/stock_operations.js`

The module defines these operations:

| Function | Purpose |
|---|---|
| `checkStock(productId)` | Check stock and available quantity |
| `addStock(productId, amount)` | Increase total stock |
| `removeStock(productId, amount)` | Remove available stock |
| `reserveStock(productId, amount)` | Reserve available stock |
| `confirmSale(productId, amount)` | Deduct confirmed reserved stock |
| `cancelReservation(productId, amount)` | Release reserved stock |

### Atomic stock reservations

Stock operations use conditional MongoDB updates.

For example, a reservation is accepted only when enough unreserved stock is available.

This approach uses MongoDB's single-document atomicity to avoid overselling.

The implementation uses the shared timestamp field `last_updated`.

### Limitations

The current demonstration operates at the product-quantity level.

A production reservation system would also require order identifiers, reservation ownership, idempotency and expiration handling.

## 7. Stock Tests and Concurrency

### `stock/stock_tests.js`

Tests the expected behavior of:

- Initial stock values.
- Stock additions.
- Stock removals.
- Rejection of insufficient stock.
- Reservations.
- Sale confirmation.
- Reservation cancellation.

The tests use a dedicated test collection rather than modifying the shared `inventory` collection.

Tests are disabled by default.

### `stock/concurrency_test.js`

Demonstrates how conditional atomic updates prevent two competing reservation attempts from consuming the same available stock.

The prepared test performs two requests **sequentially** against a single test document.

It demonstrates the availability condition but is **not a true parallel-concurrency experiment**.

A genuine concurrency experiment would require independent clients issuing operations simultaneously.

### `stock/stock_benchmark.js`

Compares inventory lookup strategies:

- Indexed lookup using `idx_inventory_product_id`.
- Collection scan using `{ $natural: 1 }`.

The benchmark uses `explain("executionStats")` to collect performance metrics.

## 8. Price History Data Model

**Collections:** `products` and `price_history`

The current price is stored in `products`.

Each price modification creates a separate record in `price_history`.

Example:

```javascript
{
  product_id: "B07L41H4G7",
  old_price: NumberDecimal("45.00"),
  new_price: NumberDecimal("49.99"),
  changed_at: ISODate("2026-11-28T10:00:00Z"),
  change_source: "member4_demo"
}
```

The module uses **referencing** rather than embedding an indefinitely growing history array inside each product.

The design rationale is documented in:

`prices/price_history_design.md`

## 9. Price Operations

**File:** `prices/price_operations.js`

The module provides:

- `getProductPrice(productId)`
- `getPriceHistory(productId, limit)`
- `changeProductPrice(productId, newPriceString)`

A price change updates the current product price and creates one history record.

The implementation uses a MongoDB multi-document transaction so both changes succeed or fail together.

The price-update function is prepared but has not yet been validated on the shared deployment.

**Compatibility note:** Before testing, verify the current `products.price` data types and ensure the chosen product is authorized for modification.

## 10. Price History Queries

**File:** `prices/price_history_queries.js`

The script supports:

1. Retrieving a product's price history.
2. Finding its most recent price change.
3. Counting price modifications.
4. Identifying increases and decreases.
5. Calculating price differences.
6. Ranking products by the number of changes.

All operations are read-only.

## 11. Index Strategy

The module uses two principal indexes.

### Inventory index

```javascript
{ product_id: 1 }
```

A unique index supports one inventory document per product and efficient product-specific stock lookups.

**Expected name:** `idx_inventory_product_id`

### Price history index

```javascript
{ product_id: 1, changed_at: -1 }
```

This compound index supports filtering by product and retrieving changes in reverse chronological order.

**Expected name in the benchmark:** `idx_price_history_product_date`

The actual index names should be verified on Atlas before enabling benchmarks. An index may have the correct key pattern but a different name.

## 12. Performance Benchmarks

**Files:**

- `stock/stock_benchmark.js`
- `prices/price_history_benchmark.js`

Both compare indexed execution with a collection scan.

The main metrics are:

| Metric | Meaning |
|---|---|
| `executionTimeMillis` | Reported execution duration |
| `totalDocsExamined` | Documents examined |
| `totalKeysExamined` | Index keys examined |
| `nReturned` | Documents returned |

The benchmark scripts do not create or delete indexes.

No performance improvement is claimed until measurements have been collected from Atlas.

## 13. Data Validation and Consistency

### `validation/validation_queries.js`

Checks:

- Collection document counts.
- Inventory and price-history indexes.
- Sample product records.
- Sample inventory records.
- Sample price-history records.
- Required index configurations.

### `validation/consistency_checks.js`

Checks for:

- Inventory records without matching products.
- Price-history records without matching products.
- Negative or non-integer quantities.
- Invalid reservations.
- Missing or invalid inventory fields.
- Incorrect price-history field types.

These scripts are read-only and do not automatically repair data.

MongoDB does not enforce foreign-key relationships between these collections, so application logic and validation checks are necessary.

## 14. Replication, Sharding and CAP Theorem

### `distribution/distribution_analysis.js`

Collects available deployment information, including replica set and sharding metadata when permitted.

Some administrative commands may be restricted by MongoDB Atlas permissions.

### `distribution/distribution_cap.md`

Documents:

- Replica sets and automatic primary elections.
- Data replication.
- Horizontal scaling through sharding.
- Shard-key design considerations.
- The CAP theorem.
- Read concern and write concern.
- Consistency requirements for stock and price changes.

The document distinguishes theoretical distributed-system behavior from results actually verified on the project cluster.

No sharding activation or network-partition experiment is claimed.

## 15. Safety and Execution Policy

The scripts are currently prepared for source control and review.

They are **not yet approved for execution on the shared Atlas database**.

The following flags remain disabled:

| Script | Default setting |
|---|---|
| `init_inventory.js` | `DRY_RUN = true` |
| `stock_tests.js` | `RUN_TESTS = false` |
| `concurrency_test.js` | `RUN_TEST = false` |
| `stock_benchmark.js` | `RUN_BENCHMARK = false` |
| `price_operations.js` | `RUN_DEMO = false` |
| `price_history_queries.js` | `RUN_QUERIES = false` |
| `price_history_benchmark.js` | `RUN_BENCHMARK = false` |
| `validation_queries.js` | `RUN_VALIDATION = false` |
| `consistency_checks.js` | `RUN_CHECKS = false` |
| `distribution_analysis.js` | `RUN_ANALYSIS = false` |

**Important:** `stock_operations.js` defines functions that perform writes when called. Its functions must not be invoked against the shared inventory without authorization.

The price-change demonstration also requires explicit authorization before being invoked.

## 16. Recommended Validation Order

After receiving team authorization:

1. Review index names and schema compatibility.
2. Inspect the database using read-only validation queries.
3. Run the inventory initializer in dry-run mode.
4. Confirm which product records will receive simulated stock.
5. Initialize the authorized stock records.
6. Run isolated stock tests.
7. Validate the concurrency demonstration.
8. Review price-operation compatibility.
9. Test price changes only on authorized records.
10. Inspect price-history queries.
11. Run performance benchmarks.
12. Run consistency checks.
13. Collect deployment information for the distribution report.
14. Document actual observations and results.

This sequence reduces the risk of unintentionally modifying shared data.

## 17. Current Project Status

| Component | Status |
|---|---|
| Inventory initialization | Code prepared |
| Stock operations | Code prepared |
| Stock tests | Code prepared |
| Concurrency demonstration | Code prepared |
| Stock benchmark | Code prepared |
| Transactional price operations | Code prepared |
| Price-history queries | Code prepared |
| Price-history benchmark | Code prepared |
| Data validation | Code prepared |
| Consistency checks | Code prepared |
| Replication, sharding and CAP documentation | Prepared |
| Actual Atlas execution | Not performed in this preparation phase |
| Measured benchmark results | Pending |
| Final integration validation | Pending |

## 18. Conclusion

This module demonstrates essential MongoDB concepts for marketplace inventory and price management.

It combines:

- Document-based data modeling.
- References between collections.
- Atomic single-document updates.
- Multi-document transactions.
- Compound and unique indexes.
- Performance analysis.
- Referential consistency checks.
- Distributed database architecture.

The next phase is to review and test the prepared scripts against the shared MongoDB Atlas deployment, with the team's approval.

Until then, the code and documentation represent the **prepared implementation**, not a fully validated deployment.
