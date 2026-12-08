import React from "react";
import {
  PlugZap,
  AirVent,
  Refrigerator,
  Smartphone,
  Hammer,
  Laptop,
  ArrowRight,
  ShieldCheck,
} from "lucide-react";
export const icons = [
  PlugZap,
  AirVent,
  Refrigerator,
  Smartphone,
  Hammer,
  Laptop,
];
export const money = (n) =>
  "₹" + Number(n).toLocaleString("en-IN", { maximumFractionDigits: 2 });
export const time = (n) =>
  new Date(n).toLocaleString("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
  });
export async function api(url, data) {
  let r = await fetch(
    "/api/" + url,
    data === undefined
      ? {}
      : {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(data),
        },
  );
  let v = await r.json();
  if (!r.ok) throw Error(v.error || "Request failed.");
  return v;
}
export function Btn({ children, light, ...props }) {
  return (
    <button className={light ? "button light" : "button"} {...props}>
      {children}
    </button>
  );
}
export function Face({ p }) {
  return p.photo ? (
    <img className="face" src={"/media/" + p.photo + ".jpg"} alt={p.name} />
  ) : (
    <span className="face initials">
      {p.name
        .split(" ")
        .map((w) => w[0])
        .join("")}
    </span>
  );
}
export function ProCard({ p, onOpen }) {
  return (
    <article className="card pro">
      <Face p={p} />
      <div>
        <h3>{p.name}</h3>
        <small>{p.trade} · Noida</small>
        <div className="verified">
          <ShieldCheck size={15} /> Skill exam passed
        </div>
      </div>
      <div className="price">
        <strong>{money(p.minimum + p.travel)}</strong>
        <small>minimum visit</small>
      </div>
      <button
        className="iconbtn"
        aria-label={"View " + p.name}
        onClick={() => onOpen(p)}
      >
        <ArrowRight />
      </button>
    </article>
  );
}
export function Panel({ title, children }) {
  return (
    <section className="panel">
      <h2>{title}</h2>
      {children}
    </section>
  );
}
export function Empty({ children }) {
  return <p className="empty">{children}</p>;
}
