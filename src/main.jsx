import React, { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { Wrench, MapPin, ChevronLeft, UserRound, LogOut } from "lucide-react";
import { api, Btn, Panel, ProCard, Empty } from "./ui";
import { Home, Profile, Request } from "./customer";
import { Detail, Jobs } from "./jobs";
import { Owner, Worker } from "./workspaces";
import "./style.css";
function App() {
  let [cfg, C] = useState(null),
    [state, S] = useState(null),
    [view, V] = useState(location.hash.slice(1) || "home"),
    [error, E] = useState(""),
    [busy, B] = useState(false),
    [filter, F] = useState("");
  function go(v) {
    location.hash = v;
    V(v);
    E("");
    window.scrollTo(0, 0);
  }
  useEffect(() => {
    let f = () => {
      V(location.hash.slice(1) || "home");
      E("");
    };
    window.addEventListener("hashchange", f);
    return () => window.removeEventListener("hashchange", f);
  }, []);
  async function refresh() {
    let s = await api("state");
    S(s);
    let c = await api("config");
    C(c);
  }
  async function login(id, password) {
    await api("login", { id, password });
    await refresh();
    go("home");
  }
  async function run(fn) {
    B(true);
    E("");
    try {
      await fn();
    } catch (e) {
      E(e.message);
    } finally {
      B(false);
    }
  }
  useEffect(() => {
    run(async () => {
      let c = await api("config");
      C(c);
      try {
        await refresh();
      } catch (e) {
        if (c.demo) await login("customer");
      }
    });
  }, []);
  useEffect(() => {
    if (!state) return;
    let active = true;
    let timer = setInterval(async () => {
      try {
        let s = await api("state");
        if (active && s.user.id === state.user.id) S(s);
      } catch {}
    }, 5000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [state?.user.id]);
  let user = state?.user || {},
    pros = state?.pros || [],
    jobs = state?.jobs || [],
    [screen, id, direct] = view.split("/"),
    job = jobs.find((j) => j.id === id);
  let req = (t, d) =>
      go("request/" + encodeURIComponent(t) + (d ? "/" + d : "")),
    profile = (p) => go("profile/" + p.id),
    open = (id) => go("booking/" + id);
  let content;
  if (!cfg) content = <Empty>Loading Life Easy…</Empty>;
  else if (!state)
    content = (
      <Panel title="Sign in">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            let d = Object.fromEntries(new FormData(e.target));
            run(() => login(d.id, d.password));
          }}
        >
          <label>
            Account ID
            <input name="id" required />
          </label>
          <label>
            Password
            <input name="password" type="password" required />
          </label>
          <Btn>Sign in</Btn>
        </form>
      </Panel>
    );
  else if (screen === "booking" && job)
    content = (
      <Detail
        key={id + user.id}
        j={job}
        user={user}
        pros={pros}
        run={run}
        refresh={refresh}
        demo={cfg.demo}
      />
    );
  else if (user.role === "owner")
    content = <Owner state={state} run={run} refresh={refresh} open={open} />;
  else if (user.role === "professional")
    content = (
      <Worker
        key={user.id}
        p={pros.find((p) => p.id === user.id)}
        jobs={jobs}
        open={open}
        run={run}
        refresh={refresh}
      />
    );
  else if (screen === "bookings") content = <Jobs jobs={jobs} open={open} />;
  else if (screen === "directory")
    content = (
      <>
        <span className="over">NOIDA DIRECTORY</span>
        <h1>Find your professional</h1>
        <label>
          Search by name or trade
          <input
            value={filter}
            onChange={(e) => F(e.target.value)}
            placeholder="e.g. Ravi or Computers"
          />
        </label>
        <div className="grid directory">
          {pros
            .filter(
              (p) =>
                p.approved &&
                (p.name + p.trade).toLowerCase().includes(filter.toLowerCase()),
            )
            .map((p) => (
              <ProCard key={p.id} p={p} onOpen={profile} />
            ))}
        </div>
      </>
    );
  else if (screen === "profile" && pros.some((p) => p.id === id))
    content = <Profile p={pros.find((p) => p.id === id)} request={req} />;
  else if (
    screen === "request" &&
    cfg.services.includes(decodeURIComponent(id))
  )
    content = (
      <Request
        key={view}
        cfg={cfg}
        pros={pros}
        trade={decodeURIComponent(id)}
        direct={direct}
        submit={(b) =>
          run(async () => {
            let j = await api("jobs", b);
            await refresh();
            open(j.id);
          })
        }
      />
    );
  else
    content = (
      <Home
        cfg={cfg}
        pros={pros}
        request={req}
        profile={profile}
        browse={() => go("directory")}
      />
    );
  return (
    <>
      <header>
        <div className="nav">
          <button className="brand" onClick={() => go("home")}>
            <span>
              <Wrench size={21} />
            </span>
            Life Easy<i>.</i>
          </button>
          {user.role === "customer" && (
            <nav>
              {[
                ["home", "Explore"],
                ["directory", "Professionals"],
                ["bookings", "My bookings"],
              ].map(([k, t]) => (
                <button
                  key={k}
                  className={screen === k ? "selected" : ""}
                  onClick={() => go(k)}
                >
                  {t}
                </button>
              ))}
            </nav>
          )}
          <span className="location">
            <MapPin size={16} /> Noida
          </span>
        </div>
      </header>
      <main>
        {cfg?.demo && (
          <div className="demobar">
            <span>
              <i /> Local demo
            </span>
            <label>
              <UserRound size={14} />
              <select
                aria-label="Demo workspace"
                value={user.id || "customer"}
                onChange={(e) => run(() => login(e.target.value))}
              >
                {cfg.personas.map((x) => (
                  <option key={x.id} value={x.id}>
                    {x.role === "professional" ? "Professional · " : ""}
                    {x.name}
                  </option>
                ))}
              </select>
            </label>
          </div>
        )}
        {state && !cfg.demo && (
          <button
            className="textbtn"
            onClick={() =>
              run(async () => {
                await api("logout", {});
                S(null);
                go("home");
              })
            }
          >
            <LogOut size={16} /> Sign out
          </button>
        )}
        {error && (
          <div className="error" role="alert">
            {error}
            <button onClick={() => E("")}>Dismiss</button>
          </div>
        )}
        {screen !== "home" && (
          <button className="back" onClick={() => go("home")}>
            <ChevronLeft size={15} /> Workspace
          </button>
        )}
        <fieldset disabled={busy}>{content}</fieldset>
      </main>
      <footer>
        <b>Life Easy.</b> Local services in Noida
      </footer>
    </>
  );
}
createRoot(document.getElementById("root")).render(<App />);
