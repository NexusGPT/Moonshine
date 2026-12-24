// The built page: APP_REAL (real mode over an
// invented database) with the store played inside the page as journeys/v3/drive-empty-spacing.mjs does it (GET /api/v3/boot 404, GET
// /api/v3/state the scenario's store, PUTs kept in memory, CRM not connected unless the scenario connects it); the copy's three count
// routes are played per scenario: all three, one missing, none. APP_BASE: sample mode. Every address carries nopdl=1; every request that
// leaves this computer is aborted. OUT=<folder>: pictures and the fingerprints of H6 (fp.json). The person is not the
// administrator, so Home draws the start of a first need. "Get set up" is tested by public/app/ui/setup-card.test.ts.
// FP_BASE=<fp.json of a base run>: H6a compares with it; without FP_BASE it says SKIP.
import "./lib/env.mjs";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
const pw = await import("playwright");
const { chromium } = pw.default || pw;
const kill = setTimeout(() => {
  console.log("HARD TIMEOUT");
  process.exit(3);
}, 420000);
const OUT = process.env.OUT || "";
if (OUT) fs.mkdirSync(OUT, { recursive: true });
const BASE = process.env.APP_BASE || "http://localhost:5347/app/ui/index.html",
  REAL = process.env.APP_REAL || "http://localhost:5348/app/ui/index.html";
if (/:4000\b/.test(REAL)) {
  console.log("BAD APP_REAL points at port 4000");
  process.exit(2);
}
const b = await chromium.launch({ headless: true });
let bad = 0,
  n = 0;
const say = (ok, l, x) => {
  n++;
  if (!ok) bad++;
  console.log((ok ? "OK  " : "BAD ") + l + (ok || x === undefined ? "" : " " + JSON.stringify(x).slice(0, 900)));
};
const ME = { userId: "u-test", email: "noa.vermeer@example.test" };
/* the copy's answers: a number = { total }, "fail" = HTTP 500, "off" = { available: false }, "abort" = the request is aborted */
const ANS = (v, key) =>
  v === "fail"
    ? [500, { error: { code: "failed", message: "played failure" } }]
    : v === "off"
      ? [200, { mode: "real", available: false, reason: "The copy is off" }]
      : [200, { mode: "real", available: true, total: v, offset: 0, limit: 1, [key]: [] }];
const ALL3 = { people: 23553, clients: 1624, requests: 12 };
async function page(o) {
  const [w, h] = o.size || [1440, 900],
    ctx = await b.newContext({ viewport: { width: w, height: h }, reducedMotion: "reduce" }),
    pg = await ctx.newPage();
  pg.setDefaultTimeout(6000);
  if (o.at)
    await pg.clock.install({
      time: new Date(o.at)
    }); /* the clock starts at o.at and runs on (a frozen clock stops the page's own timing: r3/logs/clockprobe.log) */
  const P = { pg, ctx, errs: [], outside: [], asked: [] };
  pg.on("pageerror", e => P.errs.push(String(e.message).slice(0, 200)));
  pg.on("request", r => {
    const u = new URL(r.url());
    if (!/^(localhost|127\.0\.0\.1)$/.test(u.hostname) && !/^(data|blob):/.test(r.url())) P.outside.push(r.url());
  });
  await pg.route(
    u => !/^(localhost|127\.0\.0\.1)$/.test(new URL(u).hostname),
    r => r.abort()
  );
  if (o.real)
    await pg.route(
      u => new URL(u).pathname.startsWith("/api/"),
      async r => {
        const q = r.request(),
          p = new URL(q.url()).pathname,
          m = q.method(),
          J = (s, v) => r.fulfill({ status: s, contentType: "application/json", body: JSON.stringify(v) });
        const C = o.copy || {};
        if (p === "/api/v3/boot") return J(404, { error: { code: "not-found" } });
        if (p === "/api/v3/state" && m === "GET") return J(200, { docs: o.docs || {}, at: {}, me: ME });
        if (p.startsWith("/api/v3/state/") && m === "GET")
          return J(404, { error: { code: "not-found", message: "no document under this key" } });
        if (p.startsWith("/api/v3/state/") && m === "PUT") return J(200, { ok: true, at: "t1" });
        if (p === "/api/v3/crm" || p.startsWith("/api/v3/crm/"))
          return J(
            200,
            o.crm
              ? { mode: "real", available: true, reason: null }
              : { mode: "real", available: false, reason: "CRM is not connected" }
          );
        if (p === "/api/v3/setup") return J(200, { admin: false });
        if (p === "/api/v3/copy/team") return J(200, o.team || { people: [], teams: [], total: 0, at: null });
        for (const [route, key] of [
          ["people", "people"],
          ["clients", "clients"],
          ["requests", "requests"]
        ])
          if (p === "/api/v3/copy/" + route && m === "POST") {
            let body = null;
            try {
              body = JSON.parse(q.postData() || "null");
            } catch (e) {
              body = "unreadable";
            }
            P.asked.push([route, body]);
            const v = route in C ? C[route] : 0;
            if (v === "abort") return r.abort();
            const [s, j] = ANS(v, key);
            return J(s, j);
          }
        if (p === "/api/v3/unipile/accounts") return J(200, { accounts: [] });
        if (p === "/api/v3/outlook/status") return J(200, { connected: false, account: null, since: null });
        if (p.startsWith("/api/v3/ai/") || p.startsWith("/api/v3/people-search"))
          return J(503, { error: { code: "unavailable", message: "not reached in this test" } });
        return r.continue();
      }
    );
  const url = o.url || (o.real ? REAL : BASE) + `?view=${o.view || "o01-home"}&nopdl=1${o.real ? "" : "&nostore=1"}`;
  await pg.goto(url, { waitUntil: "load" });
  await pg.waitForTimeout(o.wait || 1600);
  return P;
}
const close = P => P.ctx.close();
const ev = (P, f, a) => P.pg.evaluate(f, a).catch(e => ({ err: String(e.message).slice(0, 160) }));
const shot = async (P, name) => {
  if (OUT) await P.pg.screenshot({ path: path.join(OUT, name + ".png") });
  return OUT ? path.join(OUT, name + ".png") : "";
};
const txt = s =>
  String(s || "")
    .replace(/\s+/g, " ")
    .trim();

/* the state of Home as the page draws it */
const homeState = P =>
  ev(P, () => {
    const v = document.querySelector("#view"),
      q = s => v.querySelector(s),
      t = e => (e ? e.textContent.replace(/\s+/g, " ").trim() : null);
    return {
      first: !!q("[data-o01hf]"),
      everyday: !!q(".o01h"),
      kpis: v.querySelectorAll(".o01k .o01kp").length,
      filters: v.querySelectorAll("[data-s-days],[data-s-client],[data-s-mine]").length,
      createNew: !!q("[data-s-new]"),
      h1: t(q("h1")),
      title: t(q(".o01hf-start b")),
      sent: t(q(".o01hf-start span.t")),
      btns: [...v.querySelectorAll(".o01hf-start .btn")].map(e => [
        t(e),
        e.classList.contains("pri"),
        e.hasAttribute("data-e29-crm") ? "crm" : e.hasAttribute("data-e29-jd") ? "jd" : ""
      ]),
      tiles: [...v.querySelectorAll(".o01hf-tile")].map(e => [
        e.dataset.o01hfN,
        t(e.querySelector("b")),
        t(e.querySelector("span.t"))
      ]),
      row: !!q(".o01hf-tiles"),
      digits: (v.innerText.match(/\d/g) || []).length,
      text: v.innerText.slice(0, 400)
    };
  });

const ONE_NEED = {
  "x.needs": {
    v: "1.2",
    d: [
      {
        i: 0,
        need: "Invented Pump Engineer",
        client: "Invented Harbour Works",
        clientTeam: "",
        new: 0,
        found: 0,
        kept: 0,
        contacted: 0,
        replied: 0,
        interview: 0,
        submitted: 0,
        closes: "",
        state: "running",
        mine: true,
        people: [],
        own: [],
        domain: "",
        tone: "soft",
        col: "#5b8def"
      }
    ]
  }
};

/* ---------------- H1: when, and only when ---------------- */
{
  const P = await page({ real: true, copy: ALL3 }),
    s = await homeState(P);
  say(
    s.first === true && s.everyday === false && s.kpis === 0 && s.filters === 0 && s.createNew === false,
    "H1a real mode, no need: the first-day Home, no everyday tiles, no filters, no Create new",
    s
  );
  await P.pg.evaluate(() => window.moonshine.APP.go("o01-needs"));
  await P.pg.waitForTimeout(700);
  const needs = await ev(P, () => !!document.querySelector("#view [data-e29-needs]"));
  say(
    needs === true && s.first === true,
    'H1b the same store: the Needs page shows its "No need yet" state too (one test, the Needs page\'s)',
    { needs, first: s.first }
  );
  say(!P.errs.length && !P.outside.length, "H1c no page error, nothing asked outside this computer", {
    errs: P.errs,
    outside: P.outside
  });
  await close(P);
}
{
  const P = await page({ real: true, copy: ALL3, docs: ONE_NEED }),
    s = await homeState(P);
  say(
    s.first === false && s.everyday === true && s.kpis === 4 && s.filters === 3 && s.createNew === true,
    "H1d real mode, one need: today's Home (four tiles, the filters, Create new), no first-day Home",
    s
  );
  say(!P.asked.some(([r]) => r === "people"), "H1e real mode, one need: Home asks no count of the copy", P.asked);
  await close(P);
}
{
  const P = await page({ real: false }),
    s = await homeState(P);
  say(
    s.first === false && s.everyday === true && s.kpis === 4,
    "H1f sample mode: today's Home, never the first-day Home",
    s
  );
  await close(P);
}

/* ---------------- H2: the drawing's parts ---------------- */
{
  const P = await page({ real: true, crm: true, copy: ALL3 }),
    s = await homeState(P);
  const okText =
    /^Good (morning|afternoon|evening)$/.test(s.h1 || "") &&
    s.title === "Start your first need" &&
    s.sent === "Pick a request from the CRM: Moonshine writes the search from its job description." &&
    JSON.stringify(s.btns) ===
      JSON.stringify([
        ["Start from a CRM request", true, "crm"],
        ["From a job description", false, "jd"]
      ]);
  say(
    okText,
    'H2a the greeting (no name the app does not know), the card "Start your first need" with its two buttons (CRM the primary one)',
    s
  );
  const g = await ev(P, () => {
    const v = document.querySelector("#view").getBoundingClientRect(),
      c = document.querySelector("#view [data-o01hf] .o01hf-start").getBoundingClientRect();
    return { left: Math.round(c.left - v.left), right: Math.round(v.right - c.right) };
  });
  say(g && Math.abs(g.left - g.right) <= 2, "H2c a centred column", g);
  await shot(P, "h4-all-three-1440");
  await close(P);
  const T = {
    people: [{ id: 7, firstName: "Noa", lastName: "Invented", role: "member", me: true }],
    teams: [],
    total: 1,
    at: "2026-12-08T00:00:00Z"
  };
  const P2 = await page({ real: true, crm: true, copy: ALL3, team: T }),
    s2 = await homeState(P2);
  say(
    /^Good (morning|afternoon|evening), Noa$/.test(s2.h1 || ""),
    "H2d the greeting carries the first name CRM's team read gives the person",
    s2.h1
  );
  await close(P2);
}

/* ---------------- H3: the two buttons open the Needs page's two pop-ups ---------------- */
{
  const P = await page({ real: true, crm: true, copy: ALL3 });
  const c1 = await P.pg.click("#view [data-o01hf] [data-e29-crm]", { timeout: 3000 }).then(
    () => "clicked",
    e => "no button: " + String(e.message).split("\n")[0]
  );
  console.log("  click CRM: " + c1);
  await P.pg.waitForTimeout(700);
  const a = await ev(P, () => {
    const o = document.querySelector(".o01ov[data-ep]");
    if (!o) return null;
    const cs = getComputedStyle(o, "::backdrop"),
      s = getComputedStyle(o);
    return {
      ep: o.dataset.ep,
      title: (o.querySelector("h3") || {}).textContent,
      top: o.matches(":popover-open"),
      blur: (cs.backdropFilter || "") + "|" + (s.backdropFilter || "")
    };
  });
  say(
    a && a.ep === "crm",
    'H3a "Start from a request in CRM" opens the CRM requests pop-up of the Needs page (empty-popups.ts crm)',
    a
  );
  if (OUT) await shot(P, "h3-crm-popup-1440");
  await P.pg.keyboard.press("Escape");
  await P.pg.waitForTimeout(400);
  const c2 = await P.pg.click("#view [data-o01hf] [data-e29-jd]", { timeout: 3000 }).then(
    () => "clicked",
    e => "no button: " + String(e.message).split("\n")[0]
  );
  console.log("  click job description: " + c2);
  await P.pg.waitForTimeout(700);
  const j = await ev(P, () => {
    const o = document.querySelector(".o01ov[data-ep]");
    return o ? { ep: o.dataset.ep, title: (o.querySelector("h3") || {}).textContent } : null;
  });
  say(
    j && j.ep === "jd",
    'H3b "From a job description" opens the job description pop-up of the Needs page (empty-popups.ts jd)',
    j
  );
  if (OUT) await shot(P, "h3-jd-popup-1440");
  await close(P);
}

/* ---------------- H4: real counts or no tile ---------------- */
{
  const P = await page({ real: true, copy: ALL3 }),
    s = await homeState(P);
  say(
    JSON.stringify(s.tiles) ===
      JSON.stringify([
        ["people", "23,553", "People"],
        ["clients", "1,624", "Clients"],
        ["requests", "12", "Open Requests in CRM"]
      ]),
    "H4a all three counts read: three tiles, the copy's own totals in the page's thousands format",
    s.tiles
  );
  const asked = Object.fromEntries(P.asked.map(([r, body]) => [r, body])),
    cnt = r => P.asked.filter(x => x[0] === r).length;
  say(
    asked.people &&
      asked.people.limit === 0 &&
      asked.clients &&
      asked.clients.limit === 1 &&
      asked.requests &&
      asked.requests.limit === 1 &&
      asked.requests.open === true &&
      cnt("people") === 1 &&
      cnt("clients") === 1,
    "H4b the cheapest form: people with limit 0 (a count), clients and open requests with limit 1 (each route's least), each asked once",
    P.asked
  );
  await close(P);
}
{
  const P = await page({ real: true, copy: { people: "fail", clients: 1624, requests: 12 } }),
    s = await homeState(P);
  say(
    JSON.stringify(s.tiles.map(x => x[0])) === '["clients","requests"]' && s.tiles[0][1] === "1,624",
    "H4c one count missing (people route fails): its tile is not drawn, the two others are",
    s.tiles
  );
  const w = await ev(P, () =>
    [...document.querySelectorAll("#view .o01hf-tile")].map(e => Math.round(e.getBoundingClientRect().width))
  );
  say(Array.isArray(w) && w.length === 2 && Math.abs(w[0] - w[1]) <= 1, "H4d the two tiles left share the row", w);
  await shot(P, "h4-one-missing-1440");
  await close(P);
}
{
  const P = await page({ real: true, copy: { people: "off", clients: "fail", requests: "abort" } }),
    s = await homeState(P);
  say(
    s.row === false && s.tiles.length === 0,
    "H4e no count readable (copy off, route fails, request lost): no tile row",
    s
  );
  say(s.digits === 0, "H4f no number anywhere on the first-day Home when no count is read", {
    digits: s.digits,
    text: s.text
  });
  await shot(P, "h4-none-1440");
  await close(P);
}

/* ---------------- H6: nothing else changes ---------------- */
{
  const hash = s => crypto.createHash("sha1").update(s).digest("hex").slice(0, 12);
  const html = (P, s) =>
    ev(
      P,
      S => {
        const e = document.querySelector(S);
        return e ? e.outerHTML.replace(/Good (morning|afternoon|evening)/g, "Good") : "none";
      },
      s
    );
  const AT = process.env.H6_AT || "2026-12-08T10:00:00";
  const take = async () => {
    const FP = {};
    let P = await page({ real: false, at: AT });
    FP.sampleHome = hash(await html(P, "#view"));
    FP.sampleSide = hash(await html(P, ".side"));
    FP.sampleTop = hash(await html(P, ".top"));
    await close(P);
    P = await page({ real: false, view: "o01-search", at: AT });
    await P.pg.waitForSelector("#view [data-s-hl] mark", { timeout: 5000 }).catch(() => {});
    await P.pg.waitForTimeout(
      400
    ); /* the search box draws its marks a moment after load: one take had them, the other not (r3/logs/hf2-*.log, "unstable") */
    FP.sampleSearch = hash(await html(P, "#view"));
    await close(P);
    P = await page({ real: true, copy: ALL3, docs: ONE_NEED, at: AT });
    FP.realHomeNeed = hash(await html(P, "#view"));
    FP.realSideNeed = hash(await html(P, ".side"));
    FP.realTopNeed = hash(await html(P, ".top"));
    await close(P);
    P = await page({ real: true, copy: ALL3, at: AT });
    FP.realSideNoNeed = hash(await html(P, ".side"));
    FP.realTopNoNeed = hash(await html(P, ".top"));
    await close(P);
    return FP;
  };
  const FP = await take(),
    FP2 = await take(),
    unstable = Object.keys(FP).filter(k => FP[k] !== FP2[k]);
  if (OUT) fs.writeFileSync(path.join(OUT, "fp.json"), JSON.stringify(FP, null, 1));
  console.log(
    "  fingerprints at " +
      AT +
      " " +
      JSON.stringify(FP) +
      " unstable between two takes of this run: " +
      JSON.stringify(unstable)
  );
  if (process.env.FP_BASE) {
    const B = JSON.parse(fs.readFileSync(process.env.FP_BASE, "utf8")),
      diff = Object.keys(B).filter(k => B[k] !== FP[k]);
    say(
      diff.length === 0,
      "H6a sample Home, New search, real Home with a need, the top bar and the side menu: drawn exactly as on the base",
      diff.map(k => [k, B[k], FP[k]])
    );
  } else console.log("SKIP H6a: no FP_BASE given, nothing compared (a base run writes fp.json for the after run)");
}
clearTimeout(kill);
await b.close();
console.log(`RESULT ${bad ? bad + " of " + n + " steps BAD" : "all " + n + " steps OK"}`);
process.exit(bad ? 1 : 0);
