// PART=Y1,Y3,Y4,Y6,Y8,Y9 (default: all; SPEED: the draw times, median of 9).
// The store is answered inside the page (the harness of drive-need-found.mjs): boot 404, state GET = the scenario, PUTs kept in memory, the mode answer
// (real, CRM not connected; or sample); every other non-GET /api is answered 503 (the reasons route too); nothing leaves this computer.
// Invented data only: the five invented CRM people of fixtures/inbox-made-people.json, the three invented needs of fixtures/empty3-store-ideal.json
// and invented found people. APP_BASE: the app in sample mode; APP_REAL: the app in real mode. EMPTY_PUB=<folder>: serve that copy of public/ (red runs).
// SIZES=1440x900,1280x800 (default). Every address carries nopdl=1. Never clicks what sends a message (a sequence here is a dry run).
import "./lib/env.mjs";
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
}, 1200000);
let BASE = process.env.APP_BASE || "http://localhost:5245/app/ui/index.html",
  REAL = process.env.APP_REAL || "http://localhost:5246/app/ui/index.html";
const SIZES = (process.env.SIZES || "1440x900,1280x800").split(",").map(s => s.split("x").map(Number));
const PART = new Set((process.env.PART || "Y1,Y3,Y4,Y6,Y8,Y9,R1,R3,R4").split(","));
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
  const P = { pg, ctx, errs: [], puts: {}, putLog: [], reqs: [], docs: o.docs || {} };
  pg.on("pageerror", e =>
    P.errs.push(
      (
        String(e.message) +
        " @ " +
        String(e.stack || "")
          .split("\n")
          .slice(1, 3)
          .map(x => x.trim().replace(/^.*\/ui\//, ""))
          .join(" < ")
      ).slice(0, 260)
    )
  );
  pg.on("request", q => {
    if (!/\.(js|css|svg|png|woff2?|html)(\?|$)/.test(q.url()))
      P.reqs.push([Date.now(), q.method(), new URL(q.url()).pathname]);
  });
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
      if (o.refuse && p.startsWith("/api/v3/state/x.found") && m === "PUT") {
        P.putLog.push("refused:" + decodeURIComponent(p.split("/").pop()));
        return J(413, { error: { code: "too-large", message: "invented refusal" } });
      }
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
      return J(404, { error: { code: "not-found", message: "answered inside the page" } });
    }
  );
  await pg.goto(
    (o.sample ? BASE : REAL) +
      `?view=${o.view || "o01-home"}${o.arg ? "&" + o.arg : ""}${o.sample ? "&nostore=1" : ""}&nopdl=1`,
    { waitUntil: "load" }
  );
  await pg.waitForTimeout(o.wait || 1600);
  return P;
}
const ev = (P, f, a) => P.pg.evaluate(f, a).catch(e => ({ evalErr: String(e.message).slice(0, 200) }));
const flush = async P => {
  await ev(P, () => window.moonshine.AppStore && window.moonshine.AppStore.flush && window.moonshine.AppStore.flush());
  await P.pg.waitForTimeout(400);
};
const tap = async (P, sel, log) => {
  try {
    await P.pg.click(sel, { timeout: 4000 });
  } catch (e) {
    log.push("no " + sel);
  }
  await P.pg.waitForTimeout(450);
};
const toast = P =>
  ev(P, () => {
    const t = document.getElementById("toast");
    return t ? t.textContent.trim() : null;
  });
const shot = async (P, name) => {
  if (SHOTS) {
    fs.mkdirSync(SHOTS, { recursive: true });
    await P.pg.screenshot({ path: path.join(SHOTS, name + ".png") });
  }
};
const FIX = f => JSON.parse(fs.readFileSync(path.join(here, "fixtures", f), "utf8"));
const IDEAL = FIX("empty3-store-ideal.json"),
  PEOPLE0 = FIX("inbox-made-people.json");
const clone = v => JSON.parse(JSON.stringify(v));
const fp = (k, o) => ({
  id: "pdl-inv-f" + k,
  pdl: true,
  name: "Invented Found " + k,
  short: "Invented F" + k,
  initials: "IF",
  headline: "Invented planner",
  current: "Invented planner at Invented Works",
  location: "Ghent, Belgium",
  linkedin: "https://www.linkedin.com/in/invented-found-" + k,
  years_total: 10 + (k % 9),
  positions: [{ title: "Invented planner", company: "Invented Works", website: "", from: 2014, to: null }],
  languages: [{ name: "French" }],
  skills: ["Invented skill A"],
  education: [{ school: "Invented School", degree: "Master" }],
  summary: "Invented summary.",
  cm: 1,
  ct: 0,
  open_to_work: true,
  score: null,
  computed: false,
  sig: "",
  ...(o || {})
});
const OK0 = { at: "2026-12-06T09:00:00.000Z", by: "Judge" };
/* the store: the ideal store's three needs; need 1 holds the five invented CRM people (Invented One Selected, Two and Three Sourced, Four Selected, Five marked Do not contact);
   search 1 (need 1) found 8 people, its run done; search 3 (need 1) found 55 people; search 4 has no need (found person 90); search 5 (need 2) is running when `run2` is set. */
const store = o => {
  const d = clone(IDEAL),
    O = o || {};
  d.data.d.people = PEOPLE0.map(p => {
    const q = clone(p);
    q.o01st = { ...(q.o01st || {}), 1: /bo-inv-[23]/.test(q.bo.id) ? 0 : 1 };
    if (q.bo.id === "bo-inv-5") q.bo.doNotContact = true;
    return q;
  });
  delete d["x.inbox"];
  d["ui.table"] = { v: 1, d: {} };
  d["x.needs"].d.forEach((x, i) => {
    delete x.gone;
    delete x.added;
    x.people = [];
  });
  d["x.needs"].d[1].added = [1, 2, 3, 4, 5].map(k => ({
    who: "bo:bo-inv-" + k,
    id: "inv-m" + k,
    mode: "real",
    status: k === 2 || k === 3 ? "Sourced" : "Kept",
    s: k === 2 || k === 3 ? 0 : 1,
    search: "Invented search B",
    at: "2026-12-06T09:00:00.000Z"
  }));
  const S = d["x.searches"].d;
  S[1] = {
    ...S[1],
    ok: {
      at: S[1].at,
      by: "Invented Reader"
    } /* a dated search shows its people once its criteria are confirmed (data.ts searchOK) */,
    name: "Invented found search",
    state: "Done",
    found: 8,
    pdlPeople: [1, 2, 3, 4, 5, 6, 7, 8].map(k => fp(k)),
    pdl: { n: 8, total: 8 },
    run: { id: "run-inv-1", status: "done", taken: 8, total: 8, running: false, line: "" }
  };
  S[2] = {
    ...S[2],
    state: O.run2 ? "Running" : "Done",
    run: O.run2
      ? { id: "run-inv-2", status: "running", taken: 3, total: 40, running: true, line: "" }
      : { id: "run-inv-2", status: "done", taken: 0, total: 0, running: false, line: "" }
  };
  S.push({
    name: "Invented big search",
    src: "LinkedIn",
    ic: "linkedin",
    sched: "Once",
    found: 55,
    fresh: 0,
    state: "Done",
    need: 1,
    at: "2026-12-06T10:00:00.000Z",
    ok: OK0,
    pdlPeople: Array.from({ length: 55 }, (_, j) => fp(100 + j)),
    pdl: { n: 55, total: 55 },
    run: { id: "run-inv-3", status: "done", taken: 55, total: 55, running: false }
  });
  S.push({
    name: "Invented search with no need",
    src: "LinkedIn",
    ic: "linkedin",
    sched: "Once",
    found: 1,
    fresh: 0,
    state: "Done",
    at: "2026-12-06T11:00:00.000Z",
    ok: OK0,
    pdlPeople: [fp(90)],
    pdl: { n: 1, total: 1 },
    run: { id: "run-inv-4", status: "done", taken: 1, total: 1, running: false }
  });
  return d;
};
const merge = (docs, P) => {
  const a = clone(docs);
  for (const k of Object.keys(P.puts)) a[k] = clone(P.puts[k]);
  return a;
};
const who = a => (a && typeof a === "object" ? a.who || (a.id != null ? "id:" + a.id : null) : a);
const addedOf = (docs, i) => ((docs["x.needs"] && docs["x.needs"].d[i] && docs["x.needs"].d[i].added) || []).map(who);
/* the choices this page stored (a choices document holds the earlier ones of the scenario too: those are left out) */
const chOf = docs => {
  const out = [];
  for (const k of Object.keys(docs || {}))
    if (/^choices\./.test(k) && !/\.dec$/.test(k)) {
      const v = docs[k];
      out.push(...(Array.isArray(v) ? v : v && Array.isArray(v.d) ? v.d : []));
    }
  return out;
};
const choicePuts = P => {
  const old = new Set(chOf(P.docs).map(c => c.id));
  return chOf(P.puts).filter(c => !old.has(c.id));
};
const placeOf = (P, name) =>
  ev(
    P,
    nm => {
      const r = [...document.querySelectorAll(".o01tb.ppl [data-sr-person]")].find(x =>
        new RegExp(nm + "(?!\\d)").test(x.textContent)
      );
      return r ? r.dataset.srPerson : null;
    },
    name
  );
const openRow = async (P, name, log) => {
  const pl = await placeOf(P, name);
  if (pl == null) {
    log.push("no row " + name);
    return null;
  }
  try {
    await P.pg.click(`.o01tb.ppl [data-sr-person="${pl}"] .who`, { timeout: 3000 });
  } catch (e) {
    try {
      await P.pg.click(`.o01tb.ppl [data-sr-person="${pl}"]`, { timeout: 3000 });
    } catch (e2) {
      log.push("no click " + name);
    }
  }
  await P.pg.waitForTimeout(450);
  return pl;
};
const srch = (docs, at, size, extra) =>
  page({ docs, size, view: "o01-searches", arg: "state=one&s=" + at, ...(extra || {}) });
/* the pop-up as seen: title, second line, number of person lines, the one-line case, Save's state */
const pop = P =>
  ev(P, () => {
    const r = document.querySelector("[data-rs-pop]");
    if (!r) return null;
    const sub = r.querySelector("[data-rs-sub]") || r.querySelector(".o01rs-dh small"),
      ok = r.querySelector("[data-rs-ok]"),
      ls = r.querySelector(".o01rs-ls");
    const bd = getComputedStyle(r, "::backdrop"),
      cs = getComputedStyle(r);
    return {
      title: ((r.querySelector(".o01rs-dh b") || {}).textContent || "").trim(),
      sub: sub ? sub.textContent.trim() : null,
      lines: r.querySelectorAll("[data-rs-row]").length,
      all: !!r.querySelector("[data-rs-all]"),
      one: ((r.querySelector("[data-rs-one]") || {}).textContent || "").trim(),
      listShown: !!(ls && !ls.hidden && ls.offsetParent),
      ok: ok ? { dis: ok.disabled, t: ok.textContent.trim() } : null,
      blur: [bd.backdropFilter, cs.backdropFilter].join(" ").includes("blur")
    };
  });
/* type a reason, then click the pop-up's title: the menu of the line closes (as a person does before the Save button) */
const typeIn = async (P, sel, text) => {
  await P.pg.click(sel, { timeout: 3000 }).catch(() => {});
  await P.pg.keyboard.type(text, { delay: 15 });
  await P.pg.waitForTimeout(150);
  await P.pg.click("[data-rs-pop] .o01rs-dh b", { timeout: 2000 }).catch(() => {});
  await P.pg.waitForTimeout(250);
};
const props = (P, i) =>
  ev(
    P,
    i => {
      const X = window.moonshine.O01X,
        R = window.moonshine.O01REASON;
      return R ? R.proposals(window.moonshine.O01NEED.key(X.needs[i])).n : null;
    },
    i
  );
/* the time from the click to the pop-up on screen, read inside the page */
const armTimer = P =>
  ev(P, () => {
    window.__rsT = null;
    const t0 = { v: 0 };
    document.addEventListener(
      "click",
      () => {
        t0.v = performance.now();
      },
      { capture: true, once: true }
    );
    const mo = new MutationObserver(() => {
      if (document.querySelector("[data-rs-pop]") && window.__rsT == null) {
        window.__rsT = performance.now() - t0.v;
        mo.disconnect();
      }
    });
    mo.observe(document.body, { childList: true });
  });

for (const size of SIZES) {
  const Z = size.join("x");
  if (PART.has("Y1") || PART.has("Y3")) {
    let docs = store();
    /* Y1: the panel's Add on a found person of a search of need 1 opens the pop-up; Save stores one choice and then adds the person */
    {
      const P = await srch(docs, 1, size);
      const log = [];
      await openRow(P, "Invented F1", log);
      const n0 = await props(P, 1);
      await armTimer(P);
      await tap(P, "aside.o01sr-pp footer [data-sr-add]", log);
      const pp = await pop(P),
        ms = await ev(P, () => window.__rsT);
      await shot(P, `y1-search-pop-1-${Z}`);
      await flush(P);
      const before = P.puts["x.needs"] ? addedOf(P.puts, 1) : [];
      say(
        !!pp &&
          pp.title === "Why Selected?" &&
          pp.sub === "1 person, from the search to the need" &&
          pp.lines === 1 &&
          !before.includes("id:pdl-inv-f1"),
        `Y1 ${Z} the panel's Add opens "Why Selected?" with "1 person, from the search to the need" and adds nobody yet`,
        { pp, before, log }
      );
      say(typeof ms === "number" && ms < 100, `Y9 ${Z} the pop-up shows in under 100 ms after the click`, { ms });
      const r0 = P.reqs.length;
      await typeIn(P, "[data-rs-pop] [data-rs-ln='0'] input", "Invented reason: runs the planning");
      const net = P.reqs.slice(r0).filter(x => x[2].startsWith("/api/"));
      say(net.length === 0, `Y9 ${Z} no network call while typing the reason`, { net });
      await tap(P, "[data-rs-pop] [data-rs-ok]", log);
      const t = await toast(P);
      await flush(P);
      const ad = P.puts["x.needs"] ? addedOf(P.puts, 1) : [],
        ch = choicePuts(P),
        n1 = await props(P, 1);
      say(
        !(await pop(P)) &&
          ad.includes("id:pdl-inv-f1") &&
          ch.length === 1 &&
          ch[0].kind === "yes" &&
          ch[0].person === "pdl-inv-f1" &&
          /runs the planning/.test(ch[0].reason.text) &&
          /added to the need/.test(t || ""),
        `Y1 ${Z} Save stores one "yes" choice for the person, then adds it to need 1 (message: added to the need)`,
        { added: ad, choices: ch.map(c => [c.person, c.kind, c.reason.text]), toast: t, log }
      );
      say(
        n0 != null && n1 === n0 + 1,
        `Y7 ${Z} after the Save the card "From your choices" counts one more choice (proposals n ${n0} to ${n1})`,
        { n0, n1 }
      );
      /* Cancel and Escape: nobody added, nothing stored */
      await openRow(P, "Invented F2", log);
      await tap(P, "aside.o01sr-pp footer [data-sr-add]", log);
      const pe = await pop(P);
      await P.pg.keyboard.press("Escape");
      await P.pg.waitForTimeout(400);
      await flush(P);
      const adE = P.puts["x.needs"] ? addedOf(P.puts, 1) : [],
        chE = choicePuts(P);
      say(
        !!pe && !(await pop(P)) && !adE.includes("id:pdl-inv-f2") && chE.length === 1,
        `Y1 ${Z} Escape closes the pop-up: Invented F2 is not added and no choice is stored`,
        { pe: !!pe, added: adE, choices: chE.length, log }
      );
      /* the ticked group: three ticked people, Cancel keeps the ticks; then the "Same reason for all" line and Save adds the three */
      await P.pg.keyboard.press("Escape");
      await P.pg.waitForTimeout(300);
      for (const nm of ["Invented F2", "Invented F3", "Invented F4"]) {
        const pl = await placeOf(P, nm);
        if (pl == null) log.push("no row " + nm);
        else await tap(P, `.o01tb.ppl [data-sr-person="${pl}"] [data-sr-tick]`, log);
      }
      await tap(P, "[data-sr-addsel]", log);
      const p3 = await pop(P);
      await shot(P, `y1-search-pop-3-${Z}`);
      await tap(P, "[data-rs-pop] footer [data-rs-x]", log);
      const ticks = await ev(
        P,
        () =>
          [...document.querySelectorAll(".o01tb.ppl [data-sr-tick]")].filter(
            x =>
              x.checked ||
              x.getAttribute("aria-checked") === "true" ||
              ((x.closest("[data-sr-person]") || {}).className &&
                /\bon\b|tick/.test(x.closest("[data-sr-person]").className))
          ).length
      );
      const selb = await ev(P, () => ((document.querySelector("#view .o01selb b") || {}).textContent || "").trim());
      await flush(P);
      say(
        !!p3 &&
          p3.sub === "3 people, one line each" &&
          p3.lines === 3 &&
          p3.all &&
          !(await pop(P)) &&
          selb === "3" &&
          !(P.puts["x.needs"] ? addedOf(P.puts, 1) : []).includes("id:pdl-inv-f2"),
        `Y1 ${Z} the ticked group's Add asks for 3 people ("3 people, one line each"); Cancel adds nobody and the 3 stay ticked`,
        { p3, selb, ticks, log }
      );
      await tap(P, "[data-sr-addsel]", log);
      await typeIn(P, "[data-rs-pop] [data-rs-all] input", "Invented shared reason");
      await P.pg.waitForTimeout(200);
      const pv = await pop(P);
      await tap(P, "[data-rs-pop] [data-rs-ok]", log);
      const t3 = await toast(P);
      await flush(P);
      const ad3 = P.puts["x.needs"] ? addedOf(P.puts, 1) : [],
        ch3 = choicePuts(P);
      say(
        pv &&
          pv.ok &&
          !pv.ok.dis &&
          ["id:pdl-inv-f2", "id:pdl-inv-f3", "id:pdl-inv-f4"].every(w => ad3.includes(w)) &&
          ch3.length === 4 &&
          ch3.slice(1).every(c => c.kind === "yes" && /shared reason/.test(c.reason.text)) &&
          /3 people added to the need/.test(t3 || ""),
        `Y1 ${Z} "Same reason for all" fills the 3 lines; Save stores 3 choices and adds the 3 to need 1`,
        { ok: pv && pv.ok, added: ad3, choices: ch3.map(c => c.person), toast: t3, log }
      );
      say(P.errs.length === 0, `Y10 ${Z} no page error on the search screen steps`, { errs: P.errs });
      docs = merge(docs, P);
      await P.ctx.close();
    }
    /* the key s on the open person; the full profile's Add */
    {
      const P = await srch(docs, 1, size);
      const log = [];
      await openRow(P, "Invented F5", log);
      await P.pg.keyboard.press("s");
      await P.pg.waitForTimeout(500);
      const pp = await pop(P);
      await P.pg.keyboard.type("Invented key reason", { delay: 15 });
      await P.pg.keyboard.press("Enter"); /* the keyboard alone: the line has the focus when the pop-up opens */
      await P.pg.waitForTimeout(500);
      await flush(P);
      const ad = P.puts["x.needs"] ? addedOf(P.puts, 1) : [],
        ch = choicePuts(P);
      say(
        !!pp &&
          pp.sub === "1 person, from the search to the need" &&
          ad.includes("id:pdl-inv-f5") &&
          ch.length === 1 &&
          ch[0].person === "pdl-inv-f5",
        `Y1 ${Z} the key s asks the reason; Enter saves it and adds the person`,
        { pp, added: ad, choices: ch.map(c => c.person), log }
      );
      await openRow(P, "Invented F6", log);
      await tap(P, "aside.o01sr-pp [data-sr-full]", log);
      await P.pg.waitForTimeout(400);
      const fb = await ev(P, () => !!document.querySelector("[data-sr-fullbox]"));
      const btn = await ev(P, () => {
        const b =
          document.querySelector("[data-sr-fullbox] [data-sr-add]") ||
          document.querySelector("aside.o01sr-pp footer [data-sr-add]");
        return b ? (b.closest("[data-sr-fullbox]") ? "full" : "panel") : null;
      });
      await tap(P, btn === "full" ? "[data-sr-fullbox] [data-sr-add]" : "aside.o01sr-pp footer [data-sr-add]", log);
      const pf = await pop(P);
      await typeIn(P, "[data-rs-pop] [data-rs-ln='0'] input", "Invented profile reason");
      await tap(P, "[data-rs-pop] [data-rs-ok]", log);
      await flush(P);
      const ad2 = P.puts["x.needs"] ? addedOf(P.puts, 1) : [];
      say(
        !!pf && ad2.includes("id:pdl-inv-f6") && choicePuts(P).length === 2,
        `Y1 ${Z} the profile's Add asks the reason, Save adds the person`,
        { full: fb, btn, pf, added: ad2, log }
      );
      /* Y2: a person already in the need is not asked and not added again */
      await P.pg.keyboard.press("Escape");
      await P.pg.waitForTimeout(300);
      await P.pg.keyboard.press("Escape");
      await P.pg.waitForTimeout(300);
      for (const nm of ["Invented F1", "Invented F2"]) {
        const pl = await placeOf(P, nm);
        if (pl != null) await tap(P, `.o01tb.ppl [data-sr-person="${pl}"] [data-sr-tick]`, log);
        else log.push("no row " + nm);
      }
      const ticked = await ev(P, () => ((document.querySelector("#view .o01selb b") || {}).textContent || "").trim());
      await tap(P, "[data-sr-addsel]", log);
      const pa = await pop(P);
      const t = await toast(P);
      await flush(P);
      const nE = P.puts["x.needs"] ? P.puts["x.needs"].d[1].added.filter(a => who(a) === "id:pdl-inv-f1").length : 1;
      say(
        ticked === "2" && !pa && /already in the need/.test(t || "") && nE === 1 && choicePuts(P).length === 2,
        `Y2 ${Z} people already in the need are not asked and not added again ("already in the need")`,
        { ticked, pop: pa, toast: t, entries: nE, log }
      );
      say(P.errs.length === 0, `Y10 ${Z} no page error (key s, profile, already in the need)`, { errs: P.errs });
      docs = merge(docs, P);
      await P.ctx.close();
    }
    /* Y2: a search with no need asks nothing ("Selected") */
    {
      const P = await srch(docs, 4, size);
      const log = [];
      await openRow(P, "Invented F90", log);
      await tap(P, "aside.o01sr-pp footer [data-sr-add]", log);
      const pp = await pop(P);
      const t = await toast(P);
      say(
        !pp && /Selected/.test(t || "") && choicePuts(P).length === 0,
        `Y2 ${Z} a search with no need asks nothing; the message says Selected`,
        { pop: pp, toast: t, log }
      );
      await P.ctx.close();
    }
    /* Y3: 55 ticked people (tick every person): one line "Same reason for all", "55 people: one reason for all"; Save stores the same reason for each */
    if (PART.has("Y3")) {
      const P = await srch(docs, 3, size, { wait: 2200 });
      const log = [];
      await tap(P, "[data-sr-tickall]", log);
      const k = await ev(P, () => ((document.querySelector("#view .o01selb b") || {}).textContent || "").trim());
      await tap(P, "[data-sr-addsel]", log);
      if (await ev(P, () => !!document.querySelector("[data-sr-addsel-yes]")))
        await tap(P, "[data-sr-addsel-yes]", log);
      const pp = await pop(P);
      await shot(P, `y3-search-pop-55-${Z}`);
      await typeIn(P, "[data-rs-pop] [data-rs-all] input", "Inv");
      const pv = await pop(P);
      await tap(P, "[data-rs-pop] [data-rs-ok]", log);
      await flush(P);
      const ch = choicePuts(P),
        ad = P.puts["x.needs"] ? addedOf(P.puts, 1) : [];
      say(
        k === "55" &&
          !!pp &&
          pp.title === "Why Selected?" &&
          pp.lines === 0 &&
          !pp.listShown &&
          pp.one === "55 people: one reason for all" &&
          pp.ok &&
          pp.ok.dis,
        `Y3 ${Z} 55 people: the pop-up shows the line "Same reason for all" alone, "55 people: one reason for all", Save disabled while it is empty`,
        { k, pp, log }
      );
      say(
        pv &&
          pv.ok &&
          !pv.ok.dis &&
          ch.length === 55 &&
          ch.every(c => c.kind === "yes" && c.reason.text === "Inv") &&
          ad.filter(w => /pdl-inv-f1\d\d$/.test(w)).length === 55 &&
          P.errs.length === 0,
        `Y3 ${Z} Save with that one valid line stores the same reason for each of the 55 and adds them`,
        { ok: pv && pv.ok, choices: ch.length, added: ad.length, errs: P.errs, log }
      );
      await P.ctx.close();
    }
  }
  if (PART.has("R1")) {
    /* R1 (reason-b): a found person whose record cannot be saved (every x.found PUT refused): after Save nobody is added, no reason is stored, the message says so.
       Bounded: no wait on AppStore.flush (store.ts:172 resolves only when nothing waits; a refused document waits again every 5 s, store.ts:87), a fixed wait instead. */
    {
      const P = await srch(store(), 1, size, { refuse: true });
      const log = [];
      await openRow(P, "Invented F7", log);
      await tap(P, "aside.o01sr-pp footer [data-sr-add]", log);
      const pp = await pop(P);
      await typeIn(P, "[data-rs-pop] [data-rs-ln='0'] input", "Invented refused reason");
      await tap(P, "[data-rs-pop] [data-rs-ok]", log);
      await P.pg.waitForTimeout(5000);
      const t = await toast(P);
      const mem = await ev(P, () => {
          const n = window.moonshine.O01X.needs[1];
          return (n.added || []).map(a => a && a.who);
        }),
        chm = await ev(
          P,
          () =>
            window.moonshine.O01REASON.choices(window.moonshine.O01X.needs[1]).filter(c => c.person === "pdl-inv-f7")
              .length
        );
      const ad = [...(P.puts["x.needs"] ? addedOf(P.puts, 1) : []), ...(Array.isArray(mem) ? mem : [])],
        ch = choicePuts(P).filter(c => c.person === "pdl-inv-f7");
      say(
        !!pp &&
          !ad.includes("id:pdl-inv-f7") &&
          ch.length === 0 &&
          chm === 0 &&
          /Invented F7 could not be saved\. Try again\./.test(t || "") &&
          P.putLog.some(k => /^refused:x\.found/.test(k)),
        `R1 ${Z} a found person whose record cannot be saved: the pop-up asks, Save adds nobody, stores no reason, the message says it could not be saved (the step ends)`,
        { pp: pp && pp.sub, added: ad, choices: ch.length, mem: chm, toast: t, puts: [...new Set(P.putLog)], log }
      );
      await P.ctx.close();
    }
    /* R1: a re-add of a person the need had removed is a yes: asked, stored, added back */
    {
      const d = store();
      d["x.needs"].d[1].added.push({
        who: "id:pdl-inv-f8",
        id: "pdl-inv-f8",
        mode: "real",
        status: "Kept",
        s: 1,
        search: "Invented found search",
        at: "2026-12-06T09:00:00.000Z"
      });
      d["x.needs"].d[1].gone = ["id:pdl-inv-f8"];
      const P = await srch(d, 1, size);
      const log = [];
      await openRow(P, "Invented F8", log);
      await tap(P, "aside.o01sr-pp footer [data-sr-add]", log);
      const pp = await pop(P);
      await typeIn(P, "[data-rs-pop] [data-rs-ln='0'] input", "Invented back reason");
      await tap(P, "[data-rs-pop] [data-rs-ok]", log);
      await flush(P);
      const t = await toast(P);
      const n1 = P.puts["x.needs"] ? P.puts["x.needs"].d[1] : null,
        ch = choicePuts(P);
      say(
        !!pp &&
          pp.sub === "1 person, from the search to the need" &&
          n1 &&
          !(n1.gone || []).includes("id:pdl-inv-f8") &&
          ch.length === 1 &&
          ch[0].person === "pdl-inv-f8" &&
          /added to the need/.test(t || ""),
        `R1 ${Z} a re-add of a removed person is a yes: asked, one reason stored, added back`,
        { pp: pp && pp.sub, gone: n1 && n1.gone, choices: ch.map(c => c.person), toast: t, log }
      );
      say(P.errs.length === 0, `R1 ${Z} no page error`, { errs: P.errs });
      await P.ctx.close();
    }
  }
  if (PART.has("R3")) {
    /* R3 (reason-b): acts that name a need ask "Why Selected?" first, for the people with no saved "yes" on that need */
    /* the person page's "Add to the need" (real mode, invented store): Invented One (need 1) into need 0; Cancel adds nobody; Save stores one choice on need 0, then the one add function adds */
    {
      const docs = store();
      const P0 = await page({ docs, size });
      const i1 = await ev(P0, () => window.moonshine.APP.P.findIndex(p => p && p.bo && p.bo.id === "bo-inv-1"));
      await P0.ctx.close();
      const P = await page({ docs, size, view: "o01-person", arg: "p=" + i1 });
      const log = [];
      const nm0 = await ev(P, () => window.moonshine.O01X.needs[0].need);
      await tap(P, "[data-pn-add]", log);
      await tap(P, '[data-pn-to="0"]', log);
      await tap(P, "[data-pn-ok]", log);
      const pc = await pop(P);
      await shot(P, `r3-person-pop-${Z}`);
      await tap(P, "[data-rs-pop] footer [data-rs-x]", log);
      await flush(P);
      const adC = P.puts["x.needs"] ? addedOf(P.puts, 0) : [];
      say(
        !!pc &&
          pc.title === "Why Selected?" &&
          pc.sub === `1 person, into the need ${nm0}` &&
          !adC.includes("bo:bo-inv-1") &&
          choicePuts(P).length === 0,
        `R3 ${Z} person page "Add to the need" (names a need) asks "1 person, into the need <name>" first; Cancel adds nobody`,
        { pc: pc && { title: pc.title, sub: pc.sub }, added: adC, log }
      );
      await tap(P, "[data-pn-ok]", log);
      if (!(await pop(P))) {
        await tap(P, "[data-pn-add]", log);
        await tap(P, '[data-pn-to="0"]', log);
        await tap(P, "[data-pn-ok]", log);
      }
      await typeIn(P, "[data-rs-pop] [data-rs-ln='0'] input", "Invented person page reason");
      await tap(P, "[data-rs-pop] [data-rs-ok]", log);
      await flush(P);
      const ad = P.puts["x.needs"] ? addedOf(P.puts, 0) : [],
        ch = choicePuts(P);
      say(
        ad.includes("bo:bo-inv-1") &&
          ch.length === 1 &&
          ch[0].kind === "yes" &&
          ch[0].person === "inv-m1" &&
          Object.keys(P.puts).some(k => /^choices\./.test(k)) &&
          P.errs.length === 0,
        `R3 ${Z} person page: Save stores the reason on that need, then adds the person to it`,
        { added: ad, choices: ch.map(c => [c.person, c.kind]), keys: Object.keys(P.puts), errs: P.errs, log }
      );
      await P.ctx.close();
    }
    /* the profile's sequence sheet inside need 1 (as Y4): Invented Four (Selected, no reason): asked, Save stores and adds to the sequence */
    {
      const docs = store();
      const P = await page({ docs, size });
      const log = [];
      await ev(P, () => window.moonshine.O01NEED.open(1));
      await P.pg.waitForTimeout(800);
      const i4 = await ev(P, () => window.moonshine.APP.P.findIndex(p => p && p.bo && p.bo.id === "bo-inv-4"));
      await ev(
        P,
        i => {
          window.moonshine.APP.go("o01-profile");
        },
        i4
      );
      await P.pg.waitForTimeout(900);
      const who0 = await ev(P, () => {
        const h = document.querySelector(".o01pf-head");
        return !!h;
      });
      await tap(P, ".o01pf-bar [data-pf-seq]", log);
      await tap(P, '[data-pf-sq="1"]', log);
      await tap(P, "[data-pf-sqok]", log);
      const pp = await pop(P);
      await shot(P, `r3-profile-pop-${Z}`);
      const seq0 = await ev(P, () => !!document.querySelector(".o01pf-sheet"));
      if (pp) {
        await typeIn(P, "[data-rs-pop] [data-rs-ln='0'] input", "Invented profile sequence reason");
        await tap(P, "[data-rs-pop] [data-rs-ok]", log);
      }
      await flush(P);
      const ch = choicePuts(P);
      const t = await toast(P);
      say(
        !!pp &&
          /^1 person, into the sequence .+/.test(pp.sub || "") &&
          ch.length === 1 &&
          ch[0].kind === "yes" &&
          /dry run/.test(t || "") &&
          P.errs.length === 0,
        `R3 ${Z} profile's sequence sheet inside a need asks "1 person, into the sequence <name>"; Save stores the reason on the need, then adds`,
        {
          head: who0,
          pp: pp && pp.sub,
          sheetOpenAtPop: seq0,
          choices: ch.map(c => [c.person, c.kind]),
          toast: t,
          errs: P.errs,
          log
        }
      );
      await P.ctx.close();
    }
    /* the People page's ticked "Add to a need" sheet (sample mode, copy=0: its ten sample people) */
    {
      const P = await page({ sample: true, docs: {}, size, view: "o01-people", arg: "copy=0" });
      const log = [];
      const R = ".o01pp-page .o01tb.ppl [data-t-row]";
      for (const i of [1, 3]) {
        try {
          await P.pg.check(`${R} >> nth=${i} >> [data-t-tick]`, { timeout: 3000 });
        } catch (e) {
          log.push("no tick " + i);
        }
      }
      await tap(P, '[data-pp-bulk="need"]', log);
      const to = await ev(P, () => {
        const b = [...document.querySelectorAll("[data-pp-to]")].find(x => !x.disabled);
        return b ? b.dataset.ppTo : null;
      });
      if (to != null) await tap(P, `[data-pp-to="${to}"]`, log);
      const nm = await ev(P, k => (window.moonshine.O01X.needs.find(n => String(n.i) === String(k)) || {}).need, to),
        a0 = await ev(
          P,
          k => ((window.moonshine.O01X.needs.find(n => String(n.i) === String(k)) || {}).added || []).length,
          to
        );
      await tap(P, "[data-pp-addok]", log);
      const pp = await pop(P);
      await shot(P, `r3-people-need-pop-${Z}`);
      await tap(P, "[data-rs-pop] footer [data-rs-x]", log);
      const a1 = await ev(
        P,
        k => ((window.moonshine.O01X.needs.find(n => String(n.i) === String(k)) || {}).added || []).length,
        to
      );
      const kq = pp ? pp.lines : -1;
      say(
        !!pp && kq >= 1 && pp.sub === `${kq} ${kq === 1 ? "person" : "people"}, into the need ${nm}` && a1 === a0,
        `R3 ${Z} People page, ticked "Add to a need" (names a need) asks "N people, into the need <name>" for the ticked people it adds, one line each; Cancel adds nobody`,
        { sub: pp && pp.sub, lines: pp && pp.lines, a0, a1, log }
      );
      await tap(P, "[data-pp-addok]", log);
      await typeIn(P, "[data-rs-pop] [data-rs-all] input", "Invented people need reason");
      await tap(P, "[data-rs-pop] [data-rs-ok]", log);
      const a2 = await ev(
          P,
          k => ((window.moonshine.O01X.needs.find(n => String(n.i) === String(k)) || {}).added || []).length,
          to
        ),
        nc = await ev(
          P,
          k =>
            window.moonshine.O01REASON.choices(window.moonshine.O01X.needs.find(n => String(n.i) === String(k))).filter(
              c => c.kind === "yes"
            ).length,
          to
        );
      say(
        kq >= 1 && a2 === a0 + kq && nc === kq && P.errs.length === 0,
        `R3 ${Z} People page: Save stores one "yes" reason a person on that need (as many as asked), then adds them`,
        { a0, a2, asked: kq, choices: nc, errs: P.errs, log }
      );
      await P.ctx.close();
    }
  }
  if (PART.has("R4")) {
    const seqPop = P =>
      ev(P, () => {
        const r = document.querySelector("[data-rs-pop]");
        if (!r) return null;
        const s = r.querySelector("[data-rs-need]");
        return {
          sub: ((r.querySelector("[data-rs-sub]") || {}).textContent || "").trim(),
          sel: s
            ? {
                n: s.options.length,
                v: s.value,
                first: s.options[0] && s.options[0].textContent,
                focus: document.activeElement === s,
                h: s.getBoundingClientRect().height,
                above: (() => {
                  const l = r.querySelector("[data-rs-all],[data-rs-ln]");
                  return !l || s.getBoundingClientRect().bottom <= l.getBoundingClientRect().top + 1;
                })()
              }
            : null,
          lines: r.querySelectorAll("[data-rs-row]").length
        };
      });
    const nChoices = P =>
      ev(P, () =>
        window.moonshine.O01X.needs.map(n => window.moonshine.O01REASON.choices(n).filter(c => c.kind === "yes").length)
      );
    /* the People page's row "Add to a sequence" (sample mode, copy=0) */
    {
      const P = await page({ sample: true, docs: {}, size, view: "o01-people", arg: "copy=0" });
      const log = [];
      const c0 = await nChoices(P);
      const inT = i =>
        ev(
          P,
          i => {
            const S = window.moonshine.O01SEQ,
              L = S && S.all ? S.all() || [] : [],
              q = L.find(x => /run/i.test(String(x.state))) || L[0];
            return !!(q && S.of && (S.of(window.moonshine.APP.P[+i].id) || []).some(x => x.id === q.id));
          },
          i
        );
      /* the signal of the add: its own message ("Not sent: dry run. In <sequence>: would go ..."); the message box is emptied before the click */
      const b = await ev(P, () => {
        const x = document.querySelector(".o01pp-page [data-pp-seq]");
        return x ? x.dataset.ppSeq : null;
      });
      await ev(P, () => {
        const t = document.getElementById("toast");
        if (t) t.textContent = "";
      });
      if (b == null) log.push("no row [data-pp-seq]");
      else await tap(P, `.o01pp-page [data-pp-seq="${b}"]`, log);
      const pp = await seqPop(P);
      await shot(P, `r4-people-row-pop-${Z}`);
      const sq0 = /would go/.test((await toast(P)) || "");
      say(
        !!pp &&
          !!pp.sel &&
          pp.sel.n >= 1 &&
          pp.sel.focus &&
          pp.sel.above &&
          /^1 person, into the sequence .+, for the need .+$/.test(pp.sub) &&
          !sq0,
        `R4 ${Z} People page row "Add to a sequence" (names no need) opens the pop-up with the need picker first (focused, above the line) and "1 person, into the sequence <name>, for the need <need>"`,
        { pp, inSeq: sq0, log }
      );
      /* the keyboard: Arrow down picks the next need, the second line follows; Escape cancels and adds nobody */
      let p2 = null;
      if (pp && pp.sel && pp.sel.n > 1) {
        await P.pg.keyboard.press("ArrowDown");
        await P.pg.waitForTimeout(400);
        p2 = await seqPop(P);
      }
      await P.pg.keyboard.press("Escape");
      await P.pg.waitForTimeout(400);
      const gone = !(await pop(P)),
        sq1 = /would go/.test((await toast(P)) || ""),
        c1 = await nChoices(P);
      say(
        gone &&
          !sq1 &&
          JSON.stringify(c1) === JSON.stringify(c0) &&
          !!pp &&
          !!pp.sel &&
          pp.sel.n >= 2 &&
          !!p2 &&
          !!p2.sel &&
          p2.sel.v === "1" &&
          p2.sel.focus &&
          p2.sub !== pp.sub,
        `R5 ${Z} the picker is keyboard reachable (Arrow down changes the need and the second line); Escape cancels: nobody added, nothing stored`,
        { p2, gone, inSeq: sq1, c0, c1, log }
      );
      await tap(P, `.o01pp-page [data-pp-seq="${b}"]`, log);
      await P.pg.keyboard.press("Tab");
      await P.pg.waitForTimeout(150);
      await P.pg.keyboard.type("Invented row sequence reason", { delay: 10 });
      await P.pg.waitForTimeout(150);
      await P.pg.click("[data-rs-pop] .o01rs-dh b", { timeout: 2000 }).catch(() => log.push("no title"));
      await tap(P, "[data-rs-pop] [data-rs-ok]", log);
      const sq2 = /would go/.test((await toast(P)) || ""),
        c2 = await nChoices(P),
        t = await toast(P),
        pk = await ev(
          P,
          nm => window.moonshine.O01X.needs.findIndex(n => n.need === nm),
          pp && pp.sel ? pp.sel.first.replace(/ · in it$/, "") : ""
        ); /* the pop-up opens again on its first need */
      say(
        sq2 &&
          c2.reduce((a, x) => a + x, 0) === c0.reduce((a, x) => a + x, 0) + 1 &&
          c2[pk] === c0[pk] + 1 &&
          /dry run/.test(t || "") &&
          P.errs.length === 0,
        `R4 ${Z} People row: Save stores the reason on the picked need (the one the pop-up opens on), then adds to the sequence`,
        { inSeq: sq2, c0, c2, toast: t, errs: P.errs, log }
      );
      /* the same person again: the picked need has a "yes" now: not asked again (no reason line) */
      await P.ctx.close();
    }
    /* the People page's ticked "Add to a sequence": 2 people, one need for the group, one line each */
    {
      const P = await page({ sample: true, docs: {}, size, view: "o01-people", arg: "copy=0" });
      const log = [];
      const R = ".o01pp-page .o01tb.ppl [data-t-row]";
      const c0 = await nChoices(P);
      const ids = [1, 3];
      for (const j of Array.isArray(ids) ? ids : []) {
        try {
          await P.pg.check(`${R} >> nth=${j} >> [data-t-tick]`, { timeout: 3000 });
        } catch (e) {
          log.push("no tick " + j);
        }
      }
      await tap(P, '[data-pp-bulk="seq"]', log);
      const pp = await seqPop(P);
      await shot(P, `r4-people-ticked-pop-${Z}`);
      const kq = pp ? pp.lines : -1;
      say(
        !!pp &&
          !!pp.sel &&
          kq >= 1 &&
          new RegExp(`^${kq} ${kq === 1 ? "person" : "people"}, into the sequence .+, for the need .+$`).test(pp.sub),
        `R4 ${Z} People page ticked "Add to a sequence" (names no need): one need picker for the group, then "N people, into the sequence <name>, for the need <need>", one line each`,
        { pp, ids, log }
      );
      await tap(P, "[data-rs-pop] footer [data-rs-x]", log);
      const c1 = await nChoices(P);
      await tap(P, '[data-pp-bulk="seq"]', log);
      await typeIn(P, "[data-rs-pop] [data-rs-all] input", "Invented ticked sequence reason");
      await tap(P, "[data-rs-pop] [data-rs-ok]", log);
      const c2 = await nChoices(P),
        t = await toast(P);
      say(
        JSON.stringify(c1) === JSON.stringify(c0) &&
          kq >= 1 &&
          c2[0] === c0[0] + kq &&
          /would start/.test(t || "") &&
          P.errs.length === 0,
        `R4 ${Z} People ticked: Cancel stores nothing; Save stores one reason a person on the picked need, then adds them`,
        { c0, c1, c2, toast: t, errs: P.errs, log }
      );
      await P.ctx.close();
    }
    /* the Sequences screen's "add people" (sample mode): open a sequence, Add people, Start */
    {
      const P = await page({ sample: true, docs: {}, size, view: "o01-sequences" });
      const log = [];
      const c0 = await nChoices(P);
      await tap(P, '[data-sq-row="s1"]', log);
      await tap(P, "[data-sq-addp]", log);
      const k = await ev(P, () =>
        (
          (document.querySelector("[data-sq-addn2]") || document.querySelector("[data-sq-addn]") || {}).textContent ||
          ""
        ).trim()
      );
      const en0 = await ev(P, () => {
        const b = document.querySelector("[data-sq-addok]");
        return !!b;
      });
      await tap(P, "[data-sq-addok]", log);
      const pp = await seqPop(P);
      await shot(P, `r4-sequences-pop-${Z}`);
      const ppl0 = await ev(P, () => document.querySelectorAll("[data-sq-pp]").length);
      say(
        !!pp && !!pp.sel && /^\d+ (person|people), into the sequence .+, for the need .+$/.test(pp.sub) && !!en0,
        `R4 ${Z} Sequences screen "add people" (names no need): need picker, then "N people, into the sequence <name>, for the need <need>"`,
        { pp, k, log }
      );
      await tap(P, "[data-rs-pop] footer [data-rs-x]", log);
      const c1 = await nChoices(P),
        still = await ev(P, () => !!document.querySelector("[data-sq-addok]"));
      say(
        JSON.stringify(c1) === JSON.stringify(c0) && still,
        `R4 ${Z} Sequences: Cancel adds nobody (the add sheet stays, nothing stored)`,
        { c0, c1, still, log }
      );
      await tap(P, "[data-sq-addok]", log);
      await typeIn(
        P,
        "[data-rs-pop] [data-rs-all] input, [data-rs-pop] [data-rs-ln='0'] input",
        "Invented sequences reason"
      );
      await tap(P, "[data-rs-pop] [data-rs-ok]", log);
      const c2 = await nChoices(P),
        t = await toast(P),
        rows = await ev(P, () => document.querySelectorAll("[data-sq-pp]").length);
      say(
        c2[0] > c0[0] && /in the sequence/.test(t || "") && rows > 0 && P.errs.length === 0,
        `R4 ${Z} Sequences: Save stores the reasons on the picked need, then adds the people`,
        { c0, c2, toast: t, rows, errs: P.errs, log }
      );
      await P.ctx.close();
    }
    /* no open need at all: the add goes through with no question */
    {
      const P = await page({ sample: true, docs: {}, size, view: "o01-people", arg: "copy=0" });
      const log = [];
      await ev(P, () =>
        window.moonshine.O01X.needs.forEach(n => {
          n.state = "paused";
        })
      );
      const b = await ev(P, () => {
        const x = document.querySelector(".o01pp-page [data-pp-seq]");
        return x ? x.dataset.ppSeq : null;
      });
      if (b != null) await tap(P, `.o01pp-page [data-pp-seq="${b}"]`, log);
      const pp = await pop(P),
        t = await toast(P);
      say(
        b != null && !pp && /dry run/.test(t || ""),
        `R4 ${Z} with no open need the add to a sequence goes through with no question`,
        { pop: pp, toast: t, log }
      );
      await P.ctx.close();
    }
  }
  if (PART.has("Y4")) {
    const docs = store();
    /* Y4: the row's "Add to a sequence" menu: the pick asks the reason for a Sourced person; Save sets Selected and adds to the picked sequence */
    {
      const P = await page({ docs, size });
      const log = [];
      await ev(P, () => window.moonshine.O01NEED.open(1));
      await P.pg.waitForTimeout(1000);
      await tap(P, '#view [data-s-tab="people"]', log);
      const ix = id => ev(P, id => window.moonshine.APP.P.findIndex(p => p && p.bo && p.bo.id === id), id);
      const i2 = await ix("bo-inv-2"),
        i3 = await ix("bo-inv-3"),
        i1 = await ix("bo-inv-1"),
        i5 = await ix("bo-inv-5"),
        i4 = await ix("bo-inv-4");
      const st = i =>
        ev(
          P,
          i => {
            const p = window.moonshine.APP.P[i];
            return { st: (p.o01st || {})[1], seq: (p.o01seq || {})[1] || null };
          },
          i
        );
      const n0 = await props(P, 1);
      await tap(P, `#view [data-s-seqm="${i2}"]`, log);
      await tap(P, '#view [data-s-seqpick="1"]', log);
      const pp = await pop(P);
      await shot(P, `y4-seq-pop-${Z}`);
      await flush(P);
      const s0 = await st(i2);
      say(
        !!pp &&
          pp.title === "Why Selected?" &&
          pp.sub === "1 person, into the sequence Network and email, three touches" &&
          !s0.seq,
        `Y4 ${Z} the row menu's pick asks "Why Selected?" with "1 person, into the sequence Network and email, three touches" before anything is added`,
        { pp, s0, log }
      );
      await typeIn(P, "[data-rs-pop] [data-rs-ln='0'] input", "Invented sequence reason");
      await tap(P, "[data-rs-pop] [data-rs-ok]", log);
      await flush(P);
      const s1 = await st(i2),
        ch = choicePuts(P),
        n1 = await props(P, 1);
      say(
        s1.seq === "Network and email, three touches" &&
          s1.st === 1 &&
          ch.length === 1 &&
          ch[0].kind === "yes" &&
          ch[0].person === "inv-m2",
        `Y4 ${Z} Save stores the choice, sets the Sourced person to Selected and adds them to the sequence`,
        { s1, choices: ch.map(c => [c.person, c.kind]), log }
      );
      say(
        n0 != null && n1 === n0 + 1,
        `Y7 ${Z} after the Save of Y4 the card "From your choices" counts one more choice (proposals n ${n0} to ${n1})`,
        { n0, n1 }
      );
      /* Cancel adds nobody */
      await tap(P, `#view [data-s-seqm="${i3}"]`, log);
      await tap(P, '#view [data-s-seqpick="0"]', log);
      const pc = await pop(P);
      await tap(P, "[data-rs-pop] footer [data-rs-x]", log);
      await flush(P);
      const s3 = await st(i3);
      say(
        !!pc && !(await pop(P)) && !s3.seq && s3.st === 0 && choicePuts(P).length === 1,
        `Y4 ${Z} Cancel adds nobody to the sequence and changes no status`,
        { pc: !!pc, s3, log }
      );
      /* the ticked group: One (Selected, no reason), Two (has a yes reason now: no question), Three (Sourced), Five (Do not contact: refused before any question) */
      for (const i of [i1, i2, i3, i5]) await tap(P, `#view input[data-t-tick="${i}"]`, log);
      await tap(P, "#view [data-s-bseq]", log);
      const t0 = await toast(P),
        pg2 = await pop(P);
      say(
        !!pg2 &&
          pg2.sub === "2 people, into the sequence Network first touch" &&
          pg2.lines === 2 &&
          /1 marked Do not contact: not added/.test(t0 || ""),
        `Y4 ${Z} the ticked group asks only the 2 with no "yes" reason ("2 people, into the sequence Network first touch"); the Do not contact person is refused first`,
        { pg2, toast: t0, log }
      );
      await typeIn(P, "[data-rs-pop] [data-rs-all] input", "Invented group reason");
      await tap(P, "[data-rs-pop] [data-rs-ok]", log);
      await flush(P);
      const S = {};
      for (const [k, i] of [
        ["one", i1],
        ["two", i2],
        ["three", i3],
        ["five", i5]
      ])
        S[k] = await st(i);
      const ch2 = choicePuts(P);
      say(
        S.one.seq === true &&
          S.two.seq === true &&
          S.three.seq === true &&
          S.three.st === 1 &&
          !S.five.seq &&
          ch2.length === 3 &&
          ch2
            .slice(1)
            .map(c => c.person)
            .sort()
            .join() === "inv-m1,inv-m3",
        `Y4 ${Z} Save: the 2 get their choices, Three becomes Selected, One, Two and Three join the group's sequence (Two with no question), Five stays out`,
        { S, choices: ch2.map(c => c.person), log }
      );
      /* everyone ticked already has a yes reason: no question */
      for (const t of await ev(P, () =>
        [...document.querySelectorAll("#view input[data-t-tick]")].filter(i => i.checked).map(i => i.dataset.tTick)
      ))
        await tap(P, `#view input[data-t-tick="${t}"]`, log);
      await tap(P, `#view input[data-t-tick="${i1}"]`, log);
      await tap(P, "#view [data-s-bseq]", log);
      const pn = await pop(P);
      const tn = await toast(P);
      say(
        !pn && /1 people added to the sequence/.test(tn || "") && choicePuts(P).length === 3,
        `Y4 ${Z} a person who already has a "yes" reason goes in with no question`,
        { pop: pn, toast: tn, log }
      );
      /* the side panel's sequence button (Four, Selected, no reason) */
      for (const t of await ev(P, () =>
        [...document.querySelectorAll("#view input[data-t-tick]")].filter(i => i.checked).map(i => i.dataset.tTick)
      ))
        await tap(P, `#view input[data-t-tick="${t}"]`, log);
      await tap(P, `#view [data-t-row="${i4}"] .who .t`, log);
      await tap(P, `aside.o01pn.person [data-s-seq="${i4}"]`, log);
      const pq = await pop(P);
      await typeIn(P, "[data-rs-pop] [data-rs-ln='0'] input", "Invented panel reason");
      await tap(P, "[data-rs-pop] [data-rs-ok]", log);
      await flush(P);
      const s4 = await st(i4),
        ch4 = choicePuts(P);
      say(
        !!pq &&
          pq.sub === "1 person, into the sequence Network first touch" &&
          s4.seq === true &&
          ch4.length === 4 &&
          ch4[3].person === "inv-m4",
        `Y4 ${Z} the side panel's sequence button asks the reason, Save adds the person to the sequence`,
        { pq, s4, choices: ch4.map(c => c.person), log }
      );
      say(P.errs.length === 0, `Y10 ${Z} no page error on the need page steps`, { errs: P.errs });
      await P.ctx.close();
    }
  }
  if (PART.has("Y6")) {
    /* sample mode (nostore=1): the same questions; nothing is written to a server */
    {
      const P = await page({ sample: true, docs: {}, size, view: "o01-searches", arg: "state=one" });
      const log = [];
      const pls = await ev(P, () =>
        [...document.querySelectorAll(".o01tb.ppl [data-sr-person]")].slice(0, 10).map(r => r.dataset.srPerson)
      );
      let pp = null;
      for (const pl of Array.isArray(pls) ? pls : []) {
        await tap(P, `.o01tb.ppl [data-sr-person="${pl}"] .who`, log);
        if (await ev(P, () => !!document.querySelector("aside.o01sr-pp footer [data-sr-add]"))) {
          await tap(P, "aside.o01sr-pp footer [data-sr-add]", log);
          pp = await pop(P);
          break;
        }
      }
      const n0 = await props(P, 0);
      if (pp) {
        await typeIn(P, "[data-rs-pop] [data-rs-ln='0'] input", "Invented sample reason");
        await tap(P, "[data-rs-pop] [data-rs-ok]", log);
      }
      const t = await toast(P);
      await flush(P);
      const n1 = await props(P, 0);
      const puts = [...new Set(P.putLog)],
        posts = P.reqs.filter(r => r[1] !== "GET" && r[2].startsWith("/api/"));
      say(
        !!pp &&
          pp.sub === "1 person, from the search to the need" &&
          /added to the need/.test(t || "") &&
          n1 === n0 + 1 &&
          puts.length === 0 &&
          posts.length === 0 &&
          P.errs.length === 0,
        `Y6 ${Z} sample mode, search screen: the same question; Save adds the person; the choice is kept in memory, nothing written to a server`,
        { pp, n0, n1, puts, posts: posts.map(r => r[2]), errs: P.errs, log }
      );
      await P.ctx.close();
    }
    {
      const P = await page({ sample: true, docs: {}, size });
      const log = [];
      await ev(P, () => window.moonshine.O01NEED.open(0));
      await P.pg.waitForTimeout(1000);
      await tap(P, '#view [data-s-tab="people"]', log);
      const i = await ev(P, () => {
        const K = window.moonshine.APP;
        const t = [...document.querySelectorAll("#view input[data-t-tick]")]
          .map(x => +x.dataset.tTick)
          .find(
            i =>
              K.P[i] &&
              !(window.moonshine.O01X.canContact && window.moonshine.O01X.canContact(K.P[i]) === false) &&
              !K.P[i].o01seq
          );
        return t;
      });
      await tap(P, `#view input[data-t-tick="${i}"]`, log);
      await tap(P, "#view [data-s-bseq]", log);
      const pp = await pop(P);
      const n0 = await props(P, 0);
      if (pp) {
        await typeIn(
          P,
          "[data-rs-pop] [data-rs-all] input, [data-rs-pop] [data-rs-ln='0'] input",
          "Invented sample sequence reason"
        );
        await tap(P, "[data-rs-pop] [data-rs-ok]", log);
      }
      const t = await toast(P);
      await flush(P);
      const n1 = await props(P, 0);
      const puts = [...new Set(P.putLog)],
        posts = P.reqs.filter(r => r[1] !== "GET" && r[2].startsWith("/api/"));
      say(
        !!pp &&
          /^1 person, into the sequence Network first touch$/.test(pp.sub || "") &&
          /added to the sequence/.test(t || "") &&
          n1 === n0 + 1 &&
          puts.length === 0 &&
          posts.length === 0 &&
          P.errs.length === 0,
        `Y6 ${Z} sample mode, need page: the same question before a sequence; nothing written to a server`,
        { pp, n0, n1, toast: t, puts, posts: posts.map(r => r[2]), errs: P.errs, log }
      );
      await P.ctx.close();
    }
  }
  if (PART.has("Y8")) {
    const lab = P =>
      ev(P, () => {
        const h = document.querySelector("#view .o01nh");
        const pill = h
          ? [...h.querySelectorAll(".pill")].map(x => ({ t: x.textContent.trim(), live: !!x.querySelector(".live") }))
          : null;
        return pill;
      });
    /* need 1: no search runs: "Open", no live dot; need 2 with a running search: "Searching" with the live dot */
    for (const [run2, want] of [
      [false, "Open"],
      [true, "Searching"]
    ]) {
      const docs = store({ run2 });
      const P = await page({ docs, size });
      const log = [];
      await ev(P, () => window.moonshine.O01NEED.open(2));
      await P.pg.waitForTimeout(1200);
      const l = await lab(P);
      await shot(P, `y8-need-${want.toLowerCase()}-${Z}`);
      const p = (l || []).find(x => /Searching|Open|Paused|Archived|Filled/.test(x.t)) || null;
      say(
        !!p && p.t === want && p.live === (want === "Searching"),
        `Y8 ${Z} need page header: "${want}"${want === "Searching" ? " with the live dot while a search of the need runs" : ", no live dot, when no search of the need runs"}`,
        { pills: l, errs: P.errs, log }
      );
      await P.ctx.close();
      /* the needs list (screen-need.ts, line of a need) and Home's list (screen.ts) */
      const Q = await page({ docs, size, view: "o01-needs", arg: "state=table" });
      const row = await ev(Q, () => {
        const r = document.querySelector('#view [data-s-need="2"]');
        return r
          ? [...r.querySelectorAll(".pill")].map(x => ({ t: x.textContent.trim(), live: !!x.querySelector(".live") }))
          : null;
      });
      say(
        Array.isArray(row) &&
          row.some(x => x.t === want && x.live === (want === "Searching")) &&
          !row.some(x => x.t === (want === "Open" ? "Searching" : "Open")),
        `Y8 ${Z} the needs list line of need C reads "${want}"`,
        { row, errs: Q.errs }
      );
      await Q.ctx.close();
      const H = await page({ docs, size, view: "o01-home" });
      const hl = await ev(H, () =>
        [...document.querySelectorAll("#view .list .pill")].map(x => ({
          t: x.textContent.trim(),
          live: !!x.querySelector(".live"),
          row: ((x.closest("a,.o01tr,div") || {}).innerText || "").replace(/\s+/g, " ").slice(0, 60)
        }))
      );
      const rC = (Array.isArray(hl) ? hl : []).filter(x => /Invented role C/.test(x.row)),
        rB = (Array.isArray(hl) ? hl : []).filter(x => /Invented role B/.test(x.row));
      say(
        rC.length > 0 &&
          rC.every(x => x.t === want && x.live === (want === "Searching")) &&
          rB.every(x => x.t === "Open" && !x.live),
        `Y8 ${Z} Home's list (screen.ts): need C reads "${want}", need B (no run) reads "Open"`,
        { hl, errs: H.errs }
      );
      await H.ctx.close();
      const D = await page({ docs, size, view: "o01-dash" });
      const seg = await ev(D, () =>
        [...document.querySelectorAll('#view [data-s-k="state"]')].map(x => x.innerText.replace(/\s+/g, " ").trim())
      );
      const lg = [];
      await tap(D, '#view [data-s-k="state"][data-s-a="run"]', lg);
      const dr = await ev(D, () => {
        const t = document.querySelector(
          "#view .o01ds-pn h2, #view .o01pn h2, #view [data-ds-pn] h2, #view aside h2, #view aside b"
        );
        const pills = [...document.querySelectorAll("#view .o01ds-nm .pill")].map(x => ({
          t: x.textContent.trim(),
          live: !!x.querySelector(".live")
        }));
        return {
          title: t ? t.textContent.trim() : null,
          pills,
          text: ((document.querySelector("#view aside") || {}).innerText || "").replace(/\s+/g, " ").slice(0, 120)
        };
      });
      say(
        Array.isArray(seg) &&
          seg.some(x => /^Open \d+$/.test(x)) &&
          !seg.some(x => /Searching/.test(x)) &&
          dr &&
          /^Open\b/.test(dr.text || dr.title || "") &&
          dr.pills.filter(x => x.t === "Searching").length === (want === "Searching" ? 1 : 0) &&
          dr.pills.filter(x => x.t === "Open").length === dr.pills.length - (want === "Searching" ? 1 : 0),
        `Y8 ${Z} Dashboard: the group of needs not paused reads "Open"; its lines read "Open" except a need with a running search`,
        { seg, dr, lg, errs: D.errs }
      );
      await D.ctx.close();
    }
  }
}
/* Y9: one draw of the need's People tab and of the search table, median of 9 (PART=SPEED, run on the base and on the change with the same store) */
if (PART.has("SPEED")) {
  const size = SIZES[0],
    docs = store(),
    med = a => a.slice().sort((x, y) => x - y)[Math.floor(a.length / 2)];
  {
    const P = await page({ docs, size });
    const log = [];
    await ev(P, () => window.moonshine.O01NEED.open(1));
    await P.pg.waitForTimeout(1000);
    await tap(P, '#view [data-s-tab="people"]', log);
    const t = [];
    for (let k = 0; k < 9; k++)
      t.push(
        await ev(P, () => {
          const a = performance.now();
          window.moonshine.APP.redraw();
          return performance.now() - a;
        })
      );
    console.log(
      `SPEED need People tab one draw, median of 9: ${med(t).toFixed(1)} ms ${JSON.stringify(t.map(x => +x.toFixed(1)))} rows ${await ev(P, () => document.querySelectorAll("#view .o01tb.ppl [data-t-row]").length)} errs ${P.errs.length}`
    );
    await P.ctx.close();
  }
  {
    const P = await srch(docs, 3, size, { wait: 2200 });
    const t = [];
    for (let k = 0; k < 9; k++)
      t.push(
        await ev(P, () => {
          const a = performance.now();
          window.moonshine.APP.redraw();
          return performance.now() - a;
        })
      );
    console.log(
      `SPEED search table one draw, median of 9: ${med(t).toFixed(1)} ms ${JSON.stringify(t.map(x => +x.toFixed(1)))} rows ${await ev(P, () => document.querySelectorAll(".o01tb.ppl [data-sr-person]").length)} errs ${P.errs.length}`
    );
    await P.ctx.close();
  }
}
clearTimeout(kill);
await b.close();
servers.forEach(s => s.close());
console.log(`RESULT: ${n - bad} of ${n} steps OK; ${bad} bad`);
process.exit(bad ? 1 : 0);
