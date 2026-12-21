// node journeys/seed-drives/check-page-store.mjs   (lane page-store: the page half's own page test, agreement of the page and the server)
// Two parts of the page, in a real browser, with the server FAKED in the page (page.route), invented data only:
//   the mode block of public/app/ui/data.js (window.moonshine.O01MODE) and the read of a stored document, public/app/ui/store.js readStored
//   (with listOf, the sound list a screen walks).
// The page is served as a static app (APP_BASE); each case opens it once with its own faked start read GET /api/v3/boot.
// Prints one line per check (OK / BAD) and exits 1 when one line is BAD. BREAK=<case> plants a breach in the faked answer
// to show that line can fail: 401 | crm500 | sample | boot500 | nostore | items | notobject | line | listof. The line "no page error
// and the page draws" is breached in the page itself (store.js reading s.d without sound()), in a copy.
import "./lib/env.mjs";
import path from "node:path";
import os from "node:os";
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

const ME = { userId: "invented-user", email: "orla@example.com" },
  SIGNIN = { status: 200, body: { data: { access: "member" } } };
const CRM_OK = { status: 200, body: { mode: "real", available: false, reason: "no CRM is connected" } };
const boot = o => ({ status: 200, docs: {}, at: {}, me: ME, crm: CRM_OK, signin: SIGNIN, ...o });
const NEED = {
  uid: "need-pt-1",
  id: "need-pt-1",
  need: "Invented sound need",
  client: "Brivane Group",
  clientTeam: "Data platform",
  own: [],
  closes: "2027-03-31",
  state: "searching",
  mine: true,
  found: 0,
  people: []
};

const b = await chromium.launch({ headless: true });
/* one case: the start read answers `answer` (HTTP status `http`); returns what the page made of it */
async function open(name, http, answer, query = "") {
  const ctx = await b.newContext({ viewport: { width: 1440, height: 800 } });
  const pg = await ctx.newPage();
  const errs = [];
  let welcome = 0;
  pg.on("pageerror", e => errs.push(String(e).slice(0, 200)));
  /* the first lock (index.html, lane welcome) sends a visitor with no session to the Welcome page; that navigation is noted and
     stopped here, so the page's own second lock (data.js) can be read */
  await pg.route(
    u => new URL(u).pathname.startsWith("/app/welcome/"),
    r => {
      welcome++;
      return r.abort();
    }
  );
  /* the 401 case reads the SECOND lock alone: the page as served, with the first lock's sending step (location.replace to Welcome)
     made a note instead; nothing else of index.html changes */
  if (name === "401")
    await pg.route(
      u => new URL(u).pathname.endsWith("/app/ui/index.html"),
      async r => {
        const res = await r.fetch();
        const html = await res.text();
        const cut = html.replace('location.replace("/app/welcome/index.html")', "window.__welcome = 1");
        r.fulfill({
          response: res,
          body: cut,
          headers: { ...res.headers(), "content-type": "text/html; charset=utf-8" }
        });
      }
    );
  await pg.route(
    u => /^\/api\//.test(new URL(u).pathname),
    r => {
      const p = new URL(r.request().url()).pathname;
      if (p === "/api/v3/boot")
        return r.fulfill({
          status: http,
          contentType: "application/json",
          body: typeof answer === "string" ? answer : JSON.stringify(answer)
        });
      return r.fulfill({ status: 404, contentType: "application/json", body: '{"error":{"code":"not-found"}}' });
    }
  );
  const addr = new URL(APP_BASE);
  if (query) for (const [k, v] of new URLSearchParams(query)) addr.searchParams.set(k, v);
  await pg.goto(addr.toString(), { waitUntil: "load" });
  await pg.waitForTimeout(700);
  const got = await pg.evaluate(() => {
    const S = window.moonshine.AppStore,
      M = window.moonshine.O01MODE || null;
    const needs = S && S.get ? S.get("x.needs", [], "1.2") : null,
      searches = S && S.get ? S.get("x.searches", [], "1.2") : null;
    return {
      mode: M && M.mode,
      available: M && M.available,
      unread: M && M.unread,
      part: (M && M.part) || null,
      line: (document.getElementById("app-store-badge") || {}).textContent || "",
      unreadable: S && S.unreadable ? S.unreadable() : null,
      needs: Array.isArray(needs)
        ? needs.map(x => (x && typeof x === "object" ? "object" : x === null ? "null" : typeof x))
        : needs,
      searchRuns: Array.isArray(searches) ? searches.map(s => (s && "runs" in s ? typeof s.runs : "absent")) : searches,
      listOf:
        S && S.listOf
          ? [
              S.listOf(3, "pt.list", Array.isArray).length,
              S.listOf([[1, 2], null, "x"], "pt.list2", Array.isArray).length
            ]
          : null,
      firstLock: window.__welcome || 0,
      sample: [
        "Northvale Grid",
        "Helix Biologics",
        "Fresco Market Group",
        "Matteo Corradini",
        "Sign in again to"
      ].filter(s => document.body.textContent.includes(s)),
      view: ((document.querySelector("#view") || {}).innerText || "").trim().length
    };
  });
  await ctx.close();
  console.log("CASE " + name + " " + JSON.stringify({ ...got, welcome, errors: errs }));
  return { ...got, welcome, errors: errs };
}

/* the mode block */
let r = await open("401", 200, BREAK === "401" ? boot({}) : { status: 401 });
say(
  "start read 401 (no person signed in), the second lock alone: mode real, available false, no line, no sample text in the page",
  r.firstLock === 1 &&
    r.mode === "real" &&
    r.available === false &&
    !r.unread &&
    r.line === "" &&
    r.sample.length === 0,
  r
);
r = await open(
  "crm500",
  200,
  boot({
    crm: { status: BREAK === "crm500" ? 200 : 500, body: BREAK === "crm500" ? { mode: "real", available: true } : null }
  })
);
say(
  "start read 200, the mode answer 500: real, and the line names the CRM's part, not the app's data",
  r.mode === "real" && r.part === "crm" && r.line === "The CRM's state could not be read. Your own data is shown.",
  r
);
r = await open(
  "sample",
  200,
  boot({ crm: { status: 200, body: { mode: "sample", available: true } } }),
  BREAK === "sample" ? "nostore=1" : ""
);
say('a mode answer of "sample" leaves the page real', r.mode === "real", r);
r = await open("boot500", BREAK === "boot500" ? 200 : 500, BREAK === "boot500" ? boot({}) : '{"error":"invented"}');
say(
  'start read 500: real, unread, the line "The app\'s data could not be read."',
  r.mode === "real" && r.unread === true && r.line === "The app's data could not be read.",
  r
);
r = await open("nostore", 200, boot({}), BREAK === "nostore" ? "" : "nostore=1");
say("nostore=1 (the test address): the sample mode, as before", r.mode === "sample", r);

/* readStored */
const docs = {
  "x.needs": { v: "1.2", d: BREAK === "items" ? [NEED] : [42, null, "x", NEED] },
  "x.searches": { v: "1.2", d: [{ id: "s-pt-1", name: "Invented search", runs: 1 }] },
  "x.tasks": { v: "1.2", d: BREAK === "notobject" ? [] : "nonsense" }
};
r = await open("items", 200, boot({ docs: BREAK === "line" ? {} : docs }));
say(
  'a stored list keeps only its object items: 1 need of [42, null, "x", need]; the key is named',
  JSON.stringify(r.needs) === '["object"]' && (r.unreadable || []).includes("x.needs"),
  r
);
say("a stored list's items: no page error and the page draws", r.errors.length === 0 && r.view > 0, r);
say(
  "a stored document that is not the page's kind is left out and named (x.tasks a text)",
  (r.unreadable || []).includes("x.tasks"),
  r
);
say("the one plain line when a stored document could not be read", r.line === "The app's data could not be read.", r);
r = await open("listof", 200, boot({}));
const lo = BREAK === "listof" ? [1, 1] : r.listOf;
say(
  "listOf: a value that is not a list is read as []; a list keeps only the items the screen accepts",
  JSON.stringify(lo) === "[0,1]",
  { listOf: lo }
);
console.log(
  "RUNS of the planted search (no seed shape; screen-searches.js reads it through listOf): " +
    JSON.stringify(r.searchRuns)
);
console.log((bad ? "BAD " : "OK  ") + (n - bad) + " of " + n + " checks pass, load " + load());
await b.close();
clearTimeout(kill);
process.exit(bad ? 1 : 0);
