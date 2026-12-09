// APP_BASE sets the app address.
// node drive-sequences.mjs   Clicks through the Sequences drawing like a user; one line per step: OK or BAD plus what is on screen.
// BREAK=1 breaks one check on purpose.
import "./lib/env.mjs";
import path from "node:path";
const APP_BASE = process.env.APP_BASE || "http://localhost:5173/app/ui/index.html"; // v3 port: the app address
const pw = await import("playwright");
const { chromium } = pw.default || pw;
const kill = setTimeout(() => { console.log("HARD TIMEOUT"); process.exit(3); }, 110000);
const W = +(process.env.W || 1440), H = +(process.env.H || 800), BREAK = process.env.BREAK === "1";
const b = await chromium.launch({ headless: true });
const pg = await b.newPage({ viewport: { width: W, height: H } });
{ const __goto = pg.goto.bind(pg); pg.goto = async (u, o) => { const x = new globalThis.URL(u); x.searchParams.set("nostore", "1"); const r = await __goto(x.toString(), o); if (!globalThis.__shown) { globalThis.__shown = 1; console.log("ADDRESS " + x.toString() + " store-off=" + await pg.evaluate(() => !!(window.AppStore && window.AppStore.off))); } return r; }; } // v3 port: every address opened carries nostore=1
pg.setDefaultTimeout(5000);
/* DATA=head: the people of the committed data file (git show HEAD:public/app/_data/data.js), served in this browser only; the file on disk is never written */
if (process.env.DATA === "head") {
  const { execFileSync } = await import("node:child_process");
  const repo = path.resolve(path.dirname(new globalThis.URL(import.meta.url).pathname), "../..");
  const headData = execFileSync("git", ["-C", repo, "show", "HEAD:public/app/_data/data.js"], { maxBuffer: 64 << 20 });
  await pg.route("**/_data/data.js", r => r.fulfill({ status: 200, contentType: "application/javascript", body: headData }));
  console.log("DATA head: " + headData.length + " bytes from git show HEAD:public/app/_data/data.js");
}
const errs = [];
pg.on("pageerror", e => errs.push("PAGEERROR " + String(e).slice(0, 200)));
pg.on("console", m => { if (m.type() === "error") errs.push(m.text().slice(0, 200)); });
let bad = 0, n = 0;
const cnt = sel => pg.locator(sel).count();
const txt = sel => pg.locator(sel).first().innerText();
const vis = sel => pg.evaluate(q => [...document.querySelectorAll(q)].filter(r => !r.hidden && r.offsetParent).length, sel);
const answerWhy = async () => { await pg.waitForTimeout(350); if (!(await pg.$("[data-rs-pop]"))) return; await pg.click("[data-rs-pop] [data-rs-all] input, [data-rs-pop] [data-rs-ln='0'] input"); await pg.keyboard.type("Invented reason", { delay: 10 }); await pg.waitForTimeout(150); await pg.click("[data-rs-pop] .o01rs-dh b"); await pg.waitForTimeout(150); await pg.click("[data-rs-pop] [data-rs-ok]"); await pg.waitForTimeout(450); };
async function step(name, act, check) {
  n++;
  try { await act(); await pg.waitForTimeout(320); const r = await check(); const ok = r === true; if (!ok) bad++; console.log((ok ? "OK  " : "BAD ") + name + (ok ? "" : " -> " + JSON.stringify(r))); }
  catch (e) { bad++; console.log("BAD " + name + " -> " + String(e).slice(0, 160)); }
}
await pg.goto(APP_BASE + "?view=o01-sequences&chrome=0", { waitUntil: "load" });
await pg.waitForTimeout(900);
await step("the list shows 5 sequences in use, the numbers and the chart", async () => {}, async () => await cnt("[data-sq-row]") === (BREAK ? 7 : 5) && await cnt(".o01sq-k") === 4 && await cnt(".o01sq-svg rect") === 14 || { rows: await cnt("[data-sq-row]"), k: await cnt(".o01sq-k") });
await step("Drafts shows the one draft", () => pg.click('[data-sq-tf="draft"]'), async () => await cnt("[data-sq-row]") === 1 || await cnt("[data-sq-row]"));
await step("In use shows the 5 again", () => pg.click('[data-sq-tf="all"]'), async () => await cnt("[data-sq-row]") === 5 || await cnt("[data-sq-row]"));
await step("typing 'outlook' keeps one sequence", () => pg.fill("[data-sq-q]", "outlook"), async () => await vis("[data-sq-row]") === 1 || await vis("[data-sq-row]"));
await step("an empty search shows the 5 again", () => pg.fill("[data-sq-q]", ""), async () => await vis("[data-sq-row]") === 5 || await vis("[data-sq-row]"));
await step("a row opens the sequence beside the list, with its 4 steps and the stop", () => pg.click('[data-sq-row="s1"]'), async () => await cnt("aside.o01sq-pn") === 1 && await cnt("aside.o01sq-pn .o01sq-mini li") === 5 && await cnt('[data-sq-row="s1"].on') === 1 || { panel: await cnt("aside.o01sq-pn"), li: await cnt("aside.o01sq-pn .o01sq-mini li") });
await step("Escape closes the panel", () => pg.keyboard.press("Escape"), async () => await cnt("aside.o01sq-pn") === 0 || await cnt("aside.o01sq-pn"));
await step("expand opens the full page: 4 steps on a timeline, the waits and the stop", async () => { await pg.click('[data-sq-row="s1"]'); await pg.waitForTimeout(250); await pg.click("aside.o01sq-pn [data-sq-open] >> nth=0"); }, async () => await cnt(".o01sq-st") === 5 && await cnt(".o01sq-wp") === 3 && (await txt(".top")).includes("first touch") || { steps: await cnt(".o01sq-st"), waits: await cnt(".o01sq-wp") });
await step("Edit on step 2 opens its editor with the message and its variables", () => pg.click('.o01sq-st >> nth=1 >> [data-sq-step="1"] >> nth=0'), async () => await cnt(".o01sq-ed") === 1 && (await txt(".o01sq-si.on")).includes("Step 2") && await cnt(".o01sq-tx .o01sq-var") >= 3 || { ed: await cnt(".o01sq-ed"), vars: await cnt(".o01sq-tx .o01sq-var") });
await step("plus makes the wait 4 days, in the editor and in the list of steps", () => pg.click('[data-sq-d="1"]'), async () => (await txt("[data-sq-days]")) === "4 days" && (await txt(".o01sq-slw")).includes("4 days") || { d: await txt("[data-sq-days]") });
const v0 = await cnt(".o01sq-tx .o01sq-var");
await step("Insert Current company puts the variable in the text", () => pg.click('[data-sq-var="company"]'), async () => await cnt(".o01sq-tx .o01sq-var") === v0 + 1 && await cnt('.o01sq-tx [data-v="company"]') === 1 || { before: v0, after: await cnt(".o01sq-tx .o01sq-var") });
await step("typing in the text moves the character count", async () => { const c0 = await txt("[data-sq-cnt] b"); await pg.click(".o01sq-tx"); await pg.keyboard.press("End"); await pg.keyboard.type(" Thank you."); globalThis.c0 = c0; }, async () => +(await txt("[data-sq-cnt] b")) > +globalThis.c0 || { before: globalThis.c0, after: await txt("[data-sq-cnt] b") });
await step("channel InMail adds a subject line", () => pg.click('[data-sq-ch="inm"]'), async () => await cnt("[data-sq-subj]") === 1 && (await txt(".o01sq-chs button.on")).includes("InMail") || await cnt("[data-sq-subj]"));
await step("back to LinkedIn message, the subject goes", () => pg.click('[data-sq-ch="msg"]'), async () => await cnt("[data-sq-subj]") === 0 || await cnt("[data-sq-subj]"));
await step("Preview shows the message for a real person with the dry-run line", () => pg.click(".o01sq-ed > footer [data-sq-prev]"), async () => { const d = await txt(".o01sq-pv .o01sq-dry"); return (await cnt(".o01sq-pv") === 1 && /^Not sent: dry run\. Would go from your LinkedIn at \d\d:\d\d$/.test(d.trim()) && await cnt('.o01sq-pv .o01sq-bub .o01sq-fv') >= 3) || { sheet: await cnt(".o01sq-pv"), dry: d }; });
const who1 = await txt(".o01sq-who b").catch(() => "");
await step("the next person changes the person and the filled first name", () => pg.click('[data-sq-who="1"]'), async () => { const w = await txt(".o01sq-who b"); return (w !== who1 && (await txt(".o01sq-bub .o01sq-fv")) === w.split(" ")[0]) || { before: who1, after: w }; });
await step("Looks right closes the preview and marks step 2 checked", () => pg.click("[data-sq-okpv]"), async () => await cnt(".o01sq-pv") === 0 && await cnt(".o01sq-si.on.ok") === 1 || { sheet: await cnt(".o01sq-pv"), ok: await cnt(".o01sq-si.on.ok") });
await step("All steps returns to the timeline, the People tab lists 10 people", async () => { await pg.click("[data-sq-back]"); await pg.waitForTimeout(250); await pg.click('[data-sq-tab="people"]'); }, async () => await cnt("[data-sq-pp]") === 10 || await cnt("[data-sq-pp]"));
await step("filter Waiting keeps the 2 waiting for acceptance", () => pg.click('[data-sq-flt="wait"]'), async () => await cnt("[data-sq-pp]") === 2 || await cnt("[data-sq-pp]"));
await step("a person opens beside the table with their steps in this sequence", async () => { await pg.click('[data-sq-flt="all"]'); await pg.waitForTimeout(250);
  /* the person is picked at run time: the first row not stopped already, so its Stop button is enabled whatever the data */
  globalThis.ppi = await pg.evaluate(() => { const r = [...document.querySelectorAll("[data-sq-pp]")].find(x => !/stopped/i.test(x.innerText)); return r ? r.dataset.sqPp : null; });
  await pg.click(`[data-sq-pp="${globalThis.ppi}"]`); }, async () => await cnt("aside.o01sq-pn") === 1 && await cnt("aside.o01sq-pn .o01sq-mini li") === 4 && (await txt("aside.o01sq-pn")).includes("dry run") || { panel: await cnt("aside.o01sq-pn") });
await step("Stop for this person changes the status of the row", () => pg.click(`[data-sq-stopp="${globalThis.ppi}"]:not([disabled])`), async () => (await txt("[data-sq-pp].on")).includes("Stopped by you") || await txt("[data-sq-pp].on"));
await step("key N opens New sequence with 6 ready sequences, the first one explained", async () => { await pg.keyboard.press("Escape"); await pg.waitForTimeout(200); await pg.keyboard.press("n"); }, async () => await cnt(".o01sq-nw") === 1 && await cnt(".o01sq-rc2") === 6 && await cnt(".o01sq-dt .o01sq-mini li") === 4 || { sheet: await cnt(".o01sq-nw"), cards: await cnt(".o01sq-rc2") });
await step("a click on Open to work shows its 2 steps and their messages", () => pg.click('[data-sq-pick="r3"]'), async () => (await txt(".o01sq-dtt")) === "Open to work" && await cnt(".o01sq-dt .o01sq-mini li") === 2 && await cnt(".o01sq-rc2.on") === 1 || { t: await txt(".o01sq-dtt"), li: await cnt(".o01sq-dt .o01sq-mini li") });
await step("Start blank asks a name, a need and the first channel", () => pg.click('[data-sq-way="blank"]'), async () => await cnt("[data-sq-bname]") === 1 && await cnt("[data-sq-bch]") === 4 || await cnt("[data-sq-bname]"));
await step("Use this sequence makes a draft with the guide: 0 of 2 steps checked", async () => { await pg.click('[data-sq-way="ready"]'); await pg.waitForTimeout(200); await pg.click('[data-sq-pick="r3"]'); await pg.waitForTimeout(200); await pg.click("[data-sq-use]"); }, async () => await cnt(".o01sq-guide") === 1 && (await txt(".o01sq-gp.now")).includes("0 of 2 checked") && await cnt(".o01sq-st:not(.end)") === 2 && (await txt(".o01sq-hd")).includes("Draft") || { guide: await cnt(".o01sq-guide"), steps: await cnt(".o01sq-st:not(.end)") });
await step("Check step 1 opens step 1; Mark as checked moves to step 2", async () => { await pg.click(".o01sq-guide [data-sq-step]"); await pg.waitForTimeout(250); await pg.click("[data-sq-ok]"); }, async () => (await txt(".o01sq-si.on")).includes("Step 2") && await cnt(".o01sq-si.ok") === 1 || await txt(".o01sq-si.on"));
await step("the last check returns to the guide, now on Add people", () => pg.click("[data-sq-ok]"), async () => (await txt(".o01sq-guide")).includes("2 of 2 checked") && await cnt(".o01sq-guide [data-sq-addp]") === 1 || await txt(".o01sq-guide"));
await step("Add people lists the people of the need, 8 ticked, the replied ones left out", () => pg.click(".o01sq-guide [data-sq-addp]"), async () => await cnt(".o01sq-as") === 1 && (await txt("[data-sq-addn]")) === "8" && await cnt("[data-sq-addt]") === 10 || { sheet: await cnt(".o01sq-as"), n: await txt("[data-sq-addn]") });
await step("unticking one person makes the start button say 7", () => pg.click("[data-sq-addt] >> nth=0"), async () => (await txt("[data-sq-addn2]")) === "7" || await txt("[data-sq-addn2]"));
await step("Start puts 7 people in, running, nothing sent", async () => { await pg.click("[data-sq-addok]"); await answerWhy(); }, async () => await cnt("[data-sq-pp]") === 7 && (await txt(".o01sq-hd")).includes("Running") && (await txt(".toast, #toast, body")).includes("Not sent: dry run") || { rows: await cnt("[data-sq-pp]") });
await step("the crumb Sequences returns to the list, now 6 in use", () => pg.click('.top [data-sq-list]'), async () => await cnt("[data-sq-row]") === 6 || await cnt("[data-sq-row]"));
console.log("STEPS " + n);
/* clock-times rounds 1 and 2: a planned send time agrees with the sending window the screen states (weekdays, 09:00 to 17:00). */
{ const name = "CT-sequences the Sequences screen and a sequence: every planned send time (next at, Today or Tomorrow HH:MM, goes from) is inside 09:00 to 17:00 and one of today is not before the page clock, at 05:30, 11:00 and 17:30"; let fail = null; n++;
  try { for (const [hh, mm] of [[5, 30], [11, 0], [17, 30]]) { const p5 = await b.newPage({ viewport: { width: 1440, height: 900 } }); p5.setDefaultTimeout(5000); const pe = []; p5.on("pageerror", e => pe.push(String(e).slice(0, 160)));
      const c0 = new Date(); c0.setHours(hh, mm, 0, 0); await p5.clock.setFixedTime(c0); const now = hh * 60 + mm, seen = [];
      const go5 = async q => { await p5.goto(APP_BASE + "?" + q + "&chrome=0&nostore=1&nopdl=1", { waitUntil: "load" }); await p5.waitForTimeout(900); };
      const grab = async w => { const t = await p5.evaluate(() => document.body.textContent + " " + [...document.querySelectorAll("[data-tip],[title]")].map(e => (e.getAttribute("data-tip") || "") + " " + (e.getAttribute("title") || "")).join(" "));
        for (const m of t.matchAll(/(?:would go from [^.<"]{0,60}? at|goes (?<g>today|tomorrow) from|next at|\b(?<d>today|tomorrow))\s+(?<h>\d{1,2}):(?<mi>\d{2})(?<tm> tomorrow)?/gi)) { const G = m.groups, v = +G.h * 60 + +G.mi, tmw = /tomorrow/i.test((G.g || "") + (G.d || "") + (G.tm || ""));
          seen.push({ w, t: m[0].slice(-36), bad: v < 9 * 60 || v > 17 * 60 || (!tmw && v < now) }); } };
      await go5("view=o01-sequences"); await grab("list"); await p5.click('[data-sq-row="s1"]'); await p5.waitForTimeout(600); await grab("s1");
      const late = seen.filter(x => x.bad); await p5.close();
      if (!seen.length || late.length || pe.length) { fail = { clock: hh + ":" + String(mm).padStart(2, "0"), late: late.slice(0, 4), n: seen.length, first: seen.slice(0, 3), pe: pe.slice(0, 2) }; break; } } }
  catch (e) { fail = String(e).slice(0, 160); }
  if (fail) bad++; console.log((fail ? "BAD " : "OK  ") + name + (fail ? " -> " + JSON.stringify(fail) : "")); }
console.log("ERRORS " + errs.length + (errs.length ? " " + JSON.stringify(errs.slice(0, 4)) : ""));
console.log("RESULT " + (bad ? bad + " steps BAD" : "all steps OK") + ", " + errs.length + " console errors");
clearTimeout(kill); await b.close(); process.exit(bad || errs.length ? 1 : 0);
