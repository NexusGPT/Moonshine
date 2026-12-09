// The route POST and GET /api/v3/person/full is answered INSIDE the page with an invented LinkedIn profile; every people-search address and
// every address that leaves localhost is refused, so no paid and no outside call is made. Real mode: the one-person answer of the copy
// (GET /api/v3/copy/person) is faked with invented people (fakePerson of drive-person-copy.mjs) and given a LinkedIn link from CRM.
// SAMPLE_BASE (default http://localhost:5335) and REAL_BASE (default http://localhost:5336); each part at 1440x900 and 1280x800.
// PFFILES=<folder>: the three files of this feature served from that folder (red on the base commit's files).
// SHOTS=<folder>: pictures of the page before and after the click. Every address opened carries nopdl=1.
import "./lib/env.mjs";
import path from "node:path";
import { fakePerson } from "./drive-person-copy.mjs";
const app = v => (/^https?:\/\/[^/]+\/?$/.test(v) ? v.replace(/\/?$/, "/app/ui/index.html") : v);
const SB = app(process.env.SAMPLE_BASE || "http://localhost:5335"), RB = app(process.env.REAL_BASE || "http://localhost:5336");
const SHOTS = process.env.SHOTS || "";
const pw = await import("playwright");
const { chromium } = pw.default || pw;
const kill = setTimeout(() => { console.log("HARD TIMEOUT"); process.exit(3); }, 280000);
const b = await chromium.launch({ headless: true });
let bad = 0, n = 0;
const errs = [];
const say = (ok, l, x) => { n++; if (!ok) bad++; console.log((ok ? "OK  " : "BAD ") + String(n).padStart(2) + " " + l + (ok || x === undefined ? "" : " -> " + JSON.stringify(x).slice(0, 400))); };
/* the invented profile the route answers (what the server answers: no picture, no gender, no birth date, no age) */
const PROFILE = { id: "rn-inv-77", handle: "inv-handle-77", name: "Invfirst Invlast", headline: "Invented harbour engineer", title: "Invented Lead Engineer", company: "Invented Robotics", location: "Ghent, Flemish Region, Belgium",
  linkedin: "https://www.linkedin.com/in/inv-handle-77", summary: "Invented summary.", languages: ["Dutch", "English"], languagesLevel: [{ name: "Dutch", level: "NATIVE_OR_BILINGUAL" }, { name: "English", level: null }],
  skills: ["Invented Skill A", "Invented Skill B", "Invented Skill C"], experience: [
    { title: "Invented Lead Engineer", company: "Invented Robotics", from: "2022-03", to: null, location: "Ghent", current: true, summary: "Invented work." },
    { title: "Invented Engineer", company: "Invented Works", from: "2015-09", to: "2022-02", location: "Brussels", current: false, summary: null }],
  education: [{ school: "Invented University", degree: "Master", field: "Invented Studies", from: "2010-09", to: "2015-06" }], source: "renidly", lite: false };
const READ_AT = "2026-12-08T01:30:00.000Z";
const SAY = { off: "The paid people search is switched off on this server. Nothing was read and no credit was used.",
  nokey: "The people search has no key on this server. Nothing was read and no credit was used.",
  credits: "The people search has no credits left. Nothing was read.",
  nobody: "LinkedIn has nobody at this address. No credit was used.",
  noanswer: "The people search did not answer. Nothing was read and no credit was used. Try again in a moment." };
const STATUS = { off: 503, nokey: 503, credits: 422, nobody: 404, noanswer: 503 };

async function page(w, h, real) {
  const pg = await b.newPage({ viewport: { width: w, height: h } }); pg.setDefaultTimeout(6000);
  pg.__tag = (real ? "real" : "sample") + " " + w;
  pg.on("pageerror", e => errs.push(pg.__tag + " PAGEERROR " + String(e).slice(0, 200)));
  pg.on("console", m => { if (m.type() === "error" && !/status of (40[0-9]|42[0-9]|50[0-9])/.test(m.text())) errs.push(pg.__tag + " " + m.text().slice(0, 200)); });
  pg.__pf = { mode: "ok", stored: new Map(), posts: [], gets: 0, outside: [] };
  /* PFFILES=<folder>: screen-person.js, screen-people.js and lane-person.css are served from that folder (e.g. the files of commit 1b3f7982), to see each step red */
  if (process.env.PFFILES) { const fs = await import("node:fs"); await pg.route(/\/app\/app\/ui\/(screen-person\.js|screen-people\.js|lane-person\.css)(\?|$)/, r => { const f = new URL(r.request().url()).pathname.split("/").pop(); r.fulfill({ body: fs.readFileSync(path.join(process.env.PFFILES, f), "utf8"), contentType: f.endsWith(".css") ? "text/css" : "text/javascript" }); }); }
  /* nothing leaves localhost; no people-search route is reached */
  await pg.route(u => !/^https?:\/\/(localhost|127\.0\.0\.1)[:/]/.test(String(u)) && /^https?:/.test(String(u)), r => { pg.__pf.outside.push(r.request().url().slice(0, 60)); r.abort(); });
  await pg.route(/\/api\/app\/v3\/people-search\/(?!person\/cost)/, r => { pg.__pf.outside.push("people-search"); r.abort(); });
  await pg.route(/\/api\/app\/v3\/people-search\/person\/cost/, r => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ record: 1, email: 5, phone: 5 }) }));
  await pg.route(/\/api\/app\/v3\/ai-/, r => r.abort());
  await pg.route(/\/api\/app\/v3\/person\/full/, async r => {
    const q = r.request(), F = pg.__pf;
    if (q.method() === "GET") { F.gets++; const key = new URL(q.url()).searchParams.get("personId"), s = F.stored.get(key);
      return r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(s ? { stored: true, person: s, readAt: READ_AT, credits: 0 } : { stored: false }) }); }
    const body = JSON.parse(q.postData() || "{}"); F.posts.push(body);
    await new Promise(ok => setTimeout(ok, 250));
    if (F.mode !== "ok") return r.fulfill({ status: STATUS[F.mode], contentType: "application/json", body: JSON.stringify({ error: { code: "x", message: SAY[F.mode], field: null } }) });
    const was = F.stored.has(body.personId) && F.storedAnswer; F.stored.set(body.personId, PROFILE);
    return r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ person: PROFILE, readAt: READ_AT, credits: was ? 0 : 1, stored: was }) });
  });
  if (real) {
    pg.__liOf = id => ({ linkedin: "https://www.linkedin.com/in/inv-handle-77", linkedinFrom: "crm" });
    await pg.route(/\/api\/app\/v3\/copy\/person\/(files|cv|photo)\?/, r => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ files: [], records: [] }) }));
    await pg.route(/\/api\/app\/v3\/copy\/person\?/, r => { const id = new URL(r.request().url()).searchParams.get("id"), a = fakePerson(id, true, false); Object.assign(a.person, pg.__liOf(id)); a.person.photo = null;
      r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(a) }); });
  }
  return pg;
}
const ROWC = '.o01pp-page [data-t-row*=":"]:not(.o01pp-sk)';
/* the person's main page: sample mode by its place; real mode through People, the panel, then "Full profile" */
async function toMain(pg, real, i = 0) {
  if (!real) { await pg.goto(SB + `?view=o01-person&p=${i}&chrome=0&nostore=1&nopdl=1`, { waitUntil: "load" }); await pg.waitForSelector(".o01pn-head"); await pg.waitForTimeout(700); return; }
  await toPanel(pg, true, i);
  await pg.click("aside.o01pp-pn footer [data-pp-full]"); await pg.waitForFunction(() => /v-o01-person/.test((document.querySelector("#view .scr") || {}).className || ""), null, { timeout: 8000 });
  await pg.waitForSelector(".o01pn-head .o01pn-acts"); await pg.waitForTimeout(900);
}
async function toPanel(pg, real, i = 0) {
  if (real) { await pg.goto(RB + "?view=o01-people&chrome=0&real=1&nopdl=1", { waitUntil: "load" }); await pg.waitForSelector(ROWC, { timeout: 12000 }); await pg.locator(ROWC + " .who .t").nth(i).click(); }
  else { await pg.goto(SB + "?view=o01-people&chrome=0&nostore=1&nopdl=1", { waitUntil: "load" }); await pg.waitForSelector(".o01pp-page [data-t-row]"); await pg.locator(".o01pp-page [data-t-row] .who .t").nth(i).click(); }
  await pg.waitForSelector("aside.o01pp-pn"); await pg.waitForTimeout(800);
}
const shot = async (pg, name) => { if (!SHOTS) return; await pg.screenshot({ path: path.join(SHOTS, name + ".png") }); };
const headInfo = pg => pg.evaluate(() => { const a = document.querySelector(".o01pn-head .o01pn-acts"), g = a && a.querySelector("[data-pfx-get]"), ln = a && a.querySelector("[data-pfx-price]"), d = a && a.querySelector("[data-pfx-done]");
  return { btn: g ? g.textContent.replace(ln ? ln.textContent : "", "").trim() : null, line: ln ? ln.textContent.trim() : null, lineShown: !!(ln && ln.getBoundingClientRect().height > 0), done: d ? d.textContent.trim() : null,
    inGroup: !!(g && g.parentElement && g.closest(".o01pn-acts")), sameLook: !!(g && g.classList.contains("btn")) }; });
const blockInfo = pg => pg.evaluate(() => { const s = document.querySelector(".o01pn-main [data-pfx-block]");
  return s ? { title: (s.querySelector("h3") || {}).textContent || "", text: s.innerText, jobs: s.querySelectorAll("[data-pfx-job]").length, edu: s.querySelectorAll("[data-pfx-edu]").length, skills: s.querySelectorAll("[data-pfx-skill]").length,
    langs: s.querySelectorAll("[data-pfx-lang]").length, imgs: s.querySelectorAll("img").length, none: (s.querySelector("[data-pfx-none]") || {}).textContent || null, fail: (s.querySelector("[data-pfx-fail]") || {}).textContent || null,
    crm: document.querySelectorAll(".o01pn-main .o01pn-s").length } : null; });

const rowInfo = pg => pg.evaluate(() => { const a = document.querySelector(".o01pn-head .o01pn-acts"); if (!a) return null; const bs = [...a.querySelectorAll("button, a.btn, .btn")].filter(x => x.getBoundingClientRect().width > 0 && !x.parentElement.closest(".btn"));
  const r = bs.map(x => x.getBoundingClientRect()), ar = a.getBoundingClientRect(), g = a.querySelector("[data-pfx-get]"), pr = g && g.querySelector("[data-pfx-price]");
  const below = [...a.querySelectorAll("*")].filter(x => { const q = x.getBoundingClientRect(); return q.height > 0 && q.top >= Math.max(...r.map(z => z.bottom)) - 0.5; }).map(x => x.tagName + "." + x.className);
  return { n: bs.length, tops: r.map(z => Math.round(z.top * 10) / 10), hs: r.map(z => Math.round(z.height * 10) / 10), below, price: pr ? pr.textContent.trim() : null, label: g ? g.textContent.replace(pr ? pr.textContent : "", "").trim() : null,
    tip: g ? (g.getAttribute("data-tip") || "") : "", vendorShown: /renidly/i.test(a.innerText), rowH: Math.round(ar.height * 10) / 10 }; });
const liInfo = pg => pg.evaluate(() => { const m = document.querySelector(".o01pn-head .o01pn-meta"), li = m && m.querySelector(".o01pn-li"), first = m && m.firstElementChild; if (!li) return null;
  const lr = li.getBoundingClientRect(), fr = first.getBoundingClientRect(), ic = li.querySelector("svg, i"), icr = ic && ic.getBoundingClientRect(), card = document.querySelector(".o01pn-head").getBoundingClientRect();
  /* one piece: every box of the link (icon and words) has its middle within 3 px of the link's middle; on the line: it shares the line of the
     part before it, or that line had no room left for it (then it wraps whole) */
  const tr = document.createRange(); tr.selectNodeContents(li); const mid = (lr.top + lr.bottom) / 2, boxes = [...tr.getClientRects()].filter(q => q.width > 0);
  const prev = li.previousElementSibling, pr = prev && prev.getBoundingClientRect(), mr = m.getBoundingClientRect(), gap = parseFloat(getComputedStyle(m).columnGap) || 0;
  const shares = !!pr && Math.abs((pr.top + pr.bottom) / 2 - mid) <= 2, noRoom = !!pr && pr.right + gap + lr.width > mr.right + 0.5;
  return { inMeta: li.parentElement === m && !li.nextElementSibling, sameLine: shares || noRoom, shares, noRoom, oneLine: boxes.every(q => Math.abs((q.top + q.bottom) / 2 - mid) <= 3) && lr.height < 30, iconMid: icr ? Math.abs((icr.top + icr.bottom) / 2 - (lr.top + lr.bottom) / 2) <= 1.5 : false, inCard: lr.right <= card.right,
    font: getComputedStyle(li).fontSize === getComputedStyle(first).fontSize }; });
for (const real of [false, true]) for (const [w, h] of [[1440, 900], [1280, 800]]) {
  const T = (real ? "real" : "sample") + " " + w + "x" + h, pg = await page(w, h, real);
  try {
    await toMain(pg, real);
    await shot(pg, `r2-${real ? "real" : "sample"}-${w}-header`);
    const r = await rowInfo(pg), sp = x => Math.max(...x) - Math.min(...x);
    say(!!r && r.n === 4 && sp(r.tops) <= 1 && sp(r.hs) <= 1 && r.below.length === 0 && r.price === "1 credit" && r.label === "Get full info" && /LinkedIn profile, read once and kept for everyone/.test(r.tip) && !r.vendorShown,
      `L1 ${T}: the four header buttons share one top and one height within 1 px, nothing stands under the row; "Get full info" holds "1 credit" inside; the sentence is its tip; no vendor name`, r);
    const l = await liInfo(pg);
    say(!!l && l.inMeta && (w >= 1440 ? l.shares : l.sameLine) && l.oneLine && l.iconMid && l.inCard && l.font, `L2 ${T} ${JSON.stringify(l)}: at 1440 on the line of the part before it; the LinkedIn link is the last part of the place line: on the line of the part before it (or wrapped whole when that line is full), in one piece, its icon centred, same size, inside the card`, l);
    await pg.evaluate(() => { const p = window.APP.P[0]; p.vendor = "renidly"; p.xf = true; p.runId = "run-inv-1"; window.APP.redraw(); }); await pg.waitForTimeout(600);
    const c = await pg.evaluate(() => { const b = document.querySelector("#view [data-pn-rn] [data-rn-ask]"); return b ? b.textContent.trim() : null; });
    if (!real) say(c === "Get email and phone", `L3 ${T}: on the person page the Contact block's button of a found person says "Get email and phone"`, c);
    const pn = await (async () => { await toPanel(pg, real, real ? 2 : 0); return pg.evaluate(() => { const g = document.querySelector("aside.o01pp-pn .o01pf-fxrow [data-pfx-get]"), pr = g && g.querySelector("[data-pfx-price]"), a = document.querySelector("aside.o01pp-pn .o01pf-fxrow");
      return { price: pr ? pr.textContent.trim() : null, tip: g ? g.getAttribute("data-tip") || "" : "", line: !!(a && a.querySelector("[data-pfx-line]")), vendor: a ? /renidly/i.test(a.innerText) : null }; }); })();
    say(pn.price === "1 credit" && /read once and kept for everyone/.test(pn.tip) && !pn.line && pn.vendor === false, `L1 ${T}: the panel's button has the same form: "1 credit" inside, the sentence in its tip, no line, no vendor name`, pn);
    await shot(pg, `r2-${real ? "real" : "sample"}-${w}-panel`);
  } catch (e) { say(false, `round 2 ${T}: stopped`, String(e).slice(0, 300)); }
  await pg.close();
}
if (process.env.R2ONLY === "1") { say(errs.length === 0, "no page error and no console error", errs.slice(0, 5)); clearTimeout(kill); await b.close(); console.log(`${n - bad} of ${n} checks passed`); process.exit(bad ? 1 : 0); }
for (const real of [false, true]) for (const [w, h] of [[1440, 900], [1280, 800]]) {
  const T = (real ? "real" : "sample") + " " + w + "x" + h;
  const pg = await page(w, h, real);
  const part = async (name, fn) => { try { await fn(); } catch (e) { say(false, `${T}: the part "${name}" stopped`, String(e).slice(0, 300)); } };
  await part("page", async () => {
    /* G1 G2: the button in the header's group, the cost line before any click, no paid call by opening */
    await toMain(pg, real);
    const h0 = await headInfo(pg), b0 = await blockInfo(pg);
    say(h0.btn === "Get full info" && h0.inGroup && h0.sameLook && h0.lineShown && /^1 credit$/.test(h0.line || "") && pg.__pf.posts.length === 0,
      `G1 G2 ${T}: the page shows "Get full info" in the header's button group, in its neighbours' look, with "1 credit" inside it before the click (round 2: was the line "LinkedIn profile from renidly · 1 credit"); opening the page asks nothing paid`, { h0, posts: pg.__pf.posts.length });
    say(!!b0 && /From LinkedIn/.test(b0.title) && /Not read yet/.test(b0.text), `G4 ${T}: the Profile tab holds a "From LinkedIn" block that says it is not read yet`, b0);
    await shot(pg, `${real ? "real" : "sample"}-${w}-before`);
    /* G3 G4: one click, one request, the block filled beside the CRM's blocks */
    const crm0 = b0 ? b0.crm : 0;
    await pg.click(".o01pn-head [data-pfx-get]"); await pg.click(".o01pn-head [data-pfx-get]", { timeout: 300 }).catch(() => {});
    await pg.waitForSelector(".o01pn-main [data-pfx-block] [data-pfx-job]", { timeout: 6000 }); await pg.waitForTimeout(400);
    const h1 = await headInfo(pg), b1 = await blockInfo(pg);
    say(pg.__pf.posts.length === 1 && !!b1 && b1.jobs === 2 && b1.edu === 1 && b1.skills === 3 && b1.langs === 2 && /Invented harbour engineer/.test(b1.text) && /Invented Lead Engineer at Invented Robotics/.test(b1.text) && /Ghent/.test(b1.text) && /Read on 8 December 2026/.test(b1.text) && b1.imgs === 0 && b1.crm === crm0,
      `G3 G4 ${T}: one click (pressed twice) sends ONE request; the block shows headline, role and company, place, 2 jobs, 1 school, 3 skills, 2 languages and "Read on 8 December 2026"; no picture; the CRM blocks stay (${crm0})`, { posts: pg.__pf.posts.length, b1 });
    say(!h1.btn && !h1.line && /^Full info, read on 8 December 2026$/.test(h1.done || ""), `G2 ${T}: after the read the header shows "Full info, read on 8 December 2026" and no price`, h1);
    say(!/born|gender|\bage\b|pics\.invalid/i.test(b1.text), `G4 ${T}: no birth date, gender, age or picture address in the block`, b1.text.slice(0, 200));
    await shot(pg, `${real ? "real" : "sample"}-${w}-after`);
    const p0 = pg.__pf.posts.length; pg.__pf.storedAnswer = true;
    await toMain(pg, real);
    const h2a = await headInfo(pg);
    await pg.click(".o01pn-head [data-pfx-get]"); await pg.waitForSelector(".o01pn-head [data-pfx-done]", { timeout: 6000 });
    const h2 = await headInfo(pg), b2 = await blockInfo(pg), toast = await pg.evaluate(() => document.body.innerText.includes("Full info was already stored · no credit used"));
    say(h2a.btn === "Get full info" && pg.__pf.gets === 0 && /^Full info, read on 8 December 2026$/.test(h2.done || "") && !h2.line && b2 && b2.jobs === 2 && pg.__pf.posts.length === p0 + 1 && toast,
      `G2 ${T}: a stored person: opening asks nothing; one click is answered from the store (0 credits): "Full info was already stored · no credit used", the label and the block`, { h2a, h2, gets: pg.__pf.gets, posts: pg.__pf.posts.length - p0, toast });
    pg.__pf.storedAnswer = false;
  });
  await part("failures", async () => {
    /* G5: each failure in words, no block of data, the button stays to try again */
    for (const mode of ["off", "nokey", "credits", "nobody", "noanswer"]) {
      pg.__pf.stored.clear(); pg.__pf.mode = mode; pg.__pf.posts.length = 0;
      await toMain(pg, real); await pg.click(".o01pn-head [data-pfx-get]");
      await pg.waitForSelector(".o01pn-main [data-pfx-block] [data-pfx-fail]", { timeout: 6000 }); await pg.waitForTimeout(200);
      const bf = await blockInfo(pg), hf = await headInfo(pg);
      say(bf && (bf.fail || "").trim() === SAY[mode] && bf.jobs === 0 && hf.btn === "Get full info", `G5 ${T} ${mode}: the block says "${SAY[mode]}" and the button stays`, { bf, hf });
    }
    if (shotFail(real, w)) await shot(pg, `${real ? "real" : "sample"}-${w}-failure`);
    pg.__pf.mode = "ok";
  });
  pg.__pf.mode = "ok";
  await part("no address", async () => {
    /* G1: no address: no button, one quiet line */
    if (real) pg.__liOf = () => ({ linkedin: null, linkedinFrom: null });
    await toMain(pg, real, real ? 1 : 9);
    if (!real) { await pg.evaluate(() => { delete window.APP.P[9].linkedin; window.APP.redraw(); }); await pg.waitForTimeout(500); } /* every sample person has an address: person 9 loses it in the page */
    const h3 = await headInfo(pg), b3 = await blockInfo(pg);
    say(!h3.btn && !h3.done && b3 && (b3.none || "").trim() === "No LinkedIn address on this person.", `G1 ${T}: a person with no LinkedIn address has no button and the quiet line "No LinkedIn address on this person."`, { h3, b3 });
    if (real) { pg.__liOf = () => ({ linkedin: "https://www.linkedin.com/in/inv-from-file", linkedinFrom: "file" }); await toMain(pg, real, 1); const h4 = await headInfo(pg), b4 = await blockInfo(pg);
      say(!h4.btn && b4 && /read from a file/.test(b4.none || ""), `G4 ${T}: an address read from a file gives no button and no data, one quiet line`, { h4, b4 }); }
  });
  await part("panel", async () => {
    /* G1 panel: the button with its price in the panel's button row; a click reads once */
    if (real) pg.__liOf = () => ({ linkedin: "https://www.linkedin.com/in/inv-handle-77", linkedinFrom: "crm" });
    pg.__pf.stored.clear(); const p1 = pg.__pf.posts.length;
    await toPanel(pg, real, real ? 2 : 0);
    const pn = await pg.evaluate(() => { const a = document.querySelector("aside.o01pp-pn"), g = a && a.querySelector(".o01pf-fxrow [data-pfx-get]"), ln = a && a.querySelector(".o01pf-fxrow [data-pfx-price]");
      const x = a && a.querySelector("[data-pp-close]"), ar = a && a.getBoundingClientRect(), xr = x && x.getBoundingClientRect();
      return { btn: g ? g.textContent.replace(ln ? ln.textContent : "", "").trim() : null, line: ln ? ln.textContent.trim() : null, shown: !!(ln && ln.getBoundingClientRect().width > 0 && ln.getBoundingClientRect().right <= ar.right + 0.5), closeIn: !!(xr && xr.width > 0 && xr.right <= ar.right + 0.5 && xr.left >= ar.left) }; });
    say(pn.btn === "Get full info" && pn.shown && pn.closeIn && /1 credit/.test(pn.line || ""), `G1 G2 ${T}: the side panel shows "Get full info" with its price before the click, inside the panel, its Close button still inside the panel`, pn);
    await shot(pg, `${real ? "real" : "sample"}-${w}-panel-before`);
    await pg.click("aside.o01pp-pn .o01pf-fxrow [data-pfx-get]"); await pg.waitForSelector("aside.o01pp-pn .o01pf-fxrow [data-pfx-done]", { timeout: 6000 });
    const pa = await pg.evaluate(() => { const a = document.querySelector("aside.o01pp-pn"), d = a && a.querySelector(".o01pf-fxrow [data-pfx-done]"), x = a && a.querySelector("[data-pp-close]"), ar = a.getBoundingClientRect(), dr = d && d.getBoundingClientRect(), xr = x && x.getBoundingClientRect();
      return { done: d ? d.textContent.trim() : null, fits: !!(dr && dr.right <= ar.right + 0.5 && xr && xr.width > 0 && xr.right <= ar.right + 0.5) }; });
    say(pg.__pf.posts.length === p1 + 1 && /^Full info, read on 8 December 2026$/.test(pa.done || "") && pa.fits, `G3 ${T}: the panel's click sends one request and the panel then says "Full info, read on 8 December 2026", inside the panel`, { posts: pg.__pf.posts.length - p1, pa });
    await shot(pg, `${real ? "real" : "sample"}-${w}-panel-after`);
  });
  say(pg.__pf.outside.length === 0, `${T}: no outside address and no people-search route was asked`, pg.__pf.outside);
  await pg.close();
}
function shotFail(real, w) { return w === 1440; }
say(errs.length === 0, "no page error and no console error", errs.slice(0, 5));
clearTimeout(kill); await b.close();
console.log(`${n - bad} of ${n} checks passed`);
process.exit(bad ? 1 : 0);
