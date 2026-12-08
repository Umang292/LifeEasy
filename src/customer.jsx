import React, { useState } from "react";
import {
  MapPin,
  Search,
  ArrowUpRight,
  ShieldCheck,
  Clock,
  ArrowRight,
} from "lucide-react";
import { icons, Btn, Face, ProCard, Panel, Empty, money } from "./ui";
export function Home({ cfg, pros, request, profile, browse }) {
  let [q, setQ] = useState("");
  let listing = cfg.services.filter(
    (x) =>
      x.toLowerCase().includes(q.toLowerCase()) ||
      cfg.tasks[cfg.services.indexOf(x)].some((t) =>
        t.toLowerCase().includes(q.toLowerCase()),
      ),
  );
  return (
    <>
      <section className="hero">
        <div className="heroCopy">
          <span className="eyebrow">
            <MapPin size={15} /> Noida, Uttar Pradesh
          </span>
          <h1>
            What needs
            <br />
            <em>fixing?</em>
          </h1>
          <p>
            Book a skilled local professional for your home or your devices.
          </p>
          <label className="search">
            <Search size={20} />
            <input
              placeholder="Search services or repairs"
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />
          </label>
        </div>
        <div className="heroImage">
          <img src="/media/hero.jpg" alt="Local electrical professional" />
          <span>
            <ShieldCheck size={16} /> Skill-tested professionals
          </span>
        </div>
      </section>
      <div className="heading">
        <div>
          <small className="over">SERVICE DIRECTORY</small>
          <h2>Explore services</h2>
        </div>
      </div>
      <div className="tiles">
        {listing.map((x) => {
          let i = cfg.services.indexOf(x),
            Icon = icons[i];
          return (
            <button key={x} onClick={() => request(x)}>
              <span className={"tileicon c" + i}>
                <Icon size={29} />
              </span>
              <b>{x}</b>
              <ArrowUpRight size={16} />
            </button>
          );
        })}
      </div>
      {!listing.length && (
        <Empty>No matching service. Try “fan” or “laptop”.</Empty>
      )}
      <div className="heading">
        <h2>Local professionals</h2>
        <button className="textbtn" onClick={browse}>
          Browse all <ArrowRight size={16} />
        </button>
      </div>
      <div className="grid">
        {pros
          .filter((p) => p.available && p.approved)
          .slice(0, 2)
          .map((p) => (
            <ProCard key={p.id} p={p} onOpen={profile} />
          ))}
      </div>
    </>
  );
}
export function Profile({ p, request }) {
  return (
    <Panel title="Professional profile">
      <div className="person">
        <Face p={p} />
        <div>
          <span className="over">{p.trade} · Noida</span>
          <h1>{p.name}</h1>
          <span className="verified">
            <ShieldCheck size={16} /> Identity verified · Trade exam passed
          </span>
        </div>
      </div>
      <h3>Visit pricing</h3>
      <dl>
        <div>
          <dt>Minimum labour</dt>
          <dd>{money(p.minimum)}</dd>
        </div>
        <div>
          <dt>Travel fee</dt>
          <dd>{money(p.travel)}</dd>
        </div>
        <div>
          <dt>Hourly rate</dt>
          <dd>{money(p.rate)}/hour</dd>
        </div>
        <div className="sum">
          <dt>Minimum visit total</dt>
          <dd>{money(p.minimum + p.travel)}</dd>
        </div>
      </dl>
      <p>Areas served: {p.areas.join(", ")}</p>
      <Btn disabled={!p.available} onClick={() => request(p.trade, p.id)}>
        {p.available
          ? "Request " + p.name.split(" ")[0]
          : "Currently unavailable"}{" "}
        <ArrowRight size={16} />
      </Btn>
    </Panel>
  );
}
export function Request({ cfg, trade, direct, pros, submit }) {
  let p = pros.find((x) => x.id === direct),
    i = cfg.services.indexOf(trade);
  let [now, setNow] = useState(true);
  let [photo, setPhoto] = useState(null),
    [photoError, setPhotoError] = useState("");
  let [mode, setMode] = useState("Home visit");
  return (
    <Panel title={p ? "Request " + p.name : "Request a professional"}>
      <span className="eyebrow">{trade}</span>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          let b = Object.fromEntries(new FormData(e.target));
          submit({
            ...b,
            when: now ? "now" : b.date + "+05:30",
            trade,
            direct,
            mode,
            photo,
          });
        }}
      >
        <label>
          Task
          <select name="task">
            {cfg.tasks[i].map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
        </label>
        <label>When do you need help?</label>
        <div className="seg">
          {["Now", "Schedule"].map((x, i) => (
            <button
              className={now === !i ? "active" : ""}
              type="button"
              key={x}
              onClick={() => setNow(!i)}
            >
              {x}
            </button>
          ))}
        </div>
        {!now && (
          <label>
            Appointment time in Noida
            <input type="datetime-local" name="date" required />
          </label>
        )}
        <div className="grid">
          <label>
            Locality
            <select name="area">
              {cfg.sectors.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </label>
          <label>
            Hourly budget
            <select
              name="band"
              defaultValue={
                p
                  ? cfg.bands.findIndex(([a, b]) => p.rate >= a && p.rate <= b)
                  : 0
              }
            >
              {cfg.bands.map(([a, b], i) => (
                <option key={a} value={i}>
                  {money(a)}–{money(b)}/hour
                </option>
              ))}
            </select>
          </label>
        </div>
        {["Mobile repair", "Computers"].includes(trade) && (
          <label>
            Service mode
            <select value={mode} onChange={(e) => setMode(e.target.value)}>
              <option>Home visit</option>
              <option>Pickup</option>
              <option>Workshop</option>
            </select>
          </label>
        )}
        <label>
          {mode === "Workshop"
            ? "Locality or preferred workshop area"
            : "Visit or pickup address"}
          <input
            name="address"
            minLength={5}
            maxLength={400}
            required
            placeholder="Building, street and landmark"
          />
        </label>
        <small>Only the assigned professional can see your address.</small>
        <label>
          Optional job photo
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={async (e) => {
              let f = e.target.files[0];
              setPhoto(null);
              setPhotoError("");
              if (!f) return;
              try {
                let img = await createImageBitmap(f);
                let scale = Math.min(1, 640 / Math.max(img.width, img.height));
                let c = document.createElement("canvas");
                c.width = Math.max(1, img.width * scale);
                c.height = Math.max(1, img.height * scale);
                c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
                let data = c.toDataURL("image/jpeg", 0.66);
                img.close();
                if (data.length >= 350000) throw Error();
                setPhoto(data);
              } catch {
                setPhotoError("Try a smaller image.");
              }
            }}
          />
        </label>
        {photoError && <small role="alert">{photoError}</small>}
        <label>
          Job details
          <textarea
            name="note"
            maxLength={600}
            placeholder="Tell us what needs attention."
          />
        </label>
        <Btn>
          {p ? "Send direct request" : "Request responses"}{" "}
          <ArrowRight size={16} />
        </Btn>
      </form>
    </Panel>
  );
}
