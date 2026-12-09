// Prints one line per step: OK or BAD, and a last line.
// Environment: WW_SAMPLE (the sample-mode copy; default 5248), WW_REAL (real mode over the invented database; default 5249), WW_OUT (a folder for the
// pictures; none: no picture), WW_SIZES ("1440x900,1280x800"), WW_MODES ("sample,real"), WW_DRAWING (board 32's folder).
// The AI routes are answered INSIDE the page (read-need, write-search, read-search): after 3 s, after 22 s, never, or with a failure. Every other
// address off this computer is aborted; autocomplete and the people count are answered in the page. No live call; every address carries nopdl=1.
// The scene is read at fixed moments through the module's own clock (window.O01WW.at), and beside the drawing's page at the same moments.
import "./lib/env.mjs";
import path from "node:path";
import fs from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
const HERE = path.dirname(fileURLToPath(import.meta.url));
const BASES = { sample: process.env.WW_SAMPLE || "http://localhost:5248/app/ui/index.html", real: process.env.WW_REAL || "http://localhost:5249/app/ui/index.html" };
const OUT = process.env.WW_OUT || "";
const SIZES = (process.env.WW_SIZES || "1440x900,1280x800").split(",").map(s => s.split("x").map(Number));
const MODES = (process.env.WW_MODES || "sample,real").split(",");
const DRAW = process.env.WW_DRAWING || path.resolve(HERE, "../../../../../../../../design/boards/32-writer-animation") ;
const pw = await import("playwright");
const { chromium } = pw.default || pw;
const kill = setTimeout(() => { console.log("HARD TIMEOUT"); process.exit(3); }, 900000);
const b = await chromium.launch({ headless: true });
let bad = 0, n = 0;
const say = (ok, l, x) => { n++; if (!ok) bad++; console.log((ok ? "OK  " : "BAD ") + l + (ok || x === undefined ? "" : " -> " + JSON.stringify(x).slice(0, 500))); };
let unproven = 0; /* a place the page does not draw in this mode: printed, counted apart, never an OK */
const tryS = async (l, fn) => { try { await fn(); } catch (e) { if (e && e.notProven) { unproven++; console.log("NOT PROVEN " + l + " -> " + String(e.message).slice(0, 240)); return; } say(false, l, String(e).split("\n")[0].slice(0, 240)); } };
const wait = ms => new Promise(r => setTimeout(r, ms));
if (OUT) fs.mkdirSync(OUT, { recursive: true });
/* ---- invented answers ---- */
const KW = [{ concept: "Payroll systems", fr: ["paie"], nl: ["HR-software"], en: ["payroll", "HRIS", "SAP HR"], from: "payroll" }];
const once = xs => { const o = [], s = new Set(); xs.forEach(x => { const l = x.toLowerCase(); if (!s.has(l)) { s.add(l); o.push(x); } }); return o; };
const KWW = once([...KW[0].fr, ...KW[0].nl, ...KW[0].en]);
const SEARCH = (langs = true) => ({ location: [{ value: "Ghent", from: "in Ghent" }, { value: "Leuven", from: "or Leuven" }, { value: "Mechelen", from: "or Mechelen" }],
  languages: langs ? [{ value: "Dutch", level: null, from: "Dutch" }, { value: "English", level: null, from: "English" }, { value: "French", level: null, from: "French" }] : [],
  keywords: KW, pastCompanies: [], currentCompanies: [], schools: [], fieldsOfStudy: [], years: null, notes: [] });
const READ_NEED = (langs = true) => ({ title: null, criteria: [], search: SEARCH(langs), searchFields: { loc: { inc: ["Ghent", "Leuven", "Mechelen"] }, ...(langs ? { lang: { inc: ["Dutch", "English", "French"] } } : {}), key: { inc: KWW, groups: [KWW], labels: [KW[0].concept] } } });
const WRITE = { available: true, ms: 1400, notes: [], search: {}, fields: { loc: { inc: ["Ghent"] }, key: { inc: KWW, groups: [KWW], labels: [KW[0].concept] } } };
const JD = "Invented job description: a payroll systems lead in Ghent or Leuven, Dutch and English spoken, at ease with HRIS tools. Invented text only.";
const SENT = "A payroll systems lead in Ghent who speaks Dutch";
/* ---- a page: the AI routes answered here (plan: { delay, fail, never, langs }) ---- */
async function page(mode, [w, h], plan, o = {}) {
  const p = await b.newPage({ viewport: { width: w, height: h }, reducedMotion: o.reduce ? "reduce" : "no-preference" }); p.setDefaultTimeout(5000); p.errs = []; p.asked = [];
  p.on("pageerror", x => p.errs.push(String(x.message).slice(0, 200)));
  await p.addInitScript(() => { const f = window.fetch; window.__wwAns = null; window.fetch = function (u, ...r) { const pr = f.call(this, u, ...r); if (/\/api\/app\/v3\/ai\//.test(String(u))) pr.then(() => { window.__wwAns = performance.now(); }, () => { window.__wwAns = performance.now(); }); return pr; }; });
  await p.route(u => !/^(localhost|127\.0\.0\.1)$/.test(new URL(u).hostname), r => r.abort());
  await p.route("**/api/v3/autocomplete**", r => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ source: "intent-1", live: true, fields: [], identified: [], session: "00000000-0000-4000-8000-000000000001" }) }));
  await p.route("**/api/v3/people-search/**", r => r.fulfill({ status: 503, contentType: "application/json", body: JSON.stringify({ error: { code: "unavailable", message: "not in this test" } }) }));
  await p.route("**/api/v3/ai/**", async r => { const pa = new URL(r.request().url()).pathname; p.asked.push(pa);
    if (plan.never) return; /* never answered: the screen's own limit acts */
    if (plan.delay) await wait(plan.delay);
    if (plan.fail) return r.fulfill({ status: 503, contentType: "application/json", body: JSON.stringify({ error: { code: "unavailable", message: "not reached in this test" } }) }).catch(() => {});
    const body = /read-need$/.test(pa) ? READ_NEED(plan.langs !== false) : /write-search$/.test(pa) ? WRITE : { available: false, reason: "not in this test" };
    return r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(body) }).catch(() => {}); });
  return p;
}
/* the card's place: New need, the job text pasted, the criteria step; the read starts by itself (real) or by "Read the text" (sample), or "Write the search" */
async function openCard(mode, sz, plan, o = {}) {
  const p = await page(mode, sz, plan, o);
  await p.goto(BASES[mode] + `?view=o01-newneed&nopdl=1&chrome=0${mode === "sample" ? "&nostore=1" : ""}`, { waitUntil: "load" }); await p.waitForTimeout(1200);
  await p.evaluate(() => { window.__wwH = []; let last = ""; const rec = () => { const c = document.querySelector("#view [data-s-scard]"); if (c) { const s = `${c.dataset.sScard}|${!!c.querySelector(".ww")}|${Math.round(c.getBoundingClientRect().height)}`; if (s !== last) { last = s; window.__wwH.push({ t: performance.now(), st: c.dataset.sScard, ww: !!c.querySelector(".ww"), h: c.getBoundingClientRect().height }); }
    const w = c.querySelector(".ww svg.ww-svg"); if (w) window.__wwLast = { t: performance.now(), cap: (c.querySelector("[data-ww-c]") || {}).textContent, texts: [...w.querySelectorAll("text.ww-pt")].map(e => ({ t: e.textContent, o: +e.getAttribute("opacity") })), pills: [...w.querySelectorAll('rect[stroke="#cfe5f8"]')].map(e => +(+e.getAttribute("opacity")).toFixed(2)), checks: [...w.querySelectorAll('path[d="M5 12l4 4 10-10"]')].map(e => +e.getAttribute("opacity")) }; } requestAnimationFrame(rec); }; rec(); });
  const c = await p.locator(".o01nn-cl[data-s-client]").count(); if (c) await p.click(".o01nn-cl[data-s-client] >> nth=0"); else await p.click("[data-s-pool]");
  await p.waitForTimeout(300); await p.click("[data-s-next]"); await p.waitForTimeout(450);
  if (await p.locator('[data-s-tab="paste"]').count()) { await p.click('[data-s-tab="paste"]'); await p.waitForTimeout(250); }
  await p.fill("[data-s-title]", "Invented payroll systems lead"); if (!o.sgo) await p.fill("[data-s-jd]", JD); await p.waitForTimeout(300);
  await p.click("[data-s-next]"); await p.waitForTimeout(700);
  if (o.sgo) { if (!(await p.locator("[data-s-sq]").count())) { const st = await p.evaluate(() => (document.querySelector("[data-s-scard]") || {}).dataset?.sScard); await p.close(); throw Object.assign(new Error(`NOT PROVEN: no "Write the search" box here (the card is "${st}")`), { notProven: true }); }
    await p.fill("[data-s-sq]", SENT); await p.click("[data-s-sgo]"); }
  else if (!(await p.locator("#view .ww").count()) && await p.locator("[data-s-reread]").count()) await p.click("[data-s-reread]");
  p.t0 = Date.now(); return p;
}
/* the search box: New search, a sentence, Run search */
async function openBox(mode, sz, plan, o = {}) {
  const p = await page(mode, sz, plan, o);
  await p.goto(BASES[mode] + `?view=o01-search&store=ww${Date.now().toString(36).slice(-6)}&nopdl=1&chrome=0`, { waitUntil: "load" }); await p.waitForTimeout(1000);
  if (!(await p.locator("[data-s-q]").count())) { const why = (await p.locator("#view").innerText().catch(() => "")).replace(/\s+/g, " ").slice(0, 120); await p.close(); throw Object.assign(new Error("NOT PROVEN: no search box on this page: " + why), { notProven: true }); }
  await p.click("[data-s-q]"); await p.fill("[data-s-q]", SENT); await p.locator("[data-s-q]").dispatchEvent("input"); await p.waitForTimeout(500);
  await p.click(".o01bx [data-s-run]"); p.t0 = Date.now(); return p;
}
/* the scene as nodes: pills (stroke #cfe5f8), their text, highlights (fill #0078d7 rects), checks, the band; the caption */
const sceneOf = (p, root) => p.evaluate(r => { const h = document.querySelector(r + " .ww"); if (!h) return null; const s = h.querySelector("svg.ww-svg"); const R = s.getBoundingClientRect(), C = (h.closest("[data-s-scard]") || h.closest(".o01box") || h).getBoundingClientRect();
  const a = (e, k) => +(+e.getAttribute(k)).toFixed(2);
  return { nodes: s.querySelectorAll("*").length + 1, pills: [...s.querySelectorAll('rect[stroke="#cfe5f8"]')].map(e => ({ x: a(e, "x"), y: a(e, "y"), w: a(e, "width"), h: a(e, "height"), o: a(e, "opacity") })),
    hl: [...s.querySelectorAll('rect[fill="#0078d7"]')].map(e => a(e, "opacity")), texts: [...s.querySelectorAll("text.ww-pt")].map(e => ({ t: e.textContent, o: a(e, "opacity") })),
    checks: [...s.querySelectorAll('path[d="M5 12l4 4 10-10"]')].map(e => a(e, "opacity")), band: [...s.querySelectorAll("rect[fill^='url(']")].map(e => [a(e, "x"), a(e, "y")]),
    cap: (h.querySelector("[data-ww-c]") || {}).textContent, small: (h.querySelector("[data-ww-s]") || {}).textContent, text: h.innerText,
    svg: { w: Math.round(R.width), h: Math.round(R.height), l: R.left, r: R.right, t: R.top, b: R.bottom }, box: { l: C.left, r: C.right, t: C.top, b: C.bottom } }; }, root);
/* the drawing's own nodes at a moment (?t=), the same selection */
let drawP = null;
const drawingAt = async (kind, t) => { if (!drawP) drawP = await b.newPage({ viewport: { width: 1440, height: 900 } });
  await drawP.goto(pathToFileURL(path.join(DRAW, "index.html")).href + `?t=${t}&hold=1`, { waitUntil: "load" }); await drawP.waitForTimeout(150);
  return drawP.evaluate(k => { const s = document.getElementById(k === "card" ? "scene" : "mini"), a = (e, x) => +(+e.getAttribute(x)).toFixed(2);
    return { pills: [...s.querySelectorAll('rect[stroke="#cfe5f8"]')].map(e => ({ x: a(e, "x"), y: a(e, "y"), w: a(e, "width"), h: a(e, "height"), o: a(e, "opacity") })), hl: [...s.querySelectorAll('rect[fill="#0078d7"]')].map(e => a(e, "opacity")), band: [...s.querySelectorAll("rect[fill^='url(']")].map(e => [a(e, "x"), a(e, "y")]) }; }, kind); };
const same = (A, B) => JSON.stringify(A) === JSON.stringify(B);
const shot = async (p, sel, name) => { if (!OUT) return; const e = p.locator(sel).first(); if (await e.count()) await e.screenshot({ path: path.join(OUT, name + ".png") }); };
/* a picture beside the drawing's picture of the same moment */
const beside = async (mine, cap, name) => { if (!OUT || !fs.existsSync(path.join(OUT, mine + ".png"))) return; const q = await b.newPage({ viewport: { width: 1900, height: 520 } });
  await q.setContent(`<body style="margin:0;padding:16px;display:flex;gap:24px;align-items:flex-start;font:12px sans-serif;background:#f3f4f6"><figure style="margin:0"><figcaption>the drawing: caps/${cap}</figcaption><img src="data:image/png;base64,${fs.readFileSync(path.join(DRAW, "caps", cap)).toString("base64")}"></figure><figure style="margin:0"><figcaption>built: ${mine}</figcaption><img src="data:image/png;base64,${fs.readFileSync(path.join(OUT, mine + ".png")).toString("base64")}"></figure></body>`);
  await q.screenshot({ path: path.join(OUT, name + ".png"), fullPage: true }); await q.close(); };
const NO_INVENT = x => !!x && !/\d|%/.test(x.text.replace(/about 20 seconds|a little longer than usual/, "")) && x.texts.every(t => t.t === "");

for (const mode of MODES) for (const sz of SIZES) { const W = sz[0], at = ` (${mode}, ${W})`;
  /* ================= the card ================= */
  await tryS("card, answer at 3 s" + at, async () => { const p = await openCard(mode, sz, { delay: 3000 }); await p.waitForTimeout(400);
    const s0 = await sceneOf(p, "#view [data-s-scard]");
    say(!!s0 && s0.cap === "Writing your search" && s0.small === "about 20 seconds" && /Writing your search/.test(s0.text), "W2 the card's place shows the card scene, \"Writing your search\" and \"about 20 seconds\"" + at, s0 && { cap: s0.cap, small: s0.small });
    say(!!s0 && s0.nodes <= 60, "W1 the card scene holds at most 60 SVG nodes" + at, s0 && s0.nodes);
    say(NO_INVENT(s0), "W5 no word, number or percent in the scene before the answer" + at, s0 && { text: s0.text, texts: s0.texts });
    say(!!s0 && s0.svg.l >= s0.box.l && s0.svg.r <= s0.box.r && s0.svg.w <= 704 && Math.abs(s0.svg.w / s0.svg.h - 704 / 236) < .02, "W8 the scene sits inside its card at 704 x 236 or smaller, never cut" + at, s0 && { svg: s0.svg, box: s0.box });
    for (const t of [2.5, 9, 17, 22.5]) { await p.evaluate(x => window.O01WW && window.O01WW.at(x), t); const s = await sceneOf(p, "#view [data-s-scard]"), d = await drawingAt("card", t);
      say(!!s && same(s.pills, d.pills) && same(s.hl, d.hl) && same(s.band, d.band), `W1 at ${t} s the card scene's pills, highlights and band are the drawing's (same x, y, size, opacity)` + at, s ? { mine: s.pills.slice(0, 3), drawing: d.pills.slice(0, 3), hl: [s.hl, d.hl] } : null);
      if (t === 9 || t === 17) { const nm = `card-${t}-${mode}-${W}`; await shot(p, "#view [data-s-scard]", nm); await beside(nm, `card-${t}.png`, `beside-${nm}`); } }
    await p.evaluate(() => window.O01WW && window.O01WW.at(31)); const s31 = await sceneOf(p, "#view [data-s-scard]");
    say(!!s31 && s31.small === "a little longer than usual", "W6 at 31 s (the module's clock) the small text reads \"a little longer than usual\"" + at, s31 && s31.small);
    await p.evaluate(() => window.O01WW && window.O01WW.at(null));
    await p.waitForFunction(() => window.__wwAns != null, null, { timeout: 6000 }).catch(() => {});
    await p.waitForTimeout(250); await shot(p, "#view [data-s-scard]", `card-handover-${mode}-${W}`);
    await p.waitForTimeout(800); const s3 = await p.evaluate(() => window.__wwLast); /* the scene's last frame before it gave way */
    const real = await p.evaluate(() => { const v = k => [...document.querySelectorAll(`[data-s-row="${k}"] .v > .chip`)].map(x => x.childNodes[0].textContent.trim()); return { st: (document.querySelector("[data-s-scard]") || {}).dataset?.sScard, ww: !!document.querySelector("#view .ww"), loc: v("location"), lang: v("languages"), kw: [...document.querySelectorAll('[data-s-row="keywords"] [data-kw]')].map(x => x.innerText.trim()) }; });
    const want = [...real.loc.slice(0, 2), ...real.lang.slice(0, 2), ...real.kw.slice(0, 4)], got = s3 ? s3.texts.filter(x => x.t && x.o > .5).map(x => x.t) : null;
    const gotS = got ? [...got].sort().join("|") : "", fit = got && got.every(g => want.some(w => w === g || (g.endsWith("…") && w.startsWith(g.slice(0, -1)))));
    say(!!s3 && fit && got.length >= 6 && s3.checks.every(c => c > .9) && s3.cap === "Search written", "W3 at the hand-over the pills read the real first words (2 places, 2 languages, up to 4 keywords) and each group has its check" + at, { got: gotS, want, checks: s3 && s3.checks, cap: s3 && s3.cap });
    say(!real.ww && real.st === "manual" && real.loc.length === 3, "W3 within 1 s of the answer the real card stands in the scene's place" + at, real);
    const H = await p.evaluate(() => window.__wwH), iw = H.findIndex(x => x.ww), ia = H.findIndex((x, i) => i > iw && !x.ww), A = await p.evaluate(() => window.__wwAns);
    const before = iw > 0 ? H[iw - 1].h : null, during = iw >= 0 ? H[iw].h : null, after = H.length ? H[H.length - 1].h : null, firstAfter = ia > 0 ? H[ia].h : null, lastDuring = ia > 0 ? H[ia - 1].h : null;
    console.log(`      heights${at}: before ${before && before.toFixed(1)}, during ${during && during.toFixed(1)}, at the swap ${firstAfter && firstAfter.toFixed(1)}, after ${after && after.toFixed(1)}; the scene left ${ia > 0 && A ? Math.round(H[ia].t - A) : "?"} ms after the answer`);
    say(before != null && during != null && during >= before - 1 && (during <= before + 1 || before < 300), "W2 the card keeps its height when the scene shows (no jump)" + at, { before, during });
    const steps = ia > 0 ? H.slice(ia - 1).map((x, i, a) => i ? Math.abs(x.h - a[i - 1].h) : 0) : [], big = Math.max(0, ...steps);
    console.log(`      height steps after the swap${at}: ${steps.map(x => x.toFixed(1)).join(", ")}`);
    say(firstAfter != null && lastDuring != null && big <= Math.max(4, .4 * Math.abs(after - lastDuring)), "W2 the card keeps its height when the scene leaves: it grows to the real card over frames, no single step over 40% of the change" + at, { lastDuring, firstAfter, after, big });
    say(ia > 0 && A && H[ia].t - A <= 600, "W3 the scene gives way within 600 ms of the answer" + at, ia > 0 && A ? Math.round(H[ia].t - A) : null);
    say(!p.errs.length, "no page error" + at, p.errs); await p.close(); });
  await tryS("card, Write the search" + at, async () => { const p = await openCard(mode, sz, { delay: 3000 }, { sgo: true }); await p.waitForTimeout(400); const s = await sceneOf(p, "#view [data-s-scard]");
    say(!!s && s.cap === "Writing your search" && s.small === "about 20 seconds", "W2 \"Write the search\" shows the card scene while the writer works" + at, s && { cap: s.cap });
    await p.waitForFunction(() => window.__wwAns != null, null, { timeout: 6000 }).catch(() => {}); await p.waitForTimeout(900); const s3 = await p.evaluate(() => window.__wwLast);
    say(!!s3 && s3.texts.filter(x => x.t && x.o > .5).length >= 6, "W3 \"Write the search\": the pills take the real words" + at, s3 && s3.texts);
    await p.waitForTimeout(800); const st = await p.evaluate(() => ({ st: (document.querySelector("[data-s-scard]") || {}).dataset?.sScard, ww: !!document.querySelector("#view .ww") }));
    say(!st.ww && st.st === "manual", "W3 \"Write the search\": then the written card" + at, st); await p.close(); });
  await tryS("card, failure" + at, async () => { const p = await openCard(mode, sz, { delay: 2000, fail: true }); await p.waitForTimeout(400); const s = await sceneOf(p, "#view [data-s-scard]");
    await p.waitForFunction(() => window.__wwAns != null, null, { timeout: 6000 }).catch(() => {}); await p.waitForTimeout(120);
    const f = await p.evaluate(() => ({ ww: !!document.querySelector("#view .ww"), ghost: !!document.querySelector(".ww-ghost"), line: (document.querySelector("[data-s-gline]") || {}).innerText || "" }));
    say(!!s && !f.ww && !f.ghost && /could not write the search/.test(f.line), "W3 on a failure the scene stops at once (gone 120 ms after the answer) and today's failure message shows" + at, f); await p.close(); });
  await tryS("card, reduce motion" + at, async () => { const p = await openCard(mode, sz, { never: true }, { reduce: true }); await p.waitForTimeout(500); const a = await sceneOf(p, "#view [data-s-scard]"); await p.waitForTimeout(1000); const c = await sceneOf(p, "#view [data-s-scard]");
    await shot(p, "#view [data-s-scard]", `card-reduce-${mode}-${W}`);
    say(!!a && same(a.pills, c.pills) && same(a.band, c.band) && a.pills.length === 8 && a.pills.every(x => x.o > .5 && x.h === 22) && a.texts.every(x => x.t === "") && a.cap === "Writing your search", "W7 with \"reduce motion\" the card scene is its calm last state (8 pills in place, blank), the caption, no movement in 1 s" + at, a && { pills: a.pills, later: c.pills }); await p.close(); });
  /* ================= the box ================= */
  await tryS("box, answer at 3 s" + at, async () => { const p = await openBox(mode, sz, { delay: 3000 }); await p.waitForTimeout(400); const s = await sceneOf(p, "[data-s-wait]");
    say(!!s && s.cap === "Reading your sentence" && s.small === "about 20 seconds" && s.nodes <= 60, "W4 the search box's waiting state is the line scene, \"Reading your sentence\", \"about 20 seconds\" (at most 60 SVG nodes)" + at, s && { cap: s.cap, small: s.small, nodes: s.nodes });
    say(NO_INVENT(s), "W5 no word, number or percent in the line scene" + at, s && s.text);
    say(!!s && s.svg.l >= s.box.l && s.svg.r <= s.box.r && s.svg.w <= 774, "W8 the line scene sits inside the box, never cut" + at, s && { svg: s.svg, box: s.box });
    for (const t of [2.5, 9, 17, 22.5]) { await p.evaluate(x => window.O01WW && window.O01WW.at(x), t); const m = await sceneOf(p, "[data-s-wait]"), d = await drawingAt("line", t);
      say(!!m && same(m.pills, d.pills) && same(m.hl, d.hl) && same(m.band, d.band), `W4 at ${t} s the line scene's pills, highlights and band are the drawing's` + at, m ? { mine: m.pills, drawing: d.pills } : null);
      if (t === 9 || t === 17) { const nm = `box-${t}-${mode}-${W}`; await shot(p, ".o01box", nm); await beside(nm, `box-${t}.png`, `beside-${nm}`); } }
    await p.evaluate(() => window.O01WW && window.O01WW.at(31)); const s31 = await sceneOf(p, "[data-s-wait]"); await p.evaluate(() => window.O01WW && window.O01WW.at(null));
    say(!!s31 && s31.small === "a little longer than usual", "W6 the box at 31 s (the module's clock): \"a little longer than usual\"" + at, s31 && s31.small);
    await p.waitForSelector("[data-s-read]", { timeout: 6000 }).catch(() => {}); await p.waitForTimeout(300);
    const r = await p.evaluate(() => ({ read: !!document.querySelector("[data-s-read]"), ww: !!document.querySelector(".o01box .ww") }));
    say(r.read && !r.ww, "W4 when the answer arrives the box shows the reading; the scene is gone" + at, r); say(!p.errs.length, "no page error (box)" + at, p.errs); await p.close(); });
  await tryS("box, failure" + at, async () => { const p = await openBox(mode, sz, { delay: 1500, fail: true }); await p.waitForTimeout(300); const s = await sceneOf(p, "[data-s-wait]");
    await p.waitForSelector("[data-s-read]", { timeout: 6000 }).catch(() => {}); await p.waitForTimeout(200); const r = await p.evaluate(() => ({ read: !!document.querySelector("[data-s-read]"), ww: !!document.querySelector(".o01box .ww") }));
    say(!!s && r.read && !r.ww, "W4 a failure: the scene goes and the box's own reading shows, as today" + at, r); await p.close(); });
  await tryS("box, reduce motion" + at, async () => { const p = await openBox(mode, sz, { never: true }, { reduce: true }); await p.waitForTimeout(500); const a = await sceneOf(p, "[data-s-wait]"); await p.waitForTimeout(1000); const c = await sceneOf(p, "[data-s-wait]");
    await shot(p, ".o01box", `box-reduce-${mode}-${W}`);
    say(!!a && same(a.pills, c.pills) && same(a.band, c.band) && a.pills.length === 5 && a.pills.every(x => x.o > .5 && x.h === 26) && a.cap === "Reading your sentence", "W7 with \"reduce motion\" the line scene is its calm last state, the caption, no movement in 1 s" + at, a && { pills: a.pills }); await p.close(); });
  /* ================= the long waits, side by side in one browser: 22 s and never ================= */
  await tryS("long waits" + at, async () => {
    const [c22, cN, b22, bN] = await Promise.all([openCard(mode, sz, { delay: 22000, langs: false }), openCard(mode, sz, { never: true }), openBox(mode, sz, { delay: 22000 }).catch(e => e.notProven ? null : Promise.reject(e)), openBox(mode, sz, { never: true }).catch(e => e.notProven ? null : Promise.reject(e))]);
    if (!b22) { unproven++; console.log("NOT PROVEN long waits of the box" + at + " -> no search box on this page"); }
    const T = { c22: c22.t0, cN: cN.t0, b22: b22 ? b22.t0 : c22.t0, bN: bN ? bN.t0 : cN.t0 }, until = async (pg, ms) => { const d = T[pg] + ms - Date.now(); if (d > 0) await wait(d); };
    const P = { c22, cN, b22, bN }, look = async k => sceneOf(P[k], k[0] === "c" ? "#view [data-s-scard]" : "[data-s-wait]");
    const at21 = {}; for (const k of ["c22", ...(b22 ? ["b22"] : [])].sort((x, y) => T[x] - T[y])) { await until(k, 21000); at21[k] = await look(k); } const a21 = at21.c22, b21 = at21.b22; /* each page at its own 21 s */
    say(!!a21 && (!b22 || !!b21), `W6 at 21 s ${b22 ? "both scenes still wait (the card and the box)" : "the card scene still waits"}` + at, { card: !!a21, box: !!b21 });
    await c22.waitForFunction(() => window.__wwAns != null, null, { timeout: 4000 }).catch(() => {}); await c22.waitForTimeout(900); const h = await c22.evaluate(() => window.__wwLast);
    const lang = h ? h.pills : null; /* pills 2 and 6 belong to Languages (the drawing's order) */
    say(!!h && h.texts.filter(x => x.t && x.o > .5).length >= 5 && h.pills[2] < .05 && h.pills[6] < .05 && h.checks.every(c => c > .9), "W3 answered at 22 s with no language: the Languages group keeps no pill, each group has its check" + at, h && { texts: h.texts, lang: [lang[2], lang[6]], checks: h.checks });
    if (b22) { await b22.waitForSelector("[data-s-read]", { timeout: 4000 }).catch(() => {}); const br = await b22.evaluate(() => ({ read: !!document.querySelector("[data-s-read]"), via: !!document.querySelector("[data-s-read]") && !/not available/.test(document.querySelector("[data-s-read]").innerText) }));
    say(br.read && br.via, "W6 the box answered at 22 s shows the writer's reading (the limit is no longer 20 s)" + at, br); }
    await until("cN", 31000); const c31 = await look("cN"), n31 = bN ? await look("bN") : null;
    say(!!c31 && c31.small === "a little longer than usual" && (!bN || (!!n31 && n31.small === "a little longer than usual")), "W6 at 31 s (real clock) the small text reads \"a little longer than usual\" (card and box)" + at, { card: c31 && c31.small, box: n31 && n31.small });
    if (bN) { await until("bN", 39000); const n39 = await look("bN"); await until("bN", 41500);
    const n41 = await bN.evaluate(() => ({ ww: !!document.querySelector(".o01box .ww"), read: !!document.querySelector("[data-s-read]") }));
    say(!!n39 && !n41.ww && n41.read, "W6 a writer that never answers: the box waits 40 s (scene at 39 s), then its own reading (gone at 41.5 s)" + at, { at39: !!n39, at41: n41 }); } else await until("cN", 41500);
    const cn = await look("cN"); say(!!cn, "W6 the card's read that never answers holds its calm scene past 40 s (no screen limit on the card; the server's limit answers)" + at, !!cn);
    for (const pg of Object.values(P)) if (pg) await pg.close(); });
}
/* the film of the hand-over: the swap held by the test (O01WW.HO.swap and .fade lengthened), 8 frames through the module's clock */
if (OUT) await tryS("film", async () => { const p = await openCard(MODES[0], SIZES[0], { delay: 1500 }); await p.waitForTimeout(300);
  await p.evaluate(() => { window.O01WW.HO.swap = 4000; window.O01WW.HO.fade = 1600; window.O01WW.at(14); });
  await p.waitForFunction(() => window.__wwAns != null, null, { timeout: 6000 }).catch(() => {}); await p.waitForTimeout(100);
  for (let k = 0; k < 6; k++) { await p.evaluate(x => window.O01WW.at(14 + x), k * .08); await shot(p, "#view [data-s-scard]", `film-${k + 1}-${Math.round(k * 80)}ms`); }
  await p.waitForTimeout(3600); await p.screenshot({ path: path.join(OUT, "film-7-crossfade.png") }); await p.waitForTimeout(1700); await shot(p, "#view [data-s-scard]", "film-8-card"); await p.evaluate(() => window.O01WW.at(null)); await p.close(); });
if (drawP) await drawP.close();
await b.close(); clearTimeout(kill);
console.log((bad ? `drive-writer-wait: ${bad} BAD of ${n}` : `drive-writer-wait: all ${n} OK`) + (unproven ? `; ${unproven} blocks NOT PROVEN (see their lines)` : ""));
process.exit(bad ? 1 : 0);
