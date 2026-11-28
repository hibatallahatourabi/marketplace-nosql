# Inventory, Stock and Price History

**Member 4 — Aya**

## Objective

This module manages product stock, price updates, and price history for the MongoDB marketplace.

## Main functionalities

- Check available stock for a product.
- Increase and decrease product stock.
- Prevent stock from becoming negative.
- Update product prices.
- Record the history of price changes.
- Handle concurrent stock updates safely.
- Create indexes and evaluate query performance.
- Discuss replication, sharding, and the CAP theorem.

## Integration

Database: `marketplace_db`

Main product collection: `products`

Proposed collections:
- `inventory`
- `price_history`

All collections will be linked using the common `product_id` field.

## Technologies

- MongoDB Atlas
- MongoDB Shell (mongosh)
- Python with PyMongo for application code
- GitHub
## MongoDB Atlas — Validation and Performance Results

### Environment

- Database: `marketplace_db`
- Platform: MongoDB Atlas
- Tool: MongoDB Shell (`mongosh`)
- Product catalog: 5,000-product sample (subject to final Atlas verification)
- Inventory records during benchmark: 5

### Data Consistency Validation

The script `validation/consistency_checks.js` was executed successfully against MongoDB Atlas.

| Check | Description | Anomalies detected |
|---|---|---|
| Q1 | Inventory records without matching products | 0 |
| Q2 | Price history records without matching products | 0 |
| Q3 | Invalid inventory quantities | 0 |
| Q4 | Invalid reserved quantities | 0 |
| Q5 | Missing or invalid inventory fields and dates | 0 |
| Q6 | Invalid price history fields and types | 0 |

**Result:** No anomalies were detected by the six consistency checks during this execution. The script is read-only and did not modify any records.

### Stock Lookup Benchmark

The script `stock/stock_benchmark.js` was executed using the existing index `idx_inventory_product_id`.

Test product ID: `1795422289`

| Metric | Indexed lookup | Collection scan |
|---|---:|---:|
| Execution time | 0 ms | 0 ms |
| Documents examined | 1 | 5 |
| Index keys examined | 1 | 0 |
| Documents returned | 1 | 1 |

**Interpretation:** The indexed query examined one document, compared with five documents for the collection scan. The document examination ratio was **5:1**.

Because the inventory collection contained only five documents and both queries reported 0 ms, this benchmark demonstrates reduced document examination, not a measurable execution-time improvement.

### Validation Limitations

- The consistency checks display up to ten anomalous documents per check; they do not report an exhaustive anomaly count.
- Zero anomalies in an empty collection do not independently demonstrate that its validation rules detect invalid records.
- Benchmark results depend on dataset size and server conditions.

### Next Steps

- Confirm that the GitHub scripts match the tested Atlas versions.
- Verify that the final report contains the same measured results.
- Complete the final team review before merging the branch.
