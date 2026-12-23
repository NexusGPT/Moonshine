// screen with nothing in there (as for the first demo). Can you help me design them ? Ideally have a nice icon and a button to start from existing
// APP_BASE: the app in sample mode. APP_REAL: the app in real mode over an invented database. Every address carries nopdl=1.
// This test fakes, per page: the start read and the store (GET /api/v3/boot answers 404, GET /api/v3/state the scenario's store, PUTs
// are kept in memory), the mode answer (real, CRM not connected: no live CRM route is ever reached), and, where a state
// must be empty or must fail, the copy's open requests (POST /api/v3/copy/requests). Other /api calls (the copy of CRM: a client) go to
// the local server of APP_REAL. Every request that leaves this computer is aborted.
// EMPTY_PUB=<folder>: serve that copy of public/ (with /api passed to the servers above), used to see the steps red on commit 6090c79.
// SIZES=1440x900 (default; SIZES=1440x900,1280x800 for both). OUT=<folder> writes the captures there.
import "./lib/env.mjs";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
const pw = await import("playwright");
const { chromium } = pw.default || pw;
const kill = setTimeout(() => {
  console.log("HARD TIMEOUT");
  process.exit(3);
}, 420000);
const OUT = process.env.OUT || "";
if (OUT) fs.mkdirSync(OUT, { recursive: true });
let BASE = process.env.APP_BASE || "http://localhost:5218/app/ui/index.html",
  REAL = process.env.APP_REAL || "http://localhost:5207/app/ui/index.html";
const servers = [];
/* EMPTY_PUB: this test serves the folder itself and passes /api to the origin of the app it stands for */
async function serve(pub, upstream) {
  const up = new URL(upstream),
    TY = {
      ".html": "text/html",
      ".js": "text/javascript",
      ".css": "text/css",
      ".svg": "image/svg+xml",
      ".png": "image/png",
      ".json": "application/json",
      ".woff2": "font/woff2"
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
  servers.push(s);
  return `http://127.0.0.1:${s.address().port}/app/ui/index.html`;
}
if (process.env.EMPTY_PUB) {
  const pub = path.resolve(process.env.EMPTY_PUB);
  BASE = await serve(pub, BASE);
  REAL = await serve(pub, REAL);
}
/* the names of the app's first three ready sequences, read from screen-sequences.ts (READY) */
const READY3 = [
  ...fs
    .readFileSync(
      path.join(path.dirname(new URL(import.meta.url).pathname), "../../public/app/ui/screen-sequences.ts"),
      "utf8"
    )
    .matchAll(/\{ id: "r\d", name: "([^"]+)"/g)
]
  .slice(0, 3)
  .map(m => m[1]);
/* a name may be a template that reads the e-mail word of the services file (window.moonshine.APPSERVICE.emailHead): the page's own value fills it in the check */
const READY = [
  ...fs
    .readFileSync(
      path.join(path.dirname(new URL(import.meta.url).pathname), "../../public/app/ui/screen-sequences.ts"),
      "utf8"
    )
    .matchAll(/\{ id: "r\d", name: ["`]([^"`]+)["`]/g)
].map(m => m[1]);
const readyOn = P =>
  ev(
    P,
    R => R.map(n => n.replace("${window.moonshine.APPSERVICE.emailHead}", window.moonshine.APPSERVICE.emailHead)),
    READY
  );
const SWOFF = process.env.HIDE === "off";
const SIZES = (process.env.SIZES || "1440x900").split(",").map(s => s.split("x").map(Number));
const b = await chromium.launch({ headless: true });
let bad = 0,
  n = 0;
const say = (ok, l, x) => {
  n++;
  if (!ok) bad++;
  console.log((ok ? "OK  " : "BAD ") + l + (x === undefined ? "" : " " + JSON.stringify(x).slice(0, 500)));
};
const ME = { userId: "u-test", email: "noa.vermeer@example.test" };
/* the copy's three newest open requests (invented) */
const REQS = [
  ["opportunity:9101", "Senior project manager, IT migration", "Invented Client Northline", "2026-12-03"],
  ["opportunity:9102", "Process engineer, laboratories", "Invented Client Helmway", "2026-12-01"],
  ["opportunity:9103", "Financial controller, junior", "Invented Client Frescora", "2026-11-28"]
].map(([id, title, c, received]) => ({
  id,
  reference: "INV",
  title,
  client: { id: "company:" + id.slice(-3), crmNumber: id.slice(-3), name: c },
  state: { code: 5, label: "Open" },
  open: true,
  team: "No team stated",
  place: "Invented place",
  received,
  answerDue: null
}));
const q0 = r => r.request().postData();
/* the copy's 12 open requests and 3 clients for the popups (invented); 4 of the requests are managed by the signed-in person (m1) */
const CL3 = [
  ["company:701", "Invented Client Northline"],
  ["company:702", "Invented Client Helmway"],
  ["company:703", "Invented Client Frescora"]
];
const CLIENTS = CL3.map(([id, name]) => ({ id, name, town: "Invented town" }));
const REQ12 = [
  "Senior project manager, IT migration",
  "Process engineer, laboratories",
  "Financial controller, junior",
  "Tender lead, public works",
  "Site safety advisor",
  "Data engineer, energy",
  "Planner, rail works",
  "Quality lead, plant",
  "Buyer, construction",
  "Legal counsel, contracts",
  "Network engineer, grid",
  "Cost controller, sites"
].map((t, i) => ({
  id: "opportunity:93" + String(i).padStart(2, "0"),
  reference: "INV",
  title: t,
  client: { id: CL3[i % 3][0], crmNumber: "70" + (i % 3), name: CL3[i % 3][1] },
  state: { code: 5, label: "Open" },
  open: true,
  team: "No team stated",
  place: "Invented place",
  received: "2026-11-" + String(28 - i).padStart(2, "0"),
  answerDue: null,
  manager: { id: i % 3 === 0 ? "m1" : "m9", name: "Invented manager" }
}));
async function page(o) {
  const [w, h] = o.size || [1440, 900],
    ctx = await b.newContext({
      viewport: { width: w, height: h },
      reducedMotion: o.still ? "reduce" : "no-preference"
    }),
    pg = await ctx.newPage();
  pg.setDefaultTimeout(6000);
  const P = { pg, ctx, errs: [], puts: {}, outside: [], asked: [], other: [] };
  pg.on("pageerror", e => P.errs.push(String(e.message).slice(0, 200)));
  pg.on("request", r => {
    const u = new URL(r.url());
    if (!/^(localhost|127\.0\.0\.1)$/.test(u.hostname) && !/^(data|blob):/.test(r.url())) P.outside.push(r.url());
  });
  await pg.route(
    u => !/^(localhost|127\.0\.0\.1)$/.test(new URL(u).hostname),
    r => r.abort()
  );
  if (SWOFF)
    await pg.route(
      u => new URL(u).pathname.endsWith("/app/ui/data.ts"),
      async r => {
        const res = await r.fetch(),
          t = await res.text();
        if (!t.includes("const HIDE_SAMPLE = true;")) P.errs.push("the switch line is not in data.ts");
        return r.fulfill({
          status: 200,
          contentType: "text/javascript",
          body: t.replace("const HIDE_SAMPLE = true;", "const HIDE_SAMPLE = false;")
        });
      }
    );
  if (o.real)
    await pg.route(
      u => new URL(u).pathname.startsWith("/api/"),
      async r => {
        const q = r.request(),
          p = new URL(q.url()).pathname,
          m = q.method(),
          J = (s, v) => r.fulfill({ status: s, contentType: "application/json", body: JSON.stringify(v) });
        if (p === "/api/v3/boot") return J(404, { error: { code: "not-found" } });
        if (p === "/api/v3/state" && m === "GET") return J(200, { docs: o.docs || {}, at: {}, me: ME });
        if (p.startsWith("/api/v3/state/") && m === "GET")
          return J(404, { error: { code: "not-found", message: "no document under this key" } });
        if (p.startsWith("/api/v3/state/") && m === "PUT") {
          try {
            P.puts[decodeURIComponent(p.split("/").pop())] = JSON.parse(q.postData()).value;
          } catch (e) {
            /* not JSON */
          }
          return J(200, { ok: true, at: "t1" });
        }
        if (p === "/api/v3/crm") return J(200, { mode: "real", available: false, reason: "CRM is not connected" });
        if (p.startsWith("/api/v3/crm/"))
          return J(200, { mode: "real", available: false, reason: "CRM is not connected" });
        if (p === "/api/v3/copy/team")
          return J(
            200,
            o.me
              ? {
                  people: [
                    {
                      id: "m1",
                      firstName: "Noa",
                      lastName: "Vermeer",
                      role: "member",
                      managerId: null,
                      team: null,
                      me: true
                    }
                  ],
                  teams: [],
                  total: 1,
                  at: null
                }
              : { people: [], teams: [], total: 0, at: null }
          );
        if (p === "/api/v3/copy/clients" && o.rq) {
          const q = String(JSON.parse(q0(r) || "{}").q || "").toLowerCase();
          return J(200, {
            mode: "real",
            available: true,
            total: 3,
            offset: 0,
            limit: 8,
            clients: CLIENTS.filter(c => !q || c.name.toLowerCase().includes(q))
          });
        }
        if (p === "/api/v3/outlook/status") return J(200, { connected: false, account: null, since: null });
        if (p === "/api/v3/copy/requests" && o.rq && o.rq !== "none" && o.rq !== "fail") {
          const bd = JSON.parse(q0(r) || "{}");
          if (bd.limit !== 3) {
            const qq = String(bd.q || "").toLowerCase();
            P.asked.push(bd);
            let L = REQ12.filter(
              x =>
                (!bd.client || x.client.id === bd.client) &&
                (!qq || (x.title + " " + x.client.name).toLowerCase().includes(qq))
            );
            return J(200, {
              mode: "real",
              available: true,
              total: L.length,
              offset: 0,
              limit: bd.limit,
              requests: L.slice(0, bd.limit || 20)
            });
          }
        }
        if (p === "/api/v3/copy/requests" && o.rq) {
          if (o.rq === "fail") return J(500, { error: { code: "boom", message: "the copy failed" } });
          return J(200, {
            mode: "real",
            available: true,
            total: o.rq === "none" ? 0 : 12,
            offset: 0,
            limit: 3,
            requests: o.rq === "none" ? [] : REQS
          });
        }
        if (p.startsWith("/api/v3/ai/") || p.startsWith("/api/v3/people-search")) P.other.push(p);
        if (p.startsWith("/api/v3/ai/") || p.startsWith("/api/v3/people-search"))
          return J(503, { error: { code: "unavailable", message: "not reached in this test" } });
        return r.continue();
      }
    );
  await pg.goto(
    (o.real ? REAL : BASE) + `?view=${o.view}${o.arg ? "&" + o.arg : ""}&nopdl=1${o.real ? "" : "&nostore=1"}`,
    { waitUntil: "load" }
  );
  await pg.waitForTimeout(o.wait || 1300);
  return P;
}
/* a click on a control the old screen does not have must fail its step, not stop the run */
/* a read on a page the old code left (or broke) fails its step, not the run */
const ev = (P, f, a) =>
  P.pg.evaluate(f, a).catch(e => ({ err: String(e.message).slice(0, 120), an: [], b: [], rows: [] }));
const tap = (P, sel) => P.pg.click(sel, { timeout: 2500 }).catch(() => {});
const text = P => P.pg.evaluate(() => document.body.innerText || "");
const shot = async (P, name) => {
  if (OUT) await P.pg.screenshot({ path: path.join(OUT, name + ".png") });
};
const close = P => P.ctx.close();

/* ---- the invented names of the sample data, read from the sample page (people, companies, needs, clients, members) ---- */
const S0 = await page({ view: "o01-home" });
const NAMES = await S0.pg.evaluate(() => {
  const K = window.moonshine.APP,
    D = window.moonshine.DATA || {},
    T = window.moonshine.TEAM || {},
    out = new Map(),
    add = (v, k) => {
      const s = String(v || "").trim();
      if (s.length >= 4 && !out.has(s)) out.set(s, k);
    };
  (D.people || []).forEach(p => {
    add(p.name, "person");
    const c = (p.positions || [])[0];
    if (c) add(c.company, "company");
  });
  (K && K.NEEDS ? K.NEEDS() : []).forEach(n => {
    add(n.need, "need");
    add(n.client, "client");
    (n.own || []).forEach(o => add(o.n || o.name, "member"));
  });
  (T.members || []).filter(o => !o.me).forEach(o => add(o.n || o.name, "member"));
  if (D.home && D.home.member) add(D.home.member, "signed-in sample");
  return [...out.entries()];
});
/* the needs a store saved while the app ran on the sample data: X.needs of the sample page, as "x.needs" holds them */
const SAMPLE = await S0.pg.evaluate(() => ({
  needs: JSON.parse(JSON.stringify(window.moonshine.O01X.needs)),
  tasks: JSON.parse(JSON.stringify(window.moonshine.O01X.tasks)),
  searches: JSON.parse(JSON.stringify(window.moonshine.O01X.searches)),
  weeks: JSON.parse(JSON.stringify(window.moonshine.O01X.weeks)),
  ready: [],
  v: "1." + (window.moonshine.DATA_VERSION || 1)
}));
await close(S0);
say(
  NAMES.length >= 10 && SAMPLE.needs.length >= 5,
  "setup: the invented names and the sample needs are read from the sample page",
  { names: NAMES.length, needs: SAMPLE.needs.length }
);
const MINE = [
  {
    ...SAMPLE.needs[0],
    need: "Invented role Alpha",
    client: "Invented Client Kestrel",
    boId: "opportunity:9001",
    i: SAMPLE.needs.length,
    own: [],
    found: 0,
    new: 0,
    state: "running",
    domain: "",
    critOK: undefined
  },
  {
    ...SAMPLE.needs[0],
    need: "Invented role Beta",
    client: "Invented Client Larkspur",
    boId: undefined,
    i: SAMPLE.needs.length + 1,
    own: [],
    found: 0,
    new: 0,
    state: "running",
    domain: "",
    critOK: undefined
  }
];
const MYTASK = {
    t: "Follow up on Invented role Alpha",
    s: "Invented role Alpha",
    due: "Tomorrow",
    tone: "mute",
    ic: "bell",
    go: "o01-need"
  },
  MYSRCH = {
    name: "Invented search of Alpha",
    src: "LinkedIn",
    ic: "linkedin",
    sched: "Once",
    found: 0,
    fresh: 0,
    state: "Done",
    need: SAMPLE.needs.length,
    at: "2026-12-06T09:00:00.000Z"
  };
const OLDSTORE = {
  "x.needs": { v: SAMPLE.v, d: [...SAMPLE.needs, ...MINE] },
  "x.tasks": { v: SAMPLE.v, d: [...SAMPLE.tasks, MYTASK] },
  "x.searches": { v: SAMPLE.v, d: [...SAMPLE.searches, MYSRCH] },
  "x.weeks": { v: SAMPLE.v, d: SAMPLE.weeks }
};
const scan = P =>
  P.pg.evaluate(names => {
    const t = document.body.innerText || "",
      e = s => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    return names
      .filter(([x]) => new RegExp("(^|[^\\p{L}\\p{N}])" + e(x) + "($|[^\\p{L}\\p{N}])", "iu").test(t))
      .map(([x, k]) => k + ": " + x);
  }, NAMES);
/* a client of the copy of the sample CRM (sample/crm/clients.json) */
const CLIENT = "client=" + encodeURIComponent("Brivane Group");
const SCREENS = [
  ["Needs", "o01-needs"],
  ["Dashboard", "o01-dash"],
  ["Sequences", "o01-sequences"],
  ["Inbox", "o01-inbox"],
  ["a client", "o01-client", CLIENT]
];

/* ---- E1: the cause. Real mode: no screen holds a name of the sample data, with an empty store and with a store saved on the sample data ---- */
for (const [label, docs] of SWOFF
  ? [["empty store", {}]]
  : [
      ["empty store", {}],
      ["store saved on the sample data", OLDSTORE]
    ]) {
  for (const [nm, view, arg] of SCREENS) {
    const P = await page({ real: true, docs, view, arg, rq: "three" });
    const s = await scan(P);
    say(s.length === 0 && P.errs.length === 0, `ES-E1 ${label}, ${nm} and the side bar: no name of the sample data`, {
      names: s.slice(0, 8),
      errs: P.errs.slice(0, 2)
    });
    await close(P);
  }
}

for (const size of SIZES) {
  const SZ = size.join("x");
  /* ---- E2: Needs with no need ---- */
  {
    const P = await page({ real: true, size, view: "o01-needs", rq: "three" });
    const r = await ev(P, () => ({
      box: !!document.querySelector("[data-e29-needs]"),
      h: (document.querySelector("[data-e29-needs] h2") || {}).textContent,
      p: (document.querySelector("[data-e29-needs] p") || {}).textContent,
      tile: !!document.querySelector("[data-e29-needs] .e29-art .tile"),
      cards: document.querySelectorAll("[data-e29-needs] .e29-art i").length,
      btns: [...document.querySelectorAll("[data-e29-needs] .e29-acts button")].map(x => x.textContent.trim()),
      tabs: !!document.querySelector("#view .o01tl, #view [data-s-tab], #view [data-s-nq], #view [data-s-view]")
    }));
    say(
      r.box &&
        r.h === "No need yet" &&
        /A need is a role a client asks you to fill/.test(r.p || "") &&
        r.tile &&
        r.cards === 3 &&
        r.btns.join("|") === "Start from a CRM request|From a job description|Start empty" &&
        !r.tabs,
      `ES-E2 ${SZ} Needs with no need: the drawn empty state, no tabs, no search, no view switch`,
      r
    );
    await shot(P, `needs-empty-${size[0]}`);
    for (const [btn, kind] of [
      ["[data-e29-crm]", "crm"],
      ["[data-e29-jd]", "jd"]
    ]) {
      await tap(P, btn);
      await P.pg.waitForTimeout(500);
      say(
        (await ev(P, k => !!document.querySelector(`.e29-ov[data-ep="${k}"]:popover-open`), kind)) === true,
        `ES-E2 ${SZ} "${kind === "crm" ? "Start from a request in CRM" : "From a job description"}" opens its popup`
      );
      await P.pg.keyboard.press("Escape");
      await P.pg.waitForTimeout(250);
    }
    await tap(P, "[data-e29-blank]");
    await P.pg.waitForTimeout(700);
    const e = await ev(P, () => ({ cur: document.body.dataset.cur, st: window.moonshine.APP.state() }));
    say(e.cur === "o01-newneed" && e.st === "start", `ES-E2 ${SZ} "Start empty" opens New need, nothing picked`, e);
    say(P.errs.length === 0, `ES-E2 ${SZ} no page error`, P.errs.slice(0, 2));
    await close(P);
  }
  /* ---- E3: the newest open requests of the copy ---- */
  {
    const P = await page({ real: true, size, view: "o01-needs", rq: "three", wait: 1600 });
    const r = await ev(P, () => {
      const bx = document.querySelector("[data-e29-rq]");
      return bx
        ? {
            hd: bx.querySelector(".hd").innerText.replace(/\s+/g, " "),
            n: (bx.querySelector("[data-e29-rqn]") || {}).textContent,
            rows: [...bx.querySelectorAll(".e29-ln")].map(x => x.innerText.replace(/\s+/g, " "))
          }
        : null;
    });
    say(
      !!r &&
        /From CRM/.test(r.hd) &&
        r.n === "12" &&
        /See all/.test(r.hd) &&
        r.rows.length === 3 &&
        /Senior project manager, IT migration.*Invented Client Northline · received 3 December.*Start/.test(r.rows[0]),
      `ES-E3 ${SZ} "From CRM" 12, the 3 newest (title, client, date received) each with Start`,
      r
    );
    await tap(P, '[data-e29-start="1"]');
    await P.pg.waitForTimeout(900);
    const s = await ev(P, () => ({
      cur: document.body.dataset.cur,
      t: (document.querySelector("#view") || {}).innerText || ""
    }));
    say(
      s.cur === "o01-newneed" && /Process engineer, laboratories/.test(s.t),
      `ES-E3 ${SZ} Start opens New need with that request picked`,
      { cur: s.cur, picked: /Process engineer, laboratories/.test(s.t) }
    );
    await ev(P, () => window.moonshine.APP.go("o01-needs"));
    await P.pg.waitForTimeout(700);
    await tap(P, "[data-e29-all]");
    await P.pg.waitForTimeout(700);
    say(
      (await ev(P, () => !!document.querySelector('.e29-ov[data-ep="crm"]:popover-open'))) === true,
      `ES-E3 ${SZ} See all opens the popup of the full list`
    );
    await close(P);
  }
  for (const rq of ["none", "fail"]) {
    const P = await page({ real: true, size, view: "o01-needs", rq, wait: 1600 });
    const t = await text(P);
    const r = await ev(P, () => ({
      box: !!document.querySelector("[data-e29-rq], .e29-list"),
      empty: !!document.querySelector("[data-e29-needs]")
    }));
    say(
      r.empty && !r.box && !/did not answer|failed|error/i.test(t) && P.errs.length === 0,
      `ES-E3 ${SZ} the copy answers ${rq === "none" ? "no open request" : "an error"}: no box, no error`,
      r
    );
    await close(P);
  }
  /* ---- E4: one need stored or more: the list as today; a tab with nothing shows a small line ---- */
  if (!SWOFF) {
    const P = await page({ real: true, size, docs: OLDSTORE, view: "o01-needs", rq: "three", wait: 1600 });
    const r = await ev(P, () => ({
      tabs: !!document.querySelector("#view .o01tl [data-s-tab]"),
      cards: [...document.querySelectorAll("#view .o01nc .tt b")].map(x => x.textContent),
      big: !!document.querySelector("[data-e29-needs]")
    }));
    say(
      r.tabs &&
        !r.big &&
        r.cards.length === 2 &&
        r.cards.includes("Invented role Alpha") &&
        r.cards.includes("Invented role Beta"),
      `ES-E4 ${SZ} with needs stored: tabs and cards, the 2 real needs of the store`,
      r
    );
    await shot(P, `needs-two-${size[0]}`);
    await tap(P, '#view [data-s-tab="closed"]');
    await P.pg.waitForTimeout(500);
    const c = await ev(P, () => ({
      line: (document.querySelector("[data-s-nempty]") || {})
        .innerText /* needs-empty r1 (E2): the card took the place of the grey line */,
      big: !!document.querySelector("[data-e29-needs], .o01nt-empty")
    }));
    say(
      !!c.line &&
        /No closed need/.test(c.line) /* need-close r1 (C1): the word "Archive" leaves the screens */ &&
        !c.big,
      `ES-E4 ${SZ} the Closed tab with nothing: the card No closed need, not the big empty state`,
      c
    );
    await tap(P, '#view [data-s-tab="open"]');
    await P.pg.waitForTimeout(300);
    await close(P);
  }
  /* ---- E5: Sequences, Inbox, Dashboard, a client with no need ---- */
  const card = (P, k) =>
    P.pg.evaluate(k => {
      const e = document.querySelector(`[data-e29-empty="${k}"]`);
      return e
        ? {
            t: (e.querySelector("h3") || {}).textContent,
            p: (e.querySelector(".e29-s p") || {}).textContent,
            tile: !!e.querySelector(".e29-s .tile svg, .e29-s .tile i"),
            b: [...e.querySelectorAll(".e29-acts .btn, .e29-tpl .chip")].map(x => x.textContent.trim())
          }
        : null;
    }, k);
  {
    const P = await page({ real: true, size, view: "o01-sequences" });
    const r = await card(P, "sequences");
    say(
      !!r &&
        r.t === "No sequence yet" &&
        /series of messages/.test(r.p) &&
        r.tile &&
        r.b.join("|") === ["New sequence", ...READY3].join("|") &&
        !/of 100|of 150|Due today/.test(await text(P)),
      `ES-E5 ${SZ} Sequences: the drawn card, no figure`,
      r
    );
    await shot(P, `sequences-empty-${size[0]}`);
    await tap(P, "[data-e29-empty] .e29-tpl .chip:nth-child(2)");
    await P.pg.waitForTimeout(600);
    say(
      (await ev(P, () => !!document.querySelector("#view .o01ov, #view [data-sq-way], #view .o01sq-new, .o01ov"))) &&
        P.errs.length === 0,
      `ES-E5 ${SZ} Sequences: a ready one opens New sequence`,
      P.errs.slice(0, 2)
    );
    await close(P);
  }
  {
    const P = await page({ real: true, size, view: "o01-inbox", wait: 1800 });
    const r = await card(P, "inbox");
    say(
      !!r &&
        r.t === "No conversation yet" &&
        /from the network and from your mailbox/.test(r.p) &&
        r.b.join("|") === "Connect the network|Connect your mailbox" &&
        !/sample/i.test(await text(P)),
      `ES-E5 ${SZ} Inbox, nothing connected: the drawn card, a button for the network and one for the mailbox`,
      r
    );
    await shot(P, `inbox-empty-${size[0]}`);
    await close(P);
  }
  {
    const P = await page({ real: true, size, view: "o01-dash" });
    const r = await card(P, "dash");
    say(
      !!r &&
        r.t === "No figure yet" &&
        /counts what happens on your needs/.test(r.p) &&
        r.b.join("|") === "Start from a CRM request" &&
        P.errs.length === 0,
      `ES-E5 ${SZ} Dashboard: the drawn card`,
      r
    );
    await shot(P, `dash-empty-${size[0]}`);
    await tap(P, "[data-e29-dcrm]");
    await P.pg.waitForTimeout(600);
    say(
      (await ev(P, () => !!document.querySelector('.e29-ov[data-ep="crm"]:popover-open'))) === true,
      `ES-E5 ${SZ} Dashboard: the button opens the popup "Start from a request in CRM"`
    );
    await close(P);
  }
  {
    const P = await page({ real: true, size, view: "o01-client", arg: CLIENT, wait: 2400 });
    const r = await card(P, "client");
    say(
      !!r &&
        /^The CRM holds (\d+ open requests?|no open request) for this client\.$/.test(r.p) &&
        r.t === (/^The CRM holds \d/.test(r.p) ? "No need in Moonshine yet" : "No need for this client yet") &&
        /New need/.test(r.b.join("|")),
      `ES-E5 ${SZ} a client with no need: the drawn card, its open requests counted from the copy`,
      r
    );
    await shot(P, `client-empty-${size[0]}`);
    if (r && /Start from one of its requests/.test(r.b.join("|"))) {
      await tap(P, "[data-e29-cstart]");
      await P.pg.waitForTimeout(800);
      say(
        (await ev(P, () => document.body.dataset.cur)) === "o01-newneed",
        `ES-E5 ${SZ} a client: "Start from one of its requests" opens New need`
      );
    }
    await close(P);
  }
  for (const [k, view, arg] of [
    ["sequences", "o01-sequences"],
    ["inbox", "o01-inbox"],
    ["dash", "o01-dash"],
    ["client", "o01-client", CLIENT]
  ]) {
    const P = await page({ real: true, size, view, arg, wait: k === "client" ? 2400 : 1300 });
    const r = await ev(
      P,
      k => {
        const e = document.querySelector(`[data-e29-empty="${k}"]`),
          v = document.querySelector("#view");
        if (!e || !v) return null;
        const c = e.matches(".card") ? e : e.querySelector(".card"),
          b = c.getBoundingClientRect(),
          m = (k === "client" ? c.parentElement : v).getBoundingClientRect();
        return {
          cap: !!e.querySelector(".e29-cap") || /^(SEQUENCES|INBOX|DASHBOARD|NEEDS)$/m.test(c.innerText),
          dx: Math.round(Math.abs((b.left + b.right) / 2 - (m.left + m.right) / 2))
        };
      },
      k
    );
    say(!!r && !r.cap && r.dx <= 2, `ES-F3 ${SZ} ${k}: the card holds no caption strip and stays centred`, r);
    await close(P);
  }
  /* ---- F4: the Sequences chips carry the names of the app's first three ready sequences; a click opens New sequence with that one ---- */
  {
    const P = await page({ real: true, size, view: "o01-sequences" });
    const chips = await ev(P, () =>
      [...document.querySelectorAll("[data-e29-empty] .e29-tpl .chip")].map(c => c.textContent.trim())
    );
    say(
      JSON.stringify(chips) === JSON.stringify(READY3),
      `ES-F4 ${SZ} the chips read the names of the app's first three ready sequences`,
      { chips, ready: READY3 }
    );
    await close(P);
    for (let i = 0; i < 3; i++) {
      const Q = await page({
        real: true,
        size,
        view: "o01-sequences"
      }); /* a fresh page per chip: the screen keeps its New sequence open across a visit elsewhere */
      await tap(Q, `[data-e29-empty] .e29-tpl .chip:nth-child(${i + 1})`);
      await Q.pg.waitForTimeout(600);
      const on = await ev(Q, () => {
        const e = document.querySelector(".o01sq-rc2.on b, [data-ep-tpl].on b");
        return e ? e.textContent.trim() : null;
      });
      say(on === READY3[i], `ES-F4 ${SZ} the chip "${READY3[i]}" opens New sequence with that one picked`, { on });
      await close(Q);
    }
  }
  /* ---- E11: the popup "Start from a request in CRM" (popup-crm.html) ---- */
  {
    const P = await page({ real: true, size, view: "o01-needs", rq: "three", me: true, wait: 1600 });
    await tap(P, "[data-e29-crm]");
    await P.pg.waitForTimeout(700);
    const rows = () =>
      ev(P, () => [...document.querySelectorAll('.e29-ov[data-ep="crm"] .e29-rq b')].map(b => b.textContent));
    const r = await ev(P, () => {
      const e = document.querySelector('.e29-ov[data-ep="crm"]');
      return e
        ? {
            h: e.querySelector("h3").textContent,
            sub: e.querySelector("[data-ep-sub]").textContent,
            focus: document.activeElement === e.querySelector("[data-ep-q]"),
            n: e.querySelectorAll(".e29-rq").length,
            on: e.querySelectorAll(".e29-rq.on").length,
            more: e.querySelector("[data-ep-more]").textContent,
            go: !e.querySelector("[data-ep-go]").disabled,
            foot: e.querySelector(".e29-pf small").textContent
          }
        : null;
    });
    say(
      !!r &&
        r.h === "Start from a CRM request" &&
        /^12 open requests/.test(r.sub) &&
        r.focus &&
        r.n === 5 &&
        r.on === 1 &&
        r.more === "5 of 12 shown. Type to find another one." &&
        r.go &&
        /writes the search for you/.test(r.foot),
      `ES-E11 ${SZ} the popup: the search field has the focus, 5 of 12 open requests, one picked, Start the need on`,
      r
    );
    await shot(P, `popup-crm-${size[0]}`);
    await P.pg.keyboard.type("controller");
    await P.pg.waitForTimeout(700);
    const t1 = await rows();
    say(
      t1.length === 2 && t1.every(x => /controller/i.test(x)),
      `ES-E11 ${SZ} typing finds the others (controller: 2 of 12)`,
      t1
    );
    await P.pg.fill(".e29-ov [data-ep-q]", "").catch(() => {});
    await P.pg.waitForTimeout(500);
    await P.pg.selectOption(".e29-ov [data-ep-client]", "company:702").catch(() => {});
    await P.pg.waitForTimeout(600);
    const t2 = await ev(P, () => [...document.querySelectorAll(".e29-ov .e29-rq .e29-2 span")].map(x => x.textContent));
    say(
      t2.length === 4 &&
        t2.every(x => /Invented Client Helmway/.test(x)) &&
        (await ev(P, () => document.querySelector(".e29-ov [data-ep-cname]").textContent)) ===
          "Invented Client Helmway",
      `ES-E11 ${SZ} "All clients" narrows the list to one client`,
      t2
    );
    await P.pg.selectOption(".e29-ov [data-ep-client]", "").catch(() => {});
    await P.pg.waitForTimeout(400);
    await tap(P, ".e29-ov [data-ep-mine]");
    await P.pg.waitForTimeout(700);
    const t3 = await rows();
    say(
      t3.length === 4 &&
        t3.every(x =>
          REQ12.filter((_, i) => i % 3 === 0)
            .map(y => y.title)
            .includes(x)
        ),
      `ES-E11 ${SZ} "Mine only" keeps the requests the signed-in person manages`,
      t3
    );
    await tap(P, ".e29-ov [data-ep-mine]");
    await P.pg.waitForTimeout(600);
    await tap(P, ".e29-ov .e29-rq:nth-child(3)");
    await P.pg.waitForTimeout(150);
    const pk = await ev(P, () => [...document.querySelectorAll(".e29-ov .e29-rq.on b")].map(b => b.textContent));
    await tap(P, ".e29-ov [data-ep-go]");
    await P.pg.waitForTimeout(1000);
    const s2 = await ev(P, () => ({
      cur: document.body.dataset.cur,
      t: (document.querySelector("#view") || {}).innerText || "",
      ov: !!document.querySelector(".e29-ov")
    }));
    say(
      pk.length === 1 && s2.cur === "o01-newneed" && s2.t.includes(pk[0]) && !s2.ov,
      `ES-E11 ${SZ} one request is picked; "Start the need" opens New need with that request picked`,
      { picked: pk, cur: s2.cur }
    );
    await ev(P, () => window.moonshine.APP.go("o01-needs"));
    await P.pg.waitForTimeout(800);
    await tap(P, '[data-e29-start="0"]');
    await P.pg.waitForTimeout(800);
    say(
      (await ev(P, () => ({ c: document.body.dataset.cur, ov: !!document.querySelector(".e29-ov") }))).c ===
        "o01-newneed" && !(await ev(P, () => !!document.querySelector(".e29-ov"))),
      `ES-E11 ${SZ} a request's own "Start" in the box starts at once, no popup`
    );
    say(P.errs.length === 0, `ES-E11 ${SZ} no page error`, P.errs.slice(0, 2));
    await close(P);
  }
  /* ---- E12: the popup "From a job description" (popup-job-description.html) ---- */
  {
    const P = await page({ real: true, size, view: "o01-needs", rq: "three", wait: 1400 });
    await tap(P, "[data-e29-jd]");
    await P.pg.waitForTimeout(600);
    const off = () => ev(P, () => document.querySelector('.e29-ov[data-ep="jd"] [data-ep-go]').disabled);
    const r = await ev(P, () => {
      const e = document.querySelector('.e29-ov[data-ep="jd"]');
      return e
        ? {
            h: e.querySelector("h3").textContent,
            focus: document.activeElement === e.querySelector("[data-ep-cl]"),
            go: e.querySelector("[data-ep-go]").textContent.trim(),
            drop: e.querySelector("[data-ep-fs]").textContent,
            list: !e.querySelector("[data-ep-cll]").hidden
          }
        : null;
    });
    say(
      !!r &&
        r.h === "Start from a job description" &&
        r.focus &&
        r.go === "Read it" &&
        r.drop === "PDF, Word or PowerPoint, up to 20 MB" &&
        !r.list &&
        (await off()),
      `ES-E12 ${SZ} the popup: the client field has the focus; "Read it" is off`,
      r
    );
    await shot(P, `popup-jd-${size[0]}`);
    await P.pg.keyboard.type("Helm");
    await P.pg.waitForTimeout(600);
    const opts = await ev(P, () => [...document.querySelectorAll(".e29-ov [data-ep-opt] .t")].map(x => x.textContent));
    await P.pg.keyboard.press("Enter");
    await P.pg.waitForTimeout(200);
    say(
      JSON.stringify(opts) === JSON.stringify(["Invented Client Helmway"]) &&
        (await ev(P, () => document.querySelector(".e29-ov [data-ep-cl]").value)) === "Invented Client Helmway" &&
        (await off()),
      `ES-E12 ${SZ} the client is found in the copy and picked; "Read it" stays off with no text`,
      opts
    );
    await P.pg
      .setInputFiles(".e29-ov [data-ep-inp]", {
        name: "big.pdf",
        mimeType: "application/pdf",
        buffer: Buffer.alloc(21 * 1024 * 1024)
      })
      .catch(() => {});
    await P.pg.waitForTimeout(300);
    const big = await ev(P, () => document.querySelector(".e29-ov [data-ep-fs]").textContent);
    say(
      /the limit is 20 MB/.test(big) && (await off()),
      `ES-E12 ${SZ} a file over 20 MB is refused, "Read it" stays off`,
      big
    );
    await P.pg
      .setInputFiles(".e29-ov [data-ep-inp]", { name: "notes.png", mimeType: "image/png", buffer: Buffer.alloc(10) })
      .catch(() => {});
    await P.pg.waitForTimeout(200);
    say(
      /not a PDF, Word or PowerPoint file/.test(
        await ev(P, () => document.querySelector(".e29-ov [data-ep-fs]").textContent)
      ) && (await off()),
      `ES-E12 ${SZ} a picture is refused`
    );
    await P.pg
      .setInputFiles(".e29-ov [data-ep-inp]", {
        name: "Invented role.pdf",
        mimeType: "application/pdf",
        buffer: Buffer.alloc(2048)
      })
      .catch(() => {});
    await P.pg.waitForTimeout(200);
    say(!(await off()), `ES-E12 ${SZ} a client and a PDF: "Read it" is on`);
    await P.pg.setInputFiles(".e29-ov [data-ep-inp]", []).catch(() => {});
    const TXT =
      "Invented job description: a planner for rail works in Ghent, five years of experience, Dutch and French.";
    await P.pg.fill(".e29-ov [data-ep-ta]", TXT).catch(() => {});
    await P.pg.waitForTimeout(150);
    const n0 = P.other.length;
    await tap(P, ".e29-ov [data-ep-go]");
    await P.pg.waitForTimeout(1100);
    const g = await ev(P, () => ({
      cur: document.body.dataset.cur,
      st: window.moonshine.APP.state(),
      ta: (document.querySelector("#view [data-s-jd]") || {}).value || "",
      paste: !!document.querySelector('#view [data-s-tab="paste"].on'),
      t: (document.querySelector("#view") || {}).innerText || ""
    }));
    say(
      g.cur === "o01-newneed" && g.st === "jd" && g.paste && g.ta === TXT && /Invented Client Helmway/.test(g.t),
      `ES-E12 ${SZ} "Read it" opens New need on its job description step with the client and the text handed over`,
      { cur: g.cur, st: g.st, paste: g.paste, text: g.ta === TXT, client: /Invented Client Helmway/.test(g.t) }
    );
    await shot(P, `newneed-jd-${size[0]}`);
    say(
      P.other.filter(x => /people-search/.test(x)).length === 0,
      `ES-E12 ${SZ} nothing is searched by the popup`,
      P.other.slice(n0)
    );
    say(P.errs.length === 0, `ES-E12 ${SZ} no page error`, P.errs.slice(0, 2));
    await close(P);
  }
  /* ---- E13: the popup "New sequence" (popup-sequence.html) ---- */
  {
    const P = await page({ real: true, size, view: "o01-sequences" });
    await tap(P, "[data-e29-empty] .e29-acts [data-sq-new]");
    await P.pg.waitForTimeout(600);
    const r = await ev(P, () => {
      const e = document.querySelector('.e29-ov[data-ep="seq"]');
      return e
        ? {
            h: e.querySelector("h3").textContent,
            focus: document.activeElement === e.querySelector("[data-ep-name]"),
            name: e.querySelector("[data-ep-name]").value,
            cards: [...e.querySelectorAll("[data-ep-tpl] b")].map(b => b.textContent),
            on: [...e.querySelectorAll("[data-ep-tpl].on b")].map(b => b.textContent),
            go: !e.querySelector("[data-ep-go]").disabled
          }
        : null;
    });
    const ready = await readyOn(P);
    say(
      !!r &&
        r.h === "New sequence" &&
        r.focus &&
        JSON.stringify(r.cards) === JSON.stringify([...ready, "Blank"]) &&
        r.on.length === 1 &&
        r.on[0] === READY[0] &&
        r.name === READY[0] &&
        r.go,
      `ES-E13 ${SZ} the popup: the name has the focus; the cards are the app's ${READY.length} ready sequences and Blank, one picked`,
      r
    );
    await shot(P, `popup-seq-${size[0]}`);
    await tap(P, '.e29-ov [data-ep-tpl="blank"]');
    await P.pg.waitForTimeout(150);
    const b = await ev(P, () => ({
      name: document.querySelector(".e29-ov [data-ep-name]").value,
      go: !document.querySelector(".e29-ov [data-ep-go]").disabled
    }));
    say(b.name === "" && !b.go, `ES-E13 ${SZ} Blank: no name yet, Create is off until one is typed`, b);
    await tap(P, '.e29-ov [data-ep-tpl="r2"]');
    await P.pg.fill(".e29-ov [data-ep-name]", "Invented sequence, engineers").catch(() => {});
    await tap(P, ".e29-ov [data-ep-go]");
    await P.pg.waitForTimeout(900);
    const c = await ev(P, () => ({
      ov: !!document.querySelector(".e29-ov"),
      crumbs: (document.querySelector("#top .crumbs") || document.querySelector(".crumbs") || {}).innerText || "",
      t: (document.querySelector("#view") || {}).innerText || ""
    }));
    say(
      !c.ov &&
        /Invented sequence, engineers/.test(c.crumbs + c.t) &&
        !(await ev(P, () => !!document.querySelector("[data-e29-empty]"))),
      `ES-E13 ${SZ} "Create the sequence" opens the new draft as today's flow does`,
      { crumbs: c.crumbs.slice(0, 80) }
    );
    say(P.errs.length === 0, `ES-E13 ${SZ} no page error`, P.errs.slice(0, 2));
    await close(P);
  }
  /* ---- E14: every popup: the whole window darkened and blurred, the popup motion, Escape / cross / Cancel / outside close it, the focus stays inside and goes back ---- */
  for (const [kind, view, btn] of [
    ["crm", "o01-needs", "[data-e29-crm]"],
    ["jd", "o01-needs", "[data-e29-jd]"],
    ["seq", "o01-sequences", "[data-e29-empty] .e29-acts [data-sq-new]"]
  ]) {
    for (const still of [false, true]) {
      const P = await page({ real: true, size, view, rq: "three", still, wait: 1300 });
      const openIt = async () => {
        await P.pg.focus(btn).catch(() => {});
        await tap(P, btn);
        await P.pg.waitForTimeout(still ? 300 : 120);
      };
      await openIt();
      const r = await ev(
        P,
        k => {
          const e = document.querySelector(`.e29-ov[data-ep="${k}"]`);
          if (!e) return null;
          const bd = getComputedStyle(e, "::backdrop"),
            side = document.querySelector(".side"),
            sb = side.getBoundingClientRect(),
            top = document.querySelector("#top, .top") || document.body,
            tb = top.getBoundingClientRect();
          return {
            top: e.matches(":popover-open"),
            blur: bd.backdropFilter || bd.webkitBackdropFilter,
            bg: bd.backgroundColor,
            sideCovered: document.elementFromPoint(sb.left + 20, sb.top + 200) === e,
            topCovered: document.elementFromPoint(tb.right - 30, tb.top + 20) === e,
            an: getComputedStyle(e.querySelector(".e29-pop")).animationName
          };
        },
        kind
      );
      say(
        !!r &&
          r.top &&
          /blur\(/.test(r.blur || "") &&
          r.sideCovered &&
          r.topCovered &&
          (still ? r.an === "none" : r.an === "o01pop"),
        `ES-E14 ${SZ} ${kind}: the whole window darkened and blurred (side bar and top bar under it); ${still ? "reduced motion: nothing moves" : "the app's popup motion"}`,
        r
      );
      if (!still) {
        for (let i = 0; i < 14; i++) await P.pg.keyboard.press("Tab");
        const inside = await ev(P, k => !!document.activeElement.closest(`.e29-ov[data-ep="${k}"]`), kind);
        say(inside, `ES-E14 ${SZ} ${kind}: the focus stays inside the popup (14 Tabs)`);
        const ways = [
          ["Escape", () => P.pg.keyboard.press("Escape")],
          ["the cross", () => tap(P, ".e29-ov .e29-ph [data-ep-x]")],
          ["Cancel", () => tap(P, ".e29-ov .e29-pf [data-ep-x]")],
          ["a click outside", () => P.pg.mouse.click(8, size[1] - 8)]
        ];
        for (const [w, act] of ways) {
          if (!(await ev(P, () => !!document.querySelector(".e29-ov")))) await openIt();
          await act();
          await P.pg.waitForTimeout(250);
          const z = await ev(
            P,
            b => ({
              gone: !document.querySelector(".e29-ov"),
              back: document.activeElement === document.querySelector(b)
            }),
            btn
          );
          say(z.gone && z.back, `ES-E14 ${SZ} ${kind}: ${w} closes it and the focus goes back to its button`, z);
        }
      }
      say(
        P.errs.length === 0,
        `ES-E14 ${SZ} ${kind}${still ? " (reduced motion)" : ""}: no page error`,
        P.errs.slice(0, 2)
      );
      await close(P);
    }
  }
  /* ---- E6: the side bar with no client; no count mark at 0 ---- */
  {
    const P = await page({ real: true, size, view: "o01-needs", rq: "none" });
    const r = await ev(P, () => ({
      line: (document.querySelector(".side [data-sb-noclient]") || {}).textContent,
      head: !!document.querySelector(".side .o01cl-h"),
      nc: !!document.querySelector('.side .ni[data-go="o01-needs"] .cnt'),
      ic: !!document.querySelector('.side .ni[data-go="o01-inbox"] .cnt')
    }));
    say(
      r.line === "A client appears here with its first need." && !r.head && !r.nc && !r.ic,
      `ES-E6 ${SZ} the side bar: no client, the drawn line, no count at 0`,
      r
    );
    await close(P);
  }
  /* ---- E8: motion, reduced motion, no coloured left edge, no sideways scroll ---- */
  for (const [k, view] of [
    ["needs", "o01-needs"],
    ["sequences", "o01-sequences"],
    ["inbox", "o01-inbox"],
    ["dash", "o01-dash"]
  ]) {
    for (const still of [false, true]) {
      const P = await page({ real: true, size, view: "o01-home", rq: "three", still, wait: 900 });
      await ev(P, v => window.moonshine.APP.go(v), view);
      await P.pg.waitForTimeout(
        250
      ); /* a late answer that draws the screen again marks a part o01-keep: its motion would be cut */
      const r = await ev(P, () => {
        const els = [
            ...document.querySelectorAll(
              "#view [data-e29-needs] [style*='--i'], #view [data-e29-empty] [style*='--i'], #view [data-e29-empty][style*='--i']"
            )
          ],
          an = els.map(e => (e.classList.contains("o01-keep") ? "cut" : getComputedStyle(e).animationName));
        const edge = [
          ...document.querySelectorAll("#view [data-e29-needs] *, #view [data-e29-empty] *, .side [data-sb-noclient]")
        ].filter(e => {
          const s = getComputedStyle(e),
            l = parseFloat(s.borderLeftWidth);
          return l >= 2 && (s.borderLeftColor !== s.borderTopColor || l !== parseFloat(s.borderTopWidth));
        }).length;
        const v = document.querySelector("#view");
        return {
          n: els.length,
          an: [...new Set(an)],
          edge,
          side: document.documentElement.scrollWidth > innerWidth + 1 || (v && v.scrollWidth > v.clientWidth + 1)
        };
      });
      say(
        r.n > 0 &&
          (still ? r.an.every(a => a === "none") : r.an.includes("o01in")) &&
          r.edge === 0 &&
          !r.side &&
          P.errs.length === 0,
        `ES-E8 ${SZ} ${k}: ${still ? "reduced motion, nothing moves" : "arrives with the app's list motion"}; no coloured left edge; no sideways scroll; no page error`,
        { ...r, errs: P.errs.slice(0, 2) }
      );
      await close(P);
    }
  }
}
/* ---- E7: sample mode unchanged ---- */
{
  const P = await page({ view: "o01-needs" });
  const r = await ev(P, () => ({
    cards: document.querySelectorAll("#view .o01nc").length,
    big: !!document.querySelector("[data-e29-needs]"),
    side: document.querySelectorAll(".side .o01cl-c").length,
    line: !!document.querySelector("[data-sb-noclient]")
  }));
  say(
    r.cards === SAMPLE.needs.length && !r.big && r.side >= 3 && !r.line,
    "ES-E7 sample mode: the Needs screen shows the sample needs, the side bar its clients",
    r
  );
  await close(P);
}
for (const v of ["o01-sequences", "o01-dash", "o01-inbox"]) {
  const P = await page({ view: v });
  const r = await ev(P, () => !!document.querySelector("[data-e29-empty]"));
  say(!r && P.errs.length === 0, `ES-E7 sample mode: ${v} is drawn as before (no empty card)`, {
    empty: r,
    errs: P.errs.slice(0, 2)
  });
  await close(P);
}

clearTimeout(kill);
await b.close();
servers.forEach(s => s.close());
console.log(`RESULT: ${n - bad} of ${n} steps OK; ${bad} bad`);
process.exit(bad ? 1 : 0);
