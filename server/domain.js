import { randomUUID } from "node:crypto";
export const services = [
  "Electrical",
  "AC service",
  "Refrigeration",
  "Mobile repair",
  "Carpentry",
  "Computers",
];
export const tasks = [
  ["Ceiling fan repair", "Switch installation", "Electrical diagnosis"],
  ["AC maintenance", "AC diagnosis"],
  ["Cooling diagnosis", "Refrigerator maintenance"],
  ["Phone diagnosis", "Screen repair"],
  ["Furniture repair", "Door adjustment"],
  ["Laptop diagnosis", "PC assembly", "Computer setup"],
];
export const sectors = [
  "Sector 62",
  "Sector 63",
  "Sector 61",
  "Sector 58",
  "Sector 18",
];
export const bands = [
  [100, 200],
  [201, 400],
  [401, 800],
];
export function requireThat(condition, message, status = 400) {
  if (!condition) throw Object.assign(new Error(message), { status });
}
function pro(id, name, trade, rate, minimum, travel, photo = "") {
  return {
    id,
    name,
    trade,
    rate,
    minimum,
    travel,
    photo,
    available: true,
    identity: true,
    passed: true,
    approved: true,
    areas: sectors,
  };
}
export function seed() {
  return {
    settings: { bands, commission: 0 },
    pros: [
      pro("ravi", "Ravi Kumar", "Electrical", 100, 150, 30, "ravi"),
      pro("neha", "Neha Verma", "Electrical", 150, 200, 0, "neha"),
      ...[
        "Arjun Singh",
        "Asha Rao",
        "Imran Ali",
        "Deepak Pal",
        "Kiran Shah",
      ].map((n, i) => pro("p" + i, n, services[i + 1], 150, 200, 30)),
      {
        ...pro("dev", "Dev Sharma", "Electrical", 180, 200, 20),
        approved: false,
        passed: false,
      },
    ],
    jobs: [],
    alerts: [],
    holidays: [],
  };
}
export function eligible(p, j) {
  return (
    p.approved &&
    p.identity &&
    p.passed &&
    p.available &&
    p.trade === j.trade &&
    p.areas.includes(j.area) &&
    p.rate >= j.band[0] &&
    p.rate <= j.band[1]
  );
}
export function terms(p) {
  return { rate: p.rate, minimum: p.minimum, travel: p.travel };
}
export function match(s, j) {
  return s.pros.filter(
    (p) => eligible(p, j) && (!j.direct || p.id === j.direct),
  );
}
export function makeJob(s, user, b) {
  let i = services.indexOf(b.trade);
  requireThat(
    i >= 0 && tasks[i].includes(b.task) && sectors.includes(b.area),
    "Choose a supported task and locality.",
  );
  let band = (s.settings?.bands || bands)[Number(b.band) || 0];
  requireThat(band, "Choose a valid budget.");
  let when = b.when === "now" ? Date.now() : Date.parse(b.when);
  requireThat(
    Number.isFinite(when) && when >= Date.now() - 60000,
    "Choose a future appointment.",
  );
  requireThat(
    typeof b.address === "string" &&
      b.address.trim().length >= 5 &&
      b.address.length <= 400,
    "Enter a complete visit or pickup address.",
  );
  requireThat(
    ["Home visit", "Pickup", "Workshop"].includes(b.mode),
    "Choose a service mode.",
  );
  requireThat(
    b.mode === "Home visit" || ["Mobile repair", "Computers"].includes(b.trade),
    "This trade supports home visits.",
  );
  let j = {
    id: randomUUID(),
    customer: user,
    trade: b.trade,
    task: b.task,
    area: b.area,
    address: b.address.trim(),
    band,
    mode: b.mode,
    when,
    now: b.when === "now",
    note: String(b.note || "").slice(0, 600),
    direct: b.direct || null,
    created: Date.now(),
    status: "Open",
    offers: [],
    assigned: null,
    extras: [],
  };
  let recipients = match(s, j);
  requireThat(
    !j.direct || recipients.length,
    "This professional is unavailable at these terms.",
  );
  j.expires = j.now
    ? Date.now() + 30 * 60000
    : Math.min(j.when, Date.now() + 86400000);
  j.commission = s.settings?.commission || 0;
  j.photo = b.photo || null;
  requireThat(
    !j.photo ||
      (typeof j.photo === "string" &&
        j.photo.length < 350000 &&
        /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(j.photo)),
    "Upload a smaller JPEG photo.",
  );
  j.diagnostic = /diagnosis/i.test(j.task) || j.mode !== "Home visit";
  j.recipients = recipients.map((p) => p.id);
  s.jobs.unshift(j);
  for (let p of recipients)
    s.alerts.push({ id: randomUUID(), pro: p.id, job: j.id, state: "queued" });
  return j;
}
export function offer(s, j, p, arrival) {
  requireThat(
    j.status === "Open" &&
      (!j.expires || Date.now() < j.expires) &&
      j.recipients.includes(p.id) &&
      eligible(p, j),
    "Request unavailable.",
    409,
  );
  let at = Number(arrival);
  requireThat(
    Number.isFinite(at) && at >= Date.now() - 60000,
    "Select a future arrival time.",
  );
  let o = { pro: p.id, name: p.name, at, ...terms(p) };
  j.offers = j.offers.filter((x) => x.pro !== p.id);
  j.offers.push(o);
  if (j.direct && (j.now || Math.abs(j.when - at) < 60000)) assign(s, j, p.id);
  return o;
}
export function assign(s, j, id) {
  let o = j.offers.find((x) => x.pro === id);
  requireThat(
    j.status === "Open" && (!j.expires || Date.now() < j.expires) && o,
    "Offer is no longer available.",
    409,
  );
  requireThat(
    !s.jobs.some(
      (x) =>
        x.id !== j.id &&
        x.assigned === id &&
        ["Confirmed", "On the way", "Arrived", "Working"].includes(x.status) &&
        Math.abs(x.slot - o.at) < 3600000,
    ),
    "This appointment overlaps another visit.",
    409,
  );
  j.assigned = id;
  j.price = { rate: o.rate, minimum: o.minimum, travel: o.travel };
  j.slot = o.at;
  j.status = "Confirmed";
  if (j.diagnostic) {
    j.deposit = o.minimum;
    j.depositPaid = false;
  }
}
export function total(j, minutes) {
  return (
    Math.max(j.price.minimum, (Math.ceil(minutes / 15) * j.price.rate) / 4) +
    j.price.travel +
    j.extras
      .filter((x) => x.state === "Approved")
      .reduce((n, x) => n + x.amount, 0)
  );
}
export function dueDate(now, holidays = []) {
  let d = new Date(new Date(now).getTime() + 19800000);
  for (let left = 2; left;) {
    d.setUTCDate(d.getUTCDate() + 1);
    if (
      ![0, 6].includes(d.getUTCDay()) &&
      !holidays.includes(d.toISOString().slice(0, 10))
    )
      left--;
  }
  return d.toISOString().slice(0, 10);
}
export function visible(j, role, id) {
  let r = { ...j };
  if (r.status === "Open" && r.expires <= Date.now()) r.status = "Expired";
  delete r.recipients;
  delete r.customer;
  if (role === "professional") {
    r.offers = r.offers.filter((x) => x.pro === id);
    if (j.assigned !== id) {
      delete r.address;
      delete r.note;
      delete r.photo;
      r.extras = [];
    }
  }
  return r;
}
