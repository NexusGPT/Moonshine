// save met a newer version (409) and store.js merge let the side that removed win: the new need was never stored, the page kept drawing it, and its
// search ("Run search" with chips and an empty field) pointed at no stored need ("No search yet").
// TWO pages on ONE store that this test answers inside the page (as drive-need-two-tabs.mjs): GET /api/v3/state gives every document with its
// version; PUT with a base that is not the current version is answered 409 with { current: { value, at } }. Real mode. Every AI, CRM and
// people-search route is answered here (no outside call, no AI call, no paid call); a request to another host is aborted and counted.
// Part U: the merge rule itself (AppStore.merge, store.js) on lists merged by place. REAL_BASE (the app address), SIZES, SHOTS=<folder>.
import "./lib/env.mjs";
import fs from "node:fs";
import path from "node:path";
const REALB = process.env.REAL_BASE || "http://localhost:5289/app/ui/index.html";
const SIZES = (process.env.SIZES || "1440x900,1280x800").split(",").map(s => s.split("x").map(Number));
const SHOTS = process.env.SHOTS || "";
if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
const pw = await import("playwright");
const { chromium } = pw.default || pw;
const kill = setTimeout(() => {
  console.log("HARD TIMEOUT");
  process.exit(3);
}, 540000);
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
      (ok || x === undefined ? "" : " -> " + JSON.stringify(x).slice(0, 700))
  );
};
const BASEN = {
  clientTeam: "Invented team",
  closes: "11 December",
  col: "",
  contacted: 0,
  domain: "",
  found: 0,
  g: 0,
  interview: 0,
  kept: 0,
  last_run: "",
  mine: true,
  new: 0,
  own: [],
  replied: 0,
  state: "running",
  submitted: 0,
  team: "",
  tone: "soft",
  week: 0,
  started: true
};
const NINE = Array.from({ length: 9 }, (_, i) => ({
  ...BASEN,
  need: "Invented Old Need " + (i + 1),
  client: "Invented Client " + ((i % 3) + 1)
}));
const REQ = {
  id: "opportunity:9301",
  title: "Invented junior contract engineer",
  client: { name: "Invented Client Nine" },
  received: "2026-12-08",
  place: "Brussels",
  team: "No team stated",
  text: "Invented text. Junior contract engineer based in Brussels, 0 to 4 years, contract management, FIDIC, NEC, claims, rail or energy, a degree in civil engineering."
};
const SEARCH = {
  location: [{ value: "Brussels", from: "based in Brussels" }],
  languages: [],
  keywords: [
    { concept: "Contracts", fr: [], nl: [], en: ["contract management", "FIDIC", "NEC", "claims"], from: "the text" },
    { concept: "Sectors", fr: [], nl: [], en: ["rail", "energy"], from: "the text" }
  ],
  pastCompanies: [],
  currentCompanies: [],
  schools: [],
  fieldsOfStudy: [{ value: "Civil engineering", from: "a degree in civil engineering" }],
  years: { min: 0, max: 4, from: "0 to 4 years" },
  notes: []
};
function store() {
  return { docs: {}, at: {}, k: 0, puts: [], c409: [] };
}
async function page(ctx, DB, bag) {
  const p = await ctx.newPage();
  p.setDefaultTimeout(6000);
  await p.addInitScript(() => {
    new MutationObserver(() => {
      const t = document.getElementById("toast");
      if (t && t.classList.contains("on") && /changed elsewhere/i.test(t.innerText))
        window.__moved = t.innerText.trim();
    }).observe(document, { childList: true, subtree: true, attributes: true, characterData: true });
  });
  p.on("pageerror", e => bag.errs.push(String(e.message).slice(0, 200)));
  await p.route(
    u => !/^(localhost|127\.0\.0\.1)$/.test(new URL(u).hostname),
    r => {
      bag.outside.push(new URL(r.request().url()).hostname);
      r.abort();
    }
  );
  await p.route(
    u => new URL(u).pathname.startsWith("/api/"),
    async r => {
      const q = r.request(),
        U = new URL(q.url()),
        pa = U.pathname,
        J = (c, v) => r.fulfill({ status: c, contentType: "application/json", body: JSON.stringify(v) });
      if (pa === "/api/v3/crm") return J(200, { mode: "real", available: true, reason: null });
      if (pa.startsWith("/api/v3/crm/")) {
        bag.live.push(q.method() + " " + pa);
        return J(200, { mode: "real", available: false, reason: "no CRM in this test" });
      }
      if (pa === "/api/v3/boot")
        return J(404, { error: { code: "not-found", message: "the store of this test answers on the state route" } });
      if (pa === "/api/v3/state" && q.method() === "GET") {
        const skip = (U.searchParams.get("skip") || "").split(",").filter(Boolean),
          ks = Object.keys(DB.docs).filter(k => !skip.some(x => k.startsWith(x)));
        return J(200, {
          docs: Object.fromEntries(ks.map(k => [k, DB.docs[k]])),
          at: Object.fromEntries(ks.map(k => [k, DB.at[k]])),
          me: { userId: "u-test", email: "invented.reader@example.test" }
        });
      }
      if (pa.startsWith("/api/v3/state/")) {
        const k = decodeURIComponent(pa.slice("/api/v3/state/".length));
        if (q.method() === "PUT") {
          let body = {};
          try {
            body = JSON.parse(q.postData() || "{}");
          } catch (e) {
            return J(400, { error: { code: "bad", message: "not JSON" } });
          }
          if (k in DB.docs && body.base !== DB.at[k]) {
            DB.c409.push(k);
            return J(409, {
              error: { code: "conflict", message: "a newer version" },
              current: { value: DB.docs[k], at: DB.at[k] }
            });
          }
          DB.docs[k] = body.value;
          DB.at[k] = "v" + ++DB.k;
          DB.puts.push(k);
          return J(200, { ok: true, key: k, at: DB.at[k] });
        }
        return k in DB.docs
          ? J(200, { key: k, value: DB.docs[k], at: DB.at[k] })
          : J(404, { error: { code: "not-found", message: "no document" } });
      }
      if (pa === "/api/v3/copy/requests")
        return J(200, {
          mode: "real",
          available: true,
          total: 3,
          offset: 0,
          limit: 20,
          tookMs: 1,
          requests: [
            { ...REQ },
            { ...REQ, id: "opportunity:9302", title: "Invented planning lead" },
            { ...REQ, id: "opportunity:9303", title: "Invented tender manager" }
          ]
        }); /* three, as the owner's copy shows */
      if (pa === "/api/v3/copy/request") return J(200, { mode: "real", available: true, request: { ...REQ } });
      if (pa === "/api/v3/copy/clients") return J(200, { mode: "real", available: true, total: 0, clients: [] });
      if (pa === "/api/v3/ai/read-need") {
        bag.ai.push(pa);
        return J(200, { title: null, criteria: [], search: SEARCH });
      }
      bag.other.push(q.method() + " " + pa);
      return J(503, { error: { code: "unavailable", message: "not answered in this test" } });
    }
  );
  return p;
}
const go = async (p, view, extra) => {
  await p.goto(REALB + `?view=${view}&nopdl=1&chrome=0${extra || ""}`, { waitUntil: "load" });
  await p.waitForTimeout(1200);
};
const flush = p =>
  p.evaluate(() =>
    window.moonshine.AppStore && window.moonshine.AppStore.flush ? window.moonshine.AppStore.flush() : null
  );
const dbNeeds = DB => ((DB.docs["x.needs"] || {}).d || []).map(x => (x ? x.need : null));
const dbSearches = DB =>
  ((DB.docs["x.searches"] || {}).d || []).filter(Boolean).map(s => ({ name: s.name, need: s.need, way: s.way }));
const shot = async (p, nm) => {
  if (SHOTS) await p.screenshot({ path: path.join(SHOTS, nm + ".png") });
};
async function blk(name, f) {
  try {
    await f();
  } catch (e) {
    say(false, name + ": the block stopped", String(e).split("\n")[0].slice(0, 260));
  }
}
const T = '#view [data-tp="searches"]';

/* ---- U: the merge rule (store.js AppStore.merge), lists merged by place (records with no id: the needs, as stored today) ---- */
{
  const bag = { errs: [], live: [], outside: [], other: [], ai: [] },
    DB = store(),
    ctx = await b.newContext();
  const p = await page(ctx, DB, bag);
  await go(p, "o01-home");
  const r = await p.evaluate(() => {
    const M = window.moonshine.AppStore.merge,
      N = k => ({ need: "Invented " + k, client: "Invented Client" }),
      L = (a, z) => Array.from({ length: z - a }, (_, i) => N(a + i));
    const nine = L(0, 9),
      ed = L(0, 9);
    ed[3] = { ...ed[3], state: "paused" };
    return {
      u1: M(nine, [...L(0, 9), N("new")], []),
      u2: M(nine, ed, L(0, 8)),
      u3: M(nine, [...L(0, 9), N("mine")], [...L(0, 9), N("theirs")]),
      u4: M(nine, L(0, 9), L(0, 5)),
      u5: M(nine, L(0, 4), L(0, 9)),
      u6: M(nine, [...L(0, 9), N("new")], L(0, 5)),
      u7: M(nine, L(0, 3), [...L(0, 9), N("theirs")]),
      u8: M([1, 2, 3], [1, 2, 3, 4], [1])
    };
  });
  const nm = a => (a || []).map(x => (typeof x === "object" ? x.need : x));
  say(
    JSON.stringify(nm(r.u1)) === JSON.stringify(["Invented new"]),
    "U1 base 9, mine 10 (one added), theirs 0: the merge keeps the added need (1 need)",
    nm(r.u1)
  );
  say(
    r.u2.length === 8 && !r.u2.some(x => x.state === "paused"),
    "U2 base 9, mine 9 with one edited, theirs 8 (one removed, nobody added): the side that removed wins, as today (8 needs)",
    { n: r.u2.length, names: nm(r.u2) }
  );
  say(
    JSON.stringify(nm(r.u3).slice(9)) === JSON.stringify(["Invented theirs", "Invented mine"]) && r.u3.length === 11,
    "U3 both sides add after the base's end: both added needs are kept (11)",
    nm(r.u3)
  );
  say(
    r.u4.length === 5 && r.u5.length === 4,
    "U4 nobody adds, one side removed: that side wins, as today (5, then 4)",
    { u4: r.u4.length, u5: r.u5.length }
  );
  say(
    JSON.stringify(nm(r.u6)) ===
      JSON.stringify([...Array.from({ length: 5 }, (_, i) => "Invented " + i), "Invented new"]),
    "U5 base 9, theirs removed 4, mine added 1: theirs' 5 then mine's added one (6)",
    nm(r.u6)
  );
  say(
    JSON.stringify(nm(r.u7)) === JSON.stringify(["Invented 0", "Invented 1", "Invented 2", "Invented theirs"]),
    "U6 the other direction: mine removed 6, theirs added 1: mine's 3 then theirs' added one (4)",
    nm(r.u7)
  );
  say(
    JSON.stringify(r.u8) === JSON.stringify([1, 4]),
    "U7 a list of plain values merges by the same rule ([1,2,3] / [1,2,3,4] / [1] gives [1,4])",
    r.u8
  );
  await ctx.close();
}

/* ---- S: two pages on one store; page A read 9 needs, the store lost them, A makes a need through the wizard, then Run search on its tab ---- */
for (const [w, h] of SIZES) {
  const Z = `real ${w}x${h}`,
    z = `real-${w}x${h}`,
    DB = store(),
    bag = { errs: [], live: [], outside: [], other: [], ai: [] };
  const ctx = await b.newContext({ viewport: { width: w, height: h } });
  const A = await page(ctx, DB, bag);
  await A.setViewportSize({ width: w, height: h });
  await blk(`${Z} setup`, async () => {
    await go(A, "o01-home");
    await A.evaluate(async ns => {
      const X = window.moonshine.O01X;
      ns.forEach(x => X.needs.push({ ...x, i: X.needs.length }));
      X.save("needs");
      X.ui.open = 8;
      X.save("ui");
      X.searches.push(
        {
          name: "Invented search of old need 1",
          src: "LinkedIn",
          ic: "search",
          sched: "Once",
          found: 0,
          fresh: 0,
          state: "Done",
          need: 0,
          at: "2026-12-08T09:00:00.000Z"
        },
        {
          name: "Invented search of old need 4",
          src: "LinkedIn",
          ic: "search",
          sched: "Once",
          found: 0,
          fresh: 0,
          state: "Done",
          need: "3",
          at: "2026-12-08T09:00:00.000Z"
        }
      );
      X.save("searches");
      const P = window.moonshine.AppStore.get("ui.needpage", { fold: false, cal: {} }, 1);
      P.cal = { "0": { at: "2026-12-08", by: "invented" }, "8": { at: "2026-12-08", by: "invented" } };
      window.moonshine.AppStore.save("ui.needpage");
      /* job 3: pointers inside the object-shaped documents: a conversation of x.inbox and a sequence of x.sequences on need 1 (place 0), one on need 9 (place 8) */
      const I = window.moonshine.AppStore.get("x.inbox", () => ({ c: {} }), 1);
      I.c = { ...(I.c || {}), "inv-t1": { status: "waiting", need: 0 }, "inv-t9": { status: "waiting", need: 8 } };
      window.moonshine.AppStore.save("x.inbox");
      const S = window.moonshine.AppStore.get(
        "x.sequences",
        () => ({ list: [], enrolled: {}, runs: {}, tests: [] }),
        1
      );
      S.list = [
        ...(S.list || []),
        {
          id: "inv-seq1",
          name: "Invented sequence of old need 1",
          need: 0,
          steps: [],
          own: [0],
          state: "draft",
          people: 0
        }
      ];
      window.moonshine.AppStore.save("x.sequences");
      await window.moonshine.AppStore.flush();
    }, NINE);
    await go(A, "o01-needs"); /* A now holds the 9 needs, read from the store */
    await A.evaluate(() => {
      window.moonshine.AppStore.get("x.inbox", () => ({ c: {} }), 1);
      window.moonshine.AppStore.get("x.sequences", () => ({ list: [] }), 1);
    }); /* read as the inbox and sequences screens read them */
    const B = await page(ctx, DB, bag);
    await go(B, "o01-needs");
    const st = await B.evaluate(async () => {
      const g = await fetch("/api/v3/state/x.needs"),
        j = await g.json();
      const r = await fetch("/api/v3/state/x.needs", {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ value: { v: j.value.v, d: [] }, base: j.at, gen: window.moonshine.AppStore.gen })
      });
      return r.status;
    });
    await B.close();
    say(
      st === 200 &&
        dbNeeds(DB).length === 0 &&
        (await A.evaluate(() => window.moonshine.O01X.needs.filter(Boolean).length)) === 9,
      `${Z} setup: A read 9 needs, then the store lost them (B wrote an empty list)`,
      { st, db: dbNeeds(DB).length }
    );
  });
  let made = null;
  await blk(`${Z} wizard`, async () => {
    await A.evaluate(() => {
      window.moonshine.O01NNPICK = {
        id: "opportunity:9301",
        t: "Invented junior contract engineer",
        c: "Invented Client Nine",
        d: "Received 8 December",
        place: "Brussels"
      };
      window.moonshine.APP.go("o01-newneed");
    });
    await A.waitForTimeout(1200);
    const stp = () => A.evaluate(() => (document.querySelector("#view .scr .o01nn") || {}).dataset?.step || "none");
    for (let i = 0; i < 8 && (await stp()) !== "done"; i++) {
      if ((await stp()) === "jd") {
        await A.click("[data-s-read]").catch(() => {});
        await A.waitForTimeout(800);
      }
      await A.click("[data-s-next]");
      await A.waitForTimeout(700);
    }
    say(
      (await stp()) === "done" && bag.ai.length >= 1,
      `${Z} the wizard makes the need from the request (read-need answered in the page)`,
      { step: await stp(), ai: bag.ai.length }
    );
    await A.click('.o01nn-hero [data-go="o01-need"]');
    await A.waitForTimeout(1200);
    await flush(A);
    await A.waitForTimeout(600);
    made = await A.evaluate(() => {
      const X = window.moonshine.O01X,
        n = X.open;
      return { need: n && n.need, inList: X.needs.indexOf(n), place: X.ui.open, cur: document.body.dataset.cur };
    });
    const db = dbNeeds(DB);
    say(
      db.includes("Invented junior contract engineer"),
      `${Z} after the save (it met a 409: ${DB.c409.filter(k => k === "x.needs").length}), the store holds the new need`,
      { db, c409: DB.c409, made }
    );
    say(
      made.inList > -1 && db[made.inList] === made.need && made.place === made.inList,
      `${Z} the page's open need is a stored need at its stored place (x.ui open follows)`,
      { made, db }
    );
    const ui = (DB.docs["x.ui"] || {}).d || {};
    say(
      ui.open === db.indexOf("Invented junior contract engineer"),
      `${Z} the stored pointer x.ui.open names the new need's place`,
      { open: ui.open, openKey: ui.openKey, db }
    );
    const ws = dbSearches(DB).filter(s => s.way === "wizard");
    say(
      ws.length === 1 && db[ws[0].need] === "Invented junior contract engineer",
      `${Z} the wizard's first search points at the new need's stored place`,
      { ws, db }
    );
    const vs = dbSearches(DB).filter(x => /of old need/.test(x.name)),
      cal = ((DB.docs["ui.needpage"] || {}).d || {}).cal || {};
    say(
      vs.length === 2 && vs.every(x => x.need === null),
      `${Z} B4: the searches of needs that vanished name no need (need null), the number 0 and the string "3" alike`,
      { vs, db }
    );
    say(!("0" in cal) && !("8" in cal), `${Z} B4: the cal keys of needs that vanished are removed`, cal);
    const ic = ((DB.docs["x.inbox"] || {}).d || {}).c || {},
      sq = (((DB.docs["x.sequences"] || {}).d || {}).list || []).filter(x => x && x.id === "inv-seq1");
    say(
      ic["inv-t1"] &&
        ic["inv-t1"].need === null &&
        ic["inv-t9"] &&
        ic["inv-t9"].need === null &&
        sq.length === 1 &&
        sq[0].need === null,
      `${Z} job 3: the inbox conversations and the sequence of needs that vanished name no need`,
      { t1: ic["inv-t1"], t9: ic["inv-t9"], sq }
    );
    const msg = await A.evaluate(() => window.__moved || null);
    say(
      !!msg && /changed elsewhere/i.test(msg),
      `${Z} the page says in one quiet line that the list of needs changed elsewhere`,
      msg
    );
  });
  await blk(`${Z} run search`, async () => {
    await A.click('[data-s-tab="searches"]').catch(() => {});
    await A.waitForTimeout(700);
    await shot(A, `before-${z}`);
    const v0 = await A.evaluate(
      T0 => ({
        chips: !!document.querySelector(T0 + " [data-s-sxchips]"),
        list: ((document.querySelector(T0 + " .o01nt-sl") || {}).innerText || "").replace(/\s+/g, " ").trim()
      }),
      T
    );
    say(
      v0.chips && !/No search yet/.test(v0.list),
      `${Z} the tab shows the need's chips and its first search (not "No search yet")`,
      v0
    );
    await A.click(T + " [data-s-runsearch]");
    await A.waitForTimeout(900);
    const ok = await A.locator(T + " [data-nsx-s1] [data-s-go]").count();
    await shot(A, `after-${z}`);
    say(ok === 1, `${Z} Run search with chips and an empty field opens the confirm step`, ok);
    if (ok) {
      await A.click(T + " [data-nsx-s1] [data-s-go]");
      await A.waitForTimeout(900);
      await flush(A);
      await A.waitForTimeout(400);
      const db = dbNeeds(DB),
        ss = dbSearches(DB).filter(s => s.way === "manual");
      say(
        ss.length === 1 && db[ss[0].need] === "Invented junior contract engineer",
        `${Z} Run the search stores a search of the new need, at the need's stored place`,
        { ss, db }
      );
    }
  });
  await blk(`${Z} screens with no need`, async () => {
    for (const v of ["o01-searches", "o01-home", "o01-inbox", "o01-sequences", "o01-needs"]) {
      await A.evaluate(v => window.moonshine.APP.go(v), v);
      await A.waitForTimeout(900);
    }
    const r = await A.evaluate(() => ({
      cur: document.body.dataset.cur,
      view: ((document.querySelector("#view .scr") || {}).innerText || "").length
    }));
    await A.evaluate(() => window.moonshine.APP.go("o01-searches"));
    await A.waitForTimeout(900);
    const sr = await A.evaluate(() => ({
      cur: document.body.dataset.cur,
      text: ((document.querySelector("#view .scr") || {}).innerText || "").length
    }));
    say(
      sr.cur === "o01-searches" && sr.text > 0 && r.view > 0 && bag.errs.length === 0,
      `${Z} B4 and job 3: Searches, Home, Inbox, Sequences and Needs still draw with items that name no need`,
      { sr, r, errs: bag.errs.slice(0, 2) }
    );
  });
  say(bag.errs.length === 0, `${Z} no page error`, bag.errs.slice(0, 3));
  say(
    bag.outside.length === 0,
    `${Z} no request left the machine (CRM data routes answered here: ${JSON.stringify([...new Set(bag.live)])})`,
    { outside: bag.outside.slice(0, 3) }
  );
  say(
    true,
    `${Z} routes answered 503 here (people search, others): ${JSON.stringify([...new Set(bag.other)]).slice(0, 300)}`
  );
  await ctx.close();
}
/* A's change that meets the newer list: a pause of the open need, saved through the data layer (X.save). ---- */
const geo = p =>
  p.evaluate(() => {
    const v = document.querySelector("#view"),
      s = document.querySelector("#view .scr"),
      bx = document.querySelector("#view [data-e29-needs] .e29-box"),
      hd = document.querySelector("#view [data-e29-rq] .hd"),
      ln = document.querySelector("#view [data-e29-rq] .e29-ln"),
      R = e => (e ? e.getBoundingClientRect() : null),
      vr = R(v),
      br = R(bx),
      hr = R(hd),
      lr = R(ln),
      X = window.moonshine.O01X;
    return {
      cur: document.body.dataset.cur,
      scr: s ? s.className.replace(/\s+/g, " ").trim() : null,
      empty: !!bx,
      frame: !!document.querySelector("#view .o01flow.need, #view .o01nt-tabs"),
      mid: br && vr ? Math.round((br.left + br.right) / 2 - (vr.left + vr.right) / 2) : null,
      w: br ? Math.round(br.width) : null,
      headH: hr ? Math.round(hr.height) : null,
      rowBelow: hr && lr ? lr.top >= hr.bottom - 1 : null,
      stored: X ? X.needs.filter(Boolean).length : -1,
      openStored: X && X.open ? X.needs.indexOf(X.open) > -1 : null,
      open: X && X.open ? X.open.need : null
    };
  });
for (const [w, h] of SIZES) {
  const Z = `real ${w}x${h} F`,
    z = `real-${w}x${h}-F`,
    DB = store(),
    bag = { errs: [], live: [], outside: [], other: [], ai: [] };
  const ctx = await b.newContext({ viewport: { width: w, height: h } });
  const A = await page(ctx, DB, bag);
  await blk(`${Z} setup`, async () => {
    await go(A, "o01-home");
    await A.evaluate(async ns => {
      const X = window.moonshine.O01X;
      ns.forEach(x => X.needs.push({ ...x, i: X.needs.length }));
      X.save("needs");
      X.ui.open = 8;
      X.save("ui");
      await window.moonshine.AppStore.flush();
    }, NINE);
    await go(A, "o01-need");
    const B = await page(ctx, DB, bag);
    await go(B, "o01-needs");
    await B.evaluate(async () => {
      const g = await fetch("/api/v3/state/x.needs"),
        j = await g.json();
      await fetch("/api/v3/state/x.needs", {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ value: { v: j.value.v, d: [] }, base: j.at, gen: window.moonshine.AppStore.gen })
      });
    });
    await B.close();
    await A.evaluate(async () => {
      const X = window.moonshine.O01X;
      X.open.state = "paused";
      X.save("needs");
      await window.moonshine.AppStore.flush();
    });
    await A.waitForTimeout(900);
    say(
      dbNeeds(DB).length === 0,
      `${Z} setup: A had need 9 open, the store lost the 9, A's pause met the newer list (the store keeps 0)`,
      { db: dbNeeds(DB), c409: DB.c409 }
    );
  });
  await blk(`${Z} needs`, async () => {
    /* to Needs from the vanished need's page, by its breadcrumb (as from its own page), else by the side bar */
    const crumb = await A.locator('#top [data-go="o01-needs"], .crumbs [data-go="o01-needs"]').count();
    if (crumb) await A.click('#top [data-go="o01-needs"], .crumbs [data-go="o01-needs"] >> nth=0');
    else await A.click('.side .nav .ni[data-go="o01-needs"]');
    await A.waitForTimeout(1500);
    const a = await geo(A);
    a.via = crumb ? "breadcrumb" : "side bar";
    await shot(A, `stale-needs-${z}`);
    const C = await page(ctx, DB, bag);
    await go(C, "o01-needs");
    await C.waitForTimeout(800);
    const c = await geo(C);
    await shot(C, `fresh-needs-${z}`);
    /* as designed (lane-empty.css): the block centred in the content area, the card's head on one line (about 41 px), its rows under the head */
    const good = g =>
      g.empty && !g.frame && Math.abs(g.mid) <= 4 && g.headH != null && g.headH <= 50 && g.rowBelow === true;
    say(
      good(a),
      `${Z} A's Needs page (stale, via ${a.via}) is drawn as designed: empty state centred, the card's head on one line, its rows under it`,
      a
    );
    say(
      good(c),
      `${Z} a fresh page's Needs page is drawn as designed too (the requests arrive after the empty state is drawn)`,
      c
    );
    say(a.openStored !== false, `${Z} A shows no need that is not stored (its open need is stored, or none)`, a);
    await A.evaluate(() => window.moonshine.APP.go("o01-need"));
    await A.waitForTimeout(1500);
    const a2 = await geo(A);
    await shot(A, `stale-need-address-${z}`);
    await go(C, "o01-need");
    await C.waitForTimeout(800);
    const c2 = await geo(C);
    await shot(C, `fresh-need-address-${z}`);
    say(
      a2.cur === c2.cur &&
        a2.scr === c2.scr &&
        a2.frame === c2.frame &&
        a2.empty === c2.empty &&
        (!a2.empty || Math.abs(a2.mid - c2.mid) <= 4),
      `${Z} the need's own address on A is drawn as on a fresh page (no frame of the vanished need)`,
      { a2, c2 }
    );
    await C.close();
  });
  say(bag.errs.length === 0, `${Z} no page error`, bag.errs.slice(0, 3));
  await ctx.close();
}
clearTimeout(kill);
await b.close();
console.log(`${n - bad}/${n} OK, ${bad} BAD`);
process.exit(bad ? 1 : 0);
