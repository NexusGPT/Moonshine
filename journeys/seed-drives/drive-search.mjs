// APP_BASE sets the app address.
// node drive-search.mjs (lane draw-search-r)   Clicks through the Moonshine version like a user and prints one line per step: OK or BAD plus what is on screen.
import "./lib/env.mjs";
import path from "node:path";
const APP_BASE = process.env.APP_BASE || "http://localhost:5173/app/ui/index.html"; // v3 port: the app address
const pw = await import("playwright");
const { chromium } = pw.default || pw;
const kill = setTimeout(() => { console.log("HARD TIMEOUT"); process.exit(3); }, 120000);
/* search-all: the screen asks POST people-search/run; a fake answers it in the run's shape (one page, done). Any other people-search
   address is aborted, so a check never reaches the live paid search. */
const runShape = (url, o) => /\/run$/.test(new URL(url).pathname) ? { runId: "run-fake-0001", status: "done", progress: { taken: o.people.length, total: o.total, done: true, pages: 1 }, people: o.people, from: 0 } : o;
const b = await chromium.launch({ headless: true });
const pg = await b.newPage({ viewport: { width: 1440, height: 800 } });
await pg.route(u => /^\/api\/app\/v3\/people-search(\/|$)/.test(new URL(u).pathname), r => r.abort()); /* search-all: never the live paid search */
{ const __goto = pg.goto.bind(pg); pg.goto = async (u, o) => { const x = new globalThis.URL(u); x.searchParams.set("nostore", "1"); const r = await __goto(x.toString(), o); if (!globalThis.__shown) { globalThis.__shown = 1; console.log("ADDRESS " + x.toString() + " store-off=" + await pg.evaluate(() => !!(window.AppStore && window.AppStore.off))); } return r; }; } // v3 port: every address opened carries nostore=1
pg.setDefaultTimeout(5000);
// It is faked here (no live call):
// each known phrase of the sentence is answered as the field the service gives it.
const SAY = [["Contract and claim managers", "job_titles"], ["Belgium", "locations"], ["5+ years", "years_of_experience"], ["infrastructure", "industries"], ["French and Dutch", "spoken_languages"], ["FIDIC", "skills"]];
await pg.route("**/api/v3/autocomplete", r => { let b = {}; try { b = JSON.parse(r.request().postData() || "{}"); } catch (e) { b = {}; } const lo = String(b.text || "").toLowerCase(), f = SAY.filter(([t]) => lo.includes(t.toLowerCase())).map(([t, type]) => ({ field: null, type, text: t, unsure: false }));
  r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ source: "intent-1", live: true, fields: f, identified: f.map(x => ({ type: x.type, value: x.text })), session: b.session || "00000000-0000-4000-8000-000000000001" }) }).catch(() => {}); });
const errs = [];
pg.on("pageerror", e => errs.push("PAGEERROR " + String(e).slice(0, 200)));
pg.on("console", m => { if (m.type() === "error") errs.push(m.text().slice(0, 200)); });
let bad = 0;
// puts the caret at the end of an editable text, as a person does with a click at its end
const caretEnd = sel => pg.evaluate(q => { const f = document.querySelector(q); f.focus(); const r = document.createRange(), x = getSelection(); r.selectNodeContents(f); r.collapse(false); x.removeAllRanges(); x.addRange(r); }, sel);
const scr = () => pg.evaluate(() => (document.querySelector("#view .scr") || {}).className || "none");
const cnt = sel => pg.locator(sel).count();
async function step(name, act, check) {
  try { await act(); await pg.waitForTimeout(350); const r = await check(); const ok = r === true; if (!ok) bad++; console.log((ok ? "OK  " : "BAD ") + name + (ok ? "" : " -> " + JSON.stringify(r))); }
  catch (e) { bad++; console.log("BAD " + name + " -> " + String(e).slice(0, 160)); }
}
await pg.goto(APP_BASE + "?view=o01-home&chrome=0", { waitUntil: "load" });
await pg.waitForTimeout(900);
await step("home loads", async () => {}, async () => (await scr()).includes("v-o01-home") || await scr());
await step("New search opens the search start", async () => { await pg.click('.side .o01cl-k[data-sb-k="run"]'); await pg.waitForTimeout(500); await pg.click('.top [data-go="o01-search"]:visible >> nth=0'); }, async () => (await scr()).includes("v-o01-search") || await scr());
await step("search start keeps New search in the top bar, and no Ask AI button", async () => {}, async () => await pg.evaluate(() => { const ask = [...document.querySelectorAll(".top button")].some(x => /Ask AI/.test(x.textContent)), n = [...document.querySelectorAll('.top [data-go="o01-search"]')].some(x => x.offsetWidth && /New search/.test(x.textContent)); return (!ask && n) || { ask, n }; }));
// build-search-box, 4 Dec: the box of the owner's five picks. Pieces in the text (icon and value), small grey words under it, one small menu only after a click.
await step("sentence shows its pieces inside the text and the grey words of the fields read, nothing open", async () => {}, async () => await cnt(".o01hl .o01sl-pk") >= 5 && await cnt(".o01sl-row .o01sl-w.ok") === 5 && await cnt("[data-s-menu]") === 0 || { marks: await cnt(".o01hl .o01sl-pk"), ok: await cnt(".o01sl-row .o01sl-w.ok"), menus: await cnt("[data-s-menu]") });
await step("typing a skill marks it at once and ticks the grey word Skills, nothing opens", async () => { await pg.click("[data-s-q]"); await pg.evaluate(() => { const q = document.querySelector("[data-s-q]"); q.setSelectionRange(q.value.length, q.value.length); }); await pg.keyboard.type(", FIDIC"); }, async () => await cnt('.o01sl-row [data-s-mark="skills"].ok') === 1 && await cnt('.o01hl .o01sl-pk[data-k="skills"]') === 1 && await cnt("[data-s-menu]") === 0 || { skillsWord: await cnt('.o01sl-row [data-s-mark="skills"].ok'), skill: await cnt('.o01hl .o01sl-pk[data-k="skills"]'), menus: await cnt("[data-s-menu]") });
await step("a click on a piece opens one small menu under it; Escape closes it with a quiet line", async () => { const b = await pg.locator('.o01hl .o01sl-pk[data-k="loc"]').boundingBox(); await pg.mouse.click(b.x + 12, b.y + b.height / 2); await pg.waitForTimeout(200); const one = await cnt("[data-s-menu]"); await pg.keyboard.press("Escape"); globalThis.__one = one; }, async () => globalThis.__one === 1 && await cnt("[data-s-menu]") === 0 && (await pg.locator("[data-s-done]").innerText()).includes("nothing changed") || { opened: globalThis.__one, left: await cnt("[data-s-menu]") });
await step("two sources and no Search or Agent switch", async () => {}, async () => await cnt(".o01bx .o01src") === 2 && await cnt("[data-s-mode]") === 0 || { src: await cnt(".o01bx .o01src"), mode: await cnt("[data-s-mode]") });
await step("the paperclip puts a file in the box", () => pg.click("[data-s-file]"), async () => await cnt(".o01file") === 1 && await cnt(".o01chip.on") === 6 || { file: await cnt(".o01file"), on: await cnt(".o01chip.on") });
await step("removing the file returns to the sentence", () => pg.click("[data-s-nofile]"), async () => await cnt(".o01file") === 0 && await cnt(".o01hl mark") >= 5 || { file: await cnt(".o01file"), marks: await cnt(".o01hl mark") });
await step("manual search shows the summary and two sources", () => pg.click('[data-s-way="manual"]'), async () => await cnt(".o01man aside .o01sum") >= 5 && await cnt(".o01man aside .o01by") === 2 || { sum: await cnt(".o01man aside .o01sum"), by: await cnt(".o01man aside .o01by") });
await step("manual search lists the fields in 7 sections with the count of fields", async () => {}, async () => await cnt(".o01ns") === 7 && await cnt(".o01nf") === 1 || { sections: await cnt(".o01ns"), note: await cnt(".o01nf") });
await step("a suggestion joins the search", () => pg.click(".o01sugg >> nth=0"), async () => await cnt(".o01man .o01v.inc") === 4 || await cnt(".o01man .o01v.inc"));
await step("another section of fields opens", () => pg.click("[data-s-sec] >> nth=2"), async () => await pg.evaluate(() => document.querySelectorAll("[data-s-sec]")[2].closest(".o01ns").classList.contains("open")) || "section 3 stayed closed");
await step("a field of that section becomes the open field", () => pg.click(".o01ns.open [data-s-grp] >> nth=0"), async () => await cnt(".o01ns [data-s-grp].on") === 1 || await cnt(".o01ns [data-s-grp].on"));
await step("Escape closes the manual search", () => pg.keyboard.press("Escape"), async () => await cnt(".o01sheet") === 0 || await cnt(".o01sheet"));
await step("way Job description opens its sheet", () => pg.click('[data-s-way] >> nth=1'), async () => await cnt(".o01sheet") === 1 || await cnt(".o01sheet"));
await step("Escape closes the sheet", () => pg.keyboard.press("Escape"), async () => await cnt(".o01sheet") === 0 || await cnt(".o01sheet"));
// ---- the value lists of LinkedIn in "Select manually" (lane draw-search-r) ----
const inc = () => pg.locator(".o01man section .o01v.inc").count(), exc = () => pg.locator(".o01man section .o01v.exc").count();
const rows = () => pg.locator(".o01sl-dd .o01sl-o:not(.grp)").count(), grps = () => pg.locator(".o01sl-dd .o01sl-o.grp").count();
const ta = async q => { await pg.click("[data-s-ta]"); await pg.fill("[data-s-ta]", q); };
await step("lists.js loaded every list", async () => {}, async () => { const r = await pg.evaluate(() => ({ n: Object.keys(window.O01LISTS || {}).length, ind: ((window.O01LISTS || {}).ind || { values: [] }).values.length })); return (r.n === 31 && r.ind === 309) || r; });
await step("manual search opens again on Industries with its LinkedIn list", async () => { await pg.click('[data-s-way="manual"]'); await pg.click('.o01ns [data-s-grp="ind"], [data-s-grp="ind"] >> nth=0'); }, async () => { const t = await pg.locator(".o01sl-tag").innerText().catch(() => ""); return (t.includes("309") && await inc() === 3) || { tag: t, inc: await inc() }; });
await step("a click in the field shows the industries by group", () => pg.click("[data-s-ta]"), async () => await grps() === 20 || await grps());
await step("typing narrows and marks the match", () => ta("civil"), async () => { const t = (await pg.locator(".o01sl-dd .o01sl-o .t b").allInnerTexts()); const m = await pg.locator(".o01sl-dd mark").count(); return (t.includes("Civil Engineering") && m >= 1 && await pg.locator('.o01sl-o.on[data-s-tav="Civil Engineering"]').count() === 1) || { t, m }; });
await step("Enter adds the first match as a chip and clears the field", async () => { await ta("rail"); await pg.waitForTimeout(150); await pg.keyboard.press("Enter"); }, async () => { const v = await pg.inputValue("[data-s-ta]"); const chips = await pg.locator(".o01man section .o01v.inc").allInnerTexts(); return (await inc() === 4 && v === "" && chips.some(c => /Rail/i.test(c) && c.trim() !== "Rail")) || { inc: await inc(), v, chips }; });
await step("the chip of the added value is removed", async () => { const v = (await pg.locator(".o01man section .o01v.inc").allInnerTexts()).map(x => x.trim()).find(c => /rail/i.test(c) && c !== "Rail"); await pg.click(`.o01man section .o01v.inc [data-s-del="${v}"]`); }, async () => await inc() === 3 || await inc());
await step("arrow down then Shift Enter leaves a value out", async () => { await ta("oil"); await pg.waitForTimeout(150); await pg.keyboard.press("ArrowDown"); await pg.keyboard.press("ArrowUp"); await pg.keyboard.press("Shift+Enter"); }, async () => await exc() === 1 || await exc());
await step("the left-out value is removed", () => pg.click(".o01man section .o01v.exc [data-s-del]"), async () => await exc() === 0 || await exc());
await step("Locations: the group of the chosen country comes first", async () => { await pg.click('[data-s-grp="loc"] >> nth=0'); await pg.click("[data-s-ta]"); }, async () => { const t = await pg.locator(".o01sl-dd .o01sl-o.grp .t b").allInnerTexts(); return (t.length === 9 && t[0] === "Europe" && await pg.locator(".o01sl-o.grp .o01sl-k.on").count() === 1) || t; });
await step("a group opens with Belgium ticked, and goes back", async () => { await pg.click('[data-s-tag="Europe"]'); }, async () => { const ok = await pg.locator('.o01sl-o.on[data-s-tav="Belgium"]').count() === 1 && await pg.locator("[data-s-tab]").count() === 1; if (!ok) return "Belgium not ticked"; await pg.click("[data-s-tab]"); await pg.waitForTimeout(150); return await grps() === 9 || await grps(); });
await step("Brussels Area is found and added", async () => { await ta("bruss"); await pg.waitForTimeout(120); await pg.click('[data-s-tav="Brussels Area, Belgium"]'); }, async () => await inc() === 2 || await inc());
await step("a city not in the list is offered as a live LinkedIn search", () => ta("ghent"), async () => await pg.locator(".o01sl-none").count() === 1 && await pg.locator(".o01sl-o.add").count() === 1 || { none: await pg.locator(".o01sl-none").count() });
await step("a long list stays short: 60 rows at most", () => ta("a"), async () => { const f = await pg.locator(".o01sl-dd footer").innerText(); return (await rows() === 60 && /60 of/.test(f)) || { rows: await rows(), f }; });
await step("Escape closes the list and keeps the sheet", () => pg.keyboard.press("Escape"), async () => await pg.locator(".o01sl-ta.open").count() === 0 && await pg.locator(".o01sheet").count() === 1 || "list or sheet in the wrong state");
await step("Function is a typeahead over 35 LinkedIn functions", async () => { await pg.click('[data-s-sec="cand"]').catch(() => {}); await pg.click('[data-s-grp="func"]'); await ta("proj"); }, async () => { const t = await pg.locator(".o01sl-dd .o01sl-o .t b").allInnerTexts(); return (t.includes("Project Management") && (await pg.locator(".o01sl-tag").innerText()).includes("35")) || t; });
await step("a click on a function adds it", () => pg.click('[data-s-tav="Project Management"]'), async () => await inc() === 1 || await inc());
await step("Spoken languages: Portuguese is typed and added", async () => { await pg.click('[data-s-grp="lang"]'); await ta("portu"); await pg.waitForTimeout(120); await pg.keyboard.press("Enter"); }, async () => await inc() === 3 || await inc());
await step("the proficiency level moves to native or bilingual", () => pg.click('[data-s-prof="4"]'), async () => (await pg.locator(".o01sl-lv button.on").innerText()).includes("Native") && (await pg.locator(".o01sl-pn").innerText()).includes("native or bilingual") || await pg.locator(".o01sl-pn").innerText());
await step("Seniority: typing finds Director, Enter ticks it", async () => { await pg.click('[data-s-grp="level"]'); await pg.fill("[data-s-of]", "dir"); await pg.keyboard.press("Enter"); }, async () => { const vis = await pg.locator(".o01op:not([hidden])").count(); return (await pg.locator('.o01op.on[data-v="Director"]').count() === 1 && await pg.locator(".o01op").count() === 10) || { vis }; });
await step("Job titles are searched on LinkedIn: a typed title is added", async () => { await pg.click('[data-s-grp="titles"]'); await ta("planner"); await pg.waitForTimeout(120); await pg.keyboard.press("Enter"); }, async () => { const t = await pg.locator(".o01sl-tag").innerText(); return ((await pg.locator(".o01man section .o01v.inc").allInnerTexts()).some(x => x.trim() === "planner") && t.includes("Searched on LinkedIn")) || t; });
await step("Keywords: a phrase with an ignored word is flagged", async () => { await pg.click('[data-s-grp="key"]'); await pg.click("[data-s-kexpr]"); await pg.keyboard.press("End"); await pg.keyboard.type(' AND "bill of quantities"'); }, async () => (await pg.locator(".o01sl-stop:not(.ok)").innerText().catch(() => "")).includes("of") || "no warning");
await step("Hide previously viewed holds the five LinkedIn periods", async () => { await pg.click('[data-s-sec="act"]'); await pg.waitForTimeout(200); await pg.click('[data-s-grp="seen"]'); }, async () => { const t = (await pg.locator(".o01op span").allInnerTexts()).map(x => x.trim()); return t.join("|") === "Past month|Past three months|Past six months|Past year|Past two years" || t; });
await step("Escape closes the manual search", async () => { await pg.locator(".o01sheet header h2").click(); await pg.keyboard.press("Escape"); }, async () => await pg.locator(".o01sheet").count() === 0 || "sheet still open");

const appSt = () => pg.evaluate(() => window.APP.state());
const ringsWithin = async ms => { const t0 = Date.now(); let n = 0; while (Date.now() - t0 < ms) { n = await pg.locator("#view .ring").count(); if (n > 0) return n; await pg.waitForTimeout(250); } return n; };
/* The two steps below and the clicks on Confirm and search changed with it. */
await step("Run search reads the sentence in the same box (no other page), with its criteria as rows, no person listed", async () => { await pg.goto(APP_BASE + "?view=o01-search&chrome=0", { waitUntil: "load" }); await pg.waitForTimeout(800); await pg.click("[data-s-run] >> nth=0"); await pg.waitForTimeout(600); }, async () => { const r = { scr: await scr(), read: await cnt("[data-s-read]"), rowsIn: await cnt("[data-s-read] [data-cl-row]"), rows: await cnt("#view [data-t-row]"), rings: await cnt("#view .ring"), confirm: await cnt("[data-c-run]") }; return (/v-o01-search(\s|$)/.test(r.scr) && r.read === 1 && r.rowsIn >= 4 && r.rows === 0 && r.rings === 0 && r.confirm === 0) || r; });
await step("the box holds one button Run the search", async () => {}, async () => { const n = await cnt("[data-s-go]"); const t = n ? (await pg.locator("[data-s-go]").innerText()).trim() : ""; return (n === 1 && t === "Run the search") || { n, t }; });
// returns. The people search is answered inside this page with 3 invented people (window.__appPdlAsk: the page asks the faked route).
const INV = i => ({ id: "inv-ds" + i, name: "Invented Person " + i, title: "Contract Manager", company: "Veldmark Works", companyWebsite: "veldmark.test", location: "Ghent, Belgium", linkedin: "linkedin.com/in/inv-ds" + i, years: 9, industry: "construction", seniority: "senior", skills: ["FIDIC", "Claims"], languages: ["French", "Dutch"], experience: [{ title: "Contract Manager", company: "Veldmark Works", from: "2016", to: "", summary: "Invented role." }], education: [{ school: "Ardenvale University", degree: "Master", field: "Engineering", from: "2008", to: "2013" }], place: { locality: "Ghent", region: "Flanders", country: "Belgium" } });
await pg.route(u => /^\/api\/app\/v3\/people-search(\/run)?$/.test(new URL(u).pathname), r => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(runShape(r.request().url(), { source: "people-data-labs", live: true, cap: 5, total: 3, notSearched: [], people: [1, 2, 3].map(INV) })) }));
await step("Confirm and search runs the search: the state is one and its 3 people (the faked answer) come with rings within 6 s", async () => { await pg.evaluate(() => { window.__appPdlAsk = true; }); await pg.click("[data-s-go]"); }, async () => { const n = await ringsWithin(6500); await pg.waitForTimeout(600); const s = await appSt(), names = await pg.evaluate(() => [...document.querySelectorAll("#view .o01tb.ppl [data-sr-person]")].map(r => (r.innerText.match(/Invented Person [123]/) || [r.innerText.trim().slice(0, 40)])[0])); return (s === "one" && n > 0 && names.length === 3 && names.every(x => /^Invented Person [123]/.test(x)) && await cnt("[data-c-run]") === 0) || { state: s, rings: n, names }; });
await step("with no faked answer the People card of a new search says the page is opened without the people search, 0 rows", async () => { await pg.evaluate(() => { window.__appPdlAsk = false; }); await pg.goto(APP_BASE + "?view=o01-search&chrome=0", { waitUntil: "load" }); await pg.waitForTimeout(800); await pg.click("[data-s-run] >> nth=0"); await pg.waitForTimeout(800); await pg.click("[data-s-go]"); await pg.waitForTimeout(2500); }, async () => { const r = await pg.evaluate(() => ({ line: (document.querySelector("[data-pdl-miss]") || {}).textContent || "", rows: document.querySelectorAll("#view .o01tb.ppl [data-sr-person]").length })); return (r.line.trim() === "This page is opened without the people search." && r.rows === 0) || r; });
// Own page, store on in a test scope (nopdl=1), CRM answered inside the page in real mode (as the search box check D7 does); every
// people-search and AI route answered or refused here: no live call.
{ const p3 = await b.newPage({ viewport: { width: 1440, height: 800 } }); p3.setDefaultTimeout(5000); const asks = [];
  p3.on("pageerror", e => errs.push("PAGEERROR " + String(e).slice(0, 200)));
  await p3.route(u => !/^(localhost|127\.0\.0\.1)$/.test(new URL(u).hostname), r => r.abort());
  await p3.route(u => /^\/api\/app\/v3\/people-search(\/|$)/.test(new URL(u).pathname), r => r.abort());
  await p3.route("**/api/v3/ai/**", r => r.fulfill({ status: 200, contentType: "application/json", body: '{"available":false}' }));
  await p3.route("**/api/v3/autocomplete", r => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ source: "intent-1", live: true, fields: [], identified: [], session: "00000000-0000-4000-8000-000000000001" }) }));
  await p3.route(u => new URL(u).pathname === "/api/v3/boot", r => r.fulfill({ status: 404, body: "" })); 
  await p3.route("**/api/v3/crm**", r => { const p = new URL(r.request().url()).pathname.replace(/.*\/crm/, ""); let bd = {}; try { bd = JSON.parse(r.request().postData() || "{}"); } catch (e) { bd = {}; }
    /* two CRM people, as the server sends them for "soon": the one whose date is past first (overdue: true), then a future date */
    const BP = [{ id: "resource:901", kind: "consultant", name: "Invented Planner Past", title: "Planner", city: "Ghent", country: "Belgium", availability: "2026-11-20", overdue: true, state: { code: 2, label: "Mission" } },
      { id: "resource:902", kind: "consultant", name: "Invented Planner Soon", title: "Planner", city: "Antwerp", country: "Belgium", availability: "2026-12-20", overdue: false, state: { code: 2, label: "Mission" } }];
    if (p === "/people") asks.push(bd); r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(p === "" || p === "/" ? { mode: "real", available: true } : p === "/people" ? { mode: "real", available: true, total: 2, people: BP } : { mode: "real", available: true, total: 0, people: [], needs: [], clients: [] }) }); });
  const AVS = "dsav-" + (Date.now() % 1000000), at = v => `${APP_BASE}?view=${v}&chrome=0&store=${AVS}&nopdl=1`;
  const lab = () => p3.locator("[data-s-av]").innerText().then(t => t.trim()).catch(() => "");
  const setDays = async n => { await p3.fill("[data-s-avdays]", String(n)); await p3.locator("[data-s-avdays]").dispatchEvent("change"); await p3.waitForTimeout(150); };
  try {
    await p3.goto(at("o01-home"), { waitUntil: "load" }); await p3.waitForTimeout(900);
    await p3.evaluate(async () => { const X = window.O01X; X.needs.push({ need: "Invented site buyer", client: "Invented Holding", clientTeam: "", own: [], team: "", closes: "", i: 0, g: 0, tone: "ink", col: "#0078d7", found: 0, state: "open" }); X.ui.open = X.needs.length - 1; X.open = X.needs[X.ui.open]; X.save("needs"); X.save("ui"); await window.AppStore.flush(); });
    await p3.goto(at("o01-search"), { waitUntil: "load" }); await p3.waitForTimeout(900);
    await p3.fill("[data-s-q]", "Buyer in Antwerp"); await p3.locator("[data-s-q]").dispatchEvent("input"); await p3.waitForTimeout(500);
    const src = await p3.evaluate(() => [...document.querySelectorAll(".o01bx [data-s-src].on")].map(x => x.dataset.sSrc));
    if (!src.includes("CRM")) { await p3.click('[data-s-src="CRM"]'); await p3.waitForTimeout(150); }
    if (src.includes("LinkedIn")) { await p3.click('[data-s-src="LinkedIn"]'); await p3.waitForTimeout(150); } /* CRM only: the search that runs is the CRM one */
    await step("Availability: the button opens its small choice (Available now; Free soon within a number of days)", async () => { await p3.click("[data-s-av]"); await p3.waitForTimeout(200); },
      async () => (await p3.locator("[data-s-avm]").count() === 1 && await p3.locator("[data-s-avnow]").count() === 1 && await p3.locator("[data-s-avsoon]").count() === 1 && (await p3.inputValue("[data-s-avdays]")) === "60") || { menu: await p3.locator("[data-s-avm]").count() });
    await step("Availability: Free soon checked reads \"Free in 60 days\"", async () => { await p3.check("[data-s-avsoon]"); await p3.waitForTimeout(150); }, async () => (await lab()) === "Free in 60 days" || await lab());
    await step("Availability: the number changed to 30 reads \"Free in 30 days\"", () => setDays(30), async () => (await lab()) === "Free in 30 days" || await lab());
    await step("Availability: both checked reads \"Now or in 30 days\"", async () => { await p3.check("[data-s-avnow]"); await p3.waitForTimeout(150); }, async () => (await lab()) === "Now or in 30 days" || await lab());
    await step("Availability: none checked reads \"Any time\"", async () => { await p3.uncheck("[data-s-avnow]"); await p3.uncheck("[data-s-avsoon]"); await p3.waitForTimeout(150); }, async () => (await lab()) === "Any time" || await lab());
    await step("Availability: the search sent to CRM carries the choice (kind bench-soon, within 30 days)", async () => {
      await p3.check("[data-s-avnow]"); await p3.check("[data-s-avsoon]"); await setDays(30); await p3.keyboard.press("Escape");
      await p3.click(".o01bx [data-s-run]"); for (let t = 0; t < 90 && !(await p3.locator("[data-s-go]").count()); t++) await p3.waitForTimeout(250); /* the box reads the sentence (at most 20 s), then Run the search */
      await p3.waitForTimeout(300); await p3.click("[data-s-go]"); await p3.waitForTimeout(1500); },
      async () => { const a = asks.filter(x => x && x.kind); return (a.length >= 1 && a[a.length - 1].kind === "bench-soon" && a[a.length - 1].withinDays === 30) || asks; });
    await step("Availability: a CRM person whose date is past is listed first with the mark \"date passed\" and its tip; the other has no mark", async () => { await p3.waitForTimeout(500); }, async () => {
      const r = await p3.evaluate(() => [...document.querySelectorAll("#view .o01tb.ppl [data-sr-person]")].map(row => { const m = row.querySelector("[data-date-passed]"); return { name: (row.innerText.match(/Invented Planner \w+/) || [""])[0], mark: m ? m.textContent.trim() : null, tip: m ? m.getAttribute("data-tip") : null }; }));
      return (r.length === 2 && r[0].name === "Invented Planner Past" && r[0].mark === "date passed" && r[0].tip === "Their availability date in the CRM is past. The CRM may not be up to date." && r[1].name === "Invented Planner Soon" && r[1].mark === null) || r; });
  } catch (e) { bad++; console.log("BAD availability -> " + String(e).slice(0, 200)); }
  await p3.close(); }
console.log("ERRORS " + errs.length + (errs.length ? " " + JSON.stringify(errs.slice(0, 4)) : ""));
console.log("RESULT " + (bad ? bad + " steps BAD" : "all steps OK"));
clearTimeout(kill); await b.close(); process.exit(bad || errs.length ? 1 : 0);
