// The built page: APP_REAL (real mode over an
// invented database) with the store played inside the page as journeys/v3/drive-empty-spacing.mjs does it (GET /api/v3/boot 404, GET
// /api/v3/state the scenario's store, PUTs kept in memory, CRM not connected unless the scenario connects it); the copy's three count
// routes are played per scenario: all three, one missing, none. APP_BASE: sample mode. Every address carries nopdl=1; every request that
// leaves this computer is aborted. OUT=<folder>: pictures, measures.json and the fingerprints of H6 (fp.json).
// DRAW=<address of the drawing of the first-day Home>: H5a and H5b compare the built page with it; without DRAW they say SKIP.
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
const DRAW = process.env.DRAW || "";
if (/:4000\b/.test(REAL)) {
  console.log("BAD APP_REAL points at port 4000");
  process.exit(2);
}
const SIZES = (process.env.SIZES || "1440x900,1280x800").split(",").map(s => s.split("x").map(Number));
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
      sub: t(q(".o01hf-sub")),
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
      blocks: [...v.querySelectorAll(".o01hf-blk")].map(e => [
        t(e.querySelector(".o01hf-cap")),
        t(e.querySelector("h3")),
        t(e.querySelector("p")),
        !!e.querySelector(".o01hf-s .tile svg")
      ]),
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
const SENT = "Moonshine is ready. Your people and your clients are already here.";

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
    s.sub === SENT &&
    s.title === "Start your first need" &&
    s.sent === "Pick a request from the CRM: Moonshine writes the search from its job description." &&
    JSON.stringify(s.btns) ===
      JSON.stringify([
        ["Start from a CRM request", true, "crm"],
        ["From a job description", false, "jd"]
      ]);
  say(
    okText,
    'H2a the greeting (no name the app does not know), the sentence, the card "Start your first need" with its two buttons (CRM the primary one)',
    s
  );
  say(
    JSON.stringify(s.blocks) ===
      JSON.stringify([
        ["Needs you today", "Nothing waits for you", "Replies to answer and people to review show here.", true],
        [
          "Where your needs stand",
          "No need yet",
          "Each need shows here with its people: found, contacted, replied, interview.",
          true
        ]
      ]),
    "H2b the two blocks, each with its icon, title and one sentence",
    s.blocks
  );
  const g = await ev(P, () => {
    const v = document.querySelector("#view").getBoundingClientRect(),
      c = document.querySelector("#view [data-o01hf] .o01hf-start").getBoundingClientRect(),
      cap = [...document.querySelectorAll("#view .o01hf-cap")].map(e => getComputedStyle(e).textTransform);
    const blk = [...document.querySelectorAll("#view .o01hf-s > div")].map(d => {
      const a = d.getBoundingClientRect(),
        p = d.closest(".o01hf-s").getBoundingClientRect();
      return Math.round(((a.left + a.right) / 2 - (p.left + p.right) / 2) * 10) / 10;
    });
    return { left: Math.round(c.left - v.left), right: Math.round(v.right - c.right), cap, blk };
  });
  say(
    g && Math.abs(g.left - g.right) <= 2 && g.cap.every(x => x === "uppercase") && g.blk.every(x => Math.abs(x) <= 1),
    "H2c a centred column; the block captions in capitals; each block's content centred",
    g
  );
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
    JSON.stringify(s.tiles.map(x => x[0])) === '["clients","requests"]' && s.sub === SENT && s.tiles[0][1] === "1,624",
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
    s.row === false && s.tiles.length === 0 && s.sub === "Moonshine is ready. Start with your first need.",
    'H4e no count readable (copy off, route fails, request lost): no tile row, the sentence reads "Moonshine is ready. Start with your first need." (never the people and clients one)',
    s
  );
  say(s.digits === 0, "H4f no number anywhere on the first-day Home when no count is read", {
    digits: s.digits,
    text: s.text
  });
  await shot(P, "h4-none-1440");
  await close(P);
}

/* ---------------- H5: measured against the drawing at two sizes ---------------- */
const MEAS = [];
const measure = (P, sel) =>
  ev(
    P,
    S => {
      const q = s => document.querySelector(s),
        A = s => [...document.querySelectorAll(s)],
        R = e => e.getBoundingClientRect(),
        r1 = v => Math.round(v * 10) / 10;
      const root = q(S.root),
        card = q(S.card),
        tiles = A(S.tile),
        blocks = A(S.blk),
        h1 = root.querySelector("h1");
      const font = e => {
        const c = getComputedStyle(e);
        return [parseFloat(c.fontSize), +c.fontWeight];
      };
      const tb = e => {
        const g = document.createRange();
        g.selectNodeContents(e);
        const rs = [...g.getClientRects()].filter(r => r.width > 0);
        return rs.length
          ? {
              t: Math.min(...rs.map(r => r.top)),
              b: Math.max(...rs.map(r => r.bottom)),
              l: Math.min(...rs.map(r => r.left)),
              r: Math.max(...rs.map(r => r.right))
            }
          : null;
      };
      /* icons on their text's line: each button's and caption's icon against its own text */
      const iconLine = [...A(S.card + " .btn"), ...A(S.cap)]
        .map(e => {
          const i = e.querySelector("svg"),
            t = [...e.childNodes].find(x => x.nodeType === 3 && x.textContent.trim());
          if (!i || !t) return null;
          const g = document.createRange();
          g.selectNodeContents(t);
          const tr = g.getBoundingClientRect(),
            ir = R(i);
          return r1((ir.top + ir.bottom) / 2 - (tr.top + tr.bottom) / 2);
        })
        .filter(x => x !== null);
      /* nothing alone on a line: a text broken on two lines or more never leaves one word alone on its last line */
      const alone = [];
      root.querySelectorAll("h1,h3,p,b,span.t,.o01hf-sub,.e29-home .sub,.btn").forEach(e => {
        [...e.childNodes]
          .filter(x => x.nodeType === 3 && x.textContent.trim())
          .forEach(t => {
            const words = [],
              re = /\S+/g;
            let m;
            while ((m = re.exec(t.textContent))) {
              const g = document.createRange();
              g.setStart(t, m.index);
              g.setEnd(t, m.index + m[0].length);
              const rr = g.getClientRects()[0];
              if (rr) words.push([m[0], Math.round(rr.top)]);
            }
            const lines = [...new Set(words.map(w => w[1]))];
            if (lines.length > 1) {
              const last = words.filter(w => w[1] === lines[lines.length - 1]);
              if (last.length === 1) alone.push(last[0][0]);
            }
          });
      });
      const vw = document.documentElement.clientWidth,
        past = [...root.querySelectorAll("*")]
          .filter(e => R(e).width > 0 && R(e).right > vw + 0.5)
          .map(e => (e.className && e.className.baseVal === undefined ? e.className : e.tagName))
          .slice(0, 5);
      const C = R(card),
        T0 = tiles[0] ? R(tiles[0]) : null,
        T1 = tiles[1] ? R(tiles[1]) : null,
        B0 = R(blocks[0]),
        B1 = R(blocks[1]),
        H = tb(h1);
      return {
        colLeft: r1(C.left),
        colRight: r1(C.right),
        h1Left: r1(H.l),
        cardH: r1(C.height),
        tileH: T0 ? r1(T0.height) : null,
        gapCardTiles: T0 ? r1(T0.top - C.bottom) : null,
        gapTiles: T1 ? r1(T1.left - T0.right) : null,
        gapTilesBlocks: T0 ? r1(B0.top - T0.bottom) : null,
        blk0H: r1(B0.height),
        blk1H: r1(B1.height),
        gapBlocks: r1(B1.left - B0.right),
        headToCard: r1(C.top - H.b),
        h1Font: font(h1),
        titleFont: font(card.querySelector("b")),
        numFont: tiles[0] ? font(tiles[0].querySelector("b")) : null,
        h3Font: font(blocks[0].querySelector("h3")),
        iconLine,
        alone,
        past,
        vw
      };
    },
    sel
  );
const SEL_D = { root: ".e29-home", card: ".e29-start", tile: ".e29-tile", blk: ".e29-zero > .card", cap: ".e29-cap" };
const SEL_B = { root: "[data-o01hf]", card: ".o01hf-start", tile: ".o01hf-tile", blk: ".o01hf-blk", cap: ".o01hf-cap" };
for (const [w, h] of SIZES) {
  const P = await page({ real: true, copy: ALL3, size: [w, h] }),
    mb = await measure(P, SEL_B),
    bp = await shot(P, `built-${w}`);
  await close(P);
  if (mb.err) {
    say(false, `H5 ${w} measures of the built page could not be taken`, { mb });
    continue;
  }
  say(
    mb.iconLine.length >= 4 && mb.iconLine.every(x => Math.abs(x) <= 1),
    `H5c ${w}x${h} every icon centred on its text's line (buttons, captions)`,
    mb.iconLine
  );
  say(mb.alone.length === 0, `H5d ${w}x${h} nothing alone on a line`, mb.alone);
  say(mb.past.length === 0, `H5e ${w}x${h} no element past the right edge`, mb.past);
  if (!DRAW) {
    console.log(`SKIP H5a H5b ${w}x${h}: no DRAW given, nothing to compare the built page with`);
    continue;
  }
  const D = await page({ url: DRAW + "?nopdl=1", size: [w, h], wait: 900 }),
    md = await measure(D, SEL_D),
    dp = await shot(D, `drawing-${w}`);
  await close(D);
  if (md.err) {
    say(false, `H5 ${w} measures of the drawing could not be taken`, { md });
    continue;
  }
  const rows = [
    "colLeft",
    "colRight",
    "h1Left",
    "cardH",
    "tileH",
    "gapCardTiles",
    "gapTiles",
    "gapTilesBlocks",
    "blk0H",
    "blk1H",
    "gapBlocks",
    "headToCard"
  ].map(k => ({
    size: w,
    k,
    drawing: md[k],
    built: mb[k],
    diff: mb[k] === null || md[k] === null ? null : Math.round((mb[k] - md[k]) * 10) / 10
  }));
  const fonts = ["h1Font", "titleFont", "numFont", "h3Font"].map(k => ({
    size: w,
    k,
    drawing: md[k],
    built: mb[k],
    diff: JSON.stringify(md[k]) === JSON.stringify(mb[k]) ? 0 : "differs"
  }));
  MEAS.push(...rows, ...fonts);
  rows.forEach(r => console.log(`  ${w} ${r.k}: drawing ${r.drawing} built ${r.built} diff ${r.diff}`));
  fonts.forEach(r =>
    console.log(`  ${w} ${r.k}: drawing ${JSON.stringify(r.drawing)} built ${JSON.stringify(r.built)}`)
  );
  say(
    rows.every(r => r.diff !== null && Math.abs(r.diff) <= 2),
    `H5a ${w}x${h} edges, heights and gaps within 2 px of the drawing`,
    rows.filter(r => r.diff === null || Math.abs(r.diff) > 2)
  );
  say(
    fonts.every(r => r.diff === 0),
    `H5b ${w}x${h} type sizes and weights of the greeting, the card title, the tile numbers and the block titles equal the drawing's`,
    fonts.filter(r => r.diff !== 0)
  );
  if (OUT && dp && bp) {
    const S = await b.newContext({ viewport: { width: w * 2 + 20, height: h } }),
      sp = await S.newPage(),
      im = f => "data:image/png;base64," + fs.readFileSync(f).toString("base64");
    await sp.setContent(
      `<body style="margin:0;background:#888;display:flex;gap:20px"><img src="${im(dp)}" width="${w}"><img src="${im(bp)}" width="${w}"></body>`
    );
    await sp.waitForTimeout(300);
    await sp.screenshot({ path: path.join(OUT, `side-by-side-${w}.png`) });
    await S.close();
  }
}
if (OUT) fs.writeFileSync(path.join(OUT, "measures.json"), JSON.stringify(MEAS, null, 1));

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
