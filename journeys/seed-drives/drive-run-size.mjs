// 7 Dec 17:37: "we should be able to sepcify the number of profiles to search here (as many as the user wants)"). The New search box is read
// from a sentence with every people-search route answered inside the page (renidly-shaped, and once the old vendor's shape), as in
// drive-renidly-run.mjs whose page set-up this file copies; each run request's body is kept to read its max. Both sizes. SHOTS=<folder>.
import "./lib/env.mjs";
import path from "node:path"; import fs from "node:fs";
const BASE = process.env.APP_BASE || "http://localhost:5173/app/ui/index.html";
const pw = await import("playwright");
const b = await (pw.default || pw).chromium.launch({ headless: true });
const kill = setTimeout(() => { console.log("HARD TIMEOUT"); process.exit(3); }, 420000);
const SHOTS = process.env.SHOTS || "", PART = new Set((process.env.PART || "box,confirm,credits,widen,conn,newneed").split(","));
const SIZES = [{ width: 1440, height: 900 }, { width: 1280, height: 800 }];
let bad = 0; const say = (ok, l, x) => { if (!ok) bad++; console.log((ok ? "OK  " : "BAD ") + l + (ok || x === undefined ? "" : " -> " + JSON.stringify(x).slice(0, 600))); };
const W = vp => vp.width + "x" + vp.height;
/* invented people in renidly's lite row shape (server/app/adapters/renidly/map.mjs: no title, company, experience, education or skills) */
const RN = i => ({ id: "inv-rn-" + i, name: "Invented Driver " + i, firstName: "Invented", lastName: "Driver " + i, headline: "Forklift lead at an invented depot " + i, title: null, company: null,
  location: "Ghent, Belgium", linkedin: "linkedin.com/in/inv-rn-" + i, languages: ["Dutch"], summary: "Invented summary.", experience: [], education: [], skills: [], years: null,
  place: { name: "Ghent, Belgium", locality: "Ghent", country: "Belgium" }, lite: true, source: "renidly", recordAt: null, openToWork: false, gender: null, birthYear: null });
/* the old vendor's full row */
const OLDP = i => ({ id: "inv-old-" + i, name: "Invented Old " + i, title: "Forklift driver", company: "Invented Logistics", location: "Ghent, Belgium", linkedin: "", years: 6, skills: ["Reach trucks"], languages: ["Dutch"],
  experience: [{ title: "Forklift driver", company: "Invented Logistics", from: "2019", to: "", summary: "Invented role." }], education: [] });
const NS = [{ id: "years", label: "Years of experience", reason: "not sent: the calibration lost reference people with it; kept for the score" },
  { id: "zip", label: "Postcodes", values: ["9000"], reason: "renidly's search has no filter this value can fill with certainty" },
  { id: "csize", label: "Company sizes", values: ["11-50"], reason: "renidly's search has no filter this value can fill with certainty" },
  { id: "skills", label: "Skills", values: ["Reach trucks"], reason: "renidly's skills filter returned nobody in the calibration; a search row holds no skills" }];
const V = (value, words) => ({ value, words, origin: "said", sure: true, intended_field: null });
const STATUS = { renidly: { source: "renidly", live: true, switchedOn: true, hasKey: true, cap: null, page: 50 }, old: { source: "people-data-labs", live: true, switchedOn: true, hasKey: true, cap: null, page: 100 } };

/* one page with every people-search route answered here. vendor "renidly" or "old"; credits: the second run page answers out of credits */
async function page(vp, { vendor = "renidly", credits = false, query = "", ask = true } = {}) {
  const pg = await b.newPage({ viewport: vp }), errs = [], seen = [], outside = [], runs = []; pg.setDefaultTimeout(6000);
  pg.on("pageerror", e => errs.push("PAGEERROR " + String(e).slice(0, 160))); pg.on("console", m => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) errs.push(m.text().slice(0, 160)); });
  pg.on("request", r => { const u = new URL(r.url()); if (!/^(localhost|127\.0\.0\.1)$/.test(u.hostname) && !/^(data|blob):/.test(r.url())) outside.push(r.url()); });
  await pg.addInitScript(ask => { if (ask) { window.__appPdlAsk = true; window.__appPdlCountAsk = true; window.__appPdlStatusAsk = true; } window.__appPdlFake = true; window.__toasts = [];
    window.__rnAnim = {}; /* each renidly line's animation when it is first drawn */
    new MutationObserver(() => document.querySelectorAll("[data-run-done],[data-rn-filtered],[data-rn-ns]").forEach(e => { const k = e.innerText.replace(/\s+/g, " ").trim(); if (k && !(k in window.__rnAnim)) window.__rnAnim[k] = { anim: getComputedStyle(e).animationName, cls: e.classList.contains("o01sr-rnin"), still: document.documentElement.classList.contains("still"), quiet: !!e.closest(".o01sr-q") }; })).observe(document, { subtree: true, childList: true });
    const hook = () => { const K = window.APP; if (!K || K.__tw) return setTimeout(hook, 50); const t = K.toast; K.toast = function (m) { window.__toasts.push(String(m)); return t.apply(this, arguments); }; K.__tw = 1; }; hook(); }, ask);
  await pg.route(u => !/^(localhost|127\.0\.0\.1)$/.test(new URL(u).hostname), r => r.abort());
  await pg.route(u => /^\/api\/app\/v3\/people-search(\/|$)/.test(new URL(u).pathname), r => r.abort()); /* never the live paid search */
  const total = vendor === "renidly" ? 120 : 240, all = Array.from({ length: total }, (_, i) => vendor === "renidly" ? RN(i) : OLDP(i)); let taken = 0, n = 0;
  await pg.route(u => /^\/api\/app\/v3\/people-search(\/(run|run\/stop|count|status|usage)|\/run\/[^/]+)?$/.test(new URL(u).pathname), async r => {
    const p = new URL(r.request().url()).pathname, m = r.request().method(); seen.push(m + " " + p); if (m === "POST" && p.endsWith("/people-search/run")) { try { runs.push(JSON.parse(r.request().postData() || "null")); } catch (e) { runs.push("NOT JSON"); } }
    const send = (o, st = 200) => r.fulfill({ status: st, contentType: "application/json", body: JSON.stringify(o) }).catch(() => {});
    if (p.endsWith("/status")) return send(STATUS[vendor]);
    if (p.endsWith("/usage")) return send({ month: "2026-12", calls: 0, profiles: 0, last: [], ...(vendor === "renidly" ? { renidly: { calls: 3, people: 150 } } : {}) });
    if (p.endsWith("/count")) return send(vendor === "renidly" ? { total: null, unknown: true } : { total, ranked: true });
    if (p.endsWith("/stop")) return send({ runId: "run-inv-rn", status: "stopped", progress: { taken, total: taken, done: true, pages: n }, people: [], from: taken, ...(vendor === "renidly" ? { source: "renidly", notSearched: NS } : {}) });
    if (p === "/api/v3/people-search") { /* one page (O01PDL.apply checks use no call) */ return send({ source: vendor === "renidly" ? "renidly" : "people-data-labs", live: true, total: null, people: [], notSearched: [] }); }
    if (m === "GET") return send({ runId: "run-inv-rn", status: taken >= total ? "done" : "running", progress: { taken, total: taken >= total ? total : null, done: taken >= total, pages: n, found: null, filtered: 7 }, people: all.slice(0, taken), from: 0, ...(vendor === "renidly" ? { source: "renidly", notSearched: NS } : {}) });
    await new Promise(z => setTimeout(z, taken ? 1500 : 300)); n++;
    if (vendor !== "renidly") { const from = taken; taken = Math.min(total, taken + 100); const done = taken >= total;
      return send({ runId: "run-inv-old", status: done ? "done" : "running", progress: { taken, total, done, pages: n }, people: all.slice(from, taken), from, ranked: true }); }
    if (credits && n === 2) return send({ runId: "run-inv-rn", status: "failed", progress: { taken, total: null, done: true, pages: n, found: null, filtered: 2 }, people: [], from: taken, error: "The people search has no credits left. The people already read are kept. Add credits, then press Continue.", outOfCredits: true, source: "renidly", notSearched: NS });
    const from = taken; taken = Math.min(total, taken + 50); const done = taken >= total;
    send({ runId: "run-inv-rn", status: done ? "done" : "running", progress: { taken, total: done ? total : null, done, pages: n, found: null, max: 100, filtered: n === 1 ? 2 : 7 }, people: all.slice(from, taken), from, ranked: true, source: "renidly", notSearched: NS, budget: { calls: 4, used: n } }); });
  await pg.route("**/api/v3/ai/**", r => /read-search/.test(r.request().url()) ? r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ available: true, ms: 500, dropped: [], set_aside: [],
    criteria: [{ field: "titles", include: [V("Forklift driver", "Forklift driver")], exclude: [], range: null }, { field: "loc", include: [V("Belgium", "Belgium")], exclude: [], range: null }, { field: "ind", include: [V("Logistics", "logistics")], exclude: [], range: null }] }) }) : r.fulfill({ status: 200, contentType: "application/json", body: '{"available":false}' }));
  await pg.route("**/api/v3/autocomplete", r => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ source: "intent-1", live: true, fields: [], identified: [], session: "00000000-0000-4000-8000-000000000001" }) }));
  const scope = "drr-" + (Date.now() % 1000000) + "-" + Math.random().toString(36).slice(2, 6);
  await pg.goto(`${BASE}?${query || "view=o01-search"}&chrome=0&store=${scope}&nopdl=1`, { waitUntil: "load" }); await pg.waitForTimeout(900);
  return { pg, errs, seen, outside, runs };
}
const shot = async (pg, name) => { if (!SHOTS) return; fs.mkdirSync(SHOTS, { recursive: true }); await pg.mouse.move(2, 890); await pg.waitForTimeout(250); /* no tip over the line */ await pg.screenshot({ path: path.join(SHOTS, name + ".png") }); };
const readBox = async pg => { await pg.fill("[data-s-q]", "Forklift driver in Belgium"); await pg.locator("[data-s-q]").dispatchEvent("input"); await pg.waitForTimeout(400);
  await pg.click(".o01bx [data-s-run]"); for (let t = 0; t < 40 && !(await pg.locator("[data-s-go]").count()); t++) await pg.waitForTimeout(250); await pg.waitForTimeout(900); };

const field = pg => pg.evaluate(() => { const f = document.querySelector("[data-s-read] [data-s-max]"), g = document.querySelector("[data-s-read] [data-s-go]"), c = document.querySelector("[data-s-read] [data-s-rn]"), o = document.querySelector("[data-s-read] [data-s-maxover]"), lab = f && f.closest("label");
  if (!f) return null; const cs = getComputedStyle(f), fr = f.getBoundingClientRect(), gr = g ? g.getBoundingClientRect() : null, cr = c ? c.getBoundingClientRect() : null;
  const probe = document.createElement("span"); probe.style.cssText = `font:${cs.font};font-variant-numeric:tabular-nums;position:absolute;visibility:hidden`; probe.textContent = "888,888"; document.body.appendChild(probe); const w6 = probe.getBoundingClientRect().width; probe.remove();
  return { tag: f.tagName, type: f.type, value: f.value, label: lab ? lab.innerText.replace(/\s+/g, " ").trim() : null, align: cs.textAlign, tab: cs.fontVariantNumeric, inner: fr.width - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight) - parseFloat(cs.borderLeftWidth) - parseFloat(cs.borderRightWidth), w6, h: Math.round(fr.height), gh: gr ? Math.round(gr.height) : null,
    cost: c ? c.innerText.replace(/\s+/g, " ").trim() : null, costLines: c ? Math.round(cr.height / parseFloat(getComputedStyle(c).lineHeight || 18)) : null, costH: c ? Math.round(cr.height) : null, costBelow: c && gr ? cr.top >= Math.max(fr.bottom, gr.bottom) - 1 : null, bump: !!(c && c.querySelector(".o01s-bump")),
    over: o ? o.innerText.trim() : null, focus: document.activeElement === f }; });
const put = async (pg, v, how) => { const f = pg.locator("[data-s-read] [data-s-max]"); await f.click(); await f.fill(v); if (how === "Enter") await f.press("Enter"); else await f.press("Tab"); await pg.waitForTimeout(350); };
for (const vp of SIZES) { const Z = W(vp);
  { const { pg, errs, seen, outside, runs } = await page(vp);
    try { await readBox(pg);
      const a = await field(pg);
      say(!!a && a.tag === "INPUT" && a.type === "text" && a.value === "100" && a.label === "Take at most people", `G1 ${Z} a number field "Take at most [ 100 ] people" (data-s-max, its label), 100 when nothing was chosen`, a);
      say(!!a && a.align === "right" && /tabular-nums/.test(a.tab) && a.inner >= a.w6 - 0.5 && a.h === a.gh, `G1 ${Z} right aligned tabular digits, wide enough for 6 digits, the height of the button`, a && { align: a.align, tab: a.tab, inner: a.inner, w6: a.w6, h: a.h, gh: a.gh });
      say(!!a && a.cost === "Read up to 100 people (about 2 credits for the search and 100 for their full records)" && a.costLines === 1 && a.costBelow, `R1-5 ${Z} the cost on one line of its own under the field and the button`, a && { cost: a.cost, lines: a.costLines, h: a.costH, below: a.costBelow });
      await shot(pg, `size-rest-${Z}`);
      await put(pg, "250", "Enter"); const b2 = await field(pg);
      say(!!b2 && b2.value === "250" && b2.cost === "Read up to 250 people (about 5 credits for the search and 250 for their full records)" && b2.bump, `G2 G3 ${Z} 250 + Enter applies; the cost follows at once with the count motion`, b2 && { v: b2.value, cost: b2.cost, bump: b2.bump });
      await put(pg, "2500", "Tab"); const b3 = await field(pg);
      say(!!b3 && b3.value === "2,500" && b3.cost === "Read up to 2,500 people (about 50 credits for the search and 2,500 for their full records)", `G2 G3 ${Z} 2500 + leaving the field applies; shown "2,500" at rest`, b3 && { v: b3.value, cost: b3.cost });
      await pg.locator("[data-s-read] [data-s-max]").click(); await pg.waitForTimeout(250); const fc = await field(pg); await shot(pg, `size-focus-${Z}`);
      const ring = await pg.evaluate(() => getComputedStyle(document.querySelector("[data-s-read] [data-s-max]")).boxShadow);
      say(!!fc && fc.focus && /rgb/.test(ring) && ring !== "none", `G1 ${Z} in focus: the app's focus ring`, { focus: fc && fc.focus, ring });
      const back = [];
      for (const v of ["", "0", "abc"]) { await put(pg, v, "Enter"); const x = await field(pg); back.push([v, x && x.value, x && x.cost]); }
      say(back.every(x => x[1] === "2,500" && /2,500 people/.test(x[2] || "")), `G2 ${Z} an empty field, 0 or a text returns to the last good number (2,500)`, back);
      await put(pg, "20000", "Enter"); const o = await field(pg); await shot(pg, `size-over-${Z}`);
      say(!!o && o.value === "10,000" && o.over === "A run takes at most 10,000 people." && /Read up to 10,000 people \(about 200 credits for the search and 10,000 for their full records\)/.test(o.cost || ""), `G2 ${Z} over the limit: 10,000 and "A run takes at most 10,000 people."`, o && { v: o.value, over: o.over, cost: o.cost });
      await put(pg, "300", "Enter"); const o2 = await field(pg);
      say(!!o2 && o2.over === null && o2.value === "300", `G2 ${Z} the line goes at the next change`, o2 && { v: o2.value, over: o2.over });
      /* G5: the run asks what was typed: 250 */
      await put(pg, "250", "Enter"); await pg.click("[data-s-read] [data-s-go]"); if (await pg.locator("[data-s-gook]").count()) await pg.click("[data-s-gook]"); await pg.waitForTimeout(900);
      say(runs.length >= 1 && runs[0] && runs[0].max === 250, `G5 ${Z} the run request's body names max 250`, runs.map(x => x && x.max));
      say(!errs.length && !outside.length, `${Z} 0 page errors, no outside call (250)`, { errs, outside });
    } catch (e) { say(false, `size ${Z}`, String(e).slice(0, 300)); } await pg.close(); }
  { const { pg, errs, runs } = await page(vp);
    try { await readBox(pg); await put(pg, "2,500", "Enter"); await pg.click("[data-s-read] [data-s-go]"); const ask = await pg.locator("[data-s-gook]").count(); if (ask) await pg.click("[data-s-gook]"); await pg.waitForTimeout(900);
      say(runs.length >= 1 && runs[0] && runs[0].max === 2500, `G5 ${Z} typed "2,500": the run request's body names max 2500 (after the confirm above 250: ${ask})`, runs.map(x => x && x.max));
      say(!errs.length, `${Z} 0 page errors (2,500)`, errs);
    } catch (e) { say(false, `size2500 ${Z}`, String(e).slice(0, 300)); } await pg.close(); }
  { const { pg, errs, seen } = await page(vp, { vendor: "old" });
    try { await readBox(pg); const a = await pg.evaluate(() => ((document.querySelector("[data-s-read] .o01s-run [data-count-state]") || {}).innerText || "").replace(/\s+/g, " ").trim());
      await put(pg, "150", "Enter"); const b = await pg.evaluate(() => ((document.querySelector("[data-s-read] .o01s-run [data-count-state]") || {}).innerText || "").replace(/\s+/g, " ").trim());
      say(/240 people match\. This run takes the first 100: 100 credits\./.test(a) && /240 people match\. This run takes the first 150: 150 credits\./.test(b), `G3 ${Z} old vendor: its own sentence follows the number (100, then 150)`, { a, b });
      say(!errs.length, `${Z} 0 page errors (old vendor)`, errs);
    } catch (e) { say(false, `old ${Z}`, String(e).slice(0, 300)); } await pg.close(); }
}
console.log(bad ? `RESULT ${bad} steps BAD` : "RESULT all steps OK");
await b.close(); clearTimeout(kill); process.exit(bad ? 1 : 0);
