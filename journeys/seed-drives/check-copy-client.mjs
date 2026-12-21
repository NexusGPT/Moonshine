// node journeys/seed-drives/check-copy-client.mjs   (the copy client, window.moonshine.O01COPY of public/app/ui/copy.js, in REAL mode)
// Rewritten 9 Dec 2026 (lane page-store): the invented provider (copy-sample.js) never came into this repository, so the old check
// stopped at its first line. The page's copy client follows the page's mode; in real mode every call asks the server's copy at
// /api/v3/copy. Here that server is FAKED in the browser (page.route): answers built from fixtures/copy-shapes.json, invented values only.
// The page itself is served as a static app (APP_BASE); its start read GET /api/v3/boot is faked as a signed-in person's, so the page is real.
// Prints one line per check (OK / BAD) and exits 1 when one line is BAD.
// BREAK=<name> node check-copy-client.mjs   proves a line can fail by planting a breach first:
//   nomake | eager | name | key | line | reason | status500 | nonet | nocache | stale | peek | pageerror | samplemode
// The line "a mode answer of sample leaves the page ... real" is breached in the page itself (data.js obeying mode "sample"), in a copy.
// APP_BASE sets the page address. No server is started or stopped; no live or paid service is reached.
import "./lib/env.mjs";
import path from "node:path";
import fs from "node:fs";
import os from "node:os";
import { fileURLToPath } from "node:url";
const here = path.dirname(fileURLToPath(import.meta.url));
const SHAPES = JSON.parse(fs.readFileSync(path.join(here, "fixtures/copy-shapes.json"), "utf8"));
const APP_BASE = process.env.APP_BASE || "http://localhost:5173/app/ui/index.html";
const BREAK = process.env.BREAK || "";
const pw = await import("playwright");
const { chromium } = pw.default || pw;
const kill = setTimeout(() => {
  console.log("HARD TIMEOUT");
  process.exit(3);
}, 170000);

let bad = 0,
  n = 0;
const say = (name, ok, extra) => {
  n++;
  if (!ok) bad++;
  console.log((ok ? "OK  " : "BAD ") + name + (ok ? "" : " -> " + JSON.stringify(extra).slice(0, 400)));
  return ok;
};
const load = () =>
  os
    .loadavg()
    .map(x => x.toFixed(1))
    .join(" ");

/* the keys of an object against a list of the shapes file; a key ending with ? may be absent */
function keysOk(obj, listName) {
  const spec = SHAPES[listName];
  if (!spec) return "no list " + listName;
  if (!obj || typeof obj !== "object" || Array.isArray(obj)) return listName + ": not an object";
  const need = spec.filter(k => !k.endsWith("?")),
    opt = spec.filter(k => k.endsWith("?")).map(k => k.slice(0, -1)),
    have = Object.keys(obj);
  const miss = need.filter(k => !have.includes(k)),
    extra = have.filter(k => !need.includes(k) && !opt.includes(k));
  return miss.length || extra.length
    ? listName + ": missing " + JSON.stringify(miss) + " extra " + JSON.stringify(extra)
    : null;
}
/* an object with exactly the required keys of a list (invented values) */
const shape = (list, fill = {}) =>
  Object.fromEntries(SHAPES[list].filter(k => !k.endsWith("?")).map(k => [k, k in fill ? fill[k] : null]));

/* the faked server's answers, in the contract's shapes */
const LINE = shape("personLine", {
  id: "candidate:1",
  kind: "candidate",
  name: "Invented Orla Vance",
  short: "Orla Vance",
  skills: [],
  languages: [],
  state: { code: 1, label: "Invented state" }
});
if (BREAK === "line") delete LINE.short;
const STATUS = shape("status", {
  mode: "real",
  available: true,
  run: null,
  counts: shape("status.counts", { candidate: 1, resource: 0, removedPeople: 0 })
});
if (BREAK === "key") delete STATUS.counts.removedPeople;
const PEOPLE = shape("peoplePage", {
  mode: "real",
  available: true,
  total: 1,
  offset: 0,
  limit: 50,
  tookMs: 1,
  people: [LINE]
});
const NOT_HELD = { mode: "real", available: false, reason: "the copy does not hold this record" };

const b = await chromium.launch({ headless: true });
const ctx = await b.newContext({ viewport: { width: 1440, height: 800 } });
const pg = await ctx.newPage();
pg.setDefaultTimeout(30000);
const errs = [];
pg.on("pageerror", e => errs.push("PAGEERROR " + String(e).slice(0, 200)));
let mode500 = true,
  hits = 0,
  calls = 0;
/* the start read of a signed-in person: status 200, no stored document, the CRM's mode answer and the sign-in part */
await pg.route(
  u => new URL(u).pathname === "/api/v3/boot",
  r =>
    r.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        status: 200,
        docs: {},
        at: {},
        me: { userId: "invented-user", email: "orla@example.com" },
        crm: { status: 200, body: { mode: "real", available: true, reason: null } },
        signin: { status: 200, body: { data: { access: "member" } } }
      })
    })
);
await pg.route(
  u => /^\/api\/v3\/(copy|crm-sync)(\/|$)/.test(new URL(u).pathname),
  r => {
    hits++;
    const p = new URL(r.request().url()).pathname;
    if (mode500)
      return r.fulfill({
        status: 500,
        contentType: "application/json",
        body: JSON.stringify({ error: { code: "internal", message: "invented failure of the faked server" } })
      });
    calls++;
    if (p === "/api/v3/copy")
      return r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(STATUS) });
    if (p === "/api/v3/copy/people")
      return r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(PEOPLE) });
    if (p === "/api/v3/copy/person")
      return BREAK === "reason"
        ? r.fulfill({ status: 404, contentType: "application/json", body: "{}" })
        : r.fulfill({ status: 404, contentType: "application/json", body: JSON.stringify(NOT_HELD) });
    return r.fulfill({
      status: 404,
      contentType: "application/json",
      body: JSON.stringify({ available: false, reason: "invented: no such route" })
    });
  }
);
await pg.route(
  u => /^\/api\//.test(new URL(u).pathname) && !/^\/api\/v3\/(boot|copy|crm-sync)(\/|$|\?)/.test(new URL(u).pathname),
  r => r.fulfill({ status: 404, contentType: "application/json", body: '{"error":{"code":"not-found"}}' })
);
const addr = new URL(APP_BASE);
if (BREAK === "samplemode") addr.searchParams.set("nostore", "1"); /* the breach: the test address keeps its sample */
await pg.goto(addr.toString(), { waitUntil: "load" });
await pg.waitForTimeout(800);
console.log("ADDRESS " + APP_BASE + " load " + load());
const J = async fn =>
  JSON.parse(await pg.evaluate(async f => JSON.stringify(await new Function("return (" + f + ")")()()), fn.toString()));

if (BREAK === "nomake")
  await pg.evaluate(() => {
    delete window.moonshine.O01COPYMAKE;
  });
if (BREAK === "name")
  await pg.evaluate(() => {
    delete window.moonshine.O01COPY.peek;
  });
if (BREAK === "eager")
  await pg.evaluate(() => {
    window.moonshine.O01COPY.status();
  });
if (BREAK === "pageerror")
  await pg.evaluate(() => {
    setTimeout(() => {
      throw new Error("planted page error");
    }, 0);
  });
await pg.waitForTimeout(200);

/* 1 */
const has = await pg.evaluate(() => !!(window.moonshine.O01COPY && typeof window.moonshine.O01COPYMAKE === "function"));
if (!say("the page holds window.moonshine.O01COPY and window.moonshine.O01COPYMAKE", has, { has })) {
  console.log("RESULT: BAD, nothing to test");
  await b.close();
  process.exit(1);
}
/* 2 */
const lazy = await pg.evaluate(() => ({
  mode: window.moonshine.O01COPY.mode,
  page: window.moonshine.O01MODE && window.moonshine.O01MODE.mode
}));
/* (the old "nothing is made before the first call" was about the invented provider; in real mode Home asks the copy's counts at load) */
say(
  "a signed-in page is real and its copy client is real (the client follows the page's mode)",
  lazy.mode === "real" && lazy.page === "real",
  { ...lazy, hits }
);
/* 3 */
const keys = await pg.evaluate(() => Object.keys(window.moonshine.O01COPY).sort());
say(
  "the contract holds every name",
  ["activity", "client", "clients", "forget", "mode", "peek", "people", "person", "proposals", "status", "sync"].every(
    k => keys.includes(k)
  ),
  keys
);

/* 4, 5: a server answer of 500 (the faked server fails every route) */
const real = await J(async () => {
  const mk = window.moonshine.O01COPYMAKE({ mode: "real" }),
    out = {};
  const names = ["status", "people", "person", "clients", "client", "proposals", "activity"];
  const args = {
    status: [],
    people: [{ q: "x" }],
    person: ["candidate:1"],
    clients: [{}],
    client: [{ id: "company:1" }],
    proposals: ["company:1", 0],
    activity: ["company:1", 0]
  };
  for (const k of names) {
    try {
      const a = await mk[k].apply(mk, args[k]);
      out[k] = { available: a.available, reason: typeof a.reason };
    } catch (e) {
      out[k] = { threw: String(e) };
    }
  }
  try {
    const a = await mk.sync.start("manual");
    out.syncStart = a.available;
  } catch (e) {
    out.syncStart = "threw";
  }
  return { mode: mk.mode, out };
});
if (BREAK === "status500")
  real.out.people = { available: true, reason: "undefined" }; /* the breach: one call reads a 500 as an answer */
say(
  "real mode: a server answer of 500 resolves { available: false, reason } for every call, and none throws",
  real.mode === "real" &&
    Object.keys(real.out)
      .filter(k => k !== "syncStart")
      .every(k => real.out[k].available === false && real.out[k].reason === "string") &&
    real.out.syncStart === false,
  real
);
const before = hits;
if (BREAK !== "nonet")
  await J(async () => {
    const mk = window.moonshine.O01COPYMAKE({ mode: "real" });
    await mk.status();
    return 1;
  });
else
  await J(async () => {
    const mk = window.moonshine.O01COPYMAKE({
      mode: "real",
      fetch: () => Promise.resolve({ ok: false, status: 500, json: () => Promise.resolve({}) })
    });
    await mk.status();
    return 1;
  });
say("real mode: a call reaches the server's route (the page asked, nothing was invented)", hits > before, {
  before,
  after: hits
});

/* 6, 7, 8: the faked server answers */
mode500 = false;
const st = await J(async () => {
  const mk = window.moonshine.O01COPYMAKE({ mode: "real" });
  return await mk.status();
});
const stErr = [keysOk(st, "status"), keysOk(st.counts, "status.counts")].filter(Boolean);
say("status: the answer has the keys of the shapes file (status, status.counts)", stErr.length === 0, stErr);
const pp = await J(async () => {
  const mk = window.moonshine.O01COPYMAKE({ mode: "real" });
  return await mk.people({ q: "orla" });
});
const ppErr = [keysOk(pp, "peoplePage"), ...(pp.people || []).map(l => keysOk(l, "personLine"))].filter(Boolean);
say(
  "people: the page and its lines have the keys of the shapes file",
  ppErr.length === 0 && (pp.people || []).length === 1,
  ppErr
);
const pe = await J(async () => {
  const mk = window.moonshine.O01COPYMAKE({ mode: "real" });
  return await mk.person("candidate:999");
});
say(
  "person: an unknown id answers { available: false } with the server's reason 'the copy does not hold this record'",
  pe.available === false && !keysOk(pe, "notAvailable") && /does not hold/.test(pe.reason || ""),
  pe
);

/* 9: the cache */
calls = 0;
const cacheSrc = (async () => {
  const mk = window.moonshine.O01COPYMAKE({ mode: "real" });
  await mk.people({ q: "same" });
  FORGET;
  await mk.people({ q: "same" });
  await mk.people({ q: "same", slot: "x" });
  return { kept: !!mk.peek("people", { q: "same" }) };
})
  .toString()
  .replace("FORGET", BREAK === "nocache" ? "mk.forget()" : "0");
const cache = await J(cacheSrc);
say("real mode: an answer is kept per exact query (3 identical calls make 1 network call)", calls === 1 && cache.kept, {
  calls,
  cache
});

/* 10: a newer call in the same slot */
const staleSrc = (async () => {
  const O = window.moonshine.O01COPYMAKE({ mode: "real" });
  const a = O.people({ q: "alpha" }, "s1"),
    c = O.people({ q: "beta" }, SLOT2),
    d = O.people({ q: "gamma" }, "other");
  return { a: await a, c: !!(await c).people, d: !!(await d).people };
})
  .toString()
  .replace("SLOT2", BREAK === "stale" ? '"s-elsewhere"' : '"s1"');
const stale = await J(staleSrc);
say(
  "a second call with the same slot makes the first resolve { stale: true }; another slot is left alone",
  stale.a && stale.a.stale === true && stale.c && stale.d,
  stale
);

/* 11: peek and forget */
const peekSrc = (async () => {
  const O = window.moonshine.O01COPYMAKE({ mode: "real" });
  const q = { q: "kept text" };
  const before = O.peek("people", q);
  await O.people(q);
  const mid = O.peek("people", q);
  FORGET;
  const after = O.peek("people", q);
  return { before, mid: !!mid, after };
})
  .toString()
  .replace("FORGET", BREAK === "peek" ? "0" : "O.forget()");
const kept = await J(peekSrc);
say(
  "peek answers null before a call, the kept answer after, and null after forget()",
  kept.before === null && kept.mid && kept.after === null,
  kept
);

/* 13 (round 3): a mode answer that says "sample" (agreement points 5 and 7) never brings the sample back: the page and its
   copy client stay real. A second page whose start read carries crm { mode: "sample", available: true }. */
const pg2 = await ctx.newPage();
await pg2.route(
  u => /^\/api\//.test(new URL(u).pathname),
  r =>
    new URL(r.request().url()).pathname === "/api/v3/boot"
      ? r.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            status: 200,
            docs: {},
            at: {},
            me: { userId: "invented-user", email: "orla@example.com" },
            crm: { status: 200, body: { mode: "sample", available: true, reason: null } },
            signin: { status: 200, body: { data: { access: "member" } } }
          })
        })
      : r.fulfill({ status: 404, contentType: "application/json", body: '{"error":{"code":"not-found"}}' })
);
await pg2.goto(APP_BASE, { waitUntil: "load" });
await pg2.waitForTimeout(600);
const sm = await pg2.evaluate(() => ({
  page: window.moonshine.O01MODE && window.moonshine.O01MODE.mode,
  copy: window.moonshine.O01COPY && window.moonshine.O01COPY.mode
}));
say('a mode answer of "sample" leaves the page and its copy client real', sm.page === "real" && sm.copy === "real", sm);
await pg2.close();

/* 12 */
const own = errs.filter(e => !/status of (500|404)/.test(e));
say("0 page errors (the faked 500 and 404 answers of the test itself left out)", own.length === 0, own.slice(0, 3));
console.log((bad ? "BAD " : "OK  ") + (n - bad) + " of " + n + " checks pass, load " + load());
await b.close();
clearTimeout(kill);
process.exit(bad ? 1 : 0);
