// APP_BASE sets the app address.
// node drive-dash.mjs [break]   Clicks through the team dashboard (view o01-dash) like a user; one line per step: OK or BAD plus what is on screen.
// With "break", one check expects a wrong figure on purpose, to prove the run can fail.
import "./lib/env.mjs";
import path from "node:path";
const APP_BASE = process.env.APP_BASE || "http://localhost:5173/app/ui/index.html"; // v3 port: the app address
const pw = await import("playwright");
const { chromium } = pw.default || pw;
const BREAK = (process.argv[2] === "break" || process.env.BREAK === "1");
const kill = setTimeout(() => { console.log("HARD TIMEOUT"); process.exit(3); }, 120000);
const b = await chromium.launch({ headless: true });
const pg = await b.newPage({ viewport: { width: 1440, height: 800 } });
{ const __goto = pg.goto.bind(pg); pg.goto = async (u, o) => { const x = new globalThis.URL(u); x.searchParams.set("nostore", "1"); const r = await __goto(x.toString(), o); if (!globalThis.__shown) { globalThis.__shown = 1; console.log("ADDRESS " + x.toString() + " store-off=" + await pg.evaluate(() => !!(window.AppStore && window.AppStore.off))); } return r; }; } // v3 port: every address opened carries nostore=1
pg.setDefaultTimeout(5000);
const errs = [];
pg.on("pageerror", e => errs.push("PAGEERROR " + String(e).slice(0, 200)));
pg.on("console", m => { if (m.type() === "error") errs.push(m.text().slice(0, 200)); });
let bad = 0;
const scr = () => pg.evaluate(() => (document.querySelector("#view .scr") || {}).className || "none");
const cnt = sel => pg.locator(sel).count();
const txt = sel => pg.locator(sel).innerText();
const tiles = () => pg.evaluate(() => [...document.querySelectorAll(".o01ds-t")].map(t => t.dataset.id).join(","));
const funnel = () => pg.evaluate(() => [...document.querySelectorAll(".t-funnel .o01fc .v b")].map(b => +b.textContent));
/* the figures of data.js, read in the page: the counts of each need, summed */
const truth = (k) => pg.evaluate(k => { const X = window.O01X; return k === "week" ? X.needs.reduce((a, n) => a + n.week, 0) : ["found", "kept", "contacted", "replied", "interview", "submitted"].map(f => X.needs.reduce((a, n) => a + (n[f] || 0), 0)); }, k);
async function step(name, act, check) {
  try { await act(); await pg.waitForTimeout(350); const r = await check(); const ok = r === true; if (!ok) bad++; console.log((ok ? "OK  " : "BAD ") + name + (ok ? "" : " -> " + JSON.stringify(r))); }
  catch (e) { bad++; console.log("BAD " + name + " -> " + String(e).slice(0, 160)); }
}
await pg.goto(APP_BASE + "?view=o01-home&chrome=0", { waitUntil: "load" });
await pg.waitForTimeout(900);
await step("menu Dashboard opens the team dashboard with 7 tiles", () => pg.click('.side .nav a[data-go="o01-dash"]'), async () => { await pg.waitForTimeout(700); return (await scr()).includes("v-o01-dash") && await cnt(".o01ds-t") === 7 || { scr: await scr(), tiles: await cnt(".o01ds-t") }; });
await step("the whole dashboard fits one screen at 1440x800, no scroll", async () => {}, async () => { const r = await pg.evaluate(() => { const s = document.querySelector("#view .scr"); return { sh: s.scrollHeight, ch: s.clientHeight, low: Math.max(...[...document.querySelectorAll(".o01ds-t")].map(t => t.getBoundingClientRect().bottom)), vh: innerHeight }; }); return (r.sh <= r.ch + 1 && r.low <= r.vh) || r; });
await step("the funnel shows the 6 steps with the sums of data.js", async () => {}, async () => { const f = await funnel(), t = await truth(); if (BREAK) t[0] = 96; return (f.length === 6 && f.join() === t.join()) || { screen: f, data: t }; });
await step("a click on the step Selected opens a panel beside the tiles", () => pg.click('.t-funnel .o01fc[data-s-a="1"]'), async () => { const r = await pg.evaluate(() => { const p = document.querySelector("aside.o01ds-pn"), g = document.querySelector(".o01ds-g"); return p && { pl: Math.round(p.getBoundingClientRect().left), gr: Math.round(g.getBoundingClientRect().right), gw: Math.round(g.getBoundingClientRect().width) }; }); return (r && r.pl > r.gr && r.gw > 500) || r; });
await step("the panel counts 29, the number of the step, and its needs add up to it", async () => {}, async () => { const n = +(await txt("aside.o01ds-pn .o01ds-pc")), v = (await pg.locator("aside.o01ds-pn .o01ds-nv b").allInnerTexts()).map(Number), f = (await funnel())[1]; return (n === f && n === 29 && v.reduce((a, x) => a + x, 0) === n) || { panel: n, step: f, rows: v }; });
await step("the first need lists its 5 selected people by name", async () => {}, async () => await cnt("aside.o01ds-pn .o01ds-nb >> nth=0 >> .o01ds-pr") === 5 || await cnt("aside.o01ds-pn .o01ds-nb >> nth=0 >> .o01ds-pr"));
await step("a person in the panel opens the full profile", () => pg.click("aside.o01ds-pn .o01ds-pr >> nth=0"), async () => await cnt("#peek.open") === 1 || await cnt("#peek.open"));
await step("Escape closes the profile, the panel stays", () => pg.keyboard.press("Escape"), async () => await cnt("#peek.open") === 0 && await cnt("aside.o01ds-pn") === 1 || { peek: await cnt("#peek.open"), panel: await cnt("aside.o01ds-pn") });
await step("expand gives the panel the whole area", () => pg.click("aside.o01ds-pn [data-s-full]"), async () => { const r = await pg.evaluate(() => ({ grid: getComputedStyle(document.querySelector(".o01ds-g")).display, w: Math.round(document.querySelector("aside.o01ds-pn").getBoundingClientRect().width) })); return (r.grid === "none" && r.w > 1000) || r; });
await step("the expanded panel shows the place of each person", async () => {}, async () => { const v = await pg.evaluate(() => [...document.querySelectorAll("aside.o01ds-pn .o01ds-pr .o01ds-x")].filter(x => getComputedStyle(x).display !== "none").length); return v === 5 || v; });
await step("Escape brings the panel back beside the tiles", () => pg.keyboard.press("Escape"), async () => await cnt("aside.o01ds-pn.full") === 0 && await cnt("aside.o01ds-pn") === 1 && await pg.evaluate(() => getComputedStyle(document.querySelector(".o01ds-g")).display) === "grid" || "still expanded");
await step("Escape again closes the panel", () => pg.keyboard.press("Escape"), async () => await cnt("aside.o01ds-pn") === 0 || await cnt("aside.o01ds-pn"));
await step("a member row opens the member beside, with the same count of needs", () => pg.click('.o01ds-mr[data-s-a="1"]'), async () => { const row = +(await pg.locator('.o01ds-mr[data-s-a="1"] > span:nth-child(2)').innerText()), pn = +(await txt("aside.o01ds-pn .o01ds-pc")), nb = await cnt("aside.o01ds-pn .o01ds-nb"); return (row === pn && pn === nb && pn > 0) || { row, pn, nb }; });
await step("the same row again closes the member", () => pg.click('.o01ds-mr[data-s-a="1"]'), async () => await cnt("aside.o01ds-pn") === 0 || await cnt("aside.o01ds-pn"));
await step("the Paused chip opens the paused needs", () => pg.click('.t-states [data-s-a="paused"] >> nth=-1'), async () => { const n = +(await txt("aside.o01ds-pn .o01ds-pc")), real = await pg.evaluate(() => window.O01X.needs.filter(n => n.state === "paused").length); return (n === real && await cnt("aside.o01ds-pn .o01ds-nb") === real) || { panel: n, data: real }; });
await step("the period This week changes every figure: sourced = the week figures of data.js", async () => { await pg.keyboard.press("Escape"); await pg.click('[data-s-per="week"]'); await pg.waitForTimeout(700); }, async () => { const f = await funnel(), w = await truth("week"); return (f[0] === w && f[0] === 19 && f.every((v, i) => !i || v <= f[i - 1])) || { funnel: f, week: w }; });
await step("split by source: LinkedIn and CRM add up to the people sourced", () => pg.click('[data-s-split="source"]'), async () => { const v = (await pg.locator(".o01ds-leg b").allInnerTexts()).map(Number), f = await funnel(); return (v.length === 2 && v[0] + v[1] === f[0]) || { legend: v, sourced: f[0] }; });
await step("key E opens the edit mode: an edit bar and a tool bar on each tile", () => pg.keyboard.press("e"), async () => await cnt(".o01ds-eh") === 1 && await cnt(".o01ds-et") === 7 && (await txt("[data-s-fit]")).includes("Fits one screen") || { bar: await cnt(".o01ds-eh"), tools: await cnt(".o01ds-et") });
await step("a tile in edit mode opens no panel", () => pg.click('.t-funnel .o01fc >> nth=2', { force: true }), async () => await cnt("aside.o01ds-pn") === 0 || "a panel opened");
await step("Per member is resized to Large: 8 of 12 columns", () => pg.click('[data-s-size="member:l"]'), async () => { const w = await pg.evaluate(() => getComputedStyle(document.querySelector(".t-member")).getPropertyValue("--w").trim()); return (w === "8" && await cnt(".o01ds-mb.l") === 1) || w; });
await step("the dashboard now says it is taller than one screen", async () => {}, async () => (await txt("[data-s-fit]")).includes("Taller") || await txt("[data-s-fit]"));
await step("the corner handle gives Per member its next size back", () => pg.click('[data-s-cyc="member"]'), async () => { const w = await pg.evaluate(() => getComputedStyle(document.querySelector(".t-member")).getPropertyValue("--w").trim()); return (w === "4" && (await txt("[data-s-fit]")).includes("Fits")) || { w, fit: await txt("[data-s-fit]") }; });
await step("the week tile is removed", () => pg.click('[data-s-rm="week"]'), async () => await cnt(".o01ds-t") === 6 && await cnt(".t-week") === 0 || await cnt(".o01ds-t"));
await step("Add a tile opens the library beside the tiles, the week tile is back in it", () => pg.click("[data-s-lib]"), async () => await cnt("aside.o01ds-lib") === 1 && await cnt('[data-s-add="week"]') === 1 && await cnt('[data-s-add="needs"]') === 1 && await cnt("[data-s-add]") === 6 || { lib: await cnt("aside.o01ds-lib"), add: await cnt("[data-s-add]") });
await step("Find a tile filters the library", () => pg.fill("[data-s-lq]", "closing"), async () => await cnt("aside.o01ds-lib .o01ds-li") === 2 || await cnt("aside.o01ds-lib .o01ds-li"));
await step("Reply rate is added and shows replied of contacted, as in the funnel", async () => { await pg.fill("[data-s-lq]", ""); await pg.click('[data-s-add="rate"]'); }, async () => { const t = await txt(".t-rate .o01ds-rt > b"), f = await funnel(); return (await cnt(".o01ds-t") === 7 && t === `${f[3]} of ${f[2]}`) || { tiles: await cnt(".o01ds-t"), t, f }; });
const before = await tiles();
await step("Replies waiting is dragged onto the funnel and takes its place", async () => {
  const g = await pg.locator('[data-s-grip="replies"]').boundingBox(), f = await pg.locator(".t-funnel").boundingBox();
  await pg.mouse.move(g.x + g.width / 2, g.y + g.height / 2); await pg.mouse.down(); await pg.mouse.move(f.x + 200, f.y + 150, { steps: 8 }); await pg.mouse.move(f.x + 220, f.y + 160, { steps: 2 }); await pg.mouse.up();
}, async () => { const now = await tiles(); return (now.split(",")[0] === "replies" && now !== before) || { before, now }; });
await step("Done keeps the new layout and leaves the edit mode", () => pg.click("[data-s-done]"), async () => { const now = await tiles(); return (await cnt(".o01ds-eh") === 0 && await cnt(".o01ds-et") === 0 && now.startsWith("replies") && now.includes("rate")) || { bar: await cnt(".o01ds-eh"), now }; });
await step("Cancel undoes a removal made in the edit mode", async () => { await pg.click("[data-s-edit]"); await pg.click('[data-s-rm="client"]'); await pg.click("[data-s-cancel]"); }, async () => await cnt(".t-client") === 1 && await cnt(".o01ds-eh") === 0 || { client: await cnt(".t-client") });
await step("Reset puts back the first layout", async () => { await pg.click("[data-s-edit]"); await pg.click("[data-s-reset]"); await pg.click("[data-s-done]"); }, async () => (await tiles()) === "funnel,states,replies,stage,member,client,week" || await tiles());
await step("menu Home returns to Home", () => pg.click('.side .nav a[data-go="o01-home"]'), async () => (await scr()).includes("v-o01-home") || await scr());
console.log("ERRORS " + errs.length + (errs.length ? " " + JSON.stringify(errs.slice(0, 4)) : ""));
console.log("RESULT " + (bad ? bad + " steps BAD" : "all steps OK"));
clearTimeout(kill); await b.close(); process.exit(bad || errs.length ? 1 : 0);
