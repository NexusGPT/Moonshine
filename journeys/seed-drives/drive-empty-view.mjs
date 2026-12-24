// The store is answered inside the page (boot 404, state GET = the scenario, PUTs kept in memory, CRM not connected); other GET /api go to the
// server of APP_REAL (the copy of CRM over an invented database), as does POST /api/v3/copy/people (a read); every other non-GET /api is answered 503;
// nothing leaves this computer.
// Stores: MIXED (the first reviewer's: 5 sample needs, 3 real needs between them), IDEAL (the same real records, no sample), OLD (every document a
// sample page holds, plus 2 real needs), ONLY (the sample page's documents and nothing else), EMPTY. Invented data only.
// EMPTY_PUB=<folder>: serve that copy of public/ (the red runs). HIDE=off: data.ts is served with HIDE_SAMPLE = false. PART=<a,b,...> runs only
// those parts (default L1 L2 L4 L7; L8 L9 L11 L12 L13 L14 L15 run in drive-empty-view-2.mjs, so each file runs in under 4 minutes; L5 checks only with HIDE=off; L6 prints draw times and checks
// nothing). SIZES=1440x900 (default), as drive-empty.mjs.
// the rule that hides a sample sequence (B4).
import "./lib/env.mjs";
import { uBreak, UNID, canon } from "./uid-load.mjs";
/* a load writes no document: a need gains its uid at the next save */
const noWrite = (docs, puts) => {
  const w = Object.keys(puts || {});
  return w.length ? { ok: false, why: "documents written at a load", written: w } : { ok: true };
};
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
const here = path.dirname(fileURLToPath(import.meta.url));
const pw = await import("playwright");
const { chromium } = pw.default || pw;
const kill = setTimeout(() => {
  console.log("HARD TIMEOUT");
  process.exit(3);
}, 480000);
let BASE = process.env.APP_BASE || "http://localhost:5218/app/ui/index.html",
  REAL = process.env.APP_REAL || "http://localhost:5207/app/ui/index.html";
const PART = new Set((process.env.PART || "L1,L2,L4,L7").split(",")),
  SIZES = (process.env.SIZES || "1440x900").split(",").map(s => s.split("x").map(Number));
const OUT = process.env.OUT || "";
if (OUT) fs.mkdirSync(OUT, { recursive: true });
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
const T0 = Date.now(),
  mark = l =>
    console.log(
      `TIME ${l} starts at ${Math.round((Date.now() - T0) / 1000)} s`
    ); /* where the run spends its time, to share the parts between the two files */
let bad = 0,
  n = 0;
const say = (ok, l, x) => {
  n++;
  if (!ok) bad++;
  console.log((ok ? "OK  " : "BAD ") + l + (ok || x === undefined ? "" : " " + JSON.stringify(x).slice(0, 600)));
};
const ME = { userId: "u-test", email: "noa.vermeer@example.test" };
const HIDEOFF = process.env.HIDE === "off";
async function page(o) {
  const [w, h] = o.size || [1440, 900],
    ctx = await b.newContext({ viewport: { width: w, height: h } }),
    pg = await ctx.newPage();
  pg.setDefaultTimeout(6000);
  const P = { pg, ctx, errs: [], puts: {}, putLog: [] };
  pg.on("pageerror", e => P.errs.push(String(e.message).slice(0, 200)));
  await pg.route(/^(?!https?:\/\/(localhost|127\.0\.0\.1)[:/])/, r =>
    r.abort()
  ); /* regex matchers: only the matching requests are intercepted, so a page loads its files at full speed */
  if (HIDEOFF)
    await pg.route(/^[^?#]*\/app\/ui\/data\.ts([?#].*)?$/, async r => {
      const res = await r.fetch(),
        t = await res.text();
      if (!t.includes("const HIDE_SAMPLE = true;")) P.errs.push("the switch line is not in data.ts");
      return r.fulfill({
        status: 200,
        contentType: "text/javascript",
        body: t.replace("const HIDE_SAMPLE = true;", "const HIDE_SAMPLE = false;")
      });
    });
  if (o.real !== false)
    await pg.route(/^https?:\/\/[^/]+\/api\//, async r => {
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
          o.sampleMode
            ? { mode: "sample", available: false, reason: "sample mode" }
            : { mode: "real", available: false, reason: "CRM is not connected" }
        );
      if (p.startsWith("/api/v3/crm/"))
        return J(200, { mode: "real", available: false, reason: "CRM is not connected" });
      if (p === "/api/v3/copy/team") return J(200, { people: [], teams: [], total: 0, at: null });
      if (p === "/api/v3/unipile/accounts") return J(200, { accounts: [] });
      if (p === "/api/v3/outlook/status") return J(200, { connected: false, account: null, since: null });
      if (p === "/api/v3/copy/people" && m === "POST")
        return r.continue(); /* a read of the copy on the local server: the People screen draws its people */
      if (m !== "GET" || p.startsWith("/api/v3/ai/") || p.startsWith("/api/v3/people-search"))
        return J(503, { error: { code: "unavailable", message: "not reached in this test" } });
      return r.continue();
    });
  if (o.search) {
    const J = (r, v) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(v) }),
      REQW = ["software engineer", "software developer"];
    await pg.route(/^https?:\/\/[^/]+\/api\/app\/v3\/ai\//, r =>
      /write-search/.test(r.request().url())
        ? J(r, {
            available: true,
            ms: 900,
            notes: [],
            search: {},
            fields: {
              loc: { inc: ["Belgium"] },
              key: { inc: REQW, groups: [REQW], labels: ["software engineer"] },
              years: { range: { min: 5, max: null } }
            }
          })
        : J(r, { available: false })
    );
    await pg.route(/^https?:\/\/[^/]+\/api\/v3\/autocomplete([?#].*)?$/, r =>
      J(r, {
        source: "intent-1",
        live: true,
        fields: [],
        identified: [],
        session: "00000000-0000-4000-8000-000000000001"
      })
    );
    await pg.route(/^https?:\/\/[^/]+\/api\/app\/v3\/people-search([/?#].*)?$/, r => {
      const pth = new URL(r.request().url()).pathname;
      if (/\/count$/.test(pth)) return J(r, { total: 12, line: "" });
      if (/\/run$/.test(pth))
        return J(r, {
          runId: "run-inv-5",
          status: "done",
          progress: { taken: 0, total: 0, found: 0, max: 100, done: true, pages: 1 },
          people: [],
          from: 0
        });
      return J(r, { live: false, cap: 5 });
    });
  }
  await pg.goto(
    (o.real === false ? BASE : REAL) +
      `?view=${o.view}${o.arg ? "&" + o.arg : ""}&nopdl=1${o.real === false ? "&nostore=1" : ""}`,
    { waitUntil: "load", timeout: 30000 }
  );
  await pg.waitForTimeout(o.wait || 1500);
  return P;
}
const ev = (P, f, a) => P.pg.evaluate(f, a).catch(e => ({ evalErr: String(e.message).slice(0, 200) }));
const close = P => P.ctx.close();
const vtext = P =>
  ev(P, () => ((document.querySelector("#view") || {}).innerText || "").replace(/\b\d{1,2}:\d{2}\b/g, "HH:MM"));
const badWords = t => String(t).match(/.{0,30}\b(undefined|NaN|null)\b.{0,30}/g) || [];
const FIX = f => JSON.parse(fs.readFileSync(path.join(here, "fixtures", f), "utf8"));
const MIXED = FIX("empty3-store-mixed.json"),
  IDEAL = FIX("empty3-store-ideal.json");
/* a screen that asks the server when it opens (People asks the copy's state, then draws again) is read once two reads 400 ms apart give the same text */
const steady = async P => {
  let a = await vtext(P);
  for (let k = 0; k < 12; k++) {
    await P.pg.waitForTimeout(400);
    const b = await vtext(P);
    if (b === a) return b;
    a = b;
  }
  return a;
};
/* f over the items, n at a time (each on its own page); the answers in the items' order */
const pool = async (items, n, f) => {
  const out = new Array(items.length);
  let i = 0;
  await Promise.all(
    Array.from({ length: n }, async () => {
      while (i < items.length) {
        const k = i++;
        out[k] = await f(items[k], k);
      }
    })
  );
  return out;
};
/* OLD and ONLY: the documents a sample page holds after its screens were opened (as the second reviewer's probe-oldstore.mjs builds them) */
const S0 = await page({ real: false, view: "o01-home", wait: 1200 });
for (const v of ["o01-sequences", "o01-inbox", "o01-people", "o01-dash", "o01-need"]) {
  await ev(S0, v => window.moonshine.APP.go(v), v);
  await S0.pg.waitForTimeout(400);
}
const SAMPLE = await ev(S0, () => {
  const ST = window.moonshine.AppStore,
    out = { v: "1." + (window.moonshine.DATA_VERSION || 1), docs: {} };
  for (const k of ST.keys()) {
    try {
      out.docs[k] = JSON.parse(JSON.stringify(ST.get(k)));
    } catch (e) {
      out.docs[k] = null;
    }
  }
  return out;
});
await close(S0);
const vOf = k => (k.startsWith("x.") && !["x.sequences", "x.inbox"].includes(k) ? SAMPLE.v : 1);
const ONLY = {};
for (const k of Object.keys(SAMPLE.docs))
  if (SAMPLE.docs[k] != null && k !== "data" && k !== "x.ui" && !k.startsWith("ui."))
    ONLY[k] = { v: vOf(k), d: SAMPLE.docs[k] };
const SN = ONLY["x.needs"].d,
  base = SN[0];
const OLD = JSON.parse(JSON.stringify(ONLY));
OLD["x.needs"] = {
  v: SAMPLE.v,
  d: [
    ...SN,
    {
      ...JSON.parse(JSON.stringify(base)),
      need: "Invented role Alpha",
      client: "Invented Client Kestrel",
      boId: "opportunity:9001",
      i: SN.length,
      own: [],
      found: 0,
      new: 0,
      domain: "",
      people: []
    },
    {
      ...JSON.parse(JSON.stringify(base)),
      need: "Invented role Beta",
      client: "Invented Client Larkspur",
      i: SN.length + 1,
      own: [],
      found: 0,
      new: 0,
      domain: "",
      critOK: { at: "2026-12-06T09:00:00.000Z", by: "Invented" },
      people: []
    }
  ]
};
OLD["x.ui"] = { v: SAMPLE.v, d: { open: 0 } };
/* MIXED holds the sample search as an older page stored it (at the place of need 0, with a date): a search at a need's place is that
   need's own work, so the need would show. It takes the shape the sample page stores today: the sample page's own searches with no place */
{
  const own = ((ONLY["x.searches"] || {}).d || []).filter(s => s && (s.need == null || s.need === "")),
    L = MIXED["x.searches"].d;
  MIXED["x.searches"] = {
    ...MIXED["x.searches"],
    d: [...L.filter(s => !/^Sample /.test(String(s && s.name))), ...JSON.parse(JSON.stringify(own))]
  };
}
const STORES = [
  ["mixed", MIXED],
  ["old", OLD],
  ["only", ONLY],
  ["empty", {}]
];
if (process.env.WRITE_FIXTURES === "1") {
  fs.writeFileSync(path.join(here, "fixtures/empty4-store-old.json"), JSON.stringify(OLD));
  fs.writeFileSync(path.join(here, "fixtures/empty4-store-only.json"), JSON.stringify(ONLY));
}
say(
  SN.length >= 5 && !!ONLY["x.searches"] && !!ONLY["x.crm"],
  "setup: the documents of a sample page are read (needs, tasks, searches, CRM requests, week figures)",
  Object.keys(ONLY)
);

/* ---- L1: every array made from a view is safe; a read by place still gives that place's record. MIXED hides places 0, 1 (start), 3, 5 (middle), 7 (end) ---- */
mark("L1");
if (PART.has("L1")) {
  const P = await page({ docs: MIXED, view: "o01-needs" });
  const r = await ev(P, () => {
    const X = window.moonshine.O01X,
      V = X.needs,
      real = [2, 4, 6],
      T = ["Invented role A", "Invented role B", "Invented role C"],
      out = {},
      ok = (k, v) => {
        out[k] = v;
      };
    const names = a => a.map(n => n && n.need),
      clean = a => a.every(x => x !== undefined && x !== null && x !== ""),
      same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
    const D = {
      map: V.map(n => n.need),
      slice: V.slice(1),
      concat: V.concat([]),
      filter: V.filter(() => true),
      flatMap: V.flatMap(n => [n.need]),
      flat: V.map(n => [n.need]).flat(),
      toSorted: V.toSorted((a, b) => (a.need < b.need ? -1 : 1)),
      toReversed: V.toReversed(),
      toSpliced: V.toSpliced(0, 0),
      with: V.with(2, V[2])
    };
    for (const [m, d] of Object.entries(D)) {
      const vals = x => (typeof x === "string" ? x : x && x.need);
      const spread = [...d].map(vals),
        from = Array.from(d).map(vals),
        set = [...new Set(d)].map(vals),
        forof = [];
      for (const x of d) forof.push(vals(x));
      const joined = d.map(vals).join("|"),
        ent = [...d.entries()].map(([, x]) => vals(x)),
        keys = [...d.keys()],
        valsI = [...d.values()].map(vals),
        at0 = vals(d.at(-1));
      ok(m, {
        spread: same(spread.slice().sort(), T.slice().sort()) && clean(spread),
        from: same(from.slice().sort(), T.slice().sort()),
        set: set.length === 3 && clean(set),
        forof: forof.length === 3 && clean(forof),
        join: joined.split("|").length === 3 && clean(joined.split("|")),
        entries: ent.length === 3 && clean(ent),
        keys: keys.length === 3,
        values: valsI.length === 3 && clean(valsI),
        at: T.includes(at0)
      });
    }
    ok("byPlace", {
      map: real.every((p, k) => D.map[p] === T[k]),
      slice: real.every((p, k) => D.slice[p - 1] && D.slice[p - 1].need === T[k]),
      concat: real.every((p, k) => D.concat[p] && D.concat[p].need === T[k]),
      hiddenIsEmpty: [0, 1, 3, 5, 7].every(p => D.map[p] === undefined)
    });
    ok("max", Math.max(...V.map((n, i) => i)) === 6);
    ok("stored", window.moonshine.AppStore.get("x.needs").length === 8);
    return out;
  });
  const fails = Object.entries(r || {}).flatMap(([m, v]) =>
    typeof v === "object" && v
      ? Object.entries(v)
          .filter(([, x]) => !x)
          .map(([k]) => m + "." + k)
      : v
        ? []
        : [m]
  );
  for (const m of [
    "map",
    "slice",
    "concat",
    "filter",
    "flatMap",
    "flat",
    "toSorted",
    "toReversed",
    "toSpliced",
    "with"
  ])
    say(
      r && r[m] && Object.values(r[m]).every(Boolean),
      `L1 an array made by ${m} from the view: spread, Array.from, Set, for...of, join, entries, keys, values and at meet no hidden place`,
      r && (r[m] || r.evalErr)
    );
  say(
    r && r.byPlace && Object.values(r.byPlace).every(Boolean) && r.max && r.stored,
    "L1 a read by place of a derived array gives that place's record (map, slice, concat); hidden places stay empty; Math.max over a derived list; the stored list keeps its 8 records",
    r && { byPlace: r.byPlace, max: r.max, stored: r.stored, evalErr: r.evalErr }
  );
  say(P.errs.length === 0, "L1 no page error", P.errs.slice(0, 2));
  await close(P);
}

/* ---- L2: New need to the created need, and the Searches screen, on MIXED and OLD ---- */
mark("L2");
if (PART.has("L2"))
  for (const size of SIZES)
    for (const [sn, docs] of [
      ["mixed", MIXED],
      ["old", OLD]
    ]) {
      const SZ = size.join("x");
      const P = await page({ size, docs, view: "o01-newneed", wait: 1800 }),
        st = () => ev(P, () => window.moonshine.APP.state()),
        NN = docs["x.needs"].d.length,
        log = [];
      await P.pg.click("#view [data-s-pool]").catch(() => log.push("no pool"));
      await P.pg.waitForTimeout(300);
      await P.pg.click("#view [data-s-next]").catch(() => log.push("no next"));
      await P.pg.waitForTimeout(500);
      log.push(await st());
      await P.pg.click('#view [data-s-tab="paste"]').catch(() => {});
      await P.pg.waitForTimeout(250);
      await P.pg
        .fill(
          "#view [data-s-jd]",
          "Invented job text: a planner for rail works, five years of experience, Dutch and French."
        )
        .catch(() => log.push("no jd"));
      await P.pg.fill("#view [data-s-title]", "Invented role New").catch(() => log.push("no title"));
      await P.pg.waitForTimeout(250);
      for (let k = 0; k < 7; k++) {
        const s = await st();
        log.push(s);
        if (s === "done") break;
        await P.pg.click("#view [data-s-next]", { timeout: 2500 }).catch(() => log.push("next?"));
        await P.pg.waitForTimeout(600);
      }
      await ev(P, () => window.moonshine.AppStore.flush());
      await P.pg.waitForTimeout(500);
      const N = uBreak(P.puts)["x.needs"] /* UIDBREAK: the proof that the check can fail */,
        nulls = a => (Array.isArray(a) ? a : []).filter(x => x == null).length;
      /* the save writes each need with its uid and its place i (a record stored without them, as in MIXED, gains both; nothing else) */
      const noU = (o, at) => {
          const c = { ...o };
          delete c[UNID];
          if (c.i === at) delete c.i;
          return c;
        },
        hasU = x => x && typeof x[UNID] === "string" && x[UNID].length > 0;
      const whole =
        !!N &&
        Array.isArray(N.d) &&
        N.d.length === NN + 1 &&
        N.d.slice(0, NN).every(
          (x, i) =>
            hasU(x) &&
            x.i === i &&
            (canon(noU(x, i)) === canon(noU(docs["x.needs"].d[i], i)) ||
              (/^Invented/.test(x.need) &&
                Object.keys({ ...noU(x, i), ...noU(docs["x.needs"].d[i], i) })
                  .filter(k => canon(x[k]) !== canon(docs["x.needs"].d[i][k]))
                  .every(k => ["cr", "sg", "bq"].includes(k))))
        ) &&
        N.d[NN].need === "Invented role New";
      const anyNull = Object.values(P.puts).some(v => v && Array.isArray(v.d) && nulls(v.d));
      const changed =
        N && Array.isArray(N.d)
          ? N.d
              .slice(0, NN)
              .map((x, i) => [
                i,
                Object.keys({ ...x, ...docs["x.needs"].d[i] }).filter(
                  k => JSON.stringify(x[k]) !== JSON.stringify(docs["x.needs"].d[i][k])
                )
              ])
              .filter(x => x[1].length)
          : null;
      say(
        log.includes("done") && whole && !anyNull && P.errs.length === 0,
        `L2 ${SZ} ${sn}: New need from step 1 to the created need (pasted text), the new need last, every sample record byte-equal at its place but its uid and place i (a real open need may gain the app's own cr, sg, bq, as on a store with no sample), no null, no page error`,
        { log, len: N && N.d && N.d.length, NN, anyNull, changed, errs: P.errs.slice(0, 2) }
      );
      await ev(
        P,
        nn => {
          const X = window.moonshine.O01X;
          X.ui.open = nn;
          X.open = X.needs[nn];
          X.critReload();
          window.moonshine.APP.go("o01-need");
        },
        NN
      );
      await P.pg.waitForTimeout(900);
      const t1 = await vtext(P);
      say(
        t1.includes("Invented role New") && !badWords(t1).length,
        `L2 ${SZ} ${sn}: the new need's page opens with its own data`,
        badWords(t1)
      );
      const after = { ...docs, ...P.puts };
      await close(P);
      const Q = await page({ size, docs: after, view: "o01-needs", wait: 1800 });
      const c = await ev(Q, () => [...document.querySelectorAll("#view .o01nl-card")].map(x => x.innerText));
      await ev(
        Q,
        nn => {
          const X = window.moonshine.O01X;
          X.ui.open = nn;
          X.open = X.needs[nn];
          X.critReload();
          window.moonshine.APP.go("o01-need");
        },
        NN
      );
      await Q.pg.waitForTimeout(900);
      const t2 = await vtext(Q);
      say(
        c.some(x => x.includes("Invented role New")) && t2.includes("Invented role New") && Q.errs.length === 0,
        `L2 ${SZ} ${sn}: after a reload the new need is listed and its page opens`,
        { cards: c, errs: Q.errs.slice(0, 2) }
      );
      await close(Q);
      const R = await page({ size, docs, view: "o01-searches", wait: 1800 });
      const t3 = await vtext(R);
      const want = (docs["x.searches"] ? docs["x.searches"].d : [])
          .filter(s => s && /^Invented/.test(s.name))
          .map(s => s.name),
        sample = ["LinkedIn, exact title", "CRM, people placed before"];
      say(
        R.errs.length === 0 && t3.length > 200 && want.every(w => t3.includes(w)) && !sample.some(w => t3.includes(w)),
        `L2 ${SZ} ${sn}: the Searches screen opens with no error and lists the real searches only`,
        { errs: R.errs.slice(0, 2), want, len: t3.length, sampleShown: sample.filter(w => t3.includes(w)) }
      );
      if (OUT && size[0] === 1440) await R.pg.screenshot({ path: path.join(OUT, `searches-${sn}.png`) });
      await close(R);
    }

/* ---- L4: the battery: every screen on the four stores; no page error, no undefined/NaN/null; on MIXED the same text as IDEAL ---- */
const SC = [
  ["home", "o01-home"],
  ["needs", "o01-needs"],
  ["need", "o01-need"],
  ["need-people", "o01-need", "tab=people"],
  ["need-searches", "o01-need", "tab=searches"],
  ["dash", "o01-dash"],
  ["sequences", "o01-sequences"],
  ["inbox", "o01-inbox"],
  ["people", "o01-people"],
  ["clients", "o01-clients"],
  ["team", "o01-team"],
  ["newneed", "o01-newneed"],
  ["search", "o01-search"],
  ["searches", "o01-searches"],
  ["criteria", "o01-criteria"],
  ["person", "o01-person", "p=0"]
];
mark("L4");
if (PART.has("L4"))
  for (const [sn, docs] of STORES)
    for (const size of sn === "mixed" ? SIZES : SIZES.slice(0, 1)) {
      const SZ = size.join("x"),
        fails = [],
        diffs = [];
      await pool(SC, 4, async ([nm, view, arg]) => {
        const P = await page({ size, docs, view, arg, wait: 500 });
        const t = await steady(P),
          side = await ev(P, () => (document.querySelector(".side") || {}).innerText || "");
        const bw = [...badWords(t), ...badWords(side)];
        if (P.errs.length || bw.length) fails.push([nm, P.errs.slice(0, 1), bw.slice(0, 2)]);
        if (sn === "mixed") {
          const Q = await page({ size, docs: IDEAL, view, arg, wait: 500 });
          const ti = await steady(Q);
          await close(Q);
          if (ti !== t) {
            let k = 0;
            while (k < t.length && t[k] === ti[k]) k++;
            diffs.push([nm, t.slice(Math.max(0, k - 60), k + 120), ti.slice(Math.max(0, k - 60), k + 120)]);
          }
        }
        await close(P);
      });
      say(
        fails.length === 0,
        `L4 ${SZ} ${sn} store: ${SC.length} screens, no page error, no "undefined", "NaN" or "null" in the view or the side bar`,
        fails
      );
      if (sn === "mixed")
        say(
          diffs.length === 0,
          `L4 ${SZ} mixed store: every screen's text equals the ideal store's for the same real records`,
          diffs
        );
    }
/* the side bar and the person page's "add to a need" on MIXED */
mark("L4");
if (PART.has("L4")) {
  const P = await page({ docs: MIXED, view: "o01-person", arg: "p=0", wait: 1500 });
  const opts = await ev(P, () =>
      [...document.querySelectorAll("[data-pn-to]")].map(e => e.textContent.trim()).filter(Boolean)
    ),
    side = await ev(P, () => [...document.querySelectorAll(".side .o01cl-c .nm")].map(e => e.textContent));
  say(
    !opts.some(t => /Contract|Tender|Loyalty|Validation|HSE/.test(t)) &&
      JSON.stringify(side) ===
        JSON.stringify(["Invented Client Cedar", "Invented Client Birch", "Invented Client Aster"]),
    "L4 mixed store: the side bar lists the three real clients only; the person page offers no sample need to add to",
    { opts, side }
  );
  await close(P);
}

mark("L5");
if (PART.has("L5")) {
  if (!HIDEOFF)
    say(
      true,
      "L5 the switch-off steps run with HIDE=off (the empty screens and popups: HIDE=off ES3ONLY=0 SWOFF=1 node journeys/v3/drive-empty.mjs)"
    );
  else {
    const P = await page({ docs: MIXED, view: "o01-needs", wait: 1800 });
    const r = await ev(P, () => ({
      cards: document.querySelectorAll("#view .o01nl-card").length,
      len: window.moonshine.O01X.needs.length,
      count: window.moonshine.O01X.count(window.moonshine.O01X.needs),
      hidden: window.moonshine.O01X.isHidden(window.moonshine.O01X.needs, 0),
      plain:
        window.moonshine.O01X.needs === window.moonshine.AppStore.get("x.needs", null, "1.2") ||
        Array.isArray(window.moonshine.O01X.needs)
    }));
    say(
      r.cards === 8 && r.len === 8 && r.count === 8 && r.hidden === false && P.errs.length === 0,
      "L5 switch off, MIXED: the 8 stored needs show (as before round 1), X.count is length, X.isHidden is false",
      r
    );
    await close(P);
  }
}

/* ---- L6: the cost of a draw: Needs and People with 200 needs in the store (20 hidden), 5 draws, median ---- */
mark("L6");
if (PART.has("L6")) {
  const N200 = [];
  for (let i = 0; i < 200; i++) {
    const s =
      i % 10 === 0
        ? JSON.parse(JSON.stringify(SN[(i / 10) % SN.length]))
        : {
            ...JSON.parse(JSON.stringify(base)),
            need: "Invented role " + i,
            client: "Invented Client " + (i % 17),
            own: [],
            found: 0,
            new: 0,
            domain: "",
            people: []
          };
    s.i = i;
    N200.push(s);
  }
  const docs = { "x.needs": { v: SAMPLE.v, d: N200 } },
    out = {};
  for (const view of ["o01-needs", "o01-people"]) {
    const P = await page({ docs, view, wait: 1500 });
    const r = await ev(P, () => {
      const K = window.moonshine.APP,
        ts = [];
      for (let k = 0; k < 6; k++) {
        const t0 = performance.now();
        K.redraw();
        ts.push(performance.now() - t0);
      }
      ts.shift();
      ts.sort((a, b) => a - b);
      return {
        med: Math.round(ts[2] * 10) / 10,
        hidden: window.moonshine.O01X.needs.length - window.moonshine.O01X.count(window.moonshine.O01X.needs)
      };
    });
    out[view] = r;
    await close(P);
  }
  console.log(
    `COST ${HIDEOFF ? "switch off" : "switch on"} load ${os
      .loadavg()
      .map(x => x.toFixed(1))
      .join(" ")} ${JSON.stringify(out)}`
  );
  say(
    Object.values(out).every(r => r && r.med != null),
    `L6 draw times measured (${HIDEOFF ? "switch off" : "switch on"}): Needs ${out["o01-needs"] && out["o01-needs"].med} ms, People ${out["o01-people"] && out["o01-people"].med} ms, hidden ${out["o01-needs"] && out["o01-needs"].hidden}`,
    out
  );
}

/* ---- L7: nothing lost: a first and a second load write no document on the four stores; sample mode makes no view ---- */
mark("L7");
if (PART.has("L7")) {
  const got = await pool(STORES, 4, async ([sn, docs]) => {
    const P = await page({ docs, view: "o01-home", wait: 1600 });
    const a1 = { ...docs, ...uBreak(P.puts) };
    await close(P);
    const Q = await page({ docs: a1, view: "o01-needs", wait: 1600 });
    const w2 = Object.keys(Q.puts);
    await close(Q);
    return [sn, Object.keys(P.puts), w2];
  });
  for (const [sn, w1, w2] of got)
    say(
      w1.length === 0 && w2.length === 0,
      `L7 ${sn} store: the first and the second load write no document (a need's uid is written by the next save)`,
      { first: w1, second: w2 }
    );
  const S = await page({ real: false, view: "o01-needs", wait: 1200 });
  const r = await ev(S, () => ({
    real: window.moonshine.O01X.real,
    len: window.moonshine.O01X.needs.length,
    count: window.moonshine.O01X.count(window.moonshine.O01X.needs),
    plain: !window.moonshine.O01X.isHidden(window.moonshine.O01X.needs, 0)
  }));
  say(
    r.real === false && r.len === r.count && r.plain && S.errs.length === 0,
    "L7 sample mode makes no view: count equals length, place 0 shows",
    r
  );
  await close(S);
}

clearTimeout(kill);
await b.close();
servers.forEach(s => s.close());
console.log(`RESULT: ${n - bad} of ${n} steps OK; ${bad} bad`);
process.exit(bad ? 1 : 0);
