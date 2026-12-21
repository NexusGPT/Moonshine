// What this script checks:
//   C. the client page's conversations (screen-client.js threads): x.inbox `c.person` (a place in K.D.people) no longer names a person there, and
//      a conversation whose thread the Inbox does not show is not listed;
//   O. x.inbox `c.own` (a place in K.T.members): in real mode a stored colleague's place that is not the reader names nobody ("A colleague").
//   N. ui.person `notes` (screen-person.js nkey): in real mode a person with no CRM id (a People Data Labs person) was keyed by its place.
// The store is answered inside the page (as drive-inbox-made.mjs does): boot 404, state GET = the scenario, PUTs kept in memory, the mode answer;
// the copy's answer for the invented client (one record, no CRM need); every other non-GET /api is answered 503, other GET /api go to the
// server of APP_REAL; nothing leaves this computer. Invented data only; this file prints ids and counts, never a name.
// APP_BASE: sample mode (opened with nostore=1: the page reads and writes no document); APP_REAL: real mode. EMPTY_PUB=<folder>: serve that
// copy of public/ (the red runs). SIZES=1440x900,1280x800.
import "./lib/env.mjs";
/* a load writes no document (allow: keys a step lets it write): a need stored without a uid gets one in the page only (data.js), written at the next save of the list */
const loadWrites = (docs, puts, allow = []) => {
  const written = Object.keys(puts || {}).filter(k => !allow.includes(k));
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
  const P = { pg, ctx, errs: [], puts: {} };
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
      if (p === "/api/v3/copy/client")
        return new URL(q.url()).searchParams.get("name") === CLIENT
          ? J(200, RECORD)
          : J(200, { mode: "real", available: false, reason: "The copy does not hold this record" });
      if (p === "/api/v3/copy/client/proposals") return J(200, { mode: "real", available: true, total: 0, rows: [] });
      if (p === "/api/v3/copy/client/activity") return J(200, { mode: "real", available: true, total: 0, rows: [] });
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
  PEOPLE = FIX("inbox-made-people.json"),
  clone = v => JSON.parse(JSON.stringify(v));
/* a fourth invented need, at place 3, for the invented client the copy answer above holds (one client record, no CRM need, so its needs
   on the client page are the needs of Moonshine whose client name agrees) */
const CLIENT = "Invented Company bmi";
const RECORD = {
  mode: "real",
  available: true,
  syncedAt: "2026-12-07T07:00:00.000Z",
  client: {
    id: "company:990002",
    crmNumber: "990002",
    name: CLIENT,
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
};
const N3 = { ...clone(IDEAL["x.needs"].d[0]), need: "Invented role D", client: CLIENT, i: 3, people: [], own: [] };
const store = (order, inbox) => {
  const d = clone(IDEAL);
  d["x.needs"] = { ...d["x.needs"], d: [...d["x.needs"].d, clone(N3)] };
  const byId = new Map(PEOPLE.map(p => [p.bo.id, p]));
  d.data.d.people = order.map(id => clone(byId.get(id)));
  if (inbox) d["x.inbox"] = { v: 1, d: inbox };
  else delete d["x.inbox"];
  return d;
};
const ORDER = ["bo-inv-1", "bo-inv-2", "bo-inv-3", "bo-inv-4", "bo-inv-5"],
  OTHER = ["bo-inv-5", "bo-inv-3", "bo-inv-1", "bo-inv-4", "bo-inv-2"],
  GONE = ["bo-inv-1", "bo-inv-3", "bo-inv-4", "bo-inv-5"];
const cE = (need, x) => ({
  unread: false,
  own: 0,
  status: "waiting",
  snooze: null,
  archived: false,
  need,
  added: false,
  person: null,
  replies: [],
  ...(x || {})
});
/* N: a People Data Labs person (no CRM id), invented, and the person page's Notes tab */
const PDL = (() => {
  const p = clone(PEOPLE[0]);
  delete p.bo;
  delete p.src;
  return { ...p, id: "pdl-inv-9", pdl: true, name: "Invented Person Nine", short: "Invented Nine" };
})();
const pstore = (order, ui) => {
  const d = store(ORDER, null);
  const byId = new Map([...PEOPLE.map(p => [p.bo.id, p]), ["pdl-inv-9", PDL]]);
  d.data.d.people = order.map(id => clone(byId.get(id)));
  if (ui) d["ui.person"] = { v: 1, d: ui };
  return d;
};
const PORDER = ["pdl-inv-9", "bo-inv-1", "bo-inv-2", "bo-inv-3"],
  POTHER = ["bo-inv-1", "bo-inv-2", "bo-inv-3", "pdl-inv-9"],
  PGONE = ["bo-inv-1", "bo-inv-2", "bo-inv-3"];
const notesOf = async P => {
  await ev(P, () => {
    const t = document.querySelector('#view [data-pn-tab="notes"]');
    if (t) t.click();
  });
  await P.pg.waitForTimeout(500);
  return ev(P, () => ({
    tab: !!document.querySelector("#view [data-pn-note]"),
    notes: [...document.querySelectorAll("#view .o01pn-note p")].map(e => e.textContent)
  }));
};
const person = (size, docs, i, sample) => page({ size, docs, sample, view: "o01-person", arg: "p=" + i, wait: 1800 });
/* the client page's Conversations tab: each row's thread id and the CRM id of the person whose name it shows */
const conv = async P => {
  await ev(P, () => {
    const t = document.querySelector('.o01cl2-menu [data-cl2-tab="conversations"]');
    if (t) t.click();
  });
  await P.pg.waitForTimeout(700);
  return ev(P, () => {
    const K = window.moonshine.APP,
      idOf = p => (p ? (p.bo && p.bo.id) || p.id || null : null),
      tab = !!document.querySelector('.o01cl2-menu [data-cl2-tab="conversations"]');
    const rows = [...document.querySelectorAll("#view [data-o01cl2t-thread]")].map(r => {
      const tx = r.innerText || "";
      const p = K.P.find(q => q && tx.includes(q.short || q.name));
      return [r.dataset.o01cl2tThread, idOf(p), /Someone/.test(tx)];
    });
    return { tab, rows: Object.fromEntries(rows.map(r => [r[0], r[1] || (r[2] ? "Someone" : null)])), n: rows.length };
  });
};
const open = (size, docs, extra) =>
  page({ size, docs, view: "o01-client", arg: "client=" + encodeURIComponent(CLIENT) + (extra || ""), wait: 2200 });

for (const size of SIZES) {
  const SZ = size.join("x");
  /* C1: an old-shape conversation (a made entry with no identity, c.person = place 0) whose thread the Inbox does not show: not on the client page */
  {
    const docs = store(ORDER, {
      c: { "nt-0-ol-3": cE(3, { person: 0 }) },
      made: [{ id: "nt-0-ol-3", p: 0, ch: "ol", need: 3 }]
    });
    const P = await open(size, docs);
    const r = await conv(P);
    const w1 = Object.keys(P.puts);
    const errs = P.errs.slice();
    await close(P);
    const Q = await open(size, { ...docs, ...P.puts });
    const w2 = Object.keys(Q.puts);
    errs.push(...Q.errs);
    await close(Q);
    say(
      r.tab && r.n === 0,
      `C1 ${SZ} real mode, the client page: a stored conversation of the old shape (a place only) is listed under nobody`,
      r
    );
    const lw1 = loadWrites(docs, P.puts);
    say(
      lw1.ok && w2.length === 0 && errs.length === 0,
      `C1 ${SZ} neither load of the client page writes a document; no page error`,
      { first: w1, second: w2, lw1, errs: errs.slice(0, 2) }
    );
  }
  /* C2: a conversation stored with the person's identity but c.person at another place: named by the thread's own person, in any order; gone: not listed */
  {
    const inbox = {
      c: { "nt-x": cE(3, { person: 0 }) },
      made: [{ id: "nt-x", p: 1, ch: "ol", need: 3, who: "bo:bo-inv-2", mode: "real" }]
    };
    for (const [nm, order, want] of [
      ["the first order", ORDER, "bo-inv-2"],
      ["another order", OTHER, "bo-inv-2"],
      ["the person gone", GONE, null]
    ]) {
      const P = await open(size, store(order, inbox));
      const r = await conv(P);
      const errs = P.errs;
      await close(P);
      say(
        r.tab && (want ? r.n === 1 && r.rows["nt-x"] === want : r.n === 0) && errs.length === 0,
        `C2 ${SZ} real mode, ${nm}: the conversation is ${want ? "named by its own person (not by the stored place c.person)" : "listed under nobody"}`,
        { r, errs: errs.slice(0, 2) }
      );
    }
  }
  /* C3: made through the page: Add to a need writes c.person (a place); after a reload in another order the client page names the same person */
  {
    const docs = store(ORDER, {
      c: { "nt-y": cE(null, { status: "answered" }) },
      made: [{ id: "nt-y", p: 2, ch: "li", need: null, who: "bo:bo-inv-3", mode: "real" }]
    });
    const P = await page({ size, docs });
    await tap(P, '#view .o01ib-r[data-s-th="nt-y"]').catch(e => P.errs.push("no row: " + e.message.slice(0, 60)));
    await tap(P, "#view .o01ib-cv [data-s-prof]").catch(e => P.errs.push("no profile: " + e.message.slice(0, 60)));
    await tap(P, "#view .o01ib-pp [data-s-add]").catch(e => P.errs.push("no add: " + e.message.slice(0, 60)));
    await tap(P, '#view .o01ov [data-s-pick="3"]').catch(e => P.errs.push("no pick: " + e.message.slice(0, 60)));
    await tap(P, "#view .o01ov [data-s-addok]").catch(e => P.errs.push("no ok: " + e.message.slice(0, 60)));
    await flush(P);
    const ib = P.puts["x.inbox"],
      c = ib && ib.d && ib.d.c ? ib.d.c["nt-y"] : null;
    const errs = P.errs.slice();
    await close(P);
    say(
      !!c && c.need === 3 && Number.isInteger(c.person) && errs.length === 0,
      `C3 ${SZ} real mode: Add to a need through the page stores the need and c.person (a place)`,
      { c, errs: errs.slice(0, 2) }
    );
    const docs2 = { ...store(OTHER, null), "x.inbox": ib || docs["x.inbox"] };
    if (P.puts.data) docs2.data = { ...P.puts.data, d: { ...P.puts.data.d, people: store(OTHER, null).data.d.people } };
    const Q = await open(size, docs2);
    const r = await conv(Q);
    errs.push(...Q.errs);
    await close(Q);
    say(
      r.tab && r.n === 1 && r.rows["nt-y"] === "bo-inv-3" && errs.length === 0,
      `C3 ${SZ} reload with the people in another order: the client page names the same person`,
      { r, errs: errs.slice(0, 2) }
    );
  }
  /* N1: real mode, an old-shape note (kept by the place "0") with a People Data Labs person at place 0: shown on nobody; two loads write nothing */
  {
    const docs = pstore(PORDER, {
      add: {},
      out: {},
      sc: {},
      ch: "all",
      notes: { "0": [{ t: "Invented old note", at: "1 December" }] }
    });
    const P = await person(size, docs, 0);
    const r = await notesOf(P);
    const w1 = Object.keys(P.puts);
    const errs = P.errs.slice();
    await close(P);
    const Q = await person(size, { ...docs, ...P.puts }, 0);
    const w2 = Object.keys(Q.puts);
    errs.push(...Q.errs);
    await close(Q);
    say(
      r.tab && !r.notes.includes("Invented old note"),
      `N1 ${SZ} real mode, the person page: a note kept by a place only is shown on nobody`,
      r
    );
    const lw1 = loadWrites(docs, P.puts);
    say(
      lw1.ok && w2.length === 0 && errs.length === 0,
      `N1 ${SZ} neither load of the person page writes a document; no page error`,
      { first: w1, second: w2, lw1, errs: errs.slice(0, 2) }
    );
  }
  /* N2: a note written through the page for the People Data Labs person; reload in another order: on the same person; the person gone: on nobody */
  {
    const docs = pstore(PORDER, null);
    const P = await person(size, docs, 0);
    await notesOf(P);
    await P.pg
      .fill("#view [data-pn-note]", "Invented new note")
      .catch(e => P.errs.push("no box: " + e.message.slice(0, 60)));
    await tap(P, "#view [data-pn-addnote]").catch(e => P.errs.push("no add: " + e.message.slice(0, 60)));
    await flush(P);
    const ui = P.puts["ui.person"];
    const errs = P.errs.slice();
    await close(P);
    say(!!ui && errs.length === 0, `N2 ${SZ} real mode: a note added through the page is stored`, {
      keys: ui && ui.d && Object.keys(ui.d.notes || {}),
      errs: errs.slice(0, 2)
    });
    const d2 = { ...pstore(POTHER, null), "ui.person": ui };
    const Q = await person(size, d2, 3);
    const r3 = await notesOf(Q);
    errs.push(...Q.errs);
    await close(Q);
    const R = await person(size, d2, 0);
    const r0 = await notesOf(R);
    errs.push(...R.errs);
    await close(R);
    say(
      r3.notes.includes("Invented new note") && !r0.notes.includes("Invented new note") && errs.length === 0,
      `N2 ${SZ} reload with the people in another order: the note is on the same person (now place 3), not on the person now at place 0`,
      { at3: r3, at0: r0, errs: errs.slice(0, 2) }
    );
    const d3 = { ...pstore(PGONE, null), "ui.person": ui };
    const G = await person(size, d3, 0);
    const rg = await notesOf(G);
    const eg = G.errs;
    await close(G);
    say(
      !rg.notes.includes("Invented new note") && eg.length === 0,
      `N2 ${SZ} the person gone: the note is on nobody (place 0 checked)`,
      { rg, errs: eg.slice(0, 2) }
    );
  }
  /* N3: sample mode (nostore=1, nothing loaded): a note put in the page's ui.person under the place 0 shows on the person at place 0 */
  {
    const P = await person(size, {}, 0, true);
    await ev(P, () => {
      const d = window.moonshine.AppStore.get("ui.person", { add: {}, out: {}, sc: {}, notes: {}, ch: "all" }, 1);
      d.notes = d.notes || {};
      d.notes["0"] = [{ t: "Invented sample note", at: "1 December" }];
      window.moonshine.APP.redraw();
    });
    await P.pg.waitForTimeout(400);
    const r = await notesOf(P);
    const errs = P.errs;
    await close(P);
    say(
      r.notes.includes("Invented sample note") && errs.length === 0,
      `N3 ${SZ} sample mode: a note kept by its place shows as today`,
      { r, errs: errs.slice(0, 2) }
    );
  }
  /* O1: real mode, a stored c.own at a colleague's place that is not the reader: "A colleague", no guessed name, no page error */
  {
    const docs = store(ORDER, {
      c: { "nt-o": cE(0, { own: 1, status: "waiting" }) },
      made: [{ id: "nt-o", p: 1, ch: "ol", need: 0, who: "bo:bo-inv-2", mode: "real" }]
    });
    const P = await page({ size, docs });
    await tap(P, '#view .o01ib-r[data-s-th="nt-o"]').catch(e => P.errs.push("no row: " + e.message.slice(0, 60)));
    const r = await ev(P, () => {
      const t = (document.querySelector("#view") || {}).innerText || "",
        tips = [...document.querySelectorAll("#view [data-tip],#view [aria-label]")]
          .map(e => (e.dataset.tip || "") + " " + (e.getAttribute("aria-label") || ""))
          .join(" ");
      return {
        colleague: /A colleague/.test(t + tips),
        undef: /\bundefined\b/.test(t + tips),
        row: !!document.querySelector('#view .o01ib-r[data-s-th="nt-o"]')
      };
    });
    const w = Object.keys(P.puts).filter(k => k !== "x.inbox"),
      lwo = loadWrites(docs, P.puts, ["x.inbox"]);
    const errs = P.errs;
    await close(P);
    say(
      r.row && r.colleague && !r.undef && errs.length === 0,
      `O1 ${SZ} real mode: a stored colleague's place that is not the reader shows "A colleague", nothing undefined, no page error`,
      { r, errs: errs.slice(0, 2) }
    );
    say(lwo.ok, `O1 ${SZ} opening it writes no other document than x.inbox`, { w, lwo });
  }
  /* O2: sample mode as today: a sample thread held by a colleague names that colleague, never "A colleague" */
  {
    const P = await page({ size, sample: true, docs: {}, arg: "state=beside" });
    const r = await ev(P, () => {
      const t = (document.querySelector("#view") || {}).innerText || "";
      return { colleague: /A colleague/.test(t), held: /'s thread|holds this thread|Held by /.test(t) };
    });
    const errs = P.errs;
    await close(P);
    say(
      !r.colleague && r.held && errs.length === 0,
      `O2 ${SZ} sample mode: a colleague's thread names the colleague as today`,
      { r, errs: errs.slice(0, 2) }
    );
  }
}
clearTimeout(kill);
await b.close();
servers.forEach(s => s.close());
console.log(bad ? `RESULT ${bad} of ${n} step(s) FAILED` : `RESULT all ${n} steps OK`);
process.exit(bad ? 1 : 0);
