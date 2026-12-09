// APP_BASE sets the app address.
// node drive-newneed.mjs   Clicks through the New need flow like a user and prints one line per step: OK or BAD plus what is on screen.
import "./lib/env.mjs";
import path from "node:path";
const APP_BASE = process.env.APP_BASE || "http://localhost:5173/app/ui/index.html"; // v3 port: the app address
const pw = await import("playwright");
const { chromium } = pw.default || pw;
const kill = setTimeout(() => { console.log("HARD TIMEOUT"); process.exit(3); }, 360000);
const b = await chromium.launch({ headless: true });
const pg = await b.newPage({ viewport: { width: 1440, height: 800 } });
{ const __goto = pg.goto.bind(pg); pg.goto = async (u, o) => { const x = new globalThis.URL(u); x.searchParams.set("nostore", "1"); x.searchParams.set("nopdl", "1"); const r = await __goto(x.toString(), o); if (!globalThis.__shown) { globalThis.__shown = 1; console.log("ADDRESS " + x.toString() + " store-off=" + await pg.evaluate(() => !!(window.AppStore && window.AppStore.off))); } return r; }; } // v3 port: every address opened carries nostore=1
pg.setDefaultTimeout(5000);
const errs = [];
pg.on("pageerror", e => errs.push("PAGEERROR " + String(e).slice(0, 200)));
pg.on("console", m => { if (m.type() === "error") errs.push(m.text().slice(0, 200)); });
let bad = 0;
const st = () => pg.evaluate(() => (document.querySelector("#view .scr .o01nn") || {}).dataset?.step || "none");
const scr = () => pg.evaluate(() => (document.querySelector("#view .scr") || {}).className || "none");
const cnt = sel => pg.locator(sel).count();
const txt = sel => pg.locator(sel).first().innerText().catch(() => "");
const sub = () => txt(".o01nn-hd .tt small");
const ttl = () => txt("[data-s-htitle]");
async function step(name, act, check) {
  try { await act(); await pg.waitForTimeout(350); const r = await check(); const ok = r === true; if (!ok) bad++; console.log((ok ? "OK  " : "BAD ") + name + (ok ? "" : " -> " + JSON.stringify(r))); }
  catch (e) { bad++; console.log("BAD " + name + " -> " + String(e).slice(0, 160)); }
}
await pg.goto(APP_BASE + "?view=o01-newneed&chrome=0", { waitUntil: "load" });
await pg.waitForTimeout(900);
await step("step 1 opens: 3 clients of data.js and the pool, 3 CRM requests (the one that is a need already left out), none picked for the person", async () => {}, async () => (await st()) === "start" && await cnt(".o01nn-cl[data-s-client]") === 3 && await cnt("[data-s-pool]") === 1 && await cnt(".o01nn-rq") === 3 && await cnt(".o01nn-rq.on") === 0 && await cnt(".o01nn-cl img") === 0 /* invented clients: letter tiles, no logo picture */ || { st: await st(), cl: await cnt(".o01nn-cl[data-s-client]"), rq: await cnt(".o01nn-rq"), logos: await cnt(".o01nn-cl img") });
for (const [how, w, h] of [["the top bar of the Needs list", 1440, 900], ["the key N on the need page", 1440, 900], ["the top bar of the Needs list", 1280, 800], ["the key N on the need page", 1280, 800]]) {
  const p8 = await b.newPage({ viewport: { width: w, height: h } }); p8.setDefaultTimeout(5000);
  await p8.goto(APP_BASE + (how.startsWith("the top bar") ? "?view=o01-needs" : "?view=o01-need") + "&nostore=1&nopdl=1&chrome=0", { waitUntil: "load" }); await p8.waitForTimeout(900);
  if (how.startsWith("the top bar")) await p8.click('#top [data-go="o01-newneed"], .acts [data-go="o01-newneed"], [data-go="o01-newneed"] >> nth=0'); else { await p8.evaluate(() => document.activeElement && document.activeElement.blur()); await p8.keyboard.press("n"); }
  await p8.waitForTimeout(900);
  const r8 = await p8.evaluate(() => ({ view: (document.querySelector("#view .scr") || {}).className || "", title: (document.querySelector("[data-s-htitle]") || {}).innerText || "", sub: (document.querySelector(".o01nn-hd .tt small") || {}).innerText || "", cl: document.querySelectorAll(".o01nn-cl.on").length, tm: document.querySelectorAll(".o01nn-tm.on").length, rq: document.querySelectorAll(".o01nn-rq.on").length, ban: document.querySelectorAll(".o01nn-rf.on").length, next: (document.querySelector("[data-s-next]") || {}).disabled, body: ((document.querySelector(".o01nn-body") || {}).innerText || "").length, cards: document.querySelectorAll(".o01nn-body .card").length }));
  console.log((/v-o01-newneed/.test(r8.view) && r8.title === "New need" && /^(Pick a client)?$/.test(r8.sub) && r8.cl === 0 && r8.tm === 0 && r8.rq === 0 && r8.ban === 0 && r8.next === true && r8.body > 100 && r8.cards >= 2 ? "OK  " : (bad++, "BAD ")) + `R8-1 a fresh New need from ${how} at ${w}: title "New need", no client, no team, no request, no banner, Next off, the body is drawn` + (/v-o01-newneed/.test(r8.view) && r8.title === "New need" && /^(Pick a client)?$/.test(r8.sub) && r8.cl === 0 && r8.tm === 0 && r8.rq === 0 && r8.ban === 0 && r8.next === true && r8.body > 100 && r8.cards >= 2 ? "" : " -> " + JSON.stringify(r8)));
  await p8.close(); }
await step("R8-B3 Clear on the picked request empties the title of the header (New need again)", async () => { await pg.click(`.o01nn-rq[data-s-req="${(await pg.evaluate(() => window.O01X.crm.findIndex(b => !b.on)))}"]`); await pg.waitForTimeout(250); pg.__t0 = await ttl(); await pg.click("[data-s-noreq]"); await pg.waitForTimeout(250); }, async () => { const t = await ttl(), r = await cnt(".o01nn-rq.on"); return (pg.__t0 && pg.__t0 !== "New need" && t === "New need" && r === 0) || { before: pg.__t0, after: t, r }; });
await step("R9-B3 Clear on the picked request also drops the client and team the request brought (no client chosen, the header asks for one), as the tester asked after j1-12", async () => { const rq = await pg.evaluate(() => window.O01X.crm.findIndex(b => !b.on)); pg.__rc = await pg.evaluate(i => window.O01X.crm[i].c, rq); await pg.click(`.o01nn-rq[data-s-req="${rq}"]`); await pg.waitForTimeout(250); pg.__on0 = await cnt(".o01nn-cl.on"); await pg.click("[data-s-noreq]"); await pg.waitForTimeout(300); }, async () => { const r = await pg.evaluate(() => ({ t: (document.querySelector("[data-s-htitle]") || {}).innerText, on: [...document.querySelectorAll(".o01nn-cl.on")].map(x => x.innerText.split("\n")[0]), head: (document.querySelector(".o01nn-hd small, [data-s-htitle] + small, [data-s-htitle] ~ *") || {}).innerText || "", body: document.body.innerText.slice(0, 600) })); return (pg.__on0 === 1 && r.t === "New need" && r.on.length === 0 && !r.body.includes(pg.__rc + "\n")) || { on0: pg.__on0, rc: pg.__rc, t: r.t, on: r.on, head: r.head }; });
await step("R8-B4 a client made from a request (no calibration of its own) shows No weights yet, with no date of calibration", async () => { await pg.evaluate(() => { window.O01NNPICK = { id: "opportunity:9001", t: "Rail Lead", c: "Invented Rail Company", d: "", place: null, team: "Grid projects" }; window.APP.go("o01-home"); }); await pg.waitForTimeout(300); await pg.evaluate(() => window.APP.go("o01-newneed")); await pg.waitForTimeout(600); await pg.click("[data-s-next]"); await pg.waitForTimeout(500); await pg.click("[data-s-next]"); await pg.waitForTimeout(600); }, async () => { const t = await pg.evaluate(() => document.body.innerText); await pg.evaluate(() => window.APP.go("o01-home")); await pg.waitForTimeout(300); await pg.evaluate(() => window.APP.go("o01-newneed")); await pg.waitForTimeout(500); return (!/Calibrated on/.test(t) && /No weights yet/.test(t)) || t.slice(0, 300); });
await step("R9-B4 a client that exists only through a need made from a CRM request (team Grid projects) shows No weights yet, with no date, in New need", async () => { await pg.evaluate(() => { const X = window.O01X, n = window.O01NEEDTPL.blank(X); Object.assign(n, { need: "Tender Manager", client: "Invented Grid Operator", clientTeam: "Grid projects", state: "running", mine: true, i: X.needs.length, boId: "opportunity:9002", g: 9 }); X.needs.push(n); window.O01NNPICK = { id: "opportunity:9003", t: "Planning Lead", c: "Invented Grid Operator", d: "", place: null, team: "Grid projects" }; window.APP.go("o01-home"); }); await pg.waitForTimeout(300); await pg.evaluate(() => window.APP.go("o01-newneed")); await pg.waitForTimeout(600); await pg.click("[data-s-next]"); await pg.waitForTimeout(500); await pg.click("[data-s-next]"); await pg.waitForTimeout(600); }, async () => { const t = await pg.evaluate(() => document.body.innerText), cal = await pg.evaluate(() => window.O01NNCAL ? window.O01NNCAL("Invented Grid Operator", "Grid projects").s : "no O01NNCAL"); await pg.evaluate(() => { const X = window.O01X; X.needs.splice(X.needs.findIndex(n => n.boId === "opportunity:9002"), 1); window.APP.go("o01-home"); }); await pg.waitForTimeout(300); await pg.evaluate(() => window.APP.go("o01-newneed")); await pg.waitForTimeout(500); return (!/Calibrated on|Taken from/.test(t) && /No weights yet/.test(t) && !/Calibrated/.test(cal)) || { cal, shown: (/(Weights of[^\n]*\n[^\n]*|No weights yet[^\n]*)/.exec(t) || [""])[0] }; });
await step("R5-7 the list of requests of New need and the group \"From CRM\" of the Needs list hold the same requests (sample data): same count, same titles", async () => {}, async () => { const w = await pg.evaluate(() => ({ n: document.querySelector(".o01nn .mh .cntb:last-of-type") ? [...document.querySelectorAll(".o01nn-rq b")].map(e => e.innerText) : [], head: (() => { const h = [...document.querySelectorAll(".o01nn h3")].find(x => /Open requests in the CRM/.test(x.innerText)); return h ? h.parentElement.querySelector(".cntb").innerText : ""; })() })); await pg.evaluate(() => window.APP.go("o01-needs")); await pg.waitForTimeout(600); const l = await pg.evaluate(() => ({ t: [...document.querySelectorAll("[data-s-bgrow] b")].map(e => e.innerText), c: (document.querySelector("[data-s-bgcount]") || {}).innerText })); await pg.evaluate(() => window.APP.go("o01-newneed")); await pg.waitForTimeout(600); return (JSON.stringify(w.n.slice().sort()) === JSON.stringify(l.t.slice().sort()) && w.head === l.c && l.c === String(l.t.length)) || { w, l }; });
/* the flow below is written on the request of the first sample need: it is made a request that is not a need yet, and the page is entered again */
await pg.evaluate(() => { window.O01X.crm[0].on = false; window.APP.go("o01-home"); }); await pg.waitForTimeout(400); await pg.evaluate(() => window.APP.go("o01-newneed")); await pg.waitForTimeout(600);
await step("a click on Fresco Market Group picks it, its one team, and lets go of the request", () => pg.click('.o01nn-cl[data-s-client="Fresco Market Group"]'), async () => await cnt('.o01nn-cl.on[data-s-client="Fresco Market Group"]') === 1 && await cnt(".o01nn-rq.on") === 0 && (await sub()).startsWith("Fresco Market Group · Loyalty") || { on: await cnt('.o01nn-cl.on[data-s-client="Fresco Market Group"]'), req: await cnt(".o01nn-rq.on"), sub: await sub() });
await step("New team takes a name and becomes the team", async () => { await pg.click("[data-s-nt]"); await pg.keyboard.type("Procurement"); await pg.keyboard.press("Enter"); }, async () => (await sub()).startsWith("Fresco Market Group · Procurement") && await cnt('.o01nn-tm.on[data-s-team="Procurement"]') === 1 || { sub: await sub() });
await step("Find a client narrows the cards", () => pg.fill("[data-s-cq]", "hel"), async () => await cnt(".o01nn-cl[data-s-client]") === 1 && await cnt('.o01nn-cl[data-s-client="Helix Biologics"]') === 1 || await cnt(".o01nn-cl[data-s-client]"));
await step("an empty search shows the 3 clients again", () => pg.fill("[data-s-cq]", ""), async () => await cnt(".o01nn-cl[data-s-client]") === 3 || await cnt(".o01nn-cl[data-s-client]"));
await step("the CRM request Tender Manager fills the client, the name and the text", () => pg.click('.o01nn-rq[data-s-req="1"]'), async () => (await ttl()) === "Tender Manager" && (await sub()).startsWith("Grid operator") && await cnt(".o01nn-rf.on") === 1 || { t: await ttl(), sub: await sub() });
const RQ = await pg.evaluate(() => { const i = window.O01X.crm.findIndex(b => !b.on), b = window.O01X.crm[i]; return { i, t: b.t, c: b.c }; });  // v3: read at run time, never written in the test
await step("the first request puts back its client, its team and its name", async () => { await pg.click(`.o01nn-rq[data-s-req="${RQ.i}"]`); await pg.waitForTimeout(200); RQ.team = await pg.locator(".o01nn-tm.on").first().getAttribute("data-s-team"); }, async () => (await ttl()) === RQ.t && (await sub()).startsWith(RQ.c + " · " + RQ.team) && await cnt(`.o01nn-cl.on[data-s-client="${RQ.c}"]`) === 1 || { t: await ttl(), sub: await sub() });
await step("Next opens step 2 with the fields marked in the text", () => pg.click("[data-s-next]"), async () => (await st()) === "jd" && await cnt(".o01nn-hl mark") >= 6 && await cnt(".o01nn-st.done") === 1 && (await txt(".o01nn-st.now b")) === "Job description" || { st: await st(), marks: await cnt(".o01nn-hl mark") });
await step("pointing at a found field lights its words in the text", () => pg.hover('.o01nn-fr[data-hf="title"]'), async () => (await pg.evaluate(() => document.querySelector("[data-s-doc]").dataset.hf)) === "title" || "no light");
await step("typing a place and languages turns the two missing fields found", async () => { await pg.click("[data-s-jd]"); await pg.evaluate(() => { const q = document.querySelector("[data-s-jd]"); q.setSelectionRange(q.value.length, q.value.length); }); await pg.keyboard.type(" Based in Brussels, French and Dutch."); }, async () => await cnt(".o01nn-fr.miss") === 0 && await cnt('.o01nn-hl mark[data-f="loc"]') === 1 && await cnt('.o01nn-hl mark[data-f="lang"]') === 2 && (await txt("[data-s-words]")) === "50 words" || { miss: await cnt(".o01nn-fr.miss"), loc: await cnt('.o01nn-hl mark[data-f="loc"]'), words: await txt("[data-s-words]") });
await step("a ready-made description replaces the text and names the need", async () => { await pg.click('[data-s-tab="ready"]'); await pg.click('[data-s-tpl="t2"]'); }, async () => (await pg.inputValue("[data-s-jd]")).startsWith("Claim Manager for energy") && (await pg.inputValue("[data-s-title]")) === "Claim Manager" && (await ttl()) === "Claim Manager" || { title: await pg.inputValue("[data-s-title]") });
await step("back to CRM: the first request brings back its text", async () => { await pg.click('[data-s-tab="crm"]'); await pg.click(`.o01nn-rq[data-s-req="${RQ.i}"]`); }, async () => (await pg.inputValue("[data-s-jd]")).length > 40 && (await ttl()) === RQ.t || await ttl());
await step("the name of the need is edited and the header follows", async () => { await pg.click("[data-s-title]"); await pg.keyboard.press("End"); await pg.keyboard.type(", rail"); }, async () => (await ttl()) === RQ.t + ", rail" || await ttl());
await step("Next opens step 3: the search card of round 2 (the text not read: three empty fields and the grey line), and (round 10 N1: no AI answer in sample mode) no assessment criterion, the line No criterion drafted yet", () => pg.click("[data-s-next]"), async () => (await st()) === "criteria" && await cnt('[data-s-scard="manual"] .o01nn-sr') === 3 && await cnt("[data-s-gline]") === 1 && await cnt(".o01nn-ar") === 0 && await cnt("[data-s-nocrit]") === 1 || { st: await st(), rows: await cnt('[data-s-scard] .o01nn-sr'), gl: await cnt("[data-s-gline]"), ac: await cnt(".o01nn-ar") });
await step("a place is added by hand to Location", async () => { await pg.click('[data-s-xadd="location"]'); await pg.fill('[data-s-xadd="location"]', "Brussels"); await pg.press('[data-s-xadd="location"]', "Enter"); await pg.waitForTimeout(250); }, async () => (await pg.locator('[data-s-row="location"] .chip').allInnerTexts()).some(x => /Brussels/.test(x)) || "Brussels missing");
await step("a keyword group is added by hand", async () => { await pg.click("[data-knew]"); await pg.keyboard.type("tender"); await pg.keyboard.press("Enter"); await pg.waitForTimeout(200); await pg.keyboard.type("tender"); await pg.keyboard.press("Enter"); await pg.waitForTimeout(200); await pg.keyboard.press("Escape"); await pg.waitForTimeout(250); }, async () => await cnt("[data-s-kg]") === 1 || await cnt("[data-s-kg]"));
const libAdd = async (pp, name) => { await pp.click("#view [data-s-addwin] >> nth=0"); await pp.waitForTimeout(400); await pp.click(`#view [data-cr-win] [data-libadd]:has-text("${name}")`); await pp.waitForTimeout(400); await pp.click('#view [data-cr-win] [data-a="close"]'); await pp.waitForTimeout(400); };
const winAdd = async (pp, kind, name) => { await pp.click("#view [data-s-addwin] >> nth=0"); await pp.waitForTimeout(400); await pp.click(`#view [data-cr-win] [data-tpl="${kind}"]`); await pp.waitForTimeout(400); await pp.fill('#view [data-cr-win] [data-in="name"]', name); await pp.click('#view [data-cr-win] [data-a="save"]'); await pp.waitForTimeout(500); };
await step("two criteria added by hand, a weight moved by hand: the weights still total 100 and the source says so", async () => { await libAdd(pg, "Stakeholder management"); await libAdd(pg, "Analytical"); await pg.locator('.o01nn-ar:has-text("Stakeholder management") input[data-s-w]').fill("60"); }, async () => { const w = (await pg.locator(".o01nn-ar [data-s-wv]").allInnerTexts()).map(x => parseInt(x, 10)); return (w[0] === 60 && w.reduce((a, x) => a + x, 0) === 100 && (await txt(".o01nn-src b")) === "Weights set by you") || { w, src: await txt(".o01nn-src b") }; });
await step("a saved criterion is added; 3 scored criteria, total 100", () => libAdd(pg, "Rigour"), async () => { const w = (await pg.locator(".o01nn-ar [data-s-wv]").allInnerTexts()).map(x => parseInt(x, 10)); return (w.length === 3 && w.reduce((a, x) => a + x, 0) === 100 && (await txt("[data-s-wsum]")) === "100%") || w; });
await step("Back to step 2 keeps the name typed", () => pg.click("[data-s-back]"), async () => (await st()) === "jd" && (await pg.inputValue("[data-s-title]")) === RQ.t + ", rail" || { st: await st(), t: await pg.inputValue("[data-s-title]").catch(() => "") });
await step("Back to step 1 keeps the client and the team of the request", () => pg.click("[data-s-back]"), async () => (await st()) === "start" && await cnt(`.o01nn-cl.on[data-s-client="${RQ.c}"]`) === 1 && await cnt(`.o01nn-tm.on[data-s-team="${RQ.team}"]`) === 1 || await st());
await step("the step Criteria in the bar jumps forward with every change kept", () => pg.click('[data-s-step="criteria"]'), async () => (await st()) === "criteria" && await cnt(".o01nn-ar:not(.must)") === 3 && (await pg.locator('[data-s-row="location"] .chip').allInnerTexts()).some(x => /Brussels/.test(x)) && await cnt("[data-s-kg]") === 1 || { st: await st(), scored: await cnt(".o01nn-ar:not(.must)") });
await step("Next opens step 4: the calibration screen (calib-dock.js): two profiles and the dock at \"choose\"; no option card, no preview", async () => { await pg.click("[data-s-next]");  await pg.waitForFunction(() => document.querySelector("[data-cd-dock]") && document.querySelectorAll("[data-cd-col]").length >= 2, null, { timeout: 10000 }).catch(() => {}); await pg.waitForTimeout(300); }, async () => { const r = { st: await st(), cd: await cnt("[data-cd]"), cols: await cnt("[data-cd-col]"), dock: await pg.evaluate(() => (document.querySelector("[data-cd-dock]") || {}).dataset?.state || null), opts: await cnt("[data-s-cal]"), pv: await cnt(".o01nn-pv") }; r.empty = await pg.evaluate(() => ((document.querySelector("[data-cd-empty]") || {}).innerText || "").replace(/\s+/g, " ").slice(0, 120));
  r.held = await pg.evaluate(() => { const cd = document.querySelector("[data-cd]"); return { bar: !!document.querySelector("[data-cd-bar]"), profiles: document.querySelectorAll("[data-cd-col] .pk-profile, [data-cd-col]").length, text: cd ? cd.innerText.replace(/\s+/g, " ").slice(0, 200) : null }; });  /* the screen shows the two profiles and the dock when the first search found people with readings, else its line "Calibration needs N people ..." (calib-dock.js:97) */
  console.log("STEP4 HOLDS " + JSON.stringify(r)); const WANT = Number(process.env.STEP4_WANT || 2); /* STEP4_WANT=3 turns the step red on purpose */
  return (r.st === "calibrate" && r.cd === 1 && r.opts === 0 && r.pv === 0 && r.cols === WANT && r.dock === "choose") || r; });
await step("Calibrate later is one link in the dock", async () => {}, async () => await cnt("[data-cd-dock] [data-cal-later], [data-cd] [data-cal-later]") === 1 || await cnt("[data-cal-later]"));
await step("Next opens step 5: two sources and 6 runs until the closing date", () => pg.click("[data-s-next]"), async () => (await st()) === "schedule" && await cnt(".o01nn-sc.on") === 2 && await cnt(".o01nn-rn > div") === 6 && (await txt(".o01nn-rn > div:nth-child(2) .t b")) === "Mon 7 December" || { st: await st(), runs: await cnt(".o01nn-rn > div"), second: await txt(".o01nn-rn > div:nth-child(2) .t b") });
await step("Saturday added: tomorrow, Saturday 5 December, gets a run", () => pg.click('[data-s-day="6"]'), async () => (await txt(".o01nn-rn > div:nth-child(2) .t b")) === "Tomorrow" && (await txt(".o01nn-rn > div:nth-child(2) .o01nn-cal b")) === "5" || await txt(".o01nn-rn > div:nth-child(2) .t b"));
await step("every 2 weeks at 12:00: the line under the runs follows", async () => { await pg.click('[data-s-set="unit|week"]'); await pg.click('[data-s-n="1"]'); await pg.click('[data-s-tset="12:00"]'); }, async () => (await txt(".o01nn-sent")).includes("every 2 weeks") && (await txt(".o01nn-sent")).includes("12:00") || await txt(".o01nn-sent"));
await step("CRM off: one source left, its count reads off", () => pg.click('[data-s-src="CRM"]'), async () => await cnt(".o01nn-sc.on") === 1 && (await txt('.o01nn-sc[data-s-src="CRM"] .n b')) === "off" || await cnt(".o01nn-sc.on"));
await step("Repeat off: it runs once, now", () => pg.click("[data-s-rep]"), async () => await cnt(".o01nn-rn > div") === 1 && (await txt(".o01nn-sent")) === "Now, once" || { runs: await cnt(".o01nn-rn > div"), s: await txt(".o01nn-sent") });
await step("Back to step 4 and forward again keeps Repeat off", async () => { await pg.click("[data-s-back]"); await pg.click("[data-s-next]"); }, async () => (await st()) === "schedule" && await cnt(".o01nn-tg.on") === 0 && (await txt(".o01nn-sent")) === "Now, once" || await st());
await step("Create: the need exists, its first search on LinkedIn only shows Not run yet until Run the search now is pressed (renidly-run round 2, lead's grant; was: Running), and (round 10 N1) no person of another need", () => pg.click("[data-s-next]"), async () => (await st()) === "done" && await cnt(".o01nn-hero") === 1 && await cnt("[data-s-notrun]") === 1 && await cnt("[data-s-fsrun]") === 0 && await cnt("[data-s-runnow]") === 1 && await cnt(".o01nn-fp2") === 0 && await cnt(".o01nn-cta") === 1 && /· LinkedIn$/.test((await txt(".o01nn-dn .o01nn-c .mh .muted")).trim()) && (await txt(".o01nn-hero small")).startsWith(RQ.t + ", rail") || { st: await st(), src: await cnt(".o01nn-pr > div"), ppl: await cnt(".o01nn-fp2") });
await step("R8-B5 the first search says Started today with the real clock, never a time after now", async () => {}, async () => { const t = await pg.evaluate(() => document.body.innerText), m = /(?:Started|Set for) today (\d\d):(\d\d)/.exec(t), now = new Date(), mm = m ? +m[1] * 60 + +m[2] : null; return (m && mm <= now.getHours() * 60 + now.getMinutes() + 1 && !/15:42/.test(t)) || { m: m && m[0], now: now.toTimeString().slice(0, 5) }; });
await step("Open the need goes to the page of the need", () => pg.click('.o01nn-hero [data-go="o01-need"]'), async () => /v-o01-need(\s|$)/.test(await scr()) || await scr());
/* The store is ON (no nostore), nopdl=1,
   and this test answers every /api route itself: the mode question says real; E: every CRM data route answers not available with a
   technical reason that names a setting; A: CRM is not connected. Nothing reaches a server. NN_OUT=<folder> keeps a capture per case. ---- */
{
  const RS = "The firm's CRM tool is not set up: set CRM_TOOL_ID (environment variable)";
  const say = (ok, l, x) => { if (!ok) bad++; console.log((ok ? "OK  " : "BAD ") + l + (ok || x === undefined ? "" : " -> " + JSON.stringify(x).slice(0, 400))); };
  const realPage = async part => {
    const p2 = await b.newPage({ viewport: { width: 1440, height: 900 } }); p2.setDefaultTimeout(5000); const e2 = [];
    p2.on("pageerror", e => e2.push(String(e.message).slice(0, 200)));
    await p2.route(u => !/^(localhost|127\.0\.0\.1)$/.test(new URL(u).hostname), r => r.abort());
    await p2.route(u => new URL(u).pathname.startsWith("/api/"), r => { const q = r.request(), pa = new URL(q.url()).pathname, J = (c, v) => r.fulfill({ status: c, contentType: "application/json", body: JSON.stringify(v) });
      if (pa === "/api/v3/crm") return J(200, part === "E" ? { mode: "real", available: true, reason: null } : { mode: "real", available: false, reason: "CRM is not connected on this server" });
      if (pa.startsWith("/api/v3/crm/")) return J(200, { mode: "real", available: false, reason: part === "E" ? RS : "CRM is not connected on this server" });
      if (pa === "/api/v3/state" && q.method() === "GET") return J(200, { docs: {}, at: {}, me: { userId: "u-test", email: "noa.vermeer@example.test" } });
      if (pa.startsWith("/api/v3/state/")) return q.method() === "PUT" ? J(200, { ok: true, at: "t1" }) : J(404, { error: { code: "not-found", message: "no document under this key" } });
      return J(503, { error: { code: "unavailable", message: "the service is not reached in this test" } }); });
    await p2.goto(APP_BASE + "?view=o01-newneed&nopdl=1&chrome=0", { waitUntil: "load" }); await p2.waitForTimeout(1500);
    return { p2, e2 };
  };
  const state = p2 => p2.evaluate(() => ({ step: (document.querySelector("#view .scr .o01nn") || {}).dataset?.step || window.APP.state(), next: (() => { const x = document.querySelector("[data-s-next]"); return x ? !x.disabled : null; })(), fail: [...document.querySelectorAll("[data-nn-bfail]")].map(e => e.innerText.replace(/\s+/g, " ").trim()), line: document.querySelectorAll(".o01nn-bline").length, txt: document.body.innerText }));
  const shot = async (p2, n) => { if (process.env.NN_OUT) await p2.screenshot({ path: path.join(process.env.NN_OUT, n + ".png"), fullPage: true }); };
  for (const part of ["E", "A"]) {
    const plain = part === "E" ? /^The CRM did not answer\. Type the client, or go on with no client\./ : /^The CRM is not connected\. Type the client, or go on with no client\./;
    { const { p2, e2 } = await realPage(part), s = await state(p2);
      say(!/APP_|environment variable|not set up/i.test(s.txt), `real ${part}: no setting name or technical reason on the page`, (s.txt.match(/[^\n]*(APP_|environment variable|not set up)[^\n]*/i) || [""])[0]);
      say(s.fail.some(t => plain.test(t)), `real ${part}: one plain sentence in the Client card`, s.fail);
      say(s.line >= 1, `real ${part}: the open requests column says it in one line`, { lines: s.line, fail: s.fail });
      await shot(p2, `N-${part}-newneed`);
      await p2.fill("[data-s-cq]", "Invented Works").catch(() => {}); await p2.waitForTimeout(700);
      await p2.click("[data-s-cnew]", { timeout: 2000 }).catch(() => {}); await p2.waitForTimeout(500);
      const t1 = await state(p2);
      say(t1.next === true, `real ${part}: a typed client turns "Next: job description" on`, { next: t1.next });
      await p2.click("[data-s-next]", { timeout: 2000 }).catch(() => {}); await p2.waitForTimeout(700);
      const t2 = await state(p2);
      say(t2.step === "jd", `real ${part}: the typed client reaches the job description step`, { step: t2.step });
      await shot(p2, `N-${part}-typed-jd`);
      say(e2.length === 0, `real ${part}: no page error (typed client)`, e2.slice(0, 2)); await p2.close(); }
    { const { p2, e2 } = await realPage(part), s0 = await state(p2);
      await p2.click("[data-s-pool]", { timeout: 2000 }).catch(() => {}); await p2.waitForTimeout(500);
      const s1 = await state(p2);
      await p2.click("[data-s-next]", { timeout: 2000 }).catch(() => {}); await p2.waitForTimeout(700);
      const s2 = await state(p2);
      say(s0.next === false && s1.next === true && s2.step === "jd", `real ${part}: "No client" turns Next on and reaches the job description step`, { before: s0.next, after: s1.next, step: s2.step });
      say(e2.length === 0, `real ${part}: no page error (no client)`, e2.slice(0, 2)); await p2.close(); }
  }
}
/* Sample mode (nostore=1), the page's own keyboard. ---- */
{
  const say = (ok, l, x) => { if (!ok) bad++; console.log((ok ? "OK  " : "BAD ") + l + (ok || x === undefined ? "" : " -> " + JSON.stringify(x).slice(0, 300))); };
  const view = () => pg.evaluate(() => (document.querySelector("#view .scr") || {}).className || "none");
  for (const [label, v] of [["Home", "o01-home"], ["the needs list", "o01-needs"], ["the page of a need", "o01-need"]]) {
    await pg.goto(APP_BASE + `?view=${v}&chrome=0&nopdl=1`, { waitUntil: "load" }); await pg.waitForTimeout(700);
    await pg.evaluate(() => { if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur(); });
    const before = await view();
    await pg.keyboard.press("n"); await pg.waitForTimeout(600);
    const after = await view();
    say(before.includes("v-" + v) && /v-o01-newneed(\s|$)/.test(after), `r7 the key N on ${label} opens the New need flow`, { before, after });
    if (process.env.NN_OUT) await pg.screenshot({ path: path.join(process.env.NN_OUT, `R7-keyN-from-${v}.png`) });
  }
}
/* Real mode, store on, nopdl=1; every route answered here, the AI route read-need included (no AI call). ---- */
{
  const say = (ok, l, x) => { if (!ok) bad++; console.log((ok ? "OK  " : "BAD ") + l + (ok || x === undefined ? "" : " -> " + JSON.stringify(x).slice(0, 400))); };
  const SAMPLE = ["Infrastructure projects", "French and Dutch", "Negotiation", "5 years contract or claim", "Master or equivalent"];
  const REQ = { id: "opportunity:77", title: "Invented role B", client: { name: "Invented client B" }, received: "2026-12-04", place: "Ghent" };
  const READ = { title: "Site supervisor", criteria: [{ name: "Crane licence", type: "hard", weight: 3, assess: "Stated in the need" }, { name: "Spanish", type: "soft", weight: 2, assess: "Stated in the need" }, { name: "Site supervision years", type: "soft", weight: 2, assess: "Stated in the need" }] };
  const r6 = async (read) => {
    const p2 = await b.newPage({ viewport: { width: 1440, height: 900 } }); p2.setDefaultTimeout(5000); const e2 = [], ai = [];
    p2.on("pageerror", e => e2.push(String(e.message).slice(0, 200)));
    await p2.route(u => !/^(localhost|127\.0\.0\.1)$/.test(new URL(u).hostname), r => r.abort());
    await p2.route(u => new URL(u).pathname.startsWith("/api/"), r => { const q = r.request(), pa = new URL(q.url()).pathname, J = (c, v) => r.fulfill({ status: c, contentType: "application/json", body: JSON.stringify(v) });
      if (pa === "/api/v3/crm") return J(200, { mode: "real", available: true, reason: null });
      if (pa === "/api/v3/copy/requests") return J(200, { mode: "real", available: true, total: 1, offset: 0, limit: 20, tookMs: 1, requests: [{ ...REQ, team: "No team stated" }] });
      if (pa === "/api/v3/copy/request") return J(200, { mode: "real", available: true, request: { ...REQ, team: "No team stated", text: "Invented text. We look for a site supervisor with a crane licence. Spanish is a plus. Several years of site supervision." } });
      if (pa === "/api/v3/crm/clients") return J(200, { mode: "real", available: true, total: 0, clients: [] });
      if (pa.startsWith("/api/v3/crm/")) return J(200, { mode: "real", available: false, reason: "not in this test" });
      if (pa === "/api/v3/ai/read-need") { ai.push(q.postData() || ""); return J(200, read); }
      if (pa === "/api/v3/state" && q.method() === "GET") return J(200, { docs: {}, at: {}, me: { userId: "u-test", email: "noa.vermeer@example.test" } });
      if (pa.startsWith("/api/v3/state/")) return q.method() === "PUT" ? J(200, { ok: true, at: "t1" }) : J(404, { error: { code: "not-found", message: "no document under this key" } });
      return J(503, { error: { code: "unavailable", message: "the service is not reached in this test" } }); });
    await p2.goto(APP_BASE + "?view=o01-newneed&nopdl=1&chrome=0", { waitUntil: "load" }); await p2.waitForTimeout(1500);
    await p2.click('[data-s-req="0"]', { timeout: 3000 }).catch(() => {}); await p2.waitForTimeout(1500);
    await p2.click("[data-s-next]", { timeout: 3000 }).catch(() => {}); await p2.waitForTimeout(600);
    await p2.click("[data-s-next]", { timeout: 3000 }).catch(() => {}); await p2.waitForTimeout(800);
    return { p2, e2, ai };
  };
  const crit = p2 => p2.evaluate(() => ({ step: (document.querySelector("#view .scr .o01nn") || {}).dataset?.step, musts: [...document.querySelectorAll(".o01nn-ar.must")].map(e => (e.querySelector("b") || e).innerText.trim()), scored: [...document.querySelectorAll(".o01nn-ar:not(.must)")].map(e => (e.querySelector("b") || e).innerText.trim()), sum: (document.querySelector("[data-s-wsum]") || {}).textContent || "", label: (document.querySelector(".o01nn-sync:last-of-type") && [...document.querySelectorAll(".o01nn-c .mh")].map(h => h.innerText).find(t => /Assessment criteria/.test(t))) || "", txt: document.body.innerText }));
  const shot = async (p2, n) => { if (process.env.NN_OUT) await p2.screenshot({ path: path.join(process.env.NN_OUT, n + ".png"), fullPage: true }); };
  /* (2) drafted from the picked request's own text */
  { const { p2, e2, ai } = await r6(READ), c = await crit(p2);
    say(c.step === "criteria", "r6 (2) the Criteria step is reached from a picked CRM request", { step: c.step });
    say(!SAMPLE.some(n => c.txt.includes(n)), "r6 (2) no criterion of the sample need shows for another request", SAMPLE.filter(n => c.txt.includes(n)));
    say(ai.length >= 1 && /crane licence/i.test(ai.join(" ")) && c.musts.some(n => /Crane licence/.test(n)) && c.scored.some(n => /Spanish/.test(n)), "r6 (2) the criteria are drafted from the request's own text (read-need answered in the page)", { ai: ai.length, musts: c.musts, scored: c.scored });
    say(/Drafted by Moonshine from the text/.test(c.label), "r6 (2) the card says it is drafted from the text", c.label);
    await shot(p2, "R6-criteria-drafted");
    /* (1) remove, add and edit, for must-haves and scored criteria; the weights total 100 */
    await p2.click('.o01nn-ar.must [data-s-crm]', { timeout: 2000 }).catch(() => {}); await p2.waitForTimeout(400);
    const c1 = await crit(p2);
    say(c1.musts.length === 0 && /^100%$/.test(c1.sum.trim()), "r6 (1) a must-have is removed; the weights still total 100", { musts: c1.musts, sum: c1.sum });
    await winAdd(p2, "flag", "Your must-have").catch(() => {});
    const c2 = await crit(p2);
    say(c2.musts.length === c1.musts.length + 1 && c2.musts.some(n => /must-have/i.test(n) || n.length > 0), "r6 (1) a must-have is added", { before: c1.musts, after: c2.musts });
    const ed = p2.locator('.o01nn-ar.must [data-s-cname]').first();
    if (await ed.count()) { await ed.click(); await p2.keyboard.press("ControlOrMeta+a"); await p2.keyboard.type("Valid safety pass"); await p2.keyboard.press("Enter"); await p2.waitForTimeout(300); }
    await p2.click('[data-s-step="criteria"]', { timeout: 2000 }).catch(() => {}); await p2.waitForTimeout(400);
    const c3 = await crit(p2);
    say(c3.musts.some(n => /Valid safety pass/.test(n)), "r6 (1) a must-have's name is edited and kept", { musts: c3.musts });
    const sc0 = c3.scored.length;
    await winAdd(p2, "found", "Your scored criterion").catch(() => {});
    const c4 = await crit(p2);
    say(c4.scored.length === sc0 + 1 && /^100%$/.test(c4.sum.trim()), "r6 (1) a scored criterion is added; the weights total 100", { scored: c4.scored, sum: c4.sum });
    await p2.click('.o01nn-ar:not(.must) [data-s-ctype]', { timeout: 2000 }).catch(() => {}); await p2.waitForTimeout(400);
    const c5 = await crit(p2);
    say(c5.musts.length === 2 && c5.scored.length === sc0 && /^100%$/.test(c5.sum.trim()), "r6 (1) a scored criterion becomes a must-have; the weights total 100", { musts: c5.musts, scored: c5.scored, sum: c5.sum });
    await shot(p2, "R6-criteria-edited");
    say(e2.length === 0, "r6 (1)(2) no page error", e2.slice(0, 2)); await p2.close(); }
  /* (2) nothing drafted: no criterion, the line and the ways to add one */
  { const { p2, e2 } = await r6({ title: null, criteria: [] }), c = await crit(p2);
    say(c.musts.length === 0 && c.scored.length === 0 && /No criterion drafted yet/.test(c.txt) && !SAMPLE.some(n => c.txt.includes(n)) && /Add criteria/.test(c.txt), "r6 (2) nothing drafted: no criterion, \"No criterion drafted yet\" and \"Add criteria\"", { musts: c.musts, scored: c.scored, sample: SAMPLE.filter(n => c.txt.includes(n)) });
    await shot(p2, "R6-criteria-none");
    say(e2.length === 0, "r6 (2) nothing drafted: no page error", e2.slice(0, 2)); await p2.close(); }
  /* (3) calibration: said when it happens; after Create, the ten choices are the clear next action */
  { const { p2, e2 } = await r6(READ);
    await p2.click("[data-s-next]", { timeout: 2000 }).catch(() => {}); await p2.waitForTimeout(600);
    const t = await p2.evaluate(() => ({ step: (document.querySelector("#view .scr .o01nn") || {}).dataset?.step, txt: document.body.innerText, cal: document.querySelectorAll("[data-cal-wait],[data-cal-state],[data-cal-round]").length }));
    say(t.step === "calibrate" && /Finding people in your database|did not answer|not reached/.test(t.txt) && !/Calibrate now/.test(t.txt), "r6 (3) calib-real K1: the step itself asks the firm's database for the people of the choices, never an option \"now\"", { step: t.step, now: /Calibrate now/.test(t.txt) });
    say(t.cal === 1 && /Set the weights by hand|Finding people in your database/.test(t.txt), "r6 (3) calib-real K7: the Calibration step is where it happens; the database not answering says so, with Set the weights by hand", { cal: t.cal });
    await shot(p2, "R6-calibrate");
    await p2.click("[data-s-next]", { timeout: 2000 }).catch(() => {}); await p2.waitForTimeout(500);
    await p2.click("[data-s-next]", { timeout: 2000 }).catch(() => {}); await p2.waitForTimeout(900);
    const kept = await p2.evaluate(() => { const X = window.O01X; return { names: X.model.crit.map(c => c.name), ok: !!X.critOK(X.open) }; });
    say(kept.ok && ["Crane licence", "Spanish", "Site supervision years"].every(x => kept.names.includes(x)) && !SAMPLE.some(x => kept.names.includes(x)), "r7 Create keeps the reviewed criteria as the need's criteria, confirmed", kept);
    const d0 = await p2.evaluate(() => ({ step: (document.querySelector("#view .scr .o01nn") || {}).dataset?.step, cta: (document.querySelector("[data-s-calgo]") || {}).outerHTML || "", txt: document.body.innerText }));
    say(d0.step === "done" && /Start the 10 choices/.test(d0.txt) && /disabled/.test(d0.cta) && /when the first search has found people/i.test(d0.txt), "r6 (3) after Create with no people yet: the 10 choices are the next action, opening when people are found", { step: d0.step, cta: d0.cta.slice(0, 160) });
    await shot(p2, "R6-done-nopeople");
    /* the first search finds a person (invented, as the paid search would add one) */
    await p2.evaluate(() => { window.APP.P.push({ id: "pdl-inv-1", name: "Ilka Marstrand", short: "Ilka Marstrand", headline: "Site supervisor", current: "Site supervisor at Invented Builders", location: "Ghent, Belgium", positions: [{ title: "Site supervisor", company: "Invented Builders", from: 2016, to: "now" }], education: [], skills: [], languages: [], evaluation: [], pdl: true, score: 70 }); const n = window.O01X.open; n.people = (n.people || []).concat(window.APP.P.length - 1); window.APP.redraw(); }); 
    await p2.waitForTimeout(600);
    const d1 = await p2.evaluate(() => { const h = document.querySelector(".o01nn-hero .btn.pri"); return { pri: h ? h.innerText.trim() : "", go: h ? h.getAttribute("data-go") : null }; });
    say(/Start the 10 choices/.test(d1.pri) && d1.go === "o01-criteria", "r6 (3) once the first search has found people: \"Start the 10 choices\" is the main button", d1);
    await shot(p2, "R6-done-people");
    say(e2.length === 0, "r6 (3) no page error", e2.slice(0, 2)); await p2.close(); }
}
/*
   Real mode, store answered here, nopdl=1; the two copy routes answered with the keys of journeys/v3/fixtures/copy-shapes.json (requestsPage, requestLine, requestDetail). ---- */
{
  const say = (ok, l, x) => { if (!ok) bad++; console.log((ok ? "OK  " : "BAD ") + l + (ok || x === undefined ? "" : " -> " + JSON.stringify(x).slice(0, 400))); };
  const mk = i => ({ id: "opportunity:" + (200 + i), reference: null, title: "Copy request " + i, client: { id: "company:5", crmNumber: "5", name: "Invented client Z" }, state: { code: 5, label: "Open" }, open: true, team: i % 2 ? "Rail projects" : "No team stated", contact: null, manager: null, place: "Ghent", start: null, end: null, received: "2026-12-04", answerDue: null, closed: null, proposals: 0, byOutcome: {} });
  const REQS = Array.from({ length: 22 }, (_, i) => mk(i));
  const r9 = async (o = {}) => {
    const p2 = await b.newPage({ viewport: { width: 1440, height: 900 } }); p2.setDefaultTimeout(5000); const W = { p2, e2: [], asked: [], one: [], live: [] };
    p2.on("pageerror", e => W.e2.push(String(e.message).slice(0, 200)));
    await p2.route(u => !/^(localhost|127\.0\.0\.1)$/.test(new URL(u).hostname), r => r.abort());
    await p2.route(u => new URL(u).pathname.startsWith("/api/"), r => { const q = r.request(), U = new URL(q.url()), pa = U.pathname, J = (c, v) => r.fulfill({ status: c, contentType: "application/json", body: JSON.stringify(v) });
      if (pa === "/api/v3/crm") return J(200, { mode: "real", available: true, reason: null });
      if (pa === "/api/v3/crm/needs" || pa === "/api/v3/crm/need") { W.live.push(pa); return J(200, { mode: "real", available: true, total: 0, needs: [] }); }
      if (pa === "/api/v3/crm/clients") { W.live.push(pa); return J(200, { mode: "real", available: true, total: 0, clients: [] }); }
      if (pa.startsWith("/api/v3/crm/")) return J(200, { mode: "real", available: false, reason: "not in this test" });
      if (pa === "/api/v3/copy/clients") { const body = JSON.parse(q.postData() || "{}"); (W.cl = W.cl || []).push(body); if (o.empty) return J(200, { mode: "real", available: false, reason: "no import yet", empty: true });
        const all = ["Invented Fennimoor Ltd", "Invented Rail Group", "Other Copy Client"].map((name, i) => ({ id: "company:" + (1 + i), crmNumber: String(1 + i), name, state: { code: 1, label: "Prospect" }, town: "Ghent", sector: null, domain: null, owner: null, contacts: 0, needs: i === 0 ? 2 : 0, openNeeds: 0, proposals: 0, lastContact: null, removedAt: null, lastContactType: null, sent: 0, accepted: 0, placedNow: 0, relationship: null, logo: null }));
        const rows = all.filter(c => !body.q || c.name.toLowerCase().includes(String(body.q).toLowerCase())); return J(200, { mode: "real", available: true, total: rows.length, offset: 0, limit: body.limit || 50, clients: rows }); }
      if (pa === "/api/v3/copy/requests") { const body = JSON.parse(q.postData() || "{}"); W.asked.push(body); if (o.empty) return J(200, { mode: "real", available: false, reason: "no import yet", empty: true });
        let rows = REQS.filter(x => !(body.exclude || []).includes(x.id)); if (body.q) rows = rows.filter(x => x.title.toLowerCase().includes(String(body.q).toLowerCase())); const off = body.offset || 0, lim = body.limit || 50;
        return J(200, { mode: "real", available: true, total: rows.length, offset: off, limit: lim, tookMs: 1, requests: rows.slice(off, off + lim) }); }
      if (pa === "/api/v3/copy/request") { const id = U.searchParams.get("id"); W.one.push(id); const i = REQS.findIndex(x => x.id === id); return J(200, { mode: "real", available: true, request: { ...REQS[i], text: "Invented copy text of request " + i + ". A site role.", expertise: null, activities: [], tools: [] } }); }
      if (pa === "/api/v3/ai/read-need") return J(200, { title: null, criteria: [] });
      if (pa === "/api/v3/state" && q.method() === "GET") return J(200, { docs: {}, at: {}, me: { userId: "u-test", email: "noa.vermeer@example.test" } });
      if (pa.startsWith("/api/v3/state/")) return q.method() === "PUT" ? J(200, { ok: true, at: "t1" }) : J(404, { error: { code: "not-found", message: "no document under this key" } });
      return J(503, { error: { code: "unavailable", message: "the service is not reached in this test" } }); });
    await p2.goto(APP_BASE + "?view=o01-newneed&nopdl=1&chrome=0", { waitUntil: "load" }); await p2.waitForTimeout(1500); return W;
  };
  { const W = await r9(), p2 = W.p2, rows = await p2.evaluate(() => [...document.querySelectorAll("[data-s-req] b")].map(e => e.innerText));
    say(rows.length === 20 && rows[0] === "Copy request 0" && W.asked.length === 1 && W.asked[0].open === true && W.asked[0].limit === 20 && W.live.length === 0, "r9 the open requests come from the copy route (20 a page, open), none from CRM live", { rows: rows.length, asked: W.asked, live: W.live });
    await p2.click("[data-s-rmore]", { timeout: 3000 }).catch(() => {}); await p2.waitForTimeout(700); const r2 = await p2.evaluate(() => document.querySelectorAll("[data-s-req]").length);
    say(r2 === 22 && W.asked.length === 2 && W.asked[1].offset === 20, "r9 Show more asks the next page of the copy (offset 20)", { rows: r2, asked: W.asked.map(x => x.offset || 0) });
    await p2.click('[data-s-req="1"]', { timeout: 3000 }).catch(() => {}); await p2.waitForTimeout(1200);
    await p2.click("[data-s-next]", { timeout: 3000 }).catch(() => {}); await p2.waitForTimeout(700);
    const f = await p2.evaluate(() => ({ txt: document.body.innerText + " " + [...document.querySelectorAll("textarea,input")].map(e => e.value).join(" "), step: (document.querySelector("#view .scr .o01nn") || {}).dataset?.step }));
    say(W.one.join() === "opportunity:201" && /Invented copy text of request 1\./.test(f.txt) && /Invented client Z/.test(f.txt) && /Rail projects/.test(f.txt), "r9 a picked request fills client, team and text from the one-request answer", { one: W.one, step: f.step, team: /Rail projects/.test(f.txt), client: /Invented client Z/.test(f.txt), tx: f.txt.slice(0, 300) });
    say(W.live.length === 0, "r9 no request went to a live CRM address (needs, need) while the copy answered", W.live);
    say(W.e2.length === 0, "r9 no page error", W.e2.slice(0, 2)); await p2.close(); }
  { const W = await r9(), p2 = W.p2, names = await p2.evaluate(() => [...document.querySelectorAll(".o01nn-cl[data-s-client] b")].map(e => e.innerText));
    say(names.join() === "Invented Fennimoor Ltd,Invented Rail Group,Other Copy Client" && W.cl && W.cl.length >= 1 && W.cl[0].q === "" && !W.live.includes("/api/v3/crm/clients"), "r9 the list of clients comes from the copy route (the find box sent as q), no crm/clients asked", { names, cl: W.cl, live: W.live });
    await p2.fill("[data-s-cq]", "rail"); await p2.waitForTimeout(900); const n2 = await p2.evaluate(() => [...document.querySelectorAll(".o01nn-cl[data-s-client] b")].map(e => e.innerText));
    say(n2.join() === "Invented Rail Group" && W.cl[W.cl.length - 1].q === "rail" && W.live.length === 0, "r9 typing in the find box asks the copy again with that text", { n2, cl: W.cl && W.cl.map(x => x.q) }); await p2.close(); }
  { const W = await r9(), p2 = W.p2; await p2.click('[data-s-req="1"]', { timeout: 3000 }).catch(() => {}); await p2.waitForTimeout(1000); await p2.click("[data-s-next]", { timeout: 3000 }).catch(() => {}); await p2.waitForTimeout(600);
    const had = await p2.evaluate(() => document.body.innerText + [...document.querySelectorAll("textarea,input")].map(e => e.value).join(" "));
    await p2.evaluate(() => window.APP.go("o01-home")); await p2.waitForTimeout(600); await p2.evaluate(() => window.APP.go("o01-newneed")); await p2.waitForTimeout(900);
    const r = await p2.evaluate(() => ({ step: (document.querySelector("#view .scr .o01nn") || {}).dataset?.step, txt: document.body.innerText + " " + [...document.querySelectorAll("textarea,input")].map(e => e.value).join(" "), on: document.querySelectorAll(".o01nn-cl.on").length, req: document.querySelectorAll(".o01nn-rq.on,[data-nn-carry]").length }));
    say(/Invented copy text of request 1/.test(had) && !/Invented copy text/.test(r.txt) && r.on === 0 && r.req === 0 && r.step === "start", "r9 New need opened from another screen starts empty: no request, no text, no client carried from the last visit", { step: r.step, on: r.on, req: r.req, had: /Invented copy text/.test(had)}); await p2.close(); }
  { const W = await r9({ empty: true }), p2 = W.p2, t = await p2.evaluate(() => document.body.innerText);
    say(/The CRM copy is empty\. Run the first import from the clients page\./.test(t) && W.live.length === 0 && (t.match(/The CRM copy is empty/g) || []).length >= 2, "r9 an empty copy: one quiet line for the requests and one for the clients, nothing asked from the CRM live", { live: W.live, n: (t.match(/The CRM copy is empty/g) || []).length });
    say(W.e2.length === 0, "r9 empty copy: no page error", W.e2.slice(0, 2)); await p2.close(); }
}
{
  const r10 = async (w = 1440, h = 900) => { const p = await b.newPage({ viewport: { width: w, height: h } }); p.setDefaultTimeout(5000); p.on("pageerror", e => errs.push("PAGEERROR " + String(e).slice(0, 200)));
    await p.goto(APP_BASE + "?view=o01-newneed&nostore=1&nopdl=1&chrome=0", { waitUntil: "load" }); await p.waitForTimeout(900); return p; };
  const say10 = (ok, l, x) => { if (!ok) bad++; console.log((ok ? "OK  " : "BAD ") + l + (ok ? "" : " -> " + JSON.stringify(x).slice(0, 400))); };
  const next = async p => { await p.click("[data-s-next]"); await p.waitForTimeout(450); };
  const body = p => p.evaluate(() => (document.querySelector("#view .o01nn") || document.body).innerText);
  /* N7: a client picked, no title, no text, no request: Next on the job step waits and says why */
  { const p = await r10(); await p.click(".o01nn-cl[data-s-client] >> nth=0"); await p.waitForTimeout(300); await next(p);
    if (await p.locator('[data-s-tab="paste"]').count()) { await p.click('[data-s-tab="paste"]'); await p.waitForTimeout(300); }
    const r = await p.evaluate(() => { const n = document.querySelector("[data-s-next]"), f = document.querySelector(".o01nn-ft"); return { step: (document.querySelector("#view .scr .o01nn") || {}).dataset?.step, dis: !!(n && n.disabled), why: f ? f.innerText : "" }; });
    await p.fill("[data-s-title]", "Invented Role"); await p.waitForTimeout(300); const on = await p.evaluate(() => !document.querySelector("[data-s-next]").disabled);
    say10(r.step === "jd" && r.dis && /title|request/i.test(r.why.replace(/Back|Next.*$/g, "")) && on, "R10-N7 the job step with no title, no text and no request: Next waits and says why; a title lets it go on", { ...r, on }); await p.close(); }
  /* N1 + N2 from a CRM request of the sample */
  { const p = await r10(); const rq = await p.evaluate(() => window.O01X.crm.findIndex(b => !b.on)); const want = await p.evaluate(i => ({ t: window.O01X.crm[i].t, c: window.O01X.crm[i].c, tx: window.O01NNREQTEXT(window.APP, i) }), rq);
    await p.click(`.o01nn-rq[data-s-req="${rq}"]`); await p.waitForTimeout(400); await next(p); await next(p);
    const c = await p.evaluate(() => ({ step: (document.querySelector("#view .scr .o01nn") || {}).dataset?.step, t: (document.querySelector("#view .o01nn") || document.body).innerText }));
    say10(c.step === "criteria" && !/Drafted by Moonshine from the text/.test(c.t) && /No criterion drafted yet/.test(c.t) && !/Master or equivalent|5 years contract or claim/.test(c.t), "R10-N1 a need from a CRM request, no AI answer: the Criteria step says No criterion drafted yet, shows no criterion of the sample need and no Drafted by Moonshine label", { step: c.step, drafted: /Drafted by Moonshine/.test(c.t), none: /No criterion drafted yet/.test(c.t), sample: /Master or equivalent/.test(c.t) });
    await next(p); await next(p); await next(p);
    const d = await p.evaluate(() => ({ step: (document.querySelector("#view .scr .o01nn") || {}).dataset?.step, ppl: document.querySelectorAll(".o01nn-fp2").length, t: (document.querySelector("#view .o01nn-dn") || document.body).innerText }));
    say10(d.step === "done" && d.ppl === 0 && /has not run on this need yet|The search runs now/i.test(d.t) && !/Contract Manager at|Found so far/.test(d.t), "R10-N1 its first search lists no person of another need and says the search has not run on this need yet", { step: d.step, ppl: d.ppl, said: /has not run on this need yet|The search runs now/i.test(d.t) });
    await p.click('.o01nn-hero [data-go="o01-need"]'); await p.waitForTimeout(1200);
    const n = await p.evaluate(() => { const T = s => (document.querySelector(s) || {}).innerText || ""; const job = document.querySelector('[data-tp="brief"] .ned-b[data-t="job"] .ned-t, [data-tp="brief"] .ned-b[data-t="job"]'); return { h1: T(".o01nh h1"), sub: T(".o01nh small"), job: job ? job.innerText : "", ways: document.querySelectorAll('[data-tp="brief"] [data-s-start], [data-tp="brief"] .ned-starts').length, brief: T('[data-tp="brief"]'), ppl: T('[data-s-tn="people"]') }; });
    say10(n.h1 === want.t && n.sub.includes(want.c) && /No criteria yet/i.test(n.brief) && !/Master or equivalent/.test(n.brief), "R10-N1 the created need says No criteria yet, like Use on the need page", { h1: n.h1, sub: n.sub, nocrit: /No criteria yet/i.test(n.brief), sample: /Master or equivalent/.test(n.brief) });
    say10(want.tx && n.job.replace(/\s+/g, " ").includes(want.tx.replace(/\s+/g, " ").slice(0, 40)) && n.ways === 0 && n.ppl === "0", "R10-N2 after Open the need: the request's text is the Brief's Job (no three ways), client on the need, People 0 (no search ran)", { job: n.job.slice(0, 80), want: want.tx.slice(0, 40), ways: n.ways, ppl: n.ppl }); await p.close(); }
  /* N1 + N2 from the person's own title and text */
  { const p = await r10(); await p.click(".o01nn-cl[data-s-client] >> nth=1"); await p.waitForTimeout(300); await next(p);
    if (await p.locator('[data-s-tab="paste"]').count()) { await p.click('[data-s-tab="paste"]'); await p.waitForTimeout(300); }
    const own = "Quality lead for a biologics plant. Owns the release of batches and the audits. Eight years in quality assurance.";
    await p.fill("[data-s-title]", "Quality Lead Biologics"); await p.fill("[data-s-jd]", own); await p.waitForTimeout(400); await next(p);
    const c = await body(p); await next(p); await next(p); await next(p);
    const d = await p.evaluate(() => ({ ppl: document.querySelectorAll(".o01nn-fp2").length, t: (document.querySelector("#view .o01nn-dn") || document.body).innerText }));
    say10(!/Drafted by Moonshine from the text/.test(c) && /No criterion drafted yet/.test(c) && d.ppl === 0 && /has not run on this need yet|The search runs now/i.test(d.t), "R10-N1 a need from the person's own title and text: no sample criterion, no Drafted label, no person of another need in its first search", { drafted: /Drafted by Moonshine/.test(c), ppl: d.ppl });
    await p.click('.o01nn-hero [data-go="o01-need"]'); await p.waitForTimeout(1200);
    const n = await p.evaluate(() => { const job = document.querySelector('[data-tp="brief"] .ned-b[data-t="job"]'); return { h1: (document.querySelector(".o01nh h1") || {}).innerText, job: job ? job.innerText : "", brief: (document.querySelector('[data-tp="brief"]') || {}).innerText || "" }; });
    say10(n.h1 === "Quality Lead Biologics" && n.job.includes("Quality lead for a biologics plant") && /No criteria yet/i.test(n.brief), "R10-N2 the typed text is the Brief's Job of the created need, which says No criteria yet", { h1: n.h1, job: n.job.slice(0, 60) }); await p.close(); }
}
/* past companies, current companies, school, field of study, years of experience (should be a range ...)"; "manual/boolean when already generated";
   "it is from the Job description"; "When a new need the search is obviously empty"). The Search criteria card of the Criteria step as the accepted drawing
   (27-need-search, alternative 1, states 3 to 6). Sample mode, nostore=1, nopdl=1; the route that reads a job description is faked here with the frozen
   `search` shape (invented values). NS_OLD=<folder> serves the 2f3d4b8 copies of screen-newneed.js, lane-newneed.css and screen.js (the red run).
   NN_OUT=<folder> keeps the pictures. ---- */
{
  const say = (ok, l, x) => { if (!ok) bad++; console.log((ok ? "OK  " : "BAD ") + l + (ok || x === undefined ? "" : " -> " + JSON.stringify(x).slice(0, 500))); };
  const SEARCH = { location: [{ value: "Belgium", from: "based in Brussels, 2 days a week on site" }],
    languages: [{ value: "French", level: "Professional", from: "fluent in French and Dutch" }, { value: "Dutch", level: "Professional", from: "fluent in French and Dutch" }],
    keywords: [{ concept: "Tender", fr: ["appel d’offres"], nl: ["offerte"], en: ["tender", "bid"], from: "the title and the text" }, { concept: "Public procurement", fr: ["marchés publics"], nl: ["overheidsopdrachten"], en: ["public procurement"], from: "public procurement" }],
    pastCompanies: [{ value: "Wexbridge Energy", from: "experience at a grid operator or a utility" }, { value: "Everholt Facility Services", from: "experience at a grid operator or a utility" }], currentCompanies: [], schools: [],
    fieldsOfStudy: [{ value: "Tavelund", from: "Master in a technical, commercial or legal field" }, { value: "Business", from: "Master in a technical, commercial or legal field" }, { value: "Law", from: "Master in a technical, commercial or legal field" }],
    years: { min: 3, max: 15, from: "at least 5 years" }, notes: ["The text asks for a driving licence: LinkedIn cannot filter it, Moonshine checks it on each profile."] };
  const TWEAKED = { ...SEARCH, location: [...SEARCH.location, { value: "Luxembourg", from: "also Luxembourg" }] };
  const OLDD = process.env.NS_OLD || "", OUT = process.env.NN_OUT || "";
  const nsPage = async (vp, o = {}) => { const p = await b.newPage({ viewport: vp, reducedMotion: o.reduced ? "reduce" : "no-preference" }); p.setDefaultTimeout(4000); const e = [], asked = [];
    p.on("pageerror", x => e.push("PAGEERROR " + String(x.message).slice(0, 200))); p.on("console", m => { if (m.type() === "error") e.push(m.text().slice(0, 200)); });
    if (OLDD) for (const [f, ty] of [["screen-newneed.js", "text/javascript"], ["lane-newneed.css", "text/css"], ["screen.js", "text/javascript"]]) await p.route(`**/app/ui/${f}*`, r => r.fulfill({ status: 200, contentType: ty, path: path.join(OLDD, f) }));
    await p.route("**/api/v3/ai/read-need", r => { const body = JSON.parse(r.request().postData() || "{}"); asked.push(body); r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ title: null, criteria: [], search: body.tweak ? TWEAKED : SEARCH }) }); });
    await p.addInitScript(() => { window.__ls = []; try { new PerformanceObserver(l => l.getEntries().forEach(x => { if (!x.hadRecentInput) window.__ls.push(x.value); })).observe({ type: "layout-shift", buffered: true }); } catch (x) { /* no gauge */ } });
    await p.goto(APP_BASE + "?view=o01-newneed&nostore=1&nopdl=1&chrome=0", { waitUntil: "load" }); await p.waitForTimeout(900); return { p, e, asked }; };
  const next = async p => { await p.click("[data-s-next]"); await p.waitForTimeout(450); };
  /* a need from a sample CRM request: its text read (the faked route), then the Criteria step */
  const toGenerated = async p => { const rq = await p.evaluate(() => window.O01X.crm.findIndex(x => !x.on)); await p.click(`.o01nn-rq[data-s-req="${rq}"]`); await p.waitForTimeout(300); await next(p);
    await p.click("[data-s-read]").catch(() => {}); await p.waitForTimeout(700); await p.evaluate(() => { window.__ls0 = window.__ls.length; }); await next(p);
    p.__anim = await p.evaluate(() => { const x = document.querySelector('[data-s-row="location"] .chip'), cs = x && getComputedStyle(x); return cs ? { n: cs.animationName, d: cs.animationDuration } : null; }); await p.waitForTimeout(600);
    p.__shift = await p.evaluate(() => window.__ls.slice(window.__ls0 || 0).reduce((a, v) => a + v, 0)); };
  /* a need with no job description: a client, a title, no text */
  const toEmpty = async p => { await p.click(".o01nn-cl[data-s-client] >> nth=1"); await p.waitForTimeout(300); await next(p); if (await p.locator('[data-s-tab="paste"]').count()) { await p.click('[data-s-tab="paste"]'); await p.waitForTimeout(250); }
    await p.fill("[data-s-jd]", "").catch(() => {}); await p.fill("[data-s-title]", "Invented role with no text"); await p.waitForTimeout(250); await next(p); await p.waitForTimeout(300); };
  const card = p => p.evaluate(() => { const c = document.querySelector("[data-s-scard]") || [...document.querySelectorAll(".o01nn-c")].find(x => /Search criteria/.test((x.querySelector("h3") || {}).innerText || "")); if (!c) return null;
    const rows = [...c.querySelectorAll(".o01nn-sr")].map(r => ({ l: (r.querySelector(".l") || {}).innerText || "", v: [...r.querySelectorAll(".v > .chip")].map(x => x.innerText.trim()), q: [...r.querySelectorAll(".o01nn-q")].map(x => x.innerText) }));
    return { st: c.dataset.sScard || "old", rows, txt: c.innerText, kg: [...c.querySelectorAll("[data-s-kg]")].map(g => ({ c: (g.querySelector("[data-krn]") || {}).innerText || "", tip: (g.querySelector("[data-krn]") || { dataset: {} }).dataset.tip || "", t: [...g.querySelectorAll("[data-kw]")].map(x => x.dataset.v) })), /* newneed-kw: one chip per word, no language tag (K2) */ kof: [...c.querySelectorAll("[data-kof]")].map(x => x.innerText.replace(/\s+/g, " ").trim()),
      seg: [...c.querySelectorAll("[data-s-sv]")].map(x => x.innerText.trim() + (x.classList.contains("on") ? "*" : "")), lv: [...c.querySelectorAll("[data-s-lv]")].map(x => x.innerText), notes: !!c.querySelector("[data-s-notes]"),
      notesAfter: (() => { const n = c.querySelector("[data-s-notes]"); return n ? (n.previousElementSibling && n.previousElementSibling.classList.contains("o01nn-full")) && !!(n.nextElementSibling && n.nextElementSibling.classList.contains("o01nn-xp")) : false; })(),
      top: Math.round(c.getBoundingClientRect().top), w: Math.round(c.getBoundingClientRect().width) }; });
  const tryB = async (name, fn) => { try { await fn(); } catch (e) { say(false, name, String(e).split("\n")[0].slice(0, 200)); } };
  const shot = async (p, n) => { if (OUT) await p.screenshot({ path: path.join(OUT, n + ".png") }); };
  for (const vp of [{ width: 1440, height: 900 }, { width: 1280, height: 800 }]) { const W = vp.width;
    const { p, e, asked } = await nsPage(vp); await toGenerated(p).catch(x => say(false, `NS set-up at ${W}`, String(x).split("\n")[0])); const c1 = await card(p); await shot(p, `ns-${W}-1-generated`);
    say(c1 && c1.st === "manual" && c1.rows.slice(0, 3).map(r => r.l).join("|") === "Location|Languages|Keywords" && c1.rows.length === 3 && c1.rows.filter(r => r.l !== "Keywords").every(r => r.q.length >= 1) && c1.kg.length >= 1 && c1.kg.every(g => g.tip && /^From the job description: /.test(g.tip)) /* newneed-kw K6: the keywords' phrase is the tip of the group's name, no grey line */ && /based in Brussels/.test(c1.rows[0].q.join(" ")) && !/Job title|Skills/.test(c1.rows.map(r => r.l).join("|")) && asked.length >= 1,
      `NS1 at ${W}: the generated search shows location, languages, keywords first, each value with the words of the job description behind it; no job title, no skills`, c1 && { st: c1.st, rows: c1.rows, asked: asked.length });
    say(c1 && c1.lv.join() === "Professional,Professional" && c1.notes && c1.notesAfter, `NS8 at ${W}: a language shows its level; the notes line of the answer sits under the fields, above More filters`, c1 && { lv: c1.lv, notes: c1.notes, after: c1.notesAfter });
    if (W === 1440) {
      say(c1 && c1.kg.length === 1 && c1.kg[0].c === "Tender" && JSON.stringify(c1.kg[0].t) === JSON.stringify(["appel d’offres", "offerte", "tender", "bid"]) && JSON.stringify(c1.kof) === JSON.stringify(["Public procurement · 3"]), "NS2 keywords: the first group shows its name and its words, once each with no language tag; the other group is offered under Narrow with", c1 && { kg: c1.kg, kof: c1.kof });
      await tryB("NS2 a term is removed, added, a group removed", async () => { await p.hover('[data-s-kg="0"] [data-kw][data-v="bid"]'); await p.click('[data-s-kg="0"] [data-kw][data-v="bid"] [data-kwx]'); await p.waitForTimeout(200); await p.click('[data-s-kg="0"] [data-kadd]'); await p.waitForTimeout(200); await p.keyboard.type("aanbesteding"); await p.keyboard.press("Enter"); await p.waitForTimeout(250); await p.keyboard.press("Escape"); await p.waitForTimeout(150); const a = await card(p); await p.click('[data-kof="1"] [data-kreq]'); await p.waitForTimeout(350); await p.hover('[data-s-kg="1"] [data-krn]'); await p.click('[data-s-kg="1"] [data-kdel]'); await p.waitForTimeout(250); const b2 = await card(p);
        say(a && !a.kg[0].t.includes("bid") && a.kg[0].t.includes("aanbesteding") && b2.kg.length === 1 && b2.kof.length === 0, "NS2 a term is removed, a term is added by hand (in the three languages, K2), a group is removed", { a: a && a.kg[0].t, groups: b2 && b2.kg.length, kof: b2 && b2.kof }); });
      await tryB("NS3 More filters", async () => { await p.click("[data-s-smore]"); await p.waitForTimeout(300); const c = await card(p); await shot(p, `ns-${W}-3-more`); const yr = await p.evaluate(() => { const r = document.querySelector('[data-s-row="years"]'); return r ? { st: r.querySelectorAll(".o01nn-ys").length, text: r.querySelectorAll("input[data-s-ymin], input[data-s-ymax]").length, min: (r.querySelector("[data-s-ymin]") || {}).value } : null; });
        await p.click('[data-s-yr="min|1"]'); await p.waitForTimeout(200); const y2 = await p.evaluate(() => (document.querySelector("[data-s-ymin]") || {}).value);
        /* newneed-fixes Y2: the two boxes now take a typed number (inputs), with their steppers (.o01nn-ys); was: .o01nn-st 2, no text field, innerText */
        say(c && c.rows.map(r => r.l).slice(3).join("|") === "Past companies|Current companies|Schools|Fields of study|Years of experience" && yr && yr.st === 2 && yr.text === 2 && yr.min === "3" && y2 === "4" && /Years in the current company/.test(c.txt), "NS3 More filters opens past companies, current companies, schools, fields of study, years of experience as a range with two steppers on two boxes that take a typed number, then the rest", { rows: c && c.rows.map(r => r.l), yr, y2 }); });
      await tryB("NS4 the switch Manual / Boolean", async () => { await p.click('[data-s-sv="bool"]'); await p.waitForTimeout(300); const bo = await p.evaluate(() => { const t = document.querySelector("[data-s-bool2]"); return t ? t.value : null; }); await shot(p, `ns-${W}-4-boolean`); await p.click('[data-s-sv="manual"]'); await p.waitForTimeout(300); const c = await card(p);
        say(bo === '("appel d’offres" OR "aanbesteding" OR "offerte" OR "tender")' && c && c.st === "manual" && c.rows.length === 8 && c.seg.join() === "Manual*,Boolean", "NS4 the switch Manual / Boolean: Boolean shows one editable Boolean text built from the fields; back to Manual keeps the fields", { bo, rows: c && c.rows.length, seg: c && c.seg }); });
      await tryB("NS5 the Moonshine text box", async () => { await p.fill("[data-s-twq]", "also Luxembourg"); await p.press("[data-s-twq]", "Enter"); await p.waitForSelector("[data-s-twd]", { timeout: 3000 }).catch(() => {}); const pre = await p.evaluate(() => ({ d: (document.querySelector("[data-s-twd]") || {}).innerText || "", lux: [...document.querySelectorAll('[data-s-row="location"] .chip')].some(x => /Luxembourg/.test(x.innerText)) })); await shot(p, `ns-${W}-5-tweak`);
        await p.click("[data-s-twno]"); await p.waitForTimeout(250); const can = await p.evaluate(() => ({ d: !!document.querySelector("[data-s-twd]"), lux: [...document.querySelectorAll('[data-s-row="location"] .chip')].some(x => /Luxembourg/.test(x.innerText)) }));
        await p.fill("[data-s-twq]", "also Luxembourg"); await p.press("[data-s-twq]", "Enter"); await p.waitForSelector("[data-s-twok]", { timeout: 3000 }).catch(() => {}); await p.click("[data-s-twok]").catch(() => {}); await p.waitForTimeout(300); const ap = await p.evaluate(() => [...document.querySelectorAll('[data-s-row="location"] .chip')].map(x => x.innerText.trim()));
        say(/Luxembourg/.test(pre.d) && /Location/.test(pre.d) && /Apply/.test(pre.d) && /Cancel/.test(pre.d) && !pre.lux && !can.d && !can.lux && ap.includes("Luxembourg") && asked.some(x => x.tweak === "also Luxembourg"), "NS5 the Moonshine text box: a typed sentence shows the change before it is applied, with Apply and Cancel; Cancel leaves the fields, Apply changes them", { pre, can, ap }); });
      await tryB("NS7 the popups", async () => { for (const [w, lab] of [["jd", "prompt"], ["boolean", "Boolean"]]) { await p.click(`[data-s-pop="${w}"]`); await p.waitForTimeout(450); const o = await p.evaluate(() => { const v = document.querySelector("[data-s-popov]"); if (!v) return null; const bd = getComputedStyle(v, "::backdrop"); return { open: v.matches(":popover-open"), blur: bd.backdropFilter || bd.webkitBackdropFilter, bg: bd.backgroundColor, h: (v.querySelector("h2") || {}).innerText, ta: (v.querySelector("textarea") || {}).value || "" }; }); await shot(p, `ns-${W}-7-${w}`);
        await p.keyboard.press("Escape"); await p.waitForTimeout(350); const af = await p.evaluate(w => ({ gone: !document.querySelector("[data-s-popov]"), focus: document.activeElement && document.activeElement.getAttribute("data-s-pop") }), w);
        say(o && o.open && /blur\(\d+px\)/.test(o.blur) && /rgba\(15, 17, 21, 0\.5\)/.test(o.bg) && (w === "jd" ? /Job description/.test(o.h) && o.ta.length > 20 : /Boolean/.test(o.h) && /"tender"/.test(o.ta)) && af.gone && af.focus === w, `NS7 "Or start over from" opens the ${lab} popup over a darkened and blurred window; Escape closes it and the focus returns`, { o, af }); } });
      await tryB("NS9 motion", async () => { const m = { ...(p.__anim || {}), ls: p.__shift };
        const { p: pr, e: er } = await nsPage(vp, { reduced: true }); await toGenerated(pr); const r = await pr.evaluate(() => { const x = document.querySelector("[data-s-kg]"); return x ? getComputedStyle(x).animationName : "missing"; }); await pr.close();
        say(m.n === "o01nn-fade" && m.d === "0.16s" && r === "none" && m.ls === 0 && e.length === 0 && er.length === 0, "NS9 motion as drawn: a value fades in over 160 ms with the app's ease, nothing moves under reduced motion, layout shift 0, 0 page errors", { m, r, e: e.slice(0, 2), er: er.slice(0, 2) }); });
    }
    await p.close();
    { const { p: pe, e: ee } = await nsPage(vp); await toEmpty(pe).catch(x => say(false, `NS6 set-up at ${W}`, String(x).split("\n")[0])); const c = await card(pe); await shot(pe, `ns-${W}-6-empty`);
      say(c && c.st === "empty" && /no search yet/.test(c.txt) && (await pe.locator("[data-s-sq]").count()) === 1 && !c.rows.some(r => r.v.length) && ee.length === 0, `NS6 at ${W}: a need with no job description opens on an empty search with the line the drawing shows`, c && { st: c.st, txt: c.txt.slice(0, 160) }); await pe.close(); }
  }
}
/* A1 to A5, B2 to B4, at 1440x900
   and 1280x800. Sample mode at APP_BASE; A4 in real mode at NS_REAL (the invented database; the route that reads a text is faked here). The route
   that reads a job description is always answered in the page. NS_OLD=<folder> serves the 80905e8 copies of screen-newneed.js and lane-newneed.css. ---- */
{
  const say = (ok, l, x) => { if (!ok) bad++; console.log((ok ? "OK  " : "BAD ") + l + (ok || x === undefined ? "" : " -> " + JSON.stringify(x).slice(0, 500))); };
  const tryR = async (name, fn) => { try { await fn(); } catch (e) { say(false, name, String(e).split("\n")[0].slice(0, 200)); } };
  const OLD2 = process.env.NS_OLD || "", OUT2 = process.env.NN_OUT2 || "", REAL2 = process.env.NS_REAL || "http://localhost:5201/app/ui/index.html";
  /* the drawing's own values (alts.html?a=1&s=3) */
  const DRAWN = { location: [{ value: "Belgium", from: "based in Brussels, 2 days a week on site" }], languages: [{ value: "French", level: null, from: "fluent in French and Dutch" }, { value: "Dutch", level: null, from: "fluent in French and Dutch" }],
    keywords: [{ concept: "", fr: ["appel d’offres"], nl: ["offerte"], en: ["tender", "bid"], from: "the title and the text" }, { concept: "", fr: ["marchés publics"], nl: ["overheidsopdrachten"], en: ["public procurement"], from: "" }],
    pastCompanies: [{ value: "Wexbridge Energy", from: "" }, { value: "Everholt Facility Services", from: "" }], currentCompanies: [], schools: [], fieldsOfStudy: [{ value: "Tavelund", from: "" }, { value: "Business", from: "" }, { value: "Law", from: "" }], years: { min: 3, max: 15, from: "at least 5 years" }, notes: [] };
  const DRAWN_TOP = { 1440: { xp: 331, tw: 411, ways: 498 }, 1280: { xp: 331, tw: 411, ways: 498 } }; 
  const pg2 = async (vp, o = {}) => { const p = await b.newPage({ viewport: vp }); p.setDefaultTimeout(4000); const e = [], asked = [];
    p.on("pageerror", x => e.push("PAGEERROR " + String(x.message).slice(0, 200)));
    if (OLD2) for (const [f, ty] of [["screen-newneed.js", "text/javascript"], ["lane-newneed.css", "text/css"]]) await p.route(`**/app/ui/${f}*`, r => r.fulfill({ status: 200, contentType: ty, path: path.join(OLD2, f) }));
    await p.route("**/api/v3/ai/read-need", r => { asked.push(JSON.parse(r.request().postData() || "{}")); const v = typeof o.answer === "function" ? o.answer(asked.length) : o.answer; r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ title: null, criteria: [], search: v === undefined ? DRAWN : v }) }); });
    await p.goto((o.base || APP_BASE) + "?view=o01-newneed&nostore=1&nopdl=1&chrome=0".replace(o.base ? "&nostore=1" : "", ""), { waitUntil: "load" }); await p.waitForTimeout(1000); return { p, e, asked }; };
  const nx = async p => { await p.click("[data-s-next]"); await p.waitForTimeout(450); };
  const viaRequest = async (p, read = true) => { const rq = await p.evaluate(() => window.O01X.crm.findIndex(x => !x.on)); await p.click(`.o01nn-rq[data-s-req="${rq}"]`); await p.waitForTimeout(300); await nx(p); if (read) { await p.click("[data-s-read]").catch(() => {}); await p.waitForTimeout(700); } await nx(p); await p.waitForTimeout(300); };
  const viaText = async p => { const c = await p.locator(".o01nn-cl[data-s-client]").count(); if (c) await p.click(".o01nn-cl[data-s-client] >> nth=0"); else await p.click("[data-s-pool]"); await p.waitForTimeout(300); await nx(p);
    if (await p.locator('[data-s-tab="paste"]').count()) { await p.click('[data-s-tab="paste"]'); await p.waitForTimeout(250); } await p.fill("[data-s-title]", "Invented tender lead"); await p.fill("[data-s-jd]", "Invented text. Tender lead based in Brussels, fluent in French and Dutch, at least 5 years in public procurement."); await p.waitForTimeout(300); await nx(p); await p.waitForTimeout(300); };
  const shot2 = async (p, n) => { if (OUT2) await p.screenshot({ path: path.join(OUT2, n + ".png") }); };
  const tops = p => p.evaluate(() => { const c = document.querySelector("[data-s-scard]"); if (!c) return null; const R = c.getBoundingClientRect().top, f = s => { const e = c.querySelector(s); return e ? Math.round(e.getBoundingClientRect().top - R) : null; }; return { xp: f(".o01nn-xp"), tw: f(".o01nn-tw"), ways: f(".o01nn-ways"), rows: [...c.querySelectorAll(".o01nn-sr")].map(r => Math.round(r.getBoundingClientRect().height)) }; });
  for (const vp of [{ width: 1440, height: 900 }, { width: 1280, height: 800 }]) { const W = vp.width;
    await tryR(`A1 at ${W}`, async () => { const { p } = await pg2(vp); await viaRequest(p); const t = await tops(p); await shot2(p, `a1-${W}`); const d = DRAWN_TOP[W];
      say(t && t.xp === d.xp && t.tw === d.tw && t.ways === d.ways, `A1 at ${W}: with the drawing's values the "More filters" line, the Moonshine text box and the ways stand where the drawing puts them (${d.xp}, ${d.tw}, ${d.ways})`, t); await p.close(); });
    await tryR(`A2 at ${W}`, async () => { const { p } = await pg2(vp); await viaRequest(p); const t0 = await tops(p); const g = p.locator('[data-s-kg="0"] [data-krn]');
      const o0 = await p.evaluate(() => getComputedStyle(document.querySelector('[data-s-kg="0"] .o01nn-kac')).opacity); await g.hover(); await p.waitForTimeout(250); const o1 = await p.evaluate(() => getComputedStyle(document.querySelector('[data-s-kg="0"] .o01nn-kac')).opacity); const t1 = await tops(p); await shot2(p, `a2-hover-${W}`);
      await p.mouse.move(5, 5); await p.waitForTimeout(250); await p.focus('[data-s-kg="0"] [data-kadd]'); await p.waitForTimeout(250); const o2 = await p.evaluate(() => getComputedStyle(document.querySelector('[data-s-kg="0"] .o01nn-kac')).opacity); const tf = await tops(p);
      await p.keyboard.press("Enter"); await p.waitForTimeout(200); await p.keyboard.type("aanbesteding"); await p.keyboard.press("Enter"); await p.waitForTimeout(300); const has = await p.evaluate(() => [...document.querySelectorAll('[data-s-kg="0"] [data-kw]')].some(x => /aanbesteding/.test(x.innerText))); const t2 = await tops(p);
      say(o0 === "0" && o1 === "1" && o2 === "1" && has && JSON.stringify(t0) === JSON.stringify(t1) && JSON.stringify(t0) === JSON.stringify(tf), `A2 at ${W}: the row's actions show on hover and on focus (no row moves when they show) and Add adds a term`, { o0, o1, o2, has, t0, t1, t2 }); await p.close(); });
    await tryR(`A3 at ${W}`, async () => { const { p, asked } = await pg2(vp, { answer: n => n === 1 ? null : DRAWN }); await viaRequest(p); const a = await p.evaluate(() => ({ st: (document.querySelector("[data-s-scard]") || {}).dataset?.sScard, line: (document.querySelector("[data-s-gline]") || {}).innerText || "", chips: document.querySelectorAll("[data-s-scard] .o01nn-sr .v > .chip").length, old: !!document.querySelector("[data-s-sdel]") })); await shot2(p, `a3-null-${W}`);
      await p.click("[data-s-reread]"); await p.waitForTimeout(700); const b2 = await p.evaluate(() => ({ line: !!document.querySelector("[data-s-gline]"), chips: document.querySelectorAll("[data-s-scard] .o01nn-sr .v > .chip").length }));
      say(a.st === "manual" && /Moonshine could not write the search from this text\. Add filters by hand, or read the text again\./.test(a.line) && /Read again/.test(a.line) && a.chips === 0 && !a.old && asked.length === 2 && !b2.line && b2.chips >= 3, `A3 at ${W}: search null with a text shows the new card, empty, with the grey line; Read again calls the route again and fills the card`, { a, b2, asked: asked.length }); await p.close(); });
    await tryR(`A4 at ${W}`, async () => { if (!REAL2) return say(false, `A4 at ${W}: real mode`, "NS_REAL not set"); const { p } = await pg2(vp, { base: REAL2 }); await viaText(p); await p.click("[data-s-reread]").catch(() => {}); await p.waitForTimeout(800);
      const before = await p.evaluate(() => [...document.querySelectorAll('[data-s-row="location"] .chip')].map(x => x.innerText.trim()).join("|")); await p.fill("[data-s-twq]", "also Luxembourg"); await p.press("[data-s-twq]", "Enter"); await p.waitForTimeout(700);
      const r = await p.evaluate(() => ({ real: window.O01X.real, err: (document.querySelector("[data-s-twe]") || {}).innerText || "", diff: !!document.querySelector("[data-s-twd]"), loc: [...document.querySelectorAll('[data-s-row="location"] .chip')].map(x => x.innerText.trim()).join("|") })); await shot2(p, `a4-real-${W}`);
      say(r.real === true && /cannot change the search from a sentence yet/.test(r.err) && !r.diff && r.loc === before && before.length > 0, `A4 at ${W}: real mode, the Moonshine text box with no server answer shows the quiet error line and changes no field`, { ...r, before }); await p.close(); });
    await tryR(`A5 at ${W}`, async () => { const { p } = await pg2(vp); await viaRequest(p); await p.click('[data-s-pop="jd"]'); await p.waitForTimeout(500); const t = await p.evaluate(() => [...document.querySelectorAll("[data-s-popov] .o01tabs .tab")].map(x => [x.innerText.trim(), Math.round(x.getBoundingClientRect().top)])); await shot2(p, `a5-popup-${W}`);
      say(t.length === 3 && new Set(t.map(x => x[1])).size === 1 && t.some(x => /From CRM/.test(x[0])), `A5 at ${W}: the Job description popup opened from the wizard has "From CRM", "Paste" and "Upload" on one line`, t); await p.close(); });
    await tryR(`B3 at ${W}`, async () => { const { p } = await pg2(vp); await viaRequest(p); await nx(p); await nx(p); const r = await p.evaluate(() => { const f = document.querySelector(".o01nn-rn .first .t small"); return { st: (document.querySelector("#view .scr .o01nn") || {}).dataset?.step, t: f ? f.innerText : null }; }); await shot2(p, `b3-schedule-${W}`);
      say(r.st === "schedule" && r.t === "Now, when the need is created" && !/\d\d:\d\d/.test(r.t), `B3 at ${W}: the Schedule step writes no first-run time beside Now`, r); await p.close(); });
    await tryR(`B2 at ${W}`, async () => { const { p } = await pg2(vp); await viaRequest(p); await nx(p); await nx(p); await nx(p); const w = await p.evaluate(() => ({ st: (document.querySelector("#view .scr .o01nn") || {}).dataset?.step, head: (document.querySelector(".o01nn-hd .pill, .o01nh .pill") || {}).innerText || "", card: !!document.querySelector("[data-s-notrun]") && !document.querySelector("[data-s-fsrun]") })); 
      await p.click('.o01nn-hero [data-go="o01-need"]'); await p.waitForTimeout(1300); const n = await p.evaluate(() => ({ head: (document.querySelector(".o01nh") || {}).innerText || "", searches: (document.querySelector('[data-s-tn="searches"]') || {}).innerText || "", srcRow: [...document.querySelectorAll(".o01nsrc")].map(x => x.innerText.trim()).join("|") })); await shot2(p, `b2-need-${W}`);
      say(w.st === "done" && /Open/.test(w.head) && w.card && !/\bDraft\b/.test(n.head) && n.searches === "1", `B2 at ${W}: "Create the need and run the search" ends on a need page that shows the search it started (Open in the wizard, since nothing runs before Run the search now; the card Not run yet, 1 search on the need, no Draft)`, { w, n: { ...n, head: n.head.slice(0, 120) } });
      say(/from the CRM/i.test(n.srcRow) && !/Made in Moonshine/.test(n.srcRow), `B4 at ${W}: a need made from a CRM request says it comes from the CRM, not "Made in Moonshine"`, n.srcRow); await p.close(); });
  }
}
console.log("ERRORS " + errs.length + (errs.length ? " " + JSON.stringify(errs.slice(0, 4)) : ""));
console.log("RESULT " + (bad ? bad + " steps BAD" : "all steps OK"));
clearTimeout(kill); await b.close(); process.exit(bad || errs.length ? 1 : 0);
