// the person page) is listed on that need's People tab after a reload. Runs on the REAL front over the invented database (no store answered inside
// the page): every document is read and written in a store scope of its own (?store=<scope>, store.js), never in the normal documents.
// It makes, through the app's own code, one invented real need (the template of New need, window.moonshine.O01NEEDTPL.blank) and one invented person from
// CRM (X.crm.add, as the People page's CRM list does), reloads, adds the person to the need with the person page's buttons, reloads, and opens
// the need's People tab. It reads what is stored (GET /api/v3/state?scope=<scope>) and what the tab shows.
// APP_REAL (default http://localhost:5248/app/ui/index.html). EMPTY_PUB=<folder>: serve that copy of public/ (the red run), /api to APP_REAL.
// HIDE=off: data.js is served with HIDE_SAMPLE = false. Every address carries nopdl=1; nothing leaves this computer. Invented data only.
import "./lib/env.mjs";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
const pw = await import("playwright");
const { chromium } = pw.default || pw;
const kill = setTimeout(() => {
  console.log("HARD TIMEOUT");
  process.exit(3);
}, 180000);
let REAL = process.env.APP_REAL || "http://localhost:5248/app/ui/index.html";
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
        { host: up.hostname, port: up.port, path: q.url, method: q.method, headers: { ...q.headers, host: up.host } },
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
let srv = null;
if (process.env.EMPTY_PUB) [srv, REAL] = await serve(path.resolve(process.env.EMPTY_PUB), REAL);
const SC = process.env.SCOPE || "es6c" + Date.now().toString(36).slice(-8),
  HIDEOFF = process.env.HIDE === "off";
console.log(
  `store scope: ${SC}${HIDEOFF ? " (HIDE=off)" : ""}${process.env.EMPTY_PUB ? " (files of " + process.env.EMPTY_PUB + ")" : ""}`
);
const b = await chromium.launch({ headless: true }),
  ctx = await b.newContext({ viewport: { width: 1440, height: 900 } }),
  pg = await ctx.newPage();
pg.setDefaultTimeout(6000);
const errs = [];
pg.on("pageerror", e => errs.push(String(e.message).slice(0, 200)));
await pg.route(
  u => !/^(localhost|127\.0\.0\.1)$/.test(new URL(u).hostname),
  r => r.abort()
);
/* no AI, no people search, no outside service: answered 503 here (the page's other /api calls go to the server of the invented database) */
await pg.route(
  u => /^\/api\/v3\/(ai\/|people-search)/.test(new URL(u).pathname),
  r =>
    r.fulfill({
      status: 503,
      contentType: "application/json",
      body: JSON.stringify({ error: { code: "unavailable" } })
    })
);
if (HIDEOFF)
  await pg.route(
    u => new URL(u).pathname.endsWith("/app/ui/data.js"),
    async r => {
      const res = await r.fetch(),
        t = await res.text();
      if (!t.includes("const HIDE_SAMPLE = true;")) errs.push("the switch line is not in data.js");
      return r.fulfill({
        status: 200,
        contentType: "text/javascript",
        body: t.replace("const HIDE_SAMPLE = true;", "const HIDE_SAMPLE = false;")
      });
    }
  );
let bad = 0,
  n = 0;
const say = (ok, l, x) => {
  n++;
  if (!ok) bad++;
  console.log((ok ? "OK  " : "BAD ") + l + (x === undefined ? "" : " " + JSON.stringify(x).slice(0, 700)));
};
const go = async (view, arg) => {
  await pg.goto(REAL + `?view=${view}${arg ? "&" + arg : ""}&nopdl=1&store=${SC}`, { waitUntil: "load" });
  await pg.waitForTimeout(2200);
};
const ev = (f, a) => pg.evaluate(f, a).catch(e => ({ evalErr: String(e.message).slice(0, 200) }));
const stored = () =>
  ev(async sc => {
    const r = await fetch("/api/v3/state?scope=" + encodeURIComponent(sc));
    const j = await r.json();
    return {
      status: r.status,
      needs: j.docs && j.docs["x.needs"],
      ui: j.docs && j.docs["x.ui"],
      people:
        j.docs && j.docs.data && j.docs.data.d && Array.isArray(j.docs.data.d.people)
          ? j.docs.data.d.people.map(p => p && p.bo && p.bo.id)
          : null
    }; /* a stored document is { v, d } */
  }, SC);
const PID = "candidate:990061",
  TITLE = "Invented role Gamma";

/* 1. a real need and a person, made by the app's own code, in this scope */
await go("o01-home");
const made = await ev(
  async ([pid, title]) => {
    const X = window.moonshine.O01X,
      ST = window.moonshine.AppStore;
    if (!X || !ST || ST.off || !ST.scope) return { no: true, off: ST && ST.off, scope: ST && ST.scope };
    const nd = window.moonshine.O01NEEDTPL.blank(X);
    Object.assign(nd, {
      need: title,
      client: "Invented Client Wren",
      clientTeam: "",
      state: "running",
      own: [],
      mine: true,
      i: X.needs.length,
      boId: "opportunity:990061",
      people: []
    });
    X.needs.push(nd);
    X.save("needs");
    X.ui.open = nd.i;
    X.save("ui");
    const p = X.crm.add({
      id: pid,
      kind: "candidate",
      name: "Invented Person Nine",
      first: "Invented",
      last: "Person Nine",
      title: "Invented planner",
      company: "Invented Co"
    });
    await ST.flush();
    return { place: nd.i, person: !!p, real: X.real, scope: ST.scope };
  },
  [PID, TITLE]
);
say(
  !made.no && made.real === true && made.person && made.scope === SC,
  "C1 setup: in real mode, a real need and an invented person from CRM are made and stored in the test's own scope",
  made
);
const s1 = await stored();
const place = made.place;
say(
  s1.status === 200 &&
    s1.needs &&
    s1.needs.d &&
    s1.needs.d[place] &&
    s1.needs.d[place].need === TITLE &&
    (s1.people || []).includes(PID),
  "C1 setup: the server holds the need (x.needs) and the person (data) in this scope",
  { status: s1.status, places: s1.needs && s1.needs.d && s1.needs.d.length, people: (s1.people || []).length }
);

/* 2. reload; the person page: "Add to a need", the need, "Add" */
await go("o01-home");
const pi = await ev(pid => window.moonshine.APP.P.findIndex(p => p && p.bo && p.bo.id === pid), PID);
await go("o01-person", "p=" + pi);
const log = [];
await pg
  .click("#view [data-pn-add]", { timeout: 4000 })
  .catch(e => log.push("no Add to a need: " + String(e.message).slice(0, 60)));
await pg.waitForTimeout(500);
await pg
  .click(`[data-pn-to="${place}"]`, { timeout: 3000 })
  .catch(e => log.push("no line for the need: " + String(e.message).slice(0, 60)));
await pg.waitForTimeout(300);
await pg.click("[data-pn-ok]", { timeout: 3000 }).catch(e => log.push("no Add: " + String(e.message).slice(0, 60)));
await pg.waitForTimeout(500);
await pg.waitForTimeout(350);
if (await pg.$("[data-rs-pop]")) {
  await pg.click("[data-rs-pop] [data-rs-all] input, [data-rs-pop] [data-rs-ln='0'] input");
  await pg.keyboard.type("Invented reason", { delay: 10 });
  await pg.waitForTimeout(150);
  await pg.click("[data-rs-pop] .o01rs-dh b");
  await pg.waitForTimeout(150);
  await pg.click("[data-rs-pop] [data-rs-ok]");
  await pg.waitForTimeout(600);
}
await ev(() => window.moonshine.AppStore.flush());
await pg.waitForTimeout(500);
const s2 = await stored(),
  rec = s2.needs && s2.needs.d ? s2.needs.d[place] : null;
say(
  log.length === 0 && !!rec && Array.isArray(rec.added) && rec.added.some(a => a.id === PID),
  "C1 the person page's Add to a need stores the person on the need (x.needs, its 'added' list, by person id)",
  { log, person: pi, added: rec && rec.added, people: rec && rec.people }
);

/* 3. reload; the need's People tab */
await go("o01-need", "tab=people");
const r3 = await ev(
  ([pid, place]) => {
    const X = window.moonshine.O01X,
      K = window.moonshine.APP,
      t = (document.querySelector("#view") || {}).innerText || "";
    const n = X.needs[place] || {};
    return {
      open: X.open === n,
      title: n.need,
      added: (n.added || []).map(a => a.id),
      people: n.people,
      inP: K.P.findIndex(p => p && p.bo && p.bo.id === pid),
      shown: t.includes("Invented Person Nine"),
      rows: document.querySelectorAll("#view [data-t-row], #view .o01nt-row").length
    };
  },
  [PID, place]
);
say(
  r3.open && r3.added.includes(PID) && r3.inP >= 0 && r3.shown && errs.length === 0,
  "C1 after a reload, the need's People tab lists the person added to it",
  { ...r3, errs: errs.slice(0, 3) }
);
/* 4. the person page after the reload says the person is in the need (its own reading of 'added') */
await go("o01-person", "p=" + r3.inP);
const t4 = await ev(t => ((document.querySelector("#view") || {}).innerText || "").includes(t), TITLE);
say(t4 === true, "C1 after a reload, the person page lists the need", { t4 });
clearTimeout(kill);
await b.close();
if (srv) srv.close();
console.log(`RESULT: ${n - bad} of ${n} steps OK; ${bad} bad`);
process.exit(bad ? 1 : 0);
