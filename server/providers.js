import { createHmac, timingSafeEqual } from "node:crypto";
import { requireThat } from "./domain.js";
export const demo =
  process.env.NODE_ENV !== "production" && process.env.DEMO_MODE !== "false";
export const accounts = JSON.parse(process.env.ACCOUNTS_JSON || "[]");
function phone(id) {
  const value = accounts.find((a) => a.id === id)?.phone;
  requireThat(
    /^\+[1-9]\d{7,14}$/.test(value),
    "A verified contact is required for this action.",
    503,
  );
  return value;
}
async function twilio(path, data) {
  let { TWILIO_SID: s, TWILIO_TOKEN: t } = process.env;
  requireThat(s && t, "Messaging provider is not configured.", 503);
  let r = await fetch(
    "https://api.twilio.com/2010-04-01/Accounts/" +
      encodeURIComponent(s) +
      "/" +
      path +
      ".json",
    {
      method: "POST",
      headers: {
        Authorization: "Basic " + Buffer.from(s + ":" + t).toString("base64"),
      },
      body: new URLSearchParams(data),
      signal: AbortSignal.timeout(12000),
    },
  );
  requireThat(
    r.ok,
    "Communication provider could not accept this request.",
    502,
  );
  return (await r.json()).sid;
}
export async function notifyProfessional(a, j) {
  if (demo) return "demo";
  return twilio("Messages", {
    From: process.env.WHATSAPP_FROM,
    To: "whatsapp:" + phone(a.pro),
    ContentSid: process.env.WHATSAPP_TEMPLATE,
    ContentVariables: JSON.stringify({ 1: j.task, 2: j.area, 3: j.id }),
  });
}
export async function callCustomer(j) {
  if (demo)
    return {
      message: "Demo masked call recorded. No telephone call was placed.",
    };
  let from = process.env.CALLER_ID;
  requireThat(
    /^\+[1-9]\d{7,14}$/.test(from),
    "Configure the platform caller ID.",
    503,
  );
  await twilio("Calls", {
    From: from,
    To: phone(j.assigned),
    Twiml:
      '<Response><Dial callerId="' +
      from +
      '"><Number>' +
      phone(j.customer) +
      "</Number></Dial></Response>",
  });
  return { message: "Answer your phone to connect privately." };
}
async function razor(path, options = {}) {
  let { RAZORPAY_KEY: k, RAZORPAY_SECRET: s } = process.env;
  requireThat(k && s, "Payments are not configured.", 503);
  let res = await fetch("https://api.razorpay.com/v1/" + path, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      Authorization: "Basic " + Buffer.from(k + ":" + s).toString("base64"),
    },
    signal: AbortSignal.timeout(12000),
  });
  requireThat(res.ok, "Payment provider unavailable.", 502);
  return res.json();
}
export async function createOrder(j) {
  if (demo) return { id: "demo_" + j.id };
  return razor("orders", {
    method: "POST",
    body: JSON.stringify({
      amount: Math.round(j.total * 100),
      currency: "INR",
      receipt: j.id,
    }),
  });
}
export async function verifyPayment(j, b) {
  if (demo) {
    requireThat(b.payment === "demo_" + j.id, "Invalid demo receipt.");
    return;
  }
  let sig = createHmac("sha256", process.env.RAZORPAY_SECRET)
    .update(j.order + "|" + b.payment)
    .digest("hex");
  requireThat(
    typeof b.signature === "string" &&
      b.signature.length === 64 &&
      timingSafeEqual(Buffer.from(sig), Buffer.from(b.signature, "ascii")),
    "Payment signature mismatch.",
  );
  let p = await razor("payments/" + encodeURIComponent(b.payment));
  requireThat(
    p.status === "captured" &&
      p.currency === "INR" &&
      p.order_id === j.order &&
      p.amount === Math.round(j.total * 100),
    "Payment has not been captured for this bill.",
    409,
  );
}
