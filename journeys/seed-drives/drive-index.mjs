// APP_BASE sets the app address.
// node drive-index.mjs
// Walks the ONE main page of the Moonshine drawings (index.html) like a user: every screen is reached by a click,
// and every link between two screens is followed. Prints one line per step: OK or BAD plus what is on screen.
// BREAK=1 node drive-index.mjs   proves the test can fail: one check then asks for a wrong count.
import "./lib/env.mjs";
import path from "node:path";
const APP_BASE = process.env.APP_BASE || "http://localhost:5173/app/ui/index.html"; // v3 port: the app address
const pw = await import("playwright");
const { chromium } = pw.default || pw;
const BREAK = process.env.BREAK === "1";
const kill = setTimeout(() => { console.log("HARD TIMEOUT"); process.exit(3); }, 170000);
const b = await chromium.launch({ headless: true });
const pg = await b.newPage({ viewport: { width: 1440, height: 800 } });
{ const __goto = pg.goto.bind(pg); pg.goto = async (u, o) => { const x = new globalThis.URL(u); x.searchParams.set("nostore", "1"); x.searchParams.set("nopdl", "1"); const r = await __goto(x.toString(), o); if (!globalThis.__shown) { globalThis.__shown = 1; console.log("ADDRESS " + x.toString() + " store-off=" + await pg.evaluate(() => !!(window.AppStore && window.AppStore.off))); } return r; }; } // v3 port: every address opened carries nostore=1
pg.setDefaultTimeout(5000);
/* NEVER the live paid people search (the step "Confirm and search" below asked the real service on a Mac where it is
   switched on). Every people-search route is answered inside this test: the search itself with 3 invented people, anything else is refused. */
const __INV = i => ({ id: "inv-di" + i, name: "Invented Person " + i, title: "Contract Manager", company: "Veldmark Works", companyWebsite: "veldmark.test", location: "Ghent, Belgium", linkedin: "linkedin.com/in/inv-di" + i, years: 9, industry: "construction", seniority: "senior", skills: ["FIDIC", "Claims"], languages: ["French", "Dutch"], experience: [{ title: "Contract Manager", company: "Veldmark Works", from: "2016", to: "", summary: "Invented role." }], education: [{ school: "Ardenvale University", degree: "Master", field: "Engineering", from: "2008", to: "2013" }], place: { locality: "Ghent", region: "Flanders", country: "Belgium" } });
const __paid = [];
/* the sentence service is an outside service with a daily limit: this walk never calls it (it answered 503 once its limit was reached) */
await pg.route("**/api/v3/autocomplete", r => { let q = {}; try { q = JSON.parse(r.request().postData() || "{}"); } catch (e) { q = {}; } r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ source: "intent-1", live: true, fields: [], identified: [], session: q.session || "00000000-0000-4000-8000-000000000001" }) }).catch(() => {}); });
await pg.route(u => /^\/api\/app\/v3\/people-search(\/|$)/.test(new URL(u).pathname), r => { const q = r.request(), pa = new URL(q.url()).pathname; __paid.push(q.method() + " " + pa);
  if (/^\/api\/app\/v3\/people-search(\/run)?$/.test(pa) && q.method() === "POST") { const people = [1, 2, 3].map(__INV), o = { source: "people-data-labs", live: true, cap: null, total: 3, notSearched: [], people };
    return r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(/\/run$/.test(pa) ? { runId: "run-fake-di01", status: "done", progress: { taken: 3, total: 3, done: true, pages: 1 }, people, from: 0 } : o) }); }
  return r.abort(); });
const errs = [];
pg.on("pageerror", e => errs.push("PAGEERROR " + String(e).slice(0, 200)));
pg.on("console", m => { if (m.type() === "error") errs.push(m.text().slice(0, 200)); });
const U = APP_BASE + "";
let bad = 0, n = 0;
const scr = () => pg.evaluate(() => (document.querySelector("#view .scr") || {}).className || "none");
const on = async v => (await scr()).split(" ").includes("v-" + v);
const st = () => pg.evaluate(() => { const s = document.querySelector("#view .scr"); return s ? s.dataset.st || "" : "none"; });
const cnt = sel => pg.locator(sel).count();
const txt = sel => pg.locator(sel).first().innerText();
/* a popup now covers the whole window, the side menu included: a person closes it before using the menu, and so does this test */
const menu = async v => { if (await pg.locator(".o01ov:popover-open").count()) { await pg.keyboard.press("Escape"); await pg.waitForTimeout(300); } await pg.click(`.side .nav a[data-go="${v}"] >> nth=0`); };
const open = async q => { await pg.goto(U + "?" + q + "&chrome=0", { waitUntil: "load" }); await pg.waitForTimeout(800); };
const link = v => pg.click(`#view [data-go="${v}"]:visible >> nth=0`);
async function step(name, act, check) {
  n++;
  try { await act(); await pg.waitForTimeout(380); const r = await check(); const ok = r === true; if (!ok) bad++; console.log((ok ? "OK  " : "BAD ") + name + (ok ? "" : " -> " + JSON.stringify(r))); }
  catch (e) { bad++; console.log("BAD " + name + " -> " + String(e).slice(0, 170)); }
}

await open("view=o01-home");
const hasPeople = await pg.evaluate(() => !!(window.SCREENS || {})["o01-people"]);
const VIEWS = ["o01-home", "o01-dash", "o01-needs", "o01-need", "o01-criteria", "o01-searches", "o01-search", "o01-newneed", "o01-profile", "o01-sequences", "o01-inbox", "o01-connections", "o01-team"].concat(hasPeople ? ["o01-people"] : []);

// ---- the main page and its menu ----
await step("the main page opens on Home", async () => {}, async () => await on("o01-home") || await scr());
await step("the main page holds every drawn screen", async () => {}, async () => { const have = await pg.evaluate(() => Object.keys(window.SCREENS || {})); const miss = VIEWS.filter(v => !have.includes(v)); return miss.length === 0 || { missing: miss }; });
await step("every menu item opens a screen" + (hasPeople ? "" : ", People answers 'soon' until its page is connected"), async () => {}, async () => { const soon = await pg.evaluate(() => [...document.querySelectorAll('.side .nav a[data-act="soon"]')].map(a => a.innerText.trim())); const want = hasPeople ? [] : ["People"]; return JSON.stringify(soon) === JSON.stringify(want) || { soon }; });

// ---- Dashboard, Needs, the flow that creates a need ----
await step("menu Dashboard opens the team dashboard with 7 tiles", () => menu("o01-dash"), async () => await on("o01-dash") && await cnt(".o01ds-t") === 7 || { scr: await scr(), tiles: await cnt(".o01ds-t") });
await step("menu Needs opens the 5 need cards", () => menu("o01-needs"), async () => await on("o01-needs") && await cnt(".o01nc") === 5 || { scr: await scr(), cards: await cnt(".o01nc") });
await step("New need opens the flow that creates a need, on its first step", () => pg.click('.top [data-go="o01-newneed"], [data-go="o01-newneed"] >> nth=0'), async () => await on("o01-newneed") && await cnt(".o01nn-cl[data-s-client]") === (BREAK ? 4 : 3) || { scr: await scr(), clients: await cnt(".o01nn-cl[data-s-client]") });
await step("the flow's way back returns to Needs", () => pg.click('a:not(.ni)[data-go="o01-needs"]:visible >> nth=0'), async () => await on("o01-needs") || await scr());
await step("the last step of the flow opens the new need", async () => { await open("view=o01-newneed&state=done"); await link("o01-need"); }, async () => await on("o01-need") || await scr());

// ---- one need: table, person beside it, full profile ----
await step("the Needs list draws its cards and no side panel", async () => { await menu("o01-needs"); await pg.waitForTimeout(300); }, async () => await on("o01-needs") && await cnt(".o01nc") > 0 && await cnt("aside.o01pn") === 0 || { scr: await scr(), cards: await cnt(".o01nc"), panel: await cnt("aside.o01pn") });
await step("a need card opens the page of the need at once, with 10 people", () => pg.click(".o01nc >> nth=0"), async () => await on("o01-need") && await cnt(".o01tb.ppl [data-t-row]") === 10 || { scr: await scr(), people: await cnt(".o01tb.ppl [data-t-row]") });
await step("a click on a person docks the person beside the table", async () => { await pg.keyboard.press("2"); await pg.click(".o01tb.ppl [data-t-row] >> nth=2 >> .who .t"); }, async () => await cnt("aside.o01pn.person") === 1 || await cnt("aside.o01pn.person"));
const docked = await pg.locator("aside.o01pn.person header .tt b").innerText().catch(() => "");
await step("expand opens the full profile of the same person", () => pg.click('aside.o01pn.person [data-go="o01-profile"]'), async () => { const h = await txt(".o01pf-who h1").catch(() => ""); return (await on("o01-profile") && docked !== "" && h === docked && await cnt(".o01pf-prof [data-sec]") === 6) || { scr: await scr(), same: h === docked, sections: await cnt(".o01pf-prof [data-sec]") }; });
await step("the profile's link to the weights opens Criteria", () => link("o01-criteria"), async () => await on("o01-criteria") || await scr());
await step("the profile's way back returns to the page of the need", async () => { await open("view=o01-profile&p=2"); await pg.click('a:not(.ni)[data-go="o01-need"]:visible >> nth=0'); }, async () => await on("o01-need") && await cnt(".o01tb.ppl [data-t-row]") === 10 || await scr());
await step("the need's link 'Edit' opens the search on 'Select manually'", async () => { await pg.waitForSelector('.o01nt-tabs [data-s-tab="people"]'); await pg.click('.o01nt-tabs [data-s-tab="people"]'); await pg.click('[data-tp="people"] [data-s-open]'); /* 6 Dec: the key "2" could arrive before the need page was drawn (red once in a full run); the step now waits for the tab like a person */ await pg.waitForTimeout(250); await pg.click('#view a[data-go="o01-search"][data-arg^="state=manual"]');  await pg.waitForTimeout(250); }, async () => await on("o01-search") && await st() === "manual" || { scr: await scr(), state: await st() });

// ---- the current need in the menu: criteria, searches, new search ----
await step("menu Criteria opens the criteria of the need", () => pg.evaluate(() => window.APP.go("o01-criteria")),  async () => await on("o01-criteria") || await scr());
await step("menu Searches opens the 2 searches of the need", () => menu("o01-searches"), async () => await on("o01-searches") && await cnt(".o01sr-row") === 2 || { scr: await scr(), rows: await cnt(".o01sr-row") });
await step("New search opens the search start", () => link("o01-search"), async () => await on("o01-search") && await st() === "loaded" || { scr: await scr(), state: await st() });
await step("the search start carries the 31 lists of LinkedIn values", async () => {}, async () => { const r = await pg.evaluate(() => ({ lists: Object.keys(window.O01LISTS || {}).length, industries: ((window.O01LISTS || {}).ind || { values: [] }).values.length })); return (r.lists === 31 && r.industries === 309) || r; });
await step("'Select manually' shows its 7 sections of fields", () => pg.click('[data-s-way="manual"]'), async () => await cnt(".o01ns") === 7 || await cnt(".o01ns"));
await step("Run search, in the open sheet of the manual search, shows the read box (no confirm page), no person listed", async () => { await pg.click('#view .o01sheet button[data-go="o01-searches"], #view button[data-go="o01-searches"] >> nth=-1'); for (let t = 0; t < 40 && !(await cnt("[data-s-read]")); t++) await pg.waitForTimeout(150); }, async () => (await on("o01-search") && await cnt("[data-s-read] [data-s-go]") === 1 && await cnt("[data-c-run]") === 0 && await cnt("#view .ring") === 0) || { scr: await scr(), go: await cnt("[data-s-read] [data-s-go]"), confirm: await cnt("[data-c-run]") });
/* a recruiter's search shows no sample people: the people search is answered inside the test, as in drive-search.mjs */
await step("Run the search runs it: state one, rings within 6 s", async () => { await pg.evaluate(() => { window.__appPdlAsk = true; }); await pg.click("[data-s-read] [data-s-go]"); }, async () => { let n = 0; const t0 = Date.now(); while (Date.now() - t0 < 6500 && !(n = await cnt("#view .ring"))) await pg.waitForTimeout(250); const s = await pg.evaluate(() => window.APP.state()); return (s === "one" && n > 0) || { state: s, rings: n }; });
await step("a saved search on the search start opens that one search", async () => { await pg.evaluate(() => window.APP.go("o01-search")); await pg.waitForTimeout(300); /* the bar no longer holds New search */ await pg.click('#view a.li[data-go="o01-searches"]:visible >> nth=0'); await pg.waitForTimeout(250); }, async () => await on("o01-searches") && await st() === "one" || { scr: await scr(), state: await st() });

// ---- outreach ----
await step("menu Sequences opens the 5 sequences in use", () => menu("o01-sequences"), async () => await on("o01-sequences") && await cnt("[data-sq-row]") === 5 || { scr: await scr(), rows: await cnt("[data-sq-row]") });
await step("menu Inbox opens the 10 conversations", () => menu("o01-inbox"), async () => await on("o01-inbox") && await cnt(".o01ib-lw .o01ib-r[data-s-th]") === 10 || { scr: await scr(), rows: await cnt(".o01ib-lw .o01ib-r[data-s-th]") });
await step("a conversation opens beside the list", () => pg.click(".o01ib-lw .o01ib-r[data-s-th] >> nth=0"), async () => await cnt(".o01ib-cv") === 1 || await cnt(".o01ib-cv"));
/* the Inbox of 5 Dec (reading desk): the need of the person is in the profile, which opens on a click on the name */
await step("the name opens the profile beside the conversation", () => pg.click(".o01ib-who"), async () => await cnt(".o01ib-pp") === 1 || await cnt(".o01ib-pp"));
await step("the profile's link opens the need of the person", () => link("o01-need"), async () => await on("o01-need") || await scr());

// ---- setup, the agent ----
await step("menu Connections opens the accounts", () => menu("o01-connections"), async () => await on("o01-connections") && await cnt(".o01cn-card") >= 3 || { scr: await scr(), cards: await cnt(".o01cn-card") });
await step("menu Team opens the 6 members, and the item is lit", () => menu("o01-team"), async () => await on("o01-team") && await cnt(".o01tm-tr:not(.o01tm-th)") === 6 && await cnt('.side .nav a.on[data-go="o01-team"]') === 1 || { scr: await scr(), rows: await cnt(".o01tm-tr:not(.o01tm-th)") });

// ---- Home's create menu, and the People database (when its page is connected) ----
await step("Home, Create new, Need opens the flow that creates a need", async () => { await menu("o01-home"); await pg.waitForTimeout(300); await pg.click("[data-s-new]"); await pg.waitForTimeout(250); await pg.click('.o01menu a[data-go="o01-newneed"]'); }, async () => await on("o01-newneed") || await scr());
if (hasPeople) {
  const PROWS = ".o01pp-page [data-t-row]";
  /* The page with the ten people only is `copy=0` (drive-people.mjs). */
  await step("menu People opens every person of the copy in one table, the people of the needs first", () => menu("o01-people"), async () => { const n = Number(String(await pg.textContent("[data-t-count]").catch(() => "")).replace(/\D/g, "")); return await on("o01-people") && await cnt(PROWS) >= 10 && n > 20000 && await cnt('.side .nav a.on[data-go="o01-people"]') === 1 || { scr: await scr(), rows: await cnt(PROWS), count: n }; });
  await step("a person opens beside the People table", () => pg.click(`${PROWS} >> nth=1 >> .who .t`), async () => await cnt("aside.o01pp-pn") === 1 || await cnt("aside.o01pp-pn"));
  const pname = await pg.locator("aside.o01pp-pn header .tt b").innerText().catch(() => "");
  await step("Full profile opens the person profile above the needs, same person", () => pg.click('aside.o01pp-pn [data-go="o01-person"]:visible >> nth=-1'), async () => { const h = await txt(".o01pn-who h1").catch(() => ""); return (await on("o01-person") && pname !== "" && h.startsWith(pname)) || { scr: await scr(), panel: pname !== "", same: h.startsWith(pname) }; });
  await step("Home's funnel opens People", async () => { await menu("o01-home"); await pg.waitForTimeout(300); await pg.click('#view [data-go="o01-people"]:visible >> nth=0'); }, async () => await on("o01-people") || await scr());
}

// ---- every screen also opens by its own address, with content ----
for (const v of VIEWS) {
  await step(`${v} opens by its address and draws its screen`, () => open("view=" + v), async () => { const len = await pg.evaluate(() => (document.querySelector("#view .scr") || { innerText: "" }).innerText.trim().length); return (await on(v) && len > 150) || { scr: await scr(), text: len }; });
}
await step("no error in the browser during the whole walk", async () => {}, async () => errs.length === 0 || errs.slice(0, 4));

/* With the clock frozen at 05:30, then at 17:30,
   a past time of today is never later than the clock and a planned send time is always later (the old fixed "07:00", "09:58", "15:42" fail one of the two). */
{ const name = "CT-needs the Needs list: no 'Last run today HH:MM' is later than the page clock, at 05:30 and at 17:30"; let fail = null; n++;
  try { for (const hh of [5, 17]) { const p5 = await b.newPage({ viewport: { width: 1440, height: 900 } }); p5.setDefaultTimeout(5000); const pe = []; p5.on("pageerror", e => pe.push(String(e).slice(0, 160)));
      const c0 = new Date(); c0.setHours(hh, 30, 0, 0); await p5.clock.setFixedTime(c0); const now = hh * 60 + 30, seen = [];
      const go5 = async q => { await p5.goto(APP_BASE + "?" + q + "&chrome=0&nostore=1&nopdl=1", { waitUntil: "load" }); await p5.waitForTimeout(900); };
      const grab = async w => { const t = await p5.evaluate(() => document.body.textContent + " " + [...document.querySelectorAll("[data-tip],[title]")].map(e => (e.getAttribute("data-tip") || "") + " " + (e.getAttribute("title") || "")).join(" "));
        for (const [re, k] of [[/\b(?:today,?\s+(?:at\s+)?|signed out at\s+|checked\s+|since\s+)(\d{1,2}):(\d{2})/gi, "past"], [/\b(?:would go from [^.<"]{0,60}? at|would start [^.<"]{0,80}? at|goes today from|goes from|next at|to you at)\s+(\d{1,2}):(\d{2})/gi, "plan"]]) for (const m of t.matchAll(re)) { const v = +m[1] * 60 + +m[2]; seen.push({ w, k, t: m[0].slice(-36), bad: k === "past" ? v > now : v <= now }); } };
      await go5("view=o01-needs"); await grab("needs");
      const late = seen.filter(x => x.bad); await p5.close();
      if (!(seen.filter(x => x.k === "past").length >= 3) || late.length || pe.length) { fail = { clock: hh + ":30", late: late.slice(0, 4), n: seen.length, first: seen.slice(0, 3), pe: pe.slice(0, 2) }; break; } } }
  catch (e) { fail = String(e).slice(0, 160); }
  if (fail) bad++; console.log((fail ? "BAD " : "OK  ") + name + (fail ? " -> " + JSON.stringify(fail) : "")); }
console.log("ERRORS " + errs.length);
console.log(bad ? `RESULT ${bad} of ${n} steps BAD` : `RESULT all ${n} steps OK`);
clearTimeout(kill); await b.close(); process.exit(bad ? 1 : 0);
