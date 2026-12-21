// Two stored lines of one found person keep every mark. The page's start read (GET /api/v3/boot) is answered inside the page with
// invented documents; every save (PUT /api/v3/state/<key>) is answered and kept here; nothing leaves this computer.
//   T1: two lines of one found id WITH its record (x.found.0), marks under the same key for different needs: one person on the page, and after
//       a save of "data" one line holding every mark (the stage of need 1 and of need 2, the sequence of need 1).
//   T2: two lines of one id with NO record, different marks: a save of "data" keeps both lines' marks; the person is shown nowhere.
// Real mode (the page with its store). Last lines: "RESULT all <n> checks OK" or "RESULT <k> of <n> checks BAD", then "exit=<code>".
import "./lib/env.mjs";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const APP_BASE = process.env.APP_BASE;
const pw = await import("playwright");
const { chromium } = pw.default || pw;
const kill = setTimeout(() => {
  console.log("HARD TIMEOUT");
  console.log("exit=3");
  process.exit(3);
}, 170000);
let bad = 0,
  n = 0;
const say = (ok, l, x) => {
  n++;
  if (!ok) bad++;
  console.log(
    (ok ? "OK  " : "BAD ") +
      String(n).padStart(2) +
      " " +
      l +
      (x === undefined ? "" : " -> " + JSON.stringify(x).slice(0, 700))
  );
};
/* the page's own seed of "data" (public/app/_data/data.js), its people replaced by the lines of each case */
const box = { window: {} };
vm.createContext(box);
vm.runInContext(fs.readFileSync(path.join(ROOT, "public/app/_data/data.js"), "utf8"), box);
const SEED = JSON.parse(JSON.stringify(box.window.DATA)),
  DV = box.window.DATA_VERSION || 2,
  XV = "1." + DV;
const ME = { userId: "invented-user", email: "orla@example.com" };
const boot = docs => ({
  status: 200,
  docs,
  at: Object.fromEntries(Object.keys(docs).map(k => [k, "t0"])),
  me: ME,
  crm: { status: 200, body: { mode: "real", available: false, reason: "no CRM is connected" } },
  signin: { status: 200, body: { data: { access: "member" } } }
});
const line = (id, marks) => ({
  id,
  pdl: true,
  xf: 1,
  name: null,
  positions: [],
  languages: [],
  skills: [],
  education: [],
  evaluation: [],
  to_check: [],
  ...marks
});
const record = id => ({
  person: {
    name: "Invented Found One",
    short: "Invented F1",
    headline: "Invented planner",
    current: "Invented planner at Invented Works",
    location: "Ghent, Belgium",
    positions: [],
    languages: [],
    skills: []
  },
  search: "Invented search",
  at: "2026-12-06T09:00:00.000Z"
});
const b = await chromium.launch({
  headless: true,
  executablePath: process.env.CHROMIUM_PATH || undefined
}); /* CHROMIUM_PATH: a browser already on this machine */
async function open(docs) {
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } }),
    pg = await ctx.newPage();
  pg.setDefaultTimeout(6000);
  const P = { errs: [], puts: {}, outside: [] };
  pg.on("pageerror", e => P.errs.push(String(e.message).slice(0, 200)));
  await pg.route(
    u => !/^(localhost|127\.0\.0\.1)$/.test(new URL(u).hostname),
    r => {
      P.outside.push(r.request().url().slice(0, 80));
      return r.abort();
    }
  );
  await pg.route(
    u => new URL(u).pathname.startsWith("/app/welcome/"),
    r => r.abort()
  );
  await pg.route(
    u => /^\/api\//.test(new URL(u).pathname),
    r => {
      const q = r.request(),
        p = new URL(q.url()).pathname,
        J = (s, v) => r.fulfill({ status: s, contentType: "application/json", body: JSON.stringify(v) });
      if (p === "/api/v3/boot") return J(200, boot(docs));
      if (p.startsWith("/api/v3/state/") && q.method() === "PUT") {
        const k = decodeURIComponent(p.split("/").pop());
        try {
          P.puts[k] = JSON.parse(q.postData() || "{}");
        } catch (e) {
          P.puts[k] = "NOT JSON";
        }
        return J(200, { ok: true, key: k, at: "t1" });
      }
      return J(404, { error: { code: "not-found" } });
    }
  );
  await pg.goto(APP_BASE + "?view=o01-home&nopdl=1", { waitUntil: "load" });
  await pg.waitForTimeout(1500);
  return { pg, ctx, P };
}
const ev = (pg, f, a) => pg.evaluate(f, a).catch(e => ({ evalErr: String(e.message).slice(0, 200) }));
/* a save of "data" (with a note on the first person of the list when the list has one), then the store's flush */
const saveData = pg =>
  ev(pg, async () => {
    const K = window.moonshine.APP,
      p = K && K.P && K.P.find(q => q && !q.xf);
    if (p) p.o01note = "invented note";
    window.moonshine.O01X.save("data");
    if (window.moonshine.AppStore.flush) await window.moonshine.AppStore.flush();
    return { saved: !!p };
  });
const docsOf = people => {
  const d = JSON.parse(JSON.stringify(SEED));
  d.people = [...d.people.filter(p => p && !/^sample-\d+$/.test(String(p.id))).slice(0, 3), ...people];
  return d;
};

{
  /* T1 */
  const docs = {
    data: {
      v: DV,
      d: docsOf([
        line("invented-f1", { o01st: { "1": 2 } }),
        line("invented-f1", { o01st: { "2": 3 }, o01seq: { "1": true } })
      ])
    },
    "x.found.0": { v: XV, d: { "invented-f1": record("invented-f1") } }
  };
  const { pg, ctx, P } = await open(docs);
  const mode = await ev(pg, () => (window.moonshine.O01MODE || {}).mode);
  const pers = await ev(pg, () =>
    window.moonshine.APP.P.filter(p => p && p.id === "invented-f1").map(p => ({
      name: p.name,
      o01st: p.o01st || null,
      o01seq: p.o01seq || null
    }))
  );
  const s = await saveData(pg);
  await pg.waitForTimeout(800);
  const lines =
    P.puts.data && P.puts.data.value && P.puts.data.value.d
      ? P.puts.data.value.d.people.filter(p => p && p.id === "invented-f1")
      : null;
  const st = {},
    sq = {};
  (lines || []).forEach(l => {
    Object.assign(st, l.o01st || {});
    Object.assign(sq, l.o01seq || {});
  });
  console.log("T1 " + JSON.stringify({ mode, pers, save: s, lines, gen: P.puts.data && P.puts.data.gen }));
  say(
    mode === "real" &&
      Array.isArray(pers) &&
      pers.length === 1 &&
      pers[0].o01st &&
      pers[0].o01st["1"] === 2 &&
      pers[0].o01st["2"] === 3,
    "T1 two lines of one found id with its record: one person on the page, holding the stage of need 1 and of need 2",
    { mode, pers }
  );
  say(
    Array.isArray(lines) && lines.length >= 1 && st["1"] === 2 && st["2"] === 3 && sq["1"] === true,
    'T1 after a save of "data": the lines of that id still hold every mark (stage of need 1 and need 2, sequence of need 1)',
    { lines }
  );
  say(P.errs.length === 0 && P.outside.length === 0, "T1 no page error, no outside call", {
    errs: P.errs,
    outside: P.outside
  });
  await ctx.close();
}
{
  /* T2 */
  const docs = {
    data: {
      v: DV,
      d: docsOf([
        line("invented-zz", { o01st: { "1": "Contacted" } }),
        line("invented-zz", { o01st: { "2": "Replied" }, o01seq: { "2": true } })
      ])
    }
  };
  const { pg, ctx, P } = await open(docs);
  const s = await saveData(pg);
  await pg.waitForTimeout(800);
  const shown = await ev(pg, () => window.moonshine.APP.P.filter(p => p && p.id === "invented-zz").length);
  const lines =
    P.puts.data && P.puts.data.value && P.puts.data.value.d
      ? P.puts.data.value.d.people.filter(p => p && p.id === "invented-zz")
      : null;
  console.log("T2 " + JSON.stringify({ save: s, shown, lines }));
  const has1 = (lines || []).some(l => l.o01st && l.o01st["1"] === "Contacted"),
    has2 = (lines || []).some(l => l.o01st && l.o01st["2"] === "Replied");
  say(
    has1 && has2 && shown === 0,
    'T2 two lines of one id with no record: a save of "data" keeps both lines\' marks; the person is shown nowhere',
    { lines, shown }
  );
  say(P.errs.length === 0 && P.outside.length === 0, "T2 no page error, no outside call", {
    errs: P.errs,
    outside: P.outside
  });
  await ctx.close();
}
clearTimeout(kill);
await b.close();
console.log(bad ? `RESULT ${bad} of ${n} checks BAD` : `RESULT all ${n} checks OK`);
console.log(`exit=${bad ? 1 : 0}`);
process.exit(bad ? 1 : 0);
