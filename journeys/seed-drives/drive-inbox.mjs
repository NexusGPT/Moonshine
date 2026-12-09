// 5 Dec, the thread rule: the tabs and the folded photo list are gone. The four filters, the threads of a person, Read beside and New thread are checked in drive-inbox-threads.mjs.
// node drive-inbox.mjs   Clicks through the Inbox like a recruiter and prints one line per step: OK or BAD plus what is on screen.
// What it holds: the list by person; ONE thread open, messages only, each one signed (writer, to whom,
// channel, time); me, a colleague and the person told apart; the need and its score beside the name; the profile beside the conversation on a
// click on the name; Moonshine's draft pulled INTO the reply box; a send that stays a dry run.
// APP_BASE sets the app address. OLD=1 serves the Inbox files of before this change (OLDDIR) to see the steps go red.
import "./lib/env.mjs";
import path from "node:path";
const APP_BASE = process.env.APP_BASE || "http://localhost:5173/app/ui/index.html";
const OLDDIR = process.env.OLDDIR || "";
const pw = await import("playwright");
const { chromium } = pw.default || pw;
const kill = setTimeout(() => { console.log("HARD TIMEOUT"); process.exit(3); }, 110000);
const b = await chromium.launch({ headless: true });
const pg = await b.newPage({ viewport: { width: 1440, height: 800 } });
if (process.env.OLD) for (const f of ["screen-inbox.js", "lane-inbox.css"]) await pg.route(`**/app/ui/${f}*`, r => r.fulfill({ status: 200, contentType: f.endsWith(".js") ? "text/javascript" : "text/css", path: path.join(OLDDIR, f) }));
{ const __goto = pg.goto.bind(pg); pg.goto = async (u, o) => { const x = new globalThis.URL(u); x.searchParams.set("nostore", "1"); x.searchParams.set("nopdl", "1"); const r = await __goto(x.toString(), o); if (!globalThis.__shown) { globalThis.__shown = 1; console.log("ADDRESS " + x.toString() + " store-off=" + await pg.evaluate(() => !!(window.AppStore && window.AppStore.off))); } return r; }; } // every address opened carries nostore=1
pg.setDefaultTimeout(5000);
const errs = [];
pg.on("pageerror", e => errs.push("PAGEERROR " + String(e).slice(0, 200)));
pg.on("console", m => { if (m.type() === "error") errs.push(m.text().slice(0, 200)); });
let bad = 0;
const scr = () => pg.evaluate(() => (document.querySelector("#view .scr") || {}).className || "none");
const cnt = sel => pg.locator(sel).count();
const vis = sel => pg.evaluate(q => [...document.querySelectorAll(q)].filter(e => !e.hidden && e.offsetParent).length, sel);
const txt = sel => pg.locator(sel).first().innerText().catch(() => "");
const ROWS = ".o01ib-lw .o01ib-r[data-s-th]";
const tabN = id => pg.locator(".o01ib-lc").getAttribute("data-n-" + (id === "team" ? "col" : id)).then(Number); /* threads waiting on me (me) or on a colleague (team), read from the list */
const name = () => txt(".o01ib-ch .tt b");
async function step(label, act, check) {
  try { await act(); await pg.waitForTimeout(350); const r = await check(); const ok = r === true; if (!ok) bad++; console.log((ok ? "OK  " : "BAD ") + label + (ok ? "" : " -> " + JSON.stringify(r))); }
  catch (e) { bad++; console.log("BAD " + label + " -> " + String(e).slice(0, 160)); }
}
const DRY = "Not sent: dry run. No LinkedIn account is connected."; /* sample mode has no connected account: the line says what the top bar says */
await pg.goto(APP_BASE + "?view=o01-home&chrome=0", { waitUntil: "load" });
await pg.waitForTimeout(900);
await step("the side menu Inbox opens the Inbox", () => pg.click('.side .nav a[data-go="o01-inbox"]'), async () => (await scr()).includes("v-o01-inbox") || await scr());

/* ---- the desk at rest ---- */
await step("the desk: 10 people in the list, one conversation open, the profile closed, no row of figures", async () => {}, async () => await cnt(ROWS) === 10 && await cnt(".o01ib-cv") === 1 && await cnt(".o01ib-pp") === 0 && await cnt(".o01ib-k") === 0 && await cnt(".o01k") === 0 || { rows: await cnt(ROWS), cv: await cnt(".o01ib-cv"), pp: await cnt(".o01ib-pp"), figures: await cnt(".o01ib-k") + await cnt(".o01k") });
await step("it opens on the first person who waits on me", async () => {}, async () => { const on = await pg.locator(ROWS + ".on").getAttribute("data-s-th").catch(() => null), first = await pg.locator(ROWS).first().getAttribute("data-s-th"); return (on && on === first) || { on, first }; });
await step("Find a person filters as one types", () => pg.fill("[data-s-find]", "february"), async () => await vis(ROWS) === 1 || await vis(ROWS));
await step("an empty search shows the 10 again", () => pg.fill("[data-s-find]", ""), async () => await vis(ROWS) === 10 || await vis(ROWS));

/* ---- the conversation: messages only, each one signed ---- */
await step("every letter is signed: writer, to whom, channel, time", async () => {}, async () => { const r = await pg.evaluate(() => [...document.querySelectorAll(".o01ib-st .o01ib-m")].map(m => { const g = s => ((m.querySelector(s) || {}).textContent || "").trim(); return [g("header b"), g("header .to"), g("header .via"), g("header .o01ib-tm")]; })); return (r.length >= 2 && r.every(x => x.every(Boolean)) && r.every(x => x[1].startsWith("to "))) || r; });
await step("the stream holds letters and day lines only", async () => {}, async () => { const k = await pg.evaluate(() => [...document.querySelector(".o01ib-st").children].filter(e => !e.matches(".o01ib-m,.o01ib-day")).map(e => e.className)); return k.length === 0 || k; });
await step("me and the person are told apart (a colleague's letters live in the colleague's own thread)", async () => {}, async () => { const r = await pg.evaluate(() => { const bg = s => { const e = document.querySelector(s); return e ? getComputedStyle(e).backgroundColor : null; }; return { me: document.querySelectorAll(".o01ib-m.w-me").length, col: document.querySelectorAll(".o01ib-m.w-col").length, them: document.querySelectorAll(".o01ib-m.w-them").length, meBg: bg(".o01ib-wa.w-me"), colBg: bg(".o01ib-wa.w-col") }; }); return (r.me >= 1 && r.col === 0 && r.them >= 1 && !!r.meBg) || r; });
await step("beside the name: the need with its score; under it, who must answer and since when", async () => {}, async () => { const chip = (await txt(".o01ib-nc")).replace(/\s+/g, " ").trim(), st = await txt(".o01ib-sl2"); return (/\S+ \d{1,3}$/.test(chip) && /^Waiting on you since \d\d:\d\d today\./.test(st)) || { chip, st }; });

/* ---- the profile beside the conversation ---- */
const n0 = await name();
await step("a click on the name opens the profile beside the conversation", () => pg.click(".o01ib-who"), async () => await cnt(".o01ib-pp") === 1 && await cnt(".o01ib-cv") === 1 || { pp: await cnt(".o01ib-pp"), rail: await cnt(".o01ib-r.rl"), chip: await cnt(".o01ib-nc") });
await step("the profile shows the need with its score, the 5 criteria and the facts", async () => {}, async () => await cnt(".o01ib-pp .o01ib-nd .ring") === 1 && await cnt(".o01ib-pp .o01ib-cr") === 5 && await cnt(".o01ib-pp .o01ib-fx") >= 4 && (await txt(".o01ib-pp .o01ib-ph")) === "In 1 need" || { ring: await cnt(".o01ib-pp .o01ib-nd .ring"), crit: await cnt(".o01ib-pp .o01ib-cr"), facts: await cnt(".o01ib-pp .o01ib-fx"), head: await txt(".o01ib-pp .o01ib-ph") });
await step("no fit to a need sits inside the conversation", async () => {}, async () => await cnt(".o01ib-st .ring") === 0 && await cnt(".o01ib-st .o01ib-cr") === 0 && await cnt(".o01ib-st .o01ib-fit") === 0 || "a fit block is in the stream");
await step("Escape closes the profile and the list comes back", () => pg.keyboard.press("Escape"), async () => await cnt(".o01ib-pp") === 0 && await cnt(".o01ib-lc.rl") === 0 && await cnt(ROWS) === 10 && await cnt(".o01ib-cv") === 1 || { pp: await cnt(".o01ib-pp"), rows: await cnt(ROWS) });

/* ---- the reply box ---- */
await step("back on the first person", () => pg.click(ROWS + " >> nth=0"), async () => (await name()) === n0 || await name());
await step("no draft card sits above the reply box; the Draft button is in it", async () => {}, async () => await cnt(".o01ib-of") === 0 && await cnt(".o01ib-cp [data-s-draft]") === 1 && (await pg.locator("[data-s-text]").inputValue()) === "" || { card: await cnt(".o01ib-of"), btn: await cnt(".o01ib-cp [data-s-draft]") });
await step("Draft puts Moonshine's draft in the box with its reasons and the dry-run line", () => pg.click(".o01ib-cp [data-s-draft]"), async () => { const v = await pg.locator("[data-s-text]").inputValue(); return (v.length > 60 && (await txt(".o01ib-dry")) === DRY && await cnt(".o01ib-cp.on .o01ib-wy") === 2) || { len: v.length, dry: await txt(".o01ib-dry"), why: await cnt(".o01ib-cp.on .o01ib-wy") }; });
await step("Discard empties the box; key U brings the draft back", async () => { await pg.click("[data-s-undraft]"); await pg.waitForTimeout(200); await pg.keyboard.press("u"); }, async () => { const v = await pg.locator("[data-s-text]").inputValue(); return (v.length > 60 && await cnt(".o01ib-cp.on") === 1) || { len: v.length }; });
const w0 = await tabN("me");
await step("Send keeps the message as a dry-run letter; nothing leaves and the person still waits", () => pg.click("[data-s-send]"), async () => await cnt(".o01ib-m.dry") === 1 && (await txt(".o01ib-m.dry .o01ib-dl")) === DRY && await cnt(".o01ib-cp.on") === 0 && await tabN("me") === w0 || { dry: await cnt(".o01ib-m.dry"), label: await txt(".o01ib-m.dry .o01ib-dl"), me: await tabN("me") });
await step("the line of the list now starts with You:", async () => {}, async () => /(^|\n)You:/.test(await txt(ROWS + ".on .l2")) || await txt(ROWS + ".on .l2"));
await step("the state line says the last reply is a dry run", async () => {}, async () => /dry run: nothing was sent/.test(await txt(".o01ib-sl2")) || await txt(".o01ib-sl2"));
const sel = () => pg.locator(ROWS + ".on").getAttribute("data-s-th").catch(() => null), s0 = await sel();
await step("key J opens the next thread", () => pg.keyboard.press("j"), async () => { const s = await sel(); return (s && s !== s0 && await cnt(".o01ib-m.dry") === 0) || s; });
await pg.click(ROWS + " >> nth=0"); await pg.waitForTimeout(350); /* back on my own waiting thread: a colleague's thread is read-only */
const w1 = await tabN("me"), n2 = await sel();
await step("Done (E) takes it off On me and opens another one", () => pg.keyboard.press("e"), async () => { const n = await sel(); return (await tabN("me") === w1 - 1 && n !== n2) || { me: await tabN("me"), was: w1, n }; });

/* ---- who in the team follows it ---- */
const t0 = await tabN("team"), m0 = await tabN("me");
await step("Hand over lists the team", () => pg.click("[data-s-hmenu]"), async () => await cnt(".o01ib-hm [data-s-hand]") >= 2 || await cnt(".o01ib-hm [data-s-hand]"));
await step("handing it to a colleague moves it to Waiting on the team; I can read, the colleague answers", () => pg.click('.o01ib-hm [data-s-hand="1"]'), async () => await tabN("team") === t0 + 1 && await tabN("me") === m0 - 1 && await cnt(".o01ib-cp.ro") === 1 && await cnt("[data-s-text]") === 0 && /^Waiting on \S+ since/.test(await txt(".o01ib-sl2")) || { team: await tabN("team"), me: await tabN("me"), ro: await cnt(".o01ib-cp.ro"), st: await txt(".o01ib-sl2") });

/* ---- a new person: the fit lives in the profile ---- */
await step("an application opens with its CV; beside the name: no need on this thread, and how many needs the person is in", () => pg.click('.o01ib-lw [data-s-th="fahd"]'), async () => { const chip = (await txt(".o01ib-nc.no")).replace(/\s+/g, " ").trim(); return (/^No need on this thread in \d needs?$/.test(chip) && await cnt(".o01ib-st .o01ib-fl") === 1 && /through the website form/.test(await txt(".o01ib-sl2"))) || { chip, file: await cnt(".o01ib-st .o01ib-fl"), st: await txt(".o01ib-sl2") }; });
await step("the chip opens the profile: the needs of the person as People lists them, and Add to a need", () => pg.click(".o01ib-nc"), async () => await cnt(".o01ib-pp .o01ib-ar") >= 1 && await cnt(".o01ib-pp .o01ib-fa [data-s-add]") === 1 || { needs: await cnt(".o01ib-pp .o01ib-ar"), add: await cnt(".o01ib-pp .o01ib-fa [data-s-add]") });
await step("Add to a need opens the window with 5 needs, the proposed one picked", () => pg.click(".o01ib-pp .o01ib-fa [data-s-add]"), async () => await cnt(".o01ib-so") === 5 && await cnt(".o01ib-so.on") === 1 && !(await pg.locator("[data-s-addok]").isDisabled()) || { opts: await cnt(".o01ib-so"), on: await cnt(".o01ib-so.on") });
await step("another need can be picked", () => pg.click(".o01ib-so >> nth=1"), async () => (await pg.locator(".o01ib-so >> nth=1").getAttribute("class")).includes("on") && await cnt(".o01ib-so.on") === 1 || "second need not picked");
const pick = await txt(".o01ib-so.on .t b");
await step("Add puts the person in that need: the profile and, once it is closed, the chip follow", () => pg.click("[data-s-addok]"), async () => { const ok1 = await cnt(".o01sheet") === 0 && /^In \d needs?$/.test(await txt(".o01ib-pp .o01ib-ph")) && (await txt(".o01ib-pp .o01ib-nh .t b")) === pick; await pg.click(".o01ib-pp header [data-s-prof]"); await pg.waitForTimeout(300); const chip = await txt(".o01ib-nc"); return (ok1 && chip.includes(pick)) || { ok1, chip, pick }; });
await step("Open the full profile opens the full profile", async () => { await pg.click(".o01ib-who"); await pg.waitForTimeout(300); await pg.click(".o01ib-pp footer [data-peek]"); }, async () => await cnt("#peek.open") === 1 || await cnt("#peek.open"));
await pg.keyboard.press("Escape"); await pg.waitForTimeout(250);
await step("Escape closes the profile", () => pg.keyboard.press("Escape"), async () => await cnt(".o01ib-pp") === 0 && await cnt(".o01ib-cv") === 1 || { pp: await cnt(".o01ib-pp"), cv: await cnt(".o01ib-cv") });
await step("Escape again closes the conversation: the reading zone says how many people wait on me", () => pg.keyboard.press("Escape"), async () => await cnt(".o01ib-cv") === 0 && await cnt(".o01ib-rs") === 1 && /wait(s)? on you/.test(await txt(".o01ib-rs h2")) && await cnt(ROWS) === 10 || { cv: await cnt(".o01ib-cv"), rs: await cnt(".o01ib-rs"), h: await txt(".o01ib-rs h2") });

/* ---- nobody waits ---- */
await step("state empty: nobody waits on you, no invented figure", async () => { await pg.goto(APP_BASE + "?view=o01-inbox&state=empty&chrome=0"); await pg.waitForTimeout(700); }, async () => await cnt(".o01ib-rs") === 1 && (await txt(".o01ib-rs h2")) === "Nobody waits on you" && await tabN("me") === 0 && await cnt(".o01ib-emk") === 0 && await cnt(".o01ib-nx") === 0 || { rs: await cnt(".o01ib-rs"), h: await txt(".o01ib-rs h2"), me: await tabN("me") });
await step("See every thread brings every person back in the list", () => pg.click('.o01ib-rs [data-s-turn="all"]'), async () => await cnt(".o01ib-lw .o01ib-pg, " + ROWS) >= 10 || { lines: await cnt(".o01ib-lw .o01ib-pg, " + ROWS) });
/* With the clock frozen at 05:30, then at 17:30,
   a past time of today is never later than the clock and a planned send time is always later (the old fixed "07:00", "09:58", "15:42" fail one of the two). */
{ const name = "CT-inbox the Inbox: no time of today (a bare HH:MM in the list, 'since HH:MM today') is later than the page clock, and its age agrees with it within one unit, at 05:30 and at 17:30"; let fail = null;
  try { for (const hh of [5, 17]) { const p5 = await b.newPage({ viewport: { width: 1440, height: 900 } }); p5.setDefaultTimeout(5000); const pe = []; p5.on("pageerror", e => pe.push(String(e).slice(0, 160)));
      const c0 = new Date(); c0.setHours(hh, 30, 0, 0); await p5.clock.setFixedTime(c0); const now = hh * 60 + 30, seen = [];
      const go5 = async q => { await p5.goto(APP_BASE + "?" + q + "&chrome=0&nostore=1&nopdl=1", { waitUntil: "load" }); await p5.waitForTimeout(900); };
      const grab = async w => { const t = await p5.evaluate(() => document.body.textContent + " " + [...document.querySelectorAll("[data-tip],[title]")].map(e => (e.getAttribute("data-tip") || "") + " " + (e.getAttribute("title") || "")).join(" "));
        for (const [re, k] of [[/\b(?:today,?\s+(?:at\s+)?|signed out at\s+|checked\s+|since\s+)(\d{1,2}):(\d{2})/gi, "past"], [/\b(?:would go from [^.<"]{0,60}? at|would start [^.<"]{0,80}? at|goes today from|goes from|next at|to you at)\s+(\d{1,2}):(\d{2})/gi, "plan"]]) for (const m of t.matchAll(re)) { const v = +m[1] * 60 + +m[2]; seen.push({ w, k, t: m[0].slice(-36), bad: k === "past" ? v > now : v <= now }); } };
      await go5("view=o01-inbox"); await grab("inbox"); for (const [s, a] of await p5.$$eval(".l1 > .o01ib-tm", L => L.map(e => { const r = e.closest("[data-s-sel],[data-ib-sel],button,a,li,div.o01ib-it"); return [e.textContent.trim(), ((r && r.querySelector(".o01ib-tp")) || {}).textContent || ""]; }))) { const m = /^(\d{1,2}):(\d{2})$/.exec(s); if (m) { const v = +m[1] * 60 + +m[2], d = now - v, g = /·\s*(\d+) (h|min)\b/.exec(a), off = !g ? 99 : g[2] === "h" ? Math.abs(Math.floor(d / 60) - +g[1]) : Math.abs(d - +g[1]); seen.push({ w: "list", k: "past", t: s + " / " + a.replace(/\s+/g, " ").slice(-12), bad: v > now || off > 1 }); } } 
      const late = seen.filter(x => x.bad); await p5.close();
      if (!(seen.filter(x => x.k === "past").length >= 6) || late.length || pe.length) { fail = { clock: hh + ":30", late: late.slice(0, 4), n: seen.length, first: seen.slice(0, 3), pe: pe.slice(0, 2) }; break; } } }
  catch (e) { fail = String(e).slice(0, 160); }
  if (fail) bad++; console.log((fail ? "BAD " : "OK  ") + name + (fail ? " -> " + JSON.stringify(fail) : "")); }
console.log("ERRORS " + errs.length + (errs.length ? " " + JSON.stringify(errs.slice(0, 4)) : ""));
console.log("RESULT " + (bad ? bad + " steps BAD" : "all steps OK"));
clearTimeout(kill); await b.close(); process.exit(bad || errs.length ? 1 : 0);
