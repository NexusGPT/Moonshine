// The store is answered inside the page (as journeys/v3/drive-empty-view.mjs does): boot 404, state GET = the scenario, PUTs kept in memory,
// the mode answer (real, CRM not connected; or sample), the accounts; every other non-GET /api is answered 503; nothing leaves this computer.
// Real mode over invented people (fixtures/inbox-made-people.json: five invented people with invented CRM ids) and the three invented needs
// of fixtures/empty3-store-ideal.json. Invented data only; this file prints ids and counts, never a name.
// APP_BASE: the app in sample mode (opened with nostore=1: the page reads and writes no document); APP_REAL: the app in real mode.
// EMPTY_PUB=<folder>: serve that copy of public/ (the red runs).
// SIZES=1440x900,1280x800 (default). Every address carries nopdl=1.
import "./lib/env.mjs";
/* a load writes no document: a need stored without a uid gets one in the page only (data.js), written at the next save of the list */
const loadWrites = (docs, puts) => {
  const written = Object.keys(puts || {});
  return { ok: written.length === 0, written };
};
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
}, 280000);
let BASE = process.env.APP_BASE || "http://localhost:5249/app/ui/index.html",
  REAL = process.env.APP_REAL || "http://localhost:5250/app/ui/index.html";
const SIZES = (process.env.SIZES || "1440x900,1280x800").split(",").map(s => s.split("x").map(Number));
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
async function page(o) {
  const [w, h] = o.size || [1440, 900],
    ctx = await b.newContext({ viewport: { width: w, height: h } }),
    pg = await ctx.newPage();
  pg.setDefaultTimeout(6000);
  const P = { pg, ctx, errs: [], puts: {}, putLog: [] };
  pg.on("pageerror", e => P.errs.push(String(e.message).slice(0, 200)));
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
      if (m !== "GET" || p.startsWith("/api/v3/ai/") || p.startsWith("/api/v3/people-search"))
        return J(503, { error: { code: "unavailable", message: "not reached in this test" } });
      return r.continue();
    }
  );
  await pg.goto(
    (o.sample ? BASE : REAL) +
      `?view=${o.view || "o01-inbox"}${o.arg ? "&" + o.arg : ""}${o.sample ? "&nostore=1" : ""}&nopdl=1`,
    { waitUntil: "load", timeout: 20000 }
  );
  await pg.waitForTimeout(o.wait || 1500);
  return P;
}
const ev = (P, f, a) => P.pg.evaluate(f, a).catch(e => ({ evalErr: String(e.message).slice(0, 200) }));
const close = P => P.ctx.close();
const flush = async P => {
  await ev(P, () => window.moonshine.AppStore.flush());
  await P.pg.waitForTimeout(400);
};
const tap = async (P, sel) => {
  await P.pg.click(sel);
  await P.pg.waitForTimeout(450);
};
const FIX = f => JSON.parse(fs.readFileSync(path.join(here, "fixtures", f), "utf8"));
const IDEAL = FIX("empty3-store-ideal.json"),
  PEOPLE = FIX("inbox-made-people.json");
const clone = v => JSON.parse(JSON.stringify(v));
/* a store: the ideal store's needs and documents, the five invented people in the order asked (by CRM id), the inbox given */
const store = (order, inbox) => {
  const d = clone(IDEAL);
  const byId = new Map(PEOPLE.map(p => [p.bo.id, p]));
  d.data = clone(d.data);
  d.data.d.people = order.map(id => clone(byId.get(id)));
  if (inbox) d["x.inbox"] = { v: 1, d: inbox };
  else delete d["x.inbox"];
  return d;
};
const ORDER = ["bo-inv-1", "bo-inv-2", "bo-inv-3", "bo-inv-4", "bo-inv-5"],
  OTHER = ["bo-inv-5", "bo-inv-3", "bo-inv-1", "bo-inv-4", "bo-inv-2"],
  GONE = ["bo-inv-1", "bo-inv-3", "bo-inv-4", "bo-inv-5"];
const cEntry = need => ({
  unread: false,
  own: 0,
  status: "waiting",
  snooze: null,
  archived: false,
  need,
  added: false,
  person: null,
  replies: []
});
/* what the page shows: each thread row (its id, and the CRM id or sample id of the person it is drawn under), the Inbox's counts */
const shown = P =>
  ev(P, () => {
    const K = window.moonshine.APP,
      I = window.moonshine.O01INBOX,
      idOf = p => (p ? (p.bo && p.bo.id) || p.id || null : null);
    const th = I && I.threads ? I.threads(K) : [],
      rows = [...document.querySelectorAll("#view .o01ib-r[data-s-th]")].map(r => r.dataset.sTh);
    const under = {};
    th.forEach(t => {
      const el = document.querySelector(`#view .o01ib-r[data-s-th="${t.id}"]`);
      const g = el && el.closest(".o01ib-pg");
      const nm = t.name;
      const p = K.P.find(q => q && (q.short || q.name) === nm);
      under[t.id] = idOf(p);
    });
    return {
      threads: th.length,
      ids: th.map(t => t.id),
      waiting: I && I.waiting ? I.waiting(K) : null,
      rows,
      under,
      needs: Object.fromEntries(th.map(t => [t.id, t.need])),
      empty: !!document.querySelector('#view [data-e29-empty="inbox"]'),
      people: K.P.map(idOf)
    };
  });

for (const size of SIZES) {
  const SZ = size.join("x");
  /* (a) real mode: a made entry stored with no identity, at a place where a real person stands: no thread, no page error, two loads write nothing */
  {
    const docs = store(ORDER, { c: { "nt-0-ol-0": cEntry(0) }, made: [{ id: "nt-0-ol-0", p: 0, ch: "ol", need: 0 }] });
    const P = await page({ size, docs });
    const r = await shown(P);
    const errs = P.errs.slice();
    const w1 = Object.keys(P.puts);
    const a1 = { ...docs };
    for (const k of w1) a1[k] = P.puts[k];
    await close(P);
    const Q = await page({ size, docs: a1, view: "o01-home" });
    const w2 = Object.keys(Q.puts);
    const r2 = await ev(Q, () => window.moonshine.O01INBOX.waiting(window.moonshine.APP));
    errs.push(...Q.errs);
    await close(Q);
    say(
      r.threads === 0 && r.rows.length === 0 && r.empty,
      `(a) ${SZ} real mode, a stored made entry with no identity at place 0 (a real person stands there): no thread, the calm empty card`,
      r
    );
    say(errs.length === 0, `(a) ${SZ} no page error`, errs.slice(0, 2));
    const lw1 = loadWrites(docs, P.puts);
    say(lw1.ok && w2.length === 0, `(a) ${SZ} a first load (Inbox) and a second load (Home) write no document`, {
      first: w1,
      second: w2,
      lw1
    });
    say(
      r.waiting === 0 && r2 === 0,
      `(f) ${SZ} (a): the count of people who wait (Inbox and Home) does not count the entry that does not show`,
      { inbox: r.waiting, home: r2 }
    );
  }
  /* (b) real mode: a thread started through the sheet, then a reload with the people in another order: the thread shows under the same person */
  let started = null;
  {
    const seed = { id: "nt-seed", p: 1, ch: "ol", need: 0, who: "bo:bo-inv-2", mode: "real" },
      docs = store(ORDER, { c: { "nt-seed": cEntry(0) }, made: [seed] });
    const P = await page({ size, docs });
    const r0 = await shown(P);
    say(
      r0.threads === 1 && r0.under["nt-seed"] === "bo-inv-2",
      `(b) ${SZ} set-up: a made entry with an identity shows under its person`,
      r0
    );
    await tap(P, '#view .o01ib-r[data-s-th="nt-seed"]').catch(() => {});
    await tap(P, "#view .o01ib-cv [data-s-prof]").catch(() => {});
    await tap(P, "#view .o01ib-pp [data-s-nt]").catch(e =>
      P.errs.push("no New thread button: " + e.message.slice(0, 80))
    );
    await tap(P, '#view .o01ov [data-s-ntch="li"]').catch(e => P.errs.push("no channel: " + e.message.slice(0, 80)));
    await tap(P, "#view .o01ov [data-s-ntok]").catch(e => P.errs.push("no ok: " + e.message.slice(0, 80)));
    await flush(P);
    const inbox = (P.puts["x.inbox"] || {}).d;
    const added = inbox && Array.isArray(inbox.made) ? inbox.made.filter(m => m.id !== "nt-seed") : [];
    started = added[0] || null;
    const r1 = await shown(P);
    say(added.length === 1 && r1.threads === 2, `(b) ${SZ} the sheet starts one new thread, stored`, {
      added,
      threads: r1.threads
    });
    say(
      !!started && started.who === "bo:bo-inv-2" && started.mode === "real",
      `(I1) ${SZ} the stored entry names who it is with (the CRM id) and the mode`,
      started
    );
    say(P.errs.length === 0, `(b) ${SZ} no page error while starting`, P.errs.slice(0, 2));
    const after = { ...docs, "x.inbox": { v: 1, d: inbox } };
    await close(P);
    const docsO = { ...store(OTHER, null), "x.inbox": after["x.inbox"] };
    const Q = await page({ size, docs: docsO });
    const r2 = await shown(Q);
    say(
      !!started &&
        r2.ids.includes(started.id) &&
        r2.under[started.id] === "bo-inv-2" &&
        r2.under["nt-seed"] === "bo-inv-2" &&
        r2.threads === 2,
      `(b) ${SZ} reload with the people in another order: both threads show under the same person`,
      r2
    );
    const lwq = loadWrites(docsO, Q.puts);
    say(Q.errs.length === 0 && lwq.ok, `(b) ${SZ} the reload: no page error; it writes no document`, {
      errs: Q.errs.slice(0, 2),
      puts: Object.keys(Q.puts),
      lwq
    });
    await close(Q);
    /* (c) the same store with that person no longer in the list: no thread, nothing under another person */
    const docsG = { ...store(GONE, null), "x.inbox": after["x.inbox"] };
    const G = await page({ size, docs: docsG });
    const r3 = await shown(G);
    const w3 = Object.keys(G.puts);
    G.lw = loadWrites(docsG, G.puts);
    await close(G);
    say(
      r3.threads === 0 && r3.rows.length === 0 && r3.empty,
      `(c) ${SZ} reload with the person gone: no thread, nothing under another person`,
      r3
    );
    say(r3.waiting === 0 && G.lw.ok, `(f) ${SZ} (c): nothing waits; the load writes no document`, {
      waiting: r3.waiting,
      puts: w3,
      lw: G.lw
    });
  }
  /* (d) sample mode (nostore=1): the sheet starts a thread; the entry the page holds in its x.inbox names the sample's own id and the mode,
     the thread shows under that person, and the page sends no document (sample mode keeps nothing across a reload) */
  let sampleMade = null;
  {
    const P = await page({ size, sample: true, docs: {}, arg: "state=newthread" });
    const r0 = await shown(P);
    await tap(P, '#view .o01ov [data-s-ntch="li"]').catch(e => P.errs.push("no channel: " + e.message.slice(0, 80)));
    await tap(P, "#view .o01ov [data-s-ntok]").catch(e => P.errs.push("no ok: " + e.message.slice(0, 80)));
    await flush(P);
    const inbox = await ev(P, () => JSON.parse(JSON.stringify(window.moonshine.AppStore.get("x.inbox") || null)));
    sampleMade = inbox && inbox.made ? inbox.made[inbox.made.length - 1] : null;
    const r1 = await shown(P);
    say(
      !!sampleMade &&
        r1.threads === r0.threads + 1 &&
        sampleMade.mode === "sample" &&
        /^id:sample-/.test(String(sampleMade.who)),
      `(d, I1) ${SZ} sample mode: the sheet starts a thread, kept with the sample's own id and the mode`,
      { before: r0.threads, after: r1.threads, made: sampleMade }
    );
    const whoAt = sampleMade ? r1.people.indexOf(String(sampleMade.who).replace(/^(id|bo):/, "")) : -1;
    say(
      !!sampleMade &&
        whoAt >= 0 &&
        r1.under[sampleMade.id] === r1.people[whoAt] &&
        Object.keys(P.puts).length === 0 &&
        P.errs.length === 0,
      `(d) ${SZ} sample mode: the started thread shows under the person it names; the page writes no document; no page error`,
      {
        under: r1.under[sampleMade && sampleMade.id],
        who: sampleMade && sampleMade.who,
        puts: Object.keys(P.puts),
        errs: P.errs.slice(0, 2)
      }
    );
    await close(P);
  }
  /* (e) the made entries a sample page stored, opened in real mode: no thread */
  {
    const d = { c: {}, made: [] };
    if (sampleMade) {
      d.made.push(clone(sampleMade));
      d.c[sampleMade.id] = cEntry(0);
    }
    d.made.push({ id: "nt-1-li-0", p: 1, ch: "li", need: 0, who: "id:sample-2", mode: "sample" });
    d.c["nt-1-li-0"] = cEntry(0);
    const docs = store(ORDER, d);
    const P = await page({ size, docs });
    const r = await shown(P);
    const w = Object.keys(P.puts);
    say(
      r.threads === 0 && r.rows.length === 0 && r.empty && P.errs.length === 0,
      `(e) ${SZ} the made entries of a sample page, opened in real mode: no thread, no page error`,
      { r, errs: P.errs.slice(0, 2) }
    );
    const hm = await page({ size, docs, view: "o01-home" });
    const hw = await ev(hm, () => window.moonshine.O01INBOX.waiting(window.moonshine.APP));
    const hp = Object.keys(hm.puts);
    await close(hm);
    const lwi = loadWrites(docs, P.puts),
      lwh = loadWrites(docs, hm.puts);
    say(
      r.waiting === 0 && hw === 0 && lwi.ok && lwh.ok,
      `(f) ${SZ} (e): nothing counted as waiting on the Inbox or Home; each first load writes no document`,
      { inbox: r.waiting, home: hw, puts: [...w, ...hp], lwi, lwh }
    );
    await close(P);
  }
  /* (I4) real mode: a made thread whose need place is gone shows with no need, never under another need */
  {
    const docs = store(ORDER, {
      c: { "nt-n9": { ...cEntry(9), status: "answered" } },
      made: [{ id: "nt-n9", p: 2, ch: "ol", need: 9, who: "bo:bo-inv-3", mode: "real" }]
    });
    const P = await page({ size, docs });
    const r = await shown(P);
    await tap(P, '#view .o01ib-r[data-s-th="nt-n9"]').catch(() => {});
    const nd = await ev(P, () => ({
      line: (document.querySelector('#view .o01ib-r[data-s-th="nt-n9"] .nd') || {}).textContent || "",
      filter: [...document.querySelectorAll("#view .o01ib-r[data-s-th] .nd:not(.no)")].length
    }));
    say(
      r.threads === 1 &&
        r.under["nt-n9"] === "bo-inv-3" &&
        /No need yet/.test(nd.line) &&
        nd.filter === 0 &&
        r.needs["nt-n9"] === null &&
        P.errs.length === 0,
      `(I4) ${SZ} a made thread whose need place is gone: shows under its person with no need`,
      { r, nd, errs: P.errs.slice(0, 2) }
    );
    await close(P);
  }
  /* (I4) real mode: a made thread whose need place is a hidden sample need (the mixed store of drive-empty-view.mjs: places 0, 1, 3, 5, 7 hidden) */
  {
    const MIXED = FIX("empty3-store-mixed.json"),
      docs = {
        ...clone(MIXED),
        data: store(ORDER, null).data,
        "x.inbox": {
          v: 1,
          d: {
            c: { "nt-h1": { ...cEntry(1), status: "answered" }, "nt-h2": { ...cEntry(2), status: "answered" } },
            made: [
              { id: "nt-h1", p: 3, ch: "ol", need: 1, who: "bo:bo-inv-4", mode: "real" },
              { id: "nt-h2", p: 4, ch: "ol", need: 2, who: "bo:bo-inv-5", mode: "real" }
            ]
          }
        }
      };
    const P = await page({ size, docs });
    const r = await shown(P);
    const hid = await ev(P, () => [
      window.moonshine.O01X.isHidden(window.moonshine.O01X.needs, 1),
      window.moonshine.O01X.isHidden(window.moonshine.O01X.needs, 2)
    ]);
    const nd = await ev(P, () =>
      Object.fromEntries(
        [...document.querySelectorAll("#view .o01ib-r[data-s-th]")].map(e => [
          e.dataset.sTh,
          ((e.querySelector(".nd") || {}).className || "").includes("no")
        ])
      )
    );
    say(
      hid[0] === true &&
        hid[1] === false &&
        r.under["nt-h1"] === "bo-inv-4" &&
        r.needs["nt-h1"] === null &&
        nd["nt-h1"] === true &&
        r.needs["nt-h2"] === 2 &&
        nd["nt-h2"] === false &&
        P.errs.length === 0,
      `(I4) ${SZ} a made thread whose need place is hidden shows with no need; one on a real need keeps it`,
      { hid, r, nd, errs: P.errs.slice(0, 2) }
    );
    await close(P);
  }
}
clearTimeout(kill);
await b.close();
servers.forEach(s => s.close());
console.log(bad ? `RESULT ${bad} of ${n} step(s) FAILED` : `RESULT all ${n} steps OK`);
process.exit(bad ? 1 : 0);
