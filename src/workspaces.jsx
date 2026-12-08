import React from "react";
import { Panel, Btn, Empty, api, money } from "./ui";
import { Jobs } from "./jobs";
export function Worker({ p, jobs, open, run, refresh }) {
  return (
    <>
      <span className="over">PROFESSIONAL WORKSPACE</span>
      <h1>My work</h1>
      <div className="grid details">
        <Jobs jobs={jobs} open={open} />
        <Panel title={p.name}>
          <p>
            {p.trade} · {p.approved ? "Approved" : "Verification pending"}
          </p>
          <form
            key={p.id}
            onSubmit={(e) => {
              e.preventDefault();
              let b = Object.fromEntries(new FormData(e.target));
              run(async () => {
                await api("profiles/" + p.id, {
                  ...b,
                  available: !!b.available,
                });
                await refresh();
              });
            }}
          >
            <label className="check">
              <input
                type="checkbox"
                name="available"
                defaultChecked={p.available}
              />{" "}
              Available for requests
            </label>
            {[
              ["rate", "Hourly rate"],
              ["minimum", "Minimum labour"],
              ["travel", "Travel fee"],
            ].map(([k, t]) => (
              <label key={k}>
                {t} (₹)
                <input
                  name={k}
                  type="number"
                  required
                  min={k === "travel" ? 0 : 1}
                  defaultValue={p[k]}
                />
              </label>
            ))}
            <Btn>Save terms</Btn>
          </form>
        </Panel>
      </div>
    </>
  );
}
export function Owner({ state, run, refresh, open }) {
  let { pros, jobs, alerts } = state;
  return (
    <>
      <span className="over">OWNER WORKSPACE · NOIDA</span>
      <h1>Operations</h1>
      <div className="stats">
        {[
          ["Skill reviews", pros.filter((p) => !p.approved).length],
          [
            "Active visits",
            jobs.filter((j) =>
              ["Confirmed", "On the way", "Arrived", "Working"].includes(
                j.status,
              ),
            ).length,
          ],
          ["Payouts due", jobs.filter((j) => j.payout === "Due").length],
        ].map(([k, v]) => (
          <div className="card" key={k}>
            <strong>{v}</strong>
            <span>{k}</span>
          </div>
        ))}
      </div>
      <Panel title="Professional reviews">
        {pros.map((p) => (
          <form
            key={p.id}
            className="reviewrow"
            onSubmit={(e) => {
              e.preventDefault();
              let b = Object.fromEntries(new FormData(e.target));
              run(async () => {
                await api("profiles/" + p.id, {
                  identity: !!b.identity,
                  passed: !!b.passed,
                });
                await refresh();
              });
            }}
          >
            <div>
              <b>{p.name}</b>
              <small>{p.trade}</small>
            </div>
            <label className="check">
              <input
                type="checkbox"
                name="identity"
                defaultChecked={p.identity}
              />{" "}
              Aadhaar verified
            </label>
            <label className="check">
              <input type="checkbox" name="passed" defaultChecked={p.passed} />{" "}
              Trade exam passed
            </label>
            <Btn light>Save review</Btn>
          </form>
        ))}
      </Panel>
      <Panel title="Payout queue">
        {!jobs.some((j) => j.payout) && (
          <Empty>Completed, paid jobs appear here.</Empty>
        )}
        {jobs
          .filter((j) => j.payout)
          .map((j) => (
            <form
              className="reviewrow"
              key={j.id}
              onSubmit={(e) => {
                e.preventDefault();
                let reference = e.target.reference.value;
                run(async () => {
                  await api("jobs/" + j.id + "/settle", { reference });
                  await refresh();
                });
              }}
            >
              <div>
                <b>
                  {pros.find((p) => p.id === j.assigned)?.name} · {money(j.net)}
                </b>
                <small>
                  Due {j.due} · {j.payout}
                </small>
              </div>
              {j.payout === "Due" ? (
                <>
                  <input
                    name="reference"
                    placeholder="Completed transfer reference"
                    required
                    minLength={4}
                  />
                  <Btn>Record settlement</Btn>
                </>
              ) : (
                <small>{j.transfer}</small>
              )}
            </form>
          ))}
      </Panel>
      <Jobs jobs={jobs} open={open} />
      <Panel title="Marketplace settings">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            let f = new FormData(e.target);
            run(async () => {
              let bands = f
                .get("bands")
                .split(",")
                .map((x) => x.trim().split("-").map(Number));
              await api("settings", {
                bands,
                commission: Number(f.get("commission")),
              });
              await refresh();
            });
          }}
        >
          <label>
            Hourly bands (₹)
            <input
              name="bands"
              defaultValue={(state.settings?.bands || [])
                .map((b) => b.join("-"))
                .join(", ")}
              required
            />
          </label>
          <label>
            Labour commission (%)
            <input
              name="commission"
              type="number"
              min="0"
              max="100"
              step="0.1"
              defaultValue={state.settings?.commission || 0}
            />
          </label>
          <Btn>Save marketplace settings</Btn>
        </form>
      </Panel>
      <Panel title="WhatsApp delivery">
        <Btn
          light
          onClick={() =>
            run(async () => {
              await api("notifications/retry", {});
              await refresh();
            })
          }
        >
          Retry failed alerts
        </Btn>
        <p>
          {alerts.filter((a) => a.state === "sent").length} sent ·{" "}
          {alerts.filter((a) => a.state === "simulated").length} simulated ·{" "}
          {alerts.filter((a) => a.state === "failed").length} failed
        </p>
      </Panel>
    </>
  );
}
