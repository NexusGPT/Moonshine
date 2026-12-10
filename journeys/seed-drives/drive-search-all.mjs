// on the screen of a search: the count before the click, the progress line with Stop, the place-only line, the running mark, the people
// read back after a reload. Every people-search route is answered inside this page; any other people-search address is refused, so the
// live paid search is never reached (standing rule: a test that sets window.__appPdlAsk fakes the people-search routes in the same file).
// A fresh test copy of the store (store=dsa-<n>&nopdl=1), filled with the sample's documents (lib/scope.mjs). OLD=<folder> serves screen-searches.js and lane-searches.css from that folder.
// SHOTS=<folder> writes the captures. Invented people only.
import "./lib/env.mjs";
import { sampleScope } from "./lib/scope.mjs";
import path from "node:path"; import fs from "node:fs";
const BASE = process.env.APP_BASE || "http://localhost:5173/app/ui/index.html";
const pw = await import("playwright");
const b = await (pw.default || pw).chromium.launch({ headless: true });
const kill = setTimeout(() => { console.log("HARD TIMEOUT"); process.exit(3); }, 300000);
const OLD = process.env.OLD || "", SHOTS = process.env.SHOTS || "", SCOPE = "dsa-" + (Date.now() % 1000000);
let bad = 0; const say = (ok, l, x) => { if (!ok) bad++; console.log((ok ? "OK  " : "BAD ") + l + (ok || x === undefined ? "" : " -> " + JSON.stringify(x).slice(0, 500))); };
const INV = i => ({ id: "inv-sa-" + i, name: "Invented Person " + i, title: "Forklift driver", company: "Invented Logistics", companyWebsite: "invented-logistics.test", location: "Ghent, Belgium", linkedin: "", years: 6, industry: "logistics", skills: ["Reach trucks"], languages: ["Dutch"], experience: [{ title: "Forklift driver", company: "Invented Logistics", from: "2019", to: "", summary: "Invented role." }], education: [] });
const V = (value, words) => ({ value, words, origin: "said", sure: true, intended_field: null });

async function page({ total = 240, line = "", stopAfter = 0, vp = { width: 1440, height: 900 } } = {}) {
  const pg = await b.newPage({ viewport: vp }), errs = [], seen = []; pg.setDefaultTimeout(6000);
  pg.on("pageerror", e => errs.push("PAGEERROR " + String(e).slice(0, 160))); pg.on("console", m => { if (m.type() === "error") errs.push(m.text().slice(0, 160)); });
  if (OLD) for (const f of ["screen-searches.js", "lane-searches.css"]) await pg.route(`**/app/ui/${f}*`, r => r.fulfill({ status: 200, contentType: f.endsWith(".js") ? "text/javascript" : "text/css", path: path.join(OLD, f) }));
  await pg.addInitScript(() => { window.__appPdlAsk = true; window.__appPdlCountAsk = true; });
  await pg.route(u => !/^(localhost|127\.0\.0\.1)$/.test(new URL(u).hostname), r => r.abort());
  await pg.route(u => /^\/api\/v3\/people-search(\/|$)/.test(new URL(u).pathname), r => r.abort()); /* never the live paid search */
  /* the run: 100 people a request, the last request done; a stopped run answers nothing more */
  const all = Array.from({ length: total }, (_, i) => INV(i)); let taken = 0, stopped = false;
  await pg.route(u => /^\/api\/v3\/people-search\/(run|run\/stop|count)$/.test(new URL(u).pathname) || /^\/api\/v3\/people-search\/run\/[^/]+$/.test(new URL(u).pathname), async r => {
    const p = new URL(r.request().url()).pathname, m = r.request().method(); seen.push(m + " " + p);
    const send = (o) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(o) }).catch(() => {});
    if (p.endsWith("/count")) return send({ total, ranked: !line, ...(line ? { line } : {}) });
    if (p.endsWith("/stop")) { stopped = true; return send({ runId: "run-fake-sa01", status: "stopped", progress: { taken, total, done: true, pages: taken / 100 }, people: [], from: taken }); }
    if (m === "GET") { const q = new URL(r.request().url()).searchParams, from = +q.get("from") || 0, n = +q.get("count") || 1000;
      return send({ runId: "run-fake-sa01", status: taken >= total ? "done" : stopped ? "stopped" : "running", progress: { taken, total, done: taken >= total || stopped, pages: Math.ceil(taken / 100) }, people: all.slice(from, Math.min(taken, from + n)), from }); }
    if (stopped) return send({ runId: "run-fake-sa01", status: "stopped", progress: { taken, total, done: true, pages: taken / 100 }, people: [], from: taken });
    await new Promise(z => setTimeout(z, taken ? 1200 : 300));
    const from = taken; taken = Math.min(total, taken + 100); const done = taken >= total;
    send({ runId: "run-fake-sa01", status: done ? "done" : "running", progress: { taken, total, done, pages: Math.ceil(taken / 100) }, people: all.slice(from, taken), from, ranked: !line, ...(line ? { line } : {}) }); });
  await pg.route("**/api/v3/ai/**", r => /read-search/.test(r.request().url()) ? r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ available: true, ms: 500, dropped: [], set_aside: [],
    criteria: line ? [{ field: "loc", include: [V("Belgium", "Belgium")], exclude: [], range: null }] : [{ field: "titles", include: [V("Forklift driver", "Forklift driver")], exclude: [], range: null }, { field: "loc", include: [V("Belgium", "Belgium")], exclude: [], range: null }] }) }) : r.fulfill({ status: 200, contentType: "application/json", body: '{"available":false}' }));
  await pg.route("**/api/v3/autocomplete", r => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ source: "intent-1", live: true, fields: [], identified: [], session: "00000000-0000-4000-8000-000000000001" }) }));
  const sc = `${SCOPE}-${Math.random().toString(36).slice(2, 6)}`; await sampleScope(pg, sc); /* the scope starts with the sample need */
  await pg.goto(`${BASE}?view=o01-search&chrome=0&store=${sc}&nopdl=1`, { waitUntil: "load" }); await pg.waitForTimeout(900);
  await pg.fill("[data-s-q]", line ? "Anyone in Belgium" : "Forklift driver in Belgium"); await pg.locator("[data-s-q]").dispatchEvent("input"); await pg.waitForTimeout(500);
  await pg.click(".o01bx [data-s-run]"); for (let t = 0; t < 40 && !(await pg.locator("[data-s-go]").count()); t++) await pg.waitForTimeout(250);
  await pg.waitForTimeout(900);
  return { pg, errs, seen, state: () => ({ taken, stopped }) };
}
const shot = async (pg, name) => { if (!SHOTS) return; fs.mkdirSync(SHOTS, { recursive: true }); await pg.screenshot({ path: path.join(SHOTS, name + ".png") }); };
/* the people of the table, drawn or not: the table draws a window of rows past 150 people (Part C) */
const rows = pg => pg.evaluate(() => document.querySelector("#view .o01tb.ppl") && window.O01SRT ? window.O01SRT.all().length : 0);
const runLineText = pg => pg.evaluate(() => { const l = document.querySelector("[data-run-line]"); return l ? { t: l.innerText.replace(/\s+/g, " ").trim(), stop: !!l.querySelector("[data-run-stop]") } : null; });
const lastItem = pg => pg.evaluate(() => { const X = window.O01X, it = X.searches[X.searches.length - 1]; return it ? JSON.parse(JSON.stringify({ run: it.run || null, count: it.count || null })) : null; });

/* 1. the count before the click, the progress line with Stop, every person at the end, the running mark */
{ const P = await page({ total: 240 }); const { pg, errs, seen } = P;
  try {
    const c = await pg.evaluate(() => ((document.querySelector("[data-s-read] .o01s-rn") || {}).innerText || "").replace(/\s+/g, " "));
    say(c.trim() === "240 people match. This run takes the first 100: 100 credits." && seen.some(x => x.endsWith("/count")), "before the click, in the box: \"240 people match.\", \"This run takes the first 100: 100 credits.\" (lead's change 3: a run has a maximum)", { c, seen });
    await shot(pg, "count-1440"); await pg.setViewportSize({ width: 1280, height: 720 }); await pg.waitForTimeout(400); await shot(pg, "count-1280"); await pg.setViewportSize({ width: 1440, height: 900 }); await pg.waitForTimeout(300);
    await pg.click("[data-s-go]"); await pg.waitForTimeout(800);
    const l1 = await runLineText(pg), it1 = await lastItem(pg);
    say(!!l1 && l1.t.startsWith("Reading people: 100 of 240") && l1.stop && it1.run && it1.run.running === true, "while it runs: \"Reading people: 100 of 240\", a Stop button, the search marked running (it.run.running)", { l1, run: it1 && it1.run });
    const two = await pg.evaluate(() => ({ old: document.querySelectorAll("#view .o01sr-rdc, #view .o01sr-prog").length, chat: /Reading \d+ of \d+ profiles/.test((document.querySelector("#view") || {}).innerText || ""), lines: document.querySelectorAll("[data-run-line]").length, rows: document.querySelector("#view .o01tb.ppl") && window.O01SRT ? window.O01SRT.all().length : 0 }));
    say(two.old === 0 && !two.chat && two.lines === 1 && two.rows === 100, "one counter while it runs: no old \"N of M read\" read-out, no \"Reading N of M profiles\" in the chat, the 100 people of the first page listed", two);
    await shot(pg, "progress-1440"); await pg.setViewportSize({ width: 1280, height: 720 }); await pg.waitForTimeout(300); await shot(pg, "progress-1280"); await pg.setViewportSize({ width: 1440, height: 900 });
    for (let t = 0; t < 30 && (await runLineText(pg)); t++) await pg.waitForTimeout(250); await pg.waitForTimeout(800);
    const n = await rows(pg), it2 = await lastItem(pg), ids = await pg.evaluate(() => window.O01SRT.all());
    say(n === 240 && new Set(ids).size === 240 && it2.run && it2.run.running === false && it2.run.status === "done" && !(await runLineText(pg)), "at the end: all 240 people, none twice, the run line gone, the search no longer running", { n, uniq: new Set(ids).size, run: it2 && it2.run });
    /* a reload reads the people back from the server */
    await pg.evaluate(() => window.AppStore.flush()); await pg.reload({ waitUntil: "load" }); await pg.waitForTimeout(2500);
    const n2 = await rows(pg); say(n2 === 240 && seen.some(x => /^GET \/api\/v3\/people-search\/run\//.test(x)), "after a reload: the 240 people are read back from the server's run", { n2, gets: seen.filter(x => x.startsWith("GET")) });
    say(!errs.length, "0 page errors (run, reload)", errs);
  } catch (e) { say(false, "run", String(e).slice(0, 200)); } await pg.close(); }

/* 2. Stop: the run is stopped on the server, the people that arrived stay, nothing more is asked */
{ const P = await page({ total: 500 }); const { pg, errs, seen } = P;
  try { await pg.click("[data-s-go]"); await pg.waitForTimeout(700);
    const l = await runLineText(pg); await pg.click("[data-run-stop]"); await pg.waitForTimeout(2500);
    const posts = seen.filter(x => x === "POST /api/v3/people-search/run").length, stops = seen.filter(x => x.endsWith("/stop")).length, n = await rows(pg), it = await lastItem(pg);
    say(!!l && stops === 1 && posts <= 2 && n >= 100 && n < 500 && !(await runLineText(pg)) && it.run && it.run.running === false, "Stop: one stop request, the people that arrived stay, no further page asked, the run line gone", { l, stops, posts, n, run: it && it.run });
    say(!errs.length, "0 page errors (stop)", errs);
  } catch (e) { say(false, "stop", String(e).slice(0, 200)); } await pg.close(); }

/* 3. a place alone runs, with its line */
{ const P = await page({ total: 120, line: "No job title, skill, keyword or company: these people are not ranked." }); const { pg, errs } = P;
  try { const c = await pg.evaluate(() => (document.querySelector("[data-s-read] .o01s-rn") || {}).innerText || "");
    await shot(pg, "place-only-confirm-1440"); await pg.click("[data-s-go]"); for (let t = 0; t < 40 && (await rows(pg)) < 120; t++) await pg.waitForTimeout(250); await pg.waitForTimeout(800);
    const l = await pg.evaluate(() => (document.querySelector(".o01sr-res [data-run-place]") || {}).innerText || ""), n = await rows(pg);
    say(/No job title, skill, keyword or company: these people are not ranked\./.test(c) && l.trim() === "No job title, skill, keyword or company: these people are not ranked." && n === 120, "a place alone: the run takes its 120 people, the line before the click and in the People card", { c, l, n });
    await shot(pg, "place-only-1440");
    say(!errs.length, "0 page errors (place alone)", errs);
  } catch (e) { say(false, "place alone", String(e).slice(0, 200)); } await pg.close(); }

console.log("RESULT " + (bad ? bad + " steps BAD" : "all steps OK"));
clearTimeout(kill); await b.close(); process.exit(bad ? 1 : 0);
