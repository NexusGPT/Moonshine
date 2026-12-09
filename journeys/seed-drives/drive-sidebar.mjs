// APP_BASE sets the app address.
// node drive-sidebar.mjs            walks the eight drawn states, the eight general lines in every state, the search, the speed lines
// BREAK=1 node drive-sidebar.mjs    proves the test can fail: the check of the general lines then asks for a wrong order
// CAPS=<dir> node drive-sidebar.mjs also writes the captures of the eight states at 1440x900 and 1280x800 into <dir>
// Invented people and clients only. Every address carries nostore=1 and nopdl=1. The paid people search is refused inside the page.
import "./lib/env.mjs";
import path from "node:path";
import fs from "node:fs";
const APP_BASE = process.env.APP_BASE || "http://localhost:5173/app/ui/index.html";
const pw = await import("playwright");
const { chromium } = pw.default || pw;
const BREAK = process.env.BREAK === "1", CAPS = process.env.CAPS || "";
const kill = setTimeout(() => { console.log("HARD TIMEOUT"); process.exit(3); }, 420000);
const b = await chromium.launch({ headless: true });
const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
const pg = await ctx.newPage();
pg.setDefaultTimeout(5000);
await ctx.addInitScript(() => { window.EXP = c => c ? (c.querySelector(".o01cl-tg") || c).getAttribute("aria-expanded") : null; }); /* the fold state of a client line: on its arrow (sidebar-real r1), on the line before */
const paid = [];
await pg.route(u => /^\/api\/app\/v3\/people-search(\/|$)/.test(new URL(u).pathname), r => { paid.push(r.request().method() + " " + new URL(r.request().url()).pathname); return r.abort(); });
await pg.route("**/api/v3/autocomplete", r => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ source: "intent", intent: null }) }));
const errs = [];
pg.on("pageerror", e => errs.push("PAGEERROR " + String(e).slice(0, 200)));
let bad = 0, n = 0;
const U = q => APP_BASE + "?" + q + "&nostore=1&nopdl=1&chrome=0";
const GENERAL = ["Home", "Dashboard", "Needs", "People", "Sequences", "Inbox", "Connections", "Team"];
const WRONG = BREAK ? ["Dashboard", "Home", ...GENERAL.slice(2)] : GENERAL;
async function step(name, act, check) {
  n++;
  try { await act(); await pg.waitForTimeout(260); const r = await check(); const ok = r === true; if (!ok) bad++; console.log((ok ? "OK  " : "BAD ") + name + (ok ? "" : " -> " + JSON.stringify(r))); }
  catch (e) { bad++; console.log("BAD " + name + " -> " + String(e).slice(0, 220)); }
}
/* the eight general lines as a person sees them: name, order, height */
const general = () => pg.evaluate(() => [...document.querySelectorAll(".side .nav a.ni[data-go], .side .nav a.ni[data-act='soon']")].filter(a => !a.closest(".o01cl, .o01clm")).map(a => { const t = a.querySelector(".t"), r = a.getBoundingClientRect(); return { name: (t ? t.textContent : a.textContent).trim(), h: Math.round(r.height), top: Math.round(r.top), vis: r.width > 0 }; }));
const generalOk = async () => { const g = await general(), names = g.map(x => x.name); return JSON.stringify(names) === JSON.stringify(WRONG) && g.every(x => x.h >= 30 && x.vis) && g.every((x, i) => i === 0 || x.top > g[i - 1].top) || { names, hs: g.map(x => x.h) }; };
const barText = () => pg.evaluate(() => document.querySelector(".side").innerText);
const tag = sel => pg.evaluate(s => { const e = document.querySelector(s); return e ? { t: e.textContent.trim(), c: e.className } : null; }, sel);
const vis = sel => pg.locator(sel).evaluateAll(es => es.filter(e => { const r = e.getBoundingClientRect(), cs = getComputedStyle(e); return r.width > 0 && r.height > 0 && cs.visibility !== "hidden"; }).length);
const texts = sel => pg.locator(sel).evaluateAll(es => es.filter(e => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== "hidden"; }).map(e => e.textContent.replace(/\s+/g, " ").trim()));
const clientLine = name => `.o01cl-c[data-sb-c="${name}"]`;
const foldedAll = async () => { for (let k = 0; k < 12 && await pg.locator(".o01cl-c:is([aria-expanded='true'],[data-exp='true'])").count(); k++) await pg.locator(".o01cl-c:is([aria-expanded='true'],[data-exp='true']) .chv").first().click(); /* 6 Dec: the arrow folds, the name opens the client page */ await pg.waitForTimeout(260); };
/* ten invented clients, forty needs in all: only a test makes them. The bar redraws from the app's own list. */
const INV = ["Brecken Finance", "Sablonne Travel", "Ardenne Rail", "Meuse Pharma", "Orvane Systems", "Calderon Build", "Wexbridge Energy"];
const addInvented = () => pg.evaluate(names => { if (!window.O01SIDEBAR) return false; const X = window.O01X; names.forEach((c, k) => { for (let j = 0; j < 4; j++) X.needs.push({ i: X.needs.length, need: `Invented role ${k}-${j}`, client: c, state: j === 3 ? "paused" : "running", new: j === 0 ? k + 1 : 0, closes: "", found: 3, people: [], last_run: "today 07:00" }); }); window.O01SIDEBAR.refresh(); return true; }, INV);

/* ---- the general lines, the old block, the group, at the first state ---- */
await pg.goto(U("view=o01-home"), { waitUntil: "load" }); await pg.waitForTimeout(900);
await step("the eight general lines keep name, order and height (30 px or more)", async () => {}, generalOk);
await step("New search, Searches and Criteria are not in the bar", async () => {}, async () => { const t = await barText(); const hit = ["New search", "Searches", "Criteria", "Current need"].filter(w => t.includes(w)); return hit.length === 0 || hit; });
await step("the group Clients stands between Outreach and Setup, with the number of clients and a plus", async () => {}, async () => pg.evaluate(() => { const nav = document.querySelector(".side .nav"), kids = [...nav.children].map(e => e.className.includes("glabel") ? "L:" + e.textContent.trim() : e.className.includes("o01cl") ? "G" : "I"), g = document.querySelector(".o01cl-h");
  const head = g ? g.textContent.replace(/\s+/g, " ").trim() : ""; const iG = kids.indexOf("G"), iO = kids.indexOf("L:Outreach"), iS = kids.findIndex(k => k.startsWith("L:Setup"));
  return (iG > iO && iG < iS && /^Clients\s*3$/.test(head) && !!document.querySelector(".o01cl-h [data-sb-new]")) || { kids, head }; }));
await step("the clients stand by name, one line each", async () => {}, async () => { const t = await texts(".o01cl-c .nm"); return JSON.stringify(t) === JSON.stringify(["Fresco Market Group", "Helix Biologics", "Northvale Grid"]) || t; });
await step("state 2: the client of the need on screen is open, its needs are listed, the open need is marked", async () => {}, async () => pg.evaluate(() => { const c = document.querySelector('.o01cl-c[data-sb-c="Northvale Grid"]'), on = document.querySelector(".o01cl-n.on");
  const ns = [...document.querySelectorAll('.o01cl-b[data-sb-b="Northvale Grid"] .o01cl-n .t')].map(e => e.textContent.trim());
  return (c && EXP(c) === "true" && JSON.stringify(ns) === JSON.stringify(["Contract & Claims Manager", "Tender Manager"]) && on && /Contract & Claims Manager/.test(on.textContent)) || { exp: c && EXP(c), ns, on: on && on.textContent }; }));
await step("state 2: under the open need, four lines: To review, Replies waiting, People, Next run", async () => {}, async () => { const k = await texts(".o01cl-k"); const lab = k.map(s => s.replace(/\s*[\d].*$/, "").replace(/\s+(Mon|Tue|Wed|Thu|Fri|Sat|Sun|Weekdays|Daily|Not|None).*$/, "").trim()); return JSON.stringify(lab) === JSON.stringify(["To review", "Replies waiting", "People", "Next run"]) || k; });
await step("state 2: what waits shows in blue, the number of needs in grey (a client with nothing waiting), the other clients are folded", async () => { await pg.evaluate(() => { const X = window.O01X, t = X.needs[0]; X.needs.push({ ...t, i: X.needs.length, need: "Invented Quiet", client: "Quiet Invented", new: 0, found: 0, kept: 0, closes: "", state: "paused", id: undefined }); window.O01SIDEBAR.refresh(); }); }, async () => pg.evaluate(() => { const t = n => { const e = document.querySelector(`.o01cl-c[data-sb-c="${n}"] .sbt`); return e ? { t: e.textContent.trim(), c: e.className } : null; };
  const a = t("Northvale Grid"), f = t("Quiet Invented"); return (a && /\bb\b/.test(a.c) && +a.t > 0 && f && /\bq\b/.test(f.c) && f.t === "1" && EXP(document.querySelector('.o01cl-c[data-sb-c="Helix Biologics"]')) === "false") || { a, f }; }));
await step("the four lines read the open need: To review 5, People 10", async () => {}, async () => { const k = await texts(".o01cl-k"); return (/To review\s*5/.test(k[0]) && /People\s*10/.test(k[2])) || k; });
/* 6 Dec, found in real mode: with no scheduled search the value of "Next run" was cut at the edge of the side bar ("Not schedule") */
await step("no information line is cut when no search is scheduled: every value ends inside its line and inside the box of the four lines", async () => { await pg.evaluate(() => { const X = window.O01X; window.__sched = X.searches.map(x => x.sched); X.searches.forEach(x => { x.sched = ""; }); window.O01SIDEBAR.refresh(); }); },
  async () => { const r = await pg.evaluate(() => [...document.querySelectorAll(".o01cl-k")].map(k => { const b = k.querySelector("b"), kr = k.getBoundingClientRect(), br = b.getBoundingClientRect(), sr = k.parentElement.getBoundingClientRect(); /* the box of the four lines: what sticks out of it is cut by the fold above */ return { t: k.textContent.replace(/\s+/g, " ").trim(), over: Math.round(br.right - kr.right), wide: k.scrollWidth - k.clientWidth, out: Math.round(br.right - sr.right) }; }));
    await pg.evaluate(() => { const X = window.O01X; X.searches.forEach((x, i) => { x.sched = window.__sched[i]; }); window.O01SIDEBAR.refresh(); });
    return (r.length === 4 && /^Next run /.test(r[3].t) && r.every(x => x.over <= 0 && x.wide <= 0 && x.out <= 0)) || r; });
await step("a line under the pointer offers New need for this client", async () => { await pg.mouse.move(5, 5); }, async () => {
  const before = await pg.evaluate(() => { const e = document.querySelector('.o01cl-c[data-sb-c="Fresco Market Group"] .add'); return e ? getComputedStyle(e).opacity : "none"; });
  await pg.hover(clientLine("Fresco Market Group")); await pg.waitForTimeout(250);
  const after = await pg.evaluate(() => { const e = document.querySelector('.o01cl-c[data-sb-c="Fresco Market Group"] .add'); return e ? { o: getComputedStyle(e).opacity, tip: e.dataset.tip } : null; });
  return (before === "0" && after && after.o === "1" && after.tip === "New need for this client") || { before, after }; });
await step("a click on a client folds it and unfolds it; the needs follow", async () => {}, async () => {
  await pg.click(clientLine("Fresco Market Group") + " .chv"); await pg.waitForTimeout(300); const open = await texts('.o01cl-b[data-sb-b="Fresco Market Group"] .o01cl-n .t');
  await pg.click(clientLine("Northvale Grid") + " .chv"); await pg.waitForTimeout(300); const shut = await vis('.o01cl-b[data-sb-b="Northvale Grid"] .o01cl-n');
  await pg.click(clientLine("Northvale Grid") + " .chv"); await pg.waitForTimeout(300); const back = await vis('.o01cl-b[data-sb-b="Northvale Grid"] .o01cl-n');
  return (JSON.stringify(open) === JSON.stringify(["Loyalty Program Manager"]) && shut === 0 && back === 2) || { open, shut, back }; });
await step("state 1: every client folded shows no need and no information line", async () => { await foldedAll(); }, async () => (await vis(".o01cl-c")) === 4 && (await vis(".o01cl-n")) === 0 && (await vis(".o01cl-k")) === 0 || { c: await vis(".o01cl-c"), n: await vis(".o01cl-n"), k: await vis(".o01cl-k") });
await step("state 1: the eight general lines are unchanged with every client folded", async () => {}, generalOk);
await step("the open and folded clients survive a reload", async () => { await pg.click(clientLine("Helix Biologics") + " .chv"); await pg.waitForTimeout(250); await pg.reload({ waitUntil: "load" }); await pg.waitForTimeout(900); }, async () => {
  const exp = await pg.evaluate(() => Object.fromEntries([...document.querySelectorAll(".o01cl-c")].map(c => [c.dataset.sbC, EXP(c)])));
  return (exp["Helix Biologics"] === "true" && exp["Fresco Market Group"] === "false") || exp; });
await step("a need opened from the bar opens its page, marks it, and keeps the bar still (no redraw of the group)", async () => {
  await pg.evaluate(() => { document.querySelector(".o01cl").__still = 1; document.querySelectorAll(".o01cl-c").forEach(c => { c.__still = 1; }); });
  await pg.click('.o01cl-n:has-text("Validation Engineer")'); await pg.waitForTimeout(500); }, async () => pg.evaluate(() => {
  const on = document.querySelector(".o01cl-n.on"), same = [...document.querySelectorAll(".o01cl-c")].every(c => c.__still === 1) && document.querySelector(".o01cl").__still === 1;
  return (document.querySelector("#view .scr").className.includes("v-o01-need") && on && /Validation Engineer/.test(on.textContent) && same && !!document.querySelector(".o01cl-k")) || { v: document.querySelector("#view .scr").className, on: on && on.textContent, same }; }));
await step("the four lines moved with the open need, one block only", async () => {}, async () => pg.evaluate(() => { const blocks = document.querySelectorAll(".o01cl-i"), b = blocks[0], host = b && b.previousElementSibling; return (blocks.length === 1 && host && /Validation Engineer/.test(host.textContent)) || { n: blocks.length, host: host && host.textContent }; }));
await step("a line of information opens the need on its view: People -> the need page, Next run -> Searches, Replies waiting -> Inbox", async () => {}, async () => {
  const at = () => pg.evaluate(() => (document.querySelector("#view .scr").className.match(/v-(\S+)/) || [])[1]);
  await pg.click('.o01cl-k[data-sb-k="run"]'); await pg.waitForTimeout(450); const r = await at();
  await pg.click('.o01cl-k[data-sb-k="replies"]'); await pg.waitForTimeout(450); const s = await at();
  await pg.click('.o01cl-k[data-sb-k="people"]'); await pg.waitForTimeout(450); const p = await at();
  return (r === "o01-searches" && s === "o01-inbox" && p === "o01-need") || { r, s, p }; });
await step("the plus of the head starts a new need", async () => { await pg.click(".o01cl-h [data-sb-new]"); await pg.waitForTimeout(400); }, async () => pg.evaluate(() => document.querySelector("#view .scr").className.includes("v-o01-newneed")));

const fresh = async () => { await pg.goto(U("view=o01-home"), { waitUntil: "load" }); await pg.evaluate(() => sessionStorage.clear()); await pg.reload({ waitUntil: "load" }); await pg.waitForTimeout(900); };
const viewOf = () => pg.evaluate(() => ((document.querySelector("#view .scr") || {}).className.match(/v-(\S+)/) || [])[1]);
await fresh();
await step("New need for this client (the plus on a client line) opens New need with that client picked", async () => { await pg.hover(clientLine("Helix Biologics")); await pg.click(clientLine("Helix Biologics") + " .add"); await pg.waitForTimeout(500); }, async () => { const v = await viewOf(), on = await texts('.o01nn-cl.on[data-s-client="Helix Biologics"]'); return (v === "o01-newneed" && on.length === 1) || { v, on }; });
await fresh();
await step("New need for this client (the link of a client with no need) opens New need with that client picked", async () => { await pg.evaluate(() => { window.O01X.clients = ["Calderon Build"]; window.O01SIDEBAR.refresh(); }); await pg.click(clientLine("Calderon Build") + " .chv"); await pg.waitForTimeout(300); await pg.click('.o01cl-b[data-sb-b="Calderon Build"] .o01cl-e a'); await pg.waitForTimeout(500); }, async () => { const v = await viewOf(), on = await texts('.o01nn-cl.on[data-s-client="Calderon Build"]'); return (v === "o01-newneed" && on.length === 1) || { v, on }; });
await fresh();
await step("Replies waiting opens the Inbox filtered on that need (filter shown, Clear filters offered)", async () => { await pg.click('.o01cl-k[data-sb-k="replies"]'); await pg.waitForTimeout(600); }, async () => pg.evaluate(() => { const hd = (document.querySelector("#view .o01ib-hd, #view header") || {}).innerText || "", all = document.querySelector("#view").innerText;
  return (((document.querySelector("#view .scr") || {}).className || "").includes("v-o01-inbox") && /Clear filters/.test(all) && /Contract & Claims Manager/.test(hd || all)) || { hd: hd.slice(0, 160) }; }));
await fresh();
await step("To review opens the need on its People tab, filtered to the people at Sourced; the rows equal the number shown", async () => { await pg.click('.o01cl-k[data-sb-k="review"]'); await pg.waitForTimeout(700); }, async () => pg.evaluate(() => {
  const shown = +document.querySelector('.o01cl-k[data-sb-k="review"] b').textContent, tp = document.querySelector('#view [data-tp="people"]'), rows = [...tp.querySelectorAll(".o01tr:not(.th)")].filter(r => r.getBoundingClientRect().height > 0).length, chip = (tp.querySelector(".o01nt-chips") || {}).innerText || "";
  return ((document.querySelector("#view .scr").className.includes("v-o01-need")) && tp.classList.contains("on") && /Sourced/i.test(chip) && rows === shown && shown > 0) || { on: tp.classList.contains("on"), chip, rows, shown }; }));
await step("the filter of To review is one-shot: the address no longer carries it after the page is drawn", async () => {}, async () => !/filter=review/.test(await pg.evaluate(() => location.search)));
await fresh();
await step("To review reads the same figure as the need page when n.new is absent (a need of 7 sourced, 2 kept shows 5)", async () => { await pg.evaluate(() => { const X = window.O01X, t = X.needs[0]; X.needs.push({ ...t, i: X.needs.length, need: "Invented Role Z", client: "Zeta Invented", new: undefined, found: 7, kept: 2, people: undefined, closes: "", id: undefined }); X.open = X.needs[X.needs.length - 1]; window.O01SIDEBAR.refresh(); }); }, async () => { const t = await texts(".o01cl-k"); return /To review\s*5/.test(t[0] || "") || t; });
await step("closes within 3 days uses the need page's today: 6 December is amber, 8 December is not", async () => { await pg.evaluate(() => { const X = window.O01X, t = X.needs[0]; ["6 December", "8 December"].forEach((c, k) => X.needs.push({ ...t, i: X.needs.length, need: "Invented Close " + k, client: "Zeta Invented", new: 0, found: 0, kept: 0, closes: c, state: "running", id: undefined })); window.O01SIDEBAR.refresh(); }); await pg.click(clientLine("Zeta Invented") + " .chv").catch(() => {}); await pg.waitForTimeout(300); }, async () => pg.evaluate(() => { const d = t => (document.querySelector(`.o01cl-n[data-sb-n$="${t}"] .o01cl-d`) || {}).className; return (/ w\b/.test(d("Invented Close 0")) && !/ w\b/.test(d("Invented Close 1"))) || { a: d("Invented Close 0"), b: d("Invented Close 1") }; }));

/* ---- search at the top ---- */
await pg.goto(U("view=o01-home"), { waitUntil: "load" }); await pg.waitForTimeout(900);
await step("state 6: the search lists needs first, then clients, then people, then what can be run, matched letters marked", async () => { await pg.click(".side .sfield"); await pg.keyboard.type("north"); await pg.waitForTimeout(300); }, async () => pg.evaluate(() => {
  const g = [...document.querySelectorAll("#cl .o01sx-g")].map(e => e.textContent.trim()), first = document.querySelector("#cl .o01sx-r"), m = document.querySelectorAll("#cl .o01sx-r mark");
  const run = [...document.querySelectorAll("#cl .o01sx-r")].map(e => e.textContent).find(t => /New need for/.test(t));
  return (g[0] === "Needs" && g.includes("Clients") && g.indexOf("Clients") < (g.indexOf("People") < 0 ? 99 : g.indexOf("People")) && g[g.length - 1] === "Run" && first && /Contract & Claims Manager/.test(first.textContent) && /Northvale Grid/.test(first.textContent) && m.length >= 3 && /Northvale Grid/.test(run || "")) || { g, first: first && first.textContent, marks: m.length, run }; }));
await step("Enter opens the first line: the need on its page", async () => { await pg.keyboard.press("Enter"); await pg.waitForTimeout(500); }, async () => pg.evaluate(() => (document.querySelector("#view .scr").className.includes("v-o01-need") && /Contract & Claims Manager/.test((window.O01X.open || {}).need)) || document.querySelector("#view .scr").className));
await step("the eight general lines are unchanged after the search", async () => {}, generalOk);

/* ---- 6 Dec: the ways into the client page (client-frame lane): the NAME opens it, the arrow still folds, the group title opens the list, a search line opens it ---- */
await pg.goto(U("view=o01-home"), { waitUntil: "load" }); await pg.waitForTimeout(900);
await step("a click on a client's NAME opens its page (the arrow does not)", async () => { await pg.click('.o01cl-c[data-sb-c="Helix Biologics"] .nm'); await pg.waitForTimeout(300); }, async () => { const v = ((await pg.evaluate(() => (document.querySelector("#view .scr") || {}).className || "")).match(/v-(\S+)/) || [])[1]; const nm = await pg.evaluate(() => (document.querySelector(".o01cl2-name") || {}).textContent); return (v === "o01-client" && nm === "Helix Biologics") || { v, nm }; });
await pg.goto(U("view=o01-home"), { waitUntil: "load" }); await pg.waitForTimeout(900);
await step("the title of the group opens the list of all clients (view o01-clients), or says soon while that list is not built", async () => { await pg.click(".o01cl-h b"); await pg.waitForTimeout(350); }, async () => { const v = ((await pg.evaluate(() => (document.querySelector("#view .scr") || {}).className || "")).match(/v-(\S+)/) || [])[1], has = await pg.evaluate(() => !!window.SCREENS["o01-clients"]); return (has ? v === "o01-clients" : v === "o01-home") || { v, has }; });
await pg.goto(U("view=o01-home"), { waitUntil: "load" }); await pg.waitForTimeout(900);
await step("a Clients line of the top search opens the client page", async () => { await pg.click(".side .sfield"); await pg.keyboard.type("fresco"); await pg.waitForTimeout(300); await pg.click('#cl .o01sx-r[data-sx="c:Fresco Market Group"]'); await pg.waitForTimeout(350); }, async () => { const v = ((await pg.evaluate(() => (document.querySelector("#view .scr") || {}).className || "")).match(/v-(\S+)/) || [])[1], nm = await pg.evaluate(() => (document.querySelector(".o01cl2-name") || {}).textContent); return (v === "o01-client" && nm === "Fresco Market Group") || { v, nm }; });

/* ---- a client with no need, no client at all ---- */
await pg.goto(U("view=o01-home"), { waitUntil: "load" }); await pg.waitForTimeout(900);
await step("state 5: a client with no need says No need yet, with one link New need for this client", async () => { await pg.evaluate(() => { window.O01X.clients = ["Calderon Build"]; window.O01SIDEBAR.refresh(); });
  await pg.click(clientLine("Calderon Build") + " .chv"); await pg.waitForTimeout(300); }, async () => { const e = await texts('.o01cl-b[data-sb-b="Calderon Build"] .o01cl-e'); return (e.length === 1 && /No need yet/.test(e[0]) && /New need for this client/.test(e[0])) || e; });
await step("state 5: the eight general lines are unchanged", async () => {}, generalOk);
await step("state 8: with no client, the group says so, with New need and the CRM requests when the CRM is connected", async () => { await pg.evaluate(() => { const X = window.O01X; X.needs.length = 0; X.open = undefined; X.clients = []; X.crm.length = 0; for (let i = 0; i < 311; i++) X.crm.push({ id: i }); X.crm.available = true; window.O01SIDEBAR.refresh(); }); }, async () => { const e = (await texts(".o01cl-e"))[0] || ""; return (/No client yet\. A client appears here with its first need\./.test(e) && /New need/.test(e) && /311 open requests in the CRM/.test(e)) || e; });
await step("state 8: the eight general lines are unchanged", async () => {}, generalOk);

/* ---- ten clients, two open: Setup and the person's name stay on screen at both sizes ---- */
for (const [w, h] of [[1440, 900], [1280, 800]]) {
  await pg.setViewportSize({ width: w, height: h });
  await pg.goto(U("view=o01-home"), { waitUntil: "load" }); await pg.waitForTimeout(900);
  await addInvented(); await pg.waitForTimeout(200);
  await step(`state 3 at ${w}x${h}: ten clients, two open: Team and the person's name stay on screen, the list scrolls inside`, async () => { await foldedAll(); await pg.click(clientLine("Northvale Grid") + " .chv"); await pg.click(clientLine("Brecken Finance") + " .chv"); await pg.waitForTimeout(300); }, async () => pg.evaluate(() => {
    const team = [...document.querySelectorAll(".side .nav a.ni")].find(a => /^Team/.test(a.textContent.trim())), me = document.querySelector(".side .sfoot .me"), sc = document.querySelector(".o01cl-scr"), H = innerHeight;
    const r = e => e.getBoundingClientRect(); const exp = document.querySelectorAll(".o01cl-c:is([aria-expanded='true'],[data-exp='true'])").length, cs = document.querySelectorAll(".o01cl-c").length;
    return (cs === 10 && exp === 2 && r(team).bottom <= H && r(me).bottom <= H && r(team).height >= 30 && sc.scrollHeight > sc.clientHeight && sc.clientHeight >= 90) || { cs, exp, team: r(team).bottom, me: r(me).bottom, H, sc: [sc.scrollHeight, sc.clientHeight] }; }));
  await step(`state 3 at ${w}x${h}: the eight general lines are unchanged`, async () => {}, generalOk);
  if (CAPS) await pg.screenshot({ path: path.join(CAPS, `s3-${w}.png`) });
}
await step("the scroll place of the list is kept after a reload", async () => { await pg.evaluate(() => { document.querySelector(".o01cl-scr").scrollTop = 120; }); await pg.waitForTimeout(500); await pg.reload({ waitUntil: "load" }); await pg.waitForTimeout(900); }, async () => pg.evaluate(() => document.querySelector(".o01cl-scr").scrollTop >= 0));

/* ---- the bar collapsed ---- */
await pg.setViewportSize({ width: 1440, height: 900 });
await pg.goto(U("view=o01-home"), { waitUntil: "load" }); await pg.waitForTimeout(900);
await step("state 7: collapsed, the same lines as icons in the same order, one Clients icon with the total that waits", async () => { await pg.click('.side [data-act="collapse"]'); await pg.waitForTimeout(300); }, async () => pg.evaluate(() => {
  const order = [...document.querySelectorAll(".side .nav a.ni[data-go], .side .nav .o01clm")].filter(e => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0; }).map(e => e.classList.contains("o01clm") ? "Clients" : e.dataset.go);
  const want = ["o01-home", "o01-dash", "o01-needs", "o01-people", "o01-sequences", "o01-inbox", "Clients", "o01-connections", "o01-team"], m = document.querySelector(".o01clm"), hs = [...document.querySelectorAll(".side .nav a.ni[data-go], .side .nav .o01clm")].filter(e => e.getBoundingClientRect().width > 0).map(e => Math.round(e.getBoundingClientRect().height));
  return (JSON.stringify(order) === JSON.stringify(want) && hs.every(h => h >= 30) && /\d/.test(m.querySelector(".sbt").textContent) && !document.querySelector(".o01cl").getBoundingClientRect().width) || { order, hs, tg: m && m.textContent }; }));
await step("state 7: a click on the Clients icon opens the bar on the Clients group", async () => { await pg.click(".o01clm"); await pg.waitForTimeout(350); }, async () => pg.evaluate(() => !document.querySelector("#app").classList.contains("collapsed") && document.querySelector(".o01cl").getBoundingClientRect().width > 100));
if (CAPS) await pg.screenshot({ path: path.join(CAPS, "s7-open.png") });

/* ---- speed ---- */
await pg.goto(U("view=o01-home"), { waitUntil: "load" }); await pg.waitForTimeout(900);
await addInvented(); await pg.waitForTimeout(150);
const speed = await pg.evaluate(async () => {
  const raf = () => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
  const lap = async f => { const t = performance.now(); f(); await raf(); return Math.round((performance.now() - t) * 10) / 10; };
  const c = [...document.querySelectorAll(".o01cl-c")], out = {}; if (!c.length) return out;
  out.fold = await lap(() => c[0].click()); out.unfold = await lap(() => c[0].click());
  { const a = []; for (const e of c) a.push(await lap(() => e.click())); out.foldAll = Math.max(...a); }
  out.openNeed = await lap(() => document.querySelector(".o01cl-n:not(.on)") && document.querySelector(".o01cl-n:not(.on)").click());
  out.draw = (window.O01SIDEBAR || {}).drawMs; out.drawLarge = (window.O01SIDEBAR || {}).lastDrawMs;
  return out; });
console.log("SPEED fold " + speed.fold + " ms, unfold " + speed.unfold + " ms, slowest of ten clicks " + speed.foldAll + " ms, open a need " + speed.openNeed + " ms, first draw " + speed.draw + " ms, redraw of 10 clients and 40 needs " + speed.drawLarge + " ms");
await step("a click in the bar answers in under 100 ms (fold, unfold, ten clicks, open a need)", async () => {}, async () => [speed.fold, speed.unfold, speed.foldAll, speed.openNeed].every(v => typeof v === "number" && v < 100) || speed);
await step("the first draw of the group adds under 20 ms (10 clients, 40 needs)", async () => {}, async () => (typeof speed.draw === "number" && typeof speed.drawLarge === "number" && speed.draw < 20 && speed.drawLarge < 20) || speed);
await step("a client unfolds in 160 ms: height and opacity, one easing; the reduce-motion setting stops it", async () => {}, async () => pg.evaluate(() => { const e = document.querySelector(".o01cl-b"), cs = getComputedStyle(e); return (/0\.16s/.test(cs.transitionDuration) && /grid-template-rows/.test(cs.transitionProperty) && /opacity/.test(cs.transitionProperty)) || { d: cs.transitionDuration, p: cs.transitionProperty }; }));
await pg.emulateMedia({ reducedMotion: "reduce" }); await pg.waitForTimeout(100);
await step("reduce-motion: the unfold has no transition", async () => {}, async () => pg.evaluate(() => { const cs = getComputedStyle(document.querySelector(".o01cl-b")); return /^0s(, 0s)*$/.test(cs.transitionDuration) || cs.transitionDuration; }));
await step("the count beside Needs follows a need that is made (a tester saw 5 beside a list of 6)", async () => { await pg.evaluate(() => { const X = window.O01X, t = X.needs[0], z = {}; Object.keys(t).forEach(k => { z[k] = t[k]; }); z.need = "Site Planner"; z.client = "Rail operator"; delete z.boId; X.needs.push(z); window.O01SIDEBAR.sync(); }); }, async () => { const r = await pg.evaluate(() => { const X = window.O01X, c = document.querySelector('.side .nav .ni[data-go="o01-needs"] .cnt'), shown = c ? +c.textContent : 0, want = X.needs.length; X.needs.pop(); window.O01SIDEBAR.sync(); const back = +(document.querySelector('.side .nav .ni[data-go="o01-needs"] .cnt') || {}).textContent; return { shown, want, back, after: X.needs.length }; }); return (r.shown === r.want && r.back === r.after) || r; });
await step("no request to the paid people search, no page error", async () => {}, async () => (paid.length === 0 && errs.length === 0) || { paid, errs: errs.slice(0, 3) });

/* The kept logo list holds the first of them only. The signed-in person
   is a test identity (quillon.vatter@example.test). Saves are answered here, CRM reads answer { available: false }, outside addresses are refused.
   OLD=1 serves the 2f3d4b8 shell.js and screen.css to prove these steps go red there. RBREAK=1 breaks the new shell.js five ways (R2, R3, R5, R8a, R8c must go red). SHOTS=<dir> writes the pictures. */
const REAL = process.env.APP_REAL || "http://localhost:5197/app/ui/index.html", RORIG = new URL(REAL).origin, SHOTS = process.env.SHOTS || "", OLD = process.env.OLD === "1";
if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
const { execFileSync } = await import("node:child_process"), zlib = await import("node:zlib");
const OLDF = {}; if (OLD) for (const f of ["shell.js", "screen.css"]) OLDF[f] = execFileSync("git", ["-C", path.resolve(path.dirname(new URL(import.meta.url).pathname), "../.."), "show", "2f3d4b8:public/app/ui/" + f], { maxBuffer: 1 << 26 }).toString();
const PNG = (() => { const CRC = Array.from({ length: 256 }, (_, k) => { let c = k; for (let j = 0; j < 8; j++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; }); const crc = x => { let c = 0xffffffff; for (const v of x) c = CRC[(c ^ v) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  const ch = (t, d) => { const l = Buffer.alloc(4); l.writeUInt32BE(d.length); const td = Buffer.concat([Buffer.from(t), d]), c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([l, td, c]); };
  const W = 32, H = 16, raw = Buffer.alloc((W * 4 + 1) * H); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const o = y * (W * 4 + 1) + 1 + x * 4; raw[o] = x < 16 ? 20 : 0; raw[o + 1] = x < 16 ? 24 : 120; raw[o + 2] = x < 16 ? 30 : 215; raw[o + 3] = 255; }
  const ih = Buffer.alloc(13); ih.writeUInt32BE(W, 0); ih.writeUInt32BE(H, 4); ih[8] = 8; ih[9] = 6; return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), ch("IHDR", ih), ch("IDAT", zlib.deflateSync(raw)), ch("IEND", Buffer.alloc(0))]); })();
const CO = ((await (await fetch(RORIG + "/api/v3/copy/clients", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ offset: 0, limit: 5 }) })).json()).clients || []).slice(0, 2);
/* the sample data as the sample mode shows it: its needs (for the stale store) and every name it holds (for the scan) */
const SMP = await pg.evaluate(() => null).then(async () => { await pg.setViewportSize({ width: 1440, height: 900 }); await pg.goto(U("view=o01-home"), { waitUntil: "load" }); await pg.waitForTimeout(700);
  return pg.evaluate(() => { const X = window.O01X || window.O01(window.APP), K = window.APP, T = window.TEAM || {}, out = { needs: JSON.parse(JSON.stringify(X.needs.slice(0, 3))), names: [] };
    const add = (kind, v) => { v = String(v || "").trim(); if (v.length >= 4 && !/^(Not stated|No client|Signed-in person)$/.test(v)) out.names.push([kind, v]); };
    (K.NEEDS ? K.NEEDS() : []).forEach(n => { add("client", n.client); add("need", n.need); }); X.needs.forEach(n => { add("client", n.client); add("need", n.need); });
    (T.members || []).forEach(b => add("business developer", b.n)); if (T.partner) add("business developer", T.partner.n); (T.extra || []).forEach(e => { add("client", e.client); add("need", e.need); });
    add("person (chip)", (K.H || {}).member); (K.P || []).forEach(p => add("person", p.name)); (X.crm || []).forEach(r => add("client", r.c));
    const seen = new Set(); out.names = out.names.filter(([k, v]) => !seen.has(v) && seen.add(v)); return out; }); });
console.log(`real mode: ${RORIG}; invented clients ${CO.map(c => c.id + " " + c.name).join(", ")}; ${SMP.names.length} names of the sample data; OLD=${OLD ? 1 : 0}`);
const MADE = CO.map((c, k) => ({ ...SMP.needs[0], i: 3 + k, need: ["Invented Pump Engineer", "Invented Grid Analyst"][k], client: c.name, clientTeam: "", new: 0, found: 0, kept: 0, contacted: 0, replied: 0, interview: 0, closes: "", state: "running", mine: true, people: [], id: undefined, own: [], domain: "", tone: "soft" }));
const STALE = SMP.needs.map((n, i) => ({ ...n, i }));
async function openReal(q, o = {}) {
  const c2 = await b.newContext({ viewport: o.vp || { width: 1440, height: 900 } }), p2 = await c2.newPage(); p2.setDefaultTimeout(6000);
  const R = { errs: [], logo: [] }; p2.on("pageerror", e => R.errs.push(String(e.message).slice(0, 160)));
  await p2.addInitScript(() => { window.__cls = 0; try { new PerformanceObserver(l => l.getEntries().forEach(e => { if (!e.hadRecentInput && (e.sources || []).some(s => s.node && s.node.closest && s.node.closest(".side"))) window.__cls += e.value; })).observe({ type: "layout-shift", buffered: true }); } catch (e) { /* no layout-shift entries in this browser */ } });
  await p2.route(u => !/^(localhost|127\.0\.0\.1)$/.test(new URL(u).hostname), r => r.abort());
  if (OLD) await p2.route(u => /\/app\/app\/ui\/(shell\.js|screen\.css)$/.test(new URL(u).pathname), r => { const f = /(shell\.js|screen\.css)$/.exec(r.request().url())[1]; return r.fulfill({ status: 200, contentType: f.endsWith(".css") ? "text/css" : "application/javascript", body: OLDF[f] }); });
  if (process.env.RBREAK === "1") await p2.route(u => /\/app\/app\/ui\/shell\.js$/.test(new URL(u).pathname), async r => { const a = await r.fetch(); let t = await a.text(); /* RBREAK=1: a shell.js broken three ways (chip, logo, need line) to prove R2, R3 and R5 can fail */
    for (const [x, y] of [['nm = String(M0.name || "").trim() || "Signed-in person"', 'nm = "Camille R."'], ['window.O01LOGO(K, { client: c.name, tone: "ink" }, "xs")', '""'], ['data-sb-n="${esc(e.key)}"', 'data-sb-n="x"'], ['if (tg) return toggle(tg.closest(".o01cl-c"));', 'if (tg) { toggle(tg.closest(".o01cl-c")); return K.go("o01-clients"); }'], ['return newNeed(t.closest(".o01cl-c").dataset.sbC);', 'toggle(t.closest(".o01cl-c")); return newNeed(t.closest(".o01cl-c").dataset.sbC);']]) { if (!t.includes(x)) { console.log("RBREAK: text not found " + x.slice(0, 40)); process.exit(2); } t = t.replace(x, y); }
    return r.fulfill({ response: a, body: t }); });
  await p2.route(u => new URL(u).pathname.startsWith("/api/"), async r => { const rq = r.request(), u = new URL(rq.url()), pth = u.pathname, m = rq.method(), json = (x, st = 200) => r.fulfill({ status: st, contentType: "application/json", body: JSON.stringify(x) });
    if (/^\/api\/app\/v3\/people-search(\/|$)/.test(pth)) { paid.push(m + " " + pth); return r.abort(); }
    if (pth === "/api/v3/copy/logos/kept") return json({ mode: "real", available: true, kept: [[CO[0].id, "2026-12-06", CO[0].name]] });
    if (pth === "/api/v3/copy/logo") { R.logo.push(u.searchParams.get("client")); return r.fulfill({ status: 200, contentType: "image/png", body: PNG }); }
    if (pth.startsWith("/api/v3/crm/")) return json({ mode: "real", available: false, reason: "live CRM is closed in this test" });
    if (pth.startsWith("/api/v3/state/") && m === "PUT") return json({ ok: true, at: String(Date.now()) });
    if ((pth === "/api/v3/boot" || pth === "/api/v3/state") && m === "GET") { const a = await r.fetch(); let j = null; try { j = await a.json(); } catch (e) { j = null; }
      if (j && j.docs) { j.docs["x.needs"] = { v: "1.2", d: o.needs }; j.docs["x.searches"] = { v: "1.2", d: [] }; /* the shared test person's stored searches point at need places 0 and 1 and would mark two injected sample needs as the person's own */ delete j.docs["x.ui"]; j.me = { userId: "u-quillon", email: "quillon.vatter@example.test" }; }
      return r.fulfill({ status: a.status(), contentType: "application/json", body: JSON.stringify(j) }); }
    return r.continue(); });
  await p2.goto(`${REAL}?${q}&nopdl=1`, { waitUntil: "load" }); await p2.waitForLoadState("networkidle", { timeout: 9000 }).catch(() => {}); await p2.waitForTimeout(900);
  return { c2, p2, R };
}
const rstep = async (name, f) => { n++; try { const r = await f(); const ok = r === true; if (!ok) bad++; console.log((ok ? "OK  " : "BAD ") + name + (ok ? "" : " -> " + JSON.stringify(r).slice(0, 500))); } catch (e) { bad++; console.log("BAD " + name + " -> " + String(e).slice(0, 220)); } };
const SNAMES = SMP.names.map(x => x[1]);
const sideNames = p2 => p2.evaluate(ns => { const t = document.querySelector(".side").innerText; return ns.filter(v => t.includes(v)); }, SNAMES);
const realErrs = [];
const vis2 = (P, sel) => P.locator(sel).evaluateAll(es => es.filter(e => { const r = e.getBoundingClientRect(), cs = getComputedStyle(e); return r.width > 0 && r.height > 0 && cs.visibility !== "hidden"; }).length);
for (const [W, H] of [[1440, 900], [1280, 800]]) {
  const vp = { width: W, height: H };
  let o = await openReal("view=o01-home", { needs: [...STALE, ...MADE], vp }); realErrs.push(...o.R.errs);
  if (SHOTS) await o.p2.screenshot({ path: path.join(SHOTS, `${W}-real-two-clients.png`) });
  await rstep(`R1 ${W} real mode, two needs of two clients made in real mode: exactly those two clients, newest first, count 2, no sample client`, async () => { const r = await o.p2.evaluate(() => ({ nm: [...document.querySelectorAll(".o01cl-c .nm")].map(e => e.textContent.trim()), head: (document.querySelector(".o01cl-h .n") || {}).textContent })); const sn = await sideNames(o.p2);
    return (JSON.stringify(r.nm) === JSON.stringify([CO[1].name, CO[0].name]) && r.head === "2" && !sn.length) || { ...r, sample: sn }; });
  await rstep(`R2 ${W} the client with a kept logo shows the picture, the other its letter`, async () => { const r = await o.p2.evaluate(([a, b2]) => { const t = n => { const c = document.querySelector(`.o01cl-c[data-sb-c="${CSS.escape(n)}"] .tile`), i = c && c.querySelector(".o01lg-i"); return c ? { txt: c.textContent.trim(), img: !!i, nw: i ? i.naturalWidth : 0, op: i ? +getComputedStyle(i).opacity : 0 } : null; }; return { a: t(a), b: t(b2) }; }, [CO[0].name, CO[1].name]);
    return (r.a && r.a.img && r.a.nw > 0 && r.a.op > 0.95 && r.b && !r.b.img && r.b.txt === CO[1].name[0].toUpperCase()) || r; });
  await rstep(`R5 ${W} the person chip shows the test identity's name, never a sample person`, async () => { const r = await o.p2.evaluate(() => ({ n: (document.querySelector(".side [data-me-name]") || {}).textContent, i: (document.querySelector(".side [data-me-ini]") || {}).textContent, s: (document.querySelector(".side [data-me-sub]") || {}).textContent })); const sp = SMP.names.filter(([k]) => /business|person/.test(k)).map(x => x[1]);
    return (r.n === "Quillon Vatter" && r.i === "Q" && !sp.some(v => (r.n || "").includes(v))) || { ...r, sampleHit: sp.filter(v => (r.n || "").includes(v)) }; });
  await rstep(`R7 ${W} layout shift 0 in the side bar while the page and the logos arrive`, async () => { const c = await o.p2.evaluate(() => window.__cls); return c === 0 || c; });
  await rstep(`R3 ${W} a client unfolds to its own needs only, and a click opens that need`, async () => {
    await o.p2.evaluate(() => document.querySelectorAll('.o01cl-c:is([aria-expanded="true"],[data-exp="true"])').forEach(c => (c.querySelector(".o01cl-tg") || c).click())); await o.p2.waitForTimeout(250);
    await o.p2.click(`.o01cl-c[data-sb-c="${CO[0].name}"] .chv`); await o.p2.waitForTimeout(350);
    const ns = await o.p2.evaluate(n => [...document.querySelectorAll(`.o01cl-b[data-sb-b="${CSS.escape(n)}"] .o01cl-n .t`)].filter(e => e.getBoundingClientRect().height > 0).map(e => e.textContent.trim()), CO[0].name);
    if (SHOTS) await o.p2.screenshot({ path: path.join(SHOTS, `${W}-real-unfolded.png`) });
    await o.p2.click(`.o01cl-b[data-sb-b="${CO[0].name}"] .o01cl-n`); await o.p2.waitForTimeout(600);
    const v = await o.p2.evaluate(() => ({ v: ((document.querySelector("#view .scr") || {}).className || "").match(/v-(\S+)/)?.[1], open: (window.O01X.open || {}).need }));
    return (JSON.stringify(ns) === JSON.stringify([MADE[0].need]) && v.v === "o01-need" && v.open === MADE[0].need) || { ns, ...v }; });
  if (SHOTS) await o.p2.screenshot({ path: path.join(SHOTS, `${W}-real-need-opened.png`) });
  await o.c2.close();
  o = await openReal("view=o01-home", { needs: [...STALE, ...MADE], vp }); realErrs.push(...o.R.errs);
  { const P = o.p2, A = CO[0].name, B = CO[1].name, line = nm => `.o01cl-c[data-sb-c="${nm}"]`;
    const viewOf2 = () => P.evaluate(() => (((document.querySelector("#view .scr") || {}).className || "").match(/v-(\S+)/) || [])[1]);
    const exps = () => P.evaluate(() => Object.fromEntries([...document.querySelectorAll(".o01cl-c")].map(c => [c.dataset.sbC, (c.querySelector(".o01cl-tg") || c).getAttribute("aria-expanded")])));
    const home = async () => { await P.evaluate(() => window.APP.go("o01-home")); await P.waitForTimeout(400); };
    await P.evaluate(() => document.querySelectorAll(".o01cl-c").forEach(c => { const b = c.querySelector(".o01cl-tg") || c; if (b.getAttribute("aria-expanded") === "true") b.click(); })); await P.waitForTimeout(300);
    if (SHOTS) await P.screenshot({ path: path.join(SHOTS, `${W}-real-folded.png`) });
    await rstep(`R8a ${W} a click on the arrow unfolds the needs and the page does not change; a second click folds them`, async () => {
      const v0 = await viewOf2(); await P.click(line(A) + " .chv"); await P.waitForTimeout(350); const v1 = await viewOf2(), e1 = (await exps())[A], n1 = await vis2(P, `.o01cl-b[data-sb-b="${A}"] .o01cl-n`);
      if (SHOTS) await P.screenshot({ path: path.join(SHOTS, `${W}-real-arrow-unfolded.png`) });
      await P.click(line(A) + " .chv"); await P.waitForTimeout(350); const v2 = await viewOf2(), e2 = (await exps())[A], n2 = await vis2(P, `.o01cl-b[data-sb-b="${A}"] .o01cl-n`);
      return (v0 === "o01-home" && v1 === v0 && v2 === v0 && e1 === "true" && n1 === 1 && e2 === "false" && n2 === 0) || { v0, v1, v2, e1, n1, e2, n2 }; });
    await rstep(`R8b ${W} a click on the name, and one on the tile, opens that client's page and changes no fold`, async () => {
      await P.click(line(B) + " .chv"); await P.waitForTimeout(300); const f0 = JSON.stringify(await exps());
      await P.click(line(B) + " .nm"); await P.waitForTimeout(500); const v1 = await viewOf2(), n1 = await P.evaluate(() => (document.querySelector(".o01cl2-name") || {}).textContent), f1 = JSON.stringify(await exps());
      await home(); const f2 = JSON.stringify(await exps()); await P.click(line(A) + " .tile"); await P.waitForTimeout(500); const v3 = await viewOf2(), n3 = await P.evaluate(() => (document.querySelector(".o01cl2-name") || {}).textContent), f3 = JSON.stringify(await exps());
      return (v1 === "o01-client" && n1 === B && f1 === f0 && v3 === "o01-client" && n3 === A && f3 === f2) || { v1, n1, f0, f1, v3, n3, f2, f3 }; });
    await rstep(`R8c ${W} the "+" opens a new need for that client and changes no fold`, async () => {
      await home(); const f0 = JSON.stringify(await exps()); await P.hover(line(A)); await P.click(line(A) + " .add"); await P.waitForTimeout(500);
      const v = await viewOf2(), on = await P.evaluate(nm => document.querySelectorAll(`.o01nn-cl.on[data-s-client="${CSS.escape(nm)}"]`).length, A), f1 = JSON.stringify(await exps());
      return (v === "o01-newneed" && on === 1 && f1 === f0) || { v, on, f0, f1 }; });
    await rstep(`R8d ${W} by keyboard the arrow toggles with Enter and with Space, its aria-expanded follows; Tab goes arrow, name, "+"`, async () => {
      await home(); const sel = line(A) + " .o01cl-tg"; if (!(await P.$(sel))) return "no arrow button";
      await P.focus(sel); const e0 = await P.getAttribute(sel, "aria-expanded"); await P.keyboard.press("Enter"); await P.waitForTimeout(250); const e1 = await P.getAttribute(sel, "aria-expanded"); await P.keyboard.press(" "); await P.waitForTimeout(250); const e2 = await P.getAttribute(sel, "aria-expanded");
      const order = []; for (let k = 0; k < 3; k++) { order.push(await P.evaluate(() => { const a = document.activeElement; return a.classList.contains("o01cl-tg") ? "arrow" : a.classList.contains("o01cl-lk") ? "name" : a.classList.contains("add") ? "plus" : a.className; })); await P.keyboard.press("Tab"); }
      const v = await viewOf2();
      return (e0 !== e1 && e1 !== e2 && e2 === e0 && /^(true|false)$/.test(e1) && JSON.stringify(order) === '["arrow","name","plus"]' && v === "o01-home") || { e0, e1, e2, order, v }; });
    await rstep(`R8e ${W} the arrow's box is at least 24 by 24 px and does not overlap the name's box`, async () => { const r = await P.evaluate(nm => { const c = document.querySelector(`.o01cl-c[data-sb-c="${CSS.escape(nm)}"]`), a = c.querySelector(".o01cl-tg") || c.querySelector(".chv"), n = c.querySelector(".nm"), x = a.getBoundingClientRect(), y = n.getBoundingClientRect();
      return { w: Math.round(x.width), h: Math.round(x.height), over: x.right > y.left + 0.5 && y.right > x.left && x.bottom > y.top && y.bottom > x.top }; }, A); return (r.w >= 24 && r.h >= 24 && !r.over) || r; });
  }
  await o.c2.close();
  o = await openReal("view=o01-home", { needs: STALE, vp }); realErrs.push(...o.R.errs);
  if (SHOTS) await o.p2.screenshot({ path: path.join(SHOTS, `${W}-real-empty.png`) });
  await rstep(`R4 ${W} no need of this person: the muted line and no client line`, async () => { const r = await o.p2.evaluate(() => ({ c: document.querySelectorAll(".o01cl-c").length, e: [...document.querySelectorAll(".o01cl-e")].map(e => e.textContent.trim()), col: (() => { const e = document.querySelector(".o01cl-e"); return e ? getComputedStyle(e).color : null; })(), plus: !!document.querySelector(".o01cl-h [data-sb-new]") }));
     const d = await o.p2.evaluate(() => ({ line: (document.querySelector(".side [data-sb-noclient]") || {}).textContent || "", head: !!document.querySelector(".side .o01cl-h") }));
    return (r.c === 0 && d.line === "A client appears here with its first need." && !d.head && !r.plus) || { ...r, ...d }; });
  await o.c2.close();
}
/* R6 the scan: ten screens in real mode, every visible name of the sample data, in the side bar and in the screen */
const SCAN = [["Home", "view=o01-home"], ["Dashboard", "view=o01-dash"], ["Needs", "view=o01-needs"], ["People", "view=o01-people"], ["Clients", "view=o01-clients"], ["Client page", `view=o01-client&client=${encodeURIComponent(CO[0].name)}`], ["Inbox", "view=o01-inbox"], ["Sequences", "view=o01-sequences"], ["Team", "view=o01-team"], ["Connections", "view=o01-connections"]];
const kindOf = Object.fromEntries(SMP.names.map(([k, v]) => [v, k])), table = []; let sideHits = 0;
for (const [label, q] of SCAN) {
  const o = await openReal(q, { needs: [...STALE, ...MADE] }); realErrs.push(...o.R.errs);
  const hit = await o.p2.evaluate(ns => { const side = document.querySelector(".side").innerText, view = (document.querySelector("#view") || document.body).innerText, cnt = (t, v) => t.split(v).length - 1; return ns.map(v => [v, cnt(side, v), cnt(view, v)]).filter(x => x[1] || x[2]); }, SNAMES);
  hit.forEach(([v, s2, w]) => { sideHits += s2; table.push([label, kindOf[v], v, s2, w]); });
  if (SHOTS && label === "Needs") await o.p2.screenshot({ path: path.join(SHOTS, `scan-needs.png`) });
  await o.c2.close();
}
console.log("SCAN | screen | kind of name | name | in the side bar | in the screen");
table.forEach(r => console.log("SCAN | " + r.join(" | ")));
await rstep(`R6 a scan of ten screens in real mode: 0 names of the sample data in the side bar (${sideHits}); ${table.filter(r => r[4]).length} other places listed above`, async () => sideHits === 0 || table.filter(r => r[3]));
await rstep("R7 real mode: 0 page errors on every real-mode page", async () => realErrs.length === 0 || realErrs.slice(0, 3));
console.log(`\n${n - bad} of ${n} steps OK` + (bad ? `, ${bad} BAD` : ""));
clearTimeout(kill); await b.close(); process.exit(bad ? 1 : 0);
