import React, { useState } from "react";
import { Clock, LockKeyhole, Phone, MapPin, ArrowRight } from "lucide-react";
import { api, Btn, Empty, Face, Panel, money, time } from "./ui";
export function Jobs({ jobs, open }) {
  return (
    <section className="panel">
      <h2>Bookings</h2>
      {!jobs.length && <Empty>Your bookings will appear here.</Empty>}
      {jobs.map((j) => (
        <button key={j.id} className="row linkrow" onClick={() => open(j.id)}>
          <div>
            <span className="pill">{j.status}</span>
            <h3>{j.task}</h3>
            <small>
              {j.area} · {j.mode}
            </small>
          </div>
          <ArrowRight size={18} />
        </button>
      ))}
    </section>
  );
}
function ServiceSupport({ j, c, own, owner, doAct }) {
  let action = j.issue ? "resolve" : "issue";
  return (
    <Panel title="Booking support">
      {j.custody?.map((x) => (
        <p key={x.step}>
          {x.step} · {time(x.at)} · {x.note}
        </p>
      ))}
      {own &&
        j.mode !== "Home visit" &&
        j.depositPaid &&
        (j.custody?.length || 0) < 2 && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              doAct("custody", { note: e.target.note.value });
            }}
          >
            <label>
              Device condition and accessories
              <input name="note" minLength={5} required />
            </label>
            <Btn light>
              Record device {j.custody?.length ? "return" : "receipt"}
            </Btn>
          </form>
        )}
      {j.issue && (
        <p>
          {j.issue.state} · {j.issue.reason} {j.issue.note}
        </p>
      )}
      {((c && !j.issue) || (owner && j.issue?.state === "Open")) && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            let note = e.target.note.value;
            doAct(action, { note, reason: note });
          }}
        >
          <label>
            {c ? "Report a booking issue" : "Resolution"}
            <input name="note" minLength={5} maxLength={400} required />
          </label>
          <Btn light>{c ? "Submit issue" : "Resolve issue"}</Btn>
        </form>
      )}
      {j.refund && <p>Diagnostic refund · {j.refund}</p>}
      {owner && j.refund === "Due" && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            doAct("refund", { reference: e.target.ref.value });
          }}
        >
          <label>
            Completed refund reference
            <input name="ref" minLength={4} required />
          </label>
          <Btn>Record refund</Btn>
        </form>
      )}
    </Panel>
  );
}
async function pay(j, act) {
  let o = await api("jobs/" + j.id + "/checkout", {});
  if (o.demo) {
    await act("pay", { payment: o.order });
    return;
  }
  if (!window.Razorpay)
    await new Promise((resolve, reject) => {
      let s = document.createElement("script");
      s.src = "https://checkout.razorpay.com/v1/checkout.js";
      s.onload = resolve;
      s.onerror = () => reject(Error("Checkout could not load."));
      document.head.appendChild(s);
    });
  await new Promise((resolve, reject) => {
    let r = new window.Razorpay({
      key: o.key,
      amount: o.amount,
      currency: "INR",
      name: "Life Easy",
      order_id: o.order,
      handler: async (data) => {
        try {
          await act("pay", {
            payment: data.razorpay_payment_id,
            signature: data.razorpay_signature,
          });
          resolve();
        } catch (e) {
          reject(e);
        }
      },
      modal: { ondismiss: resolve },
    });
    r.open();
  });
}
export function Detail({ j, user, pros, run, refresh, demo }) {
  let c = user.role === "customer",
    p = user.role === "professional",
    own = j.assigned === user.id,
    pro = pros.find((x) => x.id === j.assigned),
    me = pros.find((x) => x.id === user.id);
  let [arrival, setArrival] = useState("");
  let [msg, setMsg] = useState("");
  async function act(a, b = {}) {
    let v = await api("jobs/" + j.id + "/" + a, b);
    if (v.message) setMsg(v.message);
    await refresh();
  }
  let doAct = (a, b) => run(() => act(a, b));
  let next = {
    Confirmed: "On the way",
    "On the way": "Arrived",
    Arrived: "Working",
  }[j.status];
  return (
    <>
      <div className="heading">
        <div>
          <span className="eyebrow">
            {j.trade} · {j.mode}
          </span>
          <h1>{j.task}</h1>
          <span className="pill">{j.status}</span>
        </div>
      </div>
      <div className="grid details">
        <Panel title="Visit details">
          {j.deposit > 0 && (
            <div className="offer">
              <b>Diagnostic fee · {money(j.deposit)}</b>
              <p>
                {j.depositPaid
                  ? "Paid and credited towards the final bill."
                  : "Prepaid before the visit and credited towards the final bill."}
              </p>
              {c && j.status === "Confirmed" && !j.depositPaid && (
                <Btn onClick={() => run(() => pay(j, act))}>
                  {demo ? "Simulate diagnostic payment" : "Pay diagnostic fee"}
                </Btn>
              )}
            </div>
          )}
          <p>
            <MapPin size={17} /> {j.area}, Noida
          </p>
          <p>
            <Clock size={17} />{" "}
            {j.slot
              ? time(j.slot)
              : j.now
                ? "As soon as available"
                : time(j.when)}
          </p>
          {j.address && <p>{j.address}</p>}
          {j.photo && (
            <img
              style={{ maxWidth: "100%", maxHeight: 220 }}
              src={j.photo}
              alt="Job photo"
            />
          )}
          {j.note && <p>{j.note}</p>}
          <p>
            <LockKeyhole size={16} /> Customer phone number is private.
          </p>
          {pro && (
            <div className="row">
              <Face p={pro} />
              <div>
                <small>Assigned professional</small>
                <h3>{pro.name}</h3>
              </div>
            </div>
          )}
          {j.price && (
            <dl>
              <div>
                <dt>Hourly labour</dt>
                <dd>{money(j.price.rate)}</dd>
              </div>
              <div>
                <dt>Minimum labour</dt>
                <dd>{money(j.price.minimum)}</dd>
              </div>
              <div>
                <dt>Travel</dt>
                <dd>{money(j.price.travel)}</dd>
              </div>
            </dl>
          )}
          {c && ["Open", "Confirmed"].includes(j.status) && (
            <Btn light onClick={() => doAct("cancel")}>
              Cancel request
            </Btn>
          )}
          {own && next && (!j.diagnostic || j.depositPaid) && (
            <Btn onClick={() => doAct("advance", { next })}>
              Mark {next.toLowerCase()}
            </Btn>
          )}
          {own &&
            ["Confirmed", "On the way", "Arrived", "Working"].includes(
              j.status,
            ) && (
              <Btn light onClick={() => doAct("call")}>
                <Phone size={15} /> Call customer privately
              </Btn>
            )}
          {msg && <p role="status">{msg}</p>}
        </Panel>
        <Panel
          title={
            j.status === "Open"
              ? p
                ? "Respond to request"
                : "Professional responses"
              : ["Billed", "Paid"].includes(j.status)
                ? "Itemised bill"
                : "Service details"
          }
        >
          {j.status === "Open" && (
            <>
              <p>
                Budget {money(j.band[0])}–{money(j.band[1])}/hour
              </p>
              {j.expires && (
                <small>Responses close {time(j.expires)} IST</small>
              )}
              {j.offers.length === 0 && (
                <Empty>
                  {p
                    ? "Send your terms and arrival time."
                    : "Waiting for professionals to respond."}
                </Empty>
              )}
              {j.offers.map((o) => (
                <article className="offer" key={o.pro}>
                  <h3>{o.name}</h3>
                  <strong>{money(o.minimum + o.travel)} minimum visit</strong>
                  <p>
                    {money(o.rate)}/hour · {money(o.travel)} travel
                  </p>
                  {j.diagnostic && (
                    <p>
                      Prepaid diagnosis {money(o.minimum)}, credited towards the
                      final bill.
                    </p>
                  )}
                  <small>Arrives {time(o.at)} IST</small>
                  {c && (
                    <Btn onClick={() => doAct("choose", { pro: o.pro })}>
                      Choose {o.name.split(" ")[0]}
                    </Btn>
                  )}
                </article>
              ))}
              {p && me && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    doAct("offer", {
                      at: arrival
                        ? Date.parse(arrival + "+05:30")
                        : j.now
                          ? Date.now() + 1800000
                          : j.when,
                    });
                  }}
                >
                  <p>
                    Your terms: {money(me.rate)}/hour · Minimum visit{" "}
                    {money(me.minimum + me.travel)}
                  </p>
                  <label>
                    Change arrival time (IST)
                    <input
                      type="datetime-local"
                      value={arrival}
                      onChange={(e) => setArrival(e.target.value)}
                    />
                  </label>
                  <small>
                    Default: {j.now ? "in 30 minutes" : time(j.when)}
                  </small>
                  <Btn>{j.direct ? "Accept direct request" : "Send offer"}</Btn>
                  <Btn type="button" light onClick={() => doAct("decline")}>
                    Decline
                  </Btn>
                </form>
              )}
            </>
          )}
          {j.status !== "Open" && (
            <>
              {j.extras.map((x) => (
                <div className="offer" key={x.id}>
                  <b>
                    {x.label} · {money(x.amount)}
                  </b>
                  <p>{x.state}</p>
                  {c && x.state === "Pending" && (
                    <div className="actions">
                      <Btn
                        onClick={() =>
                          doAct("review", { item: x.id, approve: true })
                        }
                      >
                        Approve
                      </Btn>
                      <Btn
                        light
                        onClick={() =>
                          doAct("review", { item: x.id, approve: false })
                        }
                      >
                        Decline
                      </Btn>
                    </div>
                  )}
                </div>
              ))}
              {own && ["Arrived", "Working"].includes(j.status) && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    let f = e.currentTarget;
                    let d = Object.fromEntries(new FormData(f));
                    run(async () => {
                      await act("quote", {
                        label: d.label,
                        amount: Number(d.amount),
                      });
                      f.reset();
                    });
                  }}
                >
                  <label>
                    Part or repair quote
                    <input name="label" required maxLength={120} />
                  </label>
                  <label>
                    Amount (₹)
                    <input name="amount" type="number" min="1" required />
                  </label>
                  <Btn light>Request approval</Btn>
                </form>
              )}
              {own && j.status === "Working" && (
                <Btn onClick={() => doAct("bill")}>
                  Finish work and issue bill
                </Btn>
              )}
              {j.total != null ? (
                <>
                  <dl>
                    <div>
                      <dt>Labour · {j.minutes} min</dt>
                      <dd>
                        {money(
                          j.total -
                            j.price.travel -
                            j.extras
                              .filter((x) => x.state === "Approved")
                              .reduce((n, x) => n + x.amount, 0),
                        )}
                      </dd>
                    </div>
                    <div>
                      <dt>Travel</dt>
                      <dd>{money(j.price.travel)}</dd>
                    </div>
                    <div className="sum">
                      <dt>Total</dt>
                      <dd>{money(j.total)}</dd>
                    </div>
                  </dl>
                  {j.status === "Paid" ? (
                    <p className="verified">
                      Payment received
                      {!c ? " · Payout " + j.payout + " · Due " + j.due : ""}
                    </p>
                  ) : (
                    c && (
                      <Btn onClick={() => run(() => pay(j, act))}>
                        {demo ? "Simulate payment" : "Pay securely"} ·{" "}
                        {money(j.total - (j.depositPaid ? j.deposit : 0))}
                      </Btn>
                    )
                  )}
                </>
              ) : (
                !j.extras.length && (
                  <Empty>
                    {["Cancelled", "Declined"].includes(j.status)
                      ? "This request is closed."
                      : "Any additional work or parts will appear here for approval."}
                  </Empty>
                )
              )}
            </>
          )}
        </Panel>
      </div>
      <ServiceSupport
        j={j}
        c={c}
        own={own}
        owner={user.role === "owner"}
        doAct={doAct}
      />
    </>
  );
}
