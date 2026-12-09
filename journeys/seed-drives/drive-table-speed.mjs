// Sample mode, invented people only. This test serves public/ itself (TABLE_PUB=<folder> serves another copy) and answers every /api
// route with 503 itself: no call leaves localhost (a request to another host is aborted and counted). Every address carries nopdl=1 and nostore=1.
//  H  the hook before a status edit: spec.beforeEdit({ ids, field, value }) on the status menu of a row and on the bar's bulk edit;
//     false, or a promise that resolves to false, leaves every status as it was; true applies; no hook applies as before.
//     The test wraps the table factory to give the need page's table its own hook, and takes the page's reason hold away, so only the
//     table's code is measured here (the reason pop-up has its own journey, drive-need-reasons.mjs).
// PART=H runs only part H.
import "./lib/env.mjs";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
const here = path.dirname(fileURLToPath(import.meta.url)), PUB = path.resolve(process.env.TABLE_PUB || path.join(here, "../../public"));
const PART = process.env.PART || "";
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".json": "application/json", ".woff2": "font/woff2", ".ico": "image/x-icon" };
const srv = http.createServer((q, r) => {
  const u = decodeURIComponent(new URL(q.url, "http://x").pathname), f = path.join(PUB, u);
  if (!f.startsWith(PUB) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end("no"); }
  r.writeHead(200, { "content-type": TYPES[path.extname(f)] || "application/octet-stream", "cache-control": "no-store" }); fs.createReadStream(f).pipe(r);
});
await new Promise(ok => srv.listen(0, "127.0.0.1", ok));
const BASE = `http://127.0.0.1:${srv.address().port}/app/ui/index.html`;
const pw = await import("playwright");
const b = await (pw.default || pw).chromium.launch({ headless: true });
const kill = setTimeout(() => { console.log("HARD TIMEOUT"); process.exit(3); }, 900000);
let bad = 0, n = 0, pg = null;
const info = { errs: [], outside: [] };
const say = (ok, l, x) => { n++; if (!ok) bad++; console.log((ok ? "OK  " : "BAD ") + String(n).padStart(2) + " " + l + (ok || x === undefined ? "" : " -> " + JSON.stringify(x).slice(0, 400))); };
async function step(name, act, check) { try { await act(); await pg.waitForTimeout(260); const r = await check(); say(r === true, name, r); } catch (e) { say(false, name, String(e).slice(0, 220)); } }

/* in every page before its own scripts: the table factory is wrapped so the test can give a table its own hook */
const INIT = (o) => {
  window.__tCalls = []; window.__tAnswer = true;
  let real = null;
  const wrap = f => function (spec) {
    const s = Object.assign({}, spec);
    if (o.hook !== "keep") { delete s.hold; if (o.hook === "none") delete s.beforeEdit; else s.beforeEdit = a => { window.__tCalls.push(JSON.parse(JSON.stringify(a))); const v = window.__tAnswer; return typeof v === "function" ? v(a) : v; }; }
    return f(s);
  };
  Object.defineProperty(window, "O01TABLE", { get: () => real, set: f => { real = typeof f === "function" ? wrap(f) : f; }, configurable: true });
};
async function newPage(o = {}) {
  const p = await b.newPage({ viewport: { width: o.w || 1440, height: o.h || 900 } }); p.setDefaultTimeout(8000);
  p.on("pageerror", e => info.errs.push(String(e.message).slice(0, 200)));
  p.on("request", r => { const u = new URL(r.url()); if (!/^(localhost|127\.0\.0\.1)$/.test(u.hostname) && !/^(data|blob):/.test(r.url())) info.outside.push(r.url()); });
  await p.route(u => !/^(localhost|127\.0\.0\.1)$/.test(new URL(u).hostname), r => r.abort());
  await p.route(u => new URL(u).pathname.startsWith("/api/"), r => r.fulfill({ status: 503, contentType: "application/json", body: "{}" }));
  await p.addInitScript(INIT, { hook: o.hook || "test" });
  return p;
}
const goNeed = async (q = "") => { await pg.goto(BASE + `?view=o01-need&nopdl=1&nostore=1&chrome=0&tab=people${q}`, { waitUntil: "load" }); await pg.waitForTimeout(900); };
const statuses = () => pg.evaluate(() => [...document.querySelectorAll('.o01tb.ppl [data-t-menu^="st:"]')].map(x => x.dataset.tMenu + "=" + x.innerText.trim()).join("|"));
const cellEdit = async (row, v) => { const m = await pg.locator('.o01tb.ppl [data-t-menu^="st:"]').nth(row).getAttribute("data-t-menu"); await pg.click(`.o01tb.ppl [data-t-menu="${m}"]`); await pg.click(`[data-t-cellpop] [data-t-cedit="status"][data-v="${v}"]`); return m.slice(3); };
const bulkEdit = async (rows, v) => { for (const r of rows) await pg.locator(".o01tb.ppl [data-t-row] .o01ck").nth(r).click(); await pg.click('[data-t-menu="edit"]'); await pg.click(`[data-t-bedit="status"][data-v="${v}"]`); };
const untick = () => pg.evaluate(() => { const u = document.querySelector("[data-t-untick]"); if (u) u.click(); });

/* ================= H: the hook before a status edit ================= */
pg = await newPage(); await goNeed();
const s0 = await statuses();
say(s0.split("|").length >= 5, "the People tab of the sample need shows its rows with a status button each", s0.slice(0, 200));
let id1 = "";
await step("a row's status menu, hook answers false: the status stays, the hook was asked with { ids, field, value }", async () => { await pg.evaluate(() => { window.__tAnswer = false; window.__tCalls = []; }); id1 = await cellEdit(0, "Interviewed"); },
  async () => { const r = { same: (await statuses()) === s0, calls: await pg.evaluate(() => window.__tCalls) }; return (r.same && r.calls.length === 1 && String(r.calls[0].ids[0]) === id1 && r.calls[0].field === "status" && r.calls[0].value === "Interviewed") || r; });
await step("a row's status menu, hook answers a promise of false: the status stays", async () => { await pg.evaluate(() => { window.__tAnswer = () => new Promise(ok => setTimeout(() => ok(false), 80)); window.__tCalls = []; }); await cellEdit(1, "Replied"); await pg.waitForTimeout(200); },
  async () => { const r = { same: (await statuses()) === s0, calls: await pg.evaluate(() => window.__tCalls.length) }; return (r.same && r.calls === 1) || r; });
await step("the bar's bulk edit on three ticked people, hook answers false: every status stays", async () => { await pg.evaluate(() => { window.__tAnswer = false; window.__tCalls = []; }); await bulkEdit([2, 3, 4], "Submitted"); },
  async () => { const r = { same: (await statuses()) === s0, calls: await pg.evaluate(() => window.__tCalls) }; return (r.same && r.calls.length === 1 && r.calls[0].ids.length === 3 && r.calls[0].value === "Submitted") || r; });
await untick();
await step("the bar's bulk edit, hook answers a promise of false: every status stays", async () => { await pg.evaluate(() => { window.__tAnswer = () => Promise.resolve(false); window.__tCalls = []; }); await bulkEdit([2, 3], "Submitted"); await pg.waitForTimeout(150); },
  async () => { const r = { same: (await statuses()) === s0, calls: await pg.evaluate(() => window.__tCalls.length) }; return (r.same && r.calls === 1) || r; });
await untick();
await step("a row's status menu, hook answers a promise of true: the status changes to Interviewed", async () => { await pg.evaluate(() => { window.__tAnswer = () => new Promise(ok => setTimeout(() => ok(true), 80)); }); id1 = await cellEdit(0, "Interviewed"); await pg.waitForTimeout(250); },
  async () => { const s = await statuses(); return s.includes(`st:${id1}=Interviewed`) || s.slice(0, 300); });
pg = await newPage({ hook: "none" }); await goNeed();
await step("no hook: a row's status menu applies the edit as before", async () => { id1 = await cellEdit(0, "Interviewed"); },
  async () => { const s = await statuses(); return s.includes(`st:${id1}=Interviewed`) || s.slice(0, 300); });
await step("no hook: the bar's bulk edit applies to the three ticked people", async () => { await bulkEdit([2, 3, 4], "Submitted"); },
  async () => { const s = (await statuses()).split("|"); const k = s.filter(x => /=Submitted$/.test(x)).length; return k >= 3 || s.join("|").slice(0, 300); });

/* ================= W and S: the window of rows, and the bar, at 1,000 and 10,000 invented people ================= */
// SIZES=1000,10000 (default). PAGES=people,need,search (default people,search; the need tab needs the Step 0 change of screen-need.js,
// measured on a copy: TABLE_PUB=<copy of public/ with the diff applied> PAGES=need). Each line prints its number and its limit.
const SIZES = (process.env.SIZES || "1000,10000").split(",").map(Number).filter(Boolean);
const PAGES = (process.env.PAGES || "people,search").split(",");
const HELP = () => {
  window.__lt = []; try { new PerformanceObserver(l => l.getEntries().forEach(e => window.__lt.push(e.duration))).observe({ type: "longtask", buffered: true }); } catch (e) { /* no long-task timing */ }
  window.__rec = () => { window.__frames = []; let last = performance.now(); const tick = t => { if (!window.__frames) return; window.__frames.push(t - last); last = t; requestAnimationFrame(tick); }; requestAnimationFrame(tick); };
  window.__stop = () => { const f = window.__frames || []; window.__frames = null; return { frames: f.length, longest: Math.round(Math.max(0, ...f)), over50: f.filter(x => x > 50).length }; };
  window.__paint = () => new Promise(r => requestAnimationFrame(() => setTimeout(r, 0)));
  window.__act = async fn => { const t0 = performance.now(); fn(); await window.__paint(); return Math.round(performance.now() - t0); };
};
/* N invented people in the data file before the app starts: copies of the sample people with invented names */
const BIG = n => { let d; Object.defineProperty(window, "DATA", { configurable: true, get() { return d; }, set(v) { if (v && Array.isArray(v.people) && v.people.length) { const src = v.people, out = [];
  for (let i = 0; i < n; i++) { const p = JSON.parse(JSON.stringify(src[i % src.length])); p.id = "inv-big-" + i; p.name = "Invented Person " + i; p.short = "Invented " + i; p.initials = "IP"; p.score = 40 + (i * 7) % 60; out.push(p); } v.people = out; } d = v; } }); };
const pdlPerson = i => ({ id: "inv-perf-" + i, name: "Invented Person " + i, title: ["Contract manager", "Claims manager", "Planner", "Buyer"][i % 4], company: "Invented Works " + (i % 50), companyWebsite: "invented-works.test",
  location: ["Ghent, Belgium", "Antwerp, Belgium", "Brussels, Belgium"][i % 3], linkedin: "", years: 3 + (i % 20), industry: "construction", skills: ["FIDIC", "Claims", "Negotiation"], languages: ["French", "Dutch"],
  experience: [{ title: "Contract manager", company: "Invented Works", from: "2016", to: "", summary: "Invented role on rail and road contracts." }], education: [{ school: "Ardenvale University", degree: "Master", field: "Engineering", from: "2005", to: "2010" }], place: { locality: "Ghent", region: "Flanders", country: "Belgium" } });
const line = (ok, what, v, lim) => say(ok, `${what}: ${v}${lim ? " (limit " + lim + ")" : ""}`);
async function scroll20(sel) {
  const box = await pg.evaluate(s => { const e = document.querySelector(s); if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.left + Math.min(400, r.width / 2), y: Math.min(innerHeight - 80, r.top + 200) }; }, sel);
  if (!box) return { error: "no table" }; await pg.mouse.move(box.x, box.y); await pg.evaluate(() => window.__rec());
  for (let i = 0; i < 20; i++) { await pg.mouse.wheel(0, 900); await pg.waitForTimeout(60); }
  await pg.waitForTimeout(300); return pg.evaluate(() => window.__stop());
}
const nodes = sel => pg.evaluate(s => { const e = document.querySelector(s); return e ? e.querySelectorAll("*").length : -1; }, sel);
async function bigPage(N, view, extra = "") {
  pg = await b.newPage({ viewport: { width: 1440, height: 900 } }); pg.setDefaultTimeout(600000);
  pg.on("pageerror", e => info.errs.push(String(e.message).slice(0, 200)));
  pg.on("request", r => { const u = new URL(r.url()); if (!/^(localhost|127\.0\.0\.1)$/.test(u.hostname) && !/^(data|blob):/.test(r.url())) info.outside.push(r.url()); });
  await pg.route(u => !/^(localhost|127\.0\.0\.1)$/.test(new URL(u).hostname), r => r.abort());
  await pg.route(u => new URL(u).pathname.startsWith("/api/"), r => r.fulfill({ status: 503, contentType: "application/json", body: "{}" }));
  await pg.addInitScript(HELP); if (view !== "o01-searches") await pg.addInitScript(BIG, N);
  const t0 = Date.now(); /* copy=0: this test measures the table on the people of Moonshine only (1,000 and 10,000 invented people); the People page over the CRM copy has its own test (drive-people-copy.mjs). */
  await pg.goto(BASE + `?view=${view}&nopdl=1&nostore=1&chrome=0&copy=0${extra}`, { waitUntil: "load", timeout: 600000 }); await pg.waitForTimeout(400);
  return Date.now() - t0;
}
async function tableBar(N, where, cardSel, strict = true) {
  const lim = (ok, what, v, l) => strict ? line(ok, what, v, l) : say(true, `${what}: ${v} (the bar does not cover this page; its cost is the page's own rows and ranking)`);
  const rowSel = `${cardSel} [data-t-row]`;
  const drawn = await pg.evaluate(s => document.querySelectorAll(s).length, rowSel), all = await pg.evaluate(() => { const c = document.querySelector("[data-t-count]"); return c ? +c.textContent.replace(/\D/g, "") : -1; });
  say(all === N && drawn > 0 && drawn < Math.min(N, 400), `${where} ${N}: the count says ${all} people, ${drawn} rows are drawn`);
  const tn = await nodes(cardSel); line(tn < 20000, `${where} ${N}: nodes in the table`, tn, "20,000");
  await pg.evaluate(() => { window.__slideMs = []; });
  const sc = await scroll20(cardSel); line(sc.over50 === 0, `${where} ${N}: frames over 50 ms scrolling 20 screens`, `${sc.over50} of ${sc.frames} (longest ${sc.longest} ms)`, "0");
  { const ms = (await pg.evaluate(() => { const a = (window.__slideMs || []).slice().sort((x, y) => x - y); window.__slideMs = null; return a; })); if (ms.length) lim(ms[Math.floor(ms.length / 2)] <= 16, `${where} ${N}: one wheel step inside slide(), middle and worst of ${ms.length}`, `${ms[Math.floor(ms.length / 2)].toFixed(1)} ms and ${ms[ms.length - 1].toFixed(1)} ms`, "16 ms (middle)"); }
  const after = await pg.evaluate(s => [...document.querySelectorAll(s)].filter(r => { const b = r.getBoundingClientRect(); return b.bottom > 0 && b.top < innerHeight; }).length, rowSel);
  say(after > 5, `${where} ${N}: after the scroll the screen still shows rows (${after})`);
  const sort = await pg.evaluate(s => window.__act(() => document.querySelector(s).click()), `${cardSel} [data-t-sort="name"]`);
  if (N <= 1000) lim(sort < 300, `${where} ${N}: a sort, to the next frame`, sort + " ms", "300 ms"); else say(true, `${where} ${N}: a sort, to the next frame: ${sort} ms (no limit at 10,000)`);
  const key = await pg.evaluate(() => window.__act(() => document.dispatchEvent(new KeyboardEvent("keydown", { key: "j", bubbles: true }))));
  lim(key < 100, `${where} ${N}: key J, to the first answer`, key + " ms", "100 ms");
  /* J 60 times: the focused row is drawn and on screen */
  const foc = await pg.evaluate(async s => { for (let i = 0; i < 60; i++) { document.dispatchEvent(new KeyboardEvent("keydown", { key: "j", bubbles: true })); await new Promise(r => requestAnimationFrame(r)); }
    await window.__paint(); const f = document.querySelector(s + ".fc"); if (!f) return { none: true }; const r = f.getBoundingClientRect(); return { top: r.top, bottom: r.bottom, on: r.top >= -1 && r.bottom <= innerHeight + 1, id: f.dataset.tRow }; }, rowSel);
  say(foc.on === true, `${where} ${N}: J pressed 60 times keeps the focused row drawn and in view`, foc);
  const click = await pg.evaluate(s => window.__act(() => { const t = [...document.querySelectorAll(s)].find(r => r.getBoundingClientRect().top > 100); t.querySelector(".o01ck input").click(); }), rowSel);
  lim(click < 100, `${where} ${N}: a click (tick one row), to the first answer`, click + " ms", "100 ms");
  await pg.evaluate(() => { const u = document.querySelector("[data-t-untick]"); if (u) u.click(); }); await pg.waitForTimeout(150);
  const ta = await pg.evaluate(async s => { const a = document.querySelector(s + " [data-t-tickall]"); a.click(); await window.__paint(); const b = document.querySelector(".o01nt-n b"); return b ? +b.textContent.replace(/\D/g, "") : -1; }, cardSel);
  say(ta === N, `${where} ${N}: tick-all ticks every person of the list, drawn or not (${ta})`);
  await pg.evaluate(() => { const u = document.querySelector("[data-t-untick]"); if (u) u.click(); }); await pg.waitForTimeout(150);
  const deep = `Invented Person ${N - 3}`;
  const fd = await pg.evaluate(async ([s, q]) => { const e = document.querySelector(s + " [data-t-q]"); e.focus(); e.value = q; e.dispatchEvent(new Event("input", { bubbles: true })); await window.__paint();
    const rows = [...document.querySelectorAll(s + " [data-t-row]")].map(r => r.innerText); const out = { n: rows.length, hit: rows.some(t => t.includes(q) || t.includes(q.replace("Person ", ""))) }; e.value = ""; e.dispatchEvent(new Event("input", { bubbles: true })); await window.__paint(); return out; }, [cardSel, deep]);
  say(fd.hit && fd.n >= 1 && fd.n <= 3, `${where} ${N}: the table's find reaches a person deep in the list ("${deep}")`, fd);
  /* heights: the whole list, drawn or not, adds up: at the very bottom the last row ends where the table ends */
  const bot = await pg.evaluate(async s => { const sc = (el => { for (let e = el.parentElement; e; e = e.parentElement) { const o = getComputedStyle(e).overflowY; if ((o === "auto" || o === "scroll") && e.clientHeight) return e; } return document.scrollingElement; })(document.querySelector(s));
    sc.scrollTop = sc.scrollHeight; for (let i = 0; i < 4; i++) await window.__paint(); sc.scrollTop = sc.scrollHeight; await window.__paint();
    const rows = [...document.querySelectorAll(s + " [data-t-row]")], last = rows[rows.length - 1], bs = document.querySelector(s + ' [data-t-sp="b"]');
    return { spb: bs ? bs.offsetHeight : -1, last: last ? last.innerText.split("\n")[0] : "" }; }, cardSel);
  say(bot.spb === 0, `${where} ${N}: at the bottom the last rows are drawn and nothing is left below them`, bot);
}

/* ================= I: the caches of Step 0 give the same results (200 invented people, the criteria of the sample need) ================= */
if (PART !== "H" && (!PART || PART === "I")) {
  await bigPage(200, "o01-need", "&tab=brief");
  const r = await pg.evaluate(() => { const X = window.O01X, M = X.model, P = window.APP.P, C = M.crit;
    const snap = () => JSON.stringify(P.map(p => [p.id, M.score(p), M.gateOf(p), M.outOf(p), C.map(c => { const x = M.read(p, c); return [x.v, x.status, x.sure, x.ev]; })]));
    M.cache(false); const off = snap(); M.cache(true); const on1 = snap(), on2 = snap(); M.cache(false); const off2 = snap(); M.cache(true);
    return { people: P.length, crit: C.length, must: C.filter(c => c.must).length, same: off === on1 && on1 === on2 && off === off2, len: off.length, diff: off === on1 ? "" : [...off].findIndex((ch, i) => ch !== on1[i]) }; });
  say(r.same && r.people === 200 && r.crit >= 5, `the scores, the must-have gate and every reading are the same with and without the caches (${r.people} people, ${r.crit} criteria of which ${r.must} must-haves; once without, twice with, once without again)`, r);
  await pg.close();
}
if (PART === "I") { say(info.outside.length === 0, "no request left localhost", info.outside.slice(0, 3)); say(info.errs.length === 0, "no page error", info.errs.slice(0, 3)); clearTimeout(kill); await b.close(); srv.close(); console.log(`\n${n - bad} of ${n} passed`); process.exit(bad ? 1 : 0); }
if (PART !== "H" && PART !== "I") for (const N of SIZES) {
  if (PAGES.includes("people")) {
    const ms = await bigPage(N, "o01-people");
    const fdraw = await pg.evaluate(() => window.__act(() => window.APP.go("o01-people")));
    line(fdraw < 500, `People page ${N}: a full draw of the page, to the next frame`, fdraw + " ms", "500 ms");
    say(true, `People page ${N}: the page opened in ${ms} ms (the load, with the app's own start)`);
    await tableBar(N, "People page", "#view [data-t-card]");
    await pg.close();
  }
  if (PAGES.includes("need")) {
    const ms = await bigPage(N, "o01-need", "&tab=brief");
    const first = await pg.evaluate(() => window.__act(() => document.querySelector('.o01nt-tabs [data-s-tab="people"]').click()));
    line(first < 500, `Need People tab ${N}: first draw of the tab`, first + " ms", "500 ms");
    say(true, `Need page ${N}: the page opened in ${ms} ms`);
    await tableBar(N, "Need People tab", "#view [data-t-card]");
    const away = await pg.evaluate(() => window.__act(() => document.querySelector('.o01nt-tabs [data-s-tab="brief"]').click()));
    const back = await pg.evaluate(() => window.__act(() => document.querySelector('.o01nt-tabs [data-s-tab="people"]').click()));
    line(away < 150 && back < 150, `Need People tab ${N}: tab switch away and back`, `${away} ms, ${back} ms`, "150 ms");
    await pg.close();
  }
  if (PAGES.includes("search")) {
    await bigPage(N, "o01-searches", "&state=one");
    await pg.evaluate(p => { window.__ppl = p; }, Array.from({ length: N }, (_, i) => pdlPerson(i)));
    const first = await pg.evaluate(() => window.__act(() => window.O01PDL.apply({ source: "people-data-labs", live: true, total: window.__ppl.length, cap: null, people: window.__ppl, widenSupported: true })));
    line(first < 500, `Search table ${N}: first draw of the people`, first + " ms", "500 ms");
    const tn = await nodes("#view .o01tb.ppl"); line(tn < 20000, `Search table ${N}: nodes in the table`, tn, "20,000");
    const sc = await scroll20("#view .o01tb.ppl"); line(sc.over50 === 0, `Search table ${N}: frames over 50 ms scrolling 20 screens`, `${sc.over50} of ${sc.frames} (longest ${sc.longest} ms)`, "0");
    const sort = await pg.evaluate(() => window.__act(() => document.querySelector('[data-sr-sort="score"]').click()));
    if (N <= 1000) line(sort < 300, `Search table ${N}: a sort, to the next frame`, sort + " ms", "300 ms"); else say(true, `Search table ${N}: a sort: ${sort} ms (no limit at 10,000)`);
    const tsel = "#view .o01tb.ppl [data-sr-person]";
    const tick = await pg.evaluate(s => window.__act(() => { const r = [...document.querySelectorAll(s)].find(x => x.getBoundingClientRect().top > 120); r.querySelector("[data-sr-tick]").click(); }), tsel);
    line(tick < 100, `Search table ${N}: a click (tick one row), to the first answer`, tick + " ms", "100 ms");
    const ta = await pg.evaluate(async () => { const a = document.querySelector("[data-sr-tickall]"); if (a.checked) { a.click(); await window.__paint(); } document.querySelector("[data-sr-tickall]").click(); await window.__paint(); return { shown: window.O01SRT.shown().length, all: window.O01SRT.all().length }; });
    const drawnOn = await pg.evaluate(s => [...document.querySelectorAll(s + " [data-sr-tick]")].every(x => x.checked), tsel);
    say(drawnOn && ta.shown > 0, `Search table ${N}: tick-all ticks every person shown, drawn or not (${ta.shown} shown of ${ta.all})`, { drawnOn, ...ta });
    await pg.evaluate(async () => { document.querySelector("[data-sr-tickall]").click(); await window.__paint(); });
    const deep = `invented person ${N - 3}`;
    const fd = await pg.evaluate(async q => { const e = document.querySelector("[data-sr-find]"); e.focus(); const t0 = performance.now(); e.value = q; e.dispatchEvent(new Event("input", { bubbles: true })); await window.__paint(); const ms = Math.round(performance.now() - t0);
      const rows = [...document.querySelectorAll("#view .o01tb.ppl [data-sr-person]:not([hidden])")].map(r => r.innerText.toLowerCase()); e.value = ""; e.dispatchEvent(new Event("input", { bubbles: true })); await window.__paint(); return { ms, n: rows.length, hit: rows.some(t => t.includes(q)) }; }, deep);
    say(fd.hit && fd.n === 1, `Search table ${N}: the find field reaches a person deep in the list ("${deep}")`, fd);
    line(fd.ms < 100, `Search table ${N}: a key in the find field, to the first answer`, fd.ms + " ms", "100 ms");
    const cdp = process.env.PROF ? await pg.context().newCDPSession(pg) : null; if (cdp) { await cdp.send("Profiler.enable"); await cdp.send("Profiler.setSamplingInterval", { interval: 200 }); await cdp.send("Profiler.start"); }
    const open = await pg.evaluate(s => window.__act(() => [...document.querySelectorAll(s)].find(x => x.getBoundingClientRect().top > 120).querySelector(".who .t b").click()), tsel);
    if (cdp) { const { profile } = await cdp.send("Profiler.stop"); const self = new Map(), dt = profile.timeDeltas, byId = new Map(profile.nodes.map(x => [x.id, x]));
      profile.samples.forEach((id, i) => { const x = byId.get(id), k = `${x.callFrame.functionName || "(anon)"} ${path.basename(x.callFrame.url)}:${x.callFrame.lineNumber + 1}`; self.set(k, (self.get(k) || 0) + (dt[i] || 0) / 1000); });
      console.log("PROFILE open " + N); [...self].sort((a, b) => b[1] - a[1]).slice(0, 12).forEach(([k, v]) => console.log("   " + v.toFixed(0).padStart(6), k)); }
    line(open < 100, `Search table ${N}: a click on a person (the side panel), to the first answer`, open + " ms", "100 ms");
    const jk = await pg.evaluate(async () => { for (let i = 0; i < 60; i++) { document.dispatchEvent(new KeyboardEvent("keydown", { key: "j", bubbles: true })); await new Promise(r => requestAnimationFrame(r)); }
      await window.__paint(); await window.__paint(); const f = document.querySelector("#view .o01tb.ppl .o01tr.on"); if (!f) return { none: true }; const r = f.getBoundingClientRect(); return { top: r.top, bottom: r.bottom, on: r.top >= -1 && r.bottom <= innerHeight + 1 }; });
    say(jk.on === true, `Search table ${N}: J pressed 60 times keeps the open person drawn and in view`, jk);
    await pg.close();
  }
}
say(info.outside.length === 0, "no request left localhost", info.outside.slice(0, 3));
say(info.errs.length === 0, "no page error", info.errs.slice(0, 3));
clearTimeout(kill); await b.close(); srv.close();
console.log(`\n${n - bad} of ${n} passed`); process.exit(bad ? 1 : 0);
