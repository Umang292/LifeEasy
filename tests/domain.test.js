import test from "node:test";
import assert from "node:assert/strict";
import {
  seed,
  makeJob,
  offer,
  assign,
  total,
  visible,
  dueDate,
} from "../server/domain.js";
const request = {
  trade: "Electrical",
  task: "Ceiling fan repair",
  area: "Sector 62",
  address: "23 Sample Lane",
  mode: "Home visit",
  when: "now",
  band: 0,
};
test("nearby offers preserve choice and protect the address", () => {
  let s = seed(),
    j = makeJob(s, "client", request);
  assert.deepEqual(j.recipients, ["ravi", "neha"]);
  let slot = Date.now() + 1800000;
  s.pros.slice(0, 2).forEach((p) => offer(s, j, p, slot));
  assert.equal(j.status, "Open");
  assert.equal(visible(j, "professional", "neha").address, undefined);
  assign(s, j, "neha");
  assert.equal(j.assigned, "neha");
  assert.equal(visible(j, "professional", "neha").address, request.address);
  assert.throws(() => assign(s, j, "ravi"));
});
test("direct request, price snapshot, overlapping appointment and bill", () => {
  let s = seed(),
    j = makeJob(s, "client", { ...request, direct: "ravi" }),
    slot = Date.now() + 3600000;
  assert.deepEqual(j.recipients, ["ravi"]);
  offer(s, j, s.pros[0], slot);
  assert.equal(j.status, "Confirmed");
  s.pros[0].rate = 200;
  assert.equal(total(j, 10), 180);
  assert.equal(total(j, 120), 230);
  let k = makeJob(s, "second", { ...request, direct: "ravi" });
  assert.throws(() => offer(s, k, s.pros[0], slot));
});
test("expired offers cannot reserve a visit", () => {
  let s = seed(),
    j = makeJob(s, "c", request);
  j.expires = Date.now() - 1;
  assert.throws(() => offer(s, j, s.pros[0], Date.now() + 900000));
  assert.equal(visible(j, "customer", "c").status, "Expired");
});
test("payout skips weekends and configured holidays", () => {
  assert.equal(dueDate("2026-12-04T08:00:00Z", ["2026-12-07"]), "2026-12-09");
});
