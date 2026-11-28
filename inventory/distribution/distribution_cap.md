# MongoDB Distribution, Replication, Sharding and CAP Theorem

**Project:** Multi-Category Product Catalog for an Online Marketplace  
**Module:** Inventory, Price History and Distribution — Member 4  
**Database:** `marketplace_db`  
**Platform:** MongoDB Atlas

## 1. Introduction

Distributed databases store and manage data across multiple servers to improve fault tolerance, availability and scalability.

MongoDB provides two important mechanisms for distributed data management:

- **Replication:** Maintains copies of data on multiple servers.
- **Sharding:** Distributes data across multiple groups of servers.

This document explains these mechanisms and discusses the CAP theorem in the context of the marketplace project.

## 2. Replication in MongoDB

MongoDB uses a **replica set** to provide data redundancy and automatic failover.

A replica set is a group of MongoDB server processes that maintain copies of the same dataset.

A typical replica set contains:

- **Primary node:** Receives normal write operations.
- **Secondary nodes:** Replicate operations from the primary.
- **Election mechanism:** Selects a new primary when necessary.

### 2.1 Replication architecture

The following diagram represents a theoretical three-member replica set:

```text
                APPLICATION
                     |
                     v
                +---------+
                | PRIMARY |
                +---------+
                 /       \
          Replication   Replication
              /             \
             v               v
       +-----------+   +-----------+
       | SECONDARY |   | SECONDARY |
       |     1     |   |     2     |
       +-----------+   +-----------+
```

The primary records changes in its operation log (*oplog*). Secondary members replicate these operations to maintain their own copies of the dataset.

Replication is generally asynchronous, meaning secondary nodes can temporarily lag behind the primary.

### 2.2 Automatic failover

If the primary becomes unavailable, eligible replica set members can participate in an election.

A candidate must obtain the necessary voting majority to become the new primary.

During an election, write operations may be temporarily unavailable.

Once a new primary is elected, applications can resume normal write operations.

### 2.3 Benefits for the marketplace

Replication is useful for:

1. Reducing the risk of data loss.
2. Improving service resilience.
3. Recovering from a primary-node failure.
4. Maintaining copies of product, inventory and price-history data.

However, replication does not automatically eliminate all risks of data loss. Durability also depends on write concern and deployment configuration.

## 3. Sharding in MongoDB

**Sharding** is MongoDB's horizontal data-partitioning mechanism.

Instead of storing every document on one replica set, a sharded cluster distributes documents across multiple shards.

A shard usually consists of a replica set.

### 3.1 Sharding architecture

```text
                 APPLICATION
                      |
                      v
                  +--------+
                  | mongos |
                  | Router |
                  +--------+
                  /   |    \
                 /    |     \
                v     v      v
            +-------+ +-------+ +-------+
            |SHARD 1| |SHARD 2| |SHARD 3|
            +-------+ +-------+ +-------+
```

The query router (`mongos`) directs operations to the relevant shards.

The cluster also uses configuration servers to maintain metadata about sharded data.

### 3.2 Shard key

A **shard key** determines how documents are distributed.

MongoDB supports two major strategies:

**Ranged sharding**

Documents are partitioned according to ranges of shard-key values.

This can be useful for range queries, but a poorly chosen key can lead to uneven workloads.

**Hashed sharding**

MongoDB uses a hash of the shard-key value to distribute documents.

This can improve distribution for certain workloads, although it may be less efficient for range-based queries.

### 3.3 Potential shard keys for the marketplace

Possible candidates include:

| Collection | Candidate | Consideration |
|---|---|---|
| `products` | `product_id` | Products are frequently identified by this field |
| `inventory` | `product_id` | Stock operations target one product |
| `price_history` | `product_id` | Historical queries usually filter by product |

These are **design candidates, not implemented shard keys**.

A production decision must consider query patterns, cardinality, distribution, update frequency, uniqueness constraints and indexing requirements.

### 3.4 Is sharding necessary for this project?

The
