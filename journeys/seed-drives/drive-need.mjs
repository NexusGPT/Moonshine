// APP_BASE sets the app address.
// node drive-need.mjs   Clicks through the Needs list and the people table of one need (index.html) like a user; one line per step: OK or BAD.
import "./lib/env.mjs";
import path from "node:path";
const APP_BASE = process.env.APP_BASE || "http://localhost:5173/app/ui/index.html"; // v3 port: the app address
const pw = await import("playwright");
const { chromium } = pw.default || pw;
const BREAK = process.env.BREAK === "1"; /* proves a check can fail: one check asks for the wrong count */
const kill = setTimeout(() => { console.log("HARD TIMEOUT"); process.exit(3); }, 400000);
const b = await chromium.launch({ headless: true });
const pg = await b.newPage({ viewport: { width: 1440, height: 800 }, acceptDownloads: true });
{ const __goto = pg.goto.bind(pg); pg.goto = async (u, o) => { const x = new globalThis.URL(u); x.searchParams.set("nostore", "1"); x.searchParams.set("nopdl", "1"); const r = await __goto(x.toString(), o); if (!globalThis.__shown) { globalThis.__shown = 1; console.log("ADDRESS " + x.toString() + " store-off=" + await pg.evaluate(() => !!(window.AppStore && window.AppStore.off))); } return r; }; } // v3 port: every address opened carries nostore=1
pg.setDefaultTimeout(5000);
const errs = [];
pg.on("pageerror", e => errs.push("PAGEERROR " + String(e).slice(0, 200)));
pg.on("console", m => { if (m.type() === "error") errs.push(m.text().slice(0, 200)); });
let bad = 0, n = 0;
const scr = () => pg.evaluate(() => (document.querySelector("#view .scr") || {}).className || "none");
const cnt = sel => pg.locator(sel).count();
const ROWS = ".o01tb.ppl [data-t-row]";
const rows = () => cnt(ROWS);
const txt = sel => pg.locator(sel).innerText();
const statuses = () => pg.evaluate(() => [...document.querySelectorAll(".o01tb.ppl [data-t-row] .o01stt")].map(x => x.innerText.trim()));
const scores = async () => (await pg.locator(".o01tb.ppl [data-t-row] .ring b").allInnerTexts()).map(Number);
const heads = async () => (await pg.locator(".o01tb.ppl .o01tr.th:not(.grp) .bc").allInnerTexts()).map(x => x.replace(/\s+/g, " ").trim());
async function step(name, act, check) {
  n++;
  try { await act(); await pg.waitForTimeout(300); const r = await check(); const ok = r === true; if (!ok) bad++; console.log((ok ? "OK  " : "BAD ") + String(n).padStart(2) + " " + name + (ok ? "" : " -> " + JSON.stringify(r))); }
  catch (e) { bad++; console.log("BAD " + String(n).padStart(2) + " " + name + " -> " + String(e).slice(0, 160)); }
}
await pg.goto(APP_BASE + "?view=o01-home&chrome=0", { waitUntil: "load" });
await pg.waitForTimeout(900);

/* ---------- the list of needs ---------- */
await step("menu Needs opens the list of needs", () => pg.click('.side .nav a[data-go="o01-needs"]'), async () => (await scr()).includes("v-o01-needs") && await cnt(".o01nc") === 5 || { scr: await scr(), cards: await cnt(".o01nc") });
await step("five Funnel cards, no client groups, no card switch", async () => {}, async () => await cnt(".o01cg") === 0 && await cnt(".o01nc") === 5 && await cnt("[data-s-ver]") === 0 && await cnt(".o01ver") === 0 && await cnt(".o01nc .o01fsvg") === 5 || { groups: await cnt(".o01cg"), cards: await cnt(".o01nc"), vers: await cnt("[data-s-ver]"), ribbons: await cnt(".o01nc .o01fsvg") });
await step("each card carries a client logo or a letter tile", async () => {}, async () => { const k = await pg.evaluate(() => [...document.querySelectorAll(".o01nc")].filter(c => c.querySelector("img,.tile,.o01lg")).length); return k === 5 || k; });
await step("switch to table shows 5 lines", () => pg.click('[data-s-view="table"]'), async () => await cnt(".o01tb.needs .o01tr:not(.th)") === 5 || await cnt(".o01tb.needs .o01tr:not(.th)"));
await step("switch back to cards", () => pg.click('[data-s-view="cards"]'), async () => await cnt(".o01nc") === 5 || await cnt(".o01nc"));
await step("click on a need card opens the page of the need at once", () => pg.click(".o01nc >> nth=0"), async () => /v-o01-need(\s|$)/.test(await scr()) && await cnt("aside.o01pn") === 0 || { scr: await scr(), panel: await cnt("aside.o01pn") });
await step("menu Needs returns to the list, with no side panel", () => pg.click('.side .nav a[data-go="o01-needs"]'), async () => (await scr()).includes("v-o01-needs") && await cnt(".o01nc") === 5 && await cnt("aside.o01pn") === 0 || { scr: await scr(), panel: await cnt("aside.o01pn") });
await step("a line of the table view opens the page of the need", async () => { await pg.click('[data-s-view="table"]'); await pg.click(".o01tb.needs [data-s-need] >> nth=0"); }, async () => /v-o01-need(\s|$)/.test(await scr()) || await scr());

/* ---------- one need: the accepted table ---------- */
await step("need page shows 6 funnel steps and 10 people", async () => {}, async () => await cnt(".o01flow.need .o01fc") === 6 && await rows() === (BREAK ? 11 : 10) || { steps: await cnt(".o01flow.need .o01fc"), people: await rows() });
await step("funnel step Contacted filters the table to 4", () => pg.click('.o01fc[data-s-step="2"]'), async () => await rows() === 4 || await rows());
await step("same step again clears the filter", () => pg.click('.o01fc[data-s-step="2"]'), async () => await rows() === 10 || await rows());
await step("one table: Juicebox columns, the score and each criterion", async () => {}, async () => { const h = await heads(); const need = ["Name", "Job title", "Company", "Status", "Score", "Experience", "Education", "Languages", "Skills", "Sequence", "In CRM", "Owner", "Source", "Added", "Last activity"]; const miss = need.filter(x => !h.some(y => y.startsWith(x))); return (await cnt(".o01tb.ppl") === 1 && h.length === 21 && !miss.length && await cnt(".o01tb.ppl .o01tr.th .bc.cr") === 5) || { tables: await cnt(".o01tb.ppl"), cells: h.length, miss }; });
await step("each row shows its rank by score", async () => {}, async () => { const r = (await pg.locator(".o01tb.ppl [data-t-row] .o01nt-rk").allInnerTexts()).join(","); return r === "1,2,3,4,5,6,7,8,9,10" || r; });
await step("the name stays fixed while the table moves sideways", async () => { await pg.evaluate(() => { document.querySelector(".o01bw").scrollLeft = 1500; }); await pg.waitForTimeout(250); }, async () => { const r = await pg.evaluate(() => { const w = document.querySelector(".o01bw"), c = document.querySelector(".o01tb.ppl [data-t-row] .bs1"); return { off: Math.round(c.getBoundingClientRect().left - w.getBoundingClientRect().left), sl: Math.round(w.scrollLeft), mark: w.classList.contains("o01scd") }; }); return (r.off === 38 && r.sl === 1500 && r.mark) || r; });
await step("Columns hides one column and the table keeps its place", async () => { await pg.click('[data-t-menu="cols"]'); await pg.click('[data-t-col="skills"]'); }, async () => { const sl = await pg.evaluate(() => Math.round(document.querySelector(".o01bw").scrollLeft)); return ((await heads()).length === 20 && (await txt('[data-t-menu="cols"] em')) === "18 of 19" && await cnt(".o01cm") === 1 && sl > 0) || { cells: (await heads()).length, label: await txt('[data-t-menu="cols"] em'), sl }; });
await step("Show all brings the column back", () => pg.click("[data-t-colall]"), async () => (await heads()).length === 21 || (await heads()).length);
await step("a column moves inside its category by its grip", async () => {
  const g = await pg.locator('[data-t-grip="company"]').boundingBox(), t = await pg.locator('[data-t-ci="title"]').boundingBox();
  await pg.mouse.move(g.x + g.width / 2, g.y + g.height / 2); await pg.mouse.down(); await pg.mouse.move(g.x + 5, t.y + 4, { steps: 6 }); await pg.mouse.up(); },
  async () => { const h = await heads(); return h.indexOf("Company") > -1 && h.indexOf("Company") < h.indexOf("Job title") || h.slice(0, 5); });
await step("Reset order and widths puts Job title first again", () => pg.click("[data-t-wreset]"), async () => { const h = await heads(); return h.indexOf("Job title") < h.indexOf("Company") || h.slice(0, 5); });
await step("Escape closes the columns menu", () => pg.keyboard.press("Escape"), async () => await cnt(".o01cm") === 0 && (await scr()).includes("v-o01-need") || { menu: await cnt(".o01cm") });
await step("the edge of a header makes the column wider", async () => {
  await pg.evaluate(() => { document.querySelector(".o01bw").scrollLeft = 0; }); await pg.waitForTimeout(150);
  const before = await pg.evaluate(() => Math.round(document.querySelector('[data-t-rz="title"]').parentElement.getBoundingClientRect().width));
  const z = await pg.locator('[data-t-rz="title"]').boundingBox(); await pg.mouse.move(z.x + z.width / 2, z.y + z.height / 2); await pg.mouse.down(); await pg.mouse.move(z.x + 84, z.y + 4, { steps: 5 }); await pg.mouse.up();
  pg.__w = before; },
  async () => { const w = await pg.evaluate(() => Math.round(document.querySelector('[data-t-rz="title"]').parentElement.getBoundingClientRect().width)); return (w >= pg.__w + 70) || { before: pg.__w, after: w }; });
await step("two ticked people show the actions for the ticked", async () => { await pg.check("[data-t-tick] >> nth=0"); await pg.check("[data-t-tick] >> nth=1"); }, async () => await cnt(".o01nt-bar.sel") === 1 && (await txt(".o01nt-n b")) === "2" && await cnt(".o01tb.ppl .o01tr.tk") === 2 && await cnt("aside.o01pn.person") === 0 || { bar: await cnt(".o01nt-bar.sel"), tk: await cnt(".o01tb.ppl .o01tr.tk") });
await step("the ticks are cleared", () => pg.click("[data-t-untick]"), async () => await cnt(".o01nt-bar.sel") === 0 && await cnt("[data-t-q]") === 1 || await cnt(".o01nt-bar.sel"));
await step("the search narrows the rows as the person types", () => pg.fill("[data-t-q]", "safety"), async () => { const v = await rows(), c = +(await txt("[data-t-count]")); return (v >= 1 && v < 10 && c === v) || { visible: v, count: c }; });
await step("an empty search shows the 10 people again", () => pg.fill("[data-t-q]", ""), async () => await rows() === 10 || await rows());
/* Steps 25 and 26 check (a) the people who pass are in strict score order and (b) every failing row comes after every passing row.
   BREAK=1 moves one failing row above a passing one in what the step reads, so (b) must turn the step red. */
const gateRows = async () => { const r = await pg.evaluate(() => [...document.querySelectorAll(".o01tb.ppl [data-t-row]")].map(x => ({ s: +((x.querySelector(".ring b") || {}).innerText), out: x.classList.contains("o01out") })));
  if (BREAK) { const i = r.findIndex(x => x.out); if (i > 0) { const t = r[i]; r.splice(i, 1); r.splice(i - 1, 0, t); } } return r; };
const gateOk = (r, up) => { const pass = r.filter(x => !x.out).map(x => x.s), first = r.findIndex(x => x.out);
  const a = pass.every((x, i) => !i || (up ? pass[i - 1] <= x : pass[i - 1] >= x)), b = first < 0 || r.slice(first).every(x => x.out);
  return (r.length === 10 && a && b) || { rows: r.length, passOrdered: a, failingLast: b, read: r.map(x => (x.out ? "out " : "") + x.s) }; };
await step("the Score header reverses the order", () => pg.click('[data-t-sort="score"]'), async () => gateOk(await gateRows(), true));
await step("a second click puts the best score first again", () => pg.click('[data-t-sort="score"]'), async () => gateOk(await gateRows(), false));
await step("criteria and schedule open with 3 columns, then close", async () => { await pg.click("[data-s-open]"); await pg.waitForTimeout(250); if (await cnt(".o01dg > div") !== 3) throw new Error("not 3 columns"); await pg.click("[data-s-open]"); }, async () => await cnt(".o01dg") === 0 || await cnt(".o01dg"));
await step("click on a person docks the person on the right, with the place in the table", () => pg.click(".o01tb.ppl [data-t-row] >> nth=2 >> .who .t"), async () => await cnt("aside.o01pn.person") === 1 && await cnt(".o01tb.ppl .o01tr.on") === 1 && (await txt("aside.o01pn .o01nt-pg")) === "3 of 10" || { panel: await cnt("aside.o01pn.person"), on: await cnt(".o01tb.ppl .o01tr.on") });
const name1 = await pg.locator("aside.o01pn.person header .tt b").innerText().catch(() => "");
await step("next arrow moves to the next person", () => pg.click('aside.o01pn [data-s-nav="1"]'), async () => { const nm = await txt("aside.o01pn.person header .tt b"); return (nm && nm !== name1 && (await txt("aside.o01pn .o01nt-pg")) === "4 of 10") || "same person"; });
await step("expand opens the full profile page", () => pg.click('aside.o01pn.person [data-go="o01-profile"]'), async () => (await scr()).includes("v-o01-profile") && await cnt(".o01pf-who h1") === 1 || await scr());
await step("the way back of the profile returns to the people table of the need", () => pg.click('a:not(.ni)[data-go="o01-need"]:visible >> nth=0'), async () => (await scr()).includes("v-o01-need") && await rows() === 10 || { scr: await scr(), rows: await rows() });
await step("Escape again closes the docked person", () => pg.keyboard.press("Escape"), async () => await cnt("aside.o01pn.person") === 0 || await cnt("aside.o01pn.person"));

/* ---------- what the app starter table has ---------- */
await step("group by Status: one header per status, the 10 people under them", async () => { await pg.click('[data-t-menu="group"]'); await pg.click('[data-t-grp="status"]'); }, async () => { const g = await pg.locator(".o01nt-gh").count(), s = await statuses(); const order = ["Sourced", "Selected", "Contacted", "Replied", "Interviewed", "Submitted"]; const ok = s.every((x, i) => !i || order.indexOf(s[i - 1]) <= order.indexOf(x)); return (g === new Set(s).size && g >= 3 && await rows() === 10 && ok && await cnt(".o01nt-ga") === g) || { groups: g, s }; });
await step("a group folds and its people leave the table", () => pg.click(".o01nt-gh >> nth=0"), async () => { const k = await rows(); return (k < 10 && await cnt(".o01nt-gh.cl") === 1) || k; });
await step("No groups returns the plain table", async () => { await pg.click('[data-t-menu="group"]'); await pg.click('[data-t-grp=""] >> nth=0'); }, async () => await cnt(".o01nt-gh") === 0 && await rows() === 10 || { g: await cnt(".o01nt-gh"), r: await rows() });
await step("sort on two levels: Status, then shift and click Score", async () => { await pg.click('[data-t-sort="status"]'); await pg.click('[data-t-sort="score"]', { modifiers: ["Shift"] }); },
  async () => { const s = await statuses(), v = await scores(), order = ["Sourced", "Selected", "Contacted", "Replied", "Interviewed", "Submitted"]; const ok = s.every((x, i) => !i || order.indexOf(s[i - 1]) < order.indexOf(x) || (s[i - 1] === x && v[i - 1] >= v[i])); return (ok && await cnt(".o01sh sup") === 2) || { s, v, sup: await cnt(".o01sh sup") }; });
await step("the Sort menu lists the two levels", () => pg.click('[data-t-menu="sort"]'), async () => await cnt(".o01nt-fp.s .o01nt-fr") === 2 || await cnt(".o01nt-fp.s .o01nt-fr"));
await step("a quick filter on Status keeps Sourced only", async () => { await pg.keyboard.press("Escape"); await pg.click('[data-t-menu="qf:status"]'); await pg.click('[data-t-qv="status"][data-v="Sourced"]'); }, async () => { const s = await statuses(); return (s.length === 5 && s.every(x => x === "Sourced") && await cnt(".o01nt-fc") === 1) || s; });
await step("a second filter from the builder: Experience at least 15", async () => {
  await pg.keyboard.press("Escape"); await pg.click('[data-t-menu="filter"]'); await pg.click("[data-t-fadd]"); await pg.selectOption('[data-t-fc="1"]', "exp"); await pg.selectOption('[data-t-fo="1"]', "gte"); await pg.fill('[data-t-fv="1"]', "15"); await pg.locator('[data-t-fv="1"]').press("Tab"); },
  async () => { const yrs = await pg.evaluate(() => [...document.querySelectorAll(".o01tb.ppl [data-t-row] .who small")].map(x => +((x.innerText.match(/(\d+) years/) || [])[1] || 0))); return (yrs.length >= 1 && yrs.length < 5 && yrs.every(y => y >= 15) && await cnt(".o01nt-fc") === 2) || { yrs, chips: await cnt(".o01nt-fc") }; });
await step("Clear all filters brings the 10 back", async () => { await pg.keyboard.press("Escape"); await pg.click(".o01nt-chips [data-t-fclr]"); }, async () => await rows() === 10 && await cnt(".o01nt-fc") === 0 || { r: await rows() });
await step("typing a value offers it as a filter: Status is Contacted", async () => { await pg.click("[data-t-q]"); await pg.keyboard.type("contacted"); await pg.waitForTimeout(150); await pg.click('[data-t-sug="status"][data-v="Contacted"]'); },
  async () => { const s = await statuses(); return (s.length === 2 && s.every(x => x === "Contacted") && (await txt(".o01nt-fc")).includes("Contacted") && (await pg.inputValue("[data-t-q]")) === "") || { s }; });
await step("a company cell filters the table to that company", async () => { await pg.click(".o01chips-none, .o01nt-chips [data-t-fclr]"); await pg.click(".o01tb.ppl [data-t-row] >> nth=0 >> [data-t-pick]"); }, async () => await rows() === 1 && (await txt(".o01nt-fc")).includes("Company") || { r: await rows() });
await step("a search that finds no one shows the empty table and its way back", async () => { await pg.click(".o01nt-chips [data-t-fclr]"); await pg.fill("[data-t-q]", "zzqx"); }, async () => await cnt(".o01nt-empty") === 1 && await rows() === 0 || { empty: await cnt(".o01nt-empty") });
await step("Clear the search and filters shows the 10 people", () => pg.click("[data-t-reset]"), async () => await rows() === 10 && await cnt(".o01nt-empty") === 0 || await rows());
await step("the saved view Best matches shows the people scored 70 or more", async () => { globalThis.__all70 = (await scores()).filter(x => x >= 70).length; await pg.click('[data-t-view="best"]'); }, async () => { const v = await scores(); return (v.length > 0 && v.length === globalThis.__all70 && v.every(x => x >= 70) && await cnt('[data-t-view="best"].on') === 1) || v; });
await step("a changed view is saved under a name and becomes a tab", async () => { await pg.click('[data-t-menu="group"]'); await pg.click('[data-t-grp="source"]'); await pg.click('[data-t-menu="save"]'); await pg.fill("[data-t-vname]", "Best by source"); await pg.click("[data-t-vsave]"); },
  async () => { const on = await txt(".o01nt-vt button.on"); return (on.includes("Best by source") && await cnt(".o01nt-vt button") === 5 && await cnt(".o01nt-save") === 0 && await cnt(".o01nt-gh") >= 1) || { on, tabs: await cnt(".o01nt-vt button") }; });
await step("All people returns to the 10", () => pg.click('[data-t-view="all"]'), async () => await rows() === 10 && await cnt(".o01nt-gh") === 0 || await rows());
await step("Export, CSV of this view: a file with a header in the table's column order (Name, Status, ...) and one line per person, each value under its own header", async () => { await pg.click('[data-t-menu="export"]'); const [d] = await Promise.all([pg.waitForEvent("download"), pg.click('[data-t-csv="view"]')]); pg.__f = { name: d.suggestedFilename(), csv: await pg.evaluate(() => window.O01TABLE.last.csv) }; },
  async () => { const L = pg.__f.csv.split("\n"); const P = l => { const o = []; let c = "", q = false; for (let i = 0; i < l.length; i++) { const ch = l[i]; if (q) { if (ch === '"' && l[i + 1] === '"') { c += '"'; i++; } else if (ch === '"') q = false; else c += ch; } else if (ch === '"') q = true; else if (ch === ",") { o.push(c); c = ""; } else c += ch; } o.push(c); return o; };
    const H = P(L[0]), R = L.slice(1).filter(Boolean).map(P), si = H.indexOf("Status"), ni = H.indexOf("Name"), ji = H.indexOf("Job title"), names = await pg.evaluate(() => window.APP.P.flatMap(p => [p.short, p.name])), ST = /^(Sourced|Selected|Contacted|Replied|Interviewed|Submitted|Skipped)$/;
    const agree = R.length === 10 && R.every(r => r.length === H.length && names.includes(r[ni]) && ST.test(r[si]) && !ST.test(r[ji]));
    return (pg.__f.name.endsWith(".csv") && L.length === 11 && L[0].startsWith('"Name","Status","Job title","Company","Score"') && agree) || { name: pg.__f.name, lines: L.length, head: L[0].slice(0, 80), agree, r0: R[0] && R[0].slice(0, 4) }; });
const cBefore = +(await pg.locator(".o01fc >> nth=2 >> .num >> nth=0").innerText().catch(() => "0"));
await step("Set status on the ticked: a Sourced person moves to Contacted and the funnel follows", async () => {
  const i = await pg.evaluate(() => [...document.querySelectorAll(".o01tb.ppl [data-t-row]")].findIndex(r => r.querySelector(".o01stt").innerText.trim() === "Sourced")); await pg.check(`[data-t-tick] >> nth=${i}`);
  await pg.click('[data-t-menu="edit"]'); await pg.click('[data-t-bedit="status"][data-v="Contacted"]'); },
  async () => { const c = +(await pg.locator(".o01fc >> nth=2 >> .num >> nth=0").innerText()), s = await statuses(); return (c === cBefore + 1 && s.filter(x => x === "Contacted").length === 3) || { before: cBefore, after: c }; });
await step("one status changes in its cell", async () => { await pg.click(".o01tb.ppl [data-t-row] >> nth=0 >> .o01stt"); await pg.click('[data-t-cedit="status"][data-v="Replied"]'); }, async () => (await statuses())[0] === "Replied" || (await statuses())[0]);
await step("Remove takes a ticked person out of the need after a review", async () => { await pg.check("[data-t-tick] >> nth=9"); await pg.click('[data-t-menu="rm"]'); if (await cnt(".o01nt-rml > span") !== 1) throw new Error("review does not list one person"); await pg.click("[data-t-rmok]"); }, async () => await rows() === 9 && (await txt("[data-t-of]")).trim() === "" || await rows());
await step("keyboard: j marks a row, x ticks it, Escape clears", async () => { await pg.click(".o01nh h1"); await pg.keyboard.press("j"); await pg.keyboard.press("j"); await pg.keyboard.press("x"); },
  async () => { const r = await pg.evaluate(() => ({ fc: document.querySelectorAll(".o01tb.ppl .o01tr.fc").length, tk: document.querySelectorAll(".o01tb.ppl .o01tr.tk").length })); if (!(r.fc === 1 && r.tk === 1)) return r; await pg.keyboard.press("Escape"); await pg.waitForTimeout(250); return await cnt(".o01tb.ppl .o01tr.tk") === 0 || "Escape left the tick"; });
await step("keyboard: Enter docks the marked person, slash goes to the search", async () => { await pg.keyboard.press("Escape"); await pg.keyboard.press("j"); await pg.keyboard.press("Enter"); await pg.waitForTimeout(250); if (await cnt("aside.o01pn.person") !== 1) throw new Error("Enter did not dock"); await pg.keyboard.press("Escape"); await pg.waitForTimeout(250); await pg.keyboard.press("/"); },
  async () => await pg.evaluate(() => document.activeElement && document.activeElement.matches("[data-t-q]")) || "search not focused");
await step("menu Home returns to Home", () => pg.click('.side .nav a[data-go="o01-home"]'), async () => (await scr()).includes("v-o01-home") || await scr());
/*
   Real mode, store ON, nopdl=1; the store is answered by this test from its own memory, so a need saved by the page comes back after a reload.
   A need is made in the page the way New need saves one (X.needs + X.save; with criteria: X.addCrit + X.confirmCrit), the page is reloaded,
   and the block "Criteria and schedule" of that need is read: its chip, its bar, its column. The sample need's criteria never show. ---- */
{
  const say = (ok, l, x) => { if (!ok) bad++; n++; console.log((ok ? "OK  " : "BAD ") + l + (ok || x === undefined ? "" : " -> " + JSON.stringify(x).slice(0, 400))); };
  const SAMPLE = ["Master or equivalent", "5 years contract or claim", "Infrastructure projects", "French and Dutch", "Negotiation"];
  const r7 = async withCrit => {
    const p2 = await b.newPage({ viewport: { width: 1440, height: 900 } }); p2.setDefaultTimeout(5000); const e2 = [], db = {};
    p2.on("pageerror", e => e2.push(String(e.message).slice(0, 200)));
    await p2.route(u => !/^(localhost|127\.0\.0\.1)$/.test(new URL(u).hostname), r => r.abort());
    await p2.route(u => new URL(u).pathname.startsWith("/api/"), r => { const q = r.request(), pa = new URL(q.url()).pathname, J = (c, v) => r.fulfill({ status: c, contentType: "application/json", body: JSON.stringify(v) });
      if (pa === "/api/v3/crm") return J(200, { mode: "real", available: true, reason: null });
      if (pa.startsWith("/api/v3/crm/")) return J(200, { mode: "real", available: true, total: 0, needs: [], people: [], clients: [], history: [] });
      if (pa === "/api/v3/state" && q.method() === "GET") { const skip = (new URL(q.url()).searchParams.get("skip") || "").split(",").filter(Boolean), ks = Object.keys(db).filter(k => !skip.some(x => k.startsWith(x)));
        return J(200, { docs: Object.fromEntries(ks.map(k => [k, db[k]])), at: Object.fromEntries(ks.map(k => [k, "t0"])), me: { userId: "u-test", email: "person3@example.test" } }); }
      if (pa.startsWith("/api/v3/state/")) { const k = decodeURIComponent(pa.slice("/api/v3/state/".length));
        if (q.method() === "PUT") { try { db[k] = JSON.parse(q.postData() || "{}").value; } catch (e) { /* not JSON */ } return J(200, { ok: true, key: k, at: "t1" }); }
        return db[k] ? J(200, { key: k, value: db[k], at: "t0" }) : J(404, { error: { code: "not-found", message: "no document under this key" } }); }
      return J(503, { error: { code: "unavailable", message: "the service is not reached in this test" } }); });
    await p2.goto(APP_BASE + "?view=o01-home&nopdl=1&chrome=0", { waitUntil: "load" }); await p2.waitForTimeout(1200);
    await p2.evaluate(async wc => { const X = window.O01X, i = X.needs.length;
      const nd = { need: "Invented site supervisor", client: "Invented client B", clientTeam: "", closes: "", col: "", contacted: 0, domain: "", found: 0, g: 0, i, interview: 0, kept: 0, last_run: "", mine: true, new: 0, own: [], replied: 0, state: "running", submitted: 0, team: "", tone: "soft", week: 0 };
      X.needs.push(nd); X.ui.open = i; X.open = nd; X.save("needs"); X.save("ui");
      if (wc) { X.addCrit([{ name: "Crane licence", source: "Stated in the need", must: true, parts: [] }, { name: "Spanish", source: "Stated in the need", must: false, parts: [] }, { name: "Site supervision years", source: "Stated in the need", must: false, parts: [] }]); X.confirmCrit(nd); }
      await window.AppStore.flush(); }, withCrit);
    await p2.goto(APP_BASE + "?view=o01-need&tab=people&nopdl=1&chrome=0", { waitUntil: "load" }); await p2.waitForTimeout(1400); /* 6A: the criteria and the bar are on the People tab */
    await p2.click("[data-s-open]", { timeout: 3000 }).catch(() => {}); await p2.waitForTimeout(600);
    const r = await p2.evaluate(() => { const dd = document.querySelector(".o01dd"); const chips = dd ? [...dd.querySelectorAll(".o01ddh .chip")].map(c => c.innerText.trim()) : [];
      return { need: (document.querySelector("#view h1, .o01nd-hd h1") || {}).innerText || "", chip: chips.find(t => /assessment criteri/i.test(t)) || "", bar: !!document.querySelector("[data-s-nocrit]"), col: [...document.querySelectorAll(".o01dd .o01ac b")].map(e => e.innerText.trim()), empty: (document.querySelector(".o01dd [data-s-noac]") || {}).innerText || "", txt: document.body.innerText }; });
    return { p2, e2, r };
  };
  { const { p2, e2, r } = await r7(true);
    say(!SAMPLE.some(x => r.col.includes(x)) && ["Crane licence", "Spanish", "Site supervision years"].every(x => r.col.includes(x)) && r.col.length === 3, "r7 need with criteria: the column lists the need's own criteria, no sample one", r.col);
    say(/^3 assessment criteria/.test(r.chip) && !r.bar, "r7 need with criteria: the chip counts them and the bar is gone", { chip: r.chip, bar: r.bar });
    if (process.env.NN_OUT) await p2.screenshot({ path: path.join(process.env.NN_OUT, "R7-need-with-criteria.png"), fullPage: true });
    say(e2.length === 0, "r7 need with criteria: no page error", e2.slice(0, 2)); await p2.close(); }
  { const { p2, e2, r } = await r7(false);
    say(r.col.length === 0 && !SAMPLE.some(x => r.txt.includes(x)) && /No assessment criterion yet/.test(r.empty), "r7 need without criteria: no sample criterion, \"No assessment criterion yet\" with the way to add one", { col: r.col, empty: r.empty, sample: SAMPLE.filter(x => r.txt.includes(x)) });
    say(/No assessment criteria/.test(r.chip) && r.bar, "r7 need without criteria: the chip and the bar say so", { chip: r.chip, bar: r.bar });
    if (process.env.NN_OUT) await p2.screenshot({ path: path.join(process.env.NN_OUT, "R7-need-without-criteria.png"), fullPage: true });
    say(e2.length === 0, "r7 need without criteria: no page error", e2.slice(0, 2)); await p2.close(); }
}
/* The Needs list
   keeps its cards. Real mode, store ON (answered here), nopdl=1: two needs saved by the page (one made from a CRM request, one made in Moonshine),
   25 invented open requests in CRM (20 a page), the request's own text for New need. NN_OUT=<folder> keeps captures. ---- */
{
  const say = (ok, l, x) => { if (!ok) bad++; n++; console.log((ok ? "OK  " : "BAD ") + l + (ok || x === undefined ? "" : " -> " + JSON.stringify(x).slice(0, 400))); };
  const REQS = Array.from({ length: 25 }, (_, i) => ({ id: "opportunity:" + (100 + i), title: "Request title " + i, client: { name: "Invented client " + "ABC"[i % 3] }, received: "2026-12-0" + (1 + i % 5), place: "Ghent" }));
  const r8 = async (opts = {}) => {
    const p2 = await b.newPage({ viewport: { width: opts.w || 1440, height: opts.h || 900 } }); p2.setDefaultTimeout(5000); const e2 = [], db = {}, calls = [];
    p2.on("pageerror", e => e2.push(String(e.message).slice(0, 200)));
    await p2.route(u => !/^(localhost|127\.0\.0\.1)$/.test(new globalThis.URL(u).hostname), r => r.abort());
    await p2.route(u => new globalThis.URL(u).pathname.startsWith("/api/"), async r => { const q = r.request(), U = new globalThis.URL(q.url()), pa = U.pathname, J = (c, v) => r.fulfill({ status: c, contentType: "application/json", body: JSON.stringify(v) });
      if (pa === "/api/v3/crm") return J(200, { mode: "real", available: true, reason: null });
      if (pa === "/api/v3/copy/requests") { const body = JSON.parse(q.postData() || "{}"); if (!(body.limit === 1 && !body.exclude)) calls.push("requests " + (q.postData() || "")); /* the page start (screen.js hfLoad) asks this route for ONE line to count the list ({ open: true, limit: 1 }): not the Needs page's own call */ if (opts.silent) return J(200, { mode: "real", available: false, reason: "The copy did not answer" });
        let rows = REQS.filter(x => !(body.exclude || []).includes(x.id)); const qq = String(body.q || "").toLowerCase(); if (qq) rows = rows.filter(x => [x.title, x.client.name].join(" ").toLowerCase().includes(qq)); const off = body.offset || 0, lim = body.limit || 50;
        return J(200, { mode: "real", available: true, total: rows.length, offset: off, limit: lim, tookMs: 1, requests: rows.slice(off, off + lim).map(x => ({ ...x, team: "No team stated" })) }); }
      if (pa === "/api/v3/copy/request") { calls.push("request " + U.searchParams.get("id")); const rq = REQS.find(x => x.id === U.searchParams.get("id")) || REQS[0]; return J(200, { mode: "real", available: true, request: { ...rq, team: "No team stated", text: "Invented text of " + rq.title + ". A site role with a crane licence." } }); }
      if (pa.startsWith("/api/v3/crm/")) return J(200, { mode: "real", available: true, total: 0, people: [], clients: [], history: [] });
      if (pa === "/api/v3/ai/read-need") return J(200, { title: null, criteria: [] });
      if (pa === "/api/v3/state" && q.method() === "GET") { const skip = (U.searchParams.get("skip") || "").split(",").filter(Boolean), ks = Object.keys(db).filter(k => !skip.some(x => k.startsWith(x)));
        return J(200, { docs: Object.fromEntries(ks.map(k => [k, db[k]])), at: Object.fromEntries(ks.map(k => [k, "t0"])), me: { userId: "u-test", email: "person3@example.test" } }); }
      if (pa.startsWith("/api/v3/state/")) { const k = decodeURIComponent(pa.slice("/api/v3/state/".length));
        if (q.method() === "PUT") { try { db[k] = JSON.parse(q.postData() || "{}").value; } catch (e) { /* not JSON */ } return J(200, { ok: true, key: k, at: "t1" }); }
        return db[k] ? J(200, { key: k, value: db[k], at: "t0" }) : J(404, { error: { code: "not-found", message: "no document under this key" } }); }
      return J(503, { error: { code: "unavailable", message: "the service is not reached in this test" } }); });
    await p2.goto(APP_BASE + "?view=o01-home&nopdl=1&chrome=0", { waitUntil: "load" }); await p2.waitForTimeout(1200);
    await p2.evaluate(async () => { const X = window.O01X; const base = { clientTeam: "", closes: "", col: "", contacted: 0, domain: "", found: 0, g: 0, interview: 0, kept: 0, last_run: "", mine: true, new: 0, own: [], replied: 0, state: "running", submitted: 0, team: "", tone: "soft", week: 0 };
      X.needs.push({ ...base, need: "CRM crane operator", client: "Invented client B", i: X.needs.length, boId: "opportunity:103" }); X.needs.push({ ...base, need: "Moonshine welder", client: "Invented client D", i: X.needs.length });
      X.save("needs"); await window.AppStore.flush(); });
    await p2.goto(APP_BASE + "?view=o01-needs&nopdl=1&chrome=0", { waitUntil: "load" }); await p2.waitForTimeout(1600);
    return { p2, e2, calls };
  };
  const list = p2 => p2.evaluate(() => ({ cards: [...document.querySelectorAll(".o01nc")].map(c => ({ t: (c.querySelector(".tt b") || {}).innerText || "", tags: [...c.querySelectorAll(".o01nsrc")].map(e => e.innerText.trim()) })), group: !!document.querySelector("[data-s-bg]"), rows: [...document.querySelectorAll("[data-s-bgrow]")].map(e => (e.querySelector("b") || {}).innerText || ""), count: (document.querySelector("[data-s-bgcount]") || {}).innerText || "", line: (document.querySelector("[data-s-bgoff]") || {}).innerText || "", txt: document.body.innerText }));
  { const { p2, e2, calls } = await r8(), a = await list(p2);
    say(a.cards.length === 2 && a.cards.every(c => c.tags.length === 1) && a.cards.find(c => /crane/.test(c.t)).tags[0] === "Synced from the CRM" && a.cards.find(c => /welder/.test(c.t)).tags[0] === "Made in Moonshine", "r8 each need card carries one tag: Synced from the CRM or Made in Moonshine", a.cards);
    say(a.group && a.count === "24" && a.rows.length === 20 && !a.rows.includes("Request title 3"), "r8 the group \"From CRM\": 24 requests not started, 20 shown (the one that is a need left out)", { group: a.group, count: a.count, rows: a.rows.length });
    if (process.env.NN_OUT) await p2.screenshot({ path: path.join(process.env.NN_OUT, "R8-needs-1440.png"), fullPage: true });
    await p2.click("[data-s-bgmore]", { timeout: 3000 }).catch(() => {}); await p2.waitForTimeout(900);
    const b2 = await list(p2);
    say(b2.rows.length === 24 && calls.filter(c => c.startsWith("requests")).length === 2, "r8 Show more brings the rest (the second page is read from the copy)", { rows: b2.rows.length, calls: calls.filter(c => c.startsWith("requests")) });
    /* a real wheel scroll reaches the end of the list */
    await p2.mouse.move(800, 500); for (let i = 0; i < 40; i++) { await p2.mouse.wheel(0, 500); await p2.waitForTimeout(30); } await p2.waitForTimeout(300);
    const end = await p2.evaluate(() => { const rs = [...document.querySelectorAll("[data-s-bgrow]")], last = rs[rs.length - 1]; if (!last) return { reached: false }; const r = last.getBoundingClientRect(), y = r.top + r.height / 2, hit = document.elementFromPoint(r.left + 40, y); return { reached: y > 0 && y < innerHeight && !!hit && last.contains(hit), top: Math.round(r.top) }; });
    say(end.reached, "r8 at 1440 by 900 a wheel scroll reaches the last request", end);
    /* the find field filters the needs and the requests */
    await p2.evaluate(() => window.scrollTo(0, 0)); const qi = p2.locator("[data-s-nq]"); await qi.fill("welder"); await p2.waitForTimeout(500);
    const f1 = await list(p2);
    await qi.fill("title 1"); await p2.waitForTimeout(500);
    const f2 = await list(p2);
    say(f1.cards.length === 1 && /welder/.test(f1.cards[0].t) && f1.rows.length === 0, "r8 the find field filters the needs (\"welder\": one card, no request)", { cards: f1.cards.map(c => c.t), rows: f1.rows.length });
    say(f2.cards.length === 0 && f2.rows.length === 11 && f2.rows.every(t => /^Request title 1/.test(t)), "r8 the find field filters the CRM group too (\"title 1\": 11 requests)", { cards: f2.cards.length, rows: f2.rows });
    if (process.env.NN_OUT) await p2.screenshot({ path: path.join(process.env.NN_OUT, "R8-needs-find.png"), fullPage: true });
    await qi.fill(""); await p2.waitForTimeout(500);
    await p2.click('[data-s-bgnew="0"]', { timeout: 3000 }).catch(() => {}); await p2.waitForTimeout(1500);
    const nn = await p2.evaluate(() => ({ view: (document.querySelector("#view .scr") || {}).className || "", title: (document.querySelector("[data-s-htitle]") || document.querySelector("#view h1") || {}).innerText || "", txt: document.body.innerText }));
    say(/v-o01-need(\s|$)/.test(nn.view) && /Request title 0/.test(nn.title) && calls.includes("request opportunity:100") && /Invented client A/.test(nn.txt) && /Invented text of Request title 0/.test(nn.txt), "r8 \"Create the need\" opens the need with that request's client and text (read from the copy of CRM)", { view: nn.view, title: nn.title, calls: calls.filter(c => c.startsWith("request ")) });
    if (process.env.NN_OUT) await p2.screenshot({ path: path.join(process.env.NN_OUT, "R8-create-from-request.png"), fullPage: true });
    say(e2.length === 0, "r8 no page error", e2.slice(0, 2)); await p2.close(); }
  { const { p2, e2 } = await r8({ w: 1280, h: 800 });
    await p2.click("[data-s-bgmore]", { timeout: 3000 }).catch(() => {}); await p2.waitForTimeout(900);
    await p2.mouse.move(700, 450); for (let i = 0; i < 40; i++) { await p2.mouse.wheel(0, 500); await p2.waitForTimeout(30); } await p2.waitForTimeout(300);
    const end = await p2.evaluate(() => { const rs = [...document.querySelectorAll("[data-s-bgrow]")], last = rs[rs.length - 1]; if (!last) return { reached: false, rows: 0 }; const r = last.getBoundingClientRect(), y = r.top + r.height / 2, hit = document.elementFromPoint(r.left + 40, y); return { reached: y > 0 && y < innerHeight && !!hit && last.contains(hit), rows: rs.length }; });
    say(end.reached && end.rows === 24, "r8 at 1280 by 800 a wheel scroll reaches the last request", end);
    if (process.env.NN_OUT) await p2.screenshot({ path: path.join(process.env.NN_OUT, "R8-needs-1280-bottom.png") });
    say(e2.length === 0, "r8 at 1280: no page error", e2.slice(0, 2)); await p2.close(); }
  { const { p2, e2 } = await r8({ silent: true }), a = await list(p2);
    say(/^The CRM copy did not answer\.\s*Try again$/.test(a.line.replace(/\s+/g, " ").trim()) && !/APP_|environment variable/.test(a.txt) && a.cards.length === 2, "r8 copy silent: one plain line with Try again, the needs stay", { line: a.line, cards: a.cards.length });
    if (process.env.NN_OUT) await p2.screenshot({ path: path.join(process.env.NN_OUT, "R8-needs-crm-silent.png"), fullPage: true });
    say(e2.length === 0, "r8 CRM silent: no page error", e2.slice(0, 2)); await p2.close(); }
  /* sample mode: the tags and the group show with the sample data */
  { await pg.goto(APP_BASE + "?view=o01-needs&chrome=0&nopdl=1", { waitUntil: "load" }); await pg.waitForTimeout(800);
    const a = await list(pg);
    say(a.cards.length > 0 && a.cards.every(c => c.tags.length === 1) && a.cards.some(c => c.tags[0] === "Synced from the CRM") && a.group && a.rows.length >= 1, "r8 sample mode: tags on the cards and the group of sample requests", { cards: a.cards.length, tags: a.cards.map(c => c.tags[0]), rows: a.rows.length }); }
}
console.log("ERRORS " + errs.length + (errs.length ? " " + JSON.stringify(errs.slice(0, 4)) : ""));
console.log("RESULT " + (bad ? bad + " of " + n + " steps BAD" : "all " + n + " steps OK"));
clearTimeout(kill); await b.close(); process.exit(bad || errs.length ? 1 : 0);
