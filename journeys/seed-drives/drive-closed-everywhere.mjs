// Contract lines K1 to K5 of
// data, stored as the Needs page stores them (n.state "closed", n.closed { outcome, label, note, day, at, by, was }). The words a closed need must
// read are taken from the Needs page itself (its Closed tab), never typed here (K4). Sample and real mode, 1440x900 and 1280x800 (K5).
// Two fronts: APP_BASE (sample, default http://localhost:5256) and APP_REAL (real, default http://localhost:5257). Every /api route is answered
// by this test from memory; a request to a host that is not localhost is aborted and counted. Invented needs and clients only. Every address
// carries nopdl=1. OUT=<folder> writes one picture of each screen. SIZES, MODES narrow a run.
import "./lib/env.mjs";
import fs from "node:fs";
import path from "node:path";
const SAMPLE = process.env.APP_BASE || "http://localhost:5256/app/ui/index.html",
  REALB = process.env.APP_REAL || "http://localhost:5257/app/ui/index.html";
const OUT = process.env.OUT || "";
if (OUT) fs.mkdirSync(OUT, { recursive: true });
const SIZES = (process.env.SIZES || "1440x900,1280x800").split(",").map(s => s.split("x").map(Number)),
  MODES = (process.env.MODES || "sample,real").split(",");
const pw = await import("playwright");
const { chromium } = pw.default || pw;
const kill = setTimeout(() => {
  console.log("HARD TIMEOUT");
  process.exit(3);
}, 420000);
const b = await chromium.launch({ headless: true });
let bad = 0,
  n = 0;
const say = (ok, l, x) => {
  n++;
  if (!ok) bad++;
  console.log(
    (ok ? "OK  " : "BAD ") +
      String(n).padStart(3) +
      " " +
      l +
      (x === undefined ? "" : " " + JSON.stringify(x).slice(0, 500))
  );
};
const BASEN = {
  clientTeam: "Invented team",
  closes: "11 December",
  col: "",
  contacted: 2,
  domain: "",
  found: 9,
  g: 0,
  interview: 0,
  kept: 4,
  last_run: "today 07:00",
  mine: true,
  new: 0,
  own: [],
  replied: 1,
  state: "running",
  submitted: 0,
  team: "",
  tone: "soft",
  week: 0,
  started: true
};
const C1 = "Invented Client One",
  C2 = "Invented Client Two";
/* the closed record, as screen-need.js closeNeeds stores it (need-close HANDOFF, "The stored shape of a closed need") */
const CLOSED = (outcome, label, day) => ({
  state: "closed",
  closed: { outcome, label, note: "", day, at: day + "T10:00:00.000Z", by: "Signed-in person", was: "running" }
});
/* a copy record for the invented client, in the mode of the run (the page runs with its store, so its copy reads go through the routes this test answers): one client, no CRM need, so every need of Moonshine for it is a need "made in Moonshine" */
const RECORD = name => ({
  mode: "real",
  available: true,
  syncedAt: "2026-12-07T07:00:00.000Z",
  client: {
    id: "company:990001",
    crmNumber: "990001",
    name,
    state: { code: 1, label: "Client" },
    town: "",
    country: "",
    sector: "",
    domain: "",
    owner: null,
    lastContact: null
  },
  contacts: [],
  teams: [],
  needs: [],
  proposals: { total: 0, rows: [] },
  placed: [],
  activity: { total: 0, rows: [] }
});
async function world(mode, w, h) {
  const p = await b.newPage({ viewport: { width: w, height: h } });
  p.setDefaultTimeout(6000);
  const W = { p, mode, base: mode === "real" ? REALB : SAMPLE, errs: [], outside: [], other: [], db: {} };
  p.on("pageerror", e => W.errs.push(String(e.message).slice(0, 200)));
  await p.route(
    u => !/^(localhost|127\.0\.0\.1)$/.test(new URL(u).hostname),
    r => {
      W.outside.push(new URL(r.request().url()).hostname);
      r.abort();
    }
  );
  await p.route(
    u => new URL(u).pathname.startsWith("/api/"),
    async r => {
      const q = r.request(),
        U = new URL(q.url()),
        pa = U.pathname,
        J = (c, v) => r.fulfill({ status: c, contentType: "application/json", body: JSON.stringify(v) });
      if (pa === "/api/v3/crm")
        return mode === "real"
          ? J(200, { mode: "real", available: false, reason: "no CRM in this test" })
          : J(404, { error: { code: "not-found", message: "sample mode in this test" } });
      if (/crm/i.test(pa)) return J(503, { error: { code: "unavailable", message: "no CRM in this test" } });
      if (pa === "/api/v3/boot")
        return J(404, { error: { code: "not-found", message: "the store of this test answers on the state route" } });
      if (pa === "/api/v3/state" && q.method() === "GET") {
        const ks = Object.keys(W.db);
        return J(200, {
          docs: Object.fromEntries(ks.map(k => [k, W.db[k]])),
          at: Object.fromEntries(ks.map(k => [k, "t0"])),
          me: { userId: "u-test", email: "person3@example.test" }
        });
      }
      if (pa.startsWith("/api/v3/state/")) {
        const k = decodeURIComponent(pa.slice("/api/v3/state/".length));
        if (q.method() === "PUT") {
          try {
            W.db[k] = JSON.parse(q.postData() || "{}").value;
          } catch (e) {
            /* not JSON */
          }
          return J(200, { ok: true, key: k, at: "t1" });
        }
        return W.db[k]
          ? J(200, { key: k, value: W.db[k], at: "t0" })
          : J(404, { error: { code: "not-found", message: "no document" } });
      }
      if (pa === "/api/v3/copy/requests") return J(200, { mode, available: true, requests: [], total: 0 });
      if (pa === "/api/v3/copy/client") {
        const nm = U.searchParams.get("name") || "";
        return nm === C1
          ? J(200, { ...RECORD(C1), mode })
          : J(200, { mode, available: false, reason: "The copy does not hold this record" });
      }
      W.other.push(q.method() + " " + pa);
      return J(404, { error: { code: "not-found", message: "not answered in this test" } });
    }
  );
  await p.goto(W.base + "?view=o01-home&nopdl=1&chrome=0", { waitUntil: "load" });
  await p.waitForTimeout(1200);
  /* the client of the needs: the invented client the copy above answers, in both modes */
  W.client = C1;
  const day = await p.evaluate(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  });
  const mine = [
    { need: "Invented Need Alpha", client: W.client },
    { need: "Invented Need Beta", client: W.client, ...CLOSED("us", "Filled by us", day) },
    { need: "Invented Need Gamma", client: W.client, ...CLOSED("cancelled", "Cancelled by the client", day) },
    { need: "Invented Need Delta", client: C2, ...CLOSED("other", "Filled by someone else", day) }
  ];
  await p.evaluate(
    async ns => {
      const X = window.moonshine.O01X;
      ns.forEach(x => X.needs.push({ ...x, i: X.needs.length }));
      X.save("needs");
      if (window.moonshine.AppStore && window.moonshine.AppStore.flush) await window.moonshine.AppStore.flush();
    },
    mine.map(x => ({ ...BASEN, ...x }))
  );
  return W;
}
const go = async (W, q) => {
  await W.p.goto(W.base + `?${q}&nopdl=1&chrome=0`, { waitUntil: "load" });
  await W.p.waitForTimeout(1400);
};
const shot = async (W, f) => {
  if (OUT)
    await W.p.screenshot({
      path: path.join(OUT, `${W.mode}-${W.p.viewportSize().width}x${W.p.viewportSize().height}-${f}.png`)
    });
};
async function blk(name, f) {
  try {
    await f();
  } catch (e) {
    say(false, name + ": the block stopped", String(e).split("\n")[0].slice(0, 220));
  }
}
const CLOSEDN = ["Invented Need Beta", "Invented Need Gamma", "Invented Need Delta"];
const viewText = p => p.evaluate(() => (document.querySelector("#view") || document.body).innerText);
const num = s => {
  const m = /-?\d+/.exec(String(s || "").replace(/\s/g, ""));
  return m ? +m[0] : null;
};

for (const mode of MODES)
  for (const [w, h] of SIZES) {
    const Z = `${mode} ${w}x${h}`,
      W = await world(mode, w, h),
      p = W.p;
    say(!!W.client, `${Z} setup: a client for the needs is found`);
    /* the truth, read on the Needs page (K4: the page that owns the rule): its Open and Closed tab counts and the pill each closed need wears */
    const T = {};
    await blk(`${Z} the Needs page`, async () => {
      await go(W, "view=o01-needs");
      await p.click('[data-s-view="cards"]').catch(() => {});
      await p.waitForTimeout(300);
      const tabs = await p.evaluate(() =>
        Object.fromEntries(
          [...document.querySelectorAll("#view .o01tl .tabs .tab")].map(t => [
            t.dataset.sTab,
            +((t.querySelector(".cnt") || {}).innerText || -1)
          ])
        )
      );
      T.open = tabs.open;
      T.closed = tabs.closed;
      T.paused = await p.evaluate(() => window.moonshine.O01X.needs.filter(n => n.state === "paused").length);
      await p.click('[data-s-tab="closed"]');
      await p.waitForTimeout(500);
      T.pill = {};
      for (const nm of CLOSEDN)
        T.pill[nm] = await p.evaluate(nm => {
          const c = [...document.querySelectorAll("#view article.o01nc")].find(
            a => (a.querySelector(".tt b") || {}).innerText === nm
          );
          const x = c && c.querySelector("header .pill");
          return x ? x.innerText.trim() : null;
        }, nm);
      say(
        T.closed >= 3 &&
          Object.values(T.pill).every(v => /^(Filled by us|Lost|Cancelled|Closed) · \d+ \w{3}$/.test(v || "")),
        `${Z} Needs page: the closed needs are under Closed with their outcome and day`,
        { open: T.open, closed: T.closed, pill: T.pill }
      );
    });
    /* K1: the Dashboard */
    await blk(`${Z} K1 Dashboard`, async () => {
      await go(W, "view=o01-dash");
      const r = await p.evaluate(() => {
        const s = document.querySelector("#view .t-states");
        if (!s) return null;
        const v = sel => {
          const e = s.querySelector(sel);
          return e ? e.innerText : null;
        };
        return {
          open: v(".o01ds-bg"),
          closed: v(".o01ds-cl"),
          run: [...s.querySelectorAll('[data-s-a="run"]')].map(e => e.innerText),
          paused: [...s.querySelectorAll('[data-s-a="paused"]')].map(e => e.innerText)
        };
      });
      say(
        !!r && num(r.open) === T.open,
        `${Z} K1 Dashboard: the open figure of Needs by state equals the Needs page's Open tab`,
        { dash: r && r.open, needsPage: T.open }
      );
      say(
        !!r && num(r.closed) === T.closed,
        `${Z} K1 Dashboard: the closed figure equals the Needs page's Closed tab`,
        { dash: r && r.closed, needsPage: T.closed }
      );
      const runN = r && r.run.length ? num(r.run[r.run.length - 1]) : null;
      say(
        runN === T.open - T.paused,
        `${Z} K1 Dashboard: the running figure counts open needs that are not paused, never a closed need`,
        { dash: r && r.run, want: T.open - T.paused }
      );
      const txt = await viewText(p),
        seen = CLOSEDN.filter(nm => txt.includes(nm));
      say(!seen.length, `${Z} K1 Dashboard: no closed need is named on the Dashboard`, { seen });
      const hm = await p.evaluate(() => {
        const e = document.querySelector("#view .t-funnel .o01ds-hm");
        return e ? e.innerText : null;
      });
      say(num(hm) === T.open, `${Z} K1 Dashboard: the team funnel counts the open needs`, {
        dash: hm,
        needsPage: T.open
      });
      await shot(W, "1-dashboard");
    });
    /* K2: Home */
    await blk(`${Z} K2 Home`, async () => {
      await go(W, "view=o01-home");
      const k = await p.evaluate(() => {
        const a = [...document.querySelectorAll("#view .o01kp")].find(x => /Open needs/.test(x.innerText));
        return a
          ? { v: (a.querySelector(".tx b") || {}).innerText, sub: (a.querySelector("em") || {}).innerText }
          : null;
      });
      say(!!k && num(k.v) === T.open, `${Z} K2 Home: the Open needs figure equals the Needs page's Open tab`, {
        home: k,
        needsPage: T.open
      });
      say(!!k && num(k.sub) === T.open - T.paused, `${Z} K2 Home: "searching" under it counts open needs only`, {
        home: k && k.sub,
        want: T.open - T.paused
      });
      const rc = await p.evaluate(() => {
        const c = [...document.querySelectorAll("#view .o01card")].find(x =>
          /Recent needs/.test((x.querySelector("h3") || {}).innerText || "")
        );
        return c ? (c.querySelector(".cntb") || {}).innerText : null;
      });
      say(
        rc != null && num(String(rc).split(" of ").pop()) === T.open,
        `${Z} K2 Home: Recent needs counts the open needs`,
        { home: rc, needsPage: T.open }
      );
      const txt = await viewText(p),
        seen = CLOSEDN.filter(nm => txt.includes(nm));
      say(!seen.length, `${Z} K2 Home: no closed need is listed on Home`, { seen });
      say(
        txt.includes("Invented Need Alpha") || T.open > 4,
        `${Z} K2 Home: the open invented need is listed (or more than four open needs come first)`,
        { open: T.open }
      );
      await shot(W, "2-home");
    });
    /* K3: the client page, its Needs tab (client-tabs.js) */
    await blk(`${Z} K3 client page, Needs tab`, async () => {
      await go(W, `view=o01-client&client=${encodeURIComponent(W.client)}&tab=needs`);
      await p
        .waitForFunction(
          () => {
            const s = document.querySelector("#view .scr.v-o01-client");
            return !!s && !s.querySelector(".o01cl2-load");
          },
          null,
          { timeout: 6000 }
        )
        .catch(() => {});
      await p.waitForTimeout(400);
      const r = await p.evaluate(
        names => {
          const rowOf = nm =>
            [...document.querySelectorAll("#view .o01cl2t-need")].find(x => x.dataset.o01cl2tNeed === nm);
          const cardOf = x => {
            const c = x && x.closest("[data-o01cl2t-card]");
            return c ? c.dataset.o01cl2tCard : null;
          };
          const head = k => {
            const c = document.querySelector(`#view [data-o01cl2t-card="${k}"]`);
            if (!c) return null;
            const e = c.querySelector(".cntb, .cnt, header .num");
            return e ? e.innerText : null;
          };
          const out = {
            openHead: head("open"),
            openRows: document.querySelectorAll('#view [data-o01cl2t-card="open"] .o01cl2t-need').length,
            pastHead: head("past"),
            pastRows: document.querySelectorAll('#view [data-o01cl2t-card="past"] .o01cl2t-need').length,
            rows: {}
          };
          names.forEach(nm => {
            const x = rowOf(nm);
            out.rows[nm] = x
              ? { card: cardOf(x), pill: [...x.querySelectorAll(".pill")].map(e => e.innerText.trim()).join("|") }
              : null;
          });
          out.archived = /Archived/.test(document.querySelector("#view").innerText);
          return out;
        },
        ["Invented Need Alpha", "Invented Need Beta", "Invented Need Gamma"]
      );
      for (const nm of ["Invented Need Beta", "Invented Need Gamma"]) {
        say(
          !!r.rows[nm] && r.rows[nm].pill === T.pill[nm],
          `${Z} K3 client Needs tab: ${nm} reads the Needs page's words`,
          { client: r.rows[nm], needsPage: T.pill[nm] }
        );
        say(
          !!r.rows[nm] && r.rows[nm].card === "past",
          `${Z} K3 client Needs tab: ${nm} is among the past needs`,
          r.rows[nm]
        );
      }
      say(
        !!r.rows["Invented Need Alpha"] && r.rows["Invented Need Alpha"].card === "open",
        `${Z} K3 client Needs tab: the open need stays among the open needs`,
        r.rows["Invented Need Alpha"]
      );
      say(
        (r.openHead == null ? 0 : num(r.openHead)) === r.openRows &&
          (r.pastHead == null ? 0 : num(r.pastHead)) === r.pastRows,
        `${Z} K3 client Needs tab: each card's count is its rows`,
        r
      );
      say(!r.archived, `${Z} K3 client Needs tab: no "Archived" word`, { archived: r.archived });
      await shot(W, "3-client-needs");
    });
    /* K3: the client page of a client the copy does not hold: the card "Needs of Moonshine" (screen-client.js) */
    await blk(`${Z} K3 client page, Needs of Moonshine`, async () => {
      await go(W, `view=o01-client&client=${encodeURIComponent(C2)}`);
      await p.waitForTimeout(600);
      const r = await p.evaluate(() => {
        const c =
          document.querySelector('#view [data-cl2-card="appneeds"]') ||
          [...document.querySelectorAll("#view section.card")].find(x => /Needs of Moonshine/.test(x.innerText));
        if (!c) return null;
        const row = [...c.querySelectorAll("[data-cl2-appneed]")].find(x =>
          x.innerText.includes("Invented Need Delta")
        );
        return {
          pill: row ? [...row.querySelectorAll(".pill")].map(e => e.innerText.trim()).join("|") : null,
          archived: /Archived/.test(document.querySelector("#view").innerText)
        };
      });
      say(
        !!r && r.pill === T.pill["Invented Need Delta"],
        `${Z} K3 client page Needs of Moonshine: the closed need reads the Needs page's words`,
        { client: r, needsPage: T.pill["Invented Need Delta"] }
      );
      say(!!r && !r.archived, `${Z} K3 client page Needs of Moonshine: no "Archived" word`, r);
      await shot(W, "4-client-app");
    });
    say(!W.errs.length, `${Z} no page error`, W.errs.slice(0, 3));
    say(!W.outside.length, `${Z} no call to an outside host`, W.outside.slice(0, 3));
    console.log(`INFO ${Z} routes answered 404 by this test: ${JSON.stringify([...new Set(W.other)].slice(0, 8))}`);
    await p.close();
  }
console.log("RESULT " + (bad ? `${bad} of ${n} steps BAD` : `all ${n} steps OK`));
clearTimeout(kill);
await b.close();
process.exit(bad ? 1 : 0);
