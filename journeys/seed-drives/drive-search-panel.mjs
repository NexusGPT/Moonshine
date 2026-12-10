// Invented people only.
// "it says no credit but we do" (the no-credit line did not name the people search whose account was empty).
// The people search's answer is faked in the page (window.O01PDL.apply, as drive-pdl-store.mjs does); every people-search address is
// answered by this test or refused; every address carries nopdl=1; every request that leaves localhost is aborted and counted.
// SHOTS=<folder> saves the pictures of the fixed states at 1440x900 and 1280x800.
import "./lib/env.mjs";
import fs from "node:fs";
import path from "node:path";
const BASE = process.env.APP_BASE || "http://localhost:5173/app/ui/index.html";
const SHOTS = process.env.SHOTS || "";
const pw = await import("playwright");
const b = await (pw.default || pw).chromium.launch({ headless: true });
const kill = setTimeout(() => { console.log("HARD TIMEOUT"); process.exit(3); }, 170000);
let bad = 0; const say = (ok, l, x) => { if (!ok) bad++; console.log((ok ? "OK  " : "BAD ") + l + (ok || x === undefined ? "" : " " + JSON.stringify(x).slice(0, 600))); };
const shot = async (pg, name) => { if (!SHOTS) return; fs.mkdirSync(SHOTS, { recursive: true }); await pg.screenshot({ path: path.join(SHOTS, name + ".png") }); };

/* Three invented people, as the server maps a vendor record (people-search.mjs mapPerson). A: everything; B: a little, all different from A;
   C: a name and a headline only. A carries a gender, a birth date and a picture address in its record: none may reach the panel. */
const A = { id: "inv-a", name: "Invented Alma Quist", title: "Contract Manager", company: "Invented Rail Works", companyWebsite: "invented-rail.test", location: "Ghent, Belgium",
  linkedin: "linkedin.com/in/invented-alma-quist", years: 14, industry: "civil engineering", seniority: "senior",
  summary: "Contract manager on rail and metro projects for fourteen years. Leads NEC and FIDIC contract work from tender to final account, with claims, variations and early warnings. Trains site teams on contract notices. Works in French, Dutch and English.",
  skills: ["Nec Contracts", "Fidic", "Claims", "Variations", "Tendering", "Cost Control", "Risk Registers", "Subcontracts", "Early Warnings", "Final Accounts", "Rail", "Metro", "Negotiation", "Site Teams", "Change Control"],
  languages: ["French", "Dutch", "English"],
  experience: [
    { title: "Contract Manager", company: "Invented Rail Works", from: "2019", to: "", summary: "Metro line contracts.", location: "Ghent, Belgium", current: true },
    { title: "Senior Quantity Surveyor", company: "Invented Build Group", from: "2014", to: "2019", summary: "", location: "Antwerp, Belgium" },
    { title: "Quantity Surveyor", company: "Invented Civils", from: "2011", to: "2014", summary: "", location: "Brussels, Belgium" },
    { title: "Site Assistant", company: "Invented Roads", from: "2009", to: "2011", summary: "", location: "Liege, Belgium" }],
  education: [{ school: "Invented University Of Ghent", degree: "masters", field: "civil engineering", from: "2004", to: "2009" },
    { school: "Invented School Of Contracts", degree: "certificate", field: "nec", from: "2015", to: "2015" },
    { school: "Invented Lyceum", degree: "", field: "", from: "1998", to: "2004" }],
  workEmail: "alma@invented-rail.test", personalEmails: ["alma.home@invented-mail.test"], recommendedPersonalEmail: "alma.home@invented-mail.test", emails: [],
  phoneNumbers: ["+44 7700 900006"], mobilePhone: "+44 7700 900006",
  profiles: [{ network: "linkedin", url: "https://www.linkedin.com/in/invented-alma-quist" }, { network: "facebook", url: "https://www.facebook.com/invented.alma" }],
  firstName: "Invented", lastName: "Alma Quist", gender: "female", birthYear: 1981, birthDate: "1981-03-14",
  raw: { id: "inv-a", profile_pic_url: "https://pics.invented.test/alma.jpg", sex: "female", birth_date: "1981-03-14" } };
const B = { id: "inv-b", name: "Invented Bert Lomme", title: "Claims Engineer", company: "Invented Harbour Co", location: "Antwerp, Belgium", linkedin: "", years: 6,
  summary: "Claims engineer on harbour works.", skills: ["Delay Analysis", "Primavera", "Quantum"], languages: ["Dutch"],
  experience: [{ title: "Claims Engineer", company: "Invented Harbour Co", from: "2020", to: "", summary: "", location: "Antwerp, Belgium", current: true },
    { title: "Planner", company: "Invented Dredging", from: "2018", to: "2020", summary: "", location: "" }],
  education: [{ school: "Invented Hogeschool", degree: "bachelors", field: "construction", from: "2014", to: "2018" }],
  workEmail: "", personalEmails: [], emails: [], phoneNumbers: [], mobilePhone: "", profiles: [] };
const C = { id: "inv-c", name: "Invented Cleo Nym", title: "Project Controls Lead", company: "", location: "", linkedin: "", summary: "", skills: [], languages: [], experience: [], education: [] };
const PEOPLE = [A, B, C];

async function open(query, opts = {}) {
  const pg = await b.newPage({ viewport: opts.vp || { width: 1440, height: 900 } }); pg.setDefaultTimeout(6000);
  const out = { outside: [], errs: [], ones: [], pg };
  pg.on("request", r => { const u = new URL(r.url()); if (!/^(localhost|127\.0\.0\.1)$/.test(u.hostname) && !/^(data|blob):/.test(r.url())) out.outside.push(r.url()); });
  pg.on("pageerror", e => out.errs.push(String(e.message).slice(0, 160)));
  await pg.route(u => !/^(localhost|127\.0\.0\.1)$/.test(new URL(u).hostname), r => r.abort());
  if (opts.pdlRun) { await pg.addInitScript(() => { window.__appPdlAsk = true; });
    await pg.route(u => new URL(u).pathname === "/api/v3/people-search/run", r => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(opts.pdlRun) })); }
  await pg.route(u => /^\/api\/v3\/people-search(\/|$)/.test(new URL(u).pathname) && !(opts.pdlRun && new URL(u).pathname === "/api/v3/people-search/run"), r => r.abort());
  await pg.route(u => new URL(u).pathname.startsWith("/api/v3/ai/"), r => r.fulfill({ status: 503, contentType: "application/json", body: '{"error":{"code":"unavailable","message":"test"}}' }));
  if (opts.db) { const db = opts.db; let ver = 0;
    await pg.route(u => new URL(u).pathname === "/api/v3/boot", r => r.fulfill({ status: 404, body: "" }));
    await pg.route(u => { const p = new URL(u).pathname; return p === "/api/v3/state" || p.startsWith("/api/v3/state/"); }, async r => {
      const p = new URL(r.request().url()).pathname, m = r.request().method();
      if (m === "GET" && p === "/api/v3/state") { const skip = (new URL(r.request().url()).searchParams.get("skip") || "").split(",").filter(Boolean), keys = Object.keys(db).filter(k => !skip.some(x => k.startsWith(x)));
        return r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ docs: Object.fromEntries(keys.map(k => [k, db[k]])), at: Object.fromEntries(keys.map(k => [k, "t0"])), me: { userId: "u-test", email: "member@example.test" } }) }); }
      const key = decodeURIComponent(p.slice("/api/v3/state/".length));
      if (m === "GET") { out.ones.push(key); return db[key] ? r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ key, value: db[key], at: "t0" }) }) : r.fulfill({ status: 404, contentType: "application/json", body: '{"error":{"code":"not-found","message":"no document"}}' }); }
      if (m === "PUT") { db[key] = JSON.parse(r.request().postData() || "{}").value; return r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true, key, at: "t" + (++ver) }) }); }
      return r.fulfill({ status: 404, contentType: "application/json", body: "{}" }); }); }
  await pg.goto(query.startsWith("?") ? BASE + query : BASE + "?view=o01-searches&chrome=0&" + query, { waitUntil: "load" }); await pg.waitForTimeout(900);
  return out;
}
/* run the search of the confirm screen and give it the faked answer; noCrit: the need's assessment criteria are not confirmed */
async function runFake(pg, noCrit) {
  if (noCrit) await pg.evaluate(() => { const X = window.O01X; if (X && X.open) X.open.critOK = null; });
  await pg.click("[data-c-run]"); await pg.waitForTimeout(500);
  const ok = await pg.evaluate(f => window.O01PDL.apply({ source: "people-data-labs", live: true, total: f.length, cap: f.length, people: f }), PEOPLE); await pg.waitForTimeout(700);
  return ok;
}
async function openPerson(pg, name) {
  if (await pg.locator("[data-out-group]:not(.on)").count()) { await pg.click("[data-out-group]"); await pg.waitForTimeout(300); }
  const row = pg.locator(`.o01tb.ppl [data-sr-person]:has-text("${name}") >> .who .t`);
  if (!(await row.count())) return false;
  await row.first().click(); await pg.waitForTimeout(450); return true;
}
/* what the open panel shows: its name, the blocks (id, title, text) in order, the readings, the html, the places of header and footer */
const panel = pg => pg.evaluate(() => {
  const a = document.querySelector("aside.o01sr-pp"); if (!a) return null; const pb = a.querySelector(".o01pb"), r = e => e ? e.getBoundingClientRect() : null;
  const kids = [...pb.querySelectorAll("[data-reading],[data-psec],.o01sr-fnd")].map(e => e.matches("[data-reading]") ? "reading" : e.matches(".o01sr-fnd") ? "found" : "sec:" + e.dataset.psec);
  const secs = [...a.querySelectorAll("[data-psec]")].map(s => ({ id: s.dataset.psec, title: (s.querySelector(".o01lab") || {}).innerText || "", text: s.innerText }));
  const h = r(a.querySelector("header")), f = r(a.querySelector("footer"));
  return { name: (a.querySelector("header .tt b") || {}).innerText || "", kids, secs, empty: (a.querySelector("[data-pempty]") || {}).innerText || null, pv: (a.querySelector("[data-pv]") || {}).innerText || "", html: a.innerHTML, text: a.innerText,
    headTop: h && Math.round(h.top), headBottom: h && Math.round(h.bottom), footTop: f && Math.round(f.top), footBottom: f && Math.round(f.bottom),
    bodyScroll: pb.scrollHeight > pb.clientHeight + 4, bodyOverflow: getComputedStyle(pb).overflowY, asideBottom: Math.round(r(a).bottom) };
});
const has = (P, id, ...words) => { const s = P && P.secs.find(x => x.id === id); return !!s && words.every(w => s.text.includes(w)); };
const fullA = P => !!P && P.name.includes("Invented Alma Quist") && has(P, "about", "Contract manager on rail") && has(P, "exp", "Contract Manager", "Invented Rail Works", "Senior Quantity Surveyor", "Quantity Surveyor")
  && !P.secs.some(s => s.id === "exp" && s.text.includes("Site Assistant")) && has(P, "edu", "Invented University Of Ghent", "Invented School Of Contracts") && !has(P, "edu", "Invented Lyceum")
  && has(P, "skills", "Nec Contracts", "+3") && has(P, "lang", "French", "Dutch", "English") && has(P, "contact", "alma@invented-rail.test", "+44 7700 900006", "linkedin.com/in/invented-alma-quist")
  && !has(P, "contact", "facebook");
const noneOf = (P, ...people) => !!P && people.every(q => !P.text.includes(q.company || "zzz-none") && !(q.skills || []).some(s => P.text.includes(s)) && !P.text.includes(q.name));
const privClean = P => !!P && !/female|\bBorn\b|1981|14 March|profile_pic|pics\.invented|\.jpg|<img/i.test(P.html) && !/data-pdl-gender|data-pdl-born/.test(P.html);

/* ---- S1: need with NO confirmed criteria ---- */
{ const o = await open("nostore=1&nopdl=1&state=confirm");
  say(await runFake(o.pg, true) === true, "S0 the faked answer of 3 invented people is applied (criteria not confirmed)");
  await openPerson(o.pg, "Invented Alma Quist"); const P = await panel(o.pg);
  say(!!P && P.kids.filter(k => k === "reading").length === 0 && fullA(P) && noneOf(P, B, C), "S1 no confirmed criteria: the panel shows About, Experience (3 most recent), Education (2), Skills (12 and +3), Languages and Contact of that person, and nothing of another", P && { name: P.name, kids: P.kids, secs: P.secs.map(s => [s.id, s.text.slice(0, 90)]) });
  if (SHOTS) { await shot(o.pg, "s1-no-criteria-1440x900"); }
  say(o.errs.length === 0 && o.outside.length === 0, "S1 no page error, no request leaves localhost", { errs: o.errs.slice(0, 2), outside: o.outside.slice(0, 2) });
  await o.pg.close(); }

/* ---- S2, S3, S4, S6: need WITH confirmed criteria ---- */
{ const o = await open("nostore=1&nopdl=1&state=confirm");
  await runFake(o.pg, false);
  await openPerson(o.pg, "Invented Alma Quist"); const P = await panel(o.pg);
  const ri = P ? P.kids.lastIndexOf("reading") : -1, si = P ? P.kids.findIndex(k => k.startsWith("sec:")) : -1;
  say(!!P && ri > -1 && si > ri && fullA(P), "S2 confirmed criteria: the readings come first, then the same blocks", P && { kids: P.kids, secs: P.secs.map(s => s.id) });
  say(!!P && fullA(P) && privClean(P), "S6 the panel shows the profile and never a gender, a date of birth or a picture address", P && { secs: P.secs.map(s => s.id), hit: (P.html.match(/female|Born|1981|14 March|profile_pic|pics\.invented|\.jpg|<img/i) || [])[0] });
  if (SHOTS) await shot(o.pg, "s2-with-criteria-1440x900");
  /* S4: next and previous, by key and by button */
  const seq = [], geo = [];
  const rec = async how => { const Q = await panel(o.pg); seq.push({ how, name: Q && Q.name, secs: Q && Q.secs.map(s => s.id), text: Q && Q.text }); geo.push(Q && [Q.headTop, Q.headBottom, Q.footTop, Q.footBottom]); return Q; };
  await rec("start");
  await o.pg.keyboard.press("j"); await o.pg.waitForTimeout(350); await rec("J");
  await o.pg.keyboard.press("k"); await o.pg.waitForTimeout(350); await rec("K");
  await o.pg.click('aside.o01sr-pp [data-sr-nav="1"]'); await o.pg.waitForTimeout(350); await rec("next button");
  await o.pg.click('aside.o01sr-pp [data-sr-nav="-1"]'); await o.pg.waitForTimeout(350); await rec("previous button");
  const names = seq.map(x => x.name), changed = names[1] !== names[0] && names[2] === names[0] && names[3] === names[1] && names[4] === names[0];
  const own = seq.every(x => { const q = PEOPLE.find(p => x.name && x.name.includes(p.name)); if (!q) return true; const others = PEOPLE.filter(p => p !== q);
    return others.every(p => !x.text.includes(p.name)) && (q === A ? x.text.includes("Invented Rail Works") : true) && (q === B ? x.text.includes("Invented Harbour Co") && !x.text.includes("Invented Rail Works") : true); });
  const sameGeo = geo.every(g => g && g.join() === geo[0].join());
  const blocksMove = seq.every(x => (x.secs || []).length > 0 || PEOPLE.every(p => !(x.name || "").includes(p.name)) || (x.name || "").includes(C.name));
  say(changed && own && sameGeo && blocksMove && seq.some(x => (x.secs || []).length), "S4 J, K and the two buttons change the blocks to that person's; the header and the footer keep their top and bottom", { names, geo, secs: seq.map(x => x.secs) });
  /* S3: a name and a headline only */
  await o.pg.keyboard.press("Escape"); await o.pg.waitForTimeout(250);
  await openPerson(o.pg, "Invented Cleo Nym"); const Cp = await panel(o.pg);
  say(!!Cp && Cp.name.includes("Invented Cleo Nym") && Cp.empty === "The search gave no more than this for this person." && Cp.secs.length === 0 && Cp.pv.trim() === Cp.empty && !/Experience|Education|Skills|Languages|About|Contact|Full profile/.test(Cp.pv),
    "S3 a person with only a name and a headline: one muted line, no empty title", Cp && { name: Cp.name, empty: Cp.empty, secs: Cp.secs.map(s => s.id), pv: Cp.pv });
  if (SHOTS) await shot(o.pg, "s3-name-only-1440x900");
  say(o.errs.length === 0 && o.outside.length === 0, "S2-S4 no page error, no request leaves localhost", { errs: o.errs.slice(0, 2), outside: o.outside.slice(0, 2) });
  await o.pg.close(); }

/* ---- S5: after a reload, the same person shows the same blocks (the store answered by this test) ---- */
{ const DB = {}; let again = "", before = null;
  { const o = await open("nopdl=1&state=confirm", { db: DB }); await runFake(o.pg, false); await o.pg.evaluate(() => window.AppStore.flush()); await o.pg.waitForTimeout(600);
    again = new URL(o.pg.url()).search; await openPerson(o.pg, "Invented Alma Quist"); before = await panel(o.pg); await o.pg.close(); }
  const o = await open(again, { db: DB }); await openPerson(o.pg, "Invented Alma Quist"); await o.pg.waitForTimeout(900); const after = await panel(o.pg);
  const sig = P => P ? JSON.stringify(P.secs) : null;
  say(!!before && !!after && fullA(before) && sig(after) === sig(before) && privClean(after), "S5 after a page reload the panel of the same person shows the same blocks", { before: before && before.secs.map(s => s.id), after: after && after.secs.map(s => [s.id, s.text.slice(0, 60)]), asked: o.ones });
  say(o.errs.length === 0 && o.outside.length === 0, "S5 no page error, no request leaves localhost", { errs: o.errs.slice(0, 2), outside: o.outside.slice(0, 2) });
  await o.pg.close(); }

/* ---- S7: the people search answers that payment is required ---- */
{ const o = await open("nostore=1&nopdl=1&state=confirm", { pdlRun: { runId: "run-invented-1", status: "failed", progress: { taken: 0, total: null, done: true, pages: 0 }, people: [], from: 0, ranked: true,
    error: "The people search has no credits left. The people already read are kept. Add credits, then press Continue.", outOfCredits: true } });
  await o.pg.click("[data-c-run]"); await o.pg.waitForTimeout(1200);
  const t = await o.pg.evaluate(() => [...document.querySelectorAll("[data-pdl-miss]")].map(e => e.innerText).join(" | "));
  const who = await o.pg.evaluate(() => window.APPSERVICE.searchHead);
  say(t.includes(who + ", the paid people search,") && /Add credits on that account/.test(t), "S7 payment required: the screen's sentence names the people search of the settings (" + who + ") and says the credits are added on that account", t);
  if (SHOTS) await shot(o.pg, "s7-no-credit-1440x900");
  say(o.errs.length === 0 && o.outside.length === 0, "S7 no page error, no request leaves localhost", { errs: o.errs.slice(0, 2), outside: o.outside.slice(0, 2) });
  await o.pg.close(); }

/* ---- S8: two screen sizes ---- */
for (const vp of [{ width: 1440, height: 900 }, { width: 1280, height: 800 }]) {
  const o = await open("nostore=1&nopdl=1&state=confirm", { vp }); await runFake(o.pg, false); await openPerson(o.pg, "Invented Alma Quist");
  const P = await panel(o.pg), pageScroll = await o.pg.evaluate(() => ({ doc: document.documentElement.scrollHeight - innerHeight, body: document.body.scrollHeight - innerHeight }));
  say(o.errs.length === 0 && !!P && fullA(P) && P.bodyScroll && /auto|scroll/.test(P.bodyOverflow) && pageScroll.doc <= 1 && pageScroll.body <= 1 && P.asideBottom <= vp.height,
    `S8 at ${vp.width}x${vp.height}: 0 page errors, the blocks scroll inside the panel, the page does not`, { errs: o.errs.slice(0, 2), bodyScroll: P && P.bodyScroll, overflow: P && P.bodyOverflow, pageScroll, asideBottom: P && P.asideBottom });
  if (SHOTS) { await shot(o.pg, `s8-panel-top-${vp.width}x${vp.height}`);
    await o.pg.evaluate(() => { const pb = document.querySelector("aside.o01sr-pp .o01pb"); if (pb) pb.scrollTop = pb.scrollHeight; }); await o.pg.waitForTimeout(150); await shot(o.pg, `s8-panel-bottom-${vp.width}x${vp.height}`);
    await o.pg.keyboard.press("Escape"); await o.pg.waitForTimeout(200); await openPerson(o.pg, "Invented Cleo Nym"); await shot(o.pg, `s8-name-only-${vp.width}x${vp.height}`); }
  await o.pg.close(); }

await b.close(); clearTimeout(kill);
console.log(bad ? `RESULT: ${bad} check(s) fail` : "RESULT: all steps OK"); process.exit(bad ? 1 : 0);
