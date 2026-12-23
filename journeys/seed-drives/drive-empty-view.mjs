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
      const c = await ev(Q, () => [...document.querySelectorAll("#view .o01nc .tt b")].map(x => x.textContent));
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
        c.includes("Invented role New") && t2.includes("Invented role New") && Q.errs.length === 0,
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
      cards: document.querySelectorAll("#view .o01nc").length,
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

mark("L8");
if (PART.has("L8"))
  for (const size of SIZES)
    for (const [sn, docs0] of [
      ["mixed", MIXED],
      ["old", OLD]
    ])
      for (const [how, ui] of [
        ["no need open", null],
        ["ui.open on a hidden place", sn === "mixed" ? 3 : 0]
      ]) {
        const SZ = size.join("x");
        const docs = JSON.parse(JSON.stringify(docs0));
        if (ui == null) delete docs["x.ui"];
        else docs["x.ui"] = { v: SAMPLE.v, d: { open: ui } };
        const P = await page({ size, docs, view: "o01-search", search: true, wait: 1500 });
        await ev(P, () => {
          window.__appPdlAsk = true;
          window.__appPdlCountAsk = true;
        });
        const S0 = docs["x.searches"] ? docs["x.searches"].d.length : 0,
          log = [];
        await P.pg
          .fill("[data-s-q]", "Invented sentence: a software engineer with five years in Belgium")
          .catch(() => log.push("no box"));
        await P.pg
          .locator("[data-s-q]")
          .dispatchEvent("input")
          .catch(() => {});
        await P.pg.waitForTimeout(300);
        await P.pg.click(".o01bx [data-s-run]").catch(() => log.push("no run"));
        await P.pg.waitForSelector("[data-s-read]", { timeout: 8000 }).catch(() => log.push("no read"));
        await P.pg.click("[data-s-read] [data-s-go]").catch(() => log.push("no go"));
        await P.pg.waitForTimeout(300);
        await P.pg.click("[data-s-ask] [data-s-gook]", { timeout: 1500 }).catch(() => {});
        await P.pg.waitForTimeout(1500);
        await ev(P, () => window.moonshine.AppStore.flush());
        await P.pg.waitForTimeout(400);
        const W = P.puts["x.searches"],
          it = W && Array.isArray(W.d) ? W.d[S0] : null,
          place = it ? it.need : null;
        const shows = await ev(
          P,
          pl => {
            const X = window.moonshine.O01X;
            return pl != null && !!X.needs[pl] && !X.isHidden(X.needs, pl) ? X.needs[pl].need : null;
          },
          place
        );
        say(
          !!it && /^Invented role/.test(shows || "") && P.errs.length === 0,
          `L8 ${SZ} ${sn}, ${how}: the new search is stored under a need that shows`,
          { log, place, shows, errs: P.errs.slice(0, 2) }
        );
        const after = { ...docs, ...P.puts };
        await close(P);
        const Q = await page({ size, docs: after, view: "o01-searches", wait: 1600 });
        const t = await vtext(Q);
        await ev(
          Q,
          pl => {
            const X = window.moonshine.O01X;
            if (X.needs[pl]) {
              X.ui.open = pl;
              X.open = X.needs[pl];
              X.critReload();
              window.moonshine.APP.go("o01-need");
            }
          },
          place
        );
        await Q.pg.waitForTimeout(900);
        await Q.pg.click('#view [data-s-tab="searches"]').catch(() => {});
        await Q.pg.waitForTimeout(600);
        const tn = await vtext(Q);
        const nm = it && it.name,
          sent = it && it.text,
          has = x =>
            !!nm &&
            (x.includes(nm) ||
              (!!sent && x.includes(sent))); /* the Searches screen names a sentence search by its sentence */
        say(
          has(t) && has(tn) && Q.errs.length === 0,
          `L8 ${SZ} ${sn}, ${how}: after a reload it is listed on the Searches screen and on that need's page`,
          { name: nm, onList: has(t), onNeed: has(tn), errs: Q.errs.slice(0, 2) }
        );
        await close(Q);
      }

mark("L9");
if (PART.has("L9"))
  for (const [sn, docs] of STORES)
    for (const size of sn === "mixed" ? SIZES : SIZES.slice(0, 1)) {
      const SZ = size.join("x"),
        fails = [],
        diffs = [];
      const real = d => {
        const L = d["x.searches"] ? d["x.searches"].d : [];
        const i = L.findIndex(x => x && /^Invented/.test(x.name));
        return i;
      };
      const SC9 = [
        ["new search", "o01-search"],
        ["searches", "o01-searches"],
        ["a search", "o01-searches", d => (real(d) >= 0 ? "state=one&s=" + real(d) : "state=loaded")],
        ["criteria", "o01-criteria"]
      ];
      await pool(SC9, 4, async ([nm, view, argf]) => {
        const P = await page({ size, docs, view, arg: argf ? argf(docs) : "", search: true, wait: 1400 });
        let t = await vtext(P);
        if (nm === "criteria") {
          await P.pg
            .click('#view [data-go="o01-search"], #view [data-cr-back], #view a:has-text("Back to the search")', {
              timeout: 1500
            })
            .catch(() => {});
          await P.pg.waitForTimeout(700);
          t += " || " + (await vtext(P));
        }
        const bw = badWords(t);
        if (P.errs.length || bw.length) fails.push([nm, P.errs.slice(0, 1), bw.slice(0, 2)]);
        if (sn === "mixed") {
          const Q = await page({ size, docs: IDEAL, view, arg: argf ? argf(IDEAL) : "", search: true, wait: 1400 });
          let ti = await vtext(Q);
          if (nm === "criteria") {
            await Q.pg
              .click('#view [data-go="o01-search"], #view [data-cr-back], #view a:has-text("Back to the search")', {
                timeout: 1500
              })
              .catch(() => {});
            await Q.pg.waitForTimeout(700);
            ti += " || " + (await vtext(Q));
          }
          await close(Q);
          if (ti !== t) diffs.push(nm);
        }
        await close(P);
      });
      say(
        fails.length === 0,
        `L9 ${SZ} ${sn} store: New search, the Searches list, a search's page, the Criteria screen and back: no page error, no "undefined", "NaN" or "null"`,
        fails
      );
      if (sn === "mixed") say(diffs.length === 0, `L9 ${SZ} mixed store: the same text as the ideal store`, diffs);
    }

/*
   The rule since 808246c9 ("The table's group menu printed the number of possible values", need people part B; screen-table.ts groupPop): a
   column's number is the number of groups that SHOW, the distinct values among the people listed. The old L11 expected "Source <the searches that
   show> groups" (ec706395's rule) on a store the app no longer reads since b307a5db ("an old place is read in sample mode only"): a place [0] in a real
   need, and an added id that names no person's id (a CRM person's id IS its CRM id, data.ts toPerson). The store here is a real need saved BEFORE
   part A as the app wrote it: n.people [] (New need), n.added [{ id: <the person's id> }] (People, screen-people.ts; the person page). Expected:
   that person is listed (1 row), and each line equals the groups drawn when it is picked, never the number of searches or needs stored. ---- */
mark("L11");
if (PART.has("L11"))
  for (const size of SIZES) {
    const SZ = size.join("x"),
      person = {
        id: "candidate:777001",
        name: "Invented Person Two",
        short: "Invented P.",
        initials: "IP",
        headline: "Invented planner",
        positions: [{ title: "Invented planner", company: "Invented Co", from: 2015, to: "now", description: "rail" }],
        education: [],
        skills: [],
        languages: [],
        src: "crm",
        bo: { id: "candidate:777001" },
        evaluation: [],
        to_check: []
      };
    const docs = JSON.parse(JSON.stringify(MIXED)),
      data0 = SAMPLE.docs.data ? JSON.parse(JSON.stringify(SAMPLE.docs.data)) : {};
    data0.people = [person];
    docs.data = { v: 2, d: data0 };
    const pl = docs["x.needs"].d.findIndex(x => x.need === "Invented role B");
    docs["x.needs"].d[pl].added = [{ id: "candidate:777001", s: 1, sc: null, at: "7 December" }];
    docs["x.needs"].d[pl].people = [];
    docs["x.ui"] = { v: SAMPLE.v, d: { open: pl } };
    for (const [view, arg, col, list] of [
      ["o01-need", "tab=people", "Source", "searches"],
      ["o01-people", "", "Needs", "needs"]
    ]) {
      const P = await page({ size, docs, view, arg, wait: 2400 });
      const menu = await P.pg.click('#view [data-t-menu="group"]', { timeout: 3000 }).then(
        () => true,
        () => false
      );
      await P.pg.waitForTimeout(500);
      const r = await ev(
        P,
        ([col, list]) => {
          const X = window.moonshine.O01X,
            it = [...document.querySelectorAll(".o01nt-menu [data-t-grp]")].find(
              b => b.dataset.tGrp && ((b.querySelector("span") || {}).textContent || "").trim() === col
            );
          return {
            id: it ? it.dataset.tGrp : null,
            line: it ? it.innerText.replace(/\s+/g, " ").trim() : null,
            rows: document.querySelectorAll("#view [data-t-row]").length,
            shows: X.count(X[list]),
            places: X[list].length
          };
        },
        [col, list]
      );
      let drawn = null;
      if (menu && r && r.id) {
        await P.pg.click(`#view [data-t-grp="${r.id}"]`, { timeout: 3000 }).catch(() => {});
        await P.pg.waitForTimeout(400);
        drawn = await ev(P, () => document.querySelectorAll("#view .o01nt-gh").length);
      }
      if (OUT)
        fs.writeFileSync(
          path.join(OUT, `L11-${SZ}-${view}.json`),
          JSON.stringify({ menu, r, drawn, errs: P.errs }, null, 1)
        );
      const want = drawn == null ? null : `${col} ${drawn} ${drawn === 1 ? "group" : "groups"}`;
      if (view === "o01-people" && !menu)
        say(
          true,
          `L11 ${SZ} mixed store, People page: no table is drawn on this store (no group menu to open), so the "Needs" line is proved by the source check (check-view-uses.mjs)`,
          r
        );
      else
        say(
          menu &&
            P.errs.length === 0 &&
            (view !== "o01-need" || r.rows === 1) &&
            drawn >= 1 &&
            drawn <= r.rows &&
            r.line === want,
          `L11 ${SZ} mixed store, ${view === "o01-need" ? "a real need saved before 7 Dec (people [], added by the person's id): its person is listed, and" : "the People page:"} the group menu says "${col} <the groups drawn when it is picked> groups", not the ${list} stored (${r && r.places})`,
          {
            menu,
            line: r && r.line,
            want,
            rows: r && r.rows,
            drawn,
            shows: r && r.shows,
            places: r && r.places,
            errs: P.errs.slice(0, 2)
          }
        );
      await close(P);
    }
  }
/*
   No screen text is written to a file (it holds invented names); a difference is reported by its line number and count only.
   L12SCREENS=0 leaves out the screen-by-screen comparison (a debug run of the other steps). ---- */
mark("L12");
if (PART.has("L12")) {
  const SQ = (ONLY["x.sequences"] || {}).d || {},
    SQL = Array.isArray(SQ.list) ? SQ.list : [],
    SNAMES = SQL.map(q => q.name).filter(Boolean);
  say(SQL.length >= 5, `L12 setup: the sample page stored its sequences (${SQL.length})`);
  const OLDREAL = {
    "x.needs": { v: SAMPLE.v, d: OLD["x.needs"].d.slice(SN.length).map((x, i) => ({ ...x, i })) },
    "x.ui": { v: SAMPLE.v, d: { open: 0 } }
  };
  const SCR = [
    ["o01-home", ""],
    ["o01-needs", ""],
    ["o01-need", "tab=brief"],
    ["o01-need", "tab=people"],
    ["o01-need", "tab=searches"],
    ["o01-dash", ""],
    ["o01-sequences", ""],
    ["o01-inbox", ""],
    ["o01-people", ""],
    ["o01-clients", ""],
    ["o01-team", ""],
    ["o01-newneed", ""],
    ["o01-searches", ""],
    ["o01-criteria", ""],
    ["o01-connections", ""],
    ["o01-person", "p=0"]
  ];
  const norm = t =>
    String(t)
      .split("\n")
      .map(l => l.trim())
      .filter(Boolean);
  /* ONLYUI: ONLY plus the screen settings the sample page saved (x.ui and every ui.* document: table settings, dashboard tiles, ...), against EMPTY */
  const ONLYUI = { ...ONLY };
  for (const k of Object.keys(SAMPLE.docs))
    if (SAMPLE.docs[k] != null && (k === "x.ui" || k.startsWith("ui."))) ONLYUI[k] = { v: vOf(k), d: SAMPLE.docs[k] };
  say(
    Object.keys(ONLYUI).length > Object.keys(ONLY).length,
    `L12 setup: the sample page saved screen settings too (${Object.keys(ONLYUI)
      .filter(k => !(k in ONLY))
      .join(", ")})`
  );
  for (const [sn, docs, clean] of [
    ["only", ONLY, {}],
    ["old", OLD, OLDREAL],
    ["only+settings", ONLYUI, {}]
  ]) {
    const res = [];
    await pool(process.env.L12SCREENS === "0" ? [] : SCR, 4, async ([view, arg]) => {
      const A = await page({ docs, view, arg, wait: 1600 }),
        ta = norm(await vtext(A)),
        ea = A.errs.slice(0, 2),
        seqA = await ev(A, () => (window.moonshine.O01SEQ ? window.moonshine.O01SEQ.all().length : null)),
        pa = Object.keys(A.puts);
      await close(A);
      const B = await page({ docs: clean, view, arg, wait: 1600 }),
        tb = norm(await vtext(B));
      await close(B);
      const dl = [];
      for (let i = 0; i < Math.max(ta.length, tb.length); i++) if (ta[i] !== tb[i]) dl.push(i);
      const sampleSeen = SNAMES.filter(x => ta.some(l => l.includes(x))).length,
        bw = badWords(ta.join("\n")).length;
      res.push({
        view,
        arg,
        lines: ta.length,
        cleanLines: tb.length,
        diffAt: dl.slice(0, 5),
        diffs: dl.length,
        sampleSeq: sampleSeen,
        seqAll: seqA,
        errs: ea,
        bad: bw,
        puts: pa
      });
      say(
        dl.length === 0 && sampleSeen === 0 && ea.length === 0 && bw === 0 && (seqA === null || seqA === 0),
        `L12 ${sn} store, real mode, ${view}${arg ? " " + arg : ""}: the same text as the store without the sample documents, no sample sequence, no page error, no "undefined", "NaN" or "null"`,
        { diffAt: dl.slice(0, 5), diffs: dl.length, sampleSeq: sampleSeen, seqAll: seqA, errs: ea, bad: bw }
      );
    });
    if (OUT) fs.writeFileSync(path.join(OUT, `L12-${sn.replace("+", "-")}-screens.json`), JSON.stringify(res, null, 1));
    if (sn === "only+settings") continue;
    /* a first and a second load of the screens of the other documents write nothing */
    await pool(["o01-sequences", "o01-inbox", "o01-team", "o01-connections", "o01-home"], 5, async view => {
      const A = await page({ docs, view, wait: 1600 }),
        p1 = { ...A.puts };
      await close(A);
      const B = await page({
          docs: { ...docs, ...p1 } /* a PUT body is { v, d }, as a stored document */,
          view,
          wait: 1600
        }),
        p2 = Object.keys(B.puts);
      await close(B);
      const lw = noWrite(docs, p1);
      say(
        lw.ok && p2.length === 0,
        `L12 ${sn} store, real mode, ${view}: the first and the second load write no document`,
        { first: Object.keys(p1), second: p2, lw }
      );
    });
    /* a sequence made in real mode: stored, the sample's six untouched, listed, and there after a reload */
    {
      const A = await page({ docs, view: "o01-sequences", wait: 1800 });
      const empty = await ev(A, () => !!document.querySelector('#view [data-e29-empty="sequences"]'));
      await A.pg
        .click("#view [data-sq-new]", { timeout: 3000 })
        .catch(e => A.errs.push("no new button: " + String(e.message).slice(0, 80)));
      await A.pg.waitForTimeout(400);
      await A.pg
        .fill("[data-ep-name]", "Invented sequence Six", { timeout: 3000 })
        .catch(e => A.errs.push("no name field: " + String(e.message).slice(0, 80)));
      await A.pg
        .click("[data-ep-go]", { timeout: 3000 })
        .catch(e => A.errs.push("no go: " + String(e.message).slice(0, 80)));
      await A.pg.waitForTimeout(900);
      const s0 = A.puts["x.sequences"],
        st = s0 && s0.d !== undefined ? s0.d : s0,
        L = st && Array.isArray(st.list) ? st.list : [],
        mine = L.filter(q => q.name === "Invented sequence Six");
      const kept = SQL.every(q => JSON.stringify(L.find(x => x.id === q.id)) === JSON.stringify(q)),
        errs = A.errs.slice(0, 3);
      await close(A).catch(() => {});
      say(
        empty && mine.length === 1 && kept && L.length === SQL.length + 1 && errs.length === 0,
        `L12 ${sn} store, real mode: the empty Sequences screen, New sequence makes one sequence; it is stored and the sample's ${SQL.length} stay in the stored list, unchanged`,
        {
          empty,
          mine: mine.length,
          kept,
          stored: L.length,
          errs,
          doc: st ? Object.keys(st) : null,
          putLog: A.putLog.slice(0, 6),
          names: L.map(q => q.id)
        }
      );
      if (st) {
        const docs2 = { ...docs, "x.sequences": s0 },
          B = await page({ docs: docs2, view: "o01-sequences", wait: 1800 }),
          notEmpty = await ev(B, () => !document.querySelector('#view [data-e29-empty="sequences"]'));
        await B.pg
          .click('#view [data-sq-tf="draft"]', { timeout: 3000 })
          .catch(e => B.errs.push("no Drafts tab: " + String(e.message).slice(0, 80)));
        await B.pg.waitForTimeout(500);
        const t = norm(await vtext(B)); /* a new sequence is a draft: listed on the Drafts tab */
        const r = await ev(B, () => ({ all: window.moonshine.O01SEQ.all().map(q => q.name) }));
        const listed = t.some(l => l.includes("Invented sequence Six")),
          sampleSeen = SNAMES.filter(x => t.some(l => l.includes(x))).length,
          p2 = Object.keys(B.puts),
          lw2 = noWrite(docs2, B.puts),
          e2 = B.errs.slice(0, 2);
        await close(B);
        say(
          notEmpty && listed && sampleSeen === 0 && r.all && r.all.length === 1 && e2.length === 0 && lw2.ok,
          `L12 ${sn} store, real mode, after a reload: the new sequence is listed (Drafts tab), alone (no sample sequence), and the reload writes no document (its store holds the needs as read)`,
          { notEmpty, listed, sampleSeen, all: (r.all || []).length, errs: e2, puts: p2 }
        );
      }
    }
    /* sample mode: the sample's sequences show as before */
    {
      const A = await page({ docs, view: "o01-sequences", sampleMode: true, wait: 1800 }),
        t = norm(await vtext(A)),
        r = await ev(A, () => ({ real: window.moonshine.O01X.real, all: window.moonshine.O01SEQ.all().length }));
      const seen = SNAMES.filter(x => t.some(l => l.includes(x))).length,
        e = A.errs.slice(0, 2);
      await close(A);
      say(
        r.real === false && r.all === SQL.length && seen >= 5 && e.length === 0,
        `L12 ${sn} store, sample mode: the sample's ${SQL.length} sequences show on the Sequences screen as before`,
        { r, seen, errs: e }
      );
    }
  }
}
/* L10 (sample mode over a stored, empty needs list) is not run: the sample page is the page opened with nostore=1, which reads no stored document */

mark("L13");
if (PART.has("L13"))
  for (const size of SIZES) {
    const SZ = size.join("x"),
      docs = JSON.parse(JSON.stringify(IDEAL));
    delete docs["ui.table"];
    docs["x.needs"].d.forEach(x => {
      x.people = [];
      x.own = [];
    });
    docs.data = JSON.parse(JSON.stringify(docs.data));
    docs.data.d.people = FIX("inbox-made-people.json"); /* five invented people read from CRM (kept in real mode) */
    docs["x.needs"].d[1].added = [{ id: "inv-m2", s: 0, sc: null, at: "7 December" }];
    const P = await page({ size, docs, view: "o01-home", wait: 1600 });
    const log = [],
      tapL = async sel => {
        try {
          await P.pg.click(sel, { timeout: 3000 });
        } catch (e) {
          log.push("no " + sel);
        }
        await P.pg.waitForTimeout(350);
      };
    await ev(P, () => window.moonshine.O01NEED.open(1));
    await P.pg.waitForTimeout(1200);
    await tapL('#view [data-s-tab="people"]');
    await tapL('#view [data-t-menu="group"]');
    const menu = await ev(P, () =>
      [...document.querySelectorAll("#view [data-t-grp]")]
        .filter(x => x.dataset.tGrp)
        .map(x => [x.dataset.tGrp, ((x.querySelector("em") || {}).textContent || "").trim()])
    );
    const rows = await ev(P, () => document.querySelectorAll("#view .o01tb.ppl [data-t-row]").length);
    const out = [];
    for (const [id, label] of Array.isArray(menu) ? menu : []) {
      const e0 = P.errs.length;
      await ev(P, () => {
        const b = document.querySelector('#view [data-t-menu="group"]');
        if (b && !document.querySelector("#view [data-t-grp]")) b.click();
      });
      await P.pg.waitForTimeout(250);
      await tapL(`#view [data-t-grp="${id}"]`);
      const drawn = await ev(P, () => [...document.querySelectorAll("#view .o01nt-gh")].map(x => x.dataset.tGh));
      out.push({
        id,
        label,
        drawn: Array.isArray(drawn) ? drawn.length : drawn,
        keys: drawn,
        errs: P.errs.length - e0
      });
      await ev(P, () => {
        const b = document.querySelector('#view [data-t-menu="group"]');
        if (b && !document.querySelector("#view [data-t-grp]")) b.click();
      });
      await P.pg.waitForTimeout(250);
      await tapL('#view [data-t-grp=""]');
    }
    const num = l => +(String(l).match(/^(\d+)/) || [])[1];
    say(
      rows === 1 && out.length > 0 && out.every(o => num(o.label) === o.drawn),
      `L13 ${SZ} B1 a real need with one person: each column's number in "Group the people by" equals the groups drawn when it is picked`,
      { rows, out: out.map(o => [o.id, o.label, o.drawn]), log }
    );
    const ow = out.find(o => o.id === "owner");
    say(
      !!ow && ow.drawn === 1 && (ow.keys || [])[0] === "No owner" && ow.errs === 0 && P.errs.length === 0,
      `L13 ${SZ} B2 grouping by Owner on a need with no owner draws one group "No owner", with no page error`,
      { owner: ow, errs: P.errs.slice(0, 2) }
    );
    await close(P);
  }

/* ---- L14 (lane need-people B3): a Sequences address that names a state (open, step, preview, people, panel) on a store whose sample sequences are hidden
   (old, only) and on the empty store: no page error; it opens a sequence that shows, or the list (the empty screen); never a hidden sequence ---- */
mark("L14");
if (PART.has("L14"))
  for (const size of SIZES)
    for (const [sn, docs] of [
      ["old", OLD],
      ["only", ONLY],
      ["empty", {}]
    ]) {
      const SZ = size.join("x");
      const got = await pool(["open", "step", "preview", "people", "panel"], 5, async st => {
        const P = await page({ size, docs, view: "o01-sequences", arg: "state=" + st, wait: 1500 });
        const r = await ev(P, () => {
          const v = document.querySelector("#view"),
            t = (v && v.innerText) || "";
          return {
            len: t.trim().length,
            shown: window.moonshine.O01SEQ ? window.moonshine.O01SEQ.all().map(s => s.id) : null
          };
        });
        const g = [st, P.errs.slice(0, 2), r, Object.keys(P.puts), noWrite(docs, P.puts).ok];
        await close(P);
        return g;
      });
      for (const [st, errs, r, puts, ok] of got)
        say(
          errs.length === 0 && r.len > 0 && ok,
          `L14 ${SZ} ${sn}: the address state=${st} opens with no page error, draws a screen, writes no document`,
          { errs, r, puts }
        );
    }

/* ---- L15 (lane need-people B4): a sample sequence is hidden only while the person has not made it their own. Store ONLY (the six sample sequences), then one of
   them changed: steps edited (s2, the text of step 1), state changed (s3, paused), holding people (s4, one invented person enrolled). Each changed one shows; the
   unchanged ones stay hidden; a load writes nothing ---- */
mark("L15");
if (PART.has("L15")) {
  const SQ0 = (ONLY["x.sequences"] || {}).d || {},
    ids0 = (SQ0.list || []).map(q => q.id);
  const variant = f => {
    const d = JSON.parse(JSON.stringify(ONLY));
    f(d["x.sequences"].d);
    return d;
  };
  const cases = [
    ["unchanged", null, d => d],
    [
      "steps edited",
      "s2",
      q => {
        const s = q.list.find(x => x.id === "s2");
        s.steps[0].b = String(s.steps[0].b) + " (edited)";
      }
    ],
    [
      "state changed",
      "s3",
      q => {
        q.list.find(x => x.id === "s3").state = "paused";
      }
    ],
    [
      "holds people",
      "s4",
      q => {
        const s = q.list.find(x => x.id === "s4");
        q.enrolled.s4 = ["inv-p-9"];
        s.people = 1;
      }
    ]
  ];
  for (const size of SIZES)
    for (const [nm, id, f] of cases) {
      const SZ = size.join("x"),
        docs = id ? variant(f) : ONLY;
      const P = await page({ size, docs, view: "o01-sequences", wait: 1500 });
      const shown = await ev(P, () => (window.moonshine.O01SEQ ? window.moonshine.O01SEQ.all().map(s => s.id) : null));
      const ok = Array.isArray(shown) && (id ? shown.length === 1 && shown[0] === id : shown.length === 0);
      say(
        ids0.length === 6 && ok && P.errs.length === 0 && noWrite(docs, P.puts).ok,
        `L15 ${SZ} B4 a sample sequence ${nm}: ${id ? id + " shows, the five others stay hidden" : "all six stay hidden"}; the load writes no document`,
        { stored: ids0, shown, errs: P.errs.slice(0, 2), puts: Object.keys(P.puts) }
      );
      await close(P);
    }
}

clearTimeout(kill);
await b.close();
servers.forEach(s => s.close());
console.log(`RESULT: ${n - bad} of ${n} steps OK; ${bad} bad`);
process.exit(bad ? 1 : 0);
