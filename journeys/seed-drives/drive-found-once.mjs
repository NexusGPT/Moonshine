// X.keepFound (data.js) must never push a second line of an id into the people list: (1) two adds of one id that overlap (the second starts before
// the first's record is saved), (2) an id whose older People Data Labs line (pdl: true, no xf) is in the list. Real mode, the store played inside the
// page (state route; the record's save answered after 1.5 s so that the two adds overlap). No outside call. Last line "<ok>/<n> OK, <bad> BAD".
import "./lib/env.mjs";
import path from "node:path";
const REALB = process.env.REAL_BASE || "http://localhost:5289/app/ui/index.html";
const pw = await import("playwright");
const { chromium } = pw.default || pw;
const kill = setTimeout(() => {
  console.log("HARD TIMEOUT");
  process.exit(3);
}, 180000);
const b = await chromium.launch({ headless: true });
let bad = 0,
  n = 0;
const say = (ok, l, x) => {
  n++;
  if (!ok) bad++;
  console.log(
    (ok ? "OK  " : "BAD ") +
      String(n).padStart(3) +
      " " +
      l +
      (ok || x === undefined ? "" : " -> " + JSON.stringify(x).slice(0, 500))
  );
};
const errs = [],
  outside = [];
const PERSON = k => ({
  id: "pdl-inv-once-" + k,
  pdl: true,
  name: "Invented Person " + k,
  short: "Invented Person " + k,
  initials: "IP",
  headline: "Invented planner",
  current: "Invented planner at Invented Works",
  location: "Ghent, Belgium",
  linkedin: "https://www.linkedin.com/in/invented-once-" + k,
  years_total: 4,
  positions: [],
  languages: [],
  skills: [],
  education: [],
  summary: "Invented.",
  cm: 1,
  ct: 0
});
async function run(label, seedData) {
  const DB = { docs: seedData ? { data: seedData } : {}, at: seedData ? { data: "v0" } : {}, k: 0 };
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } }),
    p = await ctx.newPage();
  p.setDefaultTimeout(8000);
  p.on("pageerror", e => errs.push(label + " " + String(e.message).slice(0, 200)));
  await p.route(
    u => !/^(localhost|127\.0\.0\.1)$/.test(new URL(u).hostname),
    r => {
      outside.push(r.request().url());
      r.abort();
    }
  );
  await p.route(
    u => new URL(u).pathname.startsWith("/api/"),
    async r => {
      const q = r.request(),
        U = new URL(q.url()),
        pa = U.pathname,
        J = (c, v) =>
          r.fulfill({ status: c, contentType: "application/json", body: JSON.stringify(v) }).catch(() => {});
      if (pa === "/api/v3/crm") return J(200, { mode: "real", available: false, reason: "no CRM in this test" });
      if (pa === "/api/v3/boot") return J(404, { error: { code: "not-found" } });
      if (pa === "/api/v3/state" && q.method() === "GET")
        return J(200, { docs: DB.docs, at: DB.at, me: { userId: "u-test", email: "invented.reader@example.test" } });
      if (pa.startsWith("/api/v3/state/")) {
        const k = decodeURIComponent(pa.slice("/api/v3/state/".length));
        if (q.method() === "PUT") {
          const bd = JSON.parse(q.postData() || "{}");
          if (/^x\.found\./.test(k))
            await new Promise(res => setTimeout(res, 1500)); /* the record's save takes 1.5 s: the two adds overlap */
          if (k in DB.docs && bd.base !== DB.at[k])
            return J(409, { error: { code: "conflict" }, current: { value: DB.docs[k], at: DB.at[k] } });
          DB.docs[k] = bd.value;
          DB.at[k] = "v" + ++DB.k;
          return J(200, { ok: true, at: DB.at[k] });
        }
        return k in DB.docs
          ? J(200, { key: k, value: DB.docs[k], at: DB.at[k] })
          : J(404, { error: { code: "not-found" } });
      }
      return J(503, { error: { code: "unavailable", message: "not answered in this test" } });
    }
  );
  await p.goto(REALB + "?view=o01-home&nopdl=1&chrome=0", { waitUntil: "load" });
  await p.waitForTimeout(1200);
  return { p, ctx, DB };
}
const lines = (p, id) =>
  p.evaluate(
    id =>
      !window.moonshine.APP
        ? "no app"
        : window.moonshine.APP.P.filter(x => x && String(x.id) === id).map(x => ({ xf: !!x.xf, pdl: !!x.pdl })),
    id
  );
/* path 1: two adds of one id that overlap */
{
  const { p, ctx } = await run("overlap");
  const P1 = PERSON(1);
  const r = await p.evaluate(async P1 => {
    const X = window.moonshine.O01X;
    if (!X.real) return { real: false };
    const a = X.keepFound(P1, { search: "Invented search A" }),
      b2 = X.keepFound(P1, { search: "Invented search B" });
    const [x, y] = await Promise.all([a, b2]);
    return { real: true, same: x === y, a: !!x, b: !!y };
  }, P1);
  const L = await lines(p, P1.id);
  say(
    r.real === true && r.a && r.b && L.length === 1 && r.same,
    "path 1: two overlapping adds of one found person give ONE line in the people list (and the same person to both callers)",
    { r, L }
  );
  await ctx.close();
}
/* path 2: an older People Data Labs line of the id is in the people list */
{
  const P2 = PERSON(2);
  const { p, ctx } = await run("pdl-line");
  await p.evaluate(P2 => {
    window.moonshine.APP.P.push({ ...P2 });
  }, P2); /* the older line of the id as a store written before the found records holds it: pdl true, no xf */
  const before = await lines(p, P2.id);
  const r = await p.evaluate(async P2 => {
    const X = window.moonshine.O01X;
    const x = await X.keepFound(P2, { search: "Invented search C" });
    return { got: !!x };
  }, P2);
  const L = await lines(p, P2.id);
  say(
    before.length === 1 && r.got && L.length === 1,
    "path 2: with an older pdl line of the id in the list, keepFound adds no second line (it gives the present person)",
    { before, r, L }
  );
  await ctx.close();
}
say(errs.length === 0, "no page error", errs.slice(0, 3));
say(outside.length === 0, "no request left the machine", outside.slice(0, 3));
clearTimeout(kill);
await b.close();
console.log(`${n - bad}/${n} OK, ${bad} BAD`);
process.exit(bad ? 1 : 0);
