import mongoose from "mongoose";
import fs from "node:fs/promises";
import { isDeepStrictEqual } from "node:util";
import { seed, sectors, services } from "./domain.js";
const file = new URL(
  process.env.DEMO_TEST_STORE === "true"
    ? "../.local/test-state.json"
    : "../.local/state.json",
  import.meta.url,
);
const names = ["pros", "jobs", "alerts"];
let current,
  meta,
  collections = {},
  queue = Promise.resolve();
function initial() {
  const s = seed();
  if (
    process.env.DEMO_MODE === "false" ||
    process.env.NODE_ENV === "production"
  ) {
    s.pros = JSON.parse(process.env.ACCOUNTS_JSON || "[]")
      .filter((a) => a.role === "professional")
      .map((a) => ({
        id: a.id,
        name: a.name || a.id,
        trade: a.trade,
        rate: 100,
        minimum: 150,
        travel: 0,
        photo: "",
        available: false,
        identity: false,
        passed: false,
        approved: false,
        areas: sectors,
      }));
    if (s.pros.some((p) => !services.includes(p.trade)))
      throw Error("Each provisioned professional needs a supported trade.");
  }
  return s;
}
export async function init() {
  if (process.env.MONGODB_URI) {
    await mongoose.connect(process.env.MONGODB_URI, {
      serverSelectionTimeoutMS: 10000,
    });
    const schema = () =>
      new mongoose.Schema(
        { _id: String, data: mongoose.Schema.Types.Mixed },
        { minimize: false, versionKey: false },
      );
    meta = mongoose.model("MarketConfig", schema());
    await meta.init();
    for (const name of names) {
      collections[name] = mongoose.model("market_" + name, schema());
      await collections[name].init();
    }
    if (!(await meta.exists({ _id: "config" }))) {
      let s = initial();
      await mongoose.connection.transaction(async (session) => {
        if (await meta.exists({ _id: "config" }).session(session)) return;
        await meta.create(
          [
            {
              _id: "config",
              data: { settings: s.settings, holidays: [], revision: 0 },
            },
          ],
          { session },
        );
        await collections.pros.insertMany(
          s.pros.map((p) => ({ _id: p.id, data: p })),
          { session },
        );
      });
    }
    return;
  }
  if (
    process.env.DEMO_MODE === "false" ||
    process.env.NODE_ENV === "production"
  )
    throw Error("MONGODB_URI is required outside the demo.");
  await fs.mkdir(new URL("../.local/", import.meta.url), { recursive: true });
  try {
    current = JSON.parse(
      (await fs.readFile(file, "utf8")).replace(/^\uFEFF/, ""),
    );
  } catch (e) {
    if (e.code !== "ENOENT") throw e;
    current = initial();
  }
}
async function snapshot(session) {
  const data = (await meta.findById("config").session(session).lean()).data;
  let s = { ...data };
  for (const name of names)
    s[name] = (await collections[name].find().session(session).lean()).map(
      (doc) => doc.data,
    );
  s.jobs.sort((a, b) => b.created - a.created);
  return s;
}
export async function read() {
  return meta
    ? mongoose.connection.transaction((session) => snapshot(session), {
        readConcern: { level: "snapshot" },
      })
    : structuredClone(current);
}
export function mutate(fn) {
  if (meta)
    return mongoose.connection.transaction(async (session) => {
      let old = await snapshot(session),
        next = structuredClone(old),
        result = fn(next);
      await meta.updateOne(
        { _id: "config" },
        {
          $set: {
            data: {
              settings: next.settings,
              holidays: next.holidays,
              revision: old.revision + 1,
            },
          },
        },
        { session },
      );
      for (const name of names) {
        let previous = new Map(old[name].map((x) => [x.id, x]));
        let updates = next[name]
          .filter((x) => !isDeepStrictEqual(previous.get(x.id), x))
          .map((x) => ({
            replaceOne: {
              filter: { _id: x.id },
              replacement: { _id: x.id, data: x },
              upsert: true,
            },
          }));
        if (updates.length)
          await collections[name].bulkWrite(updates, { session });
      }
      return result;
    });
  async function run() {
    let next = structuredClone(current),
      result = fn(next);
    let tmp = new URL(file.href + ".tmp");
    await fs.writeFile(tmp, JSON.stringify(next));
    await fs.rename(tmp, file);
    current = next;
    return result;
  }
  let out = queue.then(run);
  queue = out.catch(() => {});
  return out;
}
