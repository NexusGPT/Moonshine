// PART=W1,W3,W6,W8,W4,S (default: all).
// The store is answered inside the page (as drive-need-people-identity.mjs does): boot 404, state GET = the scenario, PUTs kept in memory,
// the mode answer (real, CRM not connected; or sample); the people-search run route is answered by this test with invented people (W7);
// every other non-GET /api is answered 503; nothing leaves this computer. Invented data only: the five invented CRM people of
// fixtures/inbox-made-people.json, the three invented needs of fixtures/empty3-store-ideal.json and the invented found people below.
// APP_BASE: the app in sample mode; APP_REAL: the app in real mode. EMPTY_PUB=<folder>: serve that copy of public/ (the red runs).
// SIZES=1440x900,1280x800 (default). Every address carries nopdl=1. Never clicks what sends a message.
import "./lib/env.mjs";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
const here = path.dirname(fileURLToPath(import.meta.url));
const pw = await import("playwright");
const { chromium } = pw.default || pw;
const kill = setTimeout(() => {
  console.log("HARD TIMEOUT");
  process.exit(3);
}, 900000);
let BASE = process.env.APP_BASE || "http://localhost:5269/app/ui/index.html",
  REAL = process.env.APP_REAL || "http://localhost:5270/app/ui/index.html";
const SIZES = (process.env.SIZES || "1440x900,1280x800").split(",").map(s => s.split("x").map(Number));
const PART = new Set((process.env.PART || "W1,W3,W6,W8,W4,N,N9,S").split(",")),
  ONLYN = process.env.ONLYN || "";
const SHOTS = process.env.SHOTS || "";
async function serve(pub, upstream) {
  const up = new URL(upstream),
    TY = {
      ".html": "text/html",
      ".js": "text/javascript",
      ".css": "text/css",
      ".svg": "image/svg+xml",
      ".png": "image/png",
      ".json": "application/json"
    };
  const s = http.createServer((q, r) => {
    const u = new URL(q.url, "http://x");
    if (u.pathname.startsWith("/api/")) {
      const p = http.request(
        { host: up.hostname, port: up.port, path: q.url, method: q.method, headers: q.headers },
        a => {
          r.writeHead(a.statusCode, a.headers);
          a.pipe(r);
        }
      );
      p.on("error", () => {
        r.writeHead(502);
        r.end();
      });
      q.pipe(p);
      return;
    }
    const f = path.join(pub, decodeURIComponent(u.pathname));
    if (!f.startsWith(pub) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) {
      r.writeHead(404);
      return r.end("no");
    }
    r.writeHead(200, {
      "content-type": TY[path.extname(f)] || "application/octet-stream",
      "cache-control": "no-store"
    });
    fs.createReadStream(f).pipe(r);
  });
  await new Promise(ok => s.listen(0, "127.0.0.1", ok));
  return [s, `http://127.0.0.1:${s.address().port}/app/ui/index.html`];
}
const servers = [];
if (process.env.EMPTY_PUB) {
  const pub = path.resolve(process.env.EMPTY_PUB);
  let s;
  [s, BASE] = await serve(pub, BASE);
  servers.push(s);
  [s, REAL] = await serve(pub, REAL);
  servers.push(s);
}
const b = await chromium.launch({ headless: true });
let bad = 0,
  n = 0;
const say = (ok, l, x) => {
  n++;
  if (!ok) bad++;
  console.log((ok ? "OK  " : "BAD ") + l + (x === undefined ? "" : " " + JSON.stringify(x).slice(0, 700)));
};
const ME = { userId: "u-test", email: "invented.reader@example.test" };
/* the run route (W7): a run answered at once with two invented people (gender and birth year given for the first) */
const RUN_PEOPLE = [
  {
    id: "inv-r1",
    name: "Invented Runner One",
    title: "Invented scheduler",
    company: "Invented Rail",
    location: "Leuven, Belgium",
    years: 9,
    languages: ["Dutch"],
    skills: ["Invented skill R"],
    gender: "female",
    birthYear: 1985,
    linkedin: "linkedin.com/in/invented-runner-one"
  },
  {
    id: "inv-r2",
    name: "Invented Runner Two",
    title: "Invented scheduler",
    company: "Invented Rail",
    location: "Leuven, Belgium",
    years: 7,
    languages: ["French"],
    skills: ["Invented skill R"]
  }
];
async function page(o) {
  const [w, h] = o.size || [1440, 900],
    ctx = await b.newContext({ viewport: { width: w, height: h } }),
    pg = await ctx.newPage();
  pg.setDefaultTimeout(6000);
  const P = { pg, ctx, errs: [], puts: {}, putLog: [], runs: [] };
  pg.on("pageerror", e =>
    P.errs.push(
      (
        String(e.message) +
        " @ " +
        String(e.stack || "")
          .split("\n")
          .slice(1, 3)
          .map(x => x.trim().replace(/^.*\/ui\//, ""))
          .join(" < ")
      ).slice(0, 260)
    )
  );
  if (o.ask)
    await pg.addInitScript(() => {
      window.__appPdlAsk = true;
    });
  await pg.route(
    u => !/^(localhost|127\.0\.0\.1)$/.test(new URL(u).hostname),
    r => r.abort()
  );
  await pg.route(
    u => new URL(u).pathname.startsWith("/api/"),
    async r => {
      const q = r.request(),
        p = new URL(q.url()).pathname,
        m = q.method(),
        J = (s, v) => r.fulfill({ status: s, contentType: "application/json", body: JSON.stringify(v) });
      if (p === "/api/v3/boot") return J(404, { error: { code: "not-found" } });
      if (p === "/api/v3/state" && m === "GET") return J(200, { docs: o.docs || {}, at: {}, me: ME });
      if (p.startsWith("/api/v3/state/") && m === "GET") return J(404, { error: { code: "not-found" } });
      if (o.refuse && p.startsWith("/api/v3/state/x.found") && m === "PUT") {
        P.putLog.push("refused:" + decodeURIComponent(p.split("/").pop()));
        return J(413, { error: { code: "too-large", message: "invented refusal" } });
      }
      if (p.startsWith("/api/v3/state/") && m === "PUT") {
        const k = decodeURIComponent(p.split("/").pop());
        try {
          P.puts[k] = JSON.parse(q.postData()).value;
        } catch (e) {
          P.puts[k] = "NOT JSON";
        }
        P.putLog.push(k);
        return J(200, { ok: true, at: "t1" });
      }
      if (p === "/api/v3/crm")
        return J(
          200,
          o.sample
            ? { mode: "sample", available: false, reason: "sample mode" }
            : { mode: "real", available: false, reason: "CRM is not connected" }
        );
      if (p.startsWith("/api/v3/crm/"))
        return J(200, { mode: "real", available: false, reason: "CRM is not connected" });
      if (p === "/api/v3/copy/team") return J(200, { people: [], teams: [], total: 0, at: null });
      if (p === "/api/v3/unipile/accounts") return J(200, { accounts: [] });
      if (p === "/api/v3/outlook/status") return J(200, { connected: false, account: null, since: null });
      if (p === "/api/v3/people-search/run" && m === "POST") {
        P.runs.push(q.postData() || "");
        return J(200, {
          runId: "run-inv-9",
          status: "done",
          progress: { taken: 2, total: 2, done: true, pages: 1 },
          people: RUN_PEOPLE
        });
      }
      if (o.copy && p === "/api/v3/copy/people" && m === "POST")
        return r.continue(); /* a read of the copy of the served invented database (W4: the People page lists its lines with the people of Moonshine) */
      if (m !== "GET" || p.startsWith("/api/v3/ai/") || p.startsWith("/api/v3/people-search"))
        return J(503, { error: { code: "unavailable", message: "not reached in this test" } });
      return r.continue();
    }
  );
  await pg.goto(
    (o.sample ? BASE : REAL) +
      `?view=${o.view || "o01-home"}${o.arg ? "&" + o.arg : ""}&nopdl=1${o.sample ? "&nostore=1" : ""}`,
    { waitUntil: "load" }
  ) /* nostore=1: the page's sample mode */;
  await pg.waitForTimeout(o.wait || 1600);
  return P;
}
const ev = (P, f, a) => P.pg.evaluate(f, a).catch(e => ({ evalErr: String(e.message).slice(0, 200) }));
const flush = async P => {
  await ev(P, () => window.moonshine.AppStore && window.moonshine.AppStore.flush && window.moonshine.AppStore.flush());
  await P.pg.waitForTimeout(400);
};
const tap = async (P, sel, log) => {
  try {
    await P.pg.click(sel, { timeout: 4000 });
  } catch (e) {
    log.push("no " + sel);
  }
  await P.pg.waitForTimeout(450);
};
/* reason-b (R2): an add to a need (or to a sequence of a need) first asks "Why Selected?" (reason.js); answer it with an invented reason when it is open */
const reason = async P => {
  if (await P.pg.$("[data-rs-pop]")) {
    await P.pg.keyboard.type("Invented reason", { delay: 10 });
    await P.pg.keyboard.press("Enter");
    await P.pg.waitForTimeout(450);
    if (await P.pg.$("[data-rs-pop] [data-rs-ok]:not([disabled])")) {
      await P.pg.click("[data-rs-pop] [data-rs-ok]");
      await P.pg.waitForTimeout(450);
    }
  }
};
const toast = P =>
  ev(P, () => {
    const t = document.getElementById("toast");
    return t ? t.textContent.trim() : null;
  });
const shot = async (P, name) => {
  if (SHOTS) {
    fs.mkdirSync(SHOTS, { recursive: true });
    await P.pg.screenshot({ path: path.join(SHOTS, name + ".png") });
  }
};
const FIX = f => JSON.parse(fs.readFileSync(path.join(here, "fixtures", f), "utf8"));
const IDEAL = FIX("empty3-store-ideal.json"),
  PEOPLE0 = FIX("inbox-made-people.json");
const clone = v => JSON.parse(JSON.stringify(v));
/* invented found people, as a search keeps its list lines (screen-searches.js listLine) */
const fp = (k, o) => ({
  id: "pdl-inv-f" + k,
  pdl: true,
  name: "Invented Found " + k,
  short: "Invented F" + k,
  initials: "IF",
  headline: "Invented planner",
  current: "Invented planner at Invented Works",
  location: "Ghent, Belgium",
  linkedin: "https://www.linkedin.com/in/invented-found-" + k,
  years_total: 10 + k,
  positions: [
    { title: "Invented planner", company: "Invented Works", website: "", from: 2014, to: null },
    { title: "Invented assistant", company: "Invented Past Co", from: 2009, to: 2014 }
  ],
  languages: [{ name: "French" }, { name: "Dutch" }],
  skills: ["Invented skill A", "Invented skill B"],
  education: [{ school: "Invented School", degree: "Master" }],
  summary: "Invented summary of a found person.",
  cm: 1,
  ct: 0,
  open_to_work: true,
  score: null,
  computed: false,
  sig: "",
  ...(o || {})
});
const FOUNDS = [1, 2, 3, 4].map(k => fp(k));
const AT = "2026-12-06T09:00:00.000Z",
  OK = { at: AT, by: "Judge" };
/* the store: the ideal store's three needs with nobody (people [], no added, no gone), the five invented CRM people (bo-inv-3 still to review) and the searches:
   1 (need 1) found 4 people, its run done, stored "Running"; 3 (need 1) failed, stored "Running"; 4 (need 1) never run, stored "Running"; 5 (need 1) a CRM search;
   6 no need (found person 5); 7 (need 1) found person 1 again; 8 (need 2) found 5 people, nobody in need 2. */
const store = order => {
  const d = clone(IDEAL);
  const byId = new Map(PEOPLE0.map(p => [p.bo.id, p]));
  d.data.d.people = order.map(id => {
    const p = clone(byId.get(id));
    if (id === "bo-inv-3") {
      p.stage = null;
      p.kept = false;
      delete p.o01st;
    }
    return p;
  });
  delete d["x.inbox"];
  d["x.needs"].d.forEach(x => {
    x.people = [];
    delete x.gone;
    delete x.added;
  });
  d["ui.table"] = { v: 1, d: {} };
  const S = d["x.searches"].d;
  S[1] = {
    ...S[1],
    ok: OK /* a dated search shows its people once its criteria are confirmed (data.js searchOK) */,
    name: "Invented found search",
    state: "Running",
    found: 4,
    pdlPeople: clone(FOUNDS),
    pdl: { n: 4, total: 4 },
    run: { id: "run-inv-1", status: "done", taken: 4, total: 4, running: false, line: "" }
  };
  S.push({
    name: "Invented failed search",
    src: "LinkedIn",
    ic: "linkedin",
    sched: "Once",
    found: 0,
    fresh: 0,
    state: "Running",
    need: 1,
    at: "2026-12-06T10:00:00.000Z",
    ok: OK,
    run: { id: "run-inv-2", status: "failed", taken: 0, total: null, running: false, line: "" },
    pdlMiss: { t: "run", msg: "Invented reason: the vendor refused the request" }
  });
  S.push({
    name: "Invented first search",
    src: "LinkedIn",
    ic: "search",
    sched: "Once",
    found: 0,
    fresh: 0,
    state: "Running",
    need: 1,
    way: "wizard",
    at: "2026-12-06T11:00:00.000Z"
  });
  S.push({
    name: "CRM",
    src: "CRM",
    ic: "database",
    sched: "Once",
    found: 1,
    fresh: 0,
    state: "Done",
    need: 1,
    at: AT,
    ok: OK,
    blines: [{ id: "bo-inv-3", name: "Mirabeth Ounsley" }],
    btotal: 1,
    bpage: 1
  });
  S.push({
    name: "Invented search with no need",
    src: "LinkedIn",
    ic: "linkedin",
    sched: "Once",
    found: 1,
    fresh: 0,
    state: "Done",
    at: AT,
    ok: OK,
    pdlPeople: [fp(5)],
    pdl: { n: 1, total: 1 },
    run: { id: "run-inv-3", status: "done", taken: 1, total: 1, running: false }
  });
  S.push({
    name: "Invented second search",
    src: "LinkedIn",
    ic: "linkedin",
    sched: "Once",
    found: 1,
    fresh: 0,
    state: "Done",
    need: 1,
    at: "2026-12-06T08:00:00.000Z",
    ok: OK,
    pdlPeople: [fp(1)],
    pdl: { n: 1, total: 1 },
    run: { id: "run-inv-4", status: "done", taken: 1, total: 1, running: false }
  });
  S.push({
    name: "Invented search of need C",
    src: "LinkedIn",
    ic: "linkedin",
    sched: "Once",
    found: 5,
    fresh: 0,
    state: "Running",
    need: 2,
    at: "2026-12-06T12:00:00.000Z",
    ok: OK,
    pdlPeople: [6, 7, 8, 9, 10].map(k => fp(k)),
    pdl: { n: 5, total: 5 },
    run: { id: "run-inv-5", status: "done", taken: 5, total: 5, running: false }
  });
  return d;
};
const ORDER = ["bo-inv-1", "bo-inv-2", "bo-inv-3", "bo-inv-4", "bo-inv-5"],
  OTHER = ["bo-inv-4", "bo-inv-1", "bo-inv-5", "bo-inv-3", "bo-inv-2"];
const merge = (docs, P) => {
  const a = clone(docs);
  for (const k of Object.keys(P.puts)) a[k] = clone(P.puts[k]);
  return a;
};
/* the data document in another order, keeping every person line the page saved (found people's marks too) */
const reorder = (docs, order) => {
  const a = clone(docs),
    ps = a.data.d.people,
    key = p => (p.bo && p.bo.id) || p.id;
  a.data.d.people = [
    ...ps.filter(p => !order.includes(key(p))),
    ...order.map(id => ps.find(p => key(p) === id)).filter(Boolean)
  ];
  return a;
};
const FP = o => {
  const ks = Object.keys(o || {}).filter(k => /^x\.found(\.\d+)?$/.test(k));
  return ks.length ? { d: Object.assign({}, ...ks.map(k => (o[k] && o[k].d) || {})) } : null;
};
const who = a => (a && typeof a === "object" ? a.who || (a.id != null ? "id:" + a.id : null) : a);
const addedOf = (docs, i) => (docs["x.needs"] && docs["x.needs"].d[i] && docs["x.needs"].d[i].added) || [];
const placeOf = (P, name) =>
  ev(
    P,
    nm => {
      const r = [...document.querySelectorAll(".o01tb.ppl [data-sr-person]")].find(x => x.textContent.includes(nm));
      return r ? r.dataset.srPerson : null;
    },
    name
  );
const openRow = async (P, name, log) => {
  const pl = await placeOf(P, name);
  if (pl == null) {
    log.push("no row " + name);
    return null;
  }
  try {
    await P.pg.click(`.o01tb.ppl [data-sr-person="${pl}"] .who`, { timeout: 3000 });
  } catch (e) {
    try {
      await P.pg.click(`.o01tb.ppl [data-sr-person="${pl}"]`, { timeout: 3000 });
    } catch (e2) {
      log.push("no click " + name);
    }
  }
  await P.pg.waitForTimeout(450);
  return pl;
};
const srch = (docs, at, size, extra) =>
  page({ docs, size, view: "o01-searches", arg: "state=one&s=" + at, ...(extra || {}) });
/* the need's People tab: the id of each row, ticks, counts, the first row's text per id */
const needTab = async (docs, i, size, tab) => {
  const P = await page({ docs, size });
  const log = [];
  await ev(P, i => window.moonshine.O01NEED.open(i), i);
  await P.pg.waitForTimeout(1200);
  await tap(P, `#view [data-s-tab="${tab || "people"}"]`, log);
  await P.pg.waitForTimeout(500);
  for (
    let k = 0;
    k < 3 && !(await ev(P, t => !!document.querySelector(`#view .o01nt-tabs [data-s-tab="${t}"].on`), tab || "people"));
    k++
  ) {
    log.push("tab again");
    await P.pg.waitForTimeout(700);
    await tap(P, `#view .o01nt-tabs [data-s-tab="${tab || "people"}"]`, log);
  }
  const r = await ev(
    P,
    i => {
      const K = window.moonshine.APP,
        X = window.moonshine.O01X,
        n = X.needs[i],
        idOf = x => {
          const p = K.P[+x];
          return p ? (p.bo && p.bo.id) || p.id : "none";
        };
      const rowsEl = [...document.querySelectorAll("#view .o01tb.ppl [data-t-row]")],
        rows = rowsEl.map(x => idOf(x.dataset.tRow));
      const text = Object.fromEntries(rowsEl.map(x => [idOf(x.dataset.tRow), x.innerText.replace(/\s+/g, " ").trim()]));
      const ticked = [...document.querySelectorAll("#view input[data-t-tick]")]
        .filter(x => x.checked)
        .map(x => idOf(x.dataset.tTick));
      const tn = document.querySelector('#view [data-s-tn="people"]'),
        sb = document.querySelector('.o01cl-k[data-sb-k="people"] b');
      const lines = [...document.querySelectorAll("#view [data-s-sline]")].map(x => ({
        name: (x.querySelector(".tx b") || {}).textContent,
        state: x.dataset.sSstate || null,
        found: (x.querySelector("[data-s-sfound]") || x.querySelector("small.num") || {}).textContent,
        tip: ((x.querySelector(".o01nt-sst") || {}).dataset || {}).tip || null,
        run: !!x.querySelector("[data-s-runnow]"),
        text: x.innerText.replace(/\s+/g, " ").trim()
      }));
      const src = document.querySelector('#view .o01fcs [data-s-step="0"]'),
        fl = document.querySelector("#view [data-s-foundline]");
      return {
        rows,
        text,
        ticked,
        tab: tn ? tn.textContent.trim() : null,
        side: sb ? sb.textContent.trim() : null,
        count: window.moonshine.O01NEED.count(n),
        fig: window.moonshine.O01FIG ? window.moonshine.O01FIG.needCounts(K, n) : null,
        lines,
        sourced: src ? { text: src.innerText.replace(/\s+/g, " ").trim(), tip: src.getAttribute("data-tip") } : null,
        legend: ((document.querySelector("#view .o01fleg") || {}).innerText || "").replace(/\s+/g, " ").trim(),
        tabsSeen: [...document.querySelectorAll("#view [data-s-tab]")]
          .map(
            x =>
              x.dataset.sTab +
              (x.classList.contains("on") ? "*" : "") +
              "@" +
              (x.parentElement.className || "").slice(0, 20)
          )
          .join(","),
        foundLine: fl
          ? {
              text: (fl.innerText || fl.textContent).replace(/\s+/g, " ").trim(),
              btn: !!fl.querySelector("[data-s-opensrch]"),
              shown: !!fl.offsetParent,
              tab: (fl.closest("[data-tp]") || {}).className || ""
            }
          : null,
        empty: ((document.querySelector("#view .o01nt-empty b") || {}).textContent || "").trim()
      };
    },
    i
  );
  return { P, r, log };
};
const has = (L, w) => L.map(who).includes(w);
const W = ["id:pdl-inv-f1", "id:pdl-inv-f2", "id:pdl-inv-f3", "id:pdl-inv-f4", "bo:bo-inv-3"];
const sameSet = (a, b) => Array.isArray(a) && a.length === b.length && b.every(x => a.includes(x));

for (const size of SIZES) {
  const Z = size.join("x");
  let docs = store(ORDER);
  if (PART.has("W1") || PART.has("W3")) {
    /* W1/W2: the panel's "Add to the need" on a found person of a search of need 1 */
    {
      const P = await srch(docs, 1, size);
      const log = [];
      await openRow(P, "Invented F1", log);
      await shot(P, `w1-search-panel-${Z}`);
      await tap(P, "aside.o01sr-pp footer [data-sr-add]", log);
      await reason(P);
      const t = await toast(P);
      await flush(P);
      const F = FP(P.puts) && FP(P.puts).d,
        rec = F && F["pdl-inv-f1"],
        ad = P.puts["x.needs"] ? addedOf(P.puts, 1) : [],
        e = ad.find(a => who(a) === "id:pdl-inv-f1");
      say(
        !!rec &&
          rec.person &&
          rec.person.name === "Invented Found 1" &&
          rec.search === "Invented found search" &&
          !!rec.at &&
          rec.person.positions &&
          rec.person.positions.length === 2 &&
          !("picture" in rec.person) &&
          Object.keys(F).length === 1,
        `W1 ${Z} the panel's Add to the need stores the found person once in x.found (name, roles, the search's name, when)`,
        {
          keys: F ? Object.keys(F) : null,
          rec: rec ? { search: rec.search, at: !!rec.at, by: rec.by, fields: Object.keys(rec.person || {}) } : null,
          log
        }
      );
      say(
        !!e &&
          e.s === 1 &&
          e.status === "Kept" &&
          e.mode === "real" &&
          /added to the need/.test(t || "") &&
          P.errs.length === 0,
        `W2 ${Z} need 1 gets the person in its added by identity (who id:pdl-inv-f1, status Kept, s 1); the message says added to the need`,
        { entry: e || null, added: ad.map(who), toast: t, errs: P.errs }
      );
      /* bulk: tick found people 2 and 3, "Add" for the ticked people */
      for (const nm of ["Invented F2", "Invented F3"]) {
        const pl = await placeOf(P, nm);
        if (pl == null) log.push("no row " + nm);
        else await tap(P, `.o01tb.ppl [data-sr-person="${pl}"] [data-sr-tick]`, log);
      }
      await tap(P, "[data-sr-addsel]", log);
      await reason(P);
      const t2 = await toast(P);
      await flush(P);
      const ad2 = P.puts["x.needs"] ? addedOf(P.puts, 1).map(who) : [];
      say(
        ["id:pdl-inv-f2", "id:pdl-inv-f3"].every(w => ad2.includes(w)) &&
          Object.keys((FP(P.puts) || { d: {} }).d).length === 3 &&
          /2 people added to the need/.test(t2 || ""),
        `W1 ${Z} the ticked people's bulk add: two more found people stored and in need 1`,
        { added: ad2, found: Object.keys((FP(P.puts) || { d: {} }).d), toast: t2, log }
      );
      docs = merge(docs, P);
      await P.ctx.close();
    }
    /* the key s on the open person */
    {
      const P = await srch(docs, 1, size);
      const log = [];
      await openRow(P, "Invented F4", log);
      await P.pg.keyboard.press("s");
      await P.pg.waitForTimeout(500);
      await reason(P);
      const t = await toast(P);
      await flush(P);
      const ad = P.puts["x.needs"] ? addedOf(P.puts, 1).map(who) : [];
      say(
        ad.includes("id:pdl-inv-f4") && /added to the need/.test(t || ""),
        `W1 ${Z} the key s adds the open found person to need 1`,
        { added: ad, toast: t, log }
      );
      docs = merge(docs, P);
      await P.ctx.close();
    }
    /* a CRM person added from the need's CRM search */
    {
      const P = await srch(docs, 5, size);
      const log = [];
      await openRow(P, "Mirabeth Ounsley", log);
      await tap(P, "aside.o01sr-pp footer [data-sr-add]", log);
      await reason(P);
      const t = await toast(P);
      await flush(P);
      const ad = P.puts["x.needs"] ? addedOf(P.puts, 1).map(who) : [];
      say(
        ad.includes("bo:bo-inv-3") && /added to the need/.test(t || ""),
        `W2 ${Z} a CRM person added from a search of need 1 joins the need's added by bo:<CRM id>`,
        { added: ad, toast: t, log }
      );
      docs = merge(docs, P);
      await P.ctx.close();
    }
    /* a search with no need: today's behaviour, the message says Selected */
    {
      const P = await srch(docs, 6, size);
      const log = [];
      await openRow(P, "Invented F5", log);
      await tap(P, "aside.o01sr-pp footer [data-sr-add]", log);
      await reason(P);
      const t = await toast(P);
      await flush(P);
      const F = FP(P.puts) ? Object.keys(FP(P.puts).d) : [],
        anyNeed = P.puts["x.needs"]
          ? P.puts["x.needs"].d.some(x => (x.added || []).some(a => who(a) === "id:pdl-inv-f5"))
          : false;
      say(
        /Selected/.test(t || "") && !/added to the need/.test(t || "") && !F.includes("pdl-inv-f5") && !anyNeed,
        `W2 ${Z} a search with no need: nothing stored for the person, the message says Selected`,
        { toast: t, found: F, anyNeed, log }
      );
      docs = merge(docs, P);
      await P.ctx.close();
    }
    /* W5: after a reload the added person reads "In the need" on its row's panel; another search of need 1 that found person 1 too: In the need, a bulk add stores nothing twice */
    {
      const P = await srch(docs, 1, size);
      const log = [];
      await openRow(P, "Invented F1", log);
      const inn = await ev(
        P,
        () =>
          !!document.querySelector("aside.o01sr-pp footer .o01sr-inn") &&
          !document.querySelector("aside.o01sr-pp footer [data-sr-add]")
      );
      const seg = await ev(P, () =>
        [...document.querySelectorAll("#view [data-sr-seg], #view .o01sr-seg button")]
          .map(x => x.innerText.replace(/\s+/g, " ").trim())
          .join(" | ")
      );
      say(
        inn === true && P.errs.length === 0,
        `W5 ${Z} after a reload an added found person reads "In the need" on its profile`,
        { inn, seg, log, errs: P.errs }
      );
      await P.ctx.close();
    }
    {
      const P = await srch(docs, 7, size);
      const log = [];
      await openRow(P, "Invented F1", log);
      const inn = await ev(P, () => !!document.querySelector("aside.o01sr-pp footer .o01sr-inn"));
      await P.pg.keyboard.press("Escape");
      await P.pg.waitForTimeout(300);
      const pl = await placeOf(P, "Invented F1");
      if (pl != null) await tap(P, `.o01tb.ppl [data-sr-person="${pl}"] [data-sr-tick]`, log);
      await tap(P, "[data-sr-addsel]", log);
      await reason(P);
      const t = await toast(P);
      await flush(P);
      const n1 = P.puts["x.needs"]
          ? addedOf(P.puts, 1).filter(a => who(a) === "id:pdl-inv-f1").length
          : addedOf(docs, 1).filter(a => who(a) === "id:pdl-inv-f1").length,
        fk = FP(P.puts) ? Object.keys(FP(P.puts).d).length : Object.keys((FP(docs) || { d: {} }).d).length;
      say(
        inn === true && n1 === 1 && fk === 4 && /already in the need/.test(t || ""),
        `W5 ${Z} a person already in the need through another search reads In the need and is not added again (one entry, one record)`,
        { inn, entries: n1, foundRecords: fk, toast: t, log }
      );
      docs = merge(docs, P);
      await P.ctx.close();
    }
  }
  if (PART.has("W3")) {
    /* W3: a reload in ANOTHER order: the need's People tab lists the five added people once each, filled from what was found; counts through the one function */
    const D = reorder(docs, OTHER);
    {
      const { P, r, log } = await needTab(D, 1, size);
      await shot(P, `w3-need-people-${Z}`);
      const t1 = r.text["pdl-inv-f1"] || "",
        filled = [
          "Invented planner",
          "Invented Works",
          "Ghent",
          "French",
          "Invented skill A",
          "11",
          "Invented found search"
        ].filter(x => !t1.includes(x));
      say(
        sameSet(r.rows, ["pdl-inv-f1", "pdl-inv-f2", "pdl-inv-f3", "pdl-inv-f4", "bo-inv-3"]) && P.errs.length === 0,
        `W3 ${Z} after a reload in another order, need 1's People tab lists the four found people and the CRM person, each once`,
        { rows: r.rows, log, errs: P.errs }
      );
      say(
        filled.length === 0,
        `W3 ${Z} a found person's row shows its source (the search's name), role, employer, town, years, languages and skills`,
        { missing: filled, row: t1.slice(0, 300) }
      );
      say(
        r.tab === "5" && r.side === "5" && r.count === 5 && Array.isArray(r.fig) && r.fig[0] === 5,
        `W3 ${Z} the tab, the side bar, O01NEED.count and the one function count 5`,
        { tab: r.tab, side: r.side, count: r.count, fig: r.fig }
      );
      await P.ctx.close();
    }
    {
      const figs = {};
      for (const v of ["o01-dash", "o01-home", "o01-team"]) {
        const Q = await page({ docs: D, size, view: v });
        figs[v] = await ev(Q, () => {
          const c =
            window.moonshine.O01FIG &&
            window.moonshine.O01FIG.needCounts(window.moonshine.APP, window.moonshine.O01X.needs[1]);
          return c ? c[0] : null;
        });
        if (Q.errs.length) figs[v + ":errs"] = Q.errs;
        await Q.ctx.close();
      }
      const QN = await page({ docs: D, size, view: "o01-needs" });
      const card = await ev(QN, () => {
        const c = document.querySelector('#view [data-s-need="1"] .o01mfl b');
        return c ? c.textContent.trim() : null;
      });
      await QN.ctx.close();
      say(
        figs["o01-dash"] === 5 && figs["o01-home"] === 5 && figs["o01-team"] === 5 && card === "5",
        `W3 ${Z} the Dashboard, Home and Team figure and the Needs card count the 5`,
        { ...figs, card }
      );
    }
    /* acts on the person: remove found person 2 (tick, Remove), tick found person 3; a reload in the first order keeps both on the same people */
    {
      const { P, log } = await needTab(D, 1, size);
      const idx = id => ev(P, id => window.moonshine.APP.P.findIndex(p => p && p.id === id), id);
      const i2 = await idx("pdl-inv-f2");
      await tap(P, `#view input[data-t-tick="${i2}"]`, log);
      await tap(P, '#view [data-t-menu="rm"]', log);
      await tap(P, "#view [data-t-rmok]", log);
      await flush(P);
      const D2 = merge(D, P);
      await P.ctx.close();
      const { P: P2, log: l2 } = await needTab(D2, 1, size);
      const i3 = await ev(P2, () => window.moonshine.APP.P.findIndex(p => p && p.id === "pdl-inv-f3"));
      await tap(P2, `#view input[data-t-tick="${i3}"]`, l2);
      await tap(P2, '#view [data-s-tab="brief"]', l2);
      await flush(P2);
      const D3 = merge(D2, P2);
      await P2.ctx.close();
      const { P: P3, r } = await needTab(reorder(D3, ORDER), 1, size);
      say(
        !r.rows.includes("pdl-inv-f2") &&
          r.rows.includes("pdl-inv-f1") &&
          sameSet(r.ticked, ["pdl-inv-f3"]) &&
          log.length === 0 &&
          l2.length === 0 &&
          P3.errs.length === 0,
        `W3 ${Z} Remove and tick act on the found person: after a reload in another order the removed one stays out and the tick stays on the same person`,
        { rows: r.rows, ticked: r.ticked, gone: D2["x.needs"].d[1].gone || [], log, l2, errs: P3.errs }
      );
      await P3.ctx.close();
      /* add to a sequence (ticked, the bar's sequence button): the mark is kept on the person's line of "data", which holds no found field (stored once, in x.found) */
      const { P: P4, log: l4 } = await needTab(reorder(D3, ORDER), 1, size);
      const i4 = await ev(P4, () => window.moonshine.APP.P.findIndex(p => p && p.id === "pdl-inv-f4"));
      for (const t of await ev(P4, () =>
        [...document.querySelectorAll("#view input[data-t-tick]")].filter(i => i.checked).map(i => i.dataset.tTick)
      ))
        await tap(P4, `#view input[data-t-tick="${t}"]`, l4);
      await tap(P4, `#view input[data-t-tick="${i4}"]`, l4);
      await tap(P4, "#view [data-s-bseq]", l4);
      await reason(P4);
      await flush(P4);
      const line = P4.puts.data ? P4.puts.data.d.people.find(p => p && p.id === "pdl-inv-f4") : null;
      const D5 = merge(reorder(D3, ORDER), P4);
      await P4.ctx.close();
      const { P: P5, r: r5 } = await needTab(reorder(D5, OTHER), 1, size);
      const seq = await ev(P5, () => {
        const p = window.moonshine.APP.P.find(q => q && q.id === "pdl-inv-f4");
        return p ? { o01seq: p.o01seq || null, name: p.name } : null;
      });
      say(
        !!line &&
          line.xf === 1 &&
          !line.name &&
          !(line.positions || []).length &&
          line.o01seq &&
          line.o01seq["1"] === true &&
          seq &&
          seq.o01seq &&
          seq.o01seq["1"] === true &&
          seq.name === "Invented Found 4" &&
          r5.rows.includes("pdl-inv-f4") &&
          l4.length === 0 &&
          P5.errs.length === 0,
        `W3 ${Z} add to a sequence acts on the found person: its mark is kept on its short line of "data" (no found field there) and is read back after a reload in another order`,
        { line, seq, l4, errs: P5.errs }
      );
      await P5.ctx.close();
    }
  }
  if (PART.has("W6")) {
    /* W6/W7: the need's Searches tab with a done, a failed and a never-run search; a load writes nothing */
    const D = store(ORDER);
    {
      const { P, r, log } = await needTab(D, 1, size, "searches");
      await shot(P, `w6-need-searches-${Z}`);
      await flush(P);
      const L = nm => r.lines.find(x => x.name === nm) || {};
      say(
        L("Invented found search").state === "Done" &&
          /4 found · 0 in the need/.test(L("Invented found search").found || ""),
        `W6 ${Z} a search whose run ended reads Done and "4 found · 0 in the need" (stored state "Running")`,
        L("Invented found search")
      );
      say(
        L("Invented failed search").state === "Failed" && /vendor refused/.test(L("Invented failed search").tip || ""),
        `W6 ${Z} a failed run reads Failed with the run's own reason as a tip`,
        L("Invented failed search")
      );
      say(
        L("Invented first search").state === "Not run yet" && L("Invented first search").run === true,
        `W7 ${Z} a search stored "Running" with no run reads "Not run yet" with a Run now button`,
        L("Invented first search")
      );
      say(
        r.lines.length === 5 &&
          !r.lines.some(x => x.state === "Running" || /\bRunning\b/.test(x.text)) &&
          !P.putLog.includes("x.searches"),
        `W6 ${Z} nothing reads Running and the load writes no search`,
        { states: r.lines.map(x => [x.name, x.state, x.text.slice(-24)]), puts: [...new Set(P.putLog)] }
      );
      await P.ctx.close();
    }
    /* W7 + W6 end of run: Run now opens the search and starts its run; its stored state follows the end of the run */
    {
      const P = await page({ docs: D, size, ask: true });
      const log = [];
      await ev(P, () => window.moonshine.O01NEED.open(1));
      await P.pg.waitForTimeout(1000);
      await tap(P, '#view [data-s-tab="searches"]', log);
      await tap(P, "#view [data-s-runnow]", log);
      await P.pg.waitForTimeout(1500);
      await flush(P);
      const url = P.pg.url();
      const it = P.puts["x.searches"] ? P.puts["x.searches"].d[4] : null;
      say(
        /view=o01-need/.test(url) &&
          /[?&]tab=searches/.test(url) &&
          /[?&]s=\d+/.test(
            url
          ) /* need-search N3: Run now opens the search in the need's tab (was: view=o01-searches) */ &&
          P.runs.length >= 1 &&
          it &&
          it.state === "Done" &&
          it.run &&
          it.run.status === "done" &&
          log.length === 0 &&
          P.errs.length === 0,
        `W7 ${Z} Run now opens the search, starts its run (one run request) and the stored state is Done when the run ends`,
        {
          url: url.replace(/^.*\?/, "?"),
          runs: P.runs.length,
          state: it && it.state,
          run: it && it.run,
          log,
          errs: P.errs
        }
      );
      /* then add the first person of the run: its gender and birth year are kept in its record */
      await openRow(P, "Invented Runner One", log);
      await tap(P, "aside.o01sr-pp footer [data-sr-add]", log);
      await reason(P);
      await flush(P);
      const rec = FP(P.puts) && FP(P.puts).d["pdl-inv-r1"];
      say(
        !!rec &&
          rec.gender === "female" &&
          rec.birthYear === 1985 &&
          !("gender" in rec.person) &&
          !("birthYear" in rec.person),
        `W1 ${Z} the gender and birth year the run gave are kept in the record, not on the person`,
        { rec: rec ? { gender: rec.gender, birthYear: rec.birthYear, keys: Object.keys(rec.person) } : null, log }
      );
      await P.ctx.close();
    }
  }
  if (PART.has("W8")) {
    const D = store(ORDER);
    {
      const { P, r, log: tl } = await needTab(D, 2, size);
      await shot(P, `w8-need-c-${Z}`);
      say(
        !!r.foundLine &&
          /5 people found by 1 search\.\s*Open a search to review them\./.test(r.foundLine.text) &&
          /\bon\b/.test(r.foundLine.tab) &&
          r.foundLine.btn &&
          r.empty !== "No one matches",
        `W8 ${Z} a need with nobody whose search found 5: "5 people found by 1 search. Open a search to review them." with a button`,
        { foundLine: r.foundLine, empty: r.empty, rows: r.rows, errs: P.errs, tabs: r.tabsSeen, log: tl }
      );
      say(
        r.sourced &&
          /^Sourced 5\b|\b5\b/.test(r.sourced.text) &&
          /found by 1 search/.test(r.sourced.tip || "") &&
          /Sample people search \(invented people\) 5/.test(r.legend),
        `W8 ${Z} Sourced reads 5 (found by 1 search), the sample people search 5`,
        { sourced: r.sourced, legend: r.legend }
      );
      await tap(P, "#view [data-s-opensrch]", []);
      await P.pg.waitForTimeout(800);
      const u = P.pg.url();
      say(/view=o01-searches/.test(u) && /s=8/.test(u), `W8 ${Z} the button opens the newest search that found them`, {
        url: u.replace(/^.*\?/, "?")
      });
      await P.ctx.close();
    }
    {
      const { P, r } = await needTab(D, 1, size);
      say(
        r.sourced &&
          /found by 2 searches/.test(r.sourced.tip || "") &&
          r.sourced.text.includes("5") &&
          /CRM 0/.test(r.legend),
        `W8 ${Z} need 1 (nobody added): Sourced = 4 + 1 found by its runs = 5, found by 2 searches; CRM 0`,
        { sourced: r.sourced, legend: r.legend }
      );
      await P.ctx.close();
    }
  }
  if (PART.has("W4")) {
    /* W4: a store with one kept found person (its record in x.found, gender and birth year given) in need 1 */
    const D = store(ORDER),
      rec = fp(1);
    ["pdl", "score", "computed", "sig"].forEach(k => delete rec[k]);
    delete rec.id;
    rec.contact = {
      workEmail: "found1@invented-works.test",
      personalEmails: [],
      emails: [],
      phones: ["+44 7700 900002"],
      mobilePhone: null,
      profiles: []
    };
    D["x.found"] = {
      v: D["x.searches"].v,
      d: {
        "pdl-inv-f1": {
          person: rec,
          gender: "female",
          birthYear: 1980,
          search: "Invented found search",
          at: AT,
          by: "Invented Reader"
        }
      }
    };
    D["x.needs"].d[1].added = [
      {
        who: "id:pdl-inv-f1",
        id: "pdl-inv-f1",
        mode: "real",
        status: "Kept",
        s: 1,
        search: "Invented found search",
        at: AT
      }
    ];
    {
      const P = await page({ docs: D, size, view: "o01-people", wait: 2500, copy: true });
      try {
        await P.pg.fill("[data-t-q]", "Invented F1");
      } catch (e) {
        P.errs.push("no search box");
      }
      await P.pg.waitForTimeout(1800);
      await shot(P, `w4-people-${Z}`);
      const r = await ev(P, () => {
        const row = [...document.querySelectorAll("#view [data-t-row], #view .o01tr")].find(x =>
          /Invented F1\b/.test(x.innerText)
        );
        const p = window.moonshine.APP.P.find(q => q && q.id === "pdl-inv-f1");
        return {
          row: row ? row.innerText.replace(/\s+/g, " ").trim().slice(0, 300) : null,
          seen: row
            ? undefined
            : [...document.querySelectorAll("#view [data-t-row], #view .o01tr")]
                .slice(0, 4)
                .map(x => x.innerText.replace(/\s+/g, " ").trim().slice(0, 80)),
          view: row
            ? undefined
            : ((document.querySelector("#view") || {}).innerText || "").replace(/\s+/g, " ").slice(0, 300),
          onPerson: p ? { gender: "gender" in p, birthYear: "birthYear" in p, birthDate: "birthDate" in p } : null
        };
      });
      const srcCard = await ev(P, () => {
        const c = [...document.querySelectorAll("#view .card, #view section")].find(x =>
          /^Sources/.test((x.innerText || "").trim())
        );
        return c ? c.innerText.replace(/\s+/g, " ").trim() : null;
      });
      say(
        !!r.row &&
          /Invented role B/.test(r.row) &&
          /Sample people search \(invented people\)\s*1(?!\d)/.test(srcCard || "") &&
          P.errs.length === 0,
        `W4 ${Z} the People page lists the kept found person with its need in In needs; the Sources card counts it under the sample people search`,
        { ...r, srcCard, errs: P.errs }
      );
      say(
        !!r.onPerson && !r.onPerson.gender && !r.onPerson.birthYear && !r.onPerson.birthDate,
        `W4 ${Z} gender and birth year are not on the person the rules, filters, sorts and the AI read`,
        r.onPerson
      );
      await P.ctx.close();
    }
    {
      const P0 = await page({ docs: D, size });
      const pi = await ev(P0, () => window.moonshine.APP.P.findIndex(p => p && p.id === "pdl-inv-f1"));
      await P0.ctx.close();
      const P = await page({ docs: D, size, view: "o01-person", arg: "p=" + pi, wait: 2000 });
      await shot(P, `w4-person-${Z}`);
      const r = await ev(P, () => ({
        name: ((document.querySelector("#view .o01pn-who h1") || {}).innerText || "").trim(),
        secs: [...document.querySelectorAll("#view .o01pn-s h3")].map(h =>
          h.childNodes[0] ? h.childNodes[0].textContent.trim() : ""
        ),
        li: !!document.querySelector('#view a[href*="linkedin.com/in/invented-found-1"]'),
        text: (document.querySelector("#view") || {}).innerText || "",
        crmBlock: /Reading the CRM copy|CRM record/.test((document.querySelector("#view") || {}).innerText || "")
      }));
      const need = ["About", "Experience", "Education", "Skills", "Contact"].filter(x => !r.secs.includes(x));
      say(
        pi >= 0 &&
          /Invented Found 1/.test(r.name) &&
          need.length === 0 &&
          r.li &&
          /found1@invented-works\.test/.test(r.text) &&
          /Female/.test(r.text) &&
          /Born in 1980/.test(r.text) &&
          P.errs.length === 0,
        `W4 ${Z} the person page of the found person: About, Experience, Education, Skills, Contact, the LinkedIn link, gender and birth year, no page error`,
        { pi, name: r.name, secs: r.secs, missing: need, li: r.li, errs: P.errs }
      );
      await P.ctx.close();
    }
  }
  if (PART.has("N")) {
    /* N1: a found person's line of "data" with no record stays in every save of "data", byte for byte; shown nowhere */
    {
      const D = store(ORDER),
        zz = {
          id: "pdl-inv-zz",
          pdl: true,
          xf: 1,
          name: null,
          positions: [],
          languages: [],
          skills: [],
          education: [],
          evaluation: [],
          to_check: [],
          o01seq: { "1": true },
          o01st: { "1": 2 }
        };
      D.data.d.people.push(zz);
      D["x.needs"].d[1].added = [{ who: "bo:bo-inv-1", id: "inv-m1", mode: "real", status: "Kept", s: 1 }];
      const { P, r, log } = await needTab(D, 1, size);
      const i1 = await ev(P, () => window.moonshine.APP.P.findIndex(p => p && p.bo && p.bo.id === "bo-inv-1"));
      await tap(P, `#view input[data-t-tick="${i1}"]`, log);
      await tap(P, "#view [data-s-bseq]", log);
      await reason(P);
      await flush(P);
      const line = P.puts.data ? P.puts.data.d.people.find(p => p && p.id === "pdl-inv-zz") : undefined;
      say(
        !!P.puts.data &&
          JSON.stringify(line) === JSON.stringify(zz) &&
          !r.rows.includes("pdl-inv-zz") &&
          r.count === 1 &&
          log.length === 0 &&
          P.errs.length === 0,
        `N1 ${Z} a found line with no record stays in the data save byte for byte, and is shown and counted nowhere`,
        {
          dataPut: !!P.puts.data,
          line: line === undefined ? "absent" : line,
          ids: P.puts.data ? P.puts.data.d.people.map(p => p && p.id).slice(-3) : null,
          rows: r.rows,
          count: r.count,
          log,
          errs: P.errs
        }
      );
      await P.ctx.close();
    }
    /* N2: 100 found people added (two searches of 50, every person ticked): 3 found documents or more, each under the limits; the need holds the 100 */
    {
      const D = store(ORDER),
        S = D["x.searches"].d;
      const many = (a, b) => Array.from({ length: b - a }, (_, j) => fp(100 + a + j));
      S.push({
        name: "Invented many A",
        src: "LinkedIn",
        ic: "linkedin",
        sched: "Once",
        found: 50,
        fresh: 0,
        state: "Done",
        need: 1,
        at: AT,
        ok: OK,
        pdlPeople: many(0, 50),
        pdl: { n: 50, total: 50 },
        run: { id: "run-inv-a", status: "done", taken: 50, total: 50, running: false }
      });
      S.push({
        name: "Invented many B",
        src: "LinkedIn",
        ic: "linkedin",
        sched: "Once",
        found: 50,
        fresh: 0,
        state: "Done",
        need: 1,
        at: AT,
        ok: OK,
        pdlPeople: many(50, 100),
        pdl: { n: 50, total: 50 },
        run: { id: "run-inv-b", status: "done", taken: 50, total: 50, running: false }
      });
      let docs = D;
      const log = [];
      for (const at of [S.length - 2, S.length - 1]) {
        const P = await srch(docs, at, size);
        await tap(P, "[data-sr-tickall]", log);
        await tap(P, "[data-sr-addsel]", log);
        await reason(P);
        await P.pg.waitForTimeout(1500);
        await flush(P);
        docs = merge(docs, P);
        await P.ctx.close();
      }
      const keys = Object.keys(docs).filter(k => /^x\.found\.\d+$/.test(k)),
        sizes = keys.map(k => ({
          k,
          n: Object.keys(docs[k].d).length,
          chars: JSON.stringify(docs[k].d).length,
          body: JSON.stringify({ value: docs[k] }).length
        }));
      const ad = addedOf(docs, 1)
        .map(who)
        .filter(w => /pdl-inv-f1\d\d/.test(w));
      say(
        keys.length >= 3 &&
          sizes.every(x => x.n <= 40 && x.chars < 400000 && x.body < 1000000) &&
          new Set(ad).size === 100 &&
          sizes.reduce((a, x) => a + x.n, 0) === 100 &&
          log.length === 0,
        `N2 ${Z} 100 invented found people make 3 found documents or more, each under 40 records and 400,000 characters; the need holds the 100`,
        { sizes, added: new Set(ad).size, log }
      );
    }
    /* N2: a refused save of the record: the need gets no entry, the person reads not added, one plain message */
    {
      const P = await srch(store(ORDER), 1, size, { refuse: true });
      const log = [];
      await openRow(P, "Invented F1", log);
      await tap(P, "aside.o01sr-pp footer [data-sr-add]", log);
      await reason(P);
      await P.pg.waitForTimeout(4500);
      const t = await toast(P);
      await P.pg.waitForTimeout(800); /* no flush: the refused document stays waiting in the store */
      const mem = await ev(P, () =>
        (window.moonshine.O01X.needs[1].added || []).map(a => (a && typeof a === "object" ? a.who || "id:" + a.id : a))
      );
      const ad = [...(P.puts["x.needs"] ? addedOf(P.puts, 1).map(who) : []), ...(Array.isArray(mem) ? mem : [])],
        btn = await ev(P, () => !!document.querySelector("aside.o01sr-pp footer [data-sr-add]"));
      say(
        !ad.includes("id:pdl-inv-f1") &&
          /Invented F1 could not be saved\. Try again\./.test(t || "") &&
          btn === true &&
          P.putLog.some(k => /^refused:x\.found/.test(k)),
        `N2 ${Z} a refused save of the record leaves the need without the entry, the person reads Add to the need, the message says it could not be saved`,
        { added: ad, toast: t, btn, puts: [...new Set(P.putLog)], log }
      );
      await P.ctx.close();
    }
    /* N3: re-adding a removed found person clears the removal and saves it; after a reload the person shows on the need */
    {
      const D = store(ORDER);
      D["x.found"] = {
        v: D["x.searches"].v,
        d: {
          "pdl-inv-f1": {
            person: (r => {
              ["pdl", "score", "computed", "sig", "id"].forEach(k => delete r[k]);
              return r;
            })(fp(1)),
            search: "Invented found search",
            at: AT,
            by: "Invented Reader"
          }
        }
      };
      D["x.needs"].d[1].added = [{ who: "id:pdl-inv-f1", id: "pdl-inv-f1", mode: "real", status: "Kept", s: 1 }];
      D["x.needs"].d[1].gone = ["id:pdl-inv-f1"];
      const P = await srch(D, 1, size);
      const log = [];
      await openRow(P, "Invented F1", log);
      await tap(P, "aside.o01sr-pp footer [data-sr-add]", log);
      await reason(P);
      await P.pg.waitForTimeout(800);
      await flush(P);
      const st = P.puts["x.needs"]
        ? {
            gone: P.puts["x.needs"].d[1].gone || [],
            n: addedOf(P.puts, 1).filter(a => who(a) === "id:pdl-inv-f1").length
          }
        : null;
      const D2 = merge(D, P);
      await P.ctx.close();
      const { P: P2, r } = await needTab(D2, 1, size);
      say(
        !!st && !st.gone.includes("id:pdl-inv-f1") && st.n === 1 && r.rows.includes("pdl-inv-f1") && log.length === 0,
        `N3 ${Z} re-adding a removed found person clears the removal, saves it, one entry; after a reload it shows on the need`,
        { saved: st, rows: r.rows, log }
      );
      await P2.ctx.close();
    }
    /* N4: a removed CRM person whose entry carries an id reads "Add to the need" on its search */
    {
      const D = store(ORDER);
      D["x.needs"].d[1].added = [{ who: "bo:bo-inv-3", id: "inv-m3", mode: "real", status: "Kept", s: 1 }];
      D["x.needs"].d[1].gone = ["bo:bo-inv-3"];
      const P = await srch(D, 5, size);
      const log = [];
      await openRow(P, "Mirabeth Ounsley", log);
      const f = await ev(P, () => ({
        add: !!document.querySelector("aside.o01sr-pp footer [data-sr-add]"),
        inn: !!document.querySelector("aside.o01sr-pp footer .o01sr-inn")
      }));
      say(
        f.add === true && f.inn === false && log.length === 0,
        `N4 ${Z} a removed CRM person (its entry with an id) reads Add to the need on its search`,
        { ...f, log }
      );
      await P.ctx.close();
    }
    /* N5: the person page's add uses the same add: one entry, the removal cleared, saved; after a reload the person shows */
    {
      const D = store(ORDER);
      D["x.needs"].d[1].added = [{ who: "bo:bo-inv-2", id: "inv-m2", mode: "real", status: "Kept", s: 1 }];
      D["x.needs"].d[1].gone = ["bo:bo-inv-2"];
      const P0 = await page({ docs: D, size });
      const pi = await ev(P0, () => window.moonshine.APP.P.findIndex(p => p && p.bo && p.bo.id === "bo-inv-2"));
      await P0.ctx.close();
      const P = await page({ docs: D, size, view: "o01-person", arg: "p=" + pi });
      const log = [];
      await tap(P, "#view [data-pn-add]", log);
      await tap(P, '[data-pn-to="1"]', log);
      await tap(P, "[data-pn-ok]", log);
      await reason(P);
      await flush(P);
      const st = P.puts["x.needs"]
        ? {
            gone: P.puts["x.needs"].d[1].gone || [],
            n: addedOf(P.puts, 1).filter(a => ["bo:bo-inv-2", "id:inv-m2"].includes(who(a))).length
          }
        : null;
      const D2 = merge(D, P);
      await P.ctx.close();
      const { P: P2, r } = await needTab(D2, 1, size);
      say(
        !!st && st.gone.length === 0 && st.n === 1 && r.rows.includes("bo-inv-2") && log.length === 0,
        `N5 ${Z} the person page's add: one entry, the removal cleared and saved; after a reload the person shows on the need`,
        { saved: st, rows: r.rows, log }
      );
      await P2.ctx.close();
    }
    /* N6: an old stored removal by place (ui.table need.gone [1]) hides nobody in real mode and stays stored as it was */
    {
      const D = store(ORDER);
      D["x.needs"].d[1].added = ["bo-inv-1", "bo-inv-2", "bo-inv-3"].map((b, j) => ({
        who: "bo:" + b,
        id: "inv-m" + (j + 1),
        mode: "real",
        status: "Kept",
        s: 1
      }));
      D["ui.table"] = { v: 1, d: { need: { gone: [1] } } };
      const { P, r, log } = await needTab(D, 1, size);
      const i1 = await ev(P, () => window.moonshine.APP.P.findIndex(p => p && p.bo && p.bo.id === "bo-inv-1"));
      await tap(P, `#view input[data-t-tick="${i1}"]`, log);
      await tap(P, '#view [data-s-tab="brief"]', log);
      await flush(P);
      const g = P.puts["ui.table"] && P.puts["ui.table"].d.need ? P.puts["ui.table"].d.need.gone : "not written";
      say(
        sameSet(r.rows, ["bo-inv-1", "bo-inv-2", "bo-inv-3"]) &&
          (g === "not written" || JSON.stringify(g) === "[1]") &&
          P.errs.length === 0,
        `N6 ${Z} an old stored removal by place hides nobody in real mode; it stays stored as it was`,
        { rows: r.rows, storedGone: g, log, errs: P.errs }
      );
      await P.ctx.close();
    }
    /* N7: the People page names a found person's CRM state "Not in CRM" */
    {
      const D = store(ORDER),
        rec = fp(1);
      ["pdl", "score", "computed", "sig", "id"].forEach(k => delete rec[k]);
      D["x.found"] = {
        v: D["x.searches"].v,
        d: { "pdl-inv-f1": { person: rec, search: "Invented found search", at: AT, by: "Invented Reader" } }
      };
      D["x.needs"].d[1].added = [{ who: "id:pdl-inv-f1", id: "pdl-inv-f1", mode: "real", status: "Kept", s: 1 }];
      const P = await page({ docs: D, size, view: "o01-people", wait: 2500, copy: true });
      try {
        await P.pg.fill("[data-t-q]", "Invented F1");
      } catch (e) {
        P.errs.push("no search box");
      }
      await P.pg.waitForTimeout(1800);
      const row = await ev(P, () => {
        const x = [...document.querySelectorAll("#view .o01tr")].find(r => /Invented F1\b/.test(r.innerText));
        return x ? x.innerText.replace(/\s+/g, " ").trim().slice(0, 200) : null;
      });
      say(
        !!row && /Not in the CRM/.test(row) && !/Selected/.test(row) && P.errs.length === 0,
        `N7 ${Z} the People page's CRM state of a found person reads Not in the CRM`,
        { row, errs: P.errs }
      );
      await P.ctx.close();
    }
  }
  if (PART.has("N9")) {
    /* N9a: a set-aside line (no record) and the same person added again from a search: one line for the id in "data",
       one person, one row with its name, the earlier mark kept */
    const rec1 = () => {
      const r = fp(1);
      ["pdl", "score", "computed", "sig", "id"].forEach(k => delete r[k]);
      return r;
    };
    {
      const D = store(ORDER);
      D.data.d.people.push({ id: "pdl-inv-f1", pdl: true, xf: 1, o01st: { "1": 3 } });
      D["x.needs"].d[1].added = [{ who: "bo:bo-inv-1", id: "inv-m1", mode: "real", status: "Kept", s: 1 }];
      const P = await srch(D, 1, size);
      const log = [];
      await openRow(P, "Invented F1", log);
      await tap(P, "aside.o01sr-pp footer [data-sr-add]", log);
      await reason(P);
      await P.pg.waitForTimeout(800);
      await flush(P);
      const D2 = merge(D, P),
        e1 = P.errs.slice();
      await P.ctx.close();
      const { P: P2, log: l2 } = await needTab(D2, 1, size);
      const i1 = await ev(P2, () => window.moonshine.APP.P.findIndex(p => p && p.bo && p.bo.id === "bo-inv-1"));
      await tap(P2, `#view input[data-t-tick="${i1}"]`, l2);
      await tap(P2, "#view [data-s-bseq]", l2);
      await reason(P2);
      await flush(P2);
      const lines = (P2.puts.data ? P2.puts.data.d.people : []).filter(p => p && p.id === "pdl-inv-f1");
      const D3 = merge(D2, P2);
      await P2.ctx.close();
      const { P: P3, r } = await needTab(D3, 1, size);
      const n1 = (r.rows || []).filter(x => x === "pdl-inv-f1").length,
        pers = await ev(P3, () =>
          window.moonshine.APP.P.filter(p => p && p.id === "pdl-inv-f1").map(p => ({
            name: p.name,
            o01st: p.o01st || null
          }))
        );
      say(
        lines.length === 1 &&
          lines[0].o01st &&
          lines[0].o01st["1"] === 3 &&
          n1 === 1 &&
          /Invented F1/.test((r.text || {})["pdl-inv-f1"] || "") &&
          Array.isArray(pers) &&
          pers.length === 1 &&
          log.length === 0 &&
          l2.length === 0 &&
          P3.errs.length === 0,
        `N9 ${Z} a set-aside line and the same person added again: one line for the id in data with the earlier mark, one person, one row with its name`,
        {
          lines: lines.length,
          mark: lines[0] && lines[0].o01st,
          rows: n1,
          persons: pers,
          evalErr: r.evalErr,
          e1,
          log,
          l2,
          errs: P3.errs
        }
      );
      await P3.ctx.close();
    }
    /* N9b: a store that already holds two lines for one id (with a record): one person with both marks, the load writes nothing; the next save holds one line */
    {
      const D = store(ORDER);
      D["x.found.0"] = {
        v: D["x.searches"].v,
        d: { "pdl-inv-f1": { person: rec1(), search: "Invented found search", at: AT, by: "Invented Reader" } }
      };
      D.data.d.people.push(
        { id: "pdl-inv-f1", pdl: true, xf: 1, o01st: { "1": 2 } },
        { id: "pdl-inv-f1", pdl: true, xf: 1, o01seq: { "1": true } }
      );
      D["x.needs"].d[1].added = [
        { who: "id:pdl-inv-f1", id: "pdl-inv-f1", mode: "real", status: "Kept", s: 1 },
        { who: "bo:bo-inv-1", id: "inv-m1", mode: "real", status: "Kept", s: 1 }
      ];
      const { P, r, log } = await needTab(D, 1, size);
      await flush(P);
      const loadPuts = P.putLog.filter(k => k === "data" || /^x\.found/.test(k));
      const pers = await ev(P, () =>
        window.moonshine.APP.P.filter(p => p && p.id === "pdl-inv-f1").map(p => ({
          name: p.name,
          o01st: p.o01st || null,
          o01seq: p.o01seq || null
        }))
      );
      const i1 = await ev(P, () => window.moonshine.APP.P.findIndex(p => p && p.bo && p.bo.id === "bo-inv-1"));
      await tap(P, `#view input[data-t-tick="${i1}"]`, log);
      await tap(P, "#view [data-s-bseq]", log);
      await reason(P);
      await flush(P);
      const lines = (P.puts.data ? P.puts.data.d.people : []).filter(p => p && p.id === "pdl-inv-f1");
      say(
        loadPuts.length === 0 &&
          (r.rows || []).filter(x => x === "pdl-inv-f1").length === 1 &&
          Array.isArray(pers) &&
          pers.length === 1 &&
          pers[0].name === "Invented Found 1" &&
          pers[0].o01st &&
          pers[0].o01st["1"] === 2 &&
          pers[0].o01seq &&
          pers[0].o01seq["1"] === true &&
          lines.length === 1 &&
          log.length === 0 &&
          P.errs.length === 0,
        `N9 ${Z} two stored lines of one id give one person with both marks, the load writes nothing, the next save holds one line`,
        { loadPuts, rows: r.rows, evalErr: r.evalErr, persons: pers, lines: lines.length, log, errs: P.errs }
      );
      await P.ctx.close();
    }
    /* N10: a run with no count of its own never shows the stored found; a run with a total shows the total */
    {
      const D = store(ORDER),
        S = D["x.searches"].d;
      S[1].run = { id: "run-inv-1", status: "done", running: false };
      S[1].found = 9;
      S.push({
        name: "Invented total search",
        src: "LinkedIn",
        ic: "linkedin",
        sched: "Once",
        found: 6,
        fresh: 0,
        state: "Done",
        need: 1,
        at: AT,
        ok: OK,
        run: { id: "run-inv-t", status: "done", total: 7, running: false }
      });
      const { P, r } = await needTab(D, 1, size, "searches");
      const L = nm => ((r.lines || []).find(x => x.name === nm) || {}).found || "";
      say(
        /^0 found · 0 in the need/.test(L("Invented found search")) &&
          /^7 found · 0 in the need/.test(L("Invented total search")),
        `N10 ${Z} a run with no count shows what the search brought (0), not its stored 9; a run with a total shows 7, not its stored 6`,
        { a: L("Invented found search"), b: L("Invented total search") }
      );
      await P.ctx.close();
    }
    /* N11: the People page with its Source column switched on: a found person reads the people search's name and "search" */
    {
      const D = store(ORDER);
      D["x.found"] = {
        v: D["x.searches"].v,
        d: { "pdl-inv-f1": { person: rec1(), search: "Invented found search", at: AT, by: "Invented Reader" } }
      };
      D["x.needs"].d[1].added = [{ who: "id:pdl-inv-f1", id: "pdl-inv-f1", mode: "real", status: "Kept", s: 1 }];
      const P = await page({ docs: D, size, view: "o01-people", wait: 2500, copy: true });
      const log = [];
      try {
        await P.pg.fill("[data-t-q]", "Invented F1");
      } catch (e) {
        log.push("no search box");
      }
      await P.pg.waitForTimeout(1500);
      await tap(P, '#view [data-t-menu="cols"]', log);
      const on = await ev(P, () => {
        const c = document.querySelector('[data-t-col="src"]');
        return c ? (c.matches("input") ? c.checked : !!c.querySelector("input:checked")) : null;
      });
      if (on === false) await tap(P, '[data-t-col="src"]', log);
      await P.pg.keyboard.press("Escape");
      await P.pg.waitForTimeout(600);
      const row = await ev(P, () => {
        const x = [...document.querySelectorAll("#view .o01tr")].find(r => /Invented F1\b/.test(r.innerText));
        return x ? x.innerText.replace(/\s+/g, " ").trim().slice(0, 260) : null;
      });
      await shot(P, `n11-people-source-${Z}`);
      say(
        !!row && /Sample people search \(invented people\) search/.test(row) && on !== null && P.errs.length === 0,
        `N11 ${Z} the People page with its Source column on: the found person reads the sample people search`,
        { on, row, log, errs: P.errs }
      );
      await P.ctx.close();
    }
  }
  if (PART.has("S")) {
    /* sample mode as today: need 0 lists the sample's ten people; an add on the sample search screen stores no found person */
    const P = await page({ sample: true, docs: {}, size });
    const log = [];
    await ev(P, () => window.moonshine.O01NEED.open(0));
    await P.pg.waitForTimeout(1000);
    await tap(P, '#view [data-s-tab="people"]', log);
    const r = await ev(P, () => {
      const K = window.moonshine.APP,
        n = window.moonshine.O01X.needs[0];
      const tn = document.querySelector('#view [data-s-tn="people"]');
      return {
        real: window.moonshine.O01X.real,
        rows: document.querySelectorAll("#view .o01tb.ppl [data-t-row]").length,
        tab: tn ? tn.textContent.trim() : null,
        count: window.moonshine.O01NEED.count(n)
      };
    });
    say(
      r.real === false && r.rows === 10 && r.tab === "10" && r.count === 10 && P.errs.length === 0,
      `S ${Z} sample mode: need 0 lists the sample's ten people, tab and count 10`,
      { ...r, log, errs: P.errs }
    );
    await P.ctx.close();
    const Q = await page({ sample: true, docs: {}, size, view: "o01-searches", arg: "state=one" });
    const l2 = [];
    const pls = await ev(Q, () =>
      [...document.querySelectorAll(".o01tb.ppl [data-sr-person]")].slice(0, 8).map(r => r.dataset.srPerson)
    );
    for (const pl of Array.isArray(pls) ? pls : []) {
      await tap(Q, `.o01tb.ppl [data-sr-person="${pl}"] .who`, l2);
      if (await ev(Q, () => !!document.querySelector("aside.o01sr-pp footer [data-sr-add]"))) {
        await tap(Q, "aside.o01sr-pp footer [data-sr-add]", l2);
        await reason(Q);
        break;
      }
    }
    const t = await toast(Q);
    await flush(Q);
    say(
      /added to the need/.test(t || "") && !Q.putLog.includes("x.found") && Q.errs.length === 0,
      `S ${Z} sample mode: Add to the need on the search screen says added to the need and stores no found person`,
      {
        toast: String(t || "").replace(/^.*(?= added to the need)/, "<the person's name>"),
        puts: [...new Set(Q.putLog)],
        l2,
        errs: Q.errs
      }
    );
    await Q.ctx.close();
  }
}
clearTimeout(kill);
await b.close();
servers.forEach(s => s.close());
console.log(`RESULT: ${n - bad} of ${n} steps OK; ${bad} bad`);
process.exit(bad ? 1 : 0);
