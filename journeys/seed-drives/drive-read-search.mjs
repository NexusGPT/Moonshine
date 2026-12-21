// drive-read-search.mjs: Run search on New search uses the AI engine (POST /api/v3/ai/read-search) once per click, and the
// searches screen shows its reading: added values tagged and searched, unsure values dashed until kept, the set-aside line, the fallback.
// Headless. Every route the page asks is answered inside this test (the AI route, the sentence service); a request leaving localhost is
// aborted. A fresh test copy of the store per run (store=wrs-<n>&nopdl=1): Run search asks the AI only with the store on (nostore=1 asks nothing).
// Two parts, each under the runner's 240 s: this file alone runs part 1 (R1 to R10, layout); drive-read-search-2.mjs runs part 2 (F1 to E5).
// SHOTS=<folder> writes the captures.
import "./lib/env.mjs";
import { sampleScope } from "./lib/scope.mjs";
import path from "node:path";
import fs from "node:fs";
import { fileURLToPath } from "node:url";
const HERE = path.dirname(fileURLToPath(import.meta.url));
const pw = await import("playwright");
const { chromium } = pw.default || pw;
const BASE = process.env.APP_BASE || "http://localhost:5173/app/ui/index.html",
  SCOPE = "wrs-" + (Date.now() % 1000000),
  SHOTS = process.env.SHOTS || "";
const SENT =
  "Senior FDE in Belgium with 5 years, engineering studies, French or Dutch, analytical, under 35, start in March, no interns";
const SAY = [
  ["FDE", "job title"],
  ["Belgium", "location"],
  ["5 years", "years of experience"],
  ["French", "languages"],
  ["Dutch", "languages"],
  ["under 30", "years of experience"],
  ["freelances", "keyword"]
];
const V = (value, words, origin = "said", sure = true) => ({ value, words, origin, sure, intended_field: null });
const FULL = {
  available: true,
  ms: 2400,
  dropped: [],
  criteria: [
    {
      field: "titles",
      include: [V("Forward Deployed Engineer", "FDE"), V("Solutions Engineer", "FDE", "added")],
      exclude: [],
      range: null
    },
    { field: "level", include: [V("Senior", "Senior", "said", false)], exclude: [], range: null },
    { field: "loc", include: [V("Belgium", "Belgium")], exclude: [], range: null },
    { field: "years", include: [], exclude: [], range: { min: 5, max: null, words: "5 years", origin: "said" } },
    { field: "field", include: [V("Engineering", "engineering studies")], exclude: [], range: null },
    { field: "lang", include: [V("French", "French"), V("Dutch", "Dutch", "said", false)], exclude: [], range: null },
    { field: "key", include: [V("young", "under 35")], exclude: [], range: null },
    { field: "emp", include: [], exclude: [V("Internship", "no interns")], range: null }
  ],
  set_aside: [
    { words: "analytical", kind: "soft_trait", label: "analytical" },
    { words: "under 35", kind: "protected_trait", label: "age" },
    { words: "start in March", kind: "no_field", label: "start date" }
  ]
};
const SURE = {
  available: true,
  ms: 1800,
  dropped: [],
  set_aside: [],
  criteria: [
    { field: "titles", include: [V("Forward Deployed Engineer", "FDE")], exclude: [], range: null },
    { field: "loc", include: [V("Belgium", "Belgium")], exclude: [], range: null },
    { field: "years", include: [], exclude: [], range: { min: 5, max: null, words: "5 years", origin: "said" } }
  ]
};
/* search-all: the screen asks POST people-search/run; a fake answers it in the run's shape (one page, done). Any other people-search
   address is aborted, so a check never reaches the live paid search. */
const runShape = (url, o) =>
  /\/run$/.test(new URL(url).pathname)
    ? {
        runId: "run-fake-0001",
        status: "done",
        progress: { taken: o.people.length, total: o.total, done: true, pages: 1 },
        people: o.people,
        from: 0
      }
    : o;
const b = await chromium.launch({ headless: true });
const res = [];
const line = (ok, name, info) => {
  res.push(ok);
  console.log(`${ok ? "OK    " : "FAILED"} ${name}${!ok && info ? " :: " + String(info).slice(0, 700) : ""}`);
};
async function page({ vp = { width: 1440, height: 900 }, mode = "full", delay = 1500 } = {}) {
  const pg = await b.newPage({ viewport: vp }),
    errs = [],
    calls = [];
  pg.setDefaultTimeout(5000);
  pg.setDefaultNavigationTimeout(30000); /* a page load may be slow on a busy machine */
  await pg.route(
    u => /^\/api\/v3\/people-search(\/|$)/.test(new URL(u).pathname),
    r => r.abort()
  ); /* never the live paid search */
  pg.on("pageerror", e => errs.push("PAGEERROR " + String(e).slice(0, 200)));
  pg.on("console", m => {
    if (m.type() === "error") errs.push(m.text().slice(0, 200));
  });
  await pg.route(
    u => !/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?\//.test(u.toString()) && !/^(data|blob):/.test(u.toString()),
    r => r.abort()
  );
  await pg.route("**/api/v3/ai/**", async r => {
    const u = r.request().url();
    if (/\/ai\/write-search/.test(u))
      return r.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ available: false, reason: "not set up in this check" })
      }); /* the page asks write-search first; its contract answers 200 available: false (not a 503), then the page reads with read-search as before */
    if (!/\/ai\/read-search/.test(u)) {
      pg.__otherAI = (pg.__otherAI || 0) + 1;
      return r.fulfill({ status: 503, contentType: "application/json", body: JSON.stringify({ available: false }) });
    }
    let body = {};
    try {
      body = JSON.parse(r.request().postData() || "{}");
    } catch (e) {
      body = {};
    }
    calls.push({ t: Date.now(), body });
    const m = pg.__mode || mode;
    if (m === "never") return; /* never answers */
    await new Promise(z => setTimeout(z, delay));
    if (m === "fail")
      return r
        .fulfill({
          status: 500,
          contentType: "application/json",
          body: JSON.stringify({ error: { code: "x", message: "boom" } })
        })
        .catch(() => {});
    const ans = pg.__ans
      ? pg.__ans
      : m === "off"
        ? {
            available: false,
            reason: "the AI is not set up on this server: the environment variable APP_TASK_READ_SEARCH_ID is not set"
          }
        : m === "sure"
          ? SURE
          : FULL;
    r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(ans) }).catch(() => {});
  });
  const ac = [];
  await pg.route("**/api/v3/autocomplete", async r => {
    let q = {};
    try {
      ac.push(JSON.parse(r.request().postData() || "{}"));
    } catch (e) {
      ac.push({});
    }
    if (pg.__acDelay) await new Promise(z => setTimeout(z, pg.__acDelay));
    try {
      q = JSON.parse(r.request().postData() || "{}");
    } catch (e) {
      q = {};
    }
    const lo = String(q.text || "").toLowerCase(),
      f = (pg.__say || SAY)
        .filter(([t]) => lo.includes(t.toLowerCase()))
        .map(([t, type]) => ({ field: null, type, text: t, unsure: false }));
    r.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        source: "intent-1",
        live: true,
        fields: f,
        identified: f.map(x => ({ type: x.type, value: x.text })),
        session: q.session || "00000000-0000-4000-8000-000000000001"
      })
    }).catch(() => {});
  });
  return { pg, errs, calls, ac };
}
const scope = k => `${SCOPE}-${k}`;
const openSearch = async (pg, sc) => {
  await sampleScope(pg, sc); /* the scope starts with the sample need */
  await pg.goto(`${BASE}?view=o01-search&store=${sc}&nopdl=1&chrome=0`, { waitUntil: "load" });
  await pg.waitForTimeout(900);
};
const setText = async (pg, s) => {
  await pg.click("[data-s-q]");
  await pg.fill("[data-s-q]", s);
  await pg.locator("[data-s-q]").dispatchEvent("input");
  await pg.waitForTimeout(1300);
};
const clickPiece = async (pg, t) => {
  const r = await pg.evaluate(t => {
    const m = [...document.querySelectorAll(".o01hl .o01sl-pk")].find(x => x.textContent.replace(/​/g, "").trim() === t);
    if (!m) return null;
    const q = m.getBoundingClientRect();
    return { x: q.left + Math.min(q.width - 4, 30), y: q.top + q.height / 2 };
  }, t);
  if (!r) throw new Error("no piece " + t);
  await pg.mouse.click(r.x, r.y);
  await pg.waitForTimeout(250);
};
const clickRow = async (pg, l) => {
  const ok = await pg.evaluate(l => {
    const r = [...document.querySelectorAll("[data-s-menu] .o01sl-mo")].find(x => x.textContent.trim().startsWith(l));
    if (!r) return false;
    r.click();
    return true;
  }, l);
  if (!ok) throw new Error("no row " + l);
  await pg.waitForTimeout(300);
};
const cur = pg =>
  pg.evaluate(() => ({
    scr: (document.querySelector("#view .scr") || {}).className || "",
    st: new URLSearchParams(location.search).get("state"),
    href: location.search
  }));
const last = pg =>
  pg.evaluate(() => {
    const X = window.moonshine.O01X;
    return X ? JSON.parse(JSON.stringify(X.searches[X.searches.length - 1] || null)) : null;
  });
/*
   waitOpen waits for the reading in the box (its time is returned), then opens the search that way, its criteria opened in place. */
const openCrit = pg =>
  pg
    .evaluate(() => {
      const o = document.querySelector("[data-crit-open]");
      if (o) return true;
      const t = document.querySelector("[data-crit-line] .o01sr-crl-t");
      if (t) t.click();
      return !!t;
    })
    .then(() => pg.waitForTimeout(250));
const waitOpen = async (pg, ms = 20000) => {
  const t0 = Date.now();
  let read = -1;
  while (Date.now() - t0 < ms) {
    if (await pg.locator("[data-s-read]").count()) {
      read = Date.now() - t0;
      break;
    }
    await pg.waitForTimeout(150);
  }
  if (read < 0) return -1;
  await pg.click("[data-s-read] [data-s-go]");
  const t1 = Date.now();
  while (Date.now() - t1 < 6000) {
    const c = await cur(pg);
    if (/v-o01-searches(\s|$)/.test(c.scr)) {
      await openCrit(pg);
      return read;
    }
    await pg.waitForTimeout(150);
  }
  return -1;
};
/* the criteria are read in the opened criteria of the search's page: values (.o01sr-v), the "added" tag, and the
   suggestions not searched yet (the dashed chips of the Suggested row, [data-ai-sug]) */
const bar = async pg => {
  await openCrit(pg);
  return pg.evaluate(() => {
    const cb = document.querySelector("[data-crit-open]");
    if (!cb) return null;
    const chips = [...cb.querySelectorAll(".o01sr-cr2 .o01sr-v:not(.add):not(.any):not(.in):not(.sug)")].map(x => ({
      t: x.textContent.trim(),
      added: !!x.querySelector("[data-ai-added]")
    }));
    const uns = [...cb.querySelectorAll("[data-ai-sug]")].map(x => {
      const cs = getComputedStyle(x);
      return { t: x.textContent.trim(), dashed: cs.outlineStyle === "dashed" || cs.borderStyle.includes("dashed") };
    });
    const ln = document.querySelector("[data-ai-line]");
    return {
      chips,
      uns,
      text: cb.textContent,
      line: ln ? ln.textContent.trim() : null,
      kind: ln ? ln.dataset.aiLine : null,
      menus: document.querySelectorAll("[data-ai-menu]").length
    };
  });
};
const body = (pg, it) =>
  pg.evaluate(
    it =>
      window.moonshine.O01PDL.body(
        Object.entries(it.fields || {}).map(([id, f]) => ({ id, inc: f.inc, exc: f.exc, range: f.range }))
      ),
    it
  );
/* a box with no coloured or thicker left edge, no page scroll */
const layout = pg =>
  pg.evaluate(() => {
    const bad = [];
    document.querySelectorAll("#view *").forEach(e => {
      const r = e.getBoundingClientRect();
      if (r.width < 8 || r.height < 8) return;
      const c = getComputedStyle(e),
        l = parseFloat(c.borderLeftWidth) || 0,
        rt = parseFloat(c.borderRightWidth) || 0,
        tp = parseFloat(c.borderTopWidth) || 0;
      if (l > 0 && (l > rt + 0.4 || l > tp + 0.4 || (c.borderLeftColor !== c.borderRightColor && rt > 0)))
        bad.push((e.className && e.className.baseVal == null ? e.className : e.tagName).toString().slice(0, 60));
    });
    const s = document.querySelector("#view .scr");
    return {
      leftEdge: bad.slice(0, 5),
      pageScroll: document.documentElement.scrollHeight > innerHeight + 1,
      scrScroll: s ? s.scrollHeight > s.clientHeight + 1 : false
    };
  });
const shot = async (pg, name) => {
  if (!SHOTS) return;
  fs.mkdirSync(SHOTS, { recursive: true });
  const el = await pg.$(".o01sr-main");
  await pg.screenshot({ path: path.join(SHOTS, name + ".png") });
  if (el) await el.screenshot({ path: path.join(SHOTS, name + "-bar.png") });
};

/* Two parts, each under the runner's 240 s: this file runs part 1 (R1 to R10 and the layout); drive-read-search-2.mjs runs part 2 (F1 to E5). */
const PART = process.env.DRIVE_READ_SEARCH_PART === "2" ? 2 : 1;
const T1 = c => ({
  available: true,
  ms: 900,
  dropped: [],
  set_aside: [],
  criteria: [{ field: "titles", include: [V("Forward Deployed Engineer", "FDE")], exclude: [], range: null }, ...c]
});
let A = null;
if (PART === 1) {
  /* ---- R6: no reading (available false), a failed route, a route that never answers: the box's pieces and one quiet line ---- */
  const R6 = [];
  async function r6(mode) {
    const P = await page({ mode, delay: 300 });
    try {
      const { pg, calls, errs } = P;
      await openSearch(pg, scope("f-" + mode));
      await setText(pg, SENT);
      await pg.click(".o01bx [data-s-run]");
      const at = await waitOpen(pg, 46000);
      await pg.waitForTimeout(600);
      if (at < 0) R6.push(mode + ": did not open");
      if (mode === "never" && (at < 39500 || at > 43500))
        R6.push("never: read after " + at + " ms"); /* the reading waits 40 s for the engine */
      const i = await last(pg),
        F = (i && i.fields) || {};
      if (!i || i.text !== SENT) R6.push(mode + ": sentence lost " + (i && i.text));
      if (
        !((F.titles || {}).inc || []).includes("FDE") ||
        !((F.loc || {}).inc || []).includes("Belgium") ||
        JSON.stringify((F.years || {}).range) !== "[5,30]"
      )
        R6.push(mode + ": not the box's pieces " + JSON.stringify(F));
      if (calls.length !== 1) R6.push(mode + ": calls " + calls.length);
      const B = await bar(pg);
      if (!B || B.line !== "The AI reading was not available; the marks of the box were used." || B.uns.length)
        R6.push(mode + ": line " + JSON.stringify(B && B.line));
      const pop = await pg.locator(".toast.bad,[role=alertdialog],#pop.on").count();
      if (pop) R6.push(mode + ": a popup");
      if (errs.filter(x => !/500/.test(x) || mode !== "fail").length)
        R6.push(mode + ": page errors " + errs.join(" ; "));
      if (mode === "off") {
        await shot(pg, "1440-fallback");
        await pg.setViewportSize({ width: 1280, height: 720 });
        await pg.waitForTimeout(400);
        await shot(pg, "1280-fallback");
        const ly = await layout(pg);
        if (ly.leftEdge.length || ly.pageScroll) R6.push("off: layout 1280 " + JSON.stringify(ly));
      }
    } catch (e) {
      R6.push(mode + ": " + String(e).slice(0, 200));
    }
    await P.pg.close();
  }
  /* the route that never answers keeps its page waiting 40 s: that page runs beside the drives below, the time it measures is the page's own */
  const never = r6("never");
  /* ---- the main drive: a sentence with said, added and unsure values and all three kinds of set-aside; two pieces changed by hand ---- */
  A = await page();
  let it = null,
    R1 = [],
    R2 = [],
    R3 = [],
    R4 = [],
    R5 = [],
    R7 = [],
    R8 = [];
  try {
    const { pg, calls } = A;
    await openSearch(pg, scope("a"));
    await setText(pg, "Senior FDE in");
    await setText(pg, SENT);
    if (calls.length) R1.push("called while typing: " + calls.length);
    await clickPiece(pg, "Belgium");
    await clickRow(pg, "Leave out"); /* R2: left out by hand */
    await clickPiece(pg, "French");
    await clickRow(pg, "Remove the mark"); /* R2: mark removed by hand */
    if (calls.length) R1.push("called before the click: " + calls.length);
    await pg.click(".o01bx [data-s-run]");
    await pg.waitForTimeout(250);
    const wt = await pg.evaluate(() => {
      const r = document.querySelector(".o01bx [data-s-run]");
      return r ? { t: r.textContent.trim(), dis: r.disabled } : null;
    });
    if (!wt || !/Reading your sentence/.test(wt.t)) R1.push("no waiting state: " + JSON.stringify(wt));
    await pg.click(".o01bx [data-s-run]", { force: true, timeout: 1000 }).catch(() => {});
    await pg.keyboard.press("Meta+Enter"); /* a second click and mod Enter while it reads */
    const at = await waitOpen(pg);
    if (at < 0) R1.push("the search did not open");
    await pg.waitForTimeout(600);
    const c = await cur(pg);
    if (c.st !== "one") R1.push("state " + c.st); /* the page of the search */
    if (calls.length !== 1) R1.push("calls " + calls.length);
    if (calls[0] && calls[0].body.sentence !== SENT) R1.push("sentence sent " + JSON.stringify(calls[0].body));
    it = await last(pg);
    if (!it || it.text !== SENT) R1.push("stored text " + (it && it.text));
    if (it) {
      const F = it.fields || {},
        has = (id, side, v) => !!(F[id] && (F[id][side] || []).includes(v));
      if (!has("titles", "inc", "Forward Deployed Engineer"))
        R2.push("titles from the engine missing " + JSON.stringify(F.titles));
      if (has("titles", "inc", "FDE")) R2.push("the box piece FDE kept over the engine");
      if (!has("emp", "exc", "Internship")) R2.push("left-out value of the engine missing " + JSON.stringify(F.emp));
      if (!(F.years && JSON.stringify(F.years.range) === "[5,30]")) R2.push("years range " + JSON.stringify(F.years));
      if (!has("loc", "exc", "Belgium") || has("loc", "inc", "Belgium"))
        R2.push("hand left-out Belgium did not win " + JSON.stringify(F.loc));
      if (has("lang", "inc", "French"))
        R2.push("French kept though its mark was removed by hand " + JSON.stringify(F.lang));
      if (!has("titles", "inc", "Solutions Engineer"))
        R3.push("added value not in the fields " + JSON.stringify(F.titles));
      if (has("lang", "inc", "Dutch") || has("level", "inc", "Senior"))
        R4.push("an unsure value is in the fields " + JSON.stringify([F.lang, F.level]));
      if (!(it.aiRead && Array.isArray(it.aiRead.unsure) && it.aiRead.unsure.length === 2))
        R7.push("reading not kept with the search " + JSON.stringify(it.aiRead));
      const all = JSON.stringify(F) + JSON.stringify(it.include || []) + JSON.stringify((it.aiRead || {}).unsure || []);
      if (/young|under 35/i.test(all)) R5.push("protected trait became a criterion " + all.slice(0, 300));
      if (!has("field", "inc", "Engineering")) R8.push("field of study " + JSON.stringify(F.field));
      const bd = await body(pg, it);
      if (!(bd.criteria.titles || []).includes("Solutions Engineer"))
        R3.push("added value not sent " + JSON.stringify(bd.criteria.titles));
      if ((bd.criteria.languages || []).includes("Dutch") || JSON.stringify(bd).includes("Senior"))
        R4.push("unsure value sent " + JSON.stringify(bd.criteria));
      if (!(bd.criteria.fields.field && bd.criteria.fields.field.inc[0] === "Engineering"))
        R8.push("field of study not sent as it is " + JSON.stringify(bd.criteria.fields.field));
      if (/young|under 35/i.test(JSON.stringify(bd))) R5.push("protected trait sent");
    }
    const B0 = await bar(pg);
    if (!B0) {
      R3.push("no criteria bar");
    } else {
      if (!B0.chips.some(x => /Solutions Engineer/.test(x.t) && x.added))
        R3.push("no tag added on Solutions Engineer " + JSON.stringify(B0.chips));
      if (B0.chips.some(x => /Forward Deployed Engineer/.test(x.t) && x.added)) R3.push("a said value tagged added");
      const du = B0.uns.find(x => /Dutch/.test(x.t)),
        se = B0.uns.find(x => /Senior/.test(x.t));
      if (!du || !se || !du.dashed || !se.dashed) R4.push("dashed chips " + JSON.stringify(B0.uns));
      if (B0.menus) R4.push("a menu open by itself");
      if (B0.chips.some(x => /Dutch|Senior/.test(x.t))) R4.push("unsure value shown as a normal chip");
      const want = "2 suggested values, not searched yet. Never used: age";
      const ev = await pg.evaluate(() =>
        [...document.querySelectorAll("[data-ai-eval] .o01sr-evt")].map(x => x.textContent.trim())
      );
      if (JSON.stringify(ev) !== '["analytical","start date"]') R5.push("to evaluate block " + JSON.stringify(ev));
      if (B0.line !== want) R5.push("line " + JSON.stringify(B0.line) + " want " + JSON.stringify(want));
      if (/young|under 35/i.test(B0.text)) R5.push("protected trait in the bar");
    }
    await shot(pg, "1440-added-unsure-aside");
    /* R4: Keep and Not this, on a click only */
    /* Keep (the chip itself) and Not this (its x) sit on each dashed chip of the Suggested row */
    if (await pg.locator("[data-ai-sug]", { hasText: "Dutch" }).count()) {
      const m = await pg.evaluate(() =>
        [...document.querySelectorAll("[data-ai-sug]")].map(x => [
          !!x.querySelector("[data-ai-keep]"),
          (x.querySelector("[data-ai-not]") || {}).getAttribute
            ? x.querySelector("[data-ai-not]").getAttribute("aria-label")
            : null
        ])
      );
      if (!m.length || !m.every(x => x[0] && x[1] === "Not this")) R4.push("Keep and Not this " + JSON.stringify(m));
      await shot(pg, "1440-unsure-menu");
      await pg.locator("[data-ai-sug]", { hasText: "Dutch" }).locator("[data-ai-keep]").click();
      await pg.waitForTimeout(400);
      await pg.locator("[data-ai-sug]", { hasText: "Senior" }).locator("[data-ai-not]").click();
      await pg.waitForTimeout(400);
      const B1 = await bar(pg),
        i1 = await last(pg);
      if (!B1.chips.some(x => /^Dutch/.test(x.t)) || B1.uns.length)
        R4.push("after Keep and Not this " + JSON.stringify({ chips: B1.chips, uns: B1.uns }));
      if (
        !((i1.fields.lang || {}).inc || []).includes("Dutch") ||
        (i1.fields.level && i1.fields.level.inc.includes("Senior"))
      )
        R4.push("stored after Keep / Not this " + JSON.stringify([i1.fields.lang, i1.fields.level]));
      const bd2 = await body(pg, i1);
      if (!(bd2.criteria.languages || []).includes("Dutch"))
        R4.push("kept value not sent " + JSON.stringify(bd2.criteria.languages));
      if (calls.length !== 1) R4.push("a run started by itself: calls " + calls.length);
      /* R7: a reload shows the same */
      await pg.evaluate(() => window.moonshine.AppStore.flush());
      await pg.waitForTimeout(300);
      const href = (await cur(pg)).href;
      await pg.goto(BASE + href, { waitUntil: "load" });
      await pg.waitForTimeout(1300);
      const B2 = await bar(pg);
      if (
        !B2 ||
        !B2.chips.some(x => /Solutions Engineer/.test(x.t) && x.added) ||
        !B2.chips.some(x => /^Dutch/.test(x.t)) ||
        B2.uns.length ||
        B2.chips.some(x => /Senior/.test(x.t)) ||
        B2.kind !== "aside"
      )
        R7.push("after reload " + JSON.stringify(B2 && { chips: B2.chips, uns: B2.uns, line: B2.line, href }));
    } else R4.push("no Dutch chip to click");
    for (const [n, a] of [
      ["R1", R1],
      ["R2", R2],
      ["R3", R3],
      ["R4", R4],
      ["R5", R5],
      ["R7", R7],
      ["R8", R8]
    ])
      a.length || 0;
  } catch (e) {
    R1.push("drive error " + String(e).slice(0, 200));
  }
  /* R7 also: a reload of the unkept reading keeps its dashed chips (second search, nothing kept) */
  const A2 = await page();
  try {
    const { pg } = A2;
    await openSearch(pg, scope("a2"));
    await setText(pg, SENT);
    await pg.click(".o01bx [data-s-run]");
    if ((await waitOpen(pg)) < 0) R7.push("2: did not open");
    await pg.waitForTimeout(700);
    await pg.evaluate(() => window.moonshine.AppStore.flush());
    const href = (await cur(pg)).href;
    await pg.goto(BASE + href, { waitUntil: "load" });
    await pg.waitForTimeout(1300);
    const B = await bar(pg);
    if (!B || B.uns.length !== 2 || !B.uns.every(x => x.dashed) || B.kind !== "aside")
      R7.push("2: after reload " + JSON.stringify(B && { uns: B.uns, line: B.line }));
    await pg.setViewportSize({ width: 1280, height: 720 });
    await pg.waitForTimeout(400);
    await shot(pg, "1280-added-unsure-aside");
    const ly = await layout(pg);
    if (ly.leftEdge.length || ly.pageScroll) R7.push("2: layout 1280 " + JSON.stringify(ly));
  } catch (e) {
    R7.push("2: " + String(e).slice(0, 200));
  }
  line(
    !R1.length && !A.errs.length,
    "R1 one call on the click of Run search, a waiting state, none while typing, none twice; the search opens",
    [...R1, ...A.errs].join(" | ")
  );
  line(
    !R2.length,
    "R2 the engine's answer is the criteria (included, left out, range); a piece changed by hand wins for its words",
    R2.join(" | ")
  );
  line(!R3.length, "R3 an added value shows with the tag added and is searched", R3.join(" | "));
  line(
    !R4.length,
    "R4 an unsure value is a dashed chip, not searched; Keep and Not this on a click; nothing opens or runs by itself",
    R4.join(" | ")
  );
  line(
    !R5.length,
    "R5 set_aside is one quiet line; a protected trait is never a chip, a keyword or a criterion",
    R5.join(" | ")
  );

  await r6("off");
  await r6("fail");
  await never;
  line(
    !R6.length,
    "R6 available false, a failed route or no answer in 16 s: the box's pieces are stored and one quiet line, no popup",
    R6.join(" | ")
  );
  line(
    !R7.length,
    "R7 the reading is kept with the search: a reload shows the same tags, chips, kept and removed values and line",
    R7.join(" | ")
  );
  line(!R8.length, "R8 a field of study from the engine is stored and sent as it is", R8.join(" | "));

  /* ---- R4b: an unsure value on the exclude side (emp) is a suggestion: not sent until kept, sent after Keep ---- */
  const R4b = [];
  {
    const P = await page({ delay: 200 });
    try {
      const { pg } = P;
      pg.__ans = T1([
        { field: "emp", include: [], exclude: [V("Contract", "no freelancers", "said", false)], range: null }
      ]);
      await openSearch(pg, scope("r4b"));
      await setText(pg, "FDE in Belgium, no freelancers");
      await pg.click(".o01bx [data-s-run]");
      await waitOpen(pg);
      await pg.waitForTimeout(700);
      let i = await last(pg),
        bd = await body(pg, i);
      if (i.fields.emp || bd.criteria.fields.emp)
        R4b.push("sent before Keep " + JSON.stringify(bd.criteria.fields.emp));
      const B = await bar(pg);
      if (!B.uns.some(x => /Contract/.test(x.t) && x.dashed)) R4b.push("no dashed Contract " + JSON.stringify(B.uns));
      if (!/^1 suggested value, not searched yet/.test(B.line || "")) R4b.push("count line " + JSON.stringify(B.line));
      await pg.locator("[data-ai-sug]", { hasText: "Contract" }).locator("[data-ai-keep]").click();
      await pg.waitForTimeout(400); /* Keep on the dashed chip */
      i = await last(pg);
      bd = await body(pg, i);
      if (!(bd.criteria.fields.emp && bd.criteria.fields.emp.exc.includes("Contract")))
        R4b.push("not sent after Keep " + JSON.stringify(bd.criteria.fields));
    } catch (e) {
      R4b.push(String(e).slice(0, 200));
    }
    await P.pg.close();
  }
  line(
    !R4b.length,
    "R4b an unsure value in emp exclude is not sent until kept, and is sent after Keep; the line counts the waiting suggestions",
    R4b.join(" | ")
  );
  /* ---- R2b: a field the engine did not answer keeps the box's piece, unless the engine set those words aside or used them elsewhere ---- */
  const R2b = [];
  for (const [k, sent, ans, test] of [
    [
      "a",
      "FDE in Belgium with 5 years",
      T1([]),
      F => (!F.loc && !F.years) || "a box piece kept for a field the engine left out " + JSON.stringify(F)
    ],
    [
      "b",
      "FDE in Belgium under 30",
      { ...T1([]), set_aside: [{ words: "under 30", kind: "protected_trait", label: "age" }] },
      F => !F.years || "years kept " + JSON.stringify(F)
    ],
    [
      "c",
      "FDE, no freelances",
      T1([{ field: "emp", include: [], exclude: [V("Contract", "no freelances")], range: null }]),
      F => (!F.key && ((F.emp || {}).exc || []).includes("Contract")) || "keyword came back " + JSON.stringify(F)
    ]
  ]) {
    const P = await page({ delay: 200 });
    try {
      const { pg } = P;
      pg.__ans = ans;
      await openSearch(pg, scope("r2b" + k));
      await setText(pg, sent);
      const marks = await pg.evaluate(() => [...document.querySelectorAll(".o01hl .o01sl-pk")].map(x => x.dataset.k));
      await pg.click(".o01bx [data-s-run]");
      await waitOpen(pg);
      await pg.waitForTimeout(600);
      const r = test((await last(pg)).fields || {});
      if (r !== true) R2b.push(k + ": " + r + " marks " + JSON.stringify(marks));
    } catch (e) {
      R2b.push(k + ": " + String(e).slice(0, 200));
    }
    await P.pg.close();
  }
  line(
    !R2b.length,
    "F1b the engine's reading is the search: (a) titles only gives no place and no years from the box; (b) words set aside: no years; (c) words used in emp exclude: no keyword",
    R2b.join(" | ")
  );
  /* ---- R10: the sentence service gets a fresh question after a replaced or changed sentence; a text that only grows keeps its session ---- */
  const R10 = {};
  const S1 = "Contract manager in Belgium with 5 years",
    S2 = "FDE in Brussels speaking Dutch";
  const lastFor = (ac, t) => [...ac].reverse().find(x => x.text && t.startsWith(x.text) && x.text.length > 3);
  const fresh = x => !!x && Array.isArray(x.identified) && x.identified.length === 0 && !("session" in x);
  {
    const P = await page();
    const bad = [];
    try {
      const { pg, ac } = P;
      await openSearch(pg, scope("r10a"));
      await setText(pg, S1);
      await pg.waitForTimeout(500);
      const n0 = ac.length;
      await pg.fill("[data-s-q]", S2);
      await pg.locator("[data-s-q]").dispatchEvent("input");
      await pg.waitForTimeout(1500);
      const x = ac.slice(n0).find(y => y.text && S2.startsWith(y.text));
      if (!fresh(x)) bad.push("request for sentence two " + JSON.stringify(x));
    } catch (e) {
      bad.push(String(e).slice(0, 200));
    }
    R10.a = bad;
    await P.pg.close();
  }
  {
    const P = await page();
    const bad = [];
    try {
      const { pg, ac } = P;
      await openSearch(pg, scope("r10b"));
      await pg.evaluate(t => {
        const r = window.moonshine.AppStore.get("ui.search", {}, 1);
        r.q = t;
        window.moonshine.AppStore.save("ui.search");
        return window.moonshine.AppStore.flush();
      }, S1);
      pg.__acDelay = 1500;
      await pg.goto(`${BASE}?view=o01-search&store=${scope("r10b")}&nopdl=1&chrome=0`, { waitUntil: "load" });
      await pg.waitForTimeout(300);
      await pg.fill("[data-s-q]", S2);
      await pg.locator("[data-s-q]").dispatchEvent("input");
      await pg.waitForTimeout(4000);
      const one = ac.find(y => y.text === S1),
        x = ac.find(y => y.text && S2.startsWith(y.text));
      if (!one) bad.push("stored sentence not asked " + JSON.stringify(ac.map(y => y.text)));
      if (!fresh(x)) bad.push("request for sentence two " + JSON.stringify(x));
    } catch (e) {
      bad.push(String(e).slice(0, 200));
    }
    R10.b = bad;
    await P.pg.close();
  }
  {
    const P = await page();
    const bad = [];
    try {
      const { pg, ac } = P;
      await openSearch(pg, scope("r10c"));
      await setText(pg, S1);
      await pg.waitForTimeout(500);
      const n0 = ac.length;
      await pg.fill("[data-s-q]", S1 + " and French");
      await pg.locator("[data-s-q]").dispatchEvent("input");
      await pg.waitForTimeout(1500);
      const x = ac.slice(n0)[0];
      if (
        !x ||
        !Array.isArray(x.identified) ||
        !x.identified.length ||
        x.session !== "00000000-0000-4000-8000-000000000001"
      )
        bad.push("growing text " + JSON.stringify(x));
    } catch (e) {
      bad.push(String(e).slice(0, 200));
    }
    R10.c = bad;
    await P.pg.close();
  }
  {
    const P = await page();
    const bad = [];
    try {
      const { pg, ac } = P;
      await openSearch(pg, scope("r10d"));
      await setText(pg, S1);
      await pg.waitForTimeout(400);
      await clickPiece(pg, "Belgium");
      await clickRow(pg, "Leave out");
      const n0 = ac.length,
        S1b = S1.replace(" with ", " having ");
      await pg.fill("[data-s-q]", S1b);
      await pg.locator("[data-s-q]").dispatchEvent("input");
      await pg.waitForTimeout(1600);
      const x = ac.slice(n0).find(y => y.text && S1b.startsWith(y.text));
      if (!fresh(x)) bad.push("request after a middle change " + JSON.stringify(x));
      const ex = await pg.evaluate(() => {
        const m = [...document.querySelectorAll(".o01hl .o01sl-pk")].find(
          y => y.textContent.replace(/​/g, "").trim() === "Belgium"
        );
        return m ? m.classList.contains("is-excl") : null;
      });
      if (ex !== true) bad.push("Belgium not left out any more: " + ex);
    } catch (e) {
      bad.push(String(e).slice(0, 200));
    }
    R10.d = bad;
    await P.pg.close();
  }
  for (const [k, t] of [
    ["a", "a whole sentence replaced in one input: the next question has identified [] and no session"],
    ["b", "a stored sentence, then sentence two before its answer: sentence two is asked afresh"],
    ["c", "a text that only grows keeps the identified list and the session"],
    ["d", "a word changed in the middle: a fresh question, and a left-out piece stays left out"]
  ])
    line(!R10[k].length, "R10" + k + " " + t, R10[k].join(" | "));
}
if (PART === 2) {
  const OWN = JSON.parse(
    fs.readFileSync(path.join(HERE, "fixtures/owner-sentence.json"), "utf8")
  ); /* an invented sentence and its answers */
  const OSAY = OWN.sentence_service_last_answer.fields.map(x => [x.text, x.type]);
  const F = { 1: [], 2: [], 3: [], 4: [], 5: [] };
  {
    const P = await page({ delay: 300 });
    try {
      const { pg, errs } = P;
      pg.__say = OSAY;
      pg.__ans = OWN.engine_answer;
      const sc = scope("own");
      await openSearch(pg, sc);
      await setText(pg, OWN.sentence);
      const mk = await pg.evaluate(() =>
        [...document.querySelectorAll(".o01hl .o01sl-pk")].map(
          x => x.dataset.k + ":" + x.textContent.replace(/​/g, "").trim()
        )
      );
      if (!mk.includes("degree:Studied"))
        F[1].push("the box did not mark Studied as a degree (fixture) " + JSON.stringify(mk));
      await pg.click(".o01bx [data-s-run]");
      if ((await waitOpen(pg)) < 0) F[1].push("did not open");
      await pg.waitForTimeout(700);
      const it = await last(pg),
        Fd = it.fields || {};
      if (Fd.degree || /studied/i.test(JSON.stringify(Fd)))
        F[1].push("degree Studied stored " + JSON.stringify(Fd.degree));
      if (
        !((Fd.loc || {}).inc || []).includes("France") ||
        JSON.stringify((Fd.years || {}).range) !== "[1,5]" ||
        !((Fd.field || {}).inc || []).includes("Engineering")
      )
        F[1].push("engine values missing " + JSON.stringify(Fd));
      if (JSON.stringify((Fd.titles || {}).inc) !== '["Consultant"]') F[2].push("titles " + JSON.stringify(Fd.titles));
      const B = await bar(pg);
      if (B && B.chips.filter(x => /^Consultant/.test(x.t)).length !== 1)
        F[2].push("Consultant shown " + JSON.stringify(B.chips));
      /* F3: the block, its chip and its action; no plain "No field for" line */
      const ev = await pg.evaluate(() => {
        const b = document.querySelector("[data-ai-eval]"),
          cb = document.querySelector("[data-crit-open]");
        return b
          ? {
              h: b.querySelector("[data-ai-evt]") ? b.querySelector("[data-ai-evt]").textContent.trim() : "",
              chips: [...b.querySelectorAll(".o01sr-evc")].map(c => ({
                t: c.querySelector(".o01sr-evt").textContent.trim(),
                a: (c.querySelector("[data-ai-addcrit]") || {}).textContent,
                dashed: getComputedStyle(c).outlineStyle === "dashed",
                solid:
                  getComputedStyle(c).borderTopStyle === "solid" &&
                  getComputedStyle(c).borderLeftWidth === getComputedStyle(c).borderTopWidth
              })),
              card: b.classList.contains("card"),
              under: !!cb && cb.contains(b) && !!b.closest(".o01sr-crl-notes"),
              /* in the notes under the opened criteria */ line:
                (document.querySelector("[data-ai-line]") || {}).textContent || ""
            }
          : null;
      });
      if (
        !ev ||
        ev.h !== "To evaluate, not searched" ||
        !ev.under ||
        ev.chips.length !== 1 ||
        ev.chips[0].t !== "top of class" ||
        !/Add as criterion/.test(ev.chips[0].a || "") ||
        ev.chips[0].dashed ||
        !ev.chips[0].solid ||
        !ev.card ||
        /No field for/.test(ev.line)
      )
        F[3].push("block " + JSON.stringify(ev));
      await shot(pg, "r3-1440-confirm-own-sentence");
      /* F4: the panel's pencil and Add, and its lines as links */
      /* the need's criteria open beside the list ("Assessment criteria of the need" when scored, "Set the criteria" when not): each line with a pencil to the Criteria screen, "Add a criterion" */
      await pg.click("[data-sr-setcrit]");
      await pg.waitForTimeout(500);
      const pn = await pg.evaluate(() => {
        const a = document.querySelector("[data-crit-panel]");
        if (!a) return null;
        const rows = a.querySelectorAll("[data-cp-row]"),
          links = a.querySelectorAll('[data-cp-row] a[data-go="o01-criteria"]'),
          d = a.querySelector('.o01sr-cpa[data-go="o01-criteria"]');
        return {
          edit: links[0] && links[0].dataset.tip,
          add: d && d.textContent.trim(),
          links: links.length,
          rows: rows.length
        };
      });
      if (
        !pn ||
        pn.edit !== "Change it on the Criteria screen" ||
        pn.add !== "Add a criterion" ||
        !pn.links ||
        pn.links !== pn.rows
      )
        F[4].push("panel " + JSON.stringify(pn));
      if (!F[3].length) {
        const arg0 = await pg.evaluate(
          () =>
            [...document.querySelectorAll("[data-ai-addcrit]")].map(x => x.dataset.arg).join(" ; ") +
            " @" +
            location.search
        );
        pg.__arg0 = arg0;
        await pg.locator("[data-ai-addcrit]").first().click();
        await pg.waitForTimeout(1200);
        const cr = await pg.evaluate(() => {
          const t = document.querySelector("[data-rb-text]");
          return {
            view: new URLSearchParams(location.search).get("view"),
            text: t ? t.value : null,
            focus: !!t && document.activeElement === t,
            back: document.querySelectorAll("[data-cr-back]").length
          };
        });
        if (
          cr.view !== "o01-criteria" ||
          cr.text !== "top of his class in engineering" ||
          !cr.focus ||
          !cr.back ||
          pg.__otherAI
        )
          F[3].push("criteria screen " + JSON.stringify({ ...cr, otherAI: pg.__otherAI || 0 }));
        await shot(pg, "r3-1440-criteria-prefilled");
        if (cr.back) {
          await pg.locator("[data-rb-win] [data-cr-back]").first().click();
          await pg.waitForTimeout(1300);
          const c = await cur(pg),
            h = await pg.evaluate(() => (document.querySelector(".o01sr-sh1 h1") || {}).textContent);
          if (!/v-o01-searches/.test(c.scr) || h !== OWN.sentence)
            F[3].push("back to the search " + JSON.stringify({ c, h, from: pg.__arg0 }));
        }
      }
      if (!F[4].length) {
        if (!(await pg.locator("[data-crit-panel]").count())) {
          await pg.click("[data-sr-setcrit]");
          await pg.waitForTimeout(500);
        }
        await pg.locator('[data-crit-panel] [data-cp-row] a[data-go="o01-criteria"]').first().click();
        await pg.waitForTimeout(1200);
        const cr = await pg.evaluate(() => ({
          view: new URLSearchParams(location.search).get("view"),
          back: document.querySelectorAll("[data-cr-back]").length,
          win: document.querySelectorAll("[data-rb-win]").length
        }));
        if (cr.view !== "o01-criteria" || !cr.back || cr.win) F[4].push("pencil " + JSON.stringify(cr));
        if (cr.back) {
          await pg.locator("[data-cr-back]").first().click();
          await pg.waitForTimeout(1300);
          const h = await pg.evaluate(() => (document.querySelector(".o01sr-sh1 h1") || {}).textContent);
          if (h !== OWN.sentence) F[4].push("back " + h);
        }
      }
      /* F5: named by its sentence everywhere; newest first; "latest"; a sentence search stored before this change named the same way */
      const hd = await pg.evaluate(() => ({
        h1: (document.querySelector(".o01sr-sh1 h1") || {}).textContent,
        t: (document.querySelector(".o01sr-sh1 h1") || {}).title,
        from: !!document.querySelector(".o01sr-sh1 [data-sr-from]"),
        crumb: [...document.querySelectorAll(".o01sr-crn")].map(x => x.textContent).pop()
      }));
      if (hd.h1 !== OWN.sentence || hd.t !== OWN.sentence || !hd.from) F[5].push("header " + JSON.stringify(hd));
      if (hd.crumb !== OWN.sentence) F[5].push("crumb " + JSON.stringify(hd.crumb));
      await pg.evaluate(() => {
        const X = window.moonshine.O01X;
        X.searches.push({
          name: "From a sentence, LinkedIn",
          src: "LinkedIn",
          ic: "search",
          sched: "Once, 1 December",
          found: 0,
          fresh: 0,
          state: "Running",
          text: "Older sentence, a planner in Ghent",
          way: "sentence",
          need: X.ui.open || 0,
          at: "2026-12-01T09:00:00.000Z",
          fields: { titles: { inc: ["Planner"], exc: [], range: null } }
        });
        X.save("searches");
        return window.moonshine.AppStore.flush();
      });
      await pg.goto(`${BASE}?view=o01-searches&store=${sc}&nopdl=1&chrome=0`, { waitUntil: "load" });
      await pg.waitForTimeout(1300);
      const rows = await pg.evaluate(() =>
        [...document.querySelectorAll(".o01sr-row")].map(r => ({
          n: (r.querySelector(".o01sr-nm b") || {}).textContent,
          t: (r.querySelector(".o01sr-nm b") || {}).title,
          latest: !!r.querySelector("[data-sr-latest]"),
          sm: (r.querySelector(".o01sr-nm small") || {}).textContent
        }))
      );
      const iO = rows.findIndex(r => r.n === OWN.sentence),
        iP = rows.findIndex(r => r.n === "Older sentence, a planner in Ghent");
      if (
        iO !== 0 ||
        iP < 0 ||
        iP < iO ||
        !rows[iO].latest ||
        rows.filter(r => r.latest).length !== 1 ||
        rows[iO].t !== OWN.sentence ||
        !/^From a sentence/.test(rows[iO].sm || "")
      )
        F[5].push(
          "list " + JSON.stringify(rows.map(r => [r.n && r.n.slice(0, 30), r.latest, (r.sm || "").slice(0, 20)]))
        );
      await shot(pg, "r3-1440-list");
      const ly = await layout(pg);
      if (ly.leftEdge.length || ly.pageScroll) F[5].push("layout list " + JSON.stringify(ly));
      await pg.goto(`${BASE}?view=o01-search&store=${sc}&nopdl=1&chrome=0`, { waitUntil: "load" });
      await pg.waitForTimeout(1000);
      const card = await pg.evaluate(() => [...document.querySelectorAll("[data-s-sname]")].map(b => b.textContent));
      if (!card.includes(OWN.sentence) || !card.includes("Older sentence, a planner in Ghent"))
        F[5].push("New search card " + JSON.stringify(card));
      if (errs.length) F[1].push("page errors " + errs.join(" ; "));
      await pg.setViewportSize({ width: 1280, height: 720 });
      await pg.goto(
        `${BASE}?view=o01-searches&store=${sc}&nopdl=1&chrome=0&state=confirm&s=${it ? (await pg.evaluate(() => window.moonshine.O01X.searches.length)) - 2 : 0}`,
        { waitUntil: "load" }
      );
      await pg.waitForTimeout(1300);
      await shot(pg, "r3-1280-confirm-own-sentence");
      const ly2 = await layout(pg);
      if (ly2.leftEdge.length || ly2.pageScroll) F[3].push("layout 1280 " + JSON.stringify(ly2));
    } catch (e) {
      F[1].push(String(e).slice(0, 240));
    }
    await P.pg.close();
  }
  line(
    !F[1].length,
    "F1 the owner's sentence: the engine's reading is the search, no degree \"Studied\" from the box",
    F[1].join(" | ")
  );
  {
    const P = await page({ delay: 200 });
    try {
      const { pg } = P;
      pg.__ans = T1([]);
      pg.__ans.criteria[0].include = [V("consultant", "FDE", "added"), V("Consultant", "FDE")];
      await openSearch(pg, scope("f2"));
      await setText(pg, "FDE in Belgium");
      await pg.click(".o01bx [data-s-run]");
      await waitOpen(pg);
      await pg.waitForTimeout(600);
      const i = await last(pg),
        B = await bar(pg);
      if (JSON.stringify(i.fields.titles.inc) !== '["Consultant"]')
        F[2].push("added first, then said: " + JSON.stringify(i.fields.titles));
      if (B.chips.some(x => x.added)) F[2].push("the said value tagged added");
    } catch (e) {
      F[2].push(String(e).slice(0, 200));
    }
    await P.pg.close();
  }
  line(!F[2].length, "F2 one value once per field, whatever its letter case; the said one kept", F[2].join(" | "));
  line(
    !F[3].length,
    'F3 to evaluate: a card under the criteria card (drawing 14), light-blue chips with a full border, not dashed, "Add as criterion" opens Write criteria with AI filled with the words, nothing sent, Back to the search',
    F[3].join(" | ")
  );
  line(
    !F[4].length,
    'F4 the criteria panel: pencil "Edit criteria", "+ Add", each line a link to the Criteria screen, Back to the search',
    F[4].join(" | ")
  );
  line(
    !F[5].length,
    'F5 a sentence search is named by its sentence everywhere, newest first, "latest" tag, an older stored one named the same',
    F[5].join(" | ")
  );

  /* ---- F6: job titles and companies as current, past, or current or past ---- */
  const F6 = { a: [], b: [], c: [], d: [], e: [] };
  const lbl = async (pg, id) => {
    await openCrit(pg);
    return pg.evaluate(id => {
      const b = document.querySelector(`[data-sr-when="${id}"]`);
      return b ? b.textContent.trim() : null;
    }, id);
  };
  const tw = async pg => {
    const bd = await pg.evaluate(() => window.moonshine.O01PDL.selBody());
    return bd && bd.criteria.fields.titles ? bd.criteria.fields.titles.when : "NOTITLES";
  };
  const pick = async (pg, id, v) => {
    await pg.click(`[data-sr-when="${id}"]`);
    await pg.waitForTimeout(250);
    await pg.click(`[data-sr-whenv="${v}"]`);
    await pg.waitForTimeout(350);
  };
  {
    const P = await page({ delay: 200 });
    try {
      const { pg } = P;
      pg.__say = OSAY;
      pg.__ans = OWN.engine_answer;
      const sc = scope("f6");
      await openSearch(pg, sc);
      await setText(pg, OWN.sentence);
      await pg.click(".o01bx [data-s-run]");
      await waitOpen(pg);
      await pg.waitForTimeout(700);
      const l0 = await lbl(pg, "titles");
      if (l0 !== "current" || (await tw(pg)) !== undefined) F6.b.push("start " + JSON.stringify([l0, await tw(pg)]));
      await pick(pg, "titles", "any");
      const w1 = await tw(pg),
        l1 = await lbl(pg, "titles");
      if (w1 !== "any" || l1 !== "current or past") F6.a.push("Current or past: " + JSON.stringify([w1, l1]));
      await shot(pg, "r3-1440-when-picked");
      await pick(pg, "titles", "current");
      const w2 = await tw(pg);
      if (w2 !== undefined) F6.b.push("Current sends " + JSON.stringify(w2));
      await pick(pg, "titles", "past");
      await pg.evaluate(() => window.moonshine.AppStore.flush());
      const href = (await cur(pg)).href;
      await pg.goto(BASE + href, { waitUntil: "load" });
      await pg.waitForTimeout(1300);
      const l3 = await lbl(pg, "titles"),
        w3 = await tw(pg),
        st = (await last(pg)).when;
      if (l3 !== "past" || w3 !== "past" || !st || st.titles !== "past")
        F6.c.push("after reload " + JSON.stringify([l3, w3, st]));
      await pg.click('[data-sr-when="titles"]');
      await pg.waitForTimeout(250);
      await shot(pg, "r3-1440-when-menu");
      const ly = await layout(pg);
      if (ly.leftEdge.length || ly.pageScroll) F6.a.push("layout " + JSON.stringify(ly));
    } catch (e) {
      F6.a.push(String(e).slice(0, 200));
    }
    await P.pg.close();
  }
  {
    const P = await page({ delay: 200 });
    try {
      const { pg } = P;
      const a = T1([]);
      a.criteria[0].when = "any";
      pg.__ans = a;
      await openSearch(pg, scope("f6d"));
      await setText(pg, "FDE in Belgium, now or before");
      await pg.click(".o01bx [data-s-run]");
      await waitOpen(pg);
      await pg.waitForTimeout(700);
      const l = await lbl(pg, "titles"),
        w = await tw(pg);
      if (l !== "current or past" || w !== "any") F6.d.push("engine when any: " + JSON.stringify([l, w]));
    } catch (e) {
      F6.d.push(String(e).slice(0, 200));
    }
    await P.pg.close();
  }
  /* a widen keeps it: the sample search, nostore=1, the people search answered inside the page (as drive-search-widen.mjs) */
  {
    const pg = await b.newPage({ viewport: { width: 1440, height: 900 } });
    const asks = [];
    try {
      pg.setDefaultTimeout(6000);
      await pg.route(
        u => /^\/api\/v3\/people-search(\/|$)/.test(new URL(u).pathname),
        r => r.abort()
      );
      await pg.addInitScript(() => {
        window.__appPdlFake = true;
      });
      await pg.route(
        u => !/^(localhost|127\.0\.0\.1)$/.test(new URL(u).hostname),
        r => r.abort()
      );
      const Pp = (id, name) => ({
        id,
        name,
        title: "Buyer",
        company: "Veldmark Foods",
        companyWebsite: "veldmark.test",
        location: "Ghent, Belgium",
        linkedin: "linkedin.com/in/" + id,
        years: 6,
        industry: "food and beverages",
        seniority: "senior",
        skills: ["Negotiation"],
        languages: ["French"],
        experience: [{ title: "Buyer", company: "Veldmark Foods", from: "2019", to: "", summary: "Invented role." }],
        education: [],
        place: { locality: "Ghent", region: "Flanders", country: "Belgium" }
      });
      const FIRST = [1, 2, 3, 4, 5].map(i => Pp("inv-w" + i, "Invented Person " + i));
      await pg.route(
        u => /^\/api\/v3\/people-search(\/run)?$/.test(new URL(u).pathname),
        async r => {
          let bd = {};
          try {
            bd = JSON.parse(r.request().postData() || "{}");
          } catch (e) {}
          asks.push(bd);
          await new Promise(z => setTimeout(z, 300));
          r.fulfill({
            status: 200,
            contentType: "application/json",
            body: JSON.stringify({
              source: "people-data-labs",
              live: true,
              cap: 5,
              people: [Pp("inv-x1", "Invented Widen One")],
              total: 9,
              notSearched: [],
              widenSupported: true,
              widen: bd.widen || {}
            })
          });
        }
      );
      await pg.route(
        u => new URL(u).pathname.startsWith("/api/v3/ai/"),
        r => r.fulfill({ status: 200, contentType: "application/json", body: '{"available":false}' })
      );
      await pg.goto(BASE + "?view=o01-searches&chrome=0&nostore=1&state=confirm", { waitUntil: "load" });
      await pg.waitForTimeout(1000);
      await pick(pg, "titles", "any");
      await pg.click("[data-c-run]");
      await pg.waitForTimeout(600);
      await pg.evaluate(
        f =>
          window.moonshine.O01PDL.apply({
            source: "people-data-labs",
            live: true,
            total: 12,
            cap: 5,
            widenSupported: true,
            people: f
          }),
        FIRST
      );
      await pg.waitForTimeout(800);
      const n0 = asks.length;
      await pg.locator("[data-wd-w]").first().click();
      await pg.waitForTimeout(1500);
      const wa = asks.slice(n0).find(x => x.widen);
      if (!wa || !wa.criteria || !wa.criteria.fields.titles || wa.criteria.fields.titles.when !== "any")
        F6.e.push("widen request " + JSON.stringify(wa && wa.criteria && wa.criteria.fields.titles));
    } catch (e) {
      F6.e.push(String(e).slice(0, 200));
    }
    await pg.close();
  }
  line(
    !F6.a.length,
    'F6a a pick of Current or past shows "current or past" and puts when: any on titles in the request',
    F6.a.join(" | ")
  );
  line(!F6.b.length, "F6b Current (and the default) sends no when", F6.b.join(" | "));
  line(!F6.c.length, "F6c the pick is stored with the search and survives a reload", F6.c.join(" | "));
  line(!F6.d.length, 'F6d an engine answer with when any shows "current or past" and sends it', F6.d.join(" | "));
  line(!F6.e.length, "F6e a widen keeps the pick", F6.e.join(" | "));

  /* ---- F7: a people search that did not run says so (server message, nobody found), kept with the run; no answer is not "did not run" ---- */
  const F7 = {
    a: [],
    b: [],
    c: [],
    d: [],
    e: [],
    f: [],
    g: [],
    h: [],
    i: [],
    k: [],
    n: [],
    o: [],
    q: [],
    s: [],
    v: [],
    w: [],
    ch: []
  };
  /* the line of a run with no answer before its deadline (screen-searches.js RUN_STILL, data-pdl-miss "still"), with "Start a new search" */
  const STILL =
    "No answer from the server yet: this search may still be running. Open it again later to see its people.";
  const still = m => !!m && m.t === "still" && m.text.startsWith(STILL);
  const PIN = (id, name) => ({
    id,
    name,
    title: "Buyer",
    company: "Veldmark Foods",
    companyWebsite: "veldmark.test",
    location: "Ghent, Belgium",
    linkedin: "linkedin.com/in/" + id,
    years: 6,
    industry: "food and beverages",
    seniority: "senior",
    skills: ["Negotiation"],
    languages: ["French"],
    experience: [{ title: "Buyer", company: "Veldmark Foods", from: "2019", to: "", summary: "Invented role." }],
    education: [],
    place: { locality: "Ghent", region: "Flanders", country: "Belgium" }
  });
  const missOf = pg =>
    pg.evaluate(() => {
      const m = document.querySelector("[data-pdl-miss]");
      return m ? { t: m.dataset.pdlMiss, text: m.textContent.trim() } : null;
    });
  const ROWS = "#view [data-t-row], #view .o01tb.ppl .o01row, #view [data-sr-person]";
  const peopleCard = pg =>
    pg.evaluate(
      R => ({
        rows: document.querySelectorAll(R).length,
        smp: document.querySelectorAll(".o01sr-res .o01sr-smp").length,
        ev: /evaluated/.test((document.querySelector(".o01sr-res .o01sr-meta") || {}).textContent || "")
      }),
      ROWS
    );
  async function f7page(k, mode, o = {}) {
    const P = await page({ delay: 200 });
    const pg = P.pg;
    pg.__pdl = mode;
    P.asks = [];
    P.at = [];
    P.gets = 0;
    P.runIds = [];
    P.cut = [];
    pg.on("requestfailed", q => {
      if (/\/api\/v3\/people-search\/run/.test(q.url())) P.cut.push(Date.now());
    });
    await pg.addInitScript(req => {
      window.__appPdlAsk = true;
      const st = window.setTimeout;
      window.setTimeout = (f, d, ...a) => st(f, d === 25000 ? req : d === 300000 ? 12000 : d, ...a);
    }, o.req || 1500); /* the 25 s limit and the 5 minutes of asks with no answer, shortened */
    await pg.route(
      u => /^\/api\/v3\/people-search(\/run)?$/.test(new URL(u).pathname),
      async r => {
        P.asks.push(
          (() => {
            try {
              return (r.request().postDataJSON() || {}).key || 1;
            } catch (e) {
              return 1;
            }
          })()
        );
        P.at.push(Date.now());
        const m = pg.__pdl;
        if (m === "never") return;
        if (m === "bad")
          return r
            .fulfill({ status: 200, contentType: "application/json", body: '{"runId": "run-fake-cut' })
            .catch(() => {}); /* a 200 cut off */
        if (m === "e504") {
          const res = await r.fetch().catch(() => null),
            j = res && res.ok() ? await res.json().catch(() => null) : null;
          if (j && j.runId) P.runIds.push(j.runId); /* every ask reaches the app's own run route */
          return P.open && res
            ? r.fulfill({ response: res }).catch(() => {})
            : r.fulfill({ status: 504, contentType: "text/plain", body: "" }).catch(() => {});
        } /* a gateway's 504 until Run now */
        if ((m === "slow" || m === "hang") && P.asks.length > 1) return; /* the run's next request: no answer */
        await new Promise(z => setTimeout(z, 200));
        if (m === "wait")
          return r
            .fulfill({
              status: 200,
              contentType: "application/json",
              body: JSON.stringify(
                P.asks.length === 1 /* the people search asked to wait, then the same page is read */
                  ? {
                      runId: "run-fake-wait",
                      status: "running",
                      waiting: true,
                      retryAt: new Date(Date.now() + 4000).toISOString(),
                      at: "a1",
                      progress: { taken: 1, total: null, done: false, pages: 1 },
                      people: [PIN("inv-f1", "Invented Person One")],
                      from: 0
                    }
                  : {
                      runId: "run-fake-wait",
                      status: "done",
                      at: "a2",
                      progress: { taken: 2, total: 2, done: true, pages: 2 },
                      people: [PIN("inv-f2", "Invented Person Two")],
                      from: 1
                    }
              )
            })
            .catch(() => {});
        if (m === "slow" || m === "hang")
          return r
            .fulfill({
              status: 200,
              contentType: "application/json",
              body: JSON.stringify({
                runId: "run-fake-slow",
                status: "running",
                at: "s1",
                progress: { taken: 1, total: null, done: false, pages: 1 },
                people: [PIN("inv-f1", "Invented Person One")],
                from: 0
              })
            })
            .catch(() => {});
        if (m === "400")
          return r
            .fulfill({
              status: 400,
              contentType: "application/json",
              body: JSON.stringify({ error: { code: "invalid", message: "A job title is required." } })
            })
            .catch(() => {});
        r.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify(
            runShape(r.request().url(), {
              source: "people-data-labs",
              live: true,
              cap: 5,
              total: m === "zero" ? 0 : 40,
              people:
                m === "zero"
                  ? []
                  : m === "three"
                    ? [
                        PIN("inv-f1", "Invented Person One"),
                        PIN("inv-f2", "Invented Person Two"),
                        PIN("inv-f3", "Invented Person Three")
                      ]
                    : [PIN("inv-f1", "Invented Person One"), PIN("inv-f2", "Invented Person Two")],
              notSearched: []
            })
          )
        }).catch(() => {});
      }
    );
    if (mode === "slow" || mode === "hang")
      await pg.route(
        u => /^\/api\/v3\/people-search\/run\/run-fake-slow$/.test(new URL(u).pathname),
        r => {
          P.gets += 1;
          const done = P.gets > 1;
          if (mode === "hang")
            return; /* a read that never answers */ /* the run, read by its id: not written again once, then written by the late request */
          return r
            .fulfill({
              status: 200,
              contentType: "application/json",
              body: JSON.stringify(
                done
                  ? {
                      runId: "run-fake-slow",
                      status: "done",
                      at: "s2",
                      progress: { taken: 2, total: 2, done: true, pages: 2 },
                      people: [PIN("inv-f2", "Invented Person Two")],
                      from: 1
                    }
                  : {
                      runId: "run-fake-slow",
                      status: "running",
                      at: "s1",
                      progress: { taken: 1, total: null, done: false, pages: 1 },
                      people: [],
                      from: 1
                    }
              )
            })
            .catch(() => {});
        }
      );
    pg.__ans = T1([]);
    await openSearch(pg, scope("f7" + k));
    await setText(pg, "FDE in Belgium");
    await pg.click(".o01bx [data-s-run]");
    await waitOpen(pg); /* Run the search runs it */
    const t0 = Date.now();
    while (Date.now() - t0 < (o.max || 15000) && !(await missOf(pg)) && !(o.done && (await o.done(P))))
      await pg.waitForTimeout(300);
    await pg.waitForTimeout(400);
    return P;
  } /* the line shows once the run has read its rows */
  {
    const P = await f7page("a", "400");
    try {
      const { pg } = P;
      const m = await missOf(pg),
        pc = await peopleCard(pg);
      if (!m || m.text !== "The people search did not run: A job title is required" || pc.rows || pc.smp || pc.ev)
        F7.a.push("400: " + JSON.stringify({ m, pc, asks: P.asks.length }));
      await shot(pg, "r3-1440-pdl-not-run");
      const ly = await pg.evaluate(() => {
        const e = document.querySelector("[data-pdl-miss]"),
          c = getComputedStyle(e);
        return {
          left: c.borderLeftWidth,
          bg: c.backgroundColor,
          scroll: document.documentElement.scrollHeight > innerHeight + 1
        };
      });
      if (ly.left !== "0px" || ly.scroll || !/rgba\(0, 0, 0, 0\)|transparent/.test(ly.bg))
        F7.a.push(
          "line look " + JSON.stringify(ly)
        ); /* the line itself: no box, no edge (the people table below has its own column rules) */
      await pg.evaluate(() => window.moonshine.AppStore.flush());
      const href = (await cur(pg)).href;
      await pg.goto(BASE + href, { waitUntil: "load" });
      await pg.waitForTimeout(1500);
      const m2 = await missOf(pg);
      if (!m2 || m2.t !== "error" || !/A job title is required/.test(m2.text))
        F7.d.push("after reload " + JSON.stringify({ m2, href }));
      pg.__pdl = "people";
      await pg.locator("[data-sr-runnow]").first().click();
      await pg.waitForTimeout(3500);
      const m3 = await missOf(pg),
        chip = await pg.locator("[data-pdl]").count(),
        st = (await last(pg)).pdlMiss;
      if (m3 || !chip || st) F7.e.push("a run with people: " + JSON.stringify({ m3, chip, st }));
    } catch (e) {
      F7.a.push(String(e).slice(0, 200));
    }
    await P.pg.close();
  }
  /* F7b: no answer is never "did not run": the server may still be reading the run. The press asks again with its own click key until its
   deadline, then says it may still be running and keeps the key: no draw asks again by itself; "Start a new search" asks with a new key */
  {
    const P = await f7page("b", "never");
    try {
      const { pg } = P,
        m = await missOf(pg),
        pc = await peopleCard(pg),
        keys = [...new Set(P.asks)],
        kept = ((await last(pg)) || {}).runKey,
        n = P.asks.length;
      await pg.waitForTimeout(2000);
      if (
        !still(m) ||
        pc.rows ||
        n < 2 ||
        keys.length !== 1 ||
        typeof keys[0] !== "string" ||
        kept !== keys[0] ||
        P.asks.length !== n
      )
        F7.b.push("no answer: " + JSON.stringify({ m, pc, asks: P.asks.length, keys, kept }));
      await pg.locator("[data-run-new]").first().click();
      await pg.waitForTimeout(800);
      if (P.asks.length !== n + 1 || typeof P.asks[n] !== "string" || P.asks[n] === keys[0])
        F7.b.push("Start a new search: " + JSON.stringify({ asks: P.asks.length, same: P.asks[n] === keys[0] }));
    } catch (e) {
      F7.b.push(String(e).slice(0, 200));
    }
    await P.pg.close();
  }
  /* F7s: Stop while the press waits to ask again: nothing more is asked, and no line comes later */
  {
    const P = await f7page("s", "never", { done: async X => X.asks.length >= 1 && Date.now() - X.at[0] > 2000 });
    try {
      const { pg } = P;
      await pg.locator("[data-sr-stop], [data-run-stop]").first().click();
      await pg.waitForTimeout(6000);
      const m = await missOf(pg);
      if (P.asks.length !== 1 || still(m)) F7.s.push("Stop: " + JSON.stringify({ asks: P.asks.length, m }));
    } catch (e) {
      F7.s.push(String(e).slice(0, 200));
    }
    await P.pg.close();
  }
  /* F7w: one deadline from the click: a first ask still in flight when it runs out (its own limit 20 s here, the deadline 12 s) is cut then,
   and the line comes then, not when the ask's own limit would have ended it */
  {
    const t0 = Date.now(),
      P = await f7page("w", "never", { req: 20000 });
    try {
      const { pg } = P,
        m = await missOf(pg),
        at = Date.now() - t0,
        cut = P.cut.length ? P.cut[0] - t0 : null;
      if (!still(m) || P.asks.length !== 1 || cut == null || cut > at + 1000)
        F7.w.push(
          "a deadline from the click: " + JSON.stringify({ m: !!m, asks: P.asks.length, lineAfter: at, cutAfter: cut })
        );
    } catch (e) {
      F7.w.push(String(e).slice(0, 200));
    }
    await P.pg.close();
  }
  /* F7v: a 200 cut off is no answer: it never moves the deadline, so the press still ends with the line, asked with its own key */
  {
    const P = await f7page("v", "bad");
    try {
      const { pg } = P,
        m = await missOf(pg),
        keys = [...new Set(P.asks)];
      if (!still(m) || P.asks.length < 2 || keys.length !== 1)
        F7.v.push("a cut 200: " + JSON.stringify({ m, asks: P.asks.length, keys: keys.length }));
    } catch (e) {
      F7.v.push(String(e).slice(0, 200));
    }
    await P.pg.close();
  }
  /* F7n: a 504 on the first answer, then Run now, makes ONE paid run, counted where it is paid: at the people search's own door, the Prism
   connector against its stand-in (recorded/stand-in.mjs on PRISM_STANDIN_PORT; the app runs with people-search: prism, APP_PRISM_LIVE=1,
   an invented key and APP_PRISM_BASE=http://127.0.0.1:<port>/api/v1). Every ask reaches the app's run route; a gateway answers 504 to the
   page until it says the run may still be running; Run now then asks with the same press. One run: one paid first page, each paid call
   with its own Idempotency-Key, one run id answered, one click key */
  const SPORT = Number(process.env.PRISM_STANDIN_PORT) || 0;
  if (!SPORT)
    console.log(
      "NOT RUN F7n: set PRISM_STANDIN_PORT and run the app with the Prism connector on that stand-in (see the comment above F7n)"
    );
  else {
    const { startStandIn } = await import("../../connectors/people-search/prism/recorded/stand-in.mjs");
    const SI = await startStandIn({ port: SPORT });
    const P = await f7page("n", "e504");
    try {
      const { pg } = P,
        m = await missOf(pg);
      P.open = true;
      await pg.locator("[data-sr-runnow]").first().click();
      const runOf = async () => (((await last(pg)) || {}).run || {}).id;
      for (let t = 0; t < 30 && !(await runOf()); t++) await pg.waitForTimeout(300);
      await pg.waitForTimeout(1500);
      const kept = await runOf(),
        keys = [...new Set(P.asks.filter(x => typeof x === "string"))],
        paid = SI.calls.filter(c => c.method === "POST"),
        first = paid.filter(c => /\/searches$/.test(c.path)),
        idem = new Set(paid.map(c => c.idem));
      if (
        !still(m) ||
        !kept ||
        kept !== P.runIds[0] ||
        keys.length !== 1 ||
        P.runIds.length < 2 ||
        new Set(P.runIds).size !== 1 ||
        first.length !== 1 ||
        paid.some(c => !c.idem) ||
        idem.size !== paid.length
      )
        F7.n.push(
          "504, then Run now: " +
            JSON.stringify({
              still: still(m),
              same: kept === P.runIds[0],
              asks: P.asks.length,
              keys: keys.length,
              runs: [...new Set(P.runIds)].length,
              paid: paid.length,
              firstPages: first.length,
              keys2: idem.size
            })
        );
    } catch (e) {
      F7.n.push(String(e).slice(0, 200));
    } finally {
      await SI.stop();
    }
    await P.pg.close();
    line(
      !F7.n.length,
      "F7n a 504 on the first answer, then Run now: one paid run at the people search's door (one first page, a key per paid call), one run, one click key",
      F7.n.join(" | ")
    );
  }
  /* F7o: the run's next request with no answer: the run is read by its id until that request has written it, never asked again at once */
  {
    const P = await f7page("o", "slow", { done: async X => (await peopleCard(X.pg)).rows === 2 });
    try {
      const { pg } = P,
        m = await missOf(pg),
        pc = await peopleCard(pg);
      if (m || pc.rows !== 2 || P.asks.length !== 2 || P.gets < 2)
        F7.o.push("a late next request: " + JSON.stringify({ m, rows: pc.rows, asks: P.asks.length, gets: P.gets }));
    } catch (e) {
      F7.o.push(String(e).slice(0, 200));
    }
    await P.pg.close();
  }
  /* F7q: a read by its id that never answers is cut at its own deadline and asked again, until the wait runs out: then "may still be running" */
  {
    const P = await f7page("q", "hang");
    try {
      const { pg } = P,
        m = await missOf(pg);
      if (!still(m) || P.gets < 2 || P.asks.length !== 2)
        F7.q.push("a read that never answers: " + JSON.stringify({ m, gets: P.gets, asks: P.asks.length }));
    } catch (e) {
      F7.q.push(String(e).slice(0, 200));
    }
    await P.pg.close();
  }
  /* F7k: a run whose people search asked to wait is asked again at its retryAt (4 s here), not at once nor after the screen's own pause */
  {
    const P = await f7page("k", "wait", { done: async X => (await peopleCard(X.pg)).rows === 2 });
    try {
      const { pg } = P,
        m = await missOf(pg),
        pc = await peopleCard(pg),
        gap = P.at.length > 1 ? P.at[1] - P.at[0] : 0;
      if (m || pc.rows !== 2 || P.asks.length !== 2 || gap < 3500 || gap > 8000)
        F7.k.push("waiting: " + JSON.stringify({ m, rows: pc.rows, asks: P.asks.length, gap }));
    } catch (e) {
      F7.k.push(String(e).slice(0, 200));
    }
    await P.pg.close();
  }
  /* a run that found nobody: the search's page draws the block "No one matches these <n> search criteria" with what to loosen ([data-sr-lzs], screen-searches.js lzBlock) in place of the people table */
  {
    const P = await f7page("c", "zero");
    try {
      const { pg } = P;
      const z = await pg.evaluate(() => {
          const e = document.querySelector("[data-sr-lzs]");
          return e ? (e.querySelector("h2") || {}).textContent || "" : null;
        }),
        rows = await pg.locator(ROWS).count(),
        smp = await pg.locator("#view .o01sr-smp").count(),
        st = ((await last(pg)) || {}).pdlMiss;
      if (!z || !/^No one matches these \d+ search criteria$/.test(z) || rows || smp || !st || st.t !== "none")
        F7.c.push("zero: " + JSON.stringify({ z, rows, smp, st }));
      await shot(pg, "r3-1440-pdl-nobody");
    } catch (e) {
      F7.c.push(String(e).slice(0, 200));
    }
    await P.pg.close();
  }
  /* F7 final: 3 people are exactly those 3; the confirm state shows no count; nopdl shows its line; the seeded demo search is unchanged */
  {
    const P = await page({ delay: 200 });
    const pg = P.pg;
    pg.__pdl = "three";
    try {
      await pg.addInitScript(() => {
        window.__appPdlAsk = true;
      });
      await pg.route(
        u => /^\/api\/v3\/people-search(\/run)?$/.test(new URL(u).pathname),
        async r => {
          await new Promise(z => setTimeout(z, 200));
          r.fulfill({
            status: 200,
            contentType: "application/json",
            body: JSON.stringify(
              runShape(r.request().url(), {
                source: "people-data-labs",
                live: true,
                cap: 5,
                total: 40,
                people: [
                  PIN("inv-f1", "Invented Person One"),
                  PIN("inv-f2", "Invented Person Two"),
                  PIN("inv-f3", "Invented Person Three")
                ],
                notSearched: []
              })
            )
          }).catch(() => {});
        }
      );
      pg.__ans = T1([]);
      await openSearch(pg, scope("f7f"));
      await setText(pg, "FDE in Belgium");
      await pg.click(".o01bx [data-s-run]");
      /* before the run, the read box of a recruiter's search shows no count (the paid count is not asked here) and no sample tag, and one Run the search */
      for (let t = 0; t < 60 && !(await pg.locator("[data-s-read]").count()); t++) await pg.waitForTimeout(150);
      const cf = await pg.evaluate(() => ({
        count: document.querySelectorAll("[data-s-count3]").length,
        smp: document.querySelectorAll("[data-s-read] .o01sr-smp, .o01sr-sh1 .o01sr-smp").length,
        btn: document.querySelectorAll("[data-s-read] [data-s-go]").length
      }));
      if (cf.count || cf.smp || cf.btn !== 1) F7.g.push("before the run " + JSON.stringify(cf));
      await waitOpen(pg);
      await pg.waitForTimeout(3500);
      const names = await pg.evaluate(() =>
          [...document.querySelectorAll(".o01tb.ppl .who .t b, #view [data-t-row] .who b")].map(x =>
            x.textContent.trim()
          )
        ),
        pc = await peopleCard(pg);
      if (pc.rows !== 3 || pc.smp || !names.length || names.some(n => !/^Invented Person/.test(n)))
        F7.f.push("3 people " + JSON.stringify({ pc, names }));
    } catch (e) {
      F7.f.push(String(e).slice(0, 200));
    }
    await pg.close();
  }
  {
    const P = await page({ delay: 200 });
    const pg = P.pg;
    try {
      pg.__ans = T1([]);
      await openSearch(pg, scope("f7i"));
      await setText(pg, "FDE in Belgium");
      await pg.click(".o01bx [data-s-run]");
      await waitOpen(pg);
      await pg.waitForTimeout(700);
      await pg.waitForTimeout(2500);
      const m = await missOf(pg),
        pc = await peopleCard(pg); /* Run the search ran it */
      if (!m || m.text !== "This page is opened without the people search." || pc.rows || pc.smp)
        F7.i.push("nopdl " + JSON.stringify({ m, pc }));
      const ch = await pg.evaluate(() => {
        const t = document.querySelector("#view").innerText;
        return {
          chat: document.querySelectorAll("[data-sr-chat]").length,
          count: ((document.querySelector("[data-sr-count]") || {}).textContent || "").trim(),
          best: /The best three on the criteria/.test(t),
          found: t.match(/found [1-9]\d* (people|person)/g) || []
        };
      });
      if (ch.chat || ch.count !== "0" || ch.best || ch.found.length)
        F7.ch.push("no chat, nobody claimed " + JSON.stringify(ch));
    } catch (e) {
      F7.i.push(String(e).slice(0, 200));
    }
    await pg.close();
  }
  {
    const pg = await b.newPage({ viewport: { width: 1440, height: 900 } });
    try {
      await pg.route(
        u => !/^(localhost|127\.0\.0\.1)$/.test(new URL(u).hostname),
        r => r.abort()
      );
      await pg.goto(BASE + "?view=o01-searches&chrome=0&nostore=1&state=confirm", { waitUntil: "load" });
      await pg.waitForTimeout(1000);
      const c = await pg.evaluate(() => ({
        count: (document.querySelector("[data-c-count]") || {}).textContent || "",
        smp: document.querySelectorAll(".o01sr-sh1 .o01sr-smp").length
      }));
      if (!/people match/.test(c.count) || !c.smp) F7.h.push("seeded confirm " + JSON.stringify(c));
      await pg.goto(BASE + "?view=o01-searches&chrome=0&nostore=1&state=one", { waitUntil: "load" });
      await pg.waitForTimeout(1200);
      const pc = await peopleCard(pg);
      if (!pc.rows || !pc.smp) F7.h.push("seeded search people " + JSON.stringify(pc));
    } catch (e) {
      F7.h.push(String(e).slice(0, 200));
    }
    await pg.close();
  }
  line(
    !F7.a.length,
    'F7a a refusal: "The people search did not run: <message>", 0 rows, no sample tag, no evaluated count',
    F7.a.join(" | ")
  );
  line(
    !F7.b.length,
    'F7b no answer: never "did not run"; asked again with its own click key, then "may still be running", the key kept; only "Start a new search" makes a new key',
    F7.b.join(" | ")
  );
  line(!F7.s.length, "F7s Stop while a press waits to ask again: nothing more is asked", F7.s.join(" | "));
  line(!F7.v.length, "F7v a 200 cut off is no answer: the deadline still ends the wait", F7.v.join(" | "));
  line(
    !F7.w.length,
    "F7w one deadline from the click: the ask in flight is cut when it runs out, and the line comes then",
    F7.w.join(" | ")
  );
  line(
    !F7.o.length,
    "F7o a late next request: the run is read by its id until it is written again, not asked again",
    F7.o.join(" | ")
  );
  line(!F7.k.length, "F7k waiting: the page asks the run again at its retryAt", F7.k.join(" | "));
  line(
    !F7.q.length,
    'F7q a read by its id that never answers: cut at its deadline, asked again, then "may still be running"',
    F7.q.join(" | ")
  );
  line(!F7.f.length, "F7f 200 with 3 people: exactly those 3, no sample tag", F7.f.join(" | "));
  line(
    !F7.g.length,
    "F7g before the run, the read box of a recruiter's search shows no count and no sample tag",
    F7.g.join(" | ")
  );
  line(
    !F7.i.length,
    'F7i nopdl: a recruiter\'s search shows "This page is opened without the people search." and 0 rows',
    F7.i.join(" | ")
  );
  line(
    !F7.ch.length,
    "F7ch a recruiter's search with an empty list: no search chat, a People count of 0, no best three",
    F7.ch.join(" | ")
  );
  line(!F7.h.length, "F7h a seeded demo search keeps its sample count, tag and people", F7.h.join(" | "));
  line(
    !F7.c.length,
    'F7c 200 with 0 people: "No one matches these n search criteria", kept as found nobody, no person and no sample tag listed',
    F7.c.join(" | ")
  );
  line(!F7.d.length, "F7d the line is kept with the run: still there after a reload", F7.d.join(" | "));
  line(!F7.e.length, "F7e a later run with people removes the line", F7.e.join(" | "));

  /* ---- G1: a search saved from a pasted job description works when the data file's need is cleared (no-sample-mode) ---- */
  const G1 = [],
    J1 = [];
  {
    const pg = await b.newPage({ viewport: { width: 1440, height: 900 } });
    const errs = [];
    try {
      pg.on("pageerror", e => errs.push(String(e).slice(0, 200)));
      await pg.route(
        u => !/^(localhost|127\.0\.0\.1)$/.test(new URL(u).hostname),
        r => r.abort()
      );
      await pg.route("**/api/v3/ai/**", r =>
        r.fulfill({ status: 200, contentType: "application/json", body: '{"available":false}' })
      );
      await pg.route("**/api/v3/autocomplete", r =>
        r.fulfill({ status: 200, contentType: "application/json", body: '{"available":false}' })
      );
      await pg.goto(BASE + "?view=o01-search&chrome=0&nostore=1&state=jd", { waitUntil: "load" });
      await pg.waitForTimeout(900);
      const n0 = await pg.evaluate(() => {
        window.moonshine.DATA.need = null;
        return window.moonshine.O01X.searches.length;
      });
      await pg.click('[data-s-jd="paste"]');
      await pg.waitForTimeout(500);
      const dis = () =>
        pg.evaluate(() => {
          const b = document.querySelector(".o01sheet [data-s-run]");
          return b ? b.disabled : null;
        });
      const d0 = await dis();
      await pg.fill("[data-s-jdq]", "");
      await pg.locator("[data-s-jdq]").dispatchEvent("input");
      await pg.waitForTimeout(300);
      const d1 = await dis();
      await pg
        .locator(".o01sheet [data-s-run]")
        .click({ timeout: 1500, force: true })
        .catch(() => {});
      await pg.waitForTimeout(500);
      const n1 = await pg.evaluate(() => window.moonshine.O01X.searches.length);
      await pg.fill("[data-s-jdq]", "Invented job text: a planner for rail works in Ghent");
      await pg.locator("[data-s-jdq]").dispatchEvent("input");
      await pg.waitForTimeout(300);
      const d2 = await dis();
      if (d0 !== true || d1 !== true || d2 !== false || n1 !== n0)
        J1.push(JSON.stringify({ emptyAtOpen: d0, emptied: d1, typed: d2, storedWhileEmpty: n1 - n0 }));
      const vis = await pg.evaluate(() =>
        [...document.querySelectorAll("[data-s-run]")].map(b => ({
          sheet: !!b.closest(".o01sheet"),
          dis: b.disabled,
          w: b.getBoundingClientRect().width
        }))
      );
      await pg
        .locator(".o01sheet [data-s-run]")
        .first()
        .click({ timeout: 5000 })
        .catch(e => G1.push("Run search " + JSON.stringify(vis)));
      await pg.waitForTimeout(1200);
      /* a sheet's Run search ends in the read box; the search is stored at "Run the search" */
      for (let t = 0; t < 40 && !(await pg.locator("[data-s-read]").count()); t++) await pg.waitForTimeout(150);
      await pg.click("[data-s-read] [data-s-go]");
      await pg.waitForTimeout(900);
      const r = await pg.evaluate(() => {
        const X = window.moonshine.O01X,
          it = X.searches[X.searches.length - 1];
        return { n: X.searches.length, way: it && it.way, text: it && it.text };
      });
      if (
        errs.length ||
        r.n !== n0 + 1 ||
        r.way !== "jd" ||
        r.text !== "Invented job text: a planner for rail works in Ghent"
      )
        G1.push(JSON.stringify({ errs, n0, r }));
    } catch (e) {
      G1.push(String(e).slice(0, 200) + " " + errs.join(" ; "));
    }
    await pg.close();
  }
  line(
    !G1.length,
    "G1 the data file's need cleared: a search saved from a pasted job description is stored, no page error, no sample value",
    G1.join(" | ")
  );
  line(
    !J1.length,
    "J1 the pasted job description window: Run search is disabled while its text is empty, and nothing is stored",
    J1.join(" | ")
  );

  const PL = { 1: [], 2: [], 3: [], 4: [] };
  const PLAN = {
    available: true,
    ms: 3900,
    dropped: [],
    demoted: [],
    set_aside: [],
    criteria: [
      {
        field: "titles",
        when: "any",
        include: [
          V("Consultant", "consultant"),
          V("Business Analyst", "consultant", "added"),
          V("Conseiller", "consultant", "added"),
          V("Adviseur", "consultant", "added")
        ],
        exclude: [],
        range: null
      },
      { field: "loc", include: [V("Belgium", "Begium"), V("France", "France")], exclude: [], range: null },
      {
        field: "years",
        include: [],
        exclude: [],
        range: { min: 1, max: 5, words: "1-5 years experience", origin: "said" }
      },
      { field: "field", include: [V("Engineering", "engineering", "said", false)], exclude: [], range: null }
    ],
    evaluate: [
      { label: "Studied engineering", words: "Studied engineering", why: "a study is stated by few profiles" },
      { label: "Top of his class", words: "top of his class in engineering", why: "no field holds it" }
    ],
    reasons: [
      {
        use: "widened",
        why: "consultant is a broad role and a past experience: searched through its family of titles, current or past",
        words: "consultant"
      }
    ],
    research: [],
    shares: { years: 51, field: 24 }
  };
  {
    const P = await page({ delay: 200 });
    try {
      const { pg } = P;
      pg.__say = OSAY;
      pg.__ans = PLAN;
      await openSearch(pg, scope("plan"));
      await setText(pg, OWN.sentence);
      await pg.click(".o01bx [data-s-run]");
      await waitOpen(pg);
      await pg.waitForTimeout(800);
      const v = await pg.evaluate(() => ({
        reasons: [...document.querySelectorAll("[data-ai-reasons] p")].map(p => ({
          t: p.textContent.trim(),
          icon: !!p.querySelector("svg, .ic")
        })),
        shares: [...document.querySelectorAll("[data-ai-share]")].map(x => [x.dataset.aiShare, x.textContent.trim()]),
        ev: [...document.querySelectorAll("[data-ai-eval] .o01sr-evt")].map(x => x.textContent.trim()),
        order: (() => {
          const m = document.querySelector("[data-crit-open]");
          return m
            ? [...m.querySelectorAll(".o01sr-crl-rows, [data-ai-eval], [data-ai-reasons]")].map(c =>
                c.dataset.aiEval != null ? "eval" : c.dataset.aiReasons != null ? "reasons" : "criteria"
              )
            : [];
        })()
      })); /* the rows, then the notes under them */
      if (
        JSON.stringify(v.reasons.map(r => r.t)) !== JSON.stringify([PLAN.reasons[0].why]) ||
        !v.reasons.every(r => r.icon) ||
        JSON.stringify(v.order) !== '["criteria","eval","reasons"]'
      )
        PL[1].push(JSON.stringify(v));
      if (
        JSON.stringify(v.shares) !==
        JSON.stringify([
          ["years", "51 of 100 profiles state their years"],
          ["field", "24 of 100 profiles state a study"]
        ])
      )
        PL[2].push(JSON.stringify(v.shares));
      if (JSON.stringify(v.ev) !== '["Studied engineering","Top of his class"]') PL[4].push(JSON.stringify(v.ev));
      await pg.evaluate(() => window.moonshine.AppStore.flush());
      const href = (await cur(pg)).href;
      await pg.goto(BASE + href, { waitUntil: "load" });
      await pg.waitForTimeout(1300);
      await openCrit(pg);
      const v2 = await pg.evaluate(() => ({
        r: document.querySelectorAll("[data-ai-reasons] p").length,
        s: document.querySelectorAll("[data-ai-share]").length
      }));
      if (v2.r !== 1 || v2.s !== 2) PL[1].push("after reload " + JSON.stringify(v2));
      await shot(pg, "r4-built-1440");
      await pg.setViewportSize({ width: 1280, height: 720 });
      await pg.waitForTimeout(500);
      await shot(pg, "r4-built-1280");
      const ly = await layout(pg);
      if (ly.leftEdge.length || ly.pageScroll) PL[2].push("layout 1280 " + JSON.stringify(ly));
    } catch (e) {
      PL[1].push(String(e).slice(0, 200));
    }
    await P.pg.close();
  }
  {
    const P = await page({ delay: 200 });
    try {
      const { pg } = P;
      const a = T1([]);
      a.research = [{ term: "FDE", question: "What does FDE mean for a job title?" }];
      pg.__ans = a;
      await openSearch(pg, scope("plan-rs"));
      await setText(pg, "FDE in Belgium");
      await pg.click(".o01bx [data-s-run]");
      await waitOpen(pg);
      await pg.waitForTimeout(700);
      const r = await pg.evaluate(() => {
        const c = document.querySelector("[data-ai-research]");
        return c
          ? {
              t: c.textContent.trim(),
              tip: c.getAttribute("title"),
              dashed: getComputedStyle(c).outlineStyle === "dashed",
              inTitles: !!c.closest('[data-cl-row="titles"]')
            }
          : null;
      }); /* the Job titles row of the opened criteria */
      const bd = await pg.evaluate(() => window.moonshine.O01PDL.selBody());
      if (
        !r ||
        r.t !== "FDE" ||
        r.tip !== "What does FDE mean for a job title?" ||
        !r.dashed ||
        !r.inTitles ||
        JSON.stringify(bd).includes('"FDE"')
      )
        PL[3].push(JSON.stringify({ r, sent: JSON.stringify(bd).includes('"FDE"') }));
    } catch (e) {
      PL[3].push(String(e).slice(0, 200));
    }
    await P.pg.close();
  }
  line(
    !PL[1].length,
    "P1 reason lines: the why text, one line each with the info icon, under the criteria card and the block to evaluate; kept after a reload",
    PL[1].join(" | ")
  );
  line(
    !PL[2].length,
    'P2 share text after the values of a thin field: "51 of 100 profiles state their years", "24 of 100 profiles state a study"',
    PL[2].join(" | ")
  );
  line(
    !PL[3].length,
    "P3 a research term is a dashed value in Job titles, its question in the tooltip, not sent to the people search",
    PL[3].join(" | ")
  );
  line(!PL[4].length, "P4 the new engine's evaluate items show in the block To evaluate", PL[4].join(" | "));

  const E5 = { a: [], b: [], c: [] };
  {
    const P = await page({ delay: 200 });
    try {
      const { pg } = P;
      const a = JSON.parse(JSON.stringify(PLAN));
      const why = "consultant is a broad role: also searched through consulting firms, whatever the title";
      a.criteria[0] = {
        field: "titles",
        when: "any",
        employer: {
          concept: "consultant",
          industries: ["management consulting"],
          subroles: ["consulting", "business_analyst", "strategy", "advisor", "project_management"],
          label: "Any consulting job at a consulting firm",
          why
        },
        include: [V("Consultant", "consultant"), V("Conseiller", "consultant", "added")],
        exclude: [],
        range: null
      };
      a.reasons = [{ use: "widened", why, words: "consultant" }];
      pg.__say = OSAY;
      pg.__ans = a;
      const sc = scope("emp");
      await openSearch(pg, sc);
      await setText(pg, OWN.sentence);
      await pg.click(".o01bx [data-s-run]");
      await waitOpen(pg);
      await pg.waitForTimeout(800);
      const look = async () => {
        await openCrit(pg);
        return pg.evaluate(() => {
          const c = document.querySelector("[data-ai-employer]"),
            g = c && c.closest('[data-cl-row="titles"]'); /* the Job titles row */
          const bd = window.moonshine.O01PDL.selBody();
          return {
            chip: c ? c.childNodes[0].textContent.trim() : null,
            added: !!(c && c.querySelector("[data-ai-added]")),
            x: !!(c && c.querySelector("[data-c-delemp]")),
            inTitles: !!g && /Job titles/.test(g.textContent),
            sent: bd && bd.criteria.fields.titles ? bd.criteria.fields.titles.employer || null : null,
            reason: [...document.querySelectorAll("[data-ai-reasons] p")].map(p => p.textContent.trim())
          };
        });
      };
      const v = await look();
      if (
        v.chip !== "Any consulting job at a consulting firm" ||
        !v.added ||
        !v.x ||
        !v.inTitles ||
        JSON.stringify(v.sent) !== '{"concept":"consultant"}' ||
        !v.reason.includes(why)
      )
        E5.a.push(JSON.stringify(v));
      await shot(pg, "r5-employer-1440");
      await pg.evaluate(() => window.moonshine.AppStore.flush());
      const href = (await cur(pg)).href;
      await pg.goto(BASE + href, { waitUntil: "load" });
      await pg.waitForTimeout(1300);
      const v2 = await look();
      if (
        v2.chip !== "Any consulting job at a consulting firm" ||
        JSON.stringify(v2.sent) !== '{"concept":"consultant"}'
      )
        E5.c.push("after reload " + JSON.stringify(v2));
      await pg.click("[data-c-delemp]");
      await pg.waitForTimeout(500);
      const v3 = await look(),
        st = await last(pg);
      if (v3.chip || v3.sent || v3.reason.includes(why) || st.employer)
        E5.b.push("after remove " + JSON.stringify({ v3, st: st.employer }));
      await pg.evaluate(() => window.moonshine.AppStore.flush());
      await pg.goto(BASE + href, { waitUntil: "load" });
      await pg.waitForTimeout(1300);
      const v4 = await look();
      if (v4.chip || v4.sent || v4.reason.includes(why)) E5.c.push("removed, after reload " + JSON.stringify(v4));
    } catch (e) {
      E5.a.push(String(e).slice(0, 200));
    }
    await P.pg.close();
  }
  line(
    !E5.a.length,
    "E5a the employer kind shows in Job titles as one value tagged added, with its reason line, and is sent by its concept",
    E5.a.join(" | ")
  );
  line(!E5.b.length, "E5b removing it removes it from the request and hides its reason line", E5.b.join(" | "));
  line(!E5.c.length, "E5c it survives a reload, and so does its removal", E5.c.join(" | "));
}

if (PART === 1) {
  /* ---- captures: all sure, both sizes; layout at both sizes on the main drive's screen ---- */
  const LY = [];
  for (const vp of [
    { width: 1440, height: 900 },
    { width: 1280, height: 720 }
  ]) {
    const P = await page({ vp, mode: "sure", delay: 200 });
    try {
      const { pg, errs } = P;
      await openSearch(pg, scope("s" + vp.width));
      await setText(pg, SENT);
      await pg.click(".o01bx [data-s-run]");
      await waitOpen(pg);
      await pg.waitForTimeout(700);
      await shot(pg, vp.width + "-all-sure");
      const ly = await layout(pg),
        B = await bar(pg);
      if (ly.leftEdge.length || ly.pageScroll) LY.push(vp.width + " " + JSON.stringify(ly));
      if (!B || B.line !== null || B.uns.length || B.chips.some(x => x.added))
        LY.push(vp.width + " all sure shows extra " + JSON.stringify(B));
      if (errs.length) LY.push(errs.join(" ; "));
    } catch (e) {
      LY.push(String(e).slice(0, 200));
    }
    await P.pg.close();
  }
  if (A.pg) {
    await A.pg.setViewportSize({ width: 1440, height: 900 });
    const ly = await layout(A.pg);
    if (ly.leftEdge.length || ly.pageScroll) LY.push("1440 main " + JSON.stringify(ly));
  }
  line(
    !LY.length,
    "layout: 0 page errors, no page scroll at 1440x900 and 1280x720, no box with a coloured or thicker left edge",
    LY.join(" | ")
  );
}
await b.close();

const n = res.filter(Boolean).length;
console.log(n === res.length ? `RESULT all ${n} lines OK` : `RESULT ${res.length - n} of ${res.length} lines FAILED`);
process.exit(n === res.length ? 0 : 1);
