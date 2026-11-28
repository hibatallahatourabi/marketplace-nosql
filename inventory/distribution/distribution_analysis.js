
/*
 * Member 4 — MongoDB Distribution Analysis
 * Project: Multi-Category Product Catalog
 * Database: marketplace_db
 * Environment: MongoDB Shell (mongosh)
 *
 * Goals:
 * Q1. Identify MongoDB server and deployment type.
 * Q2. Inspect replica set information when available.
 * Q3. Inspect sharding information when available.
 * Q4. Check collection distribution and indexes.
 * Q5. Collect information for the CAP discussion.
 *
 * SAFETY:
 * - Read-only commands.
 * - No replica set or sharding configuration changes.
 * - RUN_ANALYSIS is false by default.
 *
 * NOTE:
 * Some administrative commands may be unavailable
 * on MongoDB Atlas shared/free deployments.
 * The script handles authorization errors.
 */

use("marketplace_db");

(() => {
  const RUN_ANALYSIS = false;

  if (!RUN_ANALYSIS) {
    print("Distribution analysis disabled.");
    print("No database commands executed.");
    return;
  }

  const database = db.getSiblingDB("marketplace_db");
  const adminDb = db.getSiblingDB("admin");

  function runCheck(label, callback) {
    print("\n=== " + label + " ===");

    try {
      const result = callback();
      printjson(result);
    } catch (error) {
      print(
        "Unavailable: " +
        (error.message || String(error))
      );
    }
  }

  print("==================================");
  print(" MONGODB DISTRIBUTION ANALYSIS");
  print("==================================");

  // Q1. Server information
  runCheck("Q1 — MongoDB hello()", () => {
    const result = adminDb.runCommand({ hello: 1 });

    return {
      setName: result.setName || null,
      isWritablePrimary: result.isWritablePrimary,
      secondary: result.secondary,
      hosts: result.hosts || [],
      msg: result.msg || null,
      maxWireVersion: result.maxWireVersion
    };
  });

  // Q2. Replica set status
  runCheck("Q2 — Replica set status", () => {
    const result = adminDb.runCommand({
      replSetGetStatus: 1
    });

    return {
      set: result.set,
      myState: result.myState,
      members: (result.members || []).map(member => ({
        name: member.name,
        stateStr: member.stateStr,
        health: member.health
      }))
    };
  });

  // Q3. Sharding status
  runCheck("Q3 — Sharding information", () => {
    const result = adminDb.runCommand({
      listShards: 1
    });

    return {
      ok: result.ok,
      shards: result.shards || []
    };
  });

  // Q4. Collection counts
  runCheck("Q4 — Collection counts", () => {
    return {
      products: database.products.countDocuments({}),
      inventory: database.inventory.countDocuments({}),
      price_history: database.price_history.countDocuments({}),
      categories: database.categories.countDocuments({}),
      reviews: database.reviews.countDocuments({})
    };
  });

  // Q5. Inventory indexes
  runCheck("Q5 — Inventory indexes", () => {
    return database.inventory.getIndexes();
  });

  // Q6. Price history indexes
  runCheck("Q6 — Price history indexes", () => {
    return database.price_history.getIndexes();
  });

  // Q7. Collection statistics
  runCheck("Q7 — Inventory collection statistics", () => {
    const result = database.runCommand({
      collStats: "inventory",
      scale: 1024 * 1024
    });

    return {
      count: result.count,
      sizeMB: result.size,
      storageSizeMB: result.storageSize,
      totalIndexSizeMB: result.totalIndexSize
    };
  });

  print("\n=== DISTRIBUTION ANALYSIS COMPLETED ===");

  print(
    "IMPORTANT: Replication and sharding details " +
    "depend on Atlas permissions and cluster type."
  );

  print(
    "CAP behavior must be discussed using " +
    "MongoDB documentation and deployment settings."
  );
})();
