import fs from "node:fs/promises";
import path from "node:path";
import { MongoMemoryReplSet } from "mongodb-memory-server-core";
const root = path.resolve(".local"),
  dbPath = path.join(root, "mongo-replica");
await fs.mkdir(dbPath, { recursive: true });
const mongo = await MongoMemoryReplSet.create({
  binary: { version: "8.0.12", downloadDir: path.join(root, "mongo-bin") },
  instanceOpts: [{ dbPath, port: 27438 }],
  replSet: {
    count: 1,
    name: "lifeeasy",
    ip: "127.0.0.1",
    storageEngine: "wiredTiger",
  },
});
process.env.PORT ||= "4310";
process.env.MONGODB_URI = mongo.getUri("life_easy");
console.log("Local MongoDB replica set ready.");
await import("../server/index.js");
for (const signal of ["SIGINT", "SIGTERM"])
  process.once(signal, async () => {
    await mongo.stop();
    process.exit(0);
  });
