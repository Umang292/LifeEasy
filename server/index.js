import express from "express";
import {
  randomBytes,
  scryptSync,
  timingSafeEqual,
  randomUUID,
} from "node:crypto";
import { fileURLToPath } from "node:url";
import {
  services,
  tasks,
  sectors,
  bands,
  makeJob,
  offer,
  assign,
  total,
  dueDate,
  visible,
  requireThat,
} from "./domain.js";
import { init, read, mutate } from "./store.js";
import {
  demo,
  accounts,
  notifyProfessional,
  callCustomer,
  createOrder,
  verifyPayment,
} from "./providers.js";
const app = express(),
  sessions = new Map(),
  attempts = new Map();
app.disable("x-powered-by");
app.use(express.json({ limit: "450kb" }));
app.use("/api", (req, res, next) => {
  res.set("Cache-Control", "no-store");
  if (req.method !== "GET" && !req.is("application/json"))
    return res.sendStatus(415);
  let token = (req.headers.cookie || "").match(
    /(?:^|; )life_session=([a-f0-9]+)/,
  )?.[1];
  let s = sessions.get(token);
  if (s?.until > Date.now()) req.user = s;
  req.token = token;
  next();
});
app.get("/api/config", async (req, res) => {
  let s = await read();
  res.json({
    demo,
    services,
    tasks,
    sectors,
    bands: s.settings?.bands || bands,
    personas: demo
      ? [
          { id: "customer", role: "customer", name: "Customer" },
          ...s.pros.map((p) => ({
            id: p.id,
            role: "professional",
            name: p.name,
          })),
          { id: "owner", role: "owner", name: "Owner" },
        ]
      : [],
  });
});
app.post("/api/login", (req, res) => {
  let { id, password } = req.body;
  let u;
  if (demo) {
    if (id === "customer" || id === "owner") u = { id, role: id };
    else if (["ravi", "neha", "dev", "p0", "p1", "p2", "p3", "p4"].includes(id))
      u = { id, role: "professional" };
  } else {
    let key = req.ip,
      a = attempts.get(key);
    if (!a || Date.now() > a.until) {
      a = { n: 0, until: Date.now() + 600000 };
      attempts.set(key, a);
    }
    requireThat(a.n < 20, "Try again later.", 429);
    a.n++;
    let acc = accounts.find((x) => x.id === id);
    if (acc && typeof password === "string" && password.length <= 256) {
      let hash = scryptSync(password, acc.salt, 64);
      if (timingSafeEqual(hash, Buffer.from(acc.hash, "hex")))
        u = { id: acc.id, role: acc.role };
    }
  }
  requireThat(u, "Sign-in failed.", 401);
  let t = randomBytes(32).toString("hex");
  sessions.delete(req.token);
  sessions.set(t, { ...u, until: Date.now() + 12 * 3600000 });
  res.cookie("life_session", t, {
    httpOnly: true,
    sameSite: "strict",
    secure: !demo && process.env.NODE_ENV === "production",
    maxAge: 12 * 3600000,
  });
  res.json(u);
});
app.use("/api", (req, res, next) =>
  req.user ? next() : res.status(401).json({ error: "Please sign in." }),
);
app.post("/api/logout", (req, res) => {
  sessions.delete(req.token);
  res.clearCookie("life_session");
  res.json({ ok: true });
});
app.get("/api/state", async (req, res) => {
  let s = await read(),
    { id, role } = req.user;
  let jobs = s.jobs.filter(
    (j) =>
      role === "owner" ||
      (role === "customer"
        ? j.customer === id
        : j.assigned === id ||
          (j.status === "Open" && j.recipients.includes(id))),
  );
  res.json({
    user: { id, role },
    pros: s.pros.filter((p) => p.approved || role === "owner" || p.id === id),
    jobs: jobs.map((j) => visible(j, role, id)),
    settings: role === "owner" ? s.settings : undefined,
    alerts: role === "owner" ? s.alerts : [],
  });
});
function finishPayment(j, s, receipt) {
  j.status = "Paid";
  j.receipt = receipt;
  j.paidAt = Date.now();
  j.due = dueDate(j.paidAt, s.holidays);
  let extra = j.extras
    .filter((x) => x.state === "Approved")
    .reduce((n, x) => n + x.amount, 0);
  j.net =
    Math.round(
      (j.total -
        (j.total - j.price.travel - extra) * ((j.commission || 0) / 100)) *
        100,
    ) / 100;
  j.payout = "Due";
}
function charge(j) {
  let deposit = j.status === "Confirmed" && j.diagnostic && !j.depositPaid;
  requireThat(deposit || j.status === "Billed", "Payment unavailable.", 409);
  return {
    deposit,
    order: deposit ? j.depositOrder : j.order,
    total: deposit ? j.deposit : j.total - (j.depositPaid ? j.deposit : 0),
    id: j.id + (deposit ? "_d" : ""),
  };
}
function role(req, r) {
  requireThat(req.user.role === r, "Access denied.", 403);
}
app.post("/api/jobs", async (req, res) => {
  role(req, "customer");
  let j = await mutate((s) => makeJob(s, req.user.id, req.body));
  void deliver();
  res.status(201).json({ id: j.id });
});
let sending = false;
async function deliver() {
  if (sending) return;
  sending = true;
  try {
    let s = await read();
    for (let a of s.alerts.filter((x) => x.state === "queued")) {
      let state = "sent";
      try {
        await notifyProfessional(
          a,
          s.jobs.find((j) => j.id === a.job),
        );
        if (demo) state = "simulated";
      } catch {
        state = "failed";
      }
      await mutate((d) => {
        d.alerts.find((x) => x.id === a.id).state = state;
      });
    }
  } catch (e) {
    console.error("Notification queue unavailable.");
  } finally {
    sending = false;
  }
}
app.post("/api/settings", async (req, res) => {
  role(req, "owner");
  let { bands: rates, commission } = req.body;
  requireThat(
    Array.isArray(rates) &&
      rates.length >= 1 &&
      rates.length <= 10 &&
      rates.every(
        (v, i) =>
          Array.isArray(v) &&
          v.length === 2 &&
          v.every(Number.isSafeInteger) &&
          v[0] >= 1 &&
          v[1] >= v[0] &&
          v[1] <= 100000 &&
          (!i || v[0] > rates[i - 1][1]),
      ),
    "Enter ascending non-overlapping bands.",
  );
  requireThat(
    Number.isFinite(commission) && commission >= 0 && commission <= 100,
    "Invalid commission.",
  );
  await mutate((s) => {
    s.settings = { bands: rates, commission };
  });
  res.json({ ok: true });
});
app.post("/api/notifications/retry", async (req, res) => {
  role(req, "owner");
  await mutate((s) => {
    for (let a of s.alerts)
      if (
        a.state === "failed" &&
        s.jobs.find((j) => j.id === a.job)?.status === "Open"
      )
        a.state = "queued";
  });
  void deliver();
  res.json({ ok: true });
});
app.post("/api/profiles/:id", async (req, res) => {
  let id = req.params.id;
  await mutate((s) => {
    let p = s.pros.find((x) => x.id === id);
    requireThat(p, "Unknown professional.", 404);
    if (req.user.role === "owner") {
      p.identity = !!req.body.identity;
      p.passed = !!req.body.passed;
      p.approved = p.identity && p.passed;
      p.reviewed = new Date().toISOString();
    } else {
      role(req, "professional");
      requireThat(req.user.id === id, "Access denied.", 403);
      for (let k of ["rate", "minimum", "travel"]) {
        let n = Number(req.body[k]);
        requireThat(
          Number.isInteger(n) && n >= (k === "travel" ? 0 : 1) && n <= 100000,
          "Enter valid prices.",
        );
        p[k] = n;
      }
      p.available = !!req.body.available;
    }
  });
  res.json({ ok: true });
});
app.post("/api/jobs/:id/:action", async (req, res) => {
  let { id, action } = req.params,
    b = req.body,
    u = req.user;
  function job(s) {
    let j = s.jobs.find((x) => x.id === id);
    requireThat(j, "Booking not found.", 404);
    return j;
  }
  function customer(j) {
    role(req, "customer");
    requireThat(j.customer === u.id, "Access denied.", 403);
  }
  function assigned(j) {
    role(req, "professional");
    requireThat(j.assigned === u.id, "Access denied.", 403);
  }
  if (action === "call") {
    let j = job(await read());
    assigned(j);
    requireThat(
      ["Confirmed", "On the way", "Arrived", "Working"].includes(j.status),
      "Calling is unavailable.",
    );
    return res.json(await callCustomer(j));
  }
  if (action === "checkout") {
    let j = job(await read());
    customer(j);
    let ch = charge(j);
    let order = ch.order || (await createOrder(ch)).id;
    order = await mutate((s) => {
      let x = job(s);
      requireThat(charge(x).deposit === ch.deposit, "Bill changed.", 409);
      let k = ch.deposit ? "depositOrder" : "order";
      return (x[k] ||= order);
    });
    return res.json({
      order,
      key: process.env.RAZORPAY_KEY,
      amount: Math.round(ch.total * 100),
      demo,
    });
  }
  if (action === "pay") {
    let j = job(await read());
    customer(j);
    if (j.status === "Paid" && j.receipt === b.payment)
      return res.json({ ok: true });
    if (j.depositPaid && j.depositReceipt === b.payment)
      return res.json({ ok: true });
    let ch = charge(j);
    requireThat(ch.order, "Start checkout first.");
    await verifyPayment(ch, b);
    b.forDeposit = ch.deposit;
  }
  let result = await mutate((s) => {
    let j = job(s);
    switch (action) {
      case "offer":
        role(req, "professional");
        offer(
          s,
          j,
          s.pros.find((p) => p.id === u.id),
          b.at,
        );
        break;
      case "choose":
        customer(j);
        assign(s, j, b.pro);
        break;
      case "decline":
        role(req, "professional");
        requireThat(
          j.status === "Open" && j.recipients.includes(u.id),
          "Unavailable.",
        );
        j.recipients = j.recipients.filter((x) => x !== u.id);
        j.offers = j.offers.filter((x) => x.pro !== u.id);
        if (j.direct) j.status = "Declined";
        break;
      case "cancel":
        customer(j);
        requireThat(
          ["Open", "Confirmed"].includes(j.status),
          "Cancellation requires support after departure.",
        );
        j.status = "Cancelled";
        if (j.depositPaid) j.refund = "Due";
        break;
      case "advance":
        assigned(j);
        requireThat(
          !j.diagnostic || j.depositPaid,
          "Awaiting diagnostic payment.",
        );
        {
          let path = ["Confirmed", "On the way", "Arrived", "Working"];
          requireThat(
            path.includes(j.status) &&
              path[path.indexOf(j.status) + 1] === b.next,
            "Visit status changed.",
            409,
          );
          j.status = b.next;
          if (b.next === "Working") j.started = Date.now();
        }
        break;
      case "quote":
        assigned(j);
        requireThat(
          ["Arrived", "Working"].includes(j.status),
          "Visit is not active.",
        );
        requireThat(
          typeof b.label === "string" &&
            b.label.trim() &&
            b.label.length <= 120 &&
            Number.isInteger(b.amount) &&
            b.amount > 0 &&
            b.amount <= 100000,
          "Enter an item and a valid amount.",
        );
        j.extras.push({
          id: randomUUID(),
          label: b.label.trim(),
          amount: b.amount,
          state: "Pending",
        });
        break;
      case "review":
        customer(j);
        {
          let e = j.extras.find((x) => x.id === b.item);
          requireThat(e?.state === "Pending", "Quote already reviewed.", 409);
          e.state = b.approve ? "Approved" : "Declined";
        }
        break;
      case "bill":
        assigned(j);
        requireThat(
          j.status === "Working" &&
            !j.extras.some((x) => x.state === "Pending"),
          "Complete quote review first.",
        );
        j.minutes = Math.max(1, Math.ceil((Date.now() - j.started) / 60000));
        j.total = total(j, j.minutes);
        j.status = "Billed";
        if (j.depositPaid && j.total === j.deposit)
          finishPayment(j, s, j.depositReceipt);
        break;
      case "pay":
        customer(j);
        if (b.forDeposit) {
          requireThat(
            j.status === "Confirmed" && !j.depositPaid,
            "Deposit already processed.",
            409,
          );
          j.depositPaid = true;
          j.depositReceipt = b.payment;
        } else {
          requireThat(j.status === "Billed", "Bill already closed.", 409);
          finishPayment(j, s, b.payment);
        }
        break;
      case "custody":
        assigned(j);
        requireThat(
          j.mode !== "Home visit" &&
            j.depositPaid &&
            typeof b.note === "string" &&
            b.note.trim().length >= 5,
          "Enter device condition and accessories.",
        );
        j.custody ??= [];
        requireThat(j.custody.length < 2, "Device already returned.");
        j.custody.push({
          step: j.custody.length ? "Returned" : "Received",
          note: b.note.trim().slice(0, 400),
          at: Date.now(),
        });
        break;
      case "issue":
        customer(j);
        requireThat(
          !j.issue &&
            typeof b.reason === "string" &&
            b.reason.trim().length >= 5,
          "Describe the issue.",
        );
        j.issue = { reason: b.reason.trim().slice(0, 400), state: "Open" };
        break;
      case "resolve":
        role(req, "owner");
        requireThat(
          j.issue?.state === "Open" &&
            typeof b.note === "string" &&
            b.note.trim().length >= 5,
          "Enter the resolution.",
        );
        j.issue.state = "Resolved";
        j.issue.note = b.note.trim().slice(0, 400);
        break;
      case "refund":
        role(req, "owner");
        requireThat(
          j.refund === "Due" &&
            typeof b.reference === "string" &&
            b.reference.length >= 4,
          "Enter refund reference.",
        );
        j.refund = "Recorded";
        j.refundReference = b.reference.slice(0, 100);
        break;
      case "settle":
        role(req, "owner");
        requireThat(
          j.payout === "Due" &&
            typeof b.reference === "string" &&
            b.reference.trim().length >= 4,
          "Enter a completed transfer reference.",
        );
        j.payout = "Settled";
        j.transfer = b.reference.trim().slice(0, 100);
        break;
      default:
        requireThat(false, "Unknown action.", 404);
    }
    return { ok: true };
  });
  res.json(result);
});
app.use("/api", (req, res) =>
  res.status(404).json({ error: "Unknown API route." }),
);
const dist = fileURLToPath(new URL("../dist/", import.meta.url));
app.use(express.static(dist));
app.get("/{*path}", (req, res) => res.sendFile(dist + "index.html"));
app.use((e, req, res, next) => {
  if (!e.status) console.error(e.message);
  res
    .status(e.status || 500)
    .json({
      error: e.status ? e.message : "The request could not be completed.",
    });
});
await init();
let port = Number(process.env.PORT || 4300);
app.listen(port, "127.0.0.1", () =>
  console.log(
    "Life Easy running on http://127.0.0.1:" + port + (demo ? " (demo)" : ""),
  ),
);
void deliver();
