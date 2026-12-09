// APP_BASE sets the app address.
// node drive-people.mjs   Clicks through People (index.html, view o01-people) like a user; one line per step: OK or BAD.
// people-copy: every old step is kept as it was (every address carries copy=0: the sample page then lists the ten people); one step added at the end: the "Search CRM" box and the empty card are gone.
// BREAK=1 makes one check ask for a wrong count, to prove a check can fail.
import "./lib/env.mjs";
import path from "node:path";
const APP_BASE = process.env.APP_BASE || "http://localhost:5173/app/ui/index.html"; // v3 port: the app address
const pw = await import("playwright");
const { chromium } = pw.default || pw;
const BREAK = process.env.BREAK === "1";
const kill = setTimeout(() => { console.log("HARD TIMEOUT"); process.exit(3); }, 115000);
const b = await chromium.launch({ headless: true });
const pg = await b.newPage({ viewport: { width: 1440, height: 800 }, acceptDownloads: true });
{ const __goto = pg.goto.bind(pg); pg.goto = async (u, o) => { const x = new globalThis.URL(u); x.searchParams.set("nostore", "1"); x.searchParams.set("copy", "0"); const r = await __goto(x.toString(), o); if (!globalThis.__shown) { globalThis.__shown = 1; console.log("ADDRESS " + x.toString() + " store-off=" + await pg.evaluate(() => !!(window.AppStore && window.AppStore.off))); } return r; }; } // v3 port: every address opened carries nostore=1
pg.setDefaultTimeout(5000);
/* PEOPLEFILES=<folder> (lane people-chips, 8 Dec): screen-people.js and lane-people.css are served from that folder, e.g. those of a fork point, to compare runs */
if (process.env.PEOPLEFILES) { const fs = await import("node:fs"); await pg.route(/\/app\/app\/ui\/(screen-people\.js|lane-people\.css)(\?|$)/, r => { const f = new URL(r.request().url()).pathname.split("/").pop(); r.fulfill({ body: fs.readFileSync(path.join(process.env.PEOPLEFILES, f), "utf8"), contentType: f.endsWith(".css") ? "text/css" : "text/javascript" }); }); }
const errs = [];
pg.on("pageerror", e => errs.push("PAGEERROR " + String(e).slice(0, 200)));
pg.on("console", m => { if (m.type() === "error") errs.push(m.text().slice(0, 200)); });
let bad = 0, n = 0;
const scr = () => pg.evaluate(() => (document.querySelector("#view .scr") || {}).className || "none");
const cnt = sel => pg.locator(sel).count();
const ROWS = ".o01pp-page .o01tb.ppl [data-t-row]";
const rows = () => cnt(ROWS);
const count = async () => +(await pg.locator("[data-t-count]").innerText());
const txt = sel => pg.locator(sel).first().innerText();
const answerWhy = async () => { await pg.waitForTimeout(350); if (!(await pg.$("[data-rs-pop]"))) return; await pg.click("[data-rs-pop] [data-rs-all] input, [data-rs-pop] [data-rs-ln='0'] input"); await pg.keyboard.type("Invented reason", { delay: 10 }); await pg.waitForTimeout(150); await pg.click("[data-rs-pop] .o01rs-dh b"); await pg.waitForTimeout(150); await pg.click("[data-rs-pop] [data-rs-ok]"); await pg.waitForTimeout(450); };
async function step(name, act, check) {
  n++;
  try { await act(); await pg.waitForTimeout(320); const r = await check(); const ok = r === true; if (!ok) bad++; console.log((ok ? "OK  " : "BAD ") + n + " " + name + (ok ? "" : " -> " + JSON.stringify(r))); }
  catch (e) { bad++; console.log("BAD " + n + " " + name + " -> " + String(e).slice(0, 160)); }
}
await pg.goto(APP_BASE + "?view=o01-people&chrome=0", { waitUntil: "load" });
await pg.waitForTimeout(900);
await step("People opens with every person: 10 rows, the count and the strip say 10", async () => {}, async () => (await scr()).includes("v-o01-people") && await rows() === (BREAK ? 11 : 10) && await count() === 10 && (await txt("[data-pp-total]")) === "10" || { scr: await scr(), rows: await rows(), count: await count() });
await step("columns come by category: Needs, Client, Profile, Contact over their columns; Source, Owner and CRM record, one column each, have one label (labels-two: oneLabel)", async () => {}, async () => { const g = (await pg.locator(".o01pp-page .o01tr.th.grp .bc em").allInnerTexts()).map(x => x.trim()), c = (await pg.locator(".o01pp-page .o01tr.th:not(.grp) .bc").allTextContents()).map(x => x.trim()); return JSON.stringify(g) === JSON.stringify(["Needs", "Client", "Profile", "Contact"]) && ["Source", "Owner", "CRM record"].every(x => c.includes(x)) || { g, c }; });
await step("each row lists every need of the person with its score and status", async () => {}, async () => { const r = await pg.evaluate(() => [...document.querySelectorAll(".o01pp-page [data-t-row]")].map(x => ({ chips: x.querySelectorAll(".o01pp-nd").length, dots: x.querySelectorAll(".o01pp-nd .o01pp-dot").length, n: +x.querySelector(".o01pp-cnt").textContent }))); return r.every(x => x.chips === x.n && x.dots === x.n) && r.some(x => x.n === 2) || r; });
await step("quick filter Needs: Tender Manager leaves 3 people", async () => { await pg.click('[data-t-menu="qf:needs"]'); await pg.click('[data-t-qv="needs"][data-v="Tender Manager"]'); }, async () => await rows() === 3 && await count() === 3 || { rows: await rows(), count: await count() });
const openNeed = await pg.evaluate(() => { const o = window.O01(window.APP).open; return { client: o.client, need: o.need }; });
await step("quick filter Client: the client of the open need keeps the 3, two filter chips", async () => { await pg.click('[data-t-menu="qf:client"]'); await pg.click(`[data-t-qv="client"][data-v="${openNeed.client.replace(/"/g, '\\"')}"]`); await pg.keyboard.press("Escape"); }, async () => await rows() === 3 && await cnt(".o01nt-chips .o01nt-fc") === 2 || { rows: await rows(), chips: await cnt(".o01nt-chips .o01nt-fc") });
await step("Clear all filters brings back the 10", () => pg.click(".o01nt-chips [data-t-fclr]"), async () => await rows() === 10 && await cnt(".o01nt-fc") === 0 || { rows: await rows() });
await step("search safety finds 2 people as it is typed", () => pg.fill("[data-t-q]", "safety"), async () => { const v = await rows(); return v === 2 && await count() === 2 || { rows: v, count: await count() }; });
await step("Escape in the search shows the 10 again", () => pg.press("[data-t-q]", "Escape"), async () => await rows() === 10 || await rows());
await step("view By need: 3 need groups, a person in two needs shows twice, 14 rows and the count says 14", () => pg.click('[data-t-view="byneed"]'), async () => await cnt(".o01nt-gh") === 3 && await rows() === 14 && await count() === 14 || { groups: await cnt(".o01nt-gh"), rows: await rows(), count: await count() });
await step("the group of the need of data.js holds 10 people", async () => {}, async () => { const t = (await txt(".o01nt-gh >> nth=0")).replace(/\s+/g, " "); return (t.includes(openNeed.need) && /10 people/.test(t)) || t; });
await step("view All people: no groups, 10 rows", () => pg.click('[data-t-view="all"]'), async () => await cnt(".o01nt-gh") === 0 && await rows() === 10 || { groups: await cnt(".o01nt-gh"), rows: await rows() });
await step("a click on the second person opens the person beside the list, with every need", () => pg.click(`${ROWS} >> nth=1 >> .who .t`), async () => { const need = +(await pg.locator(`${ROWS} >> nth=1 >> .o01pp-cnt`).innerText()); return await cnt("aside.o01pp-pn") === 1 && await cnt("aside.o01pp-pn .o01pp-pnn") === need && await cnt(".o01pp-page .o01tr.on") === 1 || { panel: await cnt("aside.o01pp-pn"), needs: await cnt("aside.o01pp-pn .o01pp-pnn"), want: need }; });
const name1 = await pg.locator("aside.o01pp-pn header .tt b").innerText().catch(() => "");
await step("the next arrow moves to the next person, place 3 of 10", () => pg.click('aside.o01pp-pn [data-pp-nav="1"]'), async () => { const nm = await pg.locator("aside.o01pp-pn header .tt b").innerText(); return nm !== name1 && (await txt("aside.o01pp-pn .o01nt-pg")) === "3 of 10" || { nm, pg: await txt("aside.o01pp-pn .o01nt-pg") }; });
await step("Escape closes the person", () => pg.keyboard.press("Escape"), async () => await cnt("aside.o01pp-pn") === 0 || await cnt("aside.o01pp-pn"));
await step("three ticks show the bulk bar with Add to a need, and no Remove from this need", async () => { for (const i of [2, 4, 6]) await pg.check(`${ROWS} >> nth=${i} >> [data-t-tick]`); }, async () => (await txt(".o01nt-n b")) === "3" && await cnt('[data-pp-bulk="need"]') === 1 && await pg.locator('[data-t-menu="rm"]').isHidden() || { n: await txt(".o01nt-n b") });
await step("Add to a need opens the sheet with the 5 needs and New need", () => pg.click('[data-pp-bulk="need"]'), async () => await cnt(".o01pp-ndc[data-pp-to]") === 5 && await cnt(".o01pp-ndc.new") === 1 || await cnt(".o01pp-ndc[data-pp-to]"));
await step("picking HSE Advisor says Add 3 to HSE Advisor", async () => { const i = await pg.evaluate(() => [...document.querySelectorAll("[data-pp-to]")].findIndex(x => x.innerText.includes("HSE Advisor"))); await pg.click(`[data-pp-to] >> nth=${i}`); }, async () => (await txt("[data-pp-addok]")).trim() === "Add 3 to HSE Advisor" || await txt("[data-pp-addok]"));
await step("Add puts HSE Advisor in the three rows and closes the sheet", async () => { await pg.click("[data-pp-addok]"); await answerWhy(); }, async () => { const r = await pg.evaluate(() => [...document.querySelectorAll(".o01pp-page [data-t-row]")].filter(x => x.innerText.includes("HSE Advisor")).length); return await cnt(".o01pp-sh") === 0 && r === 4 && await cnt(".o01nt-bar.sel") === 0 || { sheet: await cnt(".o01pp-sh"), rowsWithHse: r }; });
await step("the duplicates tile opens the merge review, pair 1 of 2", () => pg.click('[data-pp-open="dup"]'), async () => (await txt(".o01pp-sht small")).startsWith("Pair 1 of 2") && await cnt(".o01pp-dg .o01pp-dl") === 9 || await txt(".o01pp-sht small"));
await step("picking the CRM name marks that value to keep", () => pg.click('[data-pp-pick="name"][data-side="b"]'), async () => await pg.locator('[data-pp-pick="name"][data-side="b"]').evaluate(x => x.classList.contains("on")) && !(await pg.locator('[data-pp-pick="name"][data-side="a"]').evaluate(x => x.classList.contains("on"))) || "name pick not moved");
await step("Merge leaves 1 pair and the tile says 1 duplicate", () => pg.click("[data-pp-merge]"), async () => (await txt(".o01pp-sht small")).startsWith("Pair 1 of 1") && (await txt('[data-pp-open="dup"] b')) === "1 duplicate" || { sub: await txt(".o01pp-sht small"), tile: await txt('[data-pp-open="dup"] b') });
await step("Escape closes the sheet", () => pg.keyboard.press("Escape"), async () => await cnt(".o01pp-sh") === 0 || await cnt(".o01pp-sh"));
await step("tick one person, Remove asks first and names the person", async () => { await pg.check(`${ROWS} >> nth=9 >> [data-t-tick]`); await pg.click('[data-pp-bulk="rm"]'); }, async () => await cnt(".w-pp-rmq .o01nt-rml > span") === 1 || await cnt(".w-pp-rmq .o01nt-rml > span"));
await step("Remove 1: 9 rows, the count says 9 and the tile says 1 removed", () => pg.click("[data-pp-rmok]"), async () => await rows() === 9 && await count() === 9 && (await txt('[data-pp-open="removed"] b')) === "1 removed" || { rows: await rows(), tile: await txt('[data-pp-open="removed"] b') });
await step("Removed lists the person; Restore brings 10 rows back", async () => { await pg.click('[data-pp-open="removed"]'); if (await cnt(".o01pp-rmr") !== 1) throw new Error("removed list holds " + await cnt(".o01pp-rmr")); await pg.click(".o01pp-rmr [data-pp-restore]"); await pg.keyboard.press("Escape"); }, async () => await rows() === 10 && await count() === 10 || { rows: await rows() });
await step("Export, CSV of this view: a file of 10 people", async () => { await pg.click('[data-t-menu="export"]'); await pg.click('[data-t-csv="view"]'); }, async () => { const l = await pg.evaluate(() => window.O01TABLE.last); return l && l.rows === 10 && l.name.startsWith("app-people") && l.csv.split("\n")[0].includes("Needs") || l; });
await step("the person's expand button opens the full profile of that person", async () => { await pg.click(`${ROWS} >> nth=0 >> .who .t`); await pg.click('aside.o01pp-pn .o01pt2 [data-go="o01-person"]'); }, async () => /v-o01-person(\s|$)/.test(await scr()) || await scr());
await step("the page has no Search CRM box and no empty card (people-copy: CRM's people are lines of the one table, see drive-people-copy.mjs)", () => pg.goto(APP_BASE + "?view=o01-people&chrome=0", { waitUntil: "load" }), async () => await cnt("[data-pp-bq],[data-pp-bgo],[data-pp-empty],.o01pp-bs") === 0 || await cnt("[data-pp-bq],[data-pp-bgo],[data-pp-empty],.o01pp-bs"));
/* With the clock frozen at 05:30, then at 17:30,
   a past time of today is never later than the clock and a planned send time is always later (the old fixed "07:00", "09:58", "15:42" fail one of the two). */
{ const name = "CT-people the People screen, the person panel and the full person: no 'Added Today HH:MM' or 'Checked HH:MM' is later than the page clock, at 05:30 and at 17:30"; let fail = null; n++;
  try { for (const hh of [5, 17]) { const p5 = await b.newPage({ viewport: { width: 1440, height: 900 } }); p5.setDefaultTimeout(5000); const pe = []; p5.on("pageerror", e => pe.push(String(e).slice(0, 160)));
      const c0 = new Date(); c0.setHours(hh, 30, 0, 0); await p5.clock.setFixedTime(c0); const now = hh * 60 + 30, seen = [];
      const go5 = async q => { await p5.goto(APP_BASE + "?" + q + "&chrome=0&nostore=1&nopdl=1", { waitUntil: "load" }); await p5.waitForTimeout(900); };
      const grab = async w => { const t = await p5.evaluate(() => document.body.textContent + " " + [...document.querySelectorAll("[data-tip],[title]")].map(e => (e.getAttribute("data-tip") || "") + " " + (e.getAttribute("title") || "")).join(" "));
        for (const [re, k] of [[/\b(?:today,?\s+(?:at\s+)?|signed out at\s+|checked\s+|since\s+)(\d{1,2}):(\d{2})/gi, "past"], [/\b(?:would go from [^.<"]{0,60}? at|would start [^.<"]{0,80}? at|goes today from|goes from|next at|to you at)\s+(\d{1,2}):(\d{2})/gi, "plan"]]) for (const m of t.matchAll(re)) { const v = +m[1] * 60 + +m[2]; seen.push({ w, k, t: m[0].slice(-36), bad: k === "past" ? v > now : v <= now }); } };
      await go5("view=o01-people"); await grab("people"); await p5.click(".o01pp-page .o01tb.ppl [data-t-row] >> nth=0 >> .who .t"); await p5.waitForTimeout(500); await grab("panel"); await p5.click('aside.o01pp-pn .btn.pri[data-go="o01-person"]'); await p5.waitForTimeout(800); await grab("person");
      const late = seen.filter(x => x.bad); await p5.close();
      if (!(seen.some(x => x.k === "past" && x.w === "panel")) || late.length || pe.length) { fail = { clock: hh + ":30", late: late.slice(0, 4), n: seen.length, first: seen.slice(0, 3), pe: pe.slice(0, 2) }; break; } } }
  catch (e) { fail = String(e).slice(0, 160); }
  if (fail) bad++; console.log((fail ? "BAD " : "OK  ") + name + (fail ? " -> " + JSON.stringify(fail) : "")); }
/*
   K1 every Owner cell of the first 200 lines reached by scrolling holds a first and a last name (two words or more, no initial alone at the end);
   K2 the LinkedIn mark of a line in CRM says "... · From CRM", of a line in Moonshine only "Open on LinkedIn";
   K3 the sample need page and Home show the owners of the People page by the same full names, and no short form of them ("Camille R."). */
for (const [w, h] of [[1440, 900], [1280, 800]]) {
  const at = w + "x" + h, ps = await b.newPage({ viewport: { width: w, height: h } }), pe = [];
  ps.on("pageerror", e => pe.push("PAGEERROR " + String(e).slice(0, 200))); ps.on("console", m => { if (m.type() === "error") pe.push(m.text().slice(0, 200)); });
  const goS = async v => { await ps.goto(APP_BASE + "?view=" + v + "&chrome=0&nostore=1&nopdl=1", { waitUntil: "load" }); await ps.waitForTimeout(900); };
  const two = s => !!s && s.split(/\s+/).length >= 2 && !/^\S\.?$/.test(s.split(/\s+/).pop());
  let lines = [];
  const sk = async (name, fn) => { n++; let r; try { r = await fn(); } catch (e) { r = String(e).slice(0, 200); } const ok = r === true; if (!ok) bad++; console.log((ok ? "OK  " : "BAD ") + n + " " + name + (ok ? "" : " -> " + JSON.stringify(r).slice(0, 400))); };
  await sk(`SK2-K1 ${at} every Owner cell of the sample People page, over the first 200 lines reached by scrolling, holds a first and a last name`, async () => {
    await goS("o01-people"); await ps.waitForSelector(".o01pp-page [data-t-row]:not(.o01pp-sk)", { timeout: 15000 });
    const seen = new Map();
    for (let k = 0; k < 60 && seen.size < 200; k++) {
      const got = await ps.evaluate(() => { const hs = [...document.querySelectorAll(".o01pp-page .o01tr.th:not(.grp) > .bc")].map(x => x.textContent.trim()), i = hs.findIndex(x => x === "Owner" || x === "Manager");
        return [...document.querySelectorAll(".o01pp-page [data-t-row]:not(.o01pp-sk)")].map(r => { const c = r.querySelectorAll(":scope > .bc")[i], e = c && c.querySelector(".o01pp-own .e"), li = r.querySelector(".who [data-pp-li]");
          return { id: r.getAttribute("data-t-row"), app: !!r.querySelector(".o01pp-ao"), owner: e ? e.textContent.trim() : (c ? c.textContent.trim() : null), li: li ? li.getAttribute("data-tip") : null }; }); });
      got.forEach(g => seen.set(g.id, g));
      await ps.mouse.move(w / 2, h / 2 + 100); await ps.mouse.wheel(0, 700); await ps.waitForTimeout(200);
    }
    lines = [...seen.values()]; const short = lines.filter(l => !two(l.owner));
    return (lines.length >= 200 && short.length === 0) || { lines: lines.length, short: short.length, names: [...new Set(short.map(l => l.owner))].slice(0, 6) };
  });
  await sk(`SK2-K2 ${at} the LinkedIn mark of a sample line in CRM ends with "From CRM"; of a line in Moonshine only it reads "Open on LinkedIn"`, async () => {
    const bo = lines.filter(l => !l.app && l.li), atl = lines.filter(l => l.app && l.li);
    const boBad = bo.filter(l => !/ · From the CRM$/.test(l.li)), atBad = atl.filter(l => l.li !== "Open on LinkedIn");
    return (bo.length > 0 && atl.length > 0 && boBad.length === 0 && atBad.length === 0) || { crm: bo.length, crmBad: boBad.length, app: atl.length, appBad: atBad.length, first: [...boBad, ...atBad].slice(0, 2).map(l => l.li) };
  });
  await sk(`SK2-K3 ${at} the sample need page and Home show the Moonshine owners of the People page by the same full names (each face's hint and the name beside it), never a short form`, async () => {
    const full = [...new Set(lines.filter(l => l.app).map(l => l.owner))].filter(two), firsts = new Map(full.map(f => [f.split(/\s+/)[0], f])), out = {};
    if (!full.length) return { full };
    for (const v of ["o01-need", "o01-home"]) {
      await goS(v);
      /* where an owner shows: the hint of each member face (.av.bd, _kit/app.js bav) and the name beside it; a candidate's face (.av) is not an owner, nor a note's author in the need document (need-doc.js, not this lane's) */
      const t = await ps.evaluate(() => { const r = document.querySelector("#view"), av = [...r.querySelectorAll(".av.bd")];
        return av.map(e => (e.getAttribute("data-tip") || e.getAttribute("title") || "") + " | " + ((e.parentElement && e.parentElement.querySelector(":scope > .t b, :scope > b, :scope > .e")) || { textContent: "" }).textContent).join(" | "); });
      const shown = [], wrong = [];
      for (const [f, F] of firsts) for (const m of t.matchAll(new RegExp("\\b" + f + "\\b( [\\p{Lu}][\\p{L}-]*\\.?)?", "gu"))) (m[0] === F ? shown : wrong).push(m[0]);
      out[v] = { shown: [...new Set(shown)], wrong: [...new Set(wrong)] };
    }
    return (Object.values(out).every(o => o.shown.length > 0 && o.wrong.length === 0)) || { full, ...out };
  });
  await sk(`SK2 ${at} 0 page errors on the sample People, need and Home pages`, async () => pe.length === 0 || pe.slice(0, 3));
  await ps.close();
}
console.log("ERRORS " + errs.length + (errs.length ? " " + JSON.stringify(errs.slice(0, 4)) : ""));
console.log("RESULT " + (bad ? bad + " of " + n + " steps BAD" : "all " + n + " steps OK"));
clearTimeout(kill); await b.close(); process.exit(bad || errs.length ? 1 : 0);
