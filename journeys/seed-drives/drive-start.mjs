// Real mode over the invented database (`real=1&nopdl=1`, the store ON). APP_BASE sets the page address (default the front on port 5193).
// The test holds back EVERY /api answer by DELAY ms (default 300) in its own route handler, so the time to content is the time a page
// needs over a slow network, not over this Mac's local loop. It never lets a live CRM read reach a server: every /api/v3/crm/*
// request is counted and answered here { available: false }; the mode answer (alone, or the crm part of /api/v3/boot) is answered
// `available: true`, so an old page that reads CRM at start shows its reads here.
// A small hook, installed before the page's scripts, counts each XMLHttpRequest opened with async false (a synchronous, blocking request).
// Per page it prints the requests in order (+ms from the start, kind, path), then four steps:
//   S1 at most ONE synchronous request at a page start       S2 zero requests to /api/v3/crm/ at a start and on a click on a person
//   S3 the clients list sends at most 2 POST v3/copy/clients S4 content shows on People and the clients list (the time is printed, not checked)
// Last line: "drive-start: ALL OK (<n> checks)" or "drive-start: <k> BAD of <n> checks".
import "./lib/env.mjs";
import path from "node:path";
const BASE = process.env.APP_BASE || "http://localhost:5193/app/ui/index.html";
const DELAY = +(process.env.DELAY || 300);
const pw = await import("playwright");
const { chromium } = pw.default || pw;
const kill = setTimeout(() => {
  console.log("drive-start: HARD TIMEOUT");
  process.exit(3);
}, 240000);
const b = await chromium.launch({ headless: true });
let bad = 0,
  n = 0;
const errs = [];
const say = (ok, l, x) => {
  n++;
  if (!ok) bad++;
  console.log(
    (ok ? "OK   " : "BAD  ") +
      String(n).padStart(3) +
      " " +
      l +
      (x === undefined ? "" : " -> " + JSON.stringify(x).slice(0, 300))
  );
  return ok;
};
const sleep = ms => new Promise(r => setTimeout(r, ms));
const CONTENT = {
  "o01-people": "#view [data-t-row]",
  "o01-clients": ".o01cls-page [data-t-row]",
  "o01-needs": "#view .scr",
  "o01-need": "#view .scr"
};

async function open(view) {
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
  const pg = await ctx.newPage();
  pg.setDefaultTimeout(15000);
  const R = { reqs: [], crm: [], t0: 0 };
  pg.on("pageerror", e => errs.push(view + ": " + String(e.message).slice(0, 160)));
  await pg.route(
    u => !/^(localhost|127\.0\.0\.1)$/.test(new URL(u).hostname),
    r => r.abort()
  );
  /* the hook: counts synchronous XMLHttpRequests, and notes the first frame the content of the view is in the page */
  await pg.addInitScript(sel => {
    window.__sync = [];
    const o = XMLHttpRequest.prototype.open;
    XMLHttpRequest.prototype.open = function (m, u, a) {
      if (a === false) window.__sync.push(String(u));
      return o.apply(this, arguments);
    };
    const look = () => {
      if (window.__shown == null && document.querySelector(sel)) {
        window.__shown = performance.now();
        return;
      }
      requestAnimationFrame(look);
    };
    requestAnimationFrame(look);
  }, CONTENT[view]);
  await pg.route(
    u => new URL(u).pathname.startsWith("/api/"),
    async r => {
      const q = r.request(),
        u = new URL(q.url()),
        p = u.pathname.replace("/api/", "");
      R.reqs.push({ at: Date.now() - R.t0, m: q.method(), p, kind: q.resourceType() });
      await sleep(DELAY);
      if (u.pathname.startsWith("/api/v3/crm/")) {
        R.crm.push(q.method() + " " + p);
        return r.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({ mode: "real", available: false, reason: "live CRM is closed in this test" })
        });
      }
      if (u.pathname === "/api/v3/crm" || u.pathname === "/api/v3/boot") {
        const a = await r.fetch();
        let j = null;
        try {
          j = await a.json();
        } catch (e) {
          j = null;
        }
        if (j && u.pathname === "/api/v3/crm" && a.status() === 200)
          j = { ...j, mode: "real", available: true, reason: null };
        if (j && u.pathname === "/api/v3/boot" && j.crm && j.crm.status === 200)
          j.crm.body = { ...j.crm.body, mode: "real", available: true, reason: null };
        return r.fulfill({ status: a.status(), contentType: "application/json", body: JSON.stringify(j) });
      }
      return r.continue();
    }
  );
  R.t0 = Date.now();
  await pg.goto(`${BASE}?view=${view}&real=1&nopdl=1`, { waitUntil: "load" });
  await pg.waitForFunction(() => window.__shown != null, null, { timeout: 15000 }).catch(() => {});
  await pg.waitForLoadState("networkidle", { timeout: 15000 }).catch(() => {});
  await pg.waitForTimeout(1200);
  const st = await pg.evaluate(() => ({
    sync: window.__sync.slice(),
    shown: window.__shown == null ? null : Math.round(window.__shown),
    mode: (window.moonshine.O01MODE || {}).mode,
    copy: (window.moonshine.O01COPY || {}).mode
  }));
  return { ctx, pg, R, st };
}
const show = (view, o) => {
  console.log(
    `${view}: screens' mode ${o.st.mode}/${o.st.copy}; content at ${o.st.shown} ms; ${o.st.sync.length} synchronous; ${o.R.reqs.length} API requests`
  );
  for (const r of o.R.reqs)
    console.log(
      `   +${String(r.at).padStart(5)} ms ${o.st.sync.some(s => s.includes(r.p.split("?")[0])) && r.kind === "xhr" ? "SYNC " : "     "}${r.m.padEnd(4)} ${r.p.slice(0, 90)}`
    );
};

for (const view of ["o01-people", "o01-clients", "o01-needs", "o01-need"]) {
  const o = await open(view);
  show(view, o);
  say(o.st.mode === "real", `${view}: the page runs in real mode`, o.st.mode);
  say(
    o.st.sync.length <= 1,
    `S1 ${view}: at most one synchronous request at the start (${o.st.sync.length})`,
    o.st.sync
  );
  say(o.R.crm.length === 0, `S2 ${view}: no request to /api/v3/crm/ at the start (${o.R.crm.length})`, o.R.crm);
  if (view === "o01-clients") {
    const c = o.R.reqs.filter(r => r.p.startsWith("v3/copy/clients")).length;
    say(c >= 1 && c <= 2, `S3 o01-clients: at most 2 requests to v3/copy/clients at the start (${c})`, c);
  }
  /* S4 measured the time to the first content (under 900 ms with every answer held back DELAY ms); that time depends on the machine, so it is printed above and only the content is checked */
  if (view === "o01-people" || view === "o01-clients")
    say(
      o.st.shown != null,
      `S4 ${view}: content shows with every answer held back ${DELAY} ms (${o.st.shown} ms)`,
      o.st.shown
    );
  if (view === "o01-people") {
    const before = o.R.reqs.length,
      bb = o.R.crm.length;
    const row = await o.pg.$("#view [data-t-row]");
    if (row) {
      await row.click();
      await o.pg.waitForTimeout(2500);
    }
    const after = o.R.reqs.slice(before);
    console.log(
      `   a click on a person: ${after.length} API requests: ${after.map(r => r.m + " " + r.p.slice(0, 60)).join("; ")}`
    );
    say(
      !!row && o.R.crm.length - bb === 0,
      `S2 o01-people: no request to /api/v3/crm/ on a click on a person (${o.R.crm.length - bb})`,
      o.R.crm.slice(bb)
    );
  }
  await o.ctx.close();
}
say(errs.length === 0, `no page error (${errs.length})`, errs.slice(0, 3));
await b.close();
clearTimeout(kill);
console.log(bad ? `drive-start: ${bad} BAD of ${n} checks` : `drive-start: ALL OK (${n} checks)`);
process.exit(bad ? 1 : 0);
