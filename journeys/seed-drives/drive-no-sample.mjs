// The page with its store on (real mode), CRM not connected, nothing connected, an empty store: no screen shows the invented sample.
// Every page is opened with the store ON and nopdl=1. This test answers every /api route itself, so nothing reaches a server:
//   GET /api/v3/crm          { mode: "real", available: false, reason: "CRM is not connected" }
//   GET /api/v3/state          an empty store, signed in as the invented person noa.vermeer@example.test; PUTs kept in memory
//   GET /api/v3/crm/views    { views: [] }: the labels of the connector's saved views, which the People page asks for its tabs in
//                            every mode (screen-people.ts crmViews); not a data read, so not counted
//   other /api/v3/crm/*      counted; none may be called
//   every other /api route           503; every request that leaves localhost is aborted and counted
// A. The 16 screens. Per screen: page errors, "sample" tags, invented names (read at run time from the sample page: people, companies,
//    needs, clients, the members of the kit, the sample signed-in person), CRM data calls, requests that leave the machine, a capture at
//    1440 wide; the sidebar shows the signed-in person with "No team yet". Plus: Criteria says a need is required; New search, from a
//    pasted job description, keeps Save search off with nothing typed and saves a search with a text.
// Not checked here: the account cards of Connections (the screen draws one card per connector of the settings, checked by J17 step 1 to
// J17 step 6) and the team list read from the CRM (no screen draws it: the Team screen lists the app's own team, J18 step 1).
// Static files: served by this test from public/ when APP_BASE is not set (NOSAMPLE_PUB=<folder> serves another copy).
// NOSAMPLE_DATA_JS=<file> serves that file in place of app/ui/data.ts. OUT=<folder> writes captures/ and screens.json there.
import "./lib/env.mjs";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
const here = path.dirname(fileURLToPath(import.meta.url)),
  PUB = path.resolve(process.env.NOSAMPLE_PUB || path.join(here, "../../public"));
const OUT = process.env.OUT || "";
if (OUT) fs.mkdirSync(path.join(OUT, "captures"), { recursive: true });
const TYPES = {
  ".html": "text/html",
  ".js": "text/javascript",
  ".mjs": "text/javascript",
  ".css": "text/css",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".json": "application/json",
  ".woff2": "font/woff2",
  ".ico": "image/x-icon"
};
let srv = null,
  BASE = process.env.APP_BASE;
if (!BASE) {
  srv = http.createServer((q, r) => {
    const u = decodeURIComponent(new URL(q.url, "http://x").pathname),
      f = path.join(PUB, u);
    if (!f.startsWith(PUB) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) {
      r.writeHead(404);
      return r.end("no");
    }
    r.writeHead(200, {
      "content-type": TYPES[path.extname(f)] || "application/octet-stream",
      "cache-control": "no-store"
    });
    fs.createReadStream(f).pipe(r);
  });
  await new Promise(ok => srv.listen(0, "127.0.0.1", ok));
  BASE = `http://127.0.0.1:${srv.address().port}/app/ui/index.html`;
}
const pw = await import("playwright");
const b = await (pw.default || pw).chromium.launch({ headless: true });
const kill = setTimeout(() => {
  console.log("HARD TIMEOUT");
  process.exit(3);
}, 300000);
let bad = 0;
const say = (ok, l, x) => {
  if (!ok) bad++;
  console.log((ok ? "OK  " : "BAD ") + l + (x === undefined ? "" : " " + JSON.stringify(x).slice(0, 600)));
};
const DATAJS = process.env.NOSAMPLE_DATA_JS ? fs.readFileSync(process.env.NOSAMPLE_DATA_JS, "utf8") : null;
const ME = { userId: "u-test", email: "noa.vermeer@example.test" };
const MODE = { mode: "real", available: false, reason: "CRM is not connected" };
async function page(answer) {
  const pg = await b.newPage({ viewport: { width: 1440, height: 900 } });
  pg.setDefaultTimeout(6000);
  const o = { pg, errs: [], outside: [], crmData: [] };
  pg.on("pageerror", e => o.errs.push(String(e.message).slice(0, 200)));
  pg.on("request", r => {
    const u = new URL(r.url());
    if (!/^(localhost|127\.0\.0\.1)$/.test(u.hostname) && !/^(data|blob):/.test(r.url())) o.outside.push(r.url());
  });
  await pg.route(
    u => !/^(localhost|127\.0\.0\.1)$/.test(new URL(u).hostname),
    r => r.abort()
  );
  if (DATAJS)
    await pg.route(
      u => new URL(u).pathname.endsWith("/app/ui/data.ts"),
      r => r.fulfill({ status: 200, contentType: "text/javascript", body: DATAJS })
    );
  if (answer) {
    await pg.route(
      u => new URL(u).pathname.startsWith("/api/"),
      r => {
        const q = r.request(),
          p = new URL(q.url()).pathname,
          m = q.method(),
          J = (s, v) => r.fulfill({ status: s, contentType: "application/json", body: JSON.stringify(v) });
        if (p === "/api/v3/crm") return J(200, MODE);
        if (p === "/api/v3/copy/team") return J(200, { people: [], teams: [], total: 0, at: null });
        if (p === "/api/v3/crm/views") return J(200, { views: [] });
        if (p.startsWith("/api/v3/crm/")) {
          o.crmData.push(m + " " + p);
          return J(200, MODE);
        }
        if (p === "/api/v3/state" && m === "GET") return J(200, { docs: {}, at: {}, me: ME });
        if (p.startsWith("/api/v3/state/") && m === "GET")
          return J(404, { error: { code: "not-found", message: "no document under this key" } });
        if (p.startsWith("/api/v3/state/") && m === "PUT") return J(200, { ok: true, at: "t1" });
        if (p === "/api/v3/people-search/status") return J(200, { live: false, cap: 5 });
        return J(503, { error: { code: "unavailable", message: "the service is not reached in this test" } });
      }
    );
  }
  return o;
}
const open = async (q, wait = 1200) => {
  const o = await page(true);
  await o.pg.goto(BASE + `?${q}&nopdl=1&chrome=0`, { waitUntil: "load", timeout: 20000 });
  await o.pg.waitForTimeout(wait);
  return o;
};
const shot = async (o, name) => {
  if (!OUT) return "";
  const f = path.join(OUT, "captures", name + ".png");
  await o.pg.screenshot({ path: f, fullPage: true });
  return f;
};
const text = o => o.pg.evaluate(() => document.body.innerText || "");

/* ---- the invented names, read from the sample page ---- */
const S0 = await page(false);
await S0.pg.goto(BASE + "?view=o01-home&nostore=1&nopdl=1&chrome=0", { waitUntil: "load", timeout: 20000 });
await S0.pg.waitForTimeout(800);
const NAMES = await S0.pg.evaluate(() => {
  const K = window.moonshine.APP,
    D = window.moonshine.DATA || {},
    T = window.moonshine.TEAM || {},
    out = new Map(),
    add = (v, kind) => {
      const s = String(v || "").trim();
      if (s.length >= 4 && !out.has(s)) out.set(s, kind);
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
  if (T.partner) add(T.partner.n, "partner");
  if (D.need) {
    add(D.need.title, "need");
    add(D.need.client, "client");
  }
  if (D.home && D.home.member) add(D.home.member, "signed-in sample");
  return [...out.entries()];
});
await S0.pg.close();
say(NAMES.length >= 10, "the invented names are read from the sample page", { count: NAMES.length });

/* ---- A: every screen, real mode, nothing connected ---- */
const SCREENS = [
  ["Home", "o01-home"],
  ["Dashboard", "o01-dash"],
  ["Needs", "o01-needs"],
  ["New need", "o01-newneed"],
  ["Need", "o01-need"],
  ["New search", "o01-search"],
  ["Searches", "o01-searches"],
  ["People", "o01-people"],
  ["Criteria", "o01-criteria"],
  ["Sequences", "o01-sequences"],
  ["Inbox", "o01-inbox"],
  ["Connections", "o01-connections"],
  ["Team", "o01-team"],
  ["Person panel", "o01-person"],
  ["Profile", "o01-profile"],
  ["Welcome", "o01-welcome"]
];
const rows = [];
for (const [label, view] of SCREENS) {
  const o = await open(`view=${view}`);
  const r = await o.pg.evaluate(names => {
    const vis = e => {
      const s = getComputedStyle(e),
        b = e.getBoundingClientRect();
      return s.display !== "none" && s.visibility !== "hidden" && b.width > 0 && b.height > 0;
    };
    const tags = [...document.querySelectorAll("body *")].filter(
      e =>
        vis(e) &&
        /^sample$/i.test((e.textContent || "").trim()) &&
        ![...e.children].some(c => /^sample$/i.test((c.textContent || "").trim()))
    );
    const txt = document.body.innerText || "",
      esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const shown = names
      .filter(([n]) => new RegExp("(^|[^\\p{L}\\p{N}])" + esc(n) + "($|[^\\p{L}\\p{N}])", "iu").test(txt))
      .map(([n, k]) => `${k}: ${n}`);
    const h = document.querySelector("#view h1, main h1, h1"),
      real = !!(window.moonshine.O01X && window.moonshine.O01X.real),
      bo = window.moonshine.O01X && window.moonshine.O01X.crm;
    const me = document.querySelector(".side .me, .me"),
      mb = me && me.querySelector("b"),
      ms = me && me.querySelector("small");
    return {
      tags: tags.length,
      tagAt: tags
        .slice(0, 4)
        .map(e => ((e.parentElement && e.parentElement.innerText) || "").replace(/\s+/g, " ").slice(0, 90)),
      shown,
      h1: h ? h.innerText.replace(/\s+/g, " ").slice(0, 80) : "",
      real,
      crm: bo ? { available: bo.available, reason: bo.reason } : null,
      notConnected: /The CRM is not connected/i.test(txt),
      me: me ? { name: mb && mb.textContent, sub: ms && ms.textContent } : null
    };
  }, NAMES);
  const cap = await shot(o, `${view}-1440`);
  const row = {
    screen: label,
    view,
    errors: o.errs,
    sampleTags: r.tags,
    tagAt: r.tagAt,
    names: r.shown,
    crmCalls: o.crmData,
    outside: o.outside.length,
    h1: r.h1,
    real: r.real,
    crm: r.crm,
    saysNotConnected: r.notConnected,
    me: r.me,
    capture: cap
  };
  rows.push(row);
  say(r.real === true && r.crm && r.crm.available === false, `A ${label}: real mode, CRM not available`, {
    real: r.real,
    crm: r.crm
  });
  say(o.errs.length === 0, `A ${label}: no page error`, o.errs.slice(0, 3));
  say(r.tags === 0, `A ${label}: no "sample" tag`, { tags: r.tags, at: r.tagAt });
  say(r.shown.length === 0, `A ${label}: no invented name`, r.shown.slice(0, 12));
  say(o.crmData.length === 0, `A ${label}: no CRM data route called`, o.crmData.slice(0, 4));
  say(o.outside.length === 0, `A ${label}: no request leaves localhost`, o.outside.slice(0, 2));
  if (r.me)
    say(
      r.me.name === "Noa Vermeer" && /No team yet/.test(r.me.sub || ""),
      `A ${label}: the sidebar shows the signed-in person and "No team yet"`,
      r.me
    );
  else say(false, `A ${label}: the sidebar shows the signed-in person`, "no .me element");
  await o.pg.close();
}

{
  const o = await open("view=o01-criteria");
  const ok = await o.pg.evaluate(
    () => !!document.querySelector("[data-cr-noneed]") && !document.querySelector(".o01cr-c, [data-cr-crit]")
  );
  const t = await text(o);
  say(
    ok && /Criteria belong to a need/.test(t) && !/Master or equivalent|5 years contract or claim/.test(t),
    "A Criteria: no criterion from the data file, an empty state that says a need is required",
    { ok }
  );
  await shot(o, "A-criteria");
  await o.pg.close();
}

/* ---- A: Save search from a pasted job description, nothing typed, real mode with no need (screen.ts reads the data file's need only
   when it exists): no page error, a search is kept ---- */
{
  const o = await open("view=o01-search&state=jd", 1200);
  /* one invented need, made in the page as New need would keep it (the store of this test is empty) */
  await o.pg.evaluate(() => {
    const X = window.moonshine.O01X;
    X.needs.push({
      need: "Invented role",
      client: "Invented client",
      i: 0,
      g: 0,
      own: [],
      found: 0,
      kept: 0,
      contacted: 0,
      replied: 0,
      interview: 0,
      submitted: 0,
      domain: "",
      tone: "ink",
      clientTeam: "",
      critOK: { at: new Date().toISOString(), by: "test" }
    });
    X.open = X.needs[0];
    window.moonshine.APP.setState("jd");
  });
  await o.pg.waitForTimeout(500);
  await o.pg.click('[data-s-jd="paste"]', { timeout: 2000 }).catch(() => {});
  await o.pg.waitForTimeout(400);
  const before = await o.pg.evaluate(() => (window.moonshine.O01X.searches || []).length),
    ta = await o.pg.evaluate(() => {
      const t = document.querySelector("[data-s-jdq]");
      return t ? t.value : null;
    });
  const run = o.pg.locator("[data-s-run]").last() /* the button of the job description window */,
    can = (await run.count()) ? await run.isEnabled() : false;
  /* the search screen's rule: with nothing typed there is nothing to save, so the button is off; with a text it saves */
  await o.pg
    .fill(
      "[data-s-jdq]",
      "Invented job description: a tender manager for public works, five years of experience, French."
    )
    .catch(() => {});
  await o.pg.waitForTimeout(350);
  const can2 = (await run.count()) ? await run.isEnabled() : false;
  if (can2) await run.click({ timeout: 2000 }).catch(() => {});
  await o.pg.waitForTimeout(1200);
  /* the sheet's button reads the text into the box of the screen and the search is kept at "Run the search"
     (screen.ts, data-s-go; above 250 people one more confirm, data-s-gook) */
  await o.pg.waitForSelector("[data-s-go]", { timeout: 8000 }).catch(() => {});
  if (await o.pg.locator("[data-s-go]").count()) {
    await o.pg.click("[data-s-go]", { timeout: 2000 }).catch(() => {});
    await o.pg.waitForTimeout(400);
  }
  if (await o.pg.locator("[data-s-gook]").count()) {
    await o.pg.click("[data-s-gook]", { timeout: 2000 }).catch(() => {});
    await o.pg.waitForTimeout(400);
  }
  await o.pg.waitForTimeout(800);
  const after = await o.pg.evaluate(() => (window.moonshine.O01X.searches || []).length);
  say(
    ta === "" && !can && can2 && after === before + 1 && o.errs.length === 0,
    "A New search, pasted job description: nothing typed keeps Save search off; with a text it saves, with no page error",
    { textarea: ta, buttonEmpty: can, buttonTyped: can2, errs: o.errs.slice(0, 2), searches: [before, after] }
  );
  await shot(o, "A-search-paste");
  await o.pg.close();
}

if (OUT) fs.writeFileSync(path.join(OUT, "screens.json"), JSON.stringify(rows, null, 1));
const failing = rows
  .filter(x => x.errors.length || x.sampleTags || x.names.length || x.crmCalls.length || x.outside)
  .map(x => x.screen);
clearTimeout(kill);
await b.close();
if (srv) srv.close();
console.log(
  `RESULT: ${rows.length - failing.length} of ${rows.length} screens show no sample data${failing.length ? " (failing: " + failing.join(", ") + ")" : ""}; ${bad} bad line(s)`
);
process.exit(bad ? 1 : 0);
