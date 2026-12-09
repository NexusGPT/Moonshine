// Every people-search route is answered inside this page; the status answer can be switched while the page is open: "old" (People Data Labs),
// "renidly", or "fail" (status and count answer 500). Any other people-search address and every address that leaves localhost is refused, so no
// paid or outside call is made. Each part runs at 1440x900 and 1280x800. PART=stored,fail,box,old limits the parts.
import "./lib/env.mjs";
import path from "node:path";
const BASE = process.env.APP_BASE || "http://localhost:5252/app/ui/index.html";
const pw = await import("playwright");
const b = await (pw.default || pw).chromium.launch({ headless: true });
const kill = setTimeout(() => { console.log("HARD TIMEOUT"); process.exit(3); }, 420000);
const PART = new Set((process.env.PART || "stored,fail,box,old").split(","));
const SIZES = [{ width: 1440, height: 900 }, { width: 1280, height: 800 }];
let bad = 0; const say = (ok, l, x) => { if (!ok) bad++; console.log((ok ? "OK  " : "BAD ") + l + (ok || x === undefined ? "" : " -> " + JSON.stringify(x).slice(0, 600))); };
const W = vp => vp.width + "x" + vp.height;
const RNLINE = "Read up to 100 people (about 2 credits for the search and 100 for their full records)", WAIT = "The cost shows when the people search answers";
const OLDP = i => ({ id: "inv-cl-" + i, name: "Invented Costline " + i, title: "Forklift driver", company: "Invented Logistics", location: "Ghent, Belgium", linkedin: "", years: 6, skills: ["Reach trucks"], languages: ["Dutch"],
  experience: [{ title: "Forklift driver", company: "Invented Logistics", from: "2019", to: "", summary: "Invented role." }], education: [] });
const STATUS = { renidly: { source: "renidly", live: true, switchedOn: true, hasKey: true, cap: null, page: 50 }, old: { source: "people-data-labs", live: true, switchedOn: true, hasKey: true, cap: null, page: 100 } };
const V = (value, words) => ({ value, words, origin: "said", sure: true, intended_field: null });

async function page(vp, ctl) {
  const pg = await b.newPage({ viewport: vp }), errs = [], seen = [], outside = []; pg.setDefaultTimeout(6000);
  pg.on("pageerror", e => errs.push("PAGEERROR " + String(e).slice(0, 160))); pg.on("console", m => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) errs.push(m.text().slice(0, 160)); });
  pg.on("request", r => { const u = new URL(r.url()); if (!/^(localhost|127\.0\.0\.1)$/.test(u.hostname) && !/^(data|blob):/.test(r.url())) outside.push(r.url()); });
  await pg.addInitScript(() => { window.__appPdlAsk = true; window.__appPdlCountAsk = true; window.__appPdlStatusAsk = true; window.__appPdlFake = true; });
  await pg.route(u => !/^(localhost|127\.0\.0\.1)$/.test(new URL(u).hostname), r => r.abort());
  await pg.route(u => /^\/api\/app\/v3\/people-search(\/|$)/.test(new URL(u).pathname), r => r.abort()); /* never the live paid search */
  const total = 240, all = Array.from({ length: total }, (_, i) => OLDP(i)); let taken = 0, n = 0;
  await pg.route(u => /^\/api\/app\/v3\/people-search(\/(run|run\/stop|count|status|usage)|\/run\/[^/]+)?$/.test(new URL(u).pathname), async r => {
    const p = new URL(r.request().url()).pathname, m = r.request().method(); seen.push(m + " " + p + " [" + ctl.v + "]");
    const send = (o, st = 200) => r.fulfill({ status: st, contentType: "application/json", body: JSON.stringify(o) }).catch(() => {});
    if (p.endsWith("/status")) return ctl.v === "fail" ? send({ error: "invented failure" }, 500) : send(STATUS[ctl.v]);
    if (p.endsWith("/usage")) return send({ month: "2026-12", calls: 0, profiles: 0, last: [] });
    if (p.endsWith("/count")) return ctl.v === "fail" ? send({ error: "invented failure" }, 500) : send(ctl.v === "renidly" ? { total: null, unknown: true } : { total, ranked: true });
    if (p.endsWith("/stop")) return send({ runId: "run-inv-cl", status: "stopped", progress: { taken, total: taken, done: true, pages: n }, people: [], from: taken });
    if (p === "/api/v3/people-search") return send({ source: "people-data-labs", live: true, total: null, people: [], notSearched: [] });
    if (m === "GET") return send({ runId: "run-inv-cl", status: taken >= total ? "done" : "running", progress: { taken, total, done: taken >= total, pages: n }, people: all.slice(0, taken), from: 0 });
    await new Promise(z => setTimeout(z, 200)); n++; const from = taken; taken = Math.min(total, taken + 100);
    return send({ runId: "run-inv-cl", status: taken >= total ? "done" : "running", progress: { taken, total, done: taken >= total, pages: n }, people: all.slice(from, taken), from, ranked: true }); });
  await pg.route("**/api/v3/ai/**", r => /read-search/.test(r.request().url()) ? r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ available: true, ms: 500, dropped: [], set_aside: [],
    criteria: [{ field: "titles", include: [V("Forklift driver", "Forklift driver")], exclude: [], range: null }, { field: "loc", include: [V("Belgium", "Belgium")], exclude: [], range: null }] }) }) : r.fulfill({ status: 200, contentType: "application/json", body: '{"available":false}' }));
  await pg.route("**/api/v3/autocomplete", r => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ source: "intent-1", live: true, fields: [], identified: [], session: "00000000-0000-4000-8000-000000000001" }) }));
  const scope = "dcl-" + (Date.now() % 1000000) + "-" + Math.random().toString(36).slice(2, 6);
  await pg.goto(`${BASE}?view=o01-search&chrome=0&store=${scope}&nopdl=1`, { waitUntil: "load" }); await pg.waitForTimeout(900);
  return { pg, errs, seen, outside };
}
const T = s => String(s || "").replace(/\s+/g, " ").trim();
const readBox = async pg => { await pg.fill("[data-s-q]", "Forklift driver in Belgium"); await pg.locator("[data-s-q]").dispatchEvent("input"); await pg.waitForTimeout(400);
  await pg.click(".o01bx [data-s-run]"); for (let t = 0; t < 40 && !(await pg.locator("[data-s-go]").count()); t++) await pg.waitForTimeout(250); await pg.waitForTimeout(900); };
const boxCost = pg => pg.evaluate(() => ((document.querySelector("[data-s-read] .o01s-run") || {}).innerText || "").replace(/\s+/g, " ").trim());
const confLine = pg => pg.evaluate(() => { const e = document.querySelector("#view [data-c-count2]"), h = document.querySelector("#view .o01sr-sh1"); return { line: e ? e.innerText.replace(/\s+/g, " ").trim() : null, head: h ? h.innerText.replace(/\s+/g, " ").trim() : null }; });
const setMax = async (pg, v) => { const f = pg.locator("[data-s-read] [data-s-max]"); await f.click(); await f.fill(v); await f.press("Enter"); await pg.waitForTimeout(450); }; /* as drive-run-size.mjs put() */
const runs = seen => seen.filter(x => /^POST \/api\/app\/v3\/people-search\/run /.test(x)).length;
const statusAsks = seen => seen.filter(x => / \/api\/app\/v3\/people-search\/status /.test(x)).length;
/* a search set up with the old vendor: the box run, then its confirm view stores the count (as a search of the People Data Labs days) */
const storedSearch = async (pg, ctl, read = true) => { ctl.v = "old"; if (read) await readBox(pg); await pg.click("[data-s-go]"); if (await pg.locator("[data-s-gook]").count()) await pg.click("[data-s-gook]");
  for (let t = 0; t < 60 && (await pg.locator("[data-run-line]").count()); t++) await pg.waitForTimeout(200); await pg.waitForTimeout(500);
  await pg.evaluate(() => window.APP.setState("confirm")); await pg.waitForTimeout(1200); return confLine(pg); };
const reloadAs = async (pg, ctl, v) => { ctl.v = v; await pg.reload({ waitUntil: "load" }); await pg.waitForTimeout(1500);
  if (!(await pg.locator("#view [data-c-run]").count())) { await pg.evaluate(() => window.APP.setState("confirm")); await pg.waitForTimeout(1200); } return confLine(pg); };

/* S1a, S1b: a search with a count stored in the People Data Labs days, the vendor now renidly: the renidly line, not the stored count */
if (PART.has("stored")) for (const vp of SIZES) { const ctl = { v: "old" }; const { pg, errs, seen, outside } = await page(vp, ctl);
  try { const before = await storedSearch(pg, ctl);
    say(/^240 people match\. A run takes the first 100: 100 credits\./.test(before.line || ""), `S1a ${W(vp)} setup: the old vendor's confirm view stores and shows its count`, before);
    const after = await reloadAs(pg, ctl, "renidly"); console.log(`INFO ${W(vp)} after reload as renidly: ${JSON.stringify(after)} url ${pg.url().replace(/store=[^&]+/, "store=*")}`);
    say(after.line === RNLINE, `S1b ${W(vp)} stored count, vendor renidly: the confirm view shows "${RNLINE}"`, after);
    say(!/people match|A run takes|Nobody matches/.test(after.head || ""), `S1b ${W(vp)} stored count, vendor renidly: the old vendor's stored count is not shown`, after);
    say(!outside.length && !errs.length, `${W(vp)} no outside call, 0 page errors (stored)`, { outside, errs });
  } catch (e) { say(false, `stored ${W(vp)}`, String(e).slice(0, 300)); } await pg.close(); }

/* S1c on the confirm view: the status call fails: no number of credits, the waiting line; the next draw asks again; then the status answers */
if (PART.has("fail")) for (const vp of SIZES) { const ctl = { v: "old" }; const { pg, errs, seen, outside } = await page(vp, ctl);
  try { await storedSearch(pg, ctl);
    const f = await reloadAs(pg, ctl, "fail"), a0 = statusAsks(seen);
    say(f.line === WAIT && !/credit/i.test(f.head || ""), `S1c ${W(vp)} status fails, confirm view: "${WAIT}", no number of credits`, f);
    await pg.evaluate(() => window.APP.setState("confirm")); await pg.waitForTimeout(800); const a1 = statusAsks(seen);
    say(a1 > a0, `S1c ${W(vp)} the failure is not kept: the next draw asks the status again`, { a0, a1 });
    ctl.v = "renidly"; await pg.evaluate(() => window.APP.setState("confirm")); await pg.waitForTimeout(1000); const r = await confLine(pg);
    say(r.line === RNLINE, `S1c ${W(vp)} the status answers renidly at the next draw: "${RNLINE}"`, r);
    say(!outside.length && !errs.length, `${W(vp)} no outside call, 0 page errors (fail)`, { outside, errs });
  } catch (e) { say(false, `fail ${W(vp)}`, String(e).slice(0, 300)); } await pg.close(); }

/* S1c in the New search box: the status call fails: no number of credits in the line or the confirm question; a press asks again; still failing,
   the run does not start and one line says the people search could not be reached; once it answers, the box shows the cost */
if (PART.has("box")) for (const vp of SIZES) { const ctl = { v: "fail" }; const { pg, errs, seen, outside } = await page(vp, ctl);
  try { await readBox(pg); const c0 = await boxCost(pg);
    say(c0.includes(WAIT) && !/\d[\d,]* credits?\b/.test(c0), `S1c ${W(vp)} status fails, New search box: "${WAIT}", no number of credits`, c0);
    await setMax(pg, "300");
    await pg.click("[data-s-go]"); await pg.waitForTimeout(400);
    const q = await pg.evaluate(() => ((document.querySelector("[data-s-ask]") || {}).innerText || "").replace(/\s+/g, " ").trim());
    say(!!q && !/\d[\d,]* credits?\b/.test(q), `S1c ${W(vp)} status fails, the confirm question names no number of credits`, q);
    const a0 = statusAsks(seen), r0 = runs(seen);
    if (await pg.locator("[data-s-gook]").count()) await pg.click("[data-s-gook]"); await pg.waitForTimeout(1200);
    const c1 = await boxCost(pg), a1 = statusAsks(seen), r1 = runs(seen), still = await pg.locator("[data-s-read]").count();
    say(a1 > a0, `S1c ${W(vp)} the press asks the status again`, { a0, a1 });
    say(r1 === r0 && still === 1, `S1c ${W(vp)} still failing: the run does not start (no POST run, the box stays)`, { r0, r1, still });
    const lines = await pg.evaluate(() => [...document.querySelectorAll("#view [data-s-unreach]")].map(e => e.innerText.replace(/\s+/g, " ").trim()));
    say(lines.length === 1 && /^The people search could not be reached\b/.test(lines[0]) && !/\d[\d,]* credits?\b/.test(c1), `S1c ${W(vp)} one plain line: "The people search could not be reached"`, { lines, c1 });
    ctl.v = "renidly"; await setMax(pg, "100");
    await pg.click("[data-s-go]"); await pg.waitForTimeout(1200); const c2 = await boxCost(pg), r2 = runs(seen);
    say(c2.includes(RNLINE) && r2 === r0, `S1c ${W(vp)} the status answers at the press: the box shows "${RNLINE}" and waits for the next press`, { c2, r2 });
    await pg.click("[data-s-go]"); await pg.waitForTimeout(1500);
    say(runs(seen) > r0, `S1c ${W(vp)} the next press starts the run (one POST run or more: the run reads page after page)`, seen.slice(-6));
    say(!outside.length && !errs.length, `${W(vp)} no outside call, 0 page errors (box)`, { outside, errs });
  } catch (e) { say(false, `box ${W(vp)}`, String(e).slice(0, 300)); } await pg.close(); }

/* S1d: the old vendor: every line as before (box line, confirm question, confirm view) */
if (PART.has("old")) for (const vp of SIZES) { const ctl = { v: "old" }; const { pg, errs, seen, outside } = await page(vp, ctl);
  try { await readBox(pg); const c = await boxCost(pg);
    say(/240 people match\. This run takes the first 100: 100 credits\./.test(c) && !c.includes(WAIT), `S1d ${W(vp)} old vendor, box: "240 people match. This run takes the first 100: 100 credits."`, c);
    await setMax(pg, "300"); await pg.click("[data-s-go]"); await pg.waitForTimeout(400);
    const q = await pg.evaluate(() => ((document.querySelector("[data-s-ask]") || {}).innerText || "").replace(/\s+/g, " ").trim());
    say(/^Take 240 people for 240 credits\?/.test(q), `S1d ${W(vp)} old vendor, confirm question: "Take 240 people for 240 credits?"`, q);
    await pg.click("[data-s-cancel]"); await setMax(pg, "100");
    const cv = await storedSearch(pg, ctl, false);
    say(/^240 people match\. A run takes the first 100: 100 credits\./.test(cv.line || ""), `S1d ${W(vp)} old vendor, confirm view: "240 people match. A run takes the first 100: 100 credits."`, cv);
    const rl = await reloadAs(pg, ctl, "old");
    say(/^240 people match\. A run takes the first 100: 100 credits\./.test(rl.line || ""), `S1d ${W(vp)} old vendor, stored count after a reload: the same line`, rl);
    say(!outside.length && !errs.length, `${W(vp)} no outside call, 0 page errors (old)`, { outside, errs });
  } catch (e) { say(false, `old ${W(vp)}`, String(e).slice(0, 300)); } await pg.close(); }

clearTimeout(kill); await b.close();
console.log(bad ? `RESULT: ${bad} BAD` : "RESULT: all OK"); process.exit(bad ? 1 : 0);
