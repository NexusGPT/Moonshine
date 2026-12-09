// APP_BASE sets the app address.
// node drive-search-screen.mjs   One line per step: OK or BAD, the step id (SS-S1 to SS-S13) and what is on screen. Run at 1440x900 and 1280x800.
// Invented people only. Every address carries nostore=1 and nopdl=1; the people search, write-search, read-search and write-formula are faked
// inside the page (no live call, no paid call). SS_ONLY=S1,S4 runs a subset; SS_SIZES=1440 runs one size.
import "./lib/env.mjs";
import path from "node:path";
import fs from "node:fs";
const setMax = async (pg, v) => { const f = pg.locator("[data-s-read] [data-s-max]"); await f.fill(v); await f.press("Enter"); };
const APP_BASE = process.env.APP_BASE || "http://localhost:5217/app/ui/index.html";
const pw = await import("playwright");
const { chromium } = pw.default || pw;
const kill = setTimeout(() => { console.log("HARD TIMEOUT"); process.exit(3); }, process.env.SS_ONLY ? 290000 : 590000);
const ONLY = process.env.SS_ONLY ? process.env.SS_ONLY.split(",") : null, want = id => !ONLY || ONLY.includes(id);
const SIZES = (process.env.SS_SIZES || "1440,1280").split(",").map(w => w === "1280" ? [1280, 800] : [1440, 900]);
const SHOTS = process.env.SS_SHOTS || "";
const b = await chromium.launch({ headless: true });
let bad = 0; const res = [];
const said = new Set();
const line = (ok, name, why) => { const m = name.match(/^SS-(S\d+)\b.*(\(\d+x\d+\))$/) || name.match(/^(SS[234]-[A-Z]\d+)\b.*(\(\d+x\d+\))$/); if (m) said.add(m[1] + m[2]); if (!ok) bad++; res.push(ok); console.log((ok ? "OK  " : "BAD ") + name + (ok ? "" : " -> " + (typeof why === "string" ? why : JSON.stringify(why)))); };

/* ---- invented people, in the shape of the people-search run route (people-search.mjs mapPerson) ---- */
const P = [
  { id: "inv-1", name: "Maren Veltkamp", title: "Senior Software Engineer", company: "Wexbridge Energy", companyWebsite: "wexbridge.example", location: "Antwerp, Belgium", linkedin: "linkedin.com/in/maren-veltkamp-inv", years: 15,
    skills: ["Java", "Kotlin", "AWS", "Kafka", "Docker"], languages: ["Dutch", "English", "French"], summary: "Backend engineer who built the payments platform of a startup from its first line of code.", openToWork: true,
    experience: [{ title: "Senior Software Engineer", company: "Wexbridge Energy", from: "2021", to: null, summary: "Leads the billing services.", location: "Antwerp" }, { title: "Software Developer", company: "Brightmoor Systems", from: "2014", to: "2021", summary: "Scale-up of 40 people.", location: "Ghent" }],
    education: [{ school: "Ghent University", degree: "MSc", field: "Computer Science", from: "2008", to: "2010" }], workEmail: "maren@wexbridge.example", personalEmails: ["maren.v@example.com"], recommendedPersonalEmail: "maren.v@example.com",
    emails: [{ address: "maren.v@example.com", type: "personal" }], phoneNumbers: ["+44 7700 900006"], mobilePhone: "+44 7700 900006", profiles: [{ network: "linkedin", url: "https://linkedin.com/in/maren-veltkamp-inv" }, { network: "github", url: "https://github.com/maren-inv" }], gender: "female", birthYear: 1984 },
  { id: "inv-2", name: "Tibo Arnauts", title: "Project Lead", company: "Orvane Systems", location: "Leuven, Belgium", linkedin: "", years: 9, skills: ["Planning"], languages: ["Dutch"], summary: "Runs road works for a city.", experience: [{ title: "Project Lead", company: "Orvane Systems", from: "2019", to: null }], education: [] },
  { id: "inv-3", name: "Yanna Oudekerk", title: "Software Developer", company: "Helix Biologics", location: "Brussels, Belgium", years: 7, skills: ["Python", "Django"], languages: ["French", "English"], summary: "Software developer at a founder-led company.", experience: [], education: [{ school: "University of Brussels", degree: "BSc", field: "Informatics", to: "2016" }], workEmail: "yanna@helix.example" },
  { id: "inv-4", name: "Selim Brakel", title: "Full Stack Engineer", company: "Kestrel Foods", location: "Hasselt, Belgium", years: 11, skills: ["TypeScript", "React", "Node.js"], languages: ["Dutch", "English"], summary: "", experience: [], education: [], mobilePhone: "+44 7700 900008" },
];
const P0 = P.map(p => ({ ...p, openToWork: false }));
const KG = [["software engineer", "software developer", "backend developer"], ["startup", "scale-up", "founder"]];
const ITEM = () => ({ name: "Software engineers, startups", src: "LinkedIn", ic: "linkedin", sched: "Once, 7 December", f: { rep: "once", n: 1, date: "7 December", at: "09:00" }, found: 0, fresh: 0, state: "Done", last: "Today 01:07",
  way: "sentence", text: "A software engineer with at least 5 years of experience in Belgium who has worked in startups", at: new Date().toISOString(), ok: { at: new Date().toISOString(), by: "Test" }, need: 0,
  fields: { loc: { inc: ["Belgium"], exc: [], range: null }, key: { inc: KG.flat(), exc: [], range: null, groups: KG }, years: { inc: ["5 years or more"], exc: [], range: [5, 30] } },
  aiRead: { ok: true, added: {}, unsure: [{ field: "comp", side: "inc", value: "Startups of 1 to 50 people", words: "startups" }], aside: [], when: {}, reasons: [{ use: "key", why: "The role is searched as keywords, in three languages.", words: "software engineer" }], research: [], shares: { years: 51 } } });

/* a block whose page throws reports BAD for each of its steps not yet reported, so a red run lists every step */
async function blk(ids, at, fn) { try { await fn(); } catch (e) { ids.filter(id => want(id) && !said.has(id + at.trim())).forEach(id => line(false, `SS-${id} did not finish ${at.trim()}`, String(e).split("\n")[0].slice(0, 220))); } }
async function page(w, h, opt = {}) {
  const pg = await b.newPage({ viewport: { width: w, height: h }, reducedMotion: opt.reduced ? "reduce" : "no-preference" }); pg.setDefaultTimeout(5000);
  const errs = []; pg.on("pageerror", e => errs.push(String(e).slice(0, 200)));
  const bodies = []; let people = opt.people || P;
  await pg.route(u => /^\/api\/app\/v3\/people-search(\/|$)/.test(new URL(u).pathname), r => { const u = new URL(r.request().url());
    if (/\/run$/.test(u.pathname)) { try { bodies.push(JSON.parse(r.request().postData() || "{}")); } catch (e) { bodies.push(null); }
      const bd = bodies[bodies.length - 1] || {}, more = !!(bd.runId && bd.max), ps = more ? (opt.extra || []) : people, found = opt.found || people.length, taken = more ? people.length + ps.length : people.length;
      return r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ runId: "run-inv-1", status: "done", progress: { taken, total: taken, found, max: bd.max || 100, done: true, pages: 1 }, people: ps, from: more ? people.length : 0, ...(opt.cut ? { keywordsCut: opt.cut } : {}) }) }); }
    return r.abort(); });
  pg.__bodies = bodies; pg.__errs = errs; pg.__setPeople = x => { people = x; };
  return pg;
}
const go = async (pg, q) => { await pg.goto(APP_BASE + "?" + q + "&chrome=0&nostore=1&nopdl=1", { waitUntil: "load" }); await pg.waitForTimeout(900); };
/* the invented search, opened as a person opens it; then its run (faked) fills the list */
async function openItem(pg, item) {
  await go(pg, "view=o01-searches&state=loaded");
  await pg.evaluate(it => { const X = window.O01X; X.searches.push(it); window.__appPdlAsk = true; const i = X.searches.length - 1;
    history.replaceState(null, "", location.pathname + "?view=o01-searches&state=loaded&s=" + i + "&chrome=0&nostore=1&nopdl=1"); window.APP.setState("one"); }, item);
  await pg.waitForTimeout(500);
}
const runNow = async pg => { await pg.click(".o01sr-sh1 [data-sr-runnow]"); await pg.waitForTimeout(1600); };
const DAY = 864e5, iso = t => new Date(t).toISOString().slice(0, 10);
/* change 1: CRM's availability on the invented people of the run: one free now, one free in 20 days, one free in 90 days (not "Available") */
const setAvail = pg => pg.evaluate(([a, b2, c]) => { const ps = window.O01PDL.people(), by = n => ps.find(p => p.name === n);
  by("Maren Veltkamp").bo = { availability: a }; by("Tibo Arnauts").bo = { availability: b2 }; by("Selim Brakel").bo = { availability: c }; window.APP.redraw(); }, [iso(Date.now() - 3 * DAY), iso(Date.now() + 20 * DAY), iso(Date.now() + 90 * DAY)]);
const unscore = pg => pg.evaluate(() => { window.O01X.open.critOK = null; window.APP.redraw(); });
const box = (pg, q) => pg.evaluate(s => { const e = document.querySelector(s); if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height, r: r.right, b: r.bottom }; }, q);
const cnt = (pg, q) => pg.locator(q).count();
const txt = (pg, q) => pg.locator(q).first().innerText().catch(() => "");
const rowsShown = pg => pg.evaluate(() => [...document.querySelectorAll(".o01tb.ppl [data-sr-person]")].filter(r => !r.hidden).length);
const shot = async (pg, n) => { if (SHOTS) await pg.screenshot({ path: path.join(SHOTS, n + ".png") }); };

for (const [W, H] of SIZES) {
  const at = ` (${W}x${H})`;
  /* ---------------- S1, S2, S3: the page of a search ---------------- */
  if (want("S1") || want("S2") || want("S3")) await blk(["S1", "S2", "S3"], at, async () => { const pg = await page(W, H); await openItem(pg, ITEM()); await runNow(pg); await unscore(pg); await pg.waitForTimeout(300);
    if (want("S1")) { const r = await pg.evaluate(() => { const v = document.querySelector("#view .o01sr-one"), c = document.querySelector(".o01sr-res"), t = document.querySelector(".o01tb.ppl"), ask = document.querySelector(".top .btn.ask");
        return { chat: !!document.querySelector("aside.o01sr-chat,[data-sr-chat]"), off: !!document.querySelector(".top .o01sr-off"), ask: !!ask && getComputedStyle(ask).display !== "none", cw: c && v ? c.getBoundingClientRect().width / (v.clientWidth - parseFloat(getComputedStyle(v).paddingLeft) - parseFloat(getComputedStyle(v).paddingRight)) : 0, tw: t && c ? t.getBoundingClientRect().width / (c.getBoundingClientRect().width - 2) : 0 }; });
      line(!r.chat && !r.off && !r.ask && r.cw > 0.98 && r.tw > 0.98, "SS-S1 no chat panel on the page of a search; the table spans the content width; no Ask AI in the top bar" + at, r); }
    if (want("S2")) { const r = await pg.evaluate(() => { const h = document.querySelector(".o01sr-sh1"), t = h && h.querySelector("h1"), f = h && h.querySelector(".tt small"), lh = e => e ? Math.round(e.getBoundingClientRect().height) : 0;
        return { h: lh(h), h1: lh(t), f: lh(f), acts: ["[data-sr-ren]", "[data-sr-dup]", "[data-sr-arch]", "[data-sr-sched]", "[data-sr-runnow],[data-sr-stop]"].map(q => !!h.querySelector(q)) }; });
      line(r.h > 0 && r.h <= 76 && r.h1 <= 24 && r.f <= 18 && r.acts.every(Boolean), "SS-S2 the head is one card at most 76 px high: the name on one line, one line of facts, the same actions" + at, r); }
    if (want("S3")) { const r0 = await pg.evaluate(() => { const l = document.querySelector("[data-crit-line]"); return { h: l ? Math.round(l.getBoundingClientRect().height) : 0, order: [...document.querySelectorAll("[data-crit-line] [data-cl]")].map(e => e.dataset.cl), sug: [...document.querySelectorAll("[data-crit-line] [data-cl-sug]")].map(e => getComputedStyle(e).borderStyle), notes: document.querySelectorAll("[data-ai-reasons],[data-ai-line],[data-ai-eval],[data-not-searched]").length }; });
      await pg.click("[data-crit-line] .o01sr-crl-t"); await pg.waitForTimeout(350);
      const r1 = await pg.evaluate(() => ({ open: !!document.querySelector("[data-crit-open]"), rows: [...document.querySelectorAll("[data-cl-row]")].map(e => e.dataset.clRow), notes: document.querySelectorAll("[data-crit-open] [data-ai-reasons]").length, done: (document.querySelector("[data-crit-open] .o01sr-crl-e") || {}).textContent }));
      await shot(pg, `results-criteria-open-${W}`);
      await pg.click("[data-crit-open] [data-sr-fields]"); await pg.waitForTimeout(350); const sheet = await cnt(pg, ".o01sr-fsh") === 1; await pg.keyboard.press("Escape"); await pg.waitForTimeout(300); r1.fields = sheet && await cnt(pg, ".o01sr-fsh") === 0; /* every field of the search stays one click away */
      await pg.click("[data-crit-open] .o01sr-crl-e"); await pg.waitForTimeout(300); const shut = await cnt(pg, "[data-crit-open]") === 0 && await cnt(pg, "[data-crit-line]") === 1;
      line(r0.h > 0 && r0.h <= 48 && r0.order.slice(0, 4).join() === "loc,lang,key,years" && r0.sug.length === 1 && r0.sug[0] === "dashed" && r0.notes === 0 && r1.open && r1.rows.slice(0, 4).join() === "loc,lang,key,years" && r1.notes === 1 && r1.done === "Done" && r1.fields && shut,
        "SS-S3 the criteria are one line at most 48 px (location, languages, keywords, experience, then the rest; a suggestion dashed); a click opens rows in place with the notes (and All fields); Done closes them" + at, { r0, r1, shut }); }
    if (pg.__errs.length) line(false, "page errors" + at, pg.__errs); await pg.close(); });
  /* ---------------- S4: keyword groups, edited in place, sent with the run ---------------- */
  if (want("S4")) await blk(["S4"], at, async () => { const pg = await page(W, H, { cut: { groups: 1, words: 2, long: 0 } }); await openItem(pg, ITEM()); await pg.click("[data-crit-line] .o01sr-crl-t"); await pg.waitForTimeout(300);
    const g0 = await pg.evaluate(() => [...document.querySelectorAll("[data-kg]")].map(g => g.querySelector("small").textContent));
    await pg.click('[data-kw-del="0"][data-v="backend developer"]'); await pg.waitForTimeout(250);
    await pg.click('[data-kw-add="0"]'); await pg.waitForTimeout(250); await pg.fill("[data-kw-in]", "ingénieur logiciel"); await pg.press("[data-kw-in]", "Enter"); await pg.waitForTimeout(250); await pg.press("[data-kw-in]", "Escape"); await pg.waitForTimeout(250);
    await pg.click("[data-kw-newg]"); await pg.waitForTimeout(250); await pg.fill("[data-kw-in]", "remote"); await pg.press("[data-kw-in]", "Enter"); await pg.waitForTimeout(250); await pg.press("[data-kw-in]", "Escape"); await pg.waitForTimeout(250);
    const shown = await pg.evaluate(() => [...document.querySelectorAll("[data-kg]")].map(g => [...g.querySelectorAll(".o01sr-v:not(.add):not(.in)")].map(v => v.textContent.trim())));
    await runNow(pg); const body = pg.__bodies[pg.__bodies.length - 1], key = body && body.criteria && body.criteria.fields && body.criteria.fields.key, sent = key ? key.groups : null;
    const step = key && JSON.stringify(key.inc) === JSON.stringify(sent.flat()) && Array.isArray(key.exc), cut = (await txt(pg, "[data-kw-cut]")).replace(/\s+/g, " ").trim(), max = body && body.max;
    const want4 = [["software engineer", "software developer", "ingénieur logiciel"], ["startup", "scale-up", "founder"], ["remote"]];
    line(g0.join() === "any of,and any of" && JSON.stringify(shown) === JSON.stringify(want4) && JSON.stringify(sent) === JSON.stringify(want4) && step && max === 100 && cut.endsWith("1 group, 2 words."), "SS-S4 keywords show as groups (any of, and any of); a word removed and added, a group added; the run body holds key { inc, groups, exc } in step and max 100; keywordsCut shows under the criteria" + at, { g0, shown, sent, inc: key && key.inc, step, max, cut });
    if (pg.__errs.length) line(false, "page errors" + at, pg.__errs); await pg.close(); });
  /* ---------------- S5, S6: score not set, then set beside the list ---------------- */
  if (want("S5") || want("S6")) await blk(["S5", "S6"], at, async () => { const pg = await page(W, H); await openItem(pg, ITEM()); await runNow(pg); await unscore(pg); await pg.waitForTimeout(400);
    if (want("S5")) { const r = await pg.evaluate(() => { const bar = document.querySelector(".o01sr-res [data-score-bar]"), th = document.querySelector(".o01tb.ppl .o01tr.th"), rows = [...document.querySelectorAll(".o01tb.ppl [data-sr-person]")].filter(x => !x.hidden);
        const a = bar && bar.getBoundingClientRect(), t = th && th.getBoundingClientRect();
        return { bar: !!bar, text: bar ? bar.innerText.replace(/\s+/g, " ") : "", btns: bar ? [...bar.querySelectorAll("button")].map(x => x.textContent.trim()) : [], rings: rows.filter(x => x.querySelector(".o01sr-ring0")).length, rows: rows.length, old: !!document.querySelector(".o01sr-res [data-critline]"), overlap: a && t ? a.bottom > t.top + 0.5 : true }; });
      await shot(pg, `results-${W}`);
      line(r.bar && /These \d+ people are not scored yet/.test(r.text) && r.btns.join("|") === "Set the criteria|Later" && r.rows > 0 && r.rings === r.rows && !r.old && !r.overlap, "SS-S5 score not set: a framed bar in the People card says the people are not scored, with Set the criteria and Later; a dashed ring on each line; the old sentence gone; the bar and the table head do not overlap" + at, r); }
    if (want("S6")) { await pg.click(".o01tb.ppl [data-sr-person] .o01sr-ring0 >> nth=0"); await pg.waitForTimeout(500);
      const r = await pg.evaluate(() => { const p = document.querySelector("[data-crit-panel]"), c = document.querySelector(".o01sr-res"), pr = p && p.getBoundingClientRect(), cr = c && c.getBoundingClientRect(), ok = document.querySelector("[data-sr-critok]");
        return { panel: !!p, beside: !!(pr && cr && pr.left >= cr.right - 1 && Math.abs(pr.top - cr.top) < 4), label: ok ? ok.textContent.trim() : "", rows: document.querySelectorAll("[data-cp-row]").length }; });
      await shot(pg, `results-set-criteria-${W}`);
      await pg.click("[data-sr-critok]"); await pg.waitForTimeout(700);
      const r2 = await pg.evaluate(() => { const rows = [...document.querySelectorAll(".o01tb.ppl [data-sr-person]")];  return { rings: rows.filter(x => x.querySelector(".ring b")).length, dashed: document.querySelectorAll(".o01tb.ppl .o01sr-ring0").length, rows: rows.length, bar: !!document.querySelector("[data-score-bar]"), panel: !!document.querySelector("[data-crit-panel]") }; });
      await pg.evaluate(() => { window.O01X.open.critOK = null; window.APP.redraw(); }); await pg.waitForTimeout(300); await pg.click("[data-score-bar] [data-sr-later]"); await pg.waitForTimeout(300);
      const later = await cnt(pg, "[data-score-bar]") === 0 && await cnt(pg, ".o01tb.ppl .o01sr-ring0") > 0; await pg.evaluate(() => window.APP.redraw()); await pg.waitForTimeout(300); const later2 = await cnt(pg, "[data-score-bar]") === 0;
      await pg.evaluate(() => { history.replaceState(null, "", location.pathname + "?view=o01-searches&state=loaded&s=0&chrome=0&nostore=1&nopdl=1"); window.APP.setState("loaded"); window.APP.setState("one"); }); await pg.waitForTimeout(500);
      const other = await cnt(pg, "[data-score-bar]") === 1 && !(await txt(pg, ".o01sr-sh1 h1")).includes("startups");
      line(r.panel && r.beside && /^Confirm and score \d+ people$/.test(r.label) && r.rows > 0 && r2.rows > 0 && r2.rings === r2.rows && r2.dashed === 0 && !r2.bar && !r2.panel && later && later2 && other,
        "SS-S6 a ring opens the need's assessment criteria docked beside the list with Confirm and score N people; after the confirm the rings show scores and the bar is gone; Later hides the bar for this search only" + at, { r, r2, later, later2, other }); }
    if (pg.__errs.length) line(false, "page errors" + at, pg.__errs); await pg.close(); });
  /* ---------------- S7, S8: the columns and the filters ---------------- */
  if (want("S7") || want("S8")) await blk(["S7", "S8"], at, async () => { const pg = await page(W, H); await openItem(pg, ITEM()); await runNow(pg); await unscore(pg); await pg.waitForTimeout(300); /* unscored: nobody is folded out by a must-have */
    if (want("S7")) { const cutChips = await pg.evaluate(() => [...document.querySelectorAll(".o01tb.ppl .o01sr-ch")].filter(c => !c.hidden && c.offsetWidth && c.scrollWidth > c.clientWidth + 1 && c.previousElementSibling).map(c => c.textContent));
      const r = await pg.evaluate(() => { const hd = [...document.querySelectorAll(".o01tb.ppl .o01tr.th .bc")].map(e => e.textContent.trim()).filter(Boolean), row = n => [...document.querySelectorAll(".o01tb.ppl [data-sr-person]")].find(x => x.innerText.includes(n));
        const m = row("Maren Veltkamp"), t = row("Tibo Arnauts"), cell = (r, c) => { const e = r && r.querySelector(".c-" + c); if (!e) return ""; const ch = [...e.querySelectorAll(".o01sr-ch")].filter(x => !x.hidden); return ch.length ? ch.map(x => x.textContent.trim()).join(" ") : e.innerText; }; /* the chips seen */
        return { hd, otw: m ? !!m.querySelector("[data-otw]") : null, otw2: t ? !!t.querySelector("[data-otw]") : null, li: m ? !!m.querySelector(".o01sr-li") : null, place: m ? m.querySelector(".who small").innerText : "", role: cell(m, "role"), words: cell(m, "words").replace(/\s+/g, " "), none: cell(t, "words"),
          lang: cell(m, "lang").replace(/\s+/g, " "), skills: cell(m, "skills").replace(/\s+/g, " "), edu: cell(m, "edu").replace(/\s+/g, " "), mail: m ? m.querySelector("[data-contact-mail]").dataset.contactMail + m.querySelector("[data-contact-tel]").dataset.contactTel : "", mail2: t ? t.querySelector("[data-contact-mail]").dataset.contactMail + t.querySelector("[data-contact-tel]").dataset.contactTel : "" }; });
      const head = W > 1340 ? "Person,Availability,Score,Current role,Search words found,Languages,Skills,Education,Contact" : "Person,Availability,Score,Current role,Search words found,Languages,Skills,Contact"; 
      await pg.click("[data-sr-cols]"); await pg.waitForTimeout(250); await pg.click('[data-sr-colt="skills"]'); await pg.waitForTimeout(300); const noSk = !(await pg.evaluate(() => [...document.querySelectorAll(".o01tb.ppl .o01tr.th .bc")].some(e => e.textContent.trim() === "Skills")));
      await pg.click('[data-sr-colt="skills"]'); await pg.waitForTimeout(300); const sk = await pg.evaluate(() => [...document.querySelectorAll(".o01tb.ppl .o01tr.th .bc")].some(e => e.textContent.trim() === "Skills")); await pg.keyboard.press("Escape");
      line(r.hd.join() === head && r.otw === true && r.otw2 === false && r.li && /Antwerp.*15 years/.test(r.place) && /Senior Software Engineer/.test(r.role) && /Wexbridge Energy · \d+ years|Wexbridge Energy · new/.test(r.role) && r.words === "software engineer +3" && r.none.includes("None found")
        && r.lang === "NL EN +1" && /Java Kotlin \+3/.test(r.skills) && (W <= 1340 || /Computer Science/.test(r.edu)) && r.mail === "11" && r.mail2 === "00" && noSk && sk && !cutChips.length, "SS-S7 the columns as drawn (Availability with Open to work; Education hidden at 1280); words found (2 and +N, or None found), languages, skills 2 and +N, contact; Columns still chooses" + at, { ...r, noSk, sk, cutChips }); }
    if (want("S8")) { const r0 = await pg.evaluate(() => [...document.querySelectorAll("[data-sr-tg]")].map(e => e.dataset.srTg).join());
      await setAvail(pg); await pg.waitForTimeout(400);
      const st = await pg.evaluate(() => Object.fromEntries([...document.querySelectorAll(".o01tb.ppl [data-sr-person]")].map(r => [r.querySelector(".who .nm .e").textContent, ((r.querySelector(".c-status") || {}).innerText || "").replace(/\s+/g, " ").trim()])));
      const r = await pg.evaluate(() => ({ seg: [...document.querySelectorAll("[data-sr-seg]")].map(e => e.textContent.replace(/\s+/g, " ").trim()), tg: [...document.querySelectorAll("[data-sr-tg]")].map(e => e.textContent.replace(/\s+/g, " ").trim()) }));
      await pg.click('[data-sr-tg="av"]'); await pg.waitForTimeout(300); const nav = await rowsShown(pg); await pg.click('[data-sr-tg="av"]'); await pg.waitForTimeout(200);
      await pg.click('[data-sr-tg="otw"]'); await pg.waitForTimeout(300); const n1 = await rowsShown(pg); await pg.click('[data-sr-tg="otw"]'); await pg.click('[data-sr-tg="mail"]'); await pg.waitForTimeout(300); const n2 = await rowsShown(pg); await pg.click('[data-sr-tg="mail"]'); await pg.waitForTimeout(200);
      const pg2 = await page(W, H, { people: P0 }); await openItem(pg2, ITEM()); await runNow(pg2); const none = await cnt(pg2, '[data-sr-tg="otw"]') + await cnt(pg2, '[data-sr-tg="av"]'); await pg2.close();
      line(r.seg.join("|") === "All 4|New 4|In the need 0|Out 0"  && r0 === "otw,mail,tel" && r.tg.join("|") === "Open to work 1|Available 2|Email 2|Phone 2" && nav === 2 && st["Maren Veltkamp"] === "Open to work Available now" && /^Free on \d{1,2} \w{3}$/.test(st["Tibo Arnauts"]) && /^Free on/.test(st["Selim Brakel"]) && st["Yanna Oudekerk"] === "" && n1 === 1 && n2 === 2 && none === 0, "SS-S8 All, New, In the need with counts; Open to work and Available (now or within 60 days) each only when a person has it (absent with none); Email and Phone; the Availability column" + at, { ...r, r0, st, nav, n1, n2, none }); }
    if (pg.__errs.length) line(false, "page errors" + at, pg.__errs); await pg.close(); });
  /* ---------------- S9: a new search read in the same box, no page between, run from the box ---------------- */
  if (want("S9")) await blk(["S9"], at, async () => { const SENT = "A software engineer with at least 5 years of experience in Belgium who has worked in startups";
    const WS = { available: true, ms: 1400, notes: ["The role is searched as keywords in French, Dutch and English."], search: {}, fields: { loc: { inc: ["Belgium"] }, key: { inc: KG.flat(), groups: KG, labels: ["software engineer", "startup"] }, years: { range: { min: 5, max: null } } } };
    const RS = { available: true, ms: 900, set_aside: [], dropped: [], criteria: [{ field: "loc", include: [{ value: "Belgium", words: "Belgium", origin: "said", sure: true }], exclude: [], range: null }, { field: "years", include: [], exclude: [], range: { min: 5, max: null, words: "5 years", origin: "said" } }] };
    const XTRA = [{ ...P[1], id: "inv-5", name: "Lotte Vermaelen", linkedin: "" }];
    const one = async mode => { const pg = await page(W, H, { found: 3995, extra: XTRA }), calls = { write: [], read: [], other: 0 };
      await pg.route("**/api/v3/ai/**", async r => { const u = r.request().url(); let bd = {}; try { bd = JSON.parse(r.request().postData() || "{}"); } catch (e) { bd = {}; }
        if (/\/ai\/write-search/.test(u)) { calls.write.push({ t: Date.now(), bd }); await new Promise(z => setTimeout(z, 1500)); return r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(mode === "off" ? { available: false, reason: "not set up" } : WS) }).catch(() => {}); }
        if (/\/ai\/read-search/.test(u)) { calls.read.push({ t: Date.now(), bd }); return r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(RS) }).catch(() => {}); }
        calls.other++; return r.fulfill({ status: 503, contentType: "application/json", body: JSON.stringify({ available: false }) }); });
      await pg.route("**/api/v3/autocomplete", r => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ source: "intent-1", live: true, fields: [], identified: [], session: "00000000-0000-4000-8000-000000000001" }) }));
      await pg.route("**/api/v3/people-search/count", r => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ total: 3995, line: "" }) }));
      const pages = []; pg.on("framenavigated", f => { if (f === pg.mainFrame()) pages.push(f.url()); });
      await pg.goto(APP_BASE + `?view=o01-search&store=ss${Date.now().toString(36).slice(-6)}&nopdl=1&chrome=0`, { waitUntil: "load" }); await pg.waitForTimeout(900);
      await pg.evaluate(() => { window.__appPdlAsk = true; window.__appPdlCountAsk = true; });
      await pg.click("[data-s-q]"); await pg.fill("[data-s-q]", SENT); await pg.locator("[data-s-q]").dispatchEvent("input"); await pg.waitForTimeout(500);
      const t0 = Date.now(); await pg.click(".o01bx [data-s-run]"); await pg.waitForTimeout(300); const waiting = await cnt(pg, "[data-s-wait]") === 1 && (await txt(pg, ".o01bx [data-s-run]")).includes("Reading");
      const views = new Set(); while (Date.now() - t0 < 8000 && !(await cnt(pg, "[data-s-read]"))) { views.add(await pg.evaluate(() => new URLSearchParams(location.search).get("view"))); await pg.waitForTimeout(120); }
      await pg.waitForSelector("[data-s-count3]", { timeout: 2500 }).catch(() => {});
      const r = await pg.evaluate(() => { const rd = document.querySelector("[data-s-read]"), row = id => { const e = document.querySelector(`[data-s-read] [data-cl-row="${id}"]`); return e ? [...e.querySelectorAll(".o01sr-v:not(.add):not(.any):not(.in)")].map(v => v.textContent.trim()) : null; };
        return { read: !!rd, view: new URLSearchParams(location.search).get("view"), loc: row("loc"), years: row("years"), kg: [...document.querySelectorAll("[data-s-read] [data-kg] > small")].map(x => x.textContent), count: (document.querySelector("[data-s-count3]") || {}).textContent || "", take: (document.querySelector("[data-s-take]") || {}).textContent || "", max: (document.querySelector("[data-s-max]") || {}).value || "", go: !!document.querySelector("[data-s-read] [data-s-go]"), confirm: !!document.querySelector("[data-c-run]") }; });
      if (mode === "ok") await shot(pg, `new-search-${W}`);
      let after = null;
      if (mode === "ok" && !r.read) after = { seen: [...views], note: "no reading in the box" };
      if (mode === "ok" && r.read) { await pg.click('[data-s-read] [data-kw-del="0"][data-v="backend developer"]'); await pg.waitForTimeout(300);
        await setMax(pg, "500"); await pg.waitForTimeout(250); const take5 = await txt(pg, "[data-s-take]");
        await pg.click("[data-s-read] [data-s-go]"); await pg.waitForTimeout(250); const ask = (await txt(pg, "[data-s-ask]")).replace(/\s+/g, " ").trim(), ran0 = pg.__bodies.length;
        await pg.click("[data-s-ask] [data-s-cancel]"); await pg.waitForTimeout(200); const cancel = await cnt(pg, "[data-s-ask]") === 0 && pg.__bodies.length === ran0; await pg.click("[data-s-read] [data-s-go]"); await pg.waitForTimeout(200);
        const seen = new Set(); await pg.click("[data-s-ask] [data-s-gook]"); const t1 = Date.now(); while (Date.now() - t1 < 6000) { seen.add(await pg.evaluate(() => (document.querySelector("[data-c-run]") ? "confirm|" : "") + new URLSearchParams(location.search).get("view"))); if (await cnt(pg, ".o01tb.ppl [data-sr-person]") >= 4) break; await pg.waitForTimeout(100); }
        await pg.waitForTimeout(400); const body = pg.__bodies[pg.__bodies.length - 1];
        const foot = await txt(pg, "[data-run-read]"); await pg.click("[data-sr-more]"); await pg.waitForTimeout(1200); const b2 = pg.__bodies[pg.__bodies.length - 1];
        after = { take5, ask, cancel, max: body && body.max, years: body && body.criteria.fields.years && body.criteria.fields.years.range, foot, more: b2 && { runId: b2.runId, max: b2.max }, rows2: await cnt(pg, ".o01tb.ppl [data-sr-person]"),
          seen: [...seen], rows: await cnt(pg, ".o01tb.ppl [data-sr-person]") - 1, head: await txt(pg, ".o01sr-sh1 h1"), groups: body && body.criteria && body.criteria.fields && body.criteria.fields.key ? body.criteria.fields.key.groups : null }; }
      const out = { mode, waiting, views: [...views], r, after, write: calls.write.map(c => c.bd), read: calls.read.length, other: calls.other, errs: pg.__errs.slice(0, 2) }; await pg.close(); return out; };
    const A = await one("ok"), B2 = await one("off");
    const okA = A.waiting && A.views.every(v => v === "o01-search") && A.r.read && A.r.view === "o01-search" && JSON.stringify(A.r.loc) === '["Belgium"]' && JSON.stringify(A.r.years) === '["5 years or more"]' && A.r.kg.join() === "any of,and any of" && A.r.count === "3,995 people match." && A.r.take === "This run takes the first 100: 100 credits." && A.r.max === "100" && A.r.go && !A.r.confirm
      && A.write.length === 1 && A.write[0].sentence && A.read === 0 && A.after && A.after.seen.every(v => !/confirm/.test(v)) && A.after.rows === 4 && A.after.take5 === "This run takes the first 500: 500 credits." && A.after.ask === "Take 500 people for 500 credits? Cancel Run" && A.after.cancel && A.after.max === 500 && Array.isArray(A.after.years) && A.after.years[0] === 5
      && A.after.foot === "4 of 3,995 people read" && A.after.more && A.after.more.runId === "run-inv-1" && A.after.more.max === 104 && A.after.rows2 === 5 && JSON.stringify(A.after.groups) === JSON.stringify([KG[0].slice(0, 2), KG[1]]) && !A.errs.length;
    const okB = B2.write.length === 1 && B2.read === 1 && B2.r.read && JSON.stringify(B2.r.loc) === '["Belgium"]' && !B2.errs.length;
    line(okA && okB, "SS-S9 a new search: the sentence is read in the same box (rows, count and what the run takes, Run the search), no page opens before the run, then the page of the search opens on its results; write-search first, read-search only on available: false; the box waits on its own; max 100 by default, 500 asks once more and is sent; Read 100 more" + at, { A, B: B2 }); });
  /* ---------------- S10: the expanded profile ---------------- */
  if (want("S10")) await blk(["S10"], at, async () => { const pg = await page(W, H); await openItem(pg, ITEM()); await runNow(pg); await unscore(pg); await setAvail(pg); await pg.waitForTimeout(300);
    const miss = []; await pg.click('.o01tb.ppl [data-sr-person]:has-text("Maren Veltkamp") .who .t').catch(e => miss.push("row")); await pg.waitForTimeout(400); await pg.click("aside.o01sr-pp [data-sr-full]").catch(e => miss.push("expand")); await pg.waitForTimeout(500);
    const r = await pg.evaluate(() => { const f = document.querySelector("[data-sr-fullbox]"); if (!f) return null; const h = f.querySelector(".o01sr-fh");
      return { name: h.querySelector("h2").firstChild.textContent, marks: [...h.querySelectorAll("h2 > *")].map(x => x.textContent.trim()), role: h.querySelector(".tt small").textContent, facts: [...h.querySelectorAll(".o01sr-facts > *")].map(x => x.textContent.trim()), btns: [...h.querySelectorAll(":scope > .btn, :scope > .pill")].map(x => x.textContent.trim()),
        left: [...f.querySelectorAll(".o01sr-fl [data-sec]")].map(x => x.dataset.sec), right: [...f.querySelectorAll(".o01sr-fr2 [data-sec]")].map(x => x.dataset.sec), not: (f.innerText.match(/Not scored yet/g) || []).length, set: !!f.querySelector('[data-sec="match"] [data-sr-setcrit]'),
        ct: [...f.querySelectorAll(".o01sr-ct")].map(x => [x.querySelector("a").textContent.trim(), x.querySelector("small").textContent.trim(), !!x.querySelector("[data-sr-copy]")]), links: [...f.querySelectorAll("[data-ct-link]")].map(x => x.textContent.trim()), w: f.getBoundingClientRect().width / innerWidth }; });
    await shot(pg, `profile-${W}`);
    await pg.click('[data-sr-fullbox] [data-sec="match"] [data-sr-setcrit]', { timeout: 2000 }).catch(e => miss.push("set the criteria")); await pg.waitForTimeout(400); const toPanel = await cnt(pg, "[data-sr-fullbox]") === 0 && await cnt(pg, "[data-crit-panel]") === 1;
    const facts = r ? r.facts.join("|") : "";
    line(!!r && r.name === "Maren Veltkamp" && r.role === "Senior Software Engineer at Wexbridge Energy" && r.marks.join() === "Open to work,Available now" && facts === "Antwerp, Belgium|15 years of experience|Dutch, English, French|Female · born 1984|From the paid people search|Found by this search" && r.btns.join("|") === "Skip|Add to the need|Back to the list"
      && r.left.join() === "about,exp,edu,skills" && r.right.join() === "match,contact" && r.not === 1 && r.set && JSON.stringify(r.ct) === JSON.stringify([["maren.v@example.com", "Personal, recommended", true], ["maren@wexbridge.example", "Professional", true], ["+44 7700 900006", "Mobile", true]]) && r.links.join("|") === "LinkedIn|GitHub" && r.w > 0.95 && toPanel && !pg.__errs.length,
      "SS-S10 the expanded profile as drawn: head with fact chips (gender and birth year from the source), Skip, Add to the need, Back to the list; About, Experience, Education, Skills; the match box says Not scored yet once with Set the criteria; one Contact box, each address once with a copy button" + at, { r, toPanel, miss, errs: pg.__errs }); await pg.close(); });
  /* ---------------- S11: motion, no coloured left edge, no sideways scroll, no page error ---------------- */
  if (want("S11")) await blk(["S11"], at, async () => { const pg = await page(W, H, { reduced: true }); await openItem(pg, ITEM()); await runNow(pg); await unscore(pg); await pg.waitForTimeout(300); await pg.click("[data-score-bar] [data-sr-setcrit]"); await pg.waitForTimeout(400);
    const still = await pg.evaluate(() => [".o01sr-v2 .o01sr-side>*", ".o01sr-sb"].map(q => { const e = document.querySelector(q); return e ? getComputedStyle(e).animationName : "none"; }));
    await pg.click("[data-sr-critx]"); await pg.click("[data-crit-line] .o01sr-crl-t"); await pg.waitForTimeout(300); const still2 = await pg.evaluate(() => { const e = document.querySelector(".o01sr-crl-rows"); return e ? getComputedStyle(e).animationName : "none"; });
    const geo = await pg.evaluate(() => { const sc = document.querySelector("#view .scr"), edge = [...document.querySelectorAll("#view *")].filter(e => { if (e.closest(".o01tb")) return false; /* the grey column rules of the table are lines between columns, not the edge of a box */ const s = getComputedStyle(e), l = parseFloat(s.borderLeftWidth); if (!l || s.borderLeftStyle === "none") return false;
        const t = parseFloat(s.borderTopWidth), r = parseFloat(s.borderRightWidth); return (l > t + 0.5 && l > r + 0.5) || (s.borderLeftColor !== s.borderTopColor && t > 0 && s.borderTopStyle !== "none" && e.getBoundingClientRect().height > 20); }).map(e => e.className).slice(0, 4);
      const bw = document.querySelector(".o01sr-bw"); return { page: document.documentElement.scrollWidth - innerWidth, scr: sc ? sc.scrollWidth - sc.clientWidth : 0, table: bw ? bw.scrollWidth - bw.clientWidth : 0, edge }; });
    line(still.every(x => x === "none") && still2 === "none" && geo.page <= 0 && geo.scr <= 0 && geo.table <= 0 && !geo.edge.length && !pg.__errs.length, "SS-S11 reduced motion: nothing moves; no coloured left edge; no sideways scroll; 0 page errors" + at, { still, still2, geo, errs: pg.__errs }); await pg.close(); });
}
const want2 = id => !ONLY || ONLY.includes("SS2") || ONLY.includes(id);
async function blk2(ids, at, fn) { try { await fn(); } catch (e) { ids.filter(id => want2(id) && !said.has(id + at.trim())).forEach(id => line(false, `${id} did not finish ${at.trim()}`, String(e).split("\n")[0].slice(0, 220))); } }
const OFFERS = [{ label: "ETCS", words: ["ETCS", "ERTMS", "signalling", "interlocking", "train control", "CBTC"] }, { label: "Rail", words: ["rail", "railway", "spoorweg", "ferroviaire"] }, { label: "Safety case", words: ["safety case", "SIL", "EN 50126"] }, { label: "Belgian rail", words: ["Infrabel", "SNCB", "NMBS"] }];
const REQ = ["software engineer", "software developer", "ingénieur logiciel"];
const WS2 = { available: true, ms: 900, notes: [], search: {}, fields: { loc: { inc: ["Belgium"] }, key: { inc: REQ, groups: [REQ], labels: ["software engineer"], more: OFFERS }, years: { range: { min: 5, max: null } } } };
/* the New search page with write-search, the count and the run faked in the server's shapes; returns the page and what it sent */
async function newSearch(W, H, o = {}) { const pg = await page(W, H, { found: o.found || 3995, extra: o.extra }), sent = { count: [], write: 0 };
  await pg.route("**/api/v3/ai/**", r => { if (/write-search/.test(r.request().url())) { sent.write++; return r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(o.ws || WS2) }); } return r.fulfill({ status: 200, contentType: "application/json", body: '{"available":false}' }); });
  await pg.route("**/api/v3/autocomplete", r => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ source: "intent-1", live: true, fields: [], identified: [], session: "00000000-0000-4000-8000-000000000001" }) }));
  await pg.route("**/api/v3/people-search/count", async r => { try { sent.count.push(JSON.parse(r.request().postData() || "{}")); } catch (e) { sent.count.push(null); } if (o.slow) await new Promise(z => setTimeout(z, o.slow)); r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ total: o.found || 3995, line: "" }) }).catch(() => {}); });
  const scope = "ss2" + Date.now().toString(36).slice(-6); pg.__scope = scope;
  await pg.goto(APP_BASE + `?view=o01-search&store=${scope}&nopdl=1&chrome=0`, { waitUntil: "load" }); await pg.waitForTimeout(900); await pg.evaluate(() => { window.__appPdlAsk = true; window.__appPdlCountAsk = true; });
  if (o.read !== false) { await pg.fill("[data-s-q]", "A software engineer with at least 5 years in Belgium, rail signalling a plus"); await pg.locator("[data-s-q]").dispatchEvent("input"); await pg.waitForTimeout(400); await pg.click(".o01bx [data-s-run]");
    await pg.waitForSelector("[data-s-read]", { timeout: 8000 }); await pg.waitForSelector('[data-count-state="fresh"]', { timeout: 4000 }).catch(() => {}); }
  return { pg, sent }; }
const kgN = (pg, root) => pg.evaluate(r => ({ req: document.querySelectorAll(r + " [data-kg]").length, off: document.querySelectorAll(r + " [data-kw-offer]").length, offT: [...document.querySelectorAll(r + " [data-kw-offer]")].map(x => x.textContent.replace(/\s+/g, " ").trim()) }), root);
for (const [W, H] of SIZES) {
  const at = ` (${W}x${H})`;
  /* A1: the profile's six facts on one line at 1440, the avatar at the drawn 64 px */
  if (want2("SS2-A1")) await blk2(["SS2-A1"], at, async () => { const pg = await page(W, H); await openItem(pg, ITEM()); await runNow(pg); await unscore(pg); await pg.waitForTimeout(300);
    await pg.click('.o01tb.ppl [data-sr-person]:has-text("Maren Veltkamp") .who .t'); await pg.waitForTimeout(400); await pg.click("aside.o01sr-pp [data-sr-full]"); await pg.waitForTimeout(500);
    const r = await pg.evaluate(() => { const f = [...document.querySelectorAll("[data-sr-fullbox] .o01sr-facts > *")], a = document.querySelector("[data-sr-fullbox] .o01sr-fh > .av").getBoundingClientRect(); return { n: f.length, tops: [...new Set(f.map(x => Math.round(x.getBoundingClientRect().top)))], av: [Math.round(a.width), Math.round(a.height)] }; });
    if (W === 1440) await shot(pg, "r2-profile-head-1440"); else await shot(pg, "r2-profile-head-1280");
    line(r.n === 6 && (W !== 1440 || r.tops.length === 1) && r.av[0] === 64 && r.av[1] === 64 && !pg.__errs.length, "SS2-A1 the profile's six facts share one line at 1440, the avatar is 64 px as drawn" + at, r); await pg.close(); });
  /* A2, A3: the table of a search: no "Not stated" in an Availability cell; every overflow mark holds its number and is seen whole */
  if (want2("SS2-A2") || want2("SS2-A3")) await blk2(["SS2-A2", "SS2-A3"], at, async () => { const pg = await page(W, H); await go(pg, "view=o01-searches&state=one"); await pg.waitForTimeout(500);
    const r = await pg.evaluate(() => { const cells = [...document.querySelectorAll(".o01tb.ppl [data-sr-person] .c-status")].map(c => c.innerText.trim());
      const marks = [...document.querySelectorAll(".o01tb.ppl .o01sr-ch.more")].filter(m => !m.hidden && m.offsetWidth).map(m => { const c = m.closest(".bc"), cr = c.getBoundingClientRect(), mr = m.getBoundingClientRect(); return { t: m.textContent.trim(), cut: m.scrollWidth > m.clientWidth + 1 || mr.right > cr.right - (parseFloat(getComputedStyle(c).paddingRight) || 0) + 1 }; });
      return { n: cells.length, stated: cells.filter(t => /not stated/i.test(t)).length, marks: marks.length, bad: marks.filter(m => !/^\+\d+$/.test(m.t) || m.cut) }; });
    if (want2("SS2-A2")) line(r.n > 0 && r.stated === 0, "SS2-A2 no Availability cell holds the words Not stated" + at, r);
    if (want2("SS2-A3")) line(r.marks > 0 && !r.bad.length && !pg.__errs.length, "SS2-A3 no cell of the table holds an overflow mark without its number, and none is cut" + at, r); await pg.close(); });
  /* A4, A5: the new search with no need head, Searches in the breadcrumb, the box on the left column's width; Ask AI and New search in the top bar of both pages */
  if (want2("SS2-A4") || want2("SS2-A5")) await blk2(["SS2-A4", "SS2-A5"], at, async () => { const { pg } = await newSearch(W, H);
    const r = await pg.evaluate(() => { const bx = document.querySelector(".o01s .o01box").getBoundingClientRect(), col = document.querySelector(".o01s .o01sm").getBoundingClientRect(), side = document.querySelector(".o01s .o01sa").getBoundingClientRect(), top = [...document.querySelectorAll(".top .btn")].filter(b => b.offsetWidth).map(b => b.textContent.replace(/[⌘J\s]+$/g, "").trim());
      return { head: !!document.querySelector(".o01s header.o01nh"), crumb: [...document.querySelectorAll(".top .crumbs a, .top .crumbs b")].map(x => x.textContent.trim()), edges: [Math.round(bx.left - col.left), Math.round(col.right - bx.right)], side: Math.round(side.width), top }; });
    await shot(pg, `r2-new-search-${W}`);
    const r2 = await (async () => { await openItem(pg, ITEM()); return pg.evaluate(() => [...document.querySelectorAll(".top .btn")].filter(b => b.offsetWidth).map(b => b.textContent.replace(/[⌘J\s]+$/g, "").trim())); })();
    if (want2("SS2-A4")) line(!r.head && r.crumb.join(">").endsWith("Searches>New search") && r.edges.every(e => Math.abs(e) <= 1) && Math.abs(r.side - 330) <= 1, "SS2-A4 the new search has no need head; the breadcrumb holds Searches; the box spans the left column; the side column is 330 px" + at, r);
    if (want2("SS2-A5")) line(!r.top.some(t => /^Ask AI/.test(t)) && r.top.includes("New search") && !r2.some(t => /^Ask AI/.test(t)) && r2.includes("New search") && !pg.__errs.length, "SS2-A5 the top bar of the new search and of the page of a search holds New search and no Ask AI" + at, { newSearch: r.top, page: r2 }); await pg.close(); });
  /* B1 to B4: a run has a maximum */
  if (["SS2-B1", "SS2-B2", "SS2-B3", "SS2-B4"].some(want2)) await blk2(["SS2-B1", "SS2-B2", "SS2-B3", "SS2-B4"], at, async () => {
    const few = await newSearch(W, H, { found: 38 }), fewT = await few.pg.evaluate(() => (document.querySelector("[data-s-read] .o01s-rn") || {}).innerText.replace(/\s+/g, " ").trim()); await few.pg.close();
    const { pg } = await newSearch(W, H, { extra: [{ ...P[1], id: "inv-9", name: "Lotte Vermaelen", linkedin: "" }] });
    const manyT = await pg.evaluate(() => (document.querySelector("[data-s-read] .o01s-rn") || {}).innerText.replace(/\s+/g, " ").trim()), opts = await pg.evaluate(() => (document.querySelector("[data-s-read] [data-s-max]") || {}).tagName); 
    if (want2("SS2-B1")) line(manyT === "3,995 people match. This run takes the first 100: 100 credits." && fewT === "38 people match. A run takes all of them: 38 credits.", "SS2-B1 beside the run button: how many match and how many this run takes" + at, { manyT, fewT });
    await setMax(pg, "250"); await pg.waitForTimeout(200); const ask250 = await cnt(pg, "[data-s-ask]"); await setMax(pg, "1000"); await pg.waitForTimeout(200); const t1000 = await txt(pg, "[data-s-take]");
    await setMax(pg, "500"); await pg.waitForTimeout(200); await pg.click("[data-s-read] [data-s-go]"); await pg.waitForTimeout(250);
    const ask = (await txt(pg, "[data-s-ask]")).replace(/\s+/g, " ").trim(); await pg.click("[data-s-ask] [data-s-cancel]"); await pg.waitForTimeout(200); const none = pg.__bodies.length === 0 && await cnt(pg, "[data-s-ask]") === 0;
    await pg.click("[data-s-read] [data-s-go]"); await pg.waitForTimeout(200); await pg.click("[data-s-ask] [data-s-gook]"); await pg.waitForTimeout(1800); const b1 = pg.__bodies[0] || {};
    if (want2("SS2-B2")) line(opts === "INPUT" && ask250 === 0 && t1000 === "This run takes the first 1,000: 1,000 credits.", "SS2-B2 a number field sets the maximum (renidly-full round 2 G1; was a menu of 100, 250, 500, 1,000)" + at, { opts, ask250, t1000 });
    if (want2("SS2-B3")) line(ask === "Take 500 people for 500 credits? Cancel Run" && none && b1.max === 500, "SS2-B3 above 250 the run asks once more; Cancel sends nothing; Run sends max 500" + at, { ask, none, max: b1.max });
    const foot = await txt(pg, "[data-run-read]"), btn = await txt(pg, "[data-sr-more]"); await pg.click("[data-sr-more]"); await pg.waitForTimeout(1500); const b2 = pg.__bodies[pg.__bodies.length - 1] || {}, rows = await cnt(pg, ".o01tb.ppl [data-sr-person]");
    if (want2("SS2-B4")) line(foot === "4 of 3,995 people read" && /Read 100 more/.test(btn) && b2.runId === "run-inv-1" && b2.max === 104 && rows === 5 && !pg.__errs.length, "SS2-B4 the foot says how many were read of how many found and offers Read 100 more, which asks the same run with a higher max" + at, { foot, btn, more: { runId: b2.runId, max: b2.max }, rows }); await pg.close(); });
  /* C1 to C4: required and offered keyword groups */
  if (["SS2-C1", "SS2-C2", "SS2-C3", "SS2-C4"].some(want2)) await blk2(["SS2-C1", "SS2-C2", "SS2-C3", "SS2-C4"], at, async () => { const { pg, sent } = await newSearch(W, H, { slow: 1200 });
    const B = "[data-s-read]", c0 = await kgN(pg, B); await shot(pg, `r2-keywords-offered-${W}`);
    const n0 = sent.count.length; await pg.click(`${B} [data-kw-offer]:has-text("ETCS")`); await pg.waitForTimeout(150); const stale = await cnt(pg, '[data-count-state="stale"]') === 1 && await cnt(pg, "[data-s-count3]") === 0;
    const c1 = await kgN(pg, B); await pg.waitForSelector('[data-count-state="fresh"]', { timeout: 4000 }).catch(() => {}); const cb = sent.count[sent.count.length - 1], cg = cb && cb.criteria && cb.criteria.fields && cb.criteria.fields.key;
    await pg.click(`${B} [data-kw-gdel="1"]`); await pg.waitForTimeout(300); const c2 = await kgN(pg, B);
    if (want2("SS2-C4")) line(stale && sent.count.length > n0, "SS2-C4 a click on an offered chip marks the count out of date, then it is counted again" + at, { stale, counts: sent.count.length - n0 });
    await pg.waitForSelector('[data-count-state="fresh"]', { timeout: 4000 }).catch(() => {});
    await pg.click(`${B} [data-s-go]`); await pg.waitForTimeout(1800); const rb = (pg.__bodies[0] || {}).criteria || {}, rk = rb.fields && rb.fields.key;
    const lineT = await pg.evaluate(() => ({ key: ((document.querySelector('[data-crit-line] [data-cl="key"]') || {}).innerText || "").replace(/\s+/g, " ").trim(), nar: ((document.querySelector("[data-kw-narrow-n]") || {}).innerText || "").trim() }));
    await pg.click("[data-kw-narrow-n]"); await pg.waitForTimeout(400); const P0 = "[data-crit-open]", p0 = await kgN(pg, P0), keyRow = await pg.evaluate(() => { const k = document.querySelector('[data-crit-open] [data-cl-row="key"]'); if (!k) return false; const r = k.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; });
    await shot(pg, `r2-keywords-offered-page-${W}`);
    await pg.click(`${P0} [data-kw-offer]:has-text("Rail")`); await pg.waitForTimeout(300); const p1 = await kgN(pg, P0); await pg.click(`${P0} [data-kw-gdel="1"]`); await pg.waitForTimeout(300); const p2 = await kgN(pg, P0);
    if (want2("SS2-C1")) line(c0.req === 1 && c0.off === 4 && c0.offT[0] === "ETCS · 6" && c1.req === 2 && c1.off === 3 && c2.req === 1 && c2.off === 4 && p0.req === 1 && p0.off === 4 && p1.req === 2 && p1.off === 3 && p2.req === 1 && p2.off === 4,
      "SS2-C1 the Keywords row: 1 required group and 4 dashed chips (Narrow with); a click makes 2 and 3; removing it brings 1 and 4 back; in the box and in the opened criteria" + at, { c0, c1, c2, p0, p1, p2 });
    if (want2("SS2-C2")) line(lineT.key.includes("software engineer") && lineT.nar === "4 to narrow" && keyRow, "SS2-C2 the criteria line shows the required group and 4 to narrow; a click opens the criteria on the Keywords row" + at, { ...lineT, keyRow });
    await pg.evaluate(() => window.AppStore.flush()); await pg.reload({ waitUntil: "load" }); await pg.waitForTimeout(1200);
    const afterR = { nar: ((await txt(pg, "[data-kw-narrow-n]")) || "").trim() }; await pg.click("[data-crit-line] .o01sr-crl-t").catch(() => {}); await pg.waitForTimeout(400); Object.assign(afterR, await kgN(pg, "[data-crit-open]"));
    if (want2("SS2-C3")) line(afterR.nar === "4 to narrow" && afterR.req === 1 && afterR.off === 4 && cg && cg.groups.length === 2 && JSON.stringify(cg.groups[0]) === JSON.stringify(REQ) && !cg.more && rk && JSON.stringify(rk.groups) === JSON.stringify([REQ]) && JSON.stringify(rk.inc) === JSON.stringify(REQ) && !rk.more && !pg.__errs.length,
      "SS2-C3 after a reload the same state shows; the count and the run requests hold the required groups only" + at, { afterR, count: cg && { groups: cg.groups, more: !!cg.more }, run: rk && { groups: rk.groups, inc: rk.inc, more: !!rk.more }, errs: pg.__errs }); await pg.close(); });
}
/* ================= part E: every way into a new search ends in the read box, "Run the search" the one next click, nothing stored before it ================= */
for (const [W, H] of SIZES) { const at = ` (${W}x${H})`;
  if (want2("SS2-E2")) await blk2(["SS2-E2"], at, async () => { const pg = await page(W, H); const out = {};
    for (const w of ["manual", "boolean", "jd", "similar"]) { await go(pg, `view=o01-search&state=${w}`); await pg.waitForTimeout(300);
      if (w === "jd") { await pg.click('[data-s-jd="paste"]'); await pg.waitForTimeout(300); await pg.fill("[data-s-jdq]", "Invented job text: a rail planner in Ghent with 5 years"); await pg.locator("[data-s-jdq]").dispatchEvent("input"); await pg.waitForTimeout(300); }
      const n0 = await pg.evaluate(() => window.O01X.searches.length); await pg.click(".o01sheet [data-s-run]"); for (let t = 0; t < 40 && !(await cnt(pg, "[data-s-read]")); t++) await pg.waitForTimeout(150);
      out[w] = await pg.evaluate(n0 => ({ view: new URLSearchParams(location.search).get("view"), read: !!document.querySelector("[data-s-read]"), go: document.querySelectorAll("[data-s-read] [data-s-go]").length, confirm: document.querySelectorAll("[data-c-run]").length, stored: window.O01X.searches.length - n0, groups: document.querySelectorAll("[data-s-read] [data-kg]").length, rows: document.querySelectorAll("[data-s-read] [data-cl-row]").length }), n0);
      if (w === "manual") { await pg.click("[data-s-read] [data-s-go]"); await pg.waitForTimeout(900); out.after = await pg.evaluate(() => { const X = window.O01X, it = X.searches[X.searches.length - 1]; return { scr: (document.querySelector("#view .scr") || {}).className, way: it.way, n: Object.keys(it.fields || {}).length }; }); } }
    const ok = ["manual", "boolean", "jd", "similar"].every(w => out[w].view === "o01-search" && out[w].read && out[w].go === 1 && !out[w].confirm && out[w].stored === 0) && out.boolean.groups >= 2 && /v-o01-searches/.test(out.after.scr) && out.after.way === "manual" && out.after.n > 0;
    if (W === 1440) await shot(pg, "e2-way-read-1440");
    line(ok && !pg.__errs.length, "SS2-E2 Select manually, Boolean, a pasted job description and Find similar each end in the read box (no confirm page, nothing stored); Run the search stores it" + at, { ...out, errs: pg.__errs }); await pg.close(); });
}
/* ================= part G: SS3, six small faults. SS_ONLY=SS3 runs this group alone ================= */
const want3 = id => !ONLY || ONLY.includes("SS3") || ONLY.includes(id);
async function blk3(ids, at, fn) { try { await fn(); } catch (e) { ids.filter(id => want3(id) && !said.has(id + at.trim())).forEach(id => line(false, `${id} did not finish ${at.trim()}`, String(e).split("\n")[0].slice(0, 220))); } }
const gopen = async (pg, q) => { await pg.goto(APP_BASE + "?" + q + "&nostore=1&nopdl=1", { waitUntil: "load" }); await pg.waitForTimeout(900); }; /* with the top bar (breadcrumb) */
const SITEM = (name, need, extra) => ({ name, src: "LinkedIn", ic: "linkedin", sched: "Once, 7 December", f: { rep: "once", n: 1, date: "7 December", at: "09:00" }, found: 0, fresh: 0, state: "Done", last: "Today 01:07",
  at: new Date().toISOString(), need, named: true, crit: [{ id: "loc", l: "Locations", ic: "map-pin", inc: ["Belgium"], exc: [] }], ...(extra || {}) });
const LONG = { ...P[0], id: "inv-5", name: "Invented Person With A Very Long Double Barrelled Family Name Indeed", linkedin: "linkedin.com/in/invented-long-name" };
for (const [W, H] of SIZES) { const at = ` (${W}x${H})`;
  /* G1: each line of New search's "Searches of this need" opens its own search */
  if (want3("SS3-G1")) await blk3(["SS3-G1"], at, async () => { const pg = await page(W, H); await gopen(pg, "view=o01-search");
    await pg.evaluate(([a, b2]) => { const X = window.O01X, nd = X.openPlace(); X.searches.push(a, b2); X.searches[X.searches.length - 2].need = nd; X.searches[X.searches.length - 1].need = nd; window.APP.redraw(); }, [SITEM("Invented search one", 0), SITEM("Invented search two", 0)]);
    await pg.waitForTimeout(500);
    const card = pg.locator('.o01set:has(h3:text-is("Searches of this need"))'), lines = await card.locator("a.li").evaluateAll(as => as.map(a => ({ t: a.innerText.split("\n")[0], arg: a.getAttribute("data-arg") })));
    if (W === 1440) await shot(pg, "g1-new-search-list-1440");
    await card.locator('a.li:has-text("Invented search two")').first().click(); await pg.waitForTimeout(1400);
    const r = await pg.evaluate(() => ({ view: new URLSearchParams(location.search).get("view"), s: new URLSearchParams(location.search).get("s"), h1: (document.querySelector("#view .o01sr-sh1 h1") || {}).textContent || "", crumb: [...document.querySelectorAll(".top .crumbs a, .top .crumbs b")].map(x => x.textContent.trim()).pop() || "" }));
    if (W === 1440) await shot(pg, "g1-opened-second-1440");
    line(r.view === "o01-searches" && r.h1 === "Invented search two" && r.crumb === "Invented search two" && !pg.__errs.length, "SS3-G1 a click on the second line of Searches of this need opens the second search's page (its name in the breadcrumb)" + at, { lines, ...r, errs: pg.__errs }); await pg.close(); });
  /* G2: the Searches list's title says what it holds */
  if (want3("SS3-G2")) await blk3(["SS3-G2"], at, async () => { const pg = await page(W, H); await gopen(pg, "view=o01-searches&state=loaded");
    await pg.evaluate(([a, b2]) => { const X = window.O01X, nd = X.openPlace(), other = nd === 0 ? 1 : 0; a.need = nd; b2.need = other; X.searches.push(a, b2); window.APP.redraw(); }, [SITEM("Invented search of this need", 0), SITEM("Invented search of another need", 0)]);
    await pg.waitForTimeout(600);
    const r = await pg.evaluate(() => { const l = document.querySelector(".o01sr-lst"); return { title: (l && l.querySelector(".mh h3") || {}).textContent || "", rows: [...document.querySelectorAll(".o01sr-lst .o01sr-row .o01sr-nm b")].map(b => b.textContent), others: (document.querySelector("[data-sr-others]") || {}).textContent || "" }; });
    if (W === 1440) await shot(pg, "g2-searches-list-1440");
    line(r.title === "Searches of every need" && r.rows.includes("Invented search of this need") && r.rows.includes("Invented search of another need") && /other need/.test(r.others) && !pg.__errs.length, "SS3-G2 the list holds every stored search (drive-empty-view L2), so with a search of another need its title says Searches of every need and one line counts those of other needs" + at, { ...r, errs: pg.__errs }); await pg.close(); });
  /* G3: no chip of the criteria line (nor a row label when opened) shows a field's raw key, for every field id a stored search can hold */
  if (want3("SS3-G3")) await blk3(["SS3-G3"], at, async () => { const pg = await page(W, H); await go(pg, "view=o01-searches&state=loaded");
    const ids = await pg.evaluate(() => { const X = window.O01X, ids = [...new Set([...X.groups.map(g => g.id), "src", "yrs", "rules", "key", "loc", "lang", "years", "titles"])];
      const nd = X.openPlace(), base = { src: "LinkedIn", ic: "linkedin", sched: "Once, 7 December", f: { rep: "once", n: 1, date: "7 December", at: "09:00" }, found: 0, fresh: 0, state: "Done", last: "Today 01:07", need: nd, named: true };
      X.searches.push({ ...base, name: "Invented every field, crit", crit: ids.map(id => ({ id, inc: ["Invented value"], exc: [] })) });
      X.searches.push({ ...base, name: "Invented every field, fields", fields: Object.fromEntries(X.groups.map(g => [g.id, { inc: ["Invented value"], exc: [], range: null }])) });
      window.__g3 = [1, X.searches.length - 2, X.searches.length - 1]; return ids; });
    const seen = [], badL = [];
    for (const k of await pg.evaluate(() => window.__g3)) {
      await pg.evaluate(k => { history.replaceState(null, "", location.pathname + "?view=o01-searches&state=loaded&s=" + k + "&chrome=0&nostore=1&nopdl=1"); window.APP.setState("one"); }, k); await pg.waitForTimeout(700);
      if (k === 1 && W === 1440) await shot(pg, "g3-database-search-line-1440");
      const chips = await pg.evaluate(() => [...document.querySelectorAll("[data-crit-line] [data-cl]")].map(e => ({ id: e.dataset.cl, k: ((e.querySelector(".k") || {}).textContent || "").trim() })));
      if (await cnt(pg, "[data-crit-line]:not([data-crit-open]) .o01sr-crl-e")) { await pg.click("[data-crit-line] .o01sr-crl-e"); await pg.waitForTimeout(400); }
      const rws = await pg.evaluate(() => [...document.querySelectorAll("[data-crit-line] [data-cl-row]")].map(e => ({ id: e.dataset.clRow, k: ((e.querySelector(".lab") || {}).textContent || "").trim() })));
      if (await cnt(pg, "[data-crit-line][data-crit-open] .o01sr-crl-e")) { await pg.click("[data-crit-line][data-crit-open] .o01sr-crl-e"); await pg.waitForTimeout(300); }
      [...chips, ...rws].forEach(c => { seen.push(c.id); if (ids.includes(c.k.toLowerCase()) || c.k.toLowerCase() === String(c.id).toLowerCase() || !c.k) badL.push({ s: k, ...c }); }); }
    const missing = ids.filter(id => !seen.includes(id));
    line(!badL.length && seen.length > 0 && !pg.__errs.length, "SS3-G3 no chip or row of the criteria shows a field's raw key, for every field id a stored search can hold (the database search, a search of every id, a search of every field)" + at, { ids, bad: badL.slice(0, 12), notDrawn: missing, errs: pg.__errs }); await pg.close(); });
  /* G4: the LinkedIn mark right after the name, also for a long name cut with an ellipsis */
  if (want3("SS3-G4")) await blk3(["SS3-G4"], at, async () => { const pg = await page(W, H, { people: [...P.slice(0, 3), LONG].map(p => p.linkedin ? { ...p, linkedin: "https://www." + p.linkedin.replace(/^https?:\/\/(www\.)?/, "") } : p) }); /* the page links only a full https address */ await openItem(pg, ITEM()); await runNow(pg); await unscore(pg); await pg.waitForTimeout(400);
    const r = await pg.evaluate(() => [...document.querySelectorAll(".o01tb.ppl [data-sr-person]")].filter(x => !x.hidden).map(x => { const e = x.querySelector(".who .nm .e"), m = x.querySelector(".who .o01sr-li"), c = x.querySelector(".who"); if (!e || !m) return null;
      const a = e.getBoundingClientRect(), b2 = m.getBoundingClientRect(), cr = c.getBoundingClientRect(); return { name: e.textContent.slice(0, 24), cut: e.scrollWidth > e.clientWidth + 1, gap: Math.round(b2.left - a.right), markW: Math.round(b2.width), inCell: b2.right <= cr.right + 0.5 }; }).filter(Boolean));
    await shot(pg, `g4-table-rows-${W}`);
    console.log("    SS3-G4 values" + at + " " + JSON.stringify(r));
    line(r.length >= 2 && r.some(x => x.cut) && r.every(x => x.gap >= 0 && x.gap <= 12 && x.markW > 0 && x.inCell) && !pg.__errs.length, "SS3-G4 the LinkedIn mark stands 12 px or less after the name, also after a long name cut with an ellipsis, and stays visible" + at, { rows: r, errs: pg.__errs }); await pg.close(); });
  /* G5: the read box's run line on one row with the longest count text */
  if (want3("SS3-G5")) await blk3(["SS3-G5"], at, async () => { const { pg } = await newSearch(W, H, { found: 1234567 });
    await setMax(pg, "1000").catch(() => {}); await pg.waitForTimeout(500);
    const r = await pg.evaluate(() => { const q = s => { const e = document.querySelector("[data-s-read] " + s); if (!e) return null; const b2 = e.getBoundingClientRect(); return { top: Math.round(b2.top), mid: Math.round(b2.top + b2.height / 2), h: Math.round(b2.height) }; };
      return { count: (document.querySelector("[data-s-read] .o01s-rn") || {}).innerText, rn: q(".o01s-rn"), max: q(".o01s-max"), go: q(".o01s-go") }; });
    if (W === 1280) await shot(pg, "g5-run-line-1280");
    const tops = [r.rn, r.max, r.go].filter(Boolean).map(x => x.top);
    console.log("    SS3-G5 values" + at + " " + JSON.stringify(r));
    line(!!r.max && !!r.go && !!r.rn && Math.abs(r.max.mid - r.go.mid) <= 4 && r.rn.top >= Math.max(r.max.top + r.max.h, r.go.top + r.go.h) - 1 && /1,234,567/.test(r.count || "") && !pg.__errs.length, "SS3-G5 Take at most and Run the search share one row; the count sits on its own line under them (renidly-full round 2: the typed field is wider than the menu; was: all three on one row)" + at, { ...r, errs: pg.__errs }); await pg.close(); });
}
/* ================= part H: SS4, the outside judge's faults against the drawings. SS_ONLY=SS4 runs this group alone ================= */
const want4 = id => !ONLY || ONLY.includes("SS4") || ONLY.includes(id);
async function blk4(ids, at, fn) { try { await fn(); } catch (e) { ids.filter(id => want4(id) && !said.has(id + at.trim())).forEach(id => line(false, `${id} did not finish ${at.trim()}`, String(e).split("\n")[0].slice(0, 220))); } }
/* every text node of a box: its line boxes stay inside its own element, or that element ends in an ellipsis and carries the whole text as a tip */
const textOut = (pg, sel) => pg.evaluate(sel => { const root = document.querySelector(sel); if (!root) return { found: false };
  const W = innerWidth, H = innerHeight, rb = root.getBoundingClientRect(), bad = [];
  const tw = document.createTreeWalker(root, NodeFilter.SHOW_TEXT); let n;
  while ((n = tw.nextNode())) { const t = n.textContent.trim(); if (!t) continue; const el = n.parentElement; if (!el || !el.offsetWidth) continue;
    const cs = getComputedStyle(el); if (cs.visibility === "hidden") continue; const eb = el.getBoundingClientRect(), r = document.createRange(); r.selectNodeContents(n);
    const rs = [...r.getClientRects()]; const out = rs.some(x => x.right > eb.right + 1.5 || x.left < eb.left - 1.5);
    if (!out) continue; const tipped = !!el.closest("[data-tip],[title]"); if (cs.textOverflow === "ellipsis" && tipped) continue;
    bad.push({ text: t.slice(0, 60), tag: el.tagName.toLowerCase() + (el.className ? "." + String(el.className).split(" ")[0] : ""), elR: Math.round(eb.right), textR: Math.round(Math.max(...rs.map(x => x.right))), ellipsis: cs.textOverflow === "ellipsis", tipped }); }
  const ov = document.querySelector(".o01ov"), ob = ov && ov.getBoundingClientRect(), ocs = ov && getComputedStyle(ov);
  return { found: true, box: [Math.round(rb.left), Math.round(rb.top), Math.round(rb.right), Math.round(rb.bottom)], inside: rb.left >= -0.5 && rb.top >= -0.5 && rb.right <= W + 0.5 && rb.bottom <= H + 0.5, bad,
    backdrop: ov ? { box: [Math.round(ob.left), Math.round(ob.top), Math.round(ob.right), Math.round(ob.bottom)], whole: ob.left <= 0 && ob.top <= 0 && ob.right >= W && ob.bottom >= H, blur: /blur/.test([ocs.backdropFilter, ocs.webkitBackdropFilter, getComputedStyle(ov, "::backdrop").backdropFilter, getComputedStyle(ov, "::backdrop").webkitBackdropFilter, getComputedStyle(ov, "::backdrop").filter].join(" ")), top: ov.matches(":popover-open") || ov.matches(":modal") || getComputedStyle(ov).zIndex, n: document.querySelectorAll(".o01ov").length } : null }; }, sel);
const LONGITEM = () => ({ ...ITEM(), name: "A software engineer with at least 5 years of experience in Belgium who has worked in startups and scale-ups of the Benelux", named: true });
for (const [W, H] of SIZES) { const at = ` (${W}x${H})`;
  /* H1: Set the criteria open: the drawn columns, whole; Contact marks whole; no floating pill over a cell */
  if (want4("SS4-H1")) await blk4(["SS4-H1"], at, async () => { const pg = await page(W, H); await openItem(pg, ITEM()); await runNow(pg); await unscore(pg); await pg.waitForTimeout(300);
    await pg.click(".o01sr-res [data-sr-setcrit]"); await pg.waitForTimeout(900);
    const r = await pg.evaluate(() => { const bw = document.querySelector(".o01sr-res .o01bw"), b = bw.getBoundingClientRect(), heads = [...document.querySelectorAll(".o01sr-res .o01tr.th > .bc")].map(c => { const x = c.getBoundingClientRect(); return { t: c.innerText.trim().replace(/\s+/g, " "), l: Math.round(x.left), r: Math.round(x.right), inside: x.left >= b.left - 0.5 && x.right <= b.right + 0.5 }; }).filter(h => h.t);
      const ci = [...document.querySelectorAll(".o01sr-res [data-sr-person] .o01sr-ci")].filter(x => x.offsetWidth).map(x => { const y = x.getBoundingClientRect(), e = document.elementFromPoint(y.left + y.width / 2, y.top + y.height / 2); return { whole: y.left >= b.left - 0.5 && y.right <= b.right + 0.5, hit: !!(e && x.contains(e)) }; });
      const mc = document.querySelector(".o01sr-res .o01nt-mc"), mcShown = !!(mc && !mc.hidden && mc.offsetWidth), note = document.querySelector("[data-sr-colsout]");
      return { tableR: Math.round(b.right), heads, contact: ci.length, contactWhole: ci.every(x => x.whole), contactHit: ci.every(x => x.hit), pill: mcShown, note: note && !note.hidden ? note.textContent : "" }; });
    await shot(pg, `h1-set-criteria-${W}`);
    const want = W === 1440 ? ["Person", "Availability", "Score", "Current role", "Search words found", "Contact"] : ["Person", "Availability", "Score", "Current role"];
    const ok = want.every(w => r.heads.some(h => h.t.replace(/[↑↓]/g, "").trim() === w && h.inside)) && (W !== 1440 || (r.heads.map(h => h.t.replace(/[↑↓]/g, "").trim()).join("|") === want.join("|") && r.contact > 0 && r.contactWhole && r.contactHit)) && (W === 1440 || /out of view/.test(r.note)) && !r.pill && !pg.__errs.length;
    line(ok, "SS4-H1 Set the criteria open: the drawn columns are whole inside the table, the Contact marks whole and clickable, no pill floats over a cell; columns out of view are told in the head line" + at, { ...r, errs: pg.__errs });
    console.log("    SS4-H1 values" + at + " " + JSON.stringify(r)); await pg.close(); });
  /* H2: every popup and sheet of the search pages: whole in the window, no text out of its box, one blurred backdrop over everything */
  if (want4("SS4-H2")) await blk4(["SS4-H2"], at, async () => { const out = {};
    { const pg = await page(W, H); await openItem(pg, LONGITEM()); await pg.click(".o01sr-sh1 [data-sr-sched]"); await pg.waitForTimeout(700); out.schedule = await textOut(pg, ".o01sheet"); if (W === 1440) await shot(pg, "h2-schedule-1440"); else await shot(pg, "h2-schedule-1280");
      await pg.keyboard.press("Escape"); await pg.click("[data-sr-shut]").catch(() => {}); await pg.waitForTimeout(300);
      await pg.click(".o01sr-sh1 [data-sr-ren]"); await pg.waitForTimeout(300); out.rename = await textOut(pg, ".o01sr-sh1"); out.rename.backdrop = "inline field, no popup"; await pg.keyboard.press("Escape"); await pg.waitForTimeout(300);
      await pg.click("[data-sr-cols]"); await pg.waitForTimeout(300); out.columns = await textOut(pg, "[data-cols-menu]"); out.columns.backdrop = "menu, no backdrop"; await pg.click("[data-sr-cols]"); await pg.waitForTimeout(200);
      await pg.click("[data-crit-line] .o01sr-crl-e"); await pg.waitForTimeout(400); await pg.click("[data-sr-fields]"); await pg.waitForTimeout(700); out.fields = await textOut(pg, ".o01sheet"); await shot(pg, `h2-fields-${W}`); await pg.close(); }
    { const pg = await page(W, H); await go(pg, "view=o01-searches&state=loaded"); await pg.evaluate(it => { window.O01X.searches.push(it); window.APP.redraw(); }, LONGITEM()); await pg.waitForTimeout(500);
      await pg.click(".o01sr-lst [data-sr-sched]"); await pg.waitForTimeout(700); out.scheduleList = await textOut(pg, ".o01sheet"); await pg.close(); }
    for (const w of ["manual", "boolean", "jd", "similar"]) { const pg = await page(W, H); await go(pg, `view=o01-search&state=${w}`); await pg.waitForTimeout(400); out["new-" + w] = await textOut(pg, ".o01sheet"); if (w === "manual") await shot(pg, `h2-new-manual-${W}`); await pg.close(); }
    const sheets = ["schedule", "scheduleList", "fields", "new-manual", "new-boolean", "new-jd", "new-similar"];
    const okAll = Object.entries(out).every(([k, v]) => v.found && v.inside && !v.bad.length) && sheets.every(k => out[k].backdrop && out[k].backdrop.whole && out[k].backdrop.blur && out[k].backdrop.n === 1);
    line(okAll, "SS4-H2 every popup and sheet of the search pages is whole in the window, no text runs out of its box (a cut line ends in an ellipsis with a tip), one blurred backdrop over the whole window" + at, Object.fromEntries(Object.entries(out).map(([k, v]) => [k, { inside: v.inside, bad: (v.bad || []).slice(0, 4), backdrop: v.backdrop }])));
    console.log("    SS4-H2 values" + at + " " + JSON.stringify(Object.fromEntries(Object.entries(out).map(([k, v]) => [k, { box: v.box, inside: v.inside, bad: (v.bad || []).length, backdrop: v.backdrop }])))); });
}
/* SS4, H3 to H14: motion, reaction and the drawn details */
const v4 = (id, at, v) => console.log(`    ${id} values${at} ${JSON.stringify(v)}`);
for (const [W, H] of SIZES) { const at = ` (${W}x${H})`;
  if (["SS4-H3", "SS4-H6", "SS4-H7", "SS4-H9", "SS4-H10", "SS4-H11", "SS4-H12", "SS4-H13"].some(want4)) await blk4(["SS4-H3", "SS4-H6", "SS4-H7", "SS4-H9", "SS4-H10", "SS4-H11", "SS4-H12", "SS4-H13"], at, async () => {
    const pg = await page(W, H); await openItem(pg, ITEM()); await runNow(pg); await unscore(pg); await pg.click("[data-sr-later]").catch(() => {}); await pg.waitForTimeout(500);
    if (want4("SS4-H9")) { const r = await pg.evaluate(() => { const t = document.querySelector("[data-sr-headtile]") || document.querySelector(".o01sr-sh1 .tile"), cs = t && getComputedStyle(t); return { icon: t && (t.querySelector("svg") || {}).dataset ? t.querySelector("svg").dataset.lucide : "", bg: cs && cs.backgroundColor, meta: ((document.querySelector(".o01sr-sh1 .tt small") || {}).innerText || "").replace(/\s+/g, " ") }; });
      v4("SS4-H9", at, r); line(r.icon === "search" && /LinkedIn/.test(r.meta) && r.bg !== "rgba(0, 0, 0, 0)", "SS4-H9 the head tile is the search glass in a blue square; the source stays in the meta line" + at, r); }
    if (want4("SS4-H10")) { const r = await pg.evaluate(() => { const c = [...document.querySelectorAll(".o01sr-res .o01tr.th > .bc")].find(x => /Search words found/.test(x.innerText)); if (!c) return null; const rg = document.createRange(); rg.selectNodeContents(c); const tops = new Set([...rg.getClientRects()].filter(x => x.width > 1).map(x => Math.round(x.top))); const cb = c.getBoundingClientRect(); return { lines: tops.size, text: c.innerText.trim(), cut: c.scrollWidth > c.clientWidth + 1, w: Math.round(cb.width) }; });
      v4("SS4-H10", at, r); line(!!r && r.lines === 1 && !r.cut, "SS4-H10 the column head Search words found holds on one line, not cut" + at, r); }
    if (want4("SS4-H11")) { const r = await pg.evaluate(() => ({ left: ((document.querySelector(".o01sr-res .o01sr-meta [data-pdl]") || {}).innerText || "").trim(), read: ((document.querySelector(".o01sr-res [data-run-read]") || {}).innerText || "").trim(), right: ((document.querySelector(".o01sr-res [data-sr-lines]") || {}).innerText || "").trim() }));
      v4("SS4-H11", at, r); line(/^\d+ real profiles from the paid people search$/.test(r.left) && /^Lines \d+ to \d+ of \d+$/.test(r.right), "SS4-H11 the foot reads N real profiles from the paid people search, and Lines a to b of N" + at, r); }
    if (want4("SS4-H12")) { const r = await pg.evaluate(() => { const hs = [...document.querySelectorAll(".o01sr-res .o01tr.th > .bc")], rule = c => { const cs = getComputedStyle(c); return parseFloat(cs.borderRightWidth) > 0 && cs.borderRightStyle !== "none" ? cs.borderRightWidth : /inset -1px 0px|-1px 0px 0px 0px inset/.test(cs.boxShadow) ? "shadow" : ""; };
        const rules = hs.map(c => [c.innerText.trim().replace(/[↑↓]/g, "").trim() || (c.querySelector("input") ? "tick" : "?"), rule(c)]).filter(x => x[1]); const sug = document.querySelector("[data-crit-line] [data-cl-sug] svg"); return { rules, sugIcon: sug ? sug.dataset.lucide : "" }; });
      v4("SS4-H12", at, r); line(r.rules.length === 1 && r.rules[0][0] === "Score" && r.sugIcon === "users", "SS4-H12 one column rule, after Score; the criteria line's suggestion carries the people icon" + at, r); }
    if (want4("SS4-H6")) { const r = {}; for (const q of ['[data-sr-tg]:not(.on)', '.o01sr-seg button:not(.on)']) { const el = pg.locator(q).first(); const a = await el.evaluate(e => getComputedStyle(e).backgroundColor); await el.hover(); await pg.waitForTimeout(250); const b2 = await el.evaluate(e => getComputedStyle(e).backgroundColor); r[q] = [a, b2]; await pg.mouse.move(5, 5); await pg.waitForTimeout(150); }
      v4("SS4-H6", at, r); line(Object.values(r).every(([a, b2]) => a !== b2), "SS4-H6 the filter chips and the segments show a hover state" + at, r); }
    if (want4("SS4-H7")) { const r = await pg.evaluate(() => [...document.querySelectorAll(".o01sr-res .o01tb.ppl [data-sr-person] *")].filter(e => e.children.length === 0 && e.offsetWidth && e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).textOverflow === "ellipsis").map(e => ({ t: e.textContent.trim().slice(0, 40), tip: !!e.closest("[data-tip],[title]") })));
      v4("SS4-H7", at, { cut: r.length, noTip: r.filter(x => !x.tip) }); line(r.length > 0 && r.every(x => x.tip), "SS4-H7 every cut cell of the table carries its whole text as a tip" + at, r.filter(x => !x.tip).slice(0, 6)); }
    if (want4("SS4-H3")) { const y0 = await pg.evaluate(() => document.querySelector(".o01sr-res .o01tb.ppl [data-sr-person]").getBoundingClientRect().top);
      await pg.click("[data-crit-line] .o01sr-crl-t"); await pg.waitForTimeout(30); const a1 = await pg.evaluate(() => document.getAnimations().filter(a => a.effect && a.effect.target && a.effect.target.closest && a.effect.target.closest("[data-crit-line]")).map(a => Math.round(a.effect.getComputedTiming().duration)));
      await pg.waitForTimeout(400); const y1 = await pg.evaluate(() => document.querySelector(".o01sr-res .o01tb.ppl [data-sr-person]").getBoundingClientRect().top); await pg.waitForTimeout(300); const y2 = await pg.evaluate(() => document.querySelector(".o01sr-res .o01tb.ppl [data-sr-person]").getBoundingClientRect().top);
      await pg.click("[data-crit-line] .o01sr-crl-t"); await pg.waitForTimeout(30); const a2 = await pg.evaluate(() => document.getAnimations().filter(a => a.effect && a.effect.target && a.effect.target.closest && a.effect.target.closest("[data-crit-line]")).map(a => Math.round(a.effect.getComputedTiming().duration)));
      await pg.waitForTimeout(400); const y3 = await pg.evaluate(() => document.querySelector(".o01sr-res .o01tb.ppl [data-sr-person]").getBoundingClientRect().top);
      const r = { open: a1, close: a2, y0: Math.round(y0), yOpen: Math.round(y1), yOpenLater: Math.round(y2), yClosed: Math.round(y3) };
      v4("SS4-H3", at, r); line(a1.length > 0 && a1.every(d => d >= 140 && d <= 240) && a2.length > 0 && a2.every(d => d >= 140 && d <= 240) && Math.abs(y2 - y1) <= 1 && Math.abs(y3 - y0) <= 1, "SS4-H3 the criteria line opens and closes with a 140 to 240 ms transition, no jump of the table at the end" + at, r); }
    if (want4("SS4-H13")) { await pg.click("[data-crit-line] .o01sr-crl-t"); await pg.waitForTimeout(500);
      const r = await pg.evaluate(() => { const g = [...document.querySelectorAll("[data-crit-line] [data-cl-row=\"key\"] [data-kg]")].map(e => Math.round(e.getBoundingClientRect().top)), ng = document.querySelector("[data-crit-line] [data-kw-newg]"), sg = document.querySelector('[data-crit-line] [data-cl-row="sug"]');
        const chips = sg ? [...sg.querySelectorAll(".o01sr-v.sug")].map(c => getComputedStyle(c).borderTopStyle) : [];
        return { groupTops: g, newGroupTop: ng ? Math.round(ng.getBoundingClientRect().top) : null, sugLab: sg ? (sg.querySelector(".lab") || {}).innerText.trim() : "", chips, hint: sg ? ((sg.querySelector(".o01sr-sgn") || {}).innerText || "").trim() : "" }; });
      v4("SS4-H13", at, r); line(r.groupTops.length >= 2 && new Set(r.groupTops).size === r.groupTops.length && r.newGroupTop > Math.max(...r.groupTops) && r.sugLab && r.sugLab !== "Suggested" && r.chips.length > 0 && r.chips.every(x => x === "dashed") && /^Suggested for .+: click one to use it$/.test(r.hint), "SS4-H13 the opened criteria: keyword groups stacked, New group after the last; the suggestion row names its field, dashed chips, the drawn hint" + at, r); }
    await pg.close(); });
  /* H4 and H5: no jump when the profile docks; keyboard on the rows and the contact marks */
  if (want4("SS4-H4") || want4("SS4-H5")) await blk4(["SS4-H4", "SS4-H5"], at, async () => { const pg = await page(W, H); await openItem(pg, ITEM()); await runNow(pg); await unscore(pg); await pg.waitForTimeout(400);
    const m = () => pg.evaluate(() => { const b2 = document.querySelector(".o01sr-res [data-score-bar]"), r = document.querySelector(".o01sr-res .o01tb.ppl [data-sr-person]"); return { bar: b2 ? Math.round(b2.getBoundingClientRect().height) : null, row: r ? Math.round(r.getBoundingClientRect().top * 10) / 10 : null }; });
    if (want4("SS4-H4")) { const a = await m(); await pg.click(".o01sr-res .o01tb.ppl [data-sr-person] .who .t >> nth=0"); await pg.waitForTimeout(700); const b2 = await m(); await pg.keyboard.press("Escape"); await pg.waitForTimeout(400);
      await pg.click(".o01sr-res [data-score-bar] [data-sr-setcrit]"); await pg.waitForTimeout(800); const c = await m();
      const r = { before: a, docked: b2, critPanel: c }; v4("SS4-H4", at, r);
      line(a.bar != null && b2.bar === a.bar && a.bar <= 64 && Math.abs(b2.row - a.row) <= 2 && c.bar === null, "SS4-H4 nothing jumps when the profile docks (the bar keeps one line, the first row within 2 px); with the criteria panel open the bar is not shown" + at, r);
      await pg.click("[data-sr-critx]").catch(() => {}); await pg.waitForTimeout(400); }
    if (want4("SS4-H5")) { const r = {}; const row = pg.locator(".o01sr-res .o01tb.ppl [data-sr-person]").first();
      r.tabIndex = await row.evaluate(e => e.tabIndex); await pg.keyboard.press("Shift"); await row.focus(); await pg.waitForTimeout(150);
      r.focused = await pg.evaluate(() => { const a = document.activeElement; return !!(a && a.matches("[data-sr-person]")); }); r.ring = await row.evaluate(e => { const cs = getComputedStyle(e); return (cs.outlineStyle !== "none" && parseFloat(cs.outlineWidth) > 0) || /rgb/.test(cs.boxShadow); });
      await pg.keyboard.press("Enter"); await pg.waitForTimeout(600); r.docked = await cnt(pg, "aside.o01sr-pp"); await pg.keyboard.press("Escape"); await pg.waitForTimeout(500); r.closed = !(await cnt(pg, "aside.o01sr-pp"));
      r.back = await pg.evaluate(() => { const a = document.activeElement; return !!(a && a.matches("[data-sr-person]")); });
      const mk = pg.locator(".o01sr-res .o01tb.ppl [data-sr-person] .o01sr-ci.on").first(); r.markTab = await mk.evaluate(e => e.tabIndex); await mk.focus(); await pg.keyboard.press("Enter"); await pg.waitForTimeout(600); r.markActs = await cnt(pg, "aside.o01sr-pp");
      r.sent = pg.__bodies.length; v4("SS4-H5", at, r);
      line(r.tabIndex >= 0 && r.focused && r.ring && r.docked === 1 && r.closed && r.back && r.markTab >= 0 && r.markActs === 1 && !pg.__errs.length, "SS4-H5 a row takes the focus with a ring, Enter docks the profile, Escape closes it and gives the focus back; the contact marks take the focus and act on Enter" + at, { ...r, errs: pg.__errs }); }
    await pg.close(); });
  /* H8: the criteria panel's sentence and, at 1280, its foot inside the window; H14: the People card's hint right after People */
  if (want4("SS4-H8")) await blk4(["SS4-H8"], at, async () => { const pg = await page(W, H); await openItem(pg, ITEM()); await runNow(pg); await unscore(pg); await pg.waitForTimeout(300); await pg.click(".o01sr-res [data-sr-setcrit]"); await pg.waitForTimeout(900);
    const r = await pg.evaluate(() => { const p = document.querySelector("[data-crit-panel] > p"), ok = document.querySelector("[data-crit-panel] [data-sr-critok]"), l = document.querySelector("[data-crit-panel] [data-cp-list]"); return { text: p ? p.innerText.trim() : "", okBottom: ok ? Math.round(ok.getBoundingClientRect().bottom) : null, H: innerHeight, listScrolls: l ? l.scrollHeight > l.clientHeight + 1 : null }; });
    await shot(pg, `h8-set-criteria-${W}`); v4("SS4-H8", at, r);
    line(/^Moonshine proposes these from your search\. Change, remove or add a line, then confirm/.test(r.text) && r.okBottom != null && r.okBottom <= r.H, "SS4-H8 the panel's lead sentence reads as drawn; its foot with Confirm stays inside the window" + at, r); await pg.close(); });
  if (want4("SS4-H14")) await blk4(["SS4-H14"], at, async () => { const { pg } = await newSearch(W, H, { found: 38 });
    const r = await pg.evaluate(() => { const h = document.querySelector(".o01s-pph .mh h3"), m = document.querySelector(".o01s-pph .mh .muted"); return h && m ? { gap: Math.round(m.getBoundingClientRect().left - h.getBoundingClientRect().right) } : null; });
    await shot(pg, `h14-new-search-${W}`); v4("SS4-H14", at, r); line(!!r && r.gap >= 0 && r.gap <= 14, "SS4-H14 the People card's hint stands right after the word People" + at, r); await pg.close(); });
}
/* SS4-PIX (only when named: SS_ONLY=SS4-PIX): the pictures of the drawn states, beside the drawings of board 28 */
if (ONLY && ONLY.includes("SS4-PIX")) for (const [W, H] of SIZES) { const at = ` (${W}x${H})`;
  await blk4(["SS4-PIX"], at, async () => { const pg = await page(W, H); await openItem(pg, ITEM()); await runNow(pg); await unscore(pg); await pg.waitForTimeout(400);
    await shot(pg, `results-${W}`); await pg.click("[data-crit-line] .o01sr-crl-t"); await pg.waitForTimeout(500); await shot(pg, `results-criteria-open-${W}`); await pg.click("[data-crit-line] .o01sr-crl-t"); await pg.waitForTimeout(400);
    await pg.click(".o01sr-res [data-sr-setcrit]"); await pg.waitForTimeout(900); await shot(pg, `results-set-criteria-${W}`); await pg.click("[data-sr-critx]"); await pg.waitForTimeout(400);
    await pg.click(".o01sr-res .o01tb.ppl [data-sr-person] .who .t >> nth=0"); await pg.waitForTimeout(600); await pg.click("aside.o01sr-pp [data-sr-full]"); await pg.waitForTimeout(700); await shot(pg, `profile-${W}`); await pg.close();
    const n = await newSearch(W, H, { found: 38 }); await shot(n.pg, `new-search-${W}`); await n.pg.close();
    line(true, "SS4-PIX the drawn states pictured" + at); }); }
console.log(res.every(Boolean) ? `RESULT all ${res.length} steps OK` : `RESULT ${res.filter(x => !x).length} of ${res.length} steps BAD`);
clearTimeout(kill); await b.close(); process.exit(bad ? 1 : 0);
