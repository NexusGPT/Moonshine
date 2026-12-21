// node journeys/v3/drive-renidly-full.mjs   After a renidly search the search screen reads the full record of every person found by itself
// A stored renidly search of 100 invented people (lite rows of one run) is opened in real mode; every people-search route is answered inside
// the page with renidly-shaped answers (the run, the person route { runId, ids } answering full records); each call, its ids, its start and
// its end are counted; the store is answered in the page; every other non-GET /api answers 503; nothing leaves this computer.
// Plays: a run of 100 (F1, F2, F8, F9, F10, F11), a run still going that ends (F1), a failed chunk (F4), busy people (F6), out of credits (F5),
// Stop and the rest (F7), a reload in the middle (F8), the old vendor (F12). APP_REAL: the app in real mode. EMPTY_PUB=<folder>: serve that
// copy of public/ (red runs). SIZES=1440x900,1280x800. PART=all,running,fail,busy,credits,stop,reload,old. SHOTS=<folder>. Every address: nopdl=1.
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
const here = path.dirname(fileURLToPath(import.meta.url));
const pw = await import("@playwright/test");
const { chromium } = pw.default || pw;
const kill = setTimeout(() => {
  console.log("HARD TIMEOUT");
  process.exit(3);
}, 1500000);
let REAL = process.env.APP_REAL || "http://localhost:5299/app/ui/index.html";
const SIZES = (process.env.SIZES || "1440x900,1280x800").split(",").map(s => s.split("x").map(Number));
const PART = new Set((process.env.PART || "all,running,fail,busy,credits,stop,reload,old").split(","));
const SHOTS = process.env.SHOTS || "";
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
  let s;
  [s, REAL] = await serve(path.resolve(process.env.EMPTY_PUB), REAL);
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
const clone = v => JSON.parse(JSON.stringify(v)),
  wait = ms => new Promise(z => setTimeout(z, ms));
const OUT =
  "The people search has no credits left. The people already read are kept. Add credits, then press Continue.";
const RUN = "run-rnf-1",
  N = 100;
/* every 7th person has no search word in its headline or About text (F9 "None found") */
const row = k => ({
  id: "rn-" + k,
  name: "Invented Renidly " + k,
  title: null,
  company: null,
  location: "Ghent, Belgium",
  linkedin: "https://www.linkedin.com/in/invented-renidly-" + k,
  years: null,
  skills: [],
  languages: ["Dutch", "English"],
  summary: k % 7 ? "Invented About text " + k + " with reach trucks." : "Invented About text " + k + ".",
  experience: [],
  education: [],
  workEmail: null,
  personalEmails: [],
  emails: [],
  phoneNumbers: [],
  profiles: [],
  firstName: "Invented",
  lastName: "Renidly " + k,
  place: { name: "Ghent, Belgium", locality: "Ghent", country: "belgium" },
  source: "renidly",
  handle: "invented-renidly-" + k,
  headline: k % 7 ? "Invented forklift lead " + k : "Invented planner " + k,
  openToWork: null,
  lite: true
});
const fullOf = k => ({
  ...row(k),
  lite: false,
  title: "Invented forklift driver " + k,
  company: "Invented Works " + k,
  years: 2 + ((k * 7) % 15),
  skills: ["Reach trucks", "Invented skill " + k],
  experience: [
    {
      title: "Invented forklift driver " + k,
      company: "Invented Works " + k,
      from: String(2024 - ((k * 7) % 15)),
      to: null,
      summary: "Invented work."
    }
  ],
  education: [{ school: "Invented School", degree: "Bachelor", from: "2008", to: "2011" }]
});
const FIX = f => JSON.parse(fs.readFileSync(path.join(here, "fixtures", f), "utf8"));
const IDEAL = FIX("empty3-store-ideal.json"),
  PEOPLE0 = FIX("inbox-made-people.json");
const AT = "2026-12-06T09:00:00.000Z",
  OK = { at: AT, by: "Judge" };
const oldLine = {
  id: "pdl-inv-old1",
  pdl: true,
  name: "Invented Oldvendor One",
  short: "Invented Oldvendor One",
  initials: "IO",
  headline: "Invented planner",
  current: "Invented planner at Invented Works",
  location: "Ghent, Belgium",
  linkedin: "https://www.linkedin.com/in/invented-oldvendor-one",
  years_total: 9,
  positions: [{ title: "Invented planner", company: "Invented Works", website: "", from: 2015, to: null }],
  languages: [{ name: "Dutch" }],
  skills: ["Invented skill A"],
  education: [],
  summary: "Invented.",
  cm: 1,
  ct: 0,
  score: null,
  computed: false,
  sig: ""
};
const store = running => {
  const d = clone(IDEAL);
  const byId = new Map(PEOPLE0.map(p => [p.bo.id, p]));
  d.data.d.people = ["bo-inv-1", "bo-inv-2", "bo-inv-3"].map(id => clone(byId.get(id)));
  delete d["x.inbox"];
  d["x.needs"].d.forEach(x => {
    x.people = [];
    delete x.gone;
    delete x.added;
  });
  d["ui.table"] = { v: 1, d: {} };
  const S = d["x.searches"].d;
  S[1] = {
    ...S[1],
    name: "Invented renidly search",
    state: running ? "Running" : "Done",
    found: N,
    kg: [["forklift", "reach trucks", "crane"]],
    run: {
      id: RUN,
      status: running ? "running" : "done",
      taken: running ? 50 : N,
      total: running ? null : N,
      running: !!running,
      line: "",
      src: "renidly",
      filtered: 0,
      ns: []
    }
  };
  S.push({
    name: "Invented old vendor search",
    src: "LinkedIn",
    ic: "linkedin",
    sched: "Once",
    found: 1,
    fresh: 0,
    state: "Done",
    need: 1,
    at: AT,
    ok: OK,
    pdlPeople: [clone(oldLine)],
    pdl: { n: 1, total: 1 },
    run: { id: "run-inv-old", status: "done", taken: 1, total: 1, running: false }
  });
  return d;
};
/* o: { docs, size, hold (ms per person call), fail: call numbers answered 500, busyOnce, busyAlways (ids), outAt: call number answered out of credits, running } */
async function page(o) {
  const [w, h] = o.size,
    ctx = await b.newContext({ viewport: { width: w, height: h } }),
    pg = await ctx.newPage();
  pg.setDefaultTimeout(6000);
  const P = {
    pg,
    ctx,
    errs: [],
    calls: [],
    rec: [],
    got: o.got || {},
    fly: 0,
    maxFly: 0,
    asked: new Map(),
    runPosts: 0,
    getRuns: 0
  };
  pg.on("pageerror", e => P.errs.push(String(e.message).slice(0, 200)));
  await pg.addInitScript(() => {
    window.__appPdlAsk = true;
    window.__lt = [];
    window.__rd = [];
    const hk = () => {
      const K = window.moonshine.APP;
      if (!K || !K.redraw) return setTimeout(hk, 30);
      if (K.__rdw) return;
      const f = K.redraw;
      K.redraw = function () {
        const t = performance.now(),
          r = f.apply(this, arguments);
        window.__rd.push(Math.round(performance.now() - t));
        return r;
      };
      K.__rdw = 1;
    };
    hk();
    try {
      new PerformanceObserver(l =>
        l.getEntries().forEach(e => window.__lt.push([Math.round(e.startTime), Math.round(e.duration)]))
      ).observe({ type: "longtask", buffered: true });
    } catch (e) {}
  });
  await pg.route(
    u => !/^(localhost|127\.0\.0\.1)$/.test(new URL(u).hostname),
    r => r.abort()
  );
  await pg.route(
    u => new URL(u).pathname.startsWith("/api/"),
    async r => {
      const q = r.request(),
        u = new URL(q.url()),
        p = u.pathname,
        m = q.method(),
        J = (s, v) =>
          r.fulfill({ status: s, contentType: "application/json", body: JSON.stringify(v) }).catch(() => {});
      if (p === "/api/v3/boot") return J(404, { error: { code: "not-found" } });
      if (p === "/api/v3/state" && m === "GET") return J(200, { docs: o.docs || {}, at: {}, me: ME });
      if (p.startsWith("/api/v3/state/") && m === "GET") return J(404, { error: { code: "not-found" } });
      if (p.startsWith("/api/v3/state/") && m === "PUT") return J(200, { ok: true, at: "t1" });
      if (p === "/api/v3/crm") return J(200, { mode: "real", available: false, reason: "CRM is not connected" });
      if (p.startsWith("/api/v3/crm/"))
        return J(200, { mode: "real", available: false, reason: "CRM is not connected" });
      if (p === "/api/v3/copy/team") return J(200, { people: [], teams: [], total: 0, at: null });
      if (p === "/api/v3/unipile/accounts") return J(200, { accounts: [] });
      if (p === "/api/v3/outlook/status") return J(200, { connected: false, account: null, since: null });
      if (p.startsWith("/api/v3/people-search")) {
        let body = null;
        try {
          body = JSON.parse(q.postData() || "null");
        } catch (e) {
          body = null;
        }
        const c = { m, p, body, t0: Date.now(), t1: null };
        P.calls.push(c);
        const ppl = () =>
          Array.from({ length: N }, (_, i) => i + 1).map(k => (P.got["rn-" + k] ? clone(P.got["rn-" + k]) : row(k)));
        if (p === `/api/v3/people-search/run/${RUN}` && m === "GET") {
          P.getRuns++;
          const from = +u.searchParams.get("from") || 0;
          if (o.running && !P.runPosts)
            return J(200, {
              runId: RUN,
              status: "running",
              source: "renidly",
              progress: { taken: 50, total: null, done: false, filtered: 0 },
              people: ppl().slice(0, 50).slice(from)
            });
          return J(200, {
            runId: RUN,
            status: "done",
            source: "renidly",
            progress: { taken: N, total: N, done: true, filtered: 0 },
            people: ppl().slice(from)
          });
        }
        if (p === "/api/v3/people-search/run" && m === "POST") {
          P.runPosts++;
          await wait(1200);
          c.t1 = Date.now();
          return J(200, {
            runId: RUN,
            status: "done",
            source: "renidly",
            progress: { taken: N, total: N, done: true, filtered: 0 },
            people: ppl().slice(50)
          });
        }
        if (p === "/api/v3/people-search/person" && m === "POST") {
          const ids = body && typeof body.id === "string" ? [body.id] : body && Array.isArray(body.ids) ? body.ids : [],
            k0 = P.rec.length + 1;
          P.rec.push(c);
          P.fly++;
          P.maxFly = Math.max(P.maxFly, P.fly);
          ids.forEach(id => P.asked.set(id, (P.asked.get(id) || 0) + 1));
          await wait(o.hold || 150);
          P.fly--;
          c.t1 = Date.now();
          if (body.runId !== RUN) return J(404, { error: { code: "not-found" } });
          if ((o.fail || []).includes(k0)) return J(500, { error: { code: "failed", message: "invented failure" } });
          if (o.outAt === k0)
            return o.out422
              ? J(422, { error: { code: "refused", message: OUT } })
              : J(200, {
                  people: [],
                  credits: 0,
                  error: OUT,
                  outOfCredits: true
                }); /* the server: 200 with outOfCredits when some were paid, else ctx.fail("refused", OUT) */
          const people = [],
            busy = [];
          for (const id of ids) {
            const k = +String(id).replace(/^rn-/, "");
            if ((o.busyAlways || []).includes(id) || ((o.busyOnce || []).includes(id) && P.asked.get(id) === 1)) {
              busy.push(id);
              continue;
            }
            const x = P.got[id] || fullOf(k);
            P.got[id] = x;
            people.push(clone(x));
          }
          if (ids.length === 1 && busy.length && typeof body.id === "string")
            return J(409, { error: { code: "conflict" } });
          return J(200, {
            people,
            credits: people.length,
            ...(busy.length ? { busy, busyReason: "this person is being asked by another request" } : {})
          });
        }
        return J(503, { error: { code: "unavailable", message: "not reached in this test" } });
      }
      if (m !== "GET" || p.startsWith("/api/v3/ai/"))
        return J(503, { error: { code: "unavailable", message: "not reached in this test" } });
      return r.continue();
    }
  );
  await pg.goto(REAL + `?view=o01-searches&state=one&s=${o.s == null ? 1 : o.s}&nopdl=1`, { waitUntil: "load" });
  return P;
}
const ev = (P, f, a) => P.pg.evaluate(f, a).catch(e => ({ evalErr: String(e.message).slice(0, 200) }));
const shot = async (P, name) => {
  if (!SHOTS) return;
  fs.mkdirSync(SHOTS, { recursive: true });
  await ev(P, () => {
    const e = document.querySelector("#view .o01sr-res");
    if (e) e.scrollIntoView({ block: "start" });
  });
  await P.pg.waitForTimeout(120);
  await P.pg.screenshot({ path: path.join(SHOTS, name + ".png") });
};
/* what the screen shows now: the reads line, the end line, the note, the rows in order (ids), the scored rows */
const look = P =>
  ev(P, () => {
    const t = s => {
      const e = document.querySelector(s);
      return e ? e.innerText.replace(/\s+/g, " ").trim() : null;
    };
    const rows = [...document.querySelectorAll("#view .o01tb.ppl [data-sr-person]")]
      .map(r => {
        const m = (r.innerText.match(/Invented Renidly (\d+)/) || [])[1];
        return m ? "rn-" + m : null;
      })
      .filter(Boolean);
    const rd = document.querySelector("#view [data-o01sk-reading]");
    if (rd) window.__rdSeen = true;
    const endEl = document.querySelector("#view [data-rd-end]"),
      lite = ((window.moonshine.O01PDL && window.moonshine.O01PDL.people()) || []).some(
        p => p && p.lite && p.vendor === "renidly"
      );
    const end = endEl
      ? endEl.hasAttribute("data-rd-out")
        ? endEl.getAttribute("data-tip")
        : endEl.innerText.replace(/\s+/g, " ").trim()
      : window.__rdSeen && !rd && !lite
        ? "all read"
        : null;
    return {
      line: t("#view [data-rd-line]"),
      end,
      note: t("#view [data-rd-note]"),
      stop: !!document.querySelector("#view [data-rd-stop]"),
      rows,
      scored: document.querySelectorAll("#view .o01tb.ppl [data-sr-person] [data-computed]").length,
      panel: t("#view aside.o01sr-pp header"),
      lt: (window.__lt || []).slice(),
      rd: (window.__rd || []).slice()
    };
  });
const until = async (P, f, ms) => {
  const t0 = Date.now();
  let v;
  while (Date.now() - t0 < ms) {
    v = await look(P);
    if (f(v)) return v;
    await P.pg.waitForTimeout(60);
  }
  return v;
};
const rec = P =>
  P.rec.map(c => ({
    ids: c.body && c.body.ids,
    id: c.body && c.body.id,
    contact: c.body && "contact" in c.body,
    runId: c.body && c.body.runId,
    t0: c.t0,
    t1: c.t1
  }));
const idsOf = P => rec(P).flatMap(c => c.ids || (c.id ? [c.id] : []));
const COUNTS = []; /* the count of calls and ids of each run of 100 */

for (const size of SIZES) {
  const Z = size.join("x");
  if (PART.has("all")) {
    /* F1 F2 F8 F9 F10 F11: a search of 100 short lines, opened */
    const P = await page({ docs: store(), size, hold: 260 });
    const v0 = await until(P, v => !!v.line, 6000),
      order0 = v0.rows.slice(),
      seen = [],
      orders = [];
    /* F9: while the records load, a short line shows the search's words of its headline and About text, and its languages */
    const cells = await ev(P, () =>
      [...document.querySelectorAll("#view .o01tb.ppl [data-sr-person]")].slice(0, 20).map(r => ({
        id: (r.innerText.match(/Invented Renidly (\d+)/) || [])[1],
        role: (r.querySelector(".g0") || {}).innerText || "",
        words: [...r.children].map(c => c.innerText.replace(/\s+/g, " ").trim())
      }))
    );
    await shot(P, `reads-progress-${Z}`);
    /* the panel opened during the reads stays open on the same person */
    const pick = order0[2];
    await P.pg.click(`#view .o01tb.ppl [data-sr-person] >> nth=2`).catch(() => {});
    await P.pg.waitForTimeout(250);
    const pan0 = (await look(P)).panel;
    let v = v0;
    const t0 = Date.now();
    while (Date.now() - t0 < 30000) {
      v = await look(P);
      if (v.end) break;
      if (v.line) {
        seen.push(v.line);
        orders.push(v.rows.join(","));
      }
      await P.pg.waitForTimeout(80);
    }
    await P.pg.waitForTimeout(500);
    const v1 = await look(P);
    await shot(P, `reads-end-${Z}`);
    const R = rec(P),
      ids = idsOf(P),
      uniq = new Set(ids);
    COUNTS.push(
      `${Z} run of 100: ${R.length} calls, ${ids.length} ids, ${uniq.size} distinct, sizes ${JSON.stringify(R.map(c => (c.ids || []).length))}, at most ${P.maxFly} at once`
    );
    say(
      !!v0.line && /^Reading profiles \d+ of 100 Stop$/.test(v0.line),
      `F2 ${Z} progress in the strip (round 3 D2): "Reading profiles N of 100" with Stop`,
      v0.line
    );
    say(
      seen.some(l => /profiles (?!0 |100 )\d+ of 100/.test(l)),
      `F2 ${Z} the count goes up during the reads (a line between 0 and 100 seen)`,
      [...new Set(seen)].slice(0, 12)
    );
    say(
      R.length === 10 && R.every(c => Array.isArray(c.ids) && c.ids.length === 10 && !c.contact && c.runId === RUN),
      `F1 ${Z} the screen read every record by itself: 10 calls POST person { runId, ids } of 10 ids, never contact`,
      R.map(c => [c.ids && c.ids.length, c.contact])
    );
    say(P.maxFly <= 2 && P.maxFly === 2, `F1 ${Z} at most 2 requests in flight (seen ${P.maxFly})`, P.maxFly);
    say(
      JSON.stringify(ids) === JSON.stringify(order0),
      `F1 ${Z} in the list's order (the ids of the calls, in order, are the rows from top to bottom)`,
      { ids: ids.slice(0, 12), rows: order0.slice(0, 12) }
    );
    say(ids.length === 100 && uniq.size === 100, `F8 ${Z} no person asked twice: 100 ids, 100 distinct`, {
      n: ids.length,
      u: uniq.size
    });
    say(
      orders.length > 3 && orders.every(o => o === order0.join(",")),
      `F2 ${Z} the order of the rows does not change while the reads go on (${orders.length} looks)`,
      orders.length
    );
    say(
      v1.end === "all read",
      `F2 ${Z} at the end the reading counter goes away and every line is read (round 3 D2; it was "100 people read and scored")`,
      v1.end
    );
    say(v1.scored >= 90, `F2 ${Z} the whole list is scored (${v1.scored} rows show a computed score)`, v1.scored);
    const scs = await ev(P, () =>
      [...document.querySelectorAll("#view .o01tb.ppl [data-sr-person]")].map(r => {
        const c = r.querySelector("[data-computed]");
        return c ? +(c.innerText.match(/\d+/) || [NaN])[0] : null;
      })
    );
    say(
      scs.length === 100 && scs.every((x, k) => Number.isFinite(x) && (k === 0 || scs[k - 1] >= x)),
      `F2 ${Z} at the end the list is in score order (the invented need gives every person the same score, so the order cannot be seen to change)`,
      [...new Set(scs)].slice(0, 8)
    );
    say(
      !!pan0 && v1.panel === pan0 && pan0.includes("Invented Renidly " + pick.slice(3)),
      `F2 ${Z} the person open in the panel stays open`,
      { pan0, pan1: v1.panel, pick }
    );
    say(
      v0.note === null && v1.note === null,
      `F10 ${Z} no muted line under the run line (round 3 D3: the reading counter says it)`,
      { a: v0.note, b: v1.note }
    );
    const wl = cells.filter(c => c.id && +c.id % 7),
      nl = cells.filter(c => c.id && !(+c.id % 7));
    say(
      wl.length > 0 && wl.every(c => c.words.some(x => /forklift/.test(x)) && c.words.some(x => /^NL/.test(x))),
      `F9 ${Z} a short line shows the search's words found in its headline and About text, and its languages`,
      wl.slice(0, 2)
    );
    say(
      nl.length > 0 && nl.every(c => c.words.includes("None found")),
      `F9 ${Z} "None found" only when none is found`,
      nl.slice(0, 2)
    );
    const lt = v1.lt.filter(x => x[0] >= 0),
      mx = lt.reduce((a, x) => Math.max(a, x[1]), 0);
    console.log(
      `INFO ${Z} longest pause of the page (longtask) during the open and the reads of 100: ${mx} ms over ${lt.length} long tasks`
    );
    const rmx = v1.rd.reduce((a, x) => Math.max(a, x), 0);
    console.log(`INFO ${Z} redraws of the screen from the open to the end: ${v1.rd.length}, the longest ${rmx} ms`);
    say(
      mx < 400,
      `F11 ${Z} the list stays usable: the longest pause of the page with 100 people is ${mx} ms (under 400)`,
      lt.slice(-10)
    );
    say(!P.errs.length, `${Z} 0 page errors (run of 100)`, P.errs);
    await P.ctx.close();
  }
  if (PART.has("running")) {
    /* F1: a run still going on: no record is read before it ends; then all are */
    const P = await page({ docs: store(true), size, hold: 120, running: true });
    await P.pg.waitForTimeout(700);
    const early = P.rec.length;
    const v = await until(P, v => !!v.end, 20000);
    const runEnd = (P.calls.find(c => c.p.endsWith("/people-search/run") && c.m === "POST") || {}).t1,
      first = (P.rec[0] || {}).t0;
    say(
      early === 0 && !!runEnd && !!first && first >= runEnd && v.end === "all read",
      `F1 ${Z} while the run goes on no record is read; when it ends the screen reads all 100`,
      { early, runEnd, first, end: v.end, posts: P.runPosts }
    );
    await P.ctx.close();
  }
  if (PART.has("fail")) {
    /* F4 */
    const P = await page({ docs: store(), size, hold: 120, fail: [3] });
    const v = await until(P, v => !!v.end, 20000);
    const failIds = (rec(P)[2] || {}).ids || [];
    say(
      v.end === "10 could not be read Try again",
      `F4 ${Z} a chunk that fails leaves its short lines; "10 could not be read" with Try again (round 3 D2; it was "90 read, 10 could not be read")`,
      v.end
    );
    const lite = await ev(
      P,
      ids =>
        ids.map(id => {
          const r = [...document.querySelectorAll("#view .o01tb.ppl [data-sr-person]")].find(x =>
            new RegExp("Invented Renidly " + id.slice(3) + "\\b").test(x.innerText)
          );
          return r
            ? !r.querySelector("[data-computed]") && /Invented forklift lead|Invented planner/.test(r.innerText)
            : null;
        }),
      failIds
    );
    say(
      lite.length === 10 && lite.every(x => x === true),
      `F4 ${Z} the 10 people of the failed chunk keep their short line (headline, no score)`,
      lite
    );
    await shot(P, `reads-failed-${Z}`);
    const before = P.rec.length;
    await P.pg.click("#view [data-rd-again]").catch(() => {});
    const v2 = await until(P, v => v.end === "all read", 8000);
    const after = rec(P).slice(before);
    say(
      after.length === 1 && JSON.stringify(after[0].ids) === JSON.stringify(failIds) && v2.end === "all read",
      `F4 ${Z} Try again reads those 10 only, in one call`,
      { calls: after.map(c => c.ids), end: v2.end }
    );
    say(
      new Set(idsOf(P)).size === 100 && idsOf(P).length === 110,
      `F8 ${Z} only the failed 10 were asked a second time (110 ids, 100 distinct)`,
      idsOf(P).length
    );
    await P.ctx.close();
  }
  if (PART.has("busy")) {
    /* F6: rn-5 busy once (read on its second ask), rn-7 busy twice (left as a short line) */
    const P = await page({ docs: store(), size, hold: 120, busyOnce: ["rn-5"], busyAlways: ["rn-7"] });
    const v = await until(P, v => !!v.end, 20000),
      R = rec(P),
      last = R[R.length - 1] || {},
      others = R.slice(0, -1);
    say(
      P.asked.get("rn-5") === 2 &&
        P.asked.get("rn-7") === 2 &&
        JSON.stringify(last.ids) === JSON.stringify(["rn-5", "rn-7"]) &&
        others.every(c => c.t1 <= last.t0),
      `F6 ${Z} a busy person is asked once more after all the others (one last call ["rn-5","rn-7"])`,
      { asked5: P.asked.get("rn-5"), asked7: P.asked.get("rn-7"), last: last.ids }
    );
    say(
      v.end === "1 could not be read Try again",
      `F6 ${Z} still busy then: left as a short line ("1 could not be read"; round 3 D2)`,
      v.end
    );
    await P.ctx.close();
  }
  for (const o422 of [false, true])
    if (PART.has("credits")) {
      /* F5, both answers of the server */
      const P = await page({ docs: store(), size, hold: 200, outAt: 3, out422: o422 });
      const Z = size.join("x") + (o422 ? " (422)" : " (200)");
      const v = await until(P, v => !!v.end, 20000);
      const outT = (P.rec[2] || {}).t1;
      await P.pg.waitForTimeout(2500);
      const v2 = await look(P);
      const after = P.rec.filter(c => c.t0 > outT);
      say(
        P.rec.length >= 3 && after.length === 0 && P.rec.length <= 4,
        `F5 ${Z} out of credits: the reads stop at once (no call starts after the answer; ${P.rec.length} calls in all)`,
        rec(P).map(c => c.ids && c.ids.length)
      );
      say(
        /renidly, the paid people search, has no credits left/.test(v.end || "") && v2.end === v.end,
        `F5 ${Z} the out-of-credits sentence names renidly; nothing asks again by itself (2.5 s later)`,
        v.end
      );
      const nlite = await ev(
        P,
        () =>
          [...document.querySelectorAll("#view .o01tb.ppl [data-sr-person]")].filter(
            r => /Invented forklift lead|Invented planner/.test(r.innerText) && !r.querySelector("[data-computed]")
          ).length
      );
      say(P.rec.length >= 3 && nlite >= 70, `F5 ${Z} the rest stay short lines (${nlite})`, nlite);
      await shot(P, `reads-credits-${size.join("x")}${o422 ? "-422" : ""}`);
      await P.ctx.close();
    }
  if (PART.has("stop")) {
    /* F7 */
    const P = await page({ docs: store(), size, hold: 700 });
    await until(P, v => P.rec.filter(c => c.t1).length >= 2, 10000);
    await P.pg.click("#view [data-rd-stop]").catch(() => {});
    const tStop = Date.now();
    const flyAt = P.rec.filter(c => !c.t1).length;
    const v = await until(P, v => !!v.end, 8000);
    await P.pg.waitForTimeout(2500);
    const v2 = await look(P);
    const startedAfter = P.rec.filter(c => c.t0 > tStop + 30).length,
      inFlight = P.rec.filter(c => c.t0 <= tStop);
    say(
      P.rec.length >= 2 && startedAfter === 0 && inFlight.every(c => c.t1),
      `F7 ${Z} Stop: no new chunk starts; the ${flyAt} in flight are kept`,
      { startedAfter, n: P.rec.length }
    );
    const read = inFlight.length * 10,
      left = 100 - read;
    say(
      v.end === `${left} not read Read them` && v2.end === v.end && P.rec.length === inFlight.length,
      `F7 ${Z} a stopped search does not start again by itself; the line offers "Read the ${left} full records left"`,
      { end: v.end, later: v2.end }
    );
    await shot(P, `reads-stopped-${Z}`);
    await P.pg.click("#view [data-rd-rest]").catch(() => {});
    const v3 = await until(P, v => v.end === "all read", 20000);
    say(
      v3.end === "all read" && idsOf(P).length === 100 && new Set(idsOf(P)).size === 100,
      `F7 ${Z} the rest is read on request; no one asked twice`,
      { end: v3.end, ids: idsOf(P).length }
    );
    await P.ctx.close();
  }
  if (PART.has("reload")) {
    /* F8 across a reload in the middle */
    const P = await page({ docs: store(), size, hold: 400 });
    await until(P, v => P.rec.filter(c => c.t1).length >= 3, 10000);
    const before = P.rec.length;
    const tR = Date.now();
    await P.pg.reload({ waitUntil: "load" });
    const v = await until(P, v => !!v.end, 25000);
    await P.pg.waitForTimeout(300);
    /* the chunks answered before the reload are known to the new page (the run answers their full records); a chunk still in flight at the
       reload is answered to the old page only: the new page may ask it again (the server does not pay a person twice) */
    const done1 = rec(P)
        .slice(0, before)
        .filter(c => c.t1 && c.t1 <= tR)
        .flatMap(c => c.ids || []),
      fly1 = rec(P)
        .slice(0, before)
        .filter(c => !(c.t1 && c.t1 <= tR))
        .flatMap(c => c.ids || []),
      second = rec(P)
        .slice(before)
        .flatMap(c => c.ids || []),
      da = new Set(done1);
    console.log(
      `INFO ${Z} reload: ${done1.length} ids answered before it, ${fly1.length} in flight at it, ${second.length} asked after it, ${second.filter(id => fly1.includes(id)).length} of those were in flight`
    );
    say(
      second.length > 0 &&
        second.every(id => !da.has(id)) &&
        new Set([...done1, ...fly1, ...second]).size === 100 &&
        new Set(second).size === second.length,
      `F8 ${Z} a reload in the middle: the reads go on with the people not read yet; none answered before the reload is asked again, none twice after it`,
      { done1: done1.length, fly1: fly1.length, second: second.length }
    );
    say(v.end === "all read", `F1 ${Z} after the reload the opened search reads the rest by itself`, v.end);
    await P.ctx.close();
  }
  if (PART.has("old")) {
    /* F12: the old vendor: no record read */
    const d = store();
    const P = await page({ docs: d, size, s: 3 });
    await P.pg.waitForTimeout(2500);
    const v = await look(P);
    const t = await ev(P, () => (document.querySelector("#view") || {}).innerText || "");
    say(
      P.rec.length === 0 && !v.line && !v.end && !v.note && /Invented Oldvendor One/.test(t),
      `F12 ${Z} the old vendor's search: no record read, no reads line`,
      { calls: P.rec.length, line: v.line, end: v.end }
    );
    await P.ctx.close();
  }
}
COUNTS.forEach(l => console.log("COUNT " + l));
console.log(`${n - bad} of ${n} OK${bad ? `, ${bad} BAD` : ""}`);
await b.close();
servers.forEach(s => s.close());
clearTimeout(kill);
process.exit(bad ? 1 : 0);
