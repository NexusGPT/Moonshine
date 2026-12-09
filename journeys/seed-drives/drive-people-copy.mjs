// and the speed lines. Sample mode (nostore=1), copy mode asked with copy=1; the invented CRM of copy-sample.js (23,553 people). No call leaves localhost.
// Journey R47. BREAK=1 asks one check for a wrong number, to prove a check can fail. Run it as: node journeys/v3/drive-people-copy.mjs
import "./lib/env.mjs";
import path from "node:path";
import os from "node:os";
const BASE = (v => /^https?:\/\/[^/]+\/?$/.test(v) ? v.replace(/\/?$/, "/app/ui/index.html") : v)(process.env.APP_BASE || "http://localhost:5173/app/ui/index.html"); /* a bare origin gets the app path */
if (process.env.SAMPLE_BASE && /^https?:\/\/[^/]+\/?$/.test(process.env.SAMPLE_BASE)) process.env.SAMPLE_BASE = process.env.SAMPLE_BASE.replace(/\/?$/, "/app/ui/index.html"); /* the same for the sample address */
const pw = await import("playwright");
const { chromium } = pw.default || pw;
const BREAK = process.env.BREAK === "1";
const kill = setTimeout(() => { console.log("HARD TIMEOUT"); process.exit(3); }, 280000);
const b = await chromium.launch({ headless: true });
const pg = await b.newPage({ viewport: { width: 1440, height: 900 } });
pg.setDefaultTimeout(6000);
await pg.route("**/api/v3/ai-reasons**", r => r.abort()); 
/* R7FILES=<folder>: the page's three files (screen-people.js, screen-table.js, lane-people.css) are served from that folder, e.g. the files of an older commit, to see a step red first without touching the working copy */
if (process.env.R7FILES) { const fs = await import("node:fs"); await pg.route(/\/app\/app\/ui\/(screen-people\.js|screen-table\.js|lane-people\.css)(\?|$)/, r => { const f = new URL(r.request().url()).pathname.split("/").pop(); r.fulfill({ body: fs.readFileSync(path.join(process.env.R7FILES, f), "utf8"), contentType: f.endsWith(".css") ? "text/css" : "text/javascript" }); }); }
const errs = [];
pg.on("pageerror", e => errs.push("PAGEERROR " + String(e).slice(0, 200)));
pg.on("console", m => { if (m.type() === "error" && !/status of 409/.test(m.text())) errs.push(m.text().slice(0, 200)); }); // the 409 is the test's own answer to "decide"
let bad = 0, n = 0;
const load = () => os.loadavg().map(x => x.toFixed(1)).join(" ");
const say = (ok, l, x) => { n++; if (!ok) bad++; console.log((ok ? "OK  " : "BAD ") + String(n).padStart(2) + " " + l + (ok || x === undefined ? "" : " -> " + JSON.stringify(x).slice(0, 300))); };
const speed = (ok, l, v, lim) => { n++; if (!ok) bad++; console.log((ok ? "OK  " : "BAD ") + String(n).padStart(2) + " SPEED " + l + ": " + v + " (limit " + lim + ") load " + load()); };
async function step(name, act, check) { try { await act(); await pg.waitForTimeout(300); const r = await check(); say(r === true, name, r); } catch (e) { say(false, name, String(e).slice(0, 200)); } }
const ROWS = ".o01pp-page [data-t-row]:not(.o01pp-sk)";
const cnt = s => pg.locator(s).count();
const txt = s => pg.locator(s).first().innerText();
const num = async s => +(String(await txt(s)).replace(/[^\d]/g, ""));
const open = async (state) => {
  await pg.goto(BASE + "?view=o01-people&chrome=0&nostore=1&nopdl=1&copy=1", { waitUntil: "load" });
  await pg.waitForFunction(() => window.O01COPY && document.querySelector(".o01pp-page"), null, { timeout: 8000 });
  if (state) { await pg.evaluate(s => { window.O01COPY.sample.set(s); window.APP.redraw(); }, state); await pg.waitForTimeout(400); }
  await pg.waitForFunction(() => document.querySelector(".o01pp-page [data-t-row]:not(.o01pp-sk)"), null, { timeout: 8000 });
};
const kit = () => pg.evaluate(async () => { const s = await window.O01COPY.status(), K = window.APP; const only = K.P.filter(p => !(p.bo && p.bo.id)).length; return { st: s, only }; });
/* PCONLY=1 runs the steps of the person from the copy alone (lane person-copy-screen), in real mode at PCBASE (default APP_BASE); PCFILES=<folder> serves the four files of the person from that folder */
/* PHONLY=1 runs the steps of the person's picture alone (lane person-photos), in real mode at PCBASE (default APP_BASE); SAMPLE_BASE for the sample step */
/* CVONLY=1 runs the steps of the CV's short form alone (lane person-cv), in real mode at PCBASE (default APP_BASE) */
/* DLONLY=1 runs the steps of the panel's Download button alone (lane person-download), in real mode at PCBASE (default APP_BASE) */
if (process.env.DLONLY === "1") { await dlPanel(); console.log("ERRORS " + errs.length + (errs.length ? " " + JSON.stringify(errs.slice(0, 4)) : "")); console.log("RESULT " + (bad ? bad + " of " + n + " checks BAD" : "all " + n + " checks OK")); clearTimeout(kill); await b.close(); process.exit(bad || errs.length ? 1 : 0); }
if (process.env.CVONLY === "1") { await cvSteps(); console.log("ERRORS " + errs.length + (errs.length ? " " + JSON.stringify(errs.slice(0, 4)) : "")); console.log("RESULT " + (bad ? bad + " of " + n + " checks BAD" : "all " + n + " checks OK")); clearTimeout(kill); await b.close(); process.exit(bad || errs.length ? 1 : 0); }
if (process.env.PHONLY === "1") { await phSteps(); console.log("ERRORS " + errs.length + (errs.length ? " " + JSON.stringify(errs.slice(0, 4)) : "")); console.log("RESULT " + (bad ? bad + " of " + n + " checks BAD" : "all " + n + " checks OK")); clearTimeout(kill); await b.close(); process.exit(bad || errs.length ? 1 : 0); }
if (process.env.PCONLY === "1") { await pcPanel(); console.log("ERRORS " + errs.length + (errs.length ? " " + JSON.stringify(errs.slice(0, 4)) : "")); console.log("RESULT " + (bad ? bad + " of " + n + " checks BAD" : "all " + n + " checks OK")); clearTimeout(kill); await b.close(); process.exit(bad || errs.length ? 1 : 0); }
if (process.env.R7ONLY === "1") { await round7(); console.log("ERRORS " + errs.length + (errs.length ? " " + JSON.stringify(errs.slice(0, 4)) : "")); console.log("LOAD " + load()); console.log("RESULT " + (bad ? bad + " of " + n + " checks BAD" : "all " + n + " checks OK")); clearTimeout(kill); await b.close(); process.exit(bad || errs.length ? 1 : 0); }

/* 1 and 2: importing, then synced. */
await open("importing");
const k1 = await kit();
await step("state 1 importing: the tile says Importing with the share, the banner has a Stop, the table is usable", async () => {}, async () => {
  const t = await txt("[data-pp-copy]"), bn = await cnt("[data-pp-banner]"), stop = await cnt("[data-pp-stop]"), rows = await cnt(ROWS);
  return /Importing/.test(t) && /53%/.test(t) && bn === 1 && stop === 1 && rows > 5 && /Importing from the CRM/.test(await txt("[data-pp-banner]")) || { t, bn, stop, rows };
});
await step("state 1: a find still works while the import runs (the table is not blocked)", () => pg.fill("[data-t-q]", "contract"), async () => await cnt(ROWS) > 0 && await num("[data-t-count]") > 0 && await num("[data-t-count]") < k1.st.counts.candidate || await num("[data-t-count]"));
await step("state 1: Stop ends the import, the banner leaves", () => pg.click("[data-pp-stop]"), async () => await cnt("[data-pp-banner]") === 0 && !/Importing/.test(await txt("[data-pp-copy]")) || await txt("[data-pp-copy]"));
await open("synced");
const k2 = await kit(), want = k2.st.counts.candidate + k2.st.counts.resource + k2.only;
await step("state 2 synced: the tile says when the copy was made and has Sync now", async () => {}, async () => /ago/.test(await txt("[data-pp-copy]")) && await cnt("[data-pp-sync]") === 1 && await cnt("[data-pp-banner]") === 0 || await txt("[data-pp-copy]"));
await step("state 2: the count of the table and the tile equal the copy's counts plus the people of Moonshine who are not in CRM", async () => {}, async () => { const c = await num("[data-t-count]"), t = await num("[data-pp-total]"); return (c === (BREAK ? want + 1 : want) && t === want) || { c, t, want }; });
await step("state 2: the columns of the drawing: CRM state, Skills, Experience, Location, Owner, Needs", async () => {}, async () => { const h = await pg.evaluate(() => [...document.querySelectorAll(".o01tr.th:not(.grp) .bc")].map(x => x.textContent.trim()).join("|")); return ["CRM state", "Skills", "Experience", "Location", "Owner", "In needs"].every(x => h.includes(x)) && (await cnt(".o01nt-mc")) === 1 || h; });
await step("state 2: the people of Moonshine who are not in CRM come first, a line of CRM has no mail and no phone in its row", async () => {}, async () => { const r = await pg.evaluate(() => { const rs = [...document.querySelectorAll(".o01pp-page [data-t-row]")]; const t = rs.map(x => x.innerText).join(" "); return { first: rs[0] && rs[0].querySelector(".o01pp-ao") ? 1 : 0, mail: /@/.test(t), tel: /\+\d\d/.test(t) }; }); return (k2.only === 0 || r.first === 1) && !r.mail && !r.tel || r; });
/* the speed lines */
{
  await pg.evaluate(() => window.APP.go("o01-home"));
  await pg.waitForTimeout(500);
  const t = await pg.evaluate(async () => { const t0 = performance.now(); window.APP.go("o01-people"); return await new Promise(ok => { const f = () => document.querySelector(".o01pp-page [data-t-row]:not(.o01pp-sk)") ? ok(Math.round(performance.now() - t0)) : requestAnimationFrame(f); f(); }); });
  speed(t < 500, "first lines of the People page", t + " ms", "500 ms");
  const key = await pg.evaluate(async () => { const q = document.querySelector("[data-t-q]"); q.focus(); const want = "contract"; let t0 = performance.now(); q.value = want; q.dispatchEvent(new Event("input", { bubbles: true }));
    const exp = (await window.O01COPY.people({ q: want, limit: 0 }, "probe")).total; return await new Promise(ok => { const f = () => { const c = +document.querySelector("[data-t-count]").textContent.replace(/\D/g, ""); (c > 0 && c <= exp + 10 && /found|of|contract/i.test(document.querySelector("[data-t-foot]") ? document.querySelector("[data-t-foot]").textContent : "")) || performance.now() - t0 > 3000 ? ok(Math.round(performance.now() - t0)) : requestAnimationFrame(f); }; f(); }); });
  speed(key < 100, "a key in the find box to its lines", key + " ms", "100 ms");
  await pg.fill("[data-t-q]", ""); await pg.waitForTimeout(300);
  const sw = await pg.evaluate(async () => { const el = document.querySelector('[data-t-view="consultants"]'); const t0 = performance.now(); el.click(); return await new Promise(ok => { const f = () => { const c = +document.querySelector("[data-t-count]").textContent.replace(/\D/g, ""); (c > 0 && c < 2000) || performance.now() - t0 > 3000 ? ok(Math.round(performance.now() - t0)) : requestAnimationFrame(f); }; f(); }); });
  speed(sw < 150, "a view switch to its lines", sw + " ms", "150 ms");
  await pg.click('[data-t-view="all"]'); await pg.waitForTimeout(400);
  const sc = await pg.evaluate(async () => { const s = (() => { for (let e = document.querySelector(".o01pp-page [data-t-body]"); e; e = e.parentElement) { const o = getComputedStyle(e).overflowY; if ((o === "auto" || o === "scroll") && e.clientHeight) return e; } return document.scrollingElement; })();
    const H = s.scrollHeight, step = s.clientHeight, fr = []; let last = performance.now(), y = 0;
    await new Promise(ok => { const f = () => { const now = performance.now(); fr.push(now - last); last = now; y += step * 12; s.scrollTop = y; if (y < H && fr.length < 300) requestAnimationFrame(f); else ok(); }; requestAnimationFrame(f); });
    const t0 = performance.now(); s.scrollTop = 0; return { over: fr.filter(x => x > 50).length, frames: fr.length, worst: Math.round(Math.max(...fr)), screens: Math.round(H / step) }; });
  speed(sc.over === 0, "frames over 50 ms scrolling " + sc.screens + " screens of the lines", sc.over + " of " + sc.frames + " (worst " + sc.worst + " ms)", "0");
  const deep = await pg.evaluate(async () => { const s = (() => { for (let e = document.querySelector(".o01pp-page [data-t-body]"); e; e = e.parentElement) { const o = getComputedStyle(e).overflowY; if ((o === "auto" || o === "scroll") && e.clientHeight) return e; } return document.scrollingElement; })();
    const t0 = performance.now(); s.scrollTop = s.scrollHeight * 0.85; return await new Promise(ok => { const f = () => { const rs = [...document.querySelectorAll(".o01pp-page [data-t-row]")], good = rs.filter(r => !r.classList.contains("o01pp-sk") && +r.dataset.tI > 15000); good.length >= 5 ? ok(Math.round(performance.now() - t0)) : performance.now() - t0 > 3000 ? ok(3000) : requestAnimationFrame(f); }; requestAnimationFrame(f); }); });
  speed(deep < 300, "a scroll to line " + Math.round(want * 0.85) + " shows lines", deep + " ms", "300 ms");
  await pg.evaluate(() => { const s = document.querySelector("#view .scr"); if (s) s.scrollTop = 0; window.scrollTo(0, 0); });
}
/* 3: find as you type. */
await open("synced");
await step("state 3 find: the typed text shows at once, the lines match it, the letters are marked, the foot says N found", () => pg.fill("[data-t-q]", "contract mana"), async () => {
  const exp = await pg.evaluate(async () => (await window.O01COPY.people({ q: "contract mana", limit: 0 }, "probe")).total + window.APP.P.filter(p => !(p.bo && p.bo.id)).filter(p => ["contract", "mana"].every(w => (p.name + " " + (((p.positions || [])[0] || {}).title || "") + " " + (p.skills || []).join(" ")).toLowerCase().includes(w))).length), c = await num("[data-t-count]"), foot = await txt("[data-t-foot]"), mk = await cnt(".o01pp-page [data-t-row] mark.o01pp-mk"), v = await pg.inputValue("[data-t-q]");
  return v === "contract mana" && c === exp && mk > 0 && new RegExp(exp.toLocaleString("en-GB") + " found").test(foot) || { v, c, exp, mk, foot };
});
const twoKeys = async () => { await pg.evaluate(() => { const c = document.querySelector("[data-t-count]"); window.__hist = []; window.__mo && window.__mo.disconnect(); window.__mo = new MutationObserver(() => { const e = document.querySelector("[data-t-count]"); if (e) { const h = window.__hist, t = e.textContent; if (!h.length || h[h.length - 1][1] !== t) h.push([Math.round(performance.now()), t]); } }); window.__mo.observe(document.querySelector("#view"), { childList: true, subtree: true, characterData: true }); if (window.O01PEOPLE.log) window.O01PEOPLE.log.length = 0; });
  await pg.fill("[data-t-q]", "a"); await pg.fill("[data-t-q]", "contract mana"); await pg.fill("[data-t-q]", "claims"); await pg.waitForTimeout(700);
  return pg.evaluate(async () => { const exp = (await window.O01COPY.people({ q: "claims", limit: 0 }, "probe")).total + window.APP.P.filter(p => !(p.bo && p.bo.id)).filter(p => (p.name + " " + (((p.positions || [])[0] || {}).title || "") + " " + (p.skills || []).join(" ")).toLowerCase().includes("claims")).length; const c = +document.querySelector("[data-t-count]").textContent.replace(/\D/g, ""); return c === exp ? { ok: true } : { ok: false, c, exp, answers: (window.O01PEOPLE.log || []).slice(-20), counts: window.__hist.slice(-20) }; }); };
await step("state 3: two keys in a row show only the lines of the last key (an older answer never replaces it)", async () => {}, async () => { const r = await twoKeys(); return r.ok || r; });
await pg.fill("[data-t-q]", ""); await pg.waitForTimeout(300);
/* 4 and 5: views and quick filters. */
const views = await pg.evaluate(async () => (await window.O01COPY.people({ counts: true, limit: 0 })).views);
await step("state 5 views: every view's number is the server's number", async () => {}, async () => { const m = {}; for (const e of await pg.locator("[data-t-view]").all()) m[(await e.getAttribute("data-t-view"))] = +(await e.locator("em.num").innerText()).replace(/\D/g, ""); return (m.consultants === views.consultants && m.bench === views.bench && m.free60 === views.free60) || { m, views }; });
await step("state 5: the Consultants view says its count and sorts as drawn", () => pg.click('[data-t-view="consultants"]'), async () => (await num("[data-t-count]")) === views.consultants && /1 to 50 of/.test(await txt("[data-t-foot]")) || { c: await num("[data-t-count]"), want: views.consultants, foot: await txt("[data-t-foot]") });
await pg.click('[data-t-view="all"]'); await pg.waitForTimeout(300);
await step("state 4 filters: a CRM state and a Location make two chips; the count is the server's", async () => {
  await pg.click('[data-t-menu="qf:state"]'); await pg.waitForSelector('[data-t-qv="state"]'); await pg.locator('[data-t-qv="state"]').nth(1).click(); await pg.keyboard.press("Escape");
  await pg.click('[data-t-menu="qf:loc"]'); await pg.waitForSelector('[data-t-qv="loc"]'); await pg.locator('[data-t-qv="loc"]').first().click(); await pg.keyboard.press("Escape");
}, async () => { const chips = await cnt(".o01nt-chips .o01nt-fc"), c = await num("[data-t-count]"); return chips === 2 && c > 0 && c < 23000 || { chips, c }; });
await step("state 4: a chip is removed with its cross and the count grows", async () => { }, async () => { const c0 = await num("[data-t-count]"); await pg.locator(".o01nt-chips .o01nt-fc button").first().click(); await pg.waitForTimeout(350); const c1 = await num("[data-t-count]"); return c1 > c0 && await cnt(".o01nt-chips .o01nt-fc") === 1 || { c0, c1 }; });
await step("state 4: the Skills menu lists only skills that people of the answer hold, with their counts", async () => {
  await pg.click('[data-t-menu="qf:skills"]'); await pg.waitForSelector('[data-t-qv="skills"]');
}, async () => { const r = await pg.evaluate(async () => { const it = [...document.querySelectorAll('[data-t-qv="skills"]')].slice(0, 3).map(x => ({ v: x.dataset.v, n: +x.querySelector("em").textContent.replace(/\D/g, "") })); const out = []; for (const x of it) { const a = await window.O01COPY.people({ skills: [x.v], limit: 0 }, "probe"); out.push(a.total >= x.n && x.n > 0); } return { it, ok: out.every(Boolean), find: !!document.querySelector("[data-t-qfind]") }; }); return r.it.length > 0 && r.ok && r.find || r; });
await pg.keyboard.press("Escape");
await pg.evaluate(() => document.querySelector(".o01nt-chips [data-t-fclr]") && document.querySelector(".o01nt-chips [data-t-fclr]").click()); await pg.waitForTimeout(300);
/* 6: the person beside the list. */
await open("synced");
await step("state 6: a click on a line opens the person beside the list: profile, CRM history, CRM record", () => pg.locator('.o01pp-page [data-t-row*=":"]:not(.o01pp-sk) .who .t').nth(1).click(), async () => { await pg.waitForSelector("aside.o01pp-pn .o01pp-hi", { timeout: 4000 }); return await cnt("aside.o01pp-pn") === 1 && await cnt("aside.o01pp-pn .o01pp-hi") > 0 && /CRM/.test(await txt("aside.o01pp-pn")) && await cnt("aside.o01pp-pn [data-pp-full]") > 0 || await txt("aside.o01pp-pn"); });
await step("state 6: Add to a need puts a person of the copy into the need (X.crm.add, then the need's added list)", async () => {
  await pg.click("aside.o01pp-pn footer [data-pp-addone]"); await pg.waitForSelector("[data-pp-addok]:not([disabled])"); await pg.click("[data-pp-addok]");  await pg.waitForSelector("[data-rs-pop] [data-rs-in]"); await pg.fill("[data-rs-pop] [data-rs-in]", "fit"); await pg.keyboard.press("Control+Enter"); await pg.waitForSelector("[data-rs-pop]", { state: "detached" });
}, async () => { const r = await pg.evaluate(() => { const K = window.APP, X = window.O01(K), p = K.P.find(q => q.bo && q.bo.id); return { has: !!p, inNeed: p ? X.needs.some(nd => (nd.added || []).some(a => a.id === p.id)) : false }; }); return r.has && r.inNeed || r; });
await step("state 6: the line of that person now shows a need chip", async () => {}, async () => await pg.evaluate(() => [...document.querySelectorAll(".o01pp-page [data-t-row]")].some(x => x.querySelector(".o01pp-nd"))) || "no chip");
await step("state 6: a person marked Do not contact offers no message, no sequence", async () => {
  const q = await pg.evaluate(async () => { for (let o = 0; o < 6000; o += 200) { const a = await window.O01COPY.people({ offset: o, limit: 200, sort: "name" }, "probe"); const p = (a.people || []).find(x => x.doNotContact); if (p) return p.name; } return null; });
  if (!q) throw new Error("no Do not contact person in the invented copy");
  await pg.fill("[data-t-q]", q); await pg.waitForTimeout(500); await pg.locator(ROWS + " .who .t").first().click(); await pg.waitForSelector("aside.o01pp-pn .o01pp-dnc");
}, async () => await cnt("aside.o01pp-pn [data-pp-seq]") === 0 && await cnt(".o01pp-page [data-t-row].on [data-pp-seq]") === 0 && await cnt("aside.o01pp-pn .o01pp-dnc") > 0 || "message or sequence offered");
await pg.keyboard.press("Escape");
/* 7: removed people greyed. */
await open("synced");
await step("state 7: the tile counts the removed people of the copy; a removed person is greyed, says when it left, and is not in the count", async () => {}, async () => {
  const k = await kit(); const t = await txt('[data-pp-open="removed"]'); const exp = k.st.counts.removedPeople;
  const r = await pg.evaluate(async () => { for (let o = 0; o < 24000; o += 200) { const a = await window.O01COPY.people({ removed: "only", limit: 5 }, "probe"); return (a.people || [])[0] ? a.people[0].name : null; } });
  if (!r) return "no removed person in the invented copy";
  await pg.fill("[data-t-q]", r); await pg.waitForTimeout(500);
  const g = await cnt(ROWS + ".o01pp-gone"), gt = g ? await txt(ROWS + ".o01pp-gone") : "";
  return new RegExp("^\\s*" + exp + " removed").test(t.trim()) && g > 0 && /Gone since/.test(gt) || { t, exp, g, gt };
});
/* 8: CRM did not answer. */
await open("synced");
await pg.evaluate(() => window.O01COPY.status()); await pg.waitForTimeout(300);
await pg.evaluate(() => { window.O01COPY.sample.set("noanswer"); window.APP.redraw(); }); await pg.waitForTimeout(500);
await step("state 8 no answer: the tile says No answer, the banner says when CRM failed AND the date of the copy that is shown, with Retry now", async () => {}, async () => {
  const t = await txt("[data-pp-copy]"), bn = await cnt("[data-pp-banner]") ? await txt("[data-pp-banner]") : "";
  return /No answer/.test(t) && /did not answer at \d\d:\d\d/.test(bn) && /You see the copy of \d+ \w+ \d\d:\d\d/.test(bn) && await cnt("[data-pp-retry]") === 1 && await cnt(ROWS) > 0 || { t, bn };
});
await step("state 8: Retry now asks CRM again and the banner leaves (the sample answers)", async () => { await pg.evaluate(() => window.O01COPY.sample.set("synced")); await pg.click("[data-pp-retry]"); }, async () => await cnt("[data-pp-banner]") === 0 || await txt("[data-pp-banner]"));
await open("synced");
await step("r2.1 (rule N7 of 7 Dec, need-found round 2) a person of Moonshine who is not in CRM shows 'Not in CRM' in the step cell, no step pill, and an owner", async () => {}, async () => { const r = await pg.evaluate(() => { const row = document.querySelector(".o01pp-page [data-t-row]:not(.o01pp-sk)"); const cells = [...row.querySelectorAll(":scope > .bc:not(.bs0):not(.bs1)")]; return { ao: !!row.querySelector(".o01pp-ao"), pill: !!cells[0].querySelector(".pill"), txt: cells.map(c => c.textContent).join("|"), owner: cells.some(c => c.querySelector(".o01pp-own")) }; });
  return r.ao && !r.pill && r.owner && /Not in the CRM/.test(r.txt) || r; });
await step("r2.2 at 1440 the In needs column is visible and the columns have the drawing's widths", async () => {}, async () => { const r = await pg.evaluate(() => { const tb = document.querySelector(".o01pp-page .o01nt-tb"), gt = getComputedStyle(tb).getPropertyValue("--gt").trim() || tb.style.getPropertyValue("--gt").trim(); const h = [...document.querySelectorAll(".o01tr.th:not(.grp) .bc")].find(x => x.textContent.trim() === "In needs"); return { gt, vis: !!h && !h.classList.contains("o01nt-xh") && h.getBoundingClientRect().width > 100 }; }); return r.gt.replace(/\s+/g, " ") === "38px 244px 136px 204px 108px 118px 136px 206px" && r.vis  || r; });
/* 6 Dec, known gap 11: CRM gives the experience as a band ("6 to 10 years"); the cell must show it whole in the drawn 90 px */
await step("r2.2b no Experience cell is cut: the text of every drawn cell fits its box", async () => {}, async () => { const r = await pg.evaluate(() => { const col = [...document.querySelectorAll(".o01tr.th:not(.grp) .bc")].findIndex(x => x.textContent.trim() === "Experience"); const cells = [...document.querySelectorAll(".o01pp-page .o01tr:not(.th)")].map(tr => tr.querySelectorAll(".bc")[col]).filter(Boolean).map(c => c.querySelector(".num") || c); const cut = cells.filter(c => { const b = c.closest(".bc") || c; return c.scrollWidth > b.clientWidth || c.getBoundingClientRect().right > b.getBoundingClientRect().right + 0.5; }); return { n: cells.length, cut: cut.length, ex: cut.slice(0, 3).map(c => c.textContent) }; }); return (r.n > 5 && r.cut === 0) || r; });
await step("r2.3 the Consultants view: State, Manager and Availability columns, filters Availability, Skills, Location, Manager", () => pg.click('[data-t-view="consultants"]'), async () => { const r = await pg.evaluate(() => ({ h: [...document.querySelectorAll(".o01tr.th:not(.grp) .bc")].map(x => x.textContent.trim()), q: [...document.querySelectorAll(".o01nt-qfs .o01nt-qf")].map(x => x.textContent.replace(/\d+$/, "").trim()), av: [...document.querySelectorAll(".o01pp-page [data-t-row]:not(.o01pp-sk)")].slice(0, 6).map(r => r.textContent).join("|") }));
  return ["State", "Manager", "Availability"].every(x => r.h.includes(x)) && !r.h.includes("CRM state") && JSON.stringify(r.q) === JSON.stringify(["Availability", "Skills", "Location", "Manager"]) && /(Free on|Since) \d/.test(r.av) || r; });
await step("r2.4 numbers roll: a count that changes is animated (and a still page does not animate)", async () => {}, async () => { const r = await pg.evaluate(async () => { document.querySelector('[data-t-view="all"]').click(); return await new Promise(ok => { const t0 = performance.now(), f = () => { const els = [...document.querySelectorAll("[data-t-count],[data-t-view] em.num")], n = els.reduce((a, e) => a + e.getAnimations().length, 0) + (els.some(e => e.__tk) ? 1 : 0); n > 0 ? ok(n) : performance.now() - t0 > 800 ? ok(0) : requestAnimationFrame(f); }; f(); }); }); return r > 0 || r; });
await pg.goto(BASE + "?view=o01-people&chrome=0&nostore=1&nopdl=1", { waitUntil: "load" }); await pg.waitForTimeout(900);
await step("r2.5 sample mode shows the copy with no copy parameter", async () => {}, async () => (await num("[data-t-count]")) > 20000 || await num("[data-t-count]"));
await pg.goto(BASE + "?view=o01-people&chrome=0&nostore=1&nopdl=1&copy=0", { waitUntil: "load" }); await pg.waitForTimeout(900);
await step("r2.5 copy=0 turns it off: the ten people of Moonshine", async () => {}, async () => (await num("[data-t-count]")) === 10 || await num("[data-t-count]"));
await open("synced");
await step("r2.6 no Group button on the copy's bar", async () => {}, async () => await cnt('[data-t-menu="group"]') === 0 || "group button present");
const ROWSALL = ".o01pp-page [data-t-row]:not(.o01pp-sk)";
const tabN = async v => +(await pg.locator(`[data-t-view="${v}"] em.num`).innerText()).replace(/\D/g, "");
const sleep = ms => pg.waitForTimeout(ms);
await open("synced");
await step("r3.1 view In a need: the tab number is the number of lines and every line is in a need", () => pg.click('[data-t-view="inneed"]'), async () => { const t = await tabN("inneed"), c = await num("[data-t-count]"), r = await pg.evaluate(() => { const rs = [...document.querySelectorAll(".o01pp-page [data-t-row]:not(.o01pp-sk)")]; return { n: rs.length, chips: rs.filter(x => x.querySelector(".o01pp-nd")).length }; }); return t > 0 && t === c && r.n === Math.min(c, r.n) && r.chips === r.n || { t, c, r }; });
await step("r3.2 view Not contacted: the lines are filtered and the count equals the tab", () => pg.click('[data-t-view="notcontacted"]'), async () => { const t = await tabN("notcontacted"), c = await num("[data-t-count]"), bad = await pg.evaluate(() => [...document.querySelectorAll(".o01pp-page [data-t-row]:not(.o01pp-sk)")].slice(0, 12).filter(x => /Contacted|Replied|Interviewed|Submitted/.test(x.textContent)).length); return t === c && bad === 0 || { t, c, bad }; });
await open("synced");
await step("r3.3 the Removed tile and its pop-up show the same people as the greyed lines", async () => {}, async () => { const k = await kit(), tile = await txt('[data-pp-open="removed"]'); await pg.click('[data-pp-open="removed"]'); await pg.waitForSelector(".o01pp-sh"); await sleep(300); const rows = await cnt(".o01pp-rmr"), names = await pg.evaluate(() => [...document.querySelectorAll(".o01pp-rmr .t b")].map(x => x.textContent)); await pg.keyboard.press("Escape"); const gone = await pg.evaluate(async () => (await window.O01COPY.people({ removed: "only", limit: 50 }, "probe")).people.map(p => p.name)); return rows === k.st.counts.removedPeople && gone.every(n => names.includes(n)) && new RegExp("^" + rows + " removed").test(tile.trim()) || { rows, tile, names, gone }; });
await step("r3.4 the panel slides in and a menu fades in (a running animation is seen within 400 ms); reduced motion stops them", async () => {}, async () => { const peak = (sel, act) => pg.evaluate(async ([sel, act]) => { document.querySelector(act).click(); let mx = 0; const t0 = performance.now(); await new Promise(ok => { const f = () => { const e = document.querySelector(sel); if (e) mx = Math.max(mx, e.getAnimations().length); performance.now() - t0 > 400 ? ok() : requestAnimationFrame(f); }; f(); }); return mx; }, [sel, act]);
  const pa = await peak("aside.o01pp-pn", '.o01pp-page [data-t-row*=":"]:not(.o01pp-sk) .who .t'); await pg.keyboard.press("Escape"); await sleep(300);
  const ma = await peak(".o01nt-pop", '[data-t-menu="qf:state"]'); await pg.keyboard.press("Escape"); await sleep(200);
  await pg.emulateMedia({ reducedMotion: "reduce" }); const q = await peak(".o01nt-pop", '[data-t-menu="qf:state"]'); await pg.emulateMedia({ reducedMotion: "no-preference" }); await pg.keyboard.press("Escape"); return pa > 0 && ma > 0 && q === 0 || { pa, ma, q }; });
await open("synced");
await step("r3.5 one total: the head, the chip and the foot say the same number (also for a removed person found)", async () => {}, async () => { const c0 = await num("[data-t-count]"), f0 = await txt("[data-t-foot]"); const nm = await pg.evaluate(async () => (await window.O01COPY.people({ removed: "only", limit: 1 }, "probe")).people[0].name); await pg.fill("[data-t-q]", nm); await sleep(500); const c1 = await num("[data-t-count]"), f1 = await txt("[data-t-foot]"); return /of ([\d,]+)$/.test(f0.split("\n")[0].trim()) && +f0.match(/of ([\d,]+)/)[1].replace(/,/g, "") === c0 && c1 === +(f1.match(/([\d,]+) found/) || [0, -1])[1].toString().replace(/,/g, "") || { c0, f0, c1, f1 }; });
await pg.setViewportSize({ width: 1280, height: 800 });
await open("synced");
await step("r3.6 at 1280 with the panel open the list shows whole columns up to the panel (no empty band)", () => pg.locator('.o01pp-page [data-t-row]:not(.o01pp-sk) .who .t').first().click(), async () => { await sleep(400); const r = await pg.evaluate(() => { const bw = document.querySelector(".o01pp-page .o01bw"), R = bw.getBoundingClientRect(), hs = [...document.querySelectorAll(".o01tr.th:not(.grp) .bc")].filter(x => !x.classList.contains("o01nt-xh") && x.getBoundingClientRect().width > 0), last = Math.min(R.right, Math.max(...hs.map(x => x.getBoundingClientRect().right)));  return { band: Math.round(R.right - last), cols: hs.length }; }); return r.band < 40 && r.cols >= 3 || r; });
await pg.keyboard.press("Escape"); await pg.setViewportSize({ width: 1440, height: 900 });
await open("synced");
await step("r3.7 Escape closes an open menu with the focus in its find box, and Clear all filters stays clickable", async () => { await pg.click('[data-t-menu="qf:loc"]'); await pg.waitForSelector('[data-t-qv="loc"]'); await pg.locator('[data-t-qv="loc"]').first().click(); await pg.keyboard.press("Escape"); await pg.click('[data-t-menu="qf:skills"]'); await pg.waitForSelector("[data-t-qfind]"); await sleep(150); await pg.keyboard.press("Escape"); }, async () => { const open1 = await cnt(".o01nt-pop"); await pg.click(".o01nt-chips [data-t-fclr]", { timeout: 3000 }); await sleep(300); return open1 === 0 && await cnt(".o01nt-chips .o01nt-fc") === 0 || { open1 }; });
await step("r3.8 opening a lower line keeps the tiles, the views and the find box in place", async () => { await pg.evaluate(() => { const bw = document.querySelector(".o01pp-page .o01bw"); bw.scrollTop = 52 * 40; }); await sleep(500); await pg.locator('.o01pp-page [data-t-row*=":"]:not(.o01pp-sk) .who .t').nth(8).click(); await sleep(400); }, async () => { const r = await pg.evaluate(() => { const y = s => { const e = document.querySelector(s); return e ? Math.round(e.getBoundingClientRect().top) : -999; }; return { strip: y(".o01pp-strip"), views: y(".o01nt-vt"), find: y("[data-t-q]"), panel: !!document.querySelector("aside.o01pp-pn") }; }); return r.panel && r.strip >= 40 && r.views > 40 && r.find > 40 && r.find < 400 || r; });
await step("r3.9 the panel says N of the count of the open view (a CRM person and a person of Moonshine)", async () => {}, async () => { const c = await num("[data-t-count]"), a = await txt("aside.o01pp-pn .o01nt-pg"); await pg.keyboard.press("Escape"); await pg.evaluate(() => { document.querySelector(".o01pp-page .o01bw").scrollTop = 0; }); await sleep(300); await pg.locator(".o01pp-page [data-t-row]:not(.o01pp-sk) .who .t").first().click(); await sleep(300); const b = await txt("aside.o01pp-pn .o01nt-pg"); await pg.keyboard.press("Escape"); const cc = await num("[data-t-count]"); return +a.match(/of ([\d,]+)/)[1].replace(/,/g, "") === c && +b.match(/of ([\d,]+)/)[1].replace(/,/g, "") === cc || { a, b, c, cc }; });
await step("r3.10 the panel has no Open in the CRM button and no sample badge (a person of Moonshine and a CRM person)", async () => { await pg.locator(".o01pp-page [data-t-row]:not(.o01pp-sk) .who .t").first().click(); await sleep(300); }, async () => { const a = await txt("aside.o01pp-pn"); await pg.keyboard.press("Escape"); await pg.locator('.o01pp-page [data-t-row*=":"]:not(.o01pp-sk) .who .t').first().click(); await sleep(500); const b = await txt("aside.o01pp-pn"); await pg.keyboard.press("Escape"); return !/Open in the CRM|sample/i.test(a + b) || { a: a.slice(0, 80) }; });
await open("synced");
await step("r3.11 a number that changes rolls through values between the old and the new", async () => {}, async () => { const r = await pg.evaluate(async () => { const seen = new Set(); const t0 = performance.now(); document.querySelector('[data-t-view="consultants"]').click(); await new Promise(ok => { const f = () => { seen.add(document.querySelector("[data-t-count]").textContent); performance.now() - t0 > 600 ? ok() : requestAnimationFrame(f); }; f(); }); return [...seen]; }); return r.length >= 3 || r; });
await open("importing");
await step("r3.12 during an import the tile, the head and the tab All people say the same number", async () => {}, async () => { const t = await num("[data-pp-total]"), c = await num("[data-t-count]"), a = await tabN("all"); return t === c && c === a || { t, c, a }; });
await open("synced");
await step("r3.13 a Do not contact person: one mark in the panel head and no state pill beside it", async () => { const q = await pg.evaluate(async () => { for (let o = 0; o < 6000; o += 200) { const a = await window.O01COPY.people({ offset: o, limit: 200, sort: "name" }, "probe"); const p = (a.people || []).find(x => x.doNotContact); if (p) return p.name; } return null; }); await pg.fill("[data-t-q]", q); await sleep(500); await pg.locator('.o01pp-page [data-t-row*=":"]:not(.o01pp-sk) .who .t').first().click(); await pg.waitForSelector("aside.o01pp-pn .o01pp-dnc"); await sleep(300); }, async () => { const r = await pg.evaluate(() => { const p = document.querySelector("aside.o01pp-pn"); return { n: [...p.querySelectorAll(".pill,.o01pp-dnc")].filter(x => /Do not contact/.test(x.textContent)).length, states: p.querySelectorAll(".o01pt2 .pill").length }; }); return r.n === 1 && r.states === 0 || r; });
await pg.keyboard.press("Escape"); await open("synced");
await step("r3.14 a pill of the table stays inside its column", async () => { await pg.locator('.o01pp-page [data-t-row*=":"]:not(.o01pp-sk)').first().scrollIntoViewIfNeeded(); }, async () => { const r = await pg.evaluate(() => [...document.querySelectorAll(".o01pp-page [data-t-row]:not(.o01pp-sk) .bc .pill")].filter(p => { const c = p.closest(".bc").getBoundingClientRect(), b = p.getBoundingClientRect(); return b.right > c.right - 6 && c.width > 0; }).map(p => p.textContent)); return r.length === 0 || r; });
await step("r3.15 the find mark never paints the cut end of a skill chip", () => pg.fill("[data-t-q]", "contract"), async () => { await sleep(400); const r = await pg.evaluate(() => [...document.querySelectorAll(".o01pp-page [data-t-row] .o01cp")].filter(c => c.scrollWidth > c.clientWidth + 1 && c.querySelector("mark")).filter(c => [...c.querySelectorAll("mark")].some(m => { const bg = getComputedStyle(m).backgroundColor, painted = bg !== "rgba(0, 0, 0, 0)" && bg !== "transparent" || !(window.CSS && CSS.highlights && CSS.highlights.get("pp-find")); return painted && m.getBoundingClientRect().right > c.getBoundingClientRect().right - 12; })).map(c => c.textContent)); return r.length === 0 || r; }); 
await pg.fill("[data-t-q]", "");
await step("r3.16 Consultants: the head over Manager says Manager (one label: the column's when its group shows one column), never Owner", () => pg.click('[data-t-view="consultants"]'), async () => { const g = await pg.evaluate(() => [...document.querySelectorAll(".o01tr.th.grp .bc em")].map(x => x.textContent.trim())), c = await pg.evaluate(() => [...document.querySelectorAll(".o01pp-page .o01tr.th:not(.grp) .bc")].map(x => x.textContent.trim())); return (g.includes("Manager") || c.includes("Manager")) && !g.includes("Owner") && !c.includes("Owner") || { g, c }; });
const DK = { people: ["ref", "name", "linkedin", "mails", "employer"] };
let dcalls = { check: [], list: [], decide: [] }, dstate = null;
async function mockDoubles(modeReal) {
  dcalls = { check: [], list: [], decide: [] };
  const first = await pg.evaluate(async () => (await window.O01COPY.people({ limit: 1 }, "probe")).people[0]), ids = await pg.evaluate(() => window.APP.P.map(p => p.id)), lines = await pg.evaluate(async () => (await window.O01COPY.people({ offset: 100, limit: 4 }, "probe")).people);
  dstate = { pairs: [{ pair: "p1~" + "a".repeat(24), ref: ids[1], copy: lines[0], employer: "Meuse Grid Services", why: ["name", "employer"], at: "2026-12-06T08:00:00Z" }, { pair: "p2~" + "b".repeat(24), ref: ids[2], copy: lines[1], employer: "Meuse Grid Services", why: ["name", "employer"], at: "2026-12-06T08:01:00Z" }], link: { ref: ids[0], id: first.id }, mode409: false };
  await pg.unroute("**/api/v3/copy/doubles**").catch(() => {});
  await pg.route("**/api/v3/copy/doubles**", async route => { const u = route.request().url(), body = JSON.parse(route.request().postData() || "{}"), J = o => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ mode: "real", available: true, ...o }) });
    if (u.endsWith("/doubles/check")) { dcalls.check.push(body); return J({ checked: body.people.length, linked: 1, doubtful: dstate.pairs.length, results: body.people.map(p => ({ ref: p.ref, links: p.ref === dstate.link.ref ? [{ id: dstate.link.id, kind: "candidate", crmNumber: "6", via: "linkedin" }] : [], doubtful: [] })) }); }
    if (u.endsWith("/doubles/decide")) { dcalls.decide.push(body); if (dstate.mode409) { dstate.mode409 = false; dstate.pairs = dstate.pairs.filter(p => p.pair !== body.pair); return route.fulfill({ status: 409, contentType: "application/json", body: JSON.stringify({ error: "conflict", field: "decision" }) }); } dstate.pairs = dstate.pairs.filter(p => p.pair !== body.pair); return J({ ok: true, pair: body.pair, decision: body.decision }); }
    dcalls.list.push(body); return J({ total: dstate.pairs.length, offset: 0, limit: 50, pairs: dstate.pairs }); });
}
await open("synced");
{ let n = 0; pg.on("request", r => { if (/copy\/doubles/.test(r.url())) n++; }); await pg.evaluate(() => window.APP.redraw()); await sleep(500);
  say(n === 0, "r4.1 sample mode makes no doubles call", n); }
await mockDoubles();
const before = await num("[data-t-count]");
await pg.evaluate(() => { window.O01COPY.mode = "real"; window.APP.redraw(); }); await sleep(900);
await step("r4.1 the check call holds only ref, name, linkedin, mails, employer, at most 200 people", async () => {}, async () => { const b = dcalls.check[0]; return !!b && b.people.length > 0 && b.people.length <= 200 && b.people.every(p => Object.keys(p).every(k => DK.people.includes(k)) && p.ref) || dcalls.check; });
await step("r4.2 a linked person is one line with the CRM mark (the count goes down by one and the copy line shows the person's need)", async () => {}, async () => { const c = await num("[data-t-count]"), r = await pg.evaluate(id => { const row = document.querySelector('.o01pp-page [data-t-row="' + id + '"]'); return row ? { mark: !!row.querySelector('i[data-tip="In the CRM"]'), need: !!row.querySelector(".o01pp-nd") } : null; }, dstate.link.id); return c === before - 1 && r && r.mark && r.need || { c, before, r }; });
await step("r4.3 the tile counts the total of the doubles list", async () => {}, async () => (await txt('[data-pp-open="dup"] b')).trim() === "2 duplicates" && dcalls.list.length > 0 && Array.isArray(dcalls.list[0].refs) || { t: await txt('[data-pp-open="dup"] b'), l: dcalls.list.length });
await step("r4.4 the sheet lists the pairs with the reason in words; Same person calls decide and the pair leaves", () => pg.click('[data-pp-open="dup"]'), async () => { await pg.waitForSelector("[data-pp-dsame]"); const why = await txt(".o01pp-why"); await pg.click("[data-pp-dsame]"); await sleep(600); const d = dcalls.decide[0]; return /Same name and same employer, no shared address/.test(why) && d && d.decision === "same" && d.pair.startsWith("p1~") && (await txt('[data-pp-open="dup"] b')).trim() === "1 duplicate" || { why, d }; });
await step("r4.5 Two people calls decide with the pair and the pair leaves (tile: no duplicates)", async () => { await pg.click("[data-pp-dtwo]"); await sleep(600); }, async () => { const d = dcalls.decide[1]; return d && d.decision === "two" && d.pair.startsWith("p2~") && /No duplicates/.test(await txt('[data-pp-open="dup"] b')) || { d, t: await txt('[data-pp-open="dup"] b') }; });
await mockDoubles(); dstate.mode409 = true; await pg.keyboard.press("Escape");
await pg.evaluate(() => { window.O01COPY.mode = "real"; window.APP.redraw(); }); await sleep(900);
await step("r4.6 a 409 reloads the list and says so", async () => { const l0 = dcalls.list.length; await pg.click('[data-pp-open="dup"]'); await pg.waitForSelector("[data-pp-dsame]"); await pg.click("[data-pp-dtwo]"); await sleep(700); dcalls.l0 = l0; }, async () => dcalls.list.length >= dcalls.l0 + 1 && /list changed|reloaded/i.test(await txt(".o01pp-sh")) || { l: dcalls.list.length, l0: dcalls.l0, t: (await txt(".o01pp-sh")).slice(0, 120) });
await pg.keyboard.press("Escape"); await pg.unroute("**/api/v3/copy/doubles**");
await open("synced");
await step("r4.7 the CRM row of the panel agrees with the source tile (From CRM / Not in CRM)", async () => {}, async () => { const out = []; for (let i = 0; i < 6; i++) { await pg.locator(".o01pp-page [data-t-row]:not(.o01pp-sk) .who .t").nth(i).click(); await sleep(250); const r = await pg.evaluate(() => { const t = document.querySelector("aside.o01pp-pn").innerText; const src = (t.match(/(CRM|LinkedIn|Application|CV)\s*\n?\s*source/) || [])[1] || ""; const row = /From CRM/.test(t) ? "from" : /Not in the CRM/.test(t) ? "not" : "?"; return { src, row }; }); out.push(r); await pg.keyboard.press("Escape"); await sleep(150); } return out.every(r => (r.src === "CRM") === (r.row === "from") && r.row !== "?") || out; });
for (const [w, h] of [[1440, 900], [1280, 800]]) {
  await pg.setViewportSize({ width: w, height: h });
  const overlap = () => pg.evaluate(() => { const mc = document.querySelector(".o01nt-mc:not([hidden])"); if (!mc) return { none: true }; const m = mc.getBoundingClientRect(); return { bad: [...document.querySelectorAll(".o01tr.th.grp .bc em")].filter(e => !e.classList.contains("o01nt-xg") && getComputedStyle(e).visibility !== "hidden" && getComputedStyle(e).opacity !== "0").filter(e => { const a = e.getBoundingClientRect(); return a.width > 0 && a.left < m.right && a.right > m.left && a.top < m.bottom && a.bottom > m.top; }).map(e => e.textContent) }; });
  await open("synced"); await pg.locator(".o01pp-page [data-t-row]:not(.o01pp-sk) .who .t").first().click(); await sleep(600);
  { const r = await overlap(); say(!!r.none || r.bad.length === 0, `r4.8 People ${w}: the pill "N more columns" never sits on a group label`, r); }
  await pg.goto(BASE + "?view=o01-clients&nostore=1&nopdl=1&chrome=0", { waitUntil: "load" }); await pg.waitForSelector("[data-t-row]"); await sleep(600); await pg.locator("[data-t-row] .who .t").first().click(); await sleep(700);
  { const r = await overlap(); say(!!r.none || r.bad.length === 0, `r4.8 clients list ${w}: the pill never sits on a group label`, r); }
}
await pg.setViewportSize({ width: 1440, height: 900 });
await open("synced");
await step("r4.9 a count that is redrawn (rollNums runs again) while it rolls ends on the right number, never on an in-between text", async () => {}, async () => { const r = await pg.evaluate(async () => { document.querySelector('[data-t-view="consultants"]').click(); const el0 = () => document.querySelector("[data-t-count]"); await new Promise(ok => { const t0 = performance.now(), f = () => { const e = el0(); (e && e.__tk) || performance.now() - t0 > 1500 ? ok() : requestAnimationFrame(f); }; f(); }); await new Promise(ok => setTimeout(ok, 60)); window.O01PEOPLE.rollNums(); window.O01PEOPLE.rollNums(); await new Promise(ok => setTimeout(ok, 900)); const c = el0().textContent, f = (document.querySelector("[data-t-foot]").textContent.match(/of ([\d,]+)/) || [])[1]; return { c, f, want: (await window.O01COPY.people({ view: "consultants", limit: 0 }, "probe")).total.toLocaleString("en-GB") }; }); return r.c === r.want && r.f === r.want || r; });
/* LOOP14=n: the two-keys step n times in one page; a failing run prints the order of the answers and the texts of the count */
if (process.env.LOOP14) { await open("synced"); let f = 0; for (let i = 0; i < +process.env.LOOP14; i++) { await pg.fill("[data-t-q]", ""); await sleep(250); const r = await twoKeys(); if (!r.ok) { f++; console.log("LOOP14 FAIL " + (i + 1) + " " + JSON.stringify(r)); } } console.log("LOOP14 " + (+process.env.LOOP14 - f) + " of " + process.env.LOOP14 + " passed"); await b.close(); process.exit(f ? 1 : 0); }
const markOk = async (label) => { const r = await pg.evaluate(() => { const mc = document.querySelector(".o01nt-mc:not([hidden])"); if (!mc) return { none: true }; const m = mc.getBoundingClientRect(), t = document.elementFromPoint(m.left + m.width / 2, m.top + m.height / 2); const lab = [...document.querySelectorAll(".o01tr.th.grp .bc em")].filter(e => !e.classList.contains("o01nt-xg") && getComputedStyle(e).visibility !== "hidden").filter(e => { const a = e.getBoundingClientRect(); return a.width > 0 && a.left < m.right && a.right > m.left && a.top < m.bottom && a.bottom > m.top; }).map(e => e.textContent); return { top: !!t && (t === mc || mc.contains(t)), lab }; }); return r; };
for (const [w, h, panel] of [[1280, 800, false], [1440, 900, true], [1280, 800, true]]) {
  await pg.setViewportSize({ width: w, height: h }); await open("synced"); if (panel) { await pg.locator(".o01pp-page [data-t-row]:not(.o01pp-sk) .who .t").first().click(); await sleep(600); } else await sleep(300);
  const r = await markOk(); say(!!r.none ? false : r.top && r.lab.length === 0, `r5.1 ${w}${panel ? " with the panel" : ""}: the mark "N more columns" is on top and sits on no label`, r); }
await pg.setViewportSize({ width: 1440, height: 900 }); await open("synced");
await step("r5.2 the CRM row of a person only in Moonshine offers nothing: Not in the CRM, This person is only in Moonshine", () => pg.locator(".o01pp-page [data-t-row]:not(.o01pp-sk) .who .t").first().click(), async () => { await sleep(300); const t = await pg.evaluate(() => { const r = [...document.querySelectorAll("aside.o01pp-pn .o01pp-rowl")].pop(); return r ? r.innerText : ""; }); await pg.keyboard.press("Escape"); return /Not in the CRM/.test(t) && /This person is only in Moonshine\./.test(t) && !/create|Add the person/i.test(t) || t; });
await open("synced");
await step("r5.3 a filter menu prints the number the table holds (no filter, after a find, after a view click)", async () => {}, async () => { const out = []; const menu = async () => { await pg.click('[data-t-menu="qf:skills"]'); await pg.waitForFunction(() => /Most frequent/.test((document.querySelector("[data-t-fnote]") || {}).textContent || "") && document.querySelector("[data-t-fl] [data-t-qv]")); await sleep(200); const n = +((await txt("[data-t-fnote]")).replace(/[^\d]/g, "")), c = await num("[data-t-count]"); await pg.keyboard.press("Escape"); await sleep(150); return [n, c]; };
  out.push(await menu()); await pg.fill("[data-t-q]", "contract mana"); await sleep(500); out.push(await menu()); await pg.fill("[data-t-q]", ""); await sleep(300); await pg.click('[data-t-view="consultants"]'); await sleep(500); out.push(await menu()); await pg.click('[data-t-view="all"]'); return out.every(x => x[0] === x[1]) || out; });
await open("importing");
await step("r5.4 during an import no view is larger than All people", async () => {}, async () => { const n = await pg.evaluate(() => [...document.querySelectorAll("[data-t-view] em.num")].map(e => +e.textContent.replace(/\D/g, ""))); return n.length >= 5 && n.every(x => x <= n[0]) || n; });
await open("synced");
await step("r5.5 a click on the sync button turns, says Checking, then Up to date, just now", async () => {}, async () => { const r = await pg.evaluate(async () => { const seen = new Set(); const b = document.querySelector("[data-pp-sync]"); b.click(); const t0 = performance.now(); let spin = 0; await new Promise(ok => { const f = () => { const t = (document.querySelector("[data-pp-copy]") || {}).textContent || ""; seen.add(/Checking/.test(t) ? "c" : /Up to date, just now/.test(t) ? "u" : "o"); const s = document.querySelector("[data-pp-sync] .ic, [data-pp-sync] svg"); if (s && s.getAnimations().length) spin = 1; performance.now() - t0 > 2500 ? ok() : requestAnimationFrame(f); }; f(); }); return { seen: [...seen], spin }; }); return r.seen.includes("c") && r.seen.includes("u") && r.spin === 1 || r; });
for (const [p, word, re] of [["import", "state 1", /Importing/], ["noanswer", "state 8", /No answer/]]) {
  await pg.goto(BASE + "?view=o01-people&chrome=0&nostore=1&nopdl=1&copystate=" + p, { waitUntil: "load" }); await pg.waitForSelector(".o01pp-page [data-t-row]:not(.o01pp-sk)"); await sleep(500);
  say(re.test(await txt("[data-pp-copy]")) && await cnt("[data-pp-banner]") === 1, `r5.5 sample mode with copystate=${p} shows ${word}`, await txt("[data-pp-copy]"));
  const pgR = await b.newPage({ viewport: { width: 1440, height: 900 } }); await pgR.addInitScript(() => { let v; Object.defineProperty(window, "O01COPY", { configurable: true, get: () => v, set: x => { if (x && typeof x === "object") x.mode = "real"; v = x; } }); });
  await pgR.goto(BASE + "?view=o01-people&chrome=0&nostore=1&nopdl=1&copystate=" + p, { waitUntil: "load" }); await pgR.waitForTimeout(1500);
  const rt = await pgR.evaluate(() => (document.querySelector("[data-pp-copy]") || {}).textContent || "none"); await pgR.close();
  say(!re.test(rt), `r5.5 in real mode copystate=${p} changes nothing`, rt);
}
await pg.goto(BASE + "?view=o01-people&chrome=0&nostore=1&nopdl=1", { waitUntil: "load" }); await pg.waitForSelector(".o01pp-page [data-t-row]:not(.o01pp-sk)"); await sleep(400);
await step("r5.6 no figure of the Sources tile is cut", async () => {}, async () => { const r = await pg.evaluate(() => { const tile = [...document.querySelectorAll(".o01pp-k.w")].find(x => /Sources/.test(x.textContent)), T = tile.getBoundingClientRect(); return [...tile.querySelectorAll(".o01pp-lg span")].map(sp => { const b = sp.getBoundingClientRect(); return { t: sp.textContent, ok: b.right <= T.right && sp.scrollWidth <= sp.clientWidth + 1 && b.bottom <= T.bottom }; }).filter(x => !x.ok); }); return r.length === 0 || r; });
await step("r5.7 the first need chip of each line shows at least ten letters", async () => {}, async () => { const r = await pg.evaluate(() => [...document.querySelectorAll(".o01pp-page [data-t-row]:not(.o01pp-sk)")].map(row => { const e = row.querySelector(".o01pp-nd .e"); return e && e.textContent.length > 10 ? Math.floor(e.textContent.length * e.clientWidth / Math.max(e.scrollWidth, 1)) : 99; }).filter(n => n < 10)); return r.length === 0 || r; });
await step("r5.8 Consultants: the Bench pill is on the row's centre line, a bench person's Availability has a second line No mission yet", () => pg.click('[data-t-view="bench"]').catch(async () => { await pg.click('[data-t-menu="vmore"]'); await pg.click('[data-t-vmi="bench"]'); }), async () => { await sleep(500); const r = await pg.evaluate(() => { const row = document.querySelector(".o01pp-page [data-t-row]:not(.o01pp-sk)"), p = row.querySelector(".pill"), R = row.getBoundingClientRect(), P = p.getBoundingClientRect(); return { d: Math.abs((P.top + P.bottom) / 2 - (R.top + R.bottom) / 2), t: row.textContent }; }); return r.d <= 3 && /No mission yet/.test(r.t) || r; });
await step("r5.9 the sync button has a title and an aria-label", async () => {}, async () => { const a = await pg.evaluate(() => { const b = document.querySelector("[data-pp-sync]"); return [b.title, b.getAttribute("aria-label")]; }); return a[0] === "Sync with the CRM now" && a[1] === "Sync with the CRM now" || a; });
await open("synced");
await step("r5.10 the doubles sheet says Added by hand for a person added through Add a person", async () => { await pg.click('[data-pp-new="hand"]'); await pg.fill('[data-pp-f="name"]', "Zita Hanbury"); await pg.fill('[data-pp-f="title"]', "Claims engineer"); await pg.click("[data-pp-newok]"); await sleep(500); await pg.keyboard.press("Escape"); await mockDoubles(); const id = await pg.evaluate(() => window.APP.P.find(p => p.name === "Zita Hanbury").id); dstate.pairs[0].ref = id; await pg.evaluate(() => { window.O01COPY.mode = "real"; window.APP.redraw(); }); await sleep(900); await pg.click('[data-pp-open="dup"]'); await pg.waitForSelector("[data-pp-dsame]"); await sleep(300); }, async () => { const t = await txt(".o01pp-dg"); await pg.keyboard.press("Escape"); return /Added by hand/.test(t) && !/Found by a search/.test(t) || t; });
await pg.setViewportSize({ width: 1280, height: 800 }); await open("synced");
const topOk = sel => pg.evaluate(s => [...document.querySelectorAll(s)].filter(e => e.getClientRects().length && !e.hidden).map(e => { const r = e.getBoundingClientRect(), t = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return { t: e.textContent.trim().slice(0, 18), ok: !!t && (t === e || e.contains(t)) }; }), sel);
await step("r6b.1 at 1280 the views' More menu is on top of the table: every item is reachable and the last one can be clicked", async () => { await pg.click('[data-t-menu="vmore"]'); await sleep(300); }, async () => { const r = await topOk("[data-t-vmi]"); const bad = r.filter(x => !x.ok); if (!r.length || bad.length) return { r }; await pg.locator("[data-t-vmi]:visible").last().click({ timeout: 3000 }); await sleep(400); return (await tabN("notcontacted")) > 0 && true; });
await open("synced");
await step("r6b.1 at 1280 the quick filters' More menu is on top of the table: every item is reachable", async () => { await pg.click('[data-t-menu="qmore"]'); await sleep(300); }, async () => { const r = await topOk("[data-t-qmi]"); return r.length > 0 && r.every(x => x.ok) || r; });
await pg.keyboard.press("Escape");
const widths = () => pg.evaluate(() => Object.fromEntries([...document.querySelectorAll(".o01tr.th:not(.grp) > .bc")].map(h => [h.textContent.trim(), h.getBoundingClientRect().width])));
const colsOk = base => pg.evaluate(base => { const tb = document.querySelector(".o01nt-tb"), bw = tb.closest(".o01bw"), R = bw.getBoundingClientRect(), hs = [...document.querySelectorAll(".o01tr.th:not(.grp) > .bc")], over = [], vis = []; hs.forEach(h => { const r = h.getBoundingClientRect(); if (!r.width || h.classList.contains("o01nt-xh")) return; vis.push(r); const k = h.textContent.trim(); if (base[k] && r.width > base[k] + 24.5) over.push([k.slice(0, 14), Math.round(r.width), Math.round(base[k])]); }); return { over, strip: Math.round(R.right - Math.max(...vis.map(r => Math.min(r.right, R.right)))), runsUnder: vis.some(r => r.right > R.right + 1) }; }, base);
await step("r6c.1 people, 1280 with the panel open: every column keeps its own width (no more than its width plus 24 px), the next one runs under the edge", async () => { await pg.setViewportSize({ width: 1280, height: 800 }); await open("synced"); global.__base1 = await widths(); await pg.locator(".o01pp-page [data-t-row]:not(.o01pp-sk) .who .t").first().click(); await sleep(600); }, async () => { const r = await colsOk(global.__base1); return r.over.length === 0 && r.strip <= 24 && r.runsUnder || r; });
await step("r6c.1 clients list, 1280 and 1440 with the panel open: the same", async () => {}, async () => { const out = []; for (const w of [1280, 1440]) { await pg.setViewportSize({ width: w, height: w === 1280 ? 800 : 900 }); await pg.goto(BASE + "?view=o01-clients&nostore=1&nopdl=1&chrome=0", { waitUntil: "load" }); await pg.waitForSelector("[data-t-row]"); await sleep(700); const base = await widths(); await pg.locator("[data-t-row] .who .t").first().click(); await sleep(700); out.push(await colsOk(base)); } return out.every(r => r.over.length === 0 && r.strip <= 24) || out; });
await step("r6c.2 the whole header cell of a sortable column sorts (a click right of its label)", async () => { await pg.setViewportSize({ width: 1440, height: 900 }); await open("synced"); }, async () => { const p = await pg.evaluate(() => { const b = [...document.querySelectorAll(".o01tr.th:not(.grp) .o01sh")].find(x => /CRM state/.test(x.textContent)), c = b.closest(".bc"), r = b.getBoundingClientRect(), cr = c.getBoundingClientRect(); return { x: Math.min(cr.right - 14, r.right + 14), y: r.top + r.height / 2, ok: r.right + 14 < cr.right - 8 }; }); await pg.mouse.click(p.x, p.y); await sleep(500); const on = await pg.evaluate(() => !![...document.querySelectorAll(".o01tr.th:not(.grp) .o01sh.on")].find(x => /CRM state/.test(x.textContent))); return p.ok && on || { p, on }; });
await pg.setViewportSize({ width: 1440, height: 900 });
await step("r6b.2 the no-answer state gives the day and time of the copy, in the banner and in the tile's tip", async () => { await pg.goto(BASE + "?view=o01-people&chrome=0&nostore=1&nopdl=1&copystate=noanswer", { waitUntil: "load" }); await pg.waitForSelector("[data-pp-banner]"); await sleep(900); }, async () => { const bn = await txt("[data-pp-banner]"), tip = await pg.evaluate(() => (document.querySelector("[data-pp-copy] [data-tip], [data-pp-copy][data-tip]") || {}).dataset ? (document.querySelector("[data-pp-copy] [data-tip], [data-pp-copy][data-tip]").dataset.tip || "") : ""); return /You see the copy of \d+ \w+ \d\d:\d\d/.test(bn) && /\d+ \w+ \d\d:\d\d/.test(tip) || { bn, tip }; });
await open("synced");
await step("r6b.3 the text of every CRM state pill is centred in its pill (the centre of the text is within 1 px of the centre of the pill)", async () => {}, async () => { const r = await pg.evaluate(() => [...document.querySelectorAll(".o01pp-page [data-t-row]:not(.o01pp-sk) .bc > .pill:not(:has(svg))")].map(p => { const rg = document.createRange(); rg.selectNodeContents(p.querySelector(".o01pp-pt") || p); const t = rg.getBoundingClientRect(), b = p.getBoundingClientRect(); return { n: p.textContent.trim(), d: Math.abs((t.top - b.top) - (b.bottom - t.bottom)) }; }).filter(x => x.d > 2.01)); return r.length === 0 || r; });
for (const w of [1440, 1280]) { await pg.setViewportSize({ width: w, height: w === 1440 ? 900 : 800 }); await open("synced"); await sleep(300);
  await step(`r6b.4 ${w}: the three sources (CRM, LinkedIn, CV) are on the page, whole`, async () => {}, async () => { const exp = await pg.evaluate(async () => { const c = (await window.O01COPY.status()).counts, K = window.APP; return { b: (c.candidate + c.resource).toLocaleString("en-GB"), l: K.P.filter(p => !(p.bo && p.bo.id)).length }; }); const r = await pg.evaluate(() => { const els = [...document.querySelectorAll(".o01pp-lg, .o01pp-src1")].filter(e => e.getClientRects().length && getComputedStyle(e).visibility !== "hidden"), e = els[0]; if (!e) return null; const tile = e.closest(".o01pp-k").getBoundingClientRect(), rg = document.createRange(); rg.selectNodeContents(e); const rs = [...rg.getClientRects()]; return { t: e.textContent.replace(/\s+/g, " ").trim(), whole: e.scrollWidth <= e.clientWidth + 1 && rs.every(x => x.right <= tile.right - 4 && x.left >= tile.left) }; }); return !!r && r.whole && r.t.includes("CRM") && r.t.includes(exp.b) && /LinkedIn\s*\d/.test(r.t) && /CV\s*\d/.test(r.t) || { r, exp }; }); }
await pg.setViewportSize({ width: 1440, height: 900 }); await open("synced");
await step("r6b.6 at 1440 the tile row is one line high (88 px, at most 92)", async () => {}, async () => { const h = await pg.evaluate(() => Math.round(document.querySelector(".o01pp-strip").getBoundingClientRect().height)); return h <= 92 || h; });
await step("r6b.5 the doubles sheet of the invented copy has no empty value before a comma", async () => { await pg.click('[data-pp-open="dup"]'); await sleep(500); }, async () => { const t = await txt(".o01pp-dh.b"); await pg.keyboard.press("Escape"); return !/^\s*[,]|\n\s*,/.test(t) && !/^[^\n]*\n\s*,/.test(t) || t; });
await step("r6b.7 a More button shows no tip while its menu is open", async () => { await pg.setViewportSize({ width: 1280, height: 800 }); await open("synced"); await pg.click('[data-t-menu="vmore"]'); await sleep(300); }, async () => { const t = await pg.evaluate(() => document.querySelector('[data-t-menu="vmore"]').dataset.tip || ""); await pg.keyboard.press("Escape"); return t === "" || t; });
await step("r6b.8 the no-answer banner and the import banner have the same gap below them", async () => { await pg.setViewportSize({ width: 1440, height: 900 }); await open("synced"); await pg.evaluate(() => { window.O01COPY.sample.set("noanswer"); window.APP.redraw(); }); await sleep(600); }, async () => { const g = await pg.evaluate(() => { const b = document.querySelector("[data-pp-banner]"), n = document.querySelector(".o01nt-bar"); return Math.round(n.getBoundingClientRect().top - b.getBoundingClientRect().bottom); }); await pg.evaluate(() => { window.O01COPY.sample.set("importing"); window.APP.redraw(); }); await sleep(600); const g2 = await pg.evaluate(() => { const b = document.querySelector("[data-pp-banner]"), n = document.querySelector(".o01nt-bar"); return Math.round(n.getBoundingClientRect().top - b.getBoundingClientRect().bottom); }); return g >= 8 && g === g2 || { g, g2 }; });
await open("synced");
await step("r6b.9 the four head buttons of the panel have a title and an aria-label", async () => { await pg.locator(".o01pp-page [data-t-row]:not(.o01pp-sk) .who .t").first().click(); await sleep(400); }, async () => { const r = await pg.evaluate(() => [...document.querySelectorAll("aside.o01pp-pn .o01pt2 button")].map(b => [b.title, b.getAttribute("aria-label")]).filter(x => !x[0] || !x[1])); const n = await cnt("aside.o01pp-pn .o01pt2 button"); return n === 4 && r.length === 0 || { n, r }; });
await step("r6b.9 the same for a person of the copy", async () => { await pg.keyboard.press("Escape"); await pg.locator('.o01pp-page [data-t-row*=":"]:not(.o01pp-sk) .who .t').first().click(); await sleep(500); }, async () => { const r = await pg.evaluate(() => [...document.querySelectorAll("aside.o01pp-pn .o01pt2 button")].map(b => [b.title, b.getAttribute("aria-label")]).filter(x => !x[0] || !x[1])); return r.length === 0 || r; });
await step("r6b.10 the Consultants pill says On the bench", async () => { await pg.keyboard.press("Escape"); await pg.click('[data-t-view="bench"]'); await sleep(600); }, async () => { const t = await txt(".o01pp-page [data-t-row]:not(.o01pp-sk) .bc > .pill"); return /On the bench/.test(t) || t; });
await round7();
if (process.env.PCBASE) { await pcPanel(); await phSteps(); }
await dlPanel(); /* person-download r1: the Download button on the panel's files lines */
await cvSteps(); /* person-cv r1: the CV steps run in every full run (real mode at PCBASE, else APP_BASE), so the plain runner line proves them */
console.log("ERRORS " + errs.length + (errs.length ? " " + JSON.stringify(errs.slice(0, 4)) : ""));
console.log("LOAD " + load());
console.log("RESULT " + (bad ? bad + " of " + n + " checks BAD" : "all " + n + " checks OK"));
clearTimeout(kill); await b.close(); process.exit(bad || errs.length ? 1 : 0);

async function round7() {
  const zz = ms => pg.waitForTimeout(ms);
  const size = async w => { await pg.setViewportSize({ width: w, height: w === 1440 ? 900 : 800 }); };
  /* the lines of the table in order, with what a check needs: a group head or a person (name, experience, town) */
  const lines = () => pg.evaluate(() => { const hs = [...document.querySelectorAll(".o01tr.th:not(.grp) > .bc")], ie = hs.findIndex(h => /Experience/.test(h.textContent)), il = hs.findIndex(h => /Location/.test(h.textContent));
    return [...document.querySelectorAll(".o01pp-page [data-t-body] > *")].filter(e => e.matches("[data-t-row]:not(.o01pp-sk), .o01pp-gh")).map(e => e.matches(".o01pp-gh") ? { h: e.innerText.replace(/\s+/g, " ").trim() } : { id: e.dataset.tRow, ao: !!e.querySelector(".o01pp-ao"), x: (e.children[ie] || {}).innerText, l: ((e.children[il] || {}).innerText || "").trim() }); });
  /* P1: the In needs quick filter at 1440 */
  await size(1440); await open("synced");
  let menu = null;
  await step("r7.P1 1440: the In needs menu shows each need with the number of its people, and picking a need shows exactly those people", async () => { await pg.click('[data-t-menu="qf:needs"]'); await zz(700); }, async () => {
    menu = await pg.evaluate(() => [...document.querySelectorAll("[data-t-qv=needs]")].map(b => ({ v: b.dataset.v, n: +b.querySelector("em").textContent.replace(/\D/g, "") })));
    const inNeed = await pg.evaluate(() => +((document.querySelector('[data-t-view="inneed"] em') || {}).textContent || "0").replace(/\D/g, ""));
    const top = menu.slice().sort((a, b) => b.n - a.n)[0];
    if (!menu.length || !top || !top.n) return { menu, inNeed };
    await pg.click(`[data-t-qv=needs][data-v="${top.v}"]`); await pg.keyboard.press("Escape"); await zz(700);
    const rows = await pg.evaluate(() => [...document.querySelectorAll(".o01pp-page [data-t-row]:not(.o01pp-sk)")].map(r => r.innerText.replace(/\s+/g, " ")));
    const c = await num("[data-t-count]");
    const allIn = rows.every(t => t.includes(top.v.slice(0, 8)));
    return (rows.length === top.n && c === top.n && allIn && top.n <= inNeed) || { menu, top, rows: rows.length, c, allIn, inNeed };
  });
  /* P2: the same menu at 1280, through More */
  await size(1280); await open("synced");
  await step("r7.P2 1280: More > In needs loads (no Loading after 2 s), lists the needs with their numbers, and a pick shows those people", async () => { await pg.click('[data-t-menu="qmore"]'); await zz(300); await pg.click('[data-t-qmi="needs"]'); await zz(2000); }, async () => {
    const t = await pg.evaluate(() => (document.querySelector(".o01nt-qmw .o01nt-pop") || {}).innerText || "");
    const items = await pg.evaluate(() => [...document.querySelectorAll("[data-t-qv=needs]")].map(b => ({ v: b.dataset.v, n: +b.querySelector("em").textContent.replace(/\D/g, "") })));
    const top = items.slice().sort((a, b) => b.n - a.n)[0];
    if (/Loading/.test(t) || !top || !top.n) return { t: t.slice(0, 120), items };
    await pg.click(`[data-t-qv=needs][data-v="${top.v}"]`); await pg.keyboard.press("Escape"); await zz(700);
    const rows = await cnt(ROWS), c = await num("[data-t-count]");
    return (rows === top.n && c === top.n) || { top, rows, c };
  });
  /* P3: under a sort the people of Moonshine only are one group said apart, sorted inside; then the people of CRM, sorted */
  await size(1440);
  const yrs = s => { const m = String(s || "").match(/(\d+)/); return m ? +m[1] : null; };
  for (const [col, lab] of [["exp", "Experience"], ["loc", "Location"]]) for (const dir of ["first", "second"]) {
    await step(`r7.P3 sort by ${lab}, ${dir} click: a head "In Moonshine only" with its count, those people in the arrow's order, then a head for the people of CRM, one total in the foot`, async () => {
      if (dir === "first") { await open("synced"); }
      await pg.click(`.o01tr.th:not(.grp) [data-t-sort="${col}"]`); await zz(800);
    }, async () => {
      const L = await lines(), d = await pg.evaluate(() => { const a = document.querySelector(".o01tr.th:not(.grp) .o01sh.on .ic, .o01tr.th:not(.grp) .o01sh.on svg"); return a ? (a.outerHTML.includes("arrow-down") ? -1 : 1) : 0; });
      const h0 = L[0] && L[0].h, iB = L.findIndex((x, i) => i > 0 && x.h), grp = L.slice(1, iB > 0 ? iB : undefined);
      if (!h0 || !/In Moonshine only/.test(h0) || iB < 0) return { h0, iB, first: L.slice(0, 3) };
      const nA = +(h0.match(/(\d+)/) || [0, -1])[1];
      const key = col === "exp" ? (x => yrs(x.x)) : (x => /Not stated/.test(x.l) ? "" : x.l);
      const ks = grp.map(key).filter(v => v !== null && v !== "");
      let ok = true; for (let i = 1; i < ks.length; i++) { const c = typeof ks[i] === "number" ? ks[i] - ks[i - 1] : String(ks[i]).localeCompare(String(ks[i - 1])); if (c * d < 0) ok = false; }
      const allAo = grp.every(x => x.ao), foot = await txt("[data-t-foot]"), cnt0 = await txt("[data-t-count]");
      return (d !== 0 && ok && allAo && grp.length === nA && /In the CRM/.test(L[iB].h) && /of 23,560/.test(foot) && cnt0.replace(/\D/g, "") === "23560") || { d, ok, ks, allAo, n: grp.length, nA, hB: L[iB].h, foot, cnt0 };
    });
  }
  /* P5: the skills "+N" chip shows its number whole */
  await open("synced");
  await step("r7.P5 every skills +N chip shows its number whole (+8, no cut)", async () => {}, async () => { const r = await pg.evaluate(() => [...document.querySelectorAll(".o01pp-page [data-t-row]:not(.o01pp-sk) .o01cp.m")].filter(e => e.getClientRects().length).map(e => ({ t: e.textContent, w: e.clientWidth, s: e.scrollWidth }))); const bad = r.filter(x => x.s > x.w || !/^\+\d+$/.test(x.t)); return r.length > 0 && !bad.length || { n: r.length, bad: bad.slice(0, 4) }; });
  /* P6: the find mark covers matched letters only, never the ellipsis of a cut text */
  await step("r7.P6 find 'contract mana': no mark paints the ellipsis of a cut title or chip", async () => { await pg.fill("[data-t-q]", "contract mana"); await zz(900); }, async () => {
    const r = await pg.evaluate(() => { const out = []; document.querySelectorAll(".o01pp-page [data-t-row]:not(.o01pp-sk) mark.o01pp-mk").forEach(m => { const box = m.closest("small, b, .o01cp, .e"); if (!box || box.scrollWidth <= box.clientWidth) return; const bg = getComputedStyle(m).backgroundColor, painted = bg !== "rgba(0, 0, 0, 0)" && bg !== "transparent"; const B = box.getBoundingClientRect(), M = m.getBoundingClientRect(); if (painted && M.right > B.right - 12) out.push({ t: box.textContent.slice(0, 40), m: m.textContent }); }); return { out, marks: document.querySelectorAll(".o01pp-page mark.o01pp-mk").length, hl: !!(window.CSS && CSS.highlights && CSS.highlights.get("pp-find") && CSS.highlights.get("pp-find").size) }; });
    return (r.out.length === 0 && r.marks > 0 && r.hl) || r;
  });
  /* P7: a missing experience reads Not stated everywhere */
  await step("r7.P7 Experience low to high: a missing experience reads Not stated, never None", async () => { await pg.fill("[data-t-q]", ""); await zz(500); await pg.click('.o01tr.th:not(.grp) [data-t-sort="exp"]'); await zz(500); await pg.click('.o01tr.th:not(.grp) [data-t-sort="exp"]'); await zz(800); }, async () => {
    const r = await pg.evaluate(() => { const hs = [...document.querySelectorAll(".o01tr.th:not(.grp) > .bc")], i = hs.findIndex(h => /Experience/.test(h.textContent)); return [...document.querySelectorAll(".o01pp-page [data-t-row]:not(.o01pp-sk)")].map(r => (r.children[i] || {}).innerText); });
    return (!r.some(t => /^None$/.test(String(t).trim())) && r.some(t => /Not stated/.test(t))) || r.slice(0, 20);
  });
  /* P8: the views' More menu shows the chosen view with the tick of a one-choice list (no square boxes) */
  await size(1280); await open("synced");
  await step("r7.P8 1280: the views' More menu has no square boxes; the chosen view carries the one-choice tick", async () => { await pg.click('[data-t-menu="vmore"]'); await zz(300); await pg.locator("[data-t-vmi]:visible").last().click(); await zz(500); await pg.click('[data-t-menu="vmore"]'); await zz(300); }, async () => {
    const r = await pg.evaluate(() => { const m = document.querySelector(".o01nt-vmw .o01nt-pop"); if (!m) return { m: 0 }; const its = [...m.querySelectorAll("[data-t-vmi]")].filter(e => !e.hidden); return { boxes: m.querySelectorAll(".o01nt-ck").length, items: its.map(e => ({ on: e.classList.contains("on"), tick: !!e.querySelector(".o01nt-ok svg, .o01nt-ok .ic") && getComputedStyle(e.querySelector(".o01nt-ok")).visibility !== "hidden" && +getComputedStyle(e.querySelector(".o01nt-ok")).opacity > 0.5 })) }; });
    const on = (r.items || []).filter(x => x.on);
    return (r.boxes === 0 && on.length === 1 && on[0].tick && r.items.filter(x => !x.on).every(x => !x.tick)) || r;
  });
  await pg.keyboard.press("Escape");
  /* P9: at 1280 the removed tile reads whole */
  await open("synced");
  await step("r7.P9 1280: the removed tile reads whole (no ellipsis, its lines inside the tile)", async () => {}, async () => { const r = await pg.evaluate(() => { const t = document.querySelector('[data-pp-open="removed"]'), T = t.getBoundingClientRect(); return [...t.querySelectorAll(".o01pp-t b, .o01pp-t small")].map(e => { const rg = document.createRange(); rg.selectNodeContents(e); const R = rg.getBoundingClientRect(); return { t: e.textContent, cut: e.scrollWidth > e.clientWidth + 0.5, out: R.right > T.right - 4 || R.right > e.getBoundingClientRect().right + 0.5 }; }); }); return r.length === 2 && r.every(x => !x.cut && !x.out) || r; });
  /* P4: the three longest frames of a 2,000-line wheel scroll and what ran in them: a Chromium trace (performance marks at each frame give its edges; the main thread's tasks inside each long frame are summed by kind, with the script entry points named) */
  await size(1440); await open("synced");
  {
    const box = await pg.locator(".o01pp-page .o01bw").boundingBox();
    await pg.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    const cpu = +(process.env.R7CPU || 1); /* R7CPU=4 slows the page's main thread four times (Chromium's CPU throttling): the share of a busy Mac */
    const cdp = cpu > 1 ? await pg.context().newCDPSession(pg) : null; if (cdp) await cdp.send("Emulation.setCPUThrottlingRate", { rate: cpu });
    await b.startTracing(pg, { categories: ["devtools.timeline", "disabled-by-default-devtools.timeline", "blink.user_timing", "v8", "disabled-by-default-v8.gc"] });
    await pg.evaluate(() => { let i = 0, on = true; const f = () => { performance.mark("r7f" + (i++)); if (on) requestAnimationFrame(f); }; requestAnimationFrame(f); window.__frStop = () => { on = false; }; });
    /* the page's own extra work: a line already drawn that is drawn again (removed and added back in one change) while the list only scrolls */
    await pg.evaluate(() => { window.__redrawn = 0; const body = document.querySelector(".o01pp-page [data-t-body]"), k = n => n.nodeType === 1 && n.matches("[data-t-row]:not(.o01pp-sk)") ? n.dataset.tRow : null;
      window.__mo = new MutationObserver(ms => { const rem = new Set(), add = new Set(); ms.forEach(m => { m.removedNodes.forEach(n => { const x = k(n); if (x) rem.add(x); }); m.addedNodes.forEach(n => { const x = k(n); if (x) add.add(x); }); }); add.forEach(x => { if (rem.has(x)) window.__redrawn++; }); });
      window.__mo.observe(body, { childList: true }); });
    for (let i = 0; i < 110; i++) { await pg.mouse.wheel(0, 900); await zz(16); }
    await zz(400);
    const scrolled = await pg.evaluate(() => { window.__frStop(); return Math.round(document.querySelector(".o01pp-page .o01bw").scrollTop); });
    const redrawn = await pg.evaluate(() => { window.__mo.disconnect(); return window.__redrawn; });
    if (cdp) await cdp.send("Emulation.setCPUThrottlingRate", { rate: 1 });
    const buf = await b.stopTracing(), ev = JSON.parse(buf.toString()).traceEvents || [];
    const tn = ev.find(e => e.name === "thread_name" && e.args && e.args.name === "CrRendererMain" && ev.some(m => m.pid === e.pid && /^r7f/.test(m.name || "")));
    const main = tn ? ev.filter(e => e.pid === tn.pid && e.tid === tn.tid) : [];
    const marks = main.filter(e => /^r7f\d+$/.test(e.name || "")).map(e => e.ts).sort((a, c) => a - c);
    const gaps = []; for (let i = 1; i < marks.length; i++) gaps.push({ a: marks[i - 1], z: marks[i], d: (marks[i] - marks[i - 1]) / 1000 });
    const X = main.filter(e => e.ph === "X" && e.dur != null);
    const kind = n => /^(FunctionCall|EvaluateScript|EventDispatch|FireAnimationFrame|TimerFire|v8\.callFunction|V8\.Execute)$/.test(n) ? "script" : n === "UpdateLayoutTree" || n === "RecalculateStyles" ? "style" : n === "Layout" ? "layout" : /^(Paint|PrePaint|Layerize|UpdateLayer|CompositeLayers|PaintImage|Commit)$/.test(n) ? "paint" : /GC|Scavenge|MarkCompact/i.test(n) ? "gc" : n === "ParseHTML" || n === "ParseAuthorStyleSheet" ? "parse" : null;
    const inside = (g, e) => e.ts < g.z && e.ts + e.dur > g.a;
    const top = gaps.slice().sort((x, y) => y.d - x.d).slice(0, 3).map(g => {
      const es = X.filter(e => inside(g, e)), tasks = es.filter(e => e.name === "RunTask"), busy = tasks.reduce((s0, e) => s0 + Math.min(e.ts + e.dur, g.z) - Math.max(e.ts, g.a), 0) / 1000;
      const by = {}; es.forEach(e => { const k = kind(e.name); if (!k) return; /* an event inside a script event of the same kind is counted once */ if (k === "script" && es.some(o => o !== e && kind(o.name) === "script" && o.ts <= e.ts && o.ts + o.dur >= e.ts + e.dur && o.dur > e.dur)) return; by[k] = Math.round(((by[k] || 0) + e.dur / 1000) * 10) / 10; });
      const fns = es.filter(e => e.name === "FunctionCall" || e.name === "EventDispatch" || e.name === "FireAnimationFrame").sort((x, y) => y.dur - x.dur).slice(0, 4).map(e => { const d = (e.args && e.args.data) || {}; return `${e.name}${d.type ? "(" + d.type + ")" : ""} ${d.functionName || ""}${d.url ? "@" + String(d.url).split("/").pop().split("?")[0] + ":" + (d.lineNumber || "") : ""} ${Math.round(e.dur / 100) / 10}ms`; });
      return { frameMs: Math.round(g.d * 10) / 10, mainBusyMs: Math.round(busy * 10) / 10, mainIdleMs: Math.round((g.d - busy) * 10) / 10, byKind: by, top: fns };
    });
    const over = gaps.filter(g => g.d > 50).length;
    console.log("INFO r7.P4 scroll trace" + (cpu > 1 ? " at CPU x" + cpu : "") + " (" + gaps.length + " frames, " + over + " over 50 ms, scrolled " + scrolled + " px, load " + load() + "): the three longest frames: " + JSON.stringify(top));
    say(gaps.length > 100 && scrolled > 50000 && top.length === 3, "r7.P4 the scroll trace ran: the three longest frames and what ran in them are on the INFO line above", { frames: gaps.length, scrolled });
    say(redrawn === 0, "r7.P4 while the list scrolls no line already drawn is drawn again (a page of lines that arrives fills only its grey places)", { redrawn });
  }
}

/* PERSON FROM THE COPY (lane person-copy-screen, 6 Dec): the panel of a CRM person shows the jobs, the diplomas and the CV files the copy holds.
   Real mode (real=1, the store on); the one-person answer of the copy is faked in the page (invented people, the same as drive-person-copy.mjs). */
async function pcPanel() {
  const PB = process.env.PCBASE || BASE, fs = await import("node:fs"), { fakePerson } = await import("./drive-person-copy.mjs");
  const ROWC = '.o01pp-page [data-t-row*=":"]:not(.o01pp-sk)';
  for (const [w, h] of [[1440, 900], [1280, 800]]) {
    const q = await b.newPage({ viewport: { width: w, height: h } }); q.setDefaultTimeout(6000);
    q.on("pageerror", e => errs.push(w + " PAGEERROR " + String(e).slice(0, 200)));
    if (process.env.PCFILES) await q.route(/\/app\/app\/ui\/(screen-people\.js|screen-person\.js|lane-people\.css|lane-person\.css)(\?|$)/, r => { const f = new URL(r.request().url()).pathname.split("/").pop(); r.fulfill({ body: fs.readFileSync(path.join(process.env.PCFILES, f), "utf8"), contentType: f.endsWith(".css") ? "text/css" : "text/javascript" }); });
    const rich = new Set(); await q.route("**/api/v3/copy/person**", r => { const id = new URL(r.request().url()).searchParams.get("id"); r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(fakePerson(id, rich.has(id))) }); });
    await q.goto(PB + "?view=o01-people&chrome=0&real=1&nopdl=1", { waitUntil: "load" }); await q.waitForSelector(ROWC, { timeout: 12000 }); await q.waitForTimeout(400);
    const y = () => q.evaluate(() => { const g = s => { const e = document.querySelector(s); return e ? Math.round(e.getBoundingClientRect().top) : -1; }; return [g(".o01pp-strip"), g(".o01nt-vt"), g("[data-t-q]")].join(","); });
    const y0 = await y();
    const openRow = async (i, isRich) => { const id = await q.locator(ROWC).nth(i).getAttribute("data-t-row"); if (isRich) rich.add(id); await q.locator(ROWC + " .who .t").nth(i).click(); await q.waitForSelector("aside.o01pp-pn .o01pp-hi", { timeout: 6000 }); await q.waitForTimeout(450); return id; };
    const P = s => q.evaluate(s => { const a = document.querySelector("aside.o01pp-pn"); return a ? [...a.querySelectorAll(s)] .map(x => x.innerText.trim()) : null; }, s);
    const labs = () => q.evaluate(() => [...document.querySelectorAll("aside.o01pp-pn .o01lab")].map(x => x.firstChild.textContent.trim()));
    let id; try { id = await openRow(0, true); } catch (e) { say(false, `pc ${w}: a person of the copy opens in the panel`, String(e).slice(0, 160)); await q.close(); continue; }
    const y1 = await y();
    const jobs = await P(".o01pc-b[data-pc-exp] .o01pc-job"), L = await labs(), nm = await P(".o01pc-b[data-pc-exp] [data-pp-full]");
    const order = L.indexOf("Experience") > L.indexOf("Profile") && L.indexOf("Experience") < L.indexOf("CRM history") && L.indexOf("Education") === L.indexOf("Experience") + 1;
    say(!!jobs && jobs.length === 3 && /^Invented Works Lead\nQuellmark Harbour · Since May 2024 · Port Invent$/.test(jobs[0]) && /^Invented Site Manager\nBrisant Works · March 2021 to June 2023 · Sampleton$/.test(jobs[1]) && nm && nm[0] === "2 more" && order, `pc1 ${w}: under the three tiles an Experience block with the three newest jobs (title; company, dates and place) and "2 more"`, { jobs, nm, L });
    say(!!(await P(".o01pc-b[data-pc-exp] .o01pc-job>small")) && await q.evaluate(() => { const j = document.querySelector("aside.o01pp-pn .o01pc-job"); if (!j || !j.querySelector("small")) return false; const b = j.querySelector("b"), s = j.querySelector("small"); return parseFloat(getComputedStyle(s).fontSize) < parseFloat(getComputedStyle(b).fontSize) && getComputedStyle(s).color !== getComputedStyle(b).color; }), `pc1 ${w}: the second line of a job is smaller and muted`);
    const dip = await P(".o01pc-b[data-pc-edu] .o01pc-job"), plus = await P(".o01pc-b[data-pc-edu] [data-pp-full]");
    say(!!dip && dip.length === 3 && dip[0] === "Invented Master of Gates" && plus && plus[0] === "+2", `pc2 ${w}: an Education block with three diplomas, then "+2"`, { dip, plus });
    const cv = await P("[data-pc-cv]"), cvic = await q.evaluate(() => !!document.querySelector("aside.o01pp-pn [data-pc-cv] svg, aside.o01pp-pn [data-pc-cv] .ic"));
    say(!!cv && cv.length === 1 && cv[0] === "3 CV files in the CRM" && cvic, `pc3 ${w}: one quiet line with a file icon: "3 CV files in the CRM"`, cv);
    const h0 = await q.evaluate(() => { const c = document.querySelector("aside.o01pp-pn .o01pp-hi .o01pc-cl"); if (!c) return null; const p = c.querySelector(".o01pc-tx"), lh = parseFloat(getComputedStyle(p).lineHeight), m = c.querySelector("[data-pc-more]"); return { lines: Math.round(p.clientHeight / lh), cut: p.scrollHeight > p.clientHeight + 1, more: m && !m.hidden ? m.textContent : null, tags: p.children.length, first: p.textContent.slice(0, 44) }; });
    let h1 = null; if (h0 && h0.more) { await q.click("aside.o01pp-pn .o01pp-hi .o01pc-cl [data-pc-more]"); await q.waitForTimeout(400); h1 = await q.evaluate(() => { const p = document.querySelector("aside.o01pp-pn .o01pp-hi .o01pc-tx"); return { cut: p.scrollHeight > p.clientHeight + 1, last: /must stay hidden/.test(p.innerText), btn: document.querySelector("aside.o01pp-pn .o01pp-hi [data-pc-more]").textContent }; }); }
    say(!!h0 && h0.lines === 3 && h0.cut && h0.more === "more" && h0.tags === 0 && /^Led the rebuild/.test(h0.first) && !!h1 && !h1.cut && h1.last && h1.btn === "less", `pc4 ${w}: a history line shows plain text, three lines at most, and "more" unfolds it`, { h0, h1 });
    const fx = await q.evaluate(async () => { const a = document.querySelector("aside.o01pp-pn"), pb = a.querySelector(".o01pb"), t = () => [Math.round(a.querySelector("header").getBoundingClientRect().top), Math.round(a.querySelector("footer").getBoundingClientRect().top)].join(","); const before = t(); pb.scrollTop = pb.scrollHeight; await new Promise(r => setTimeout(r, 150)); return { before, after: t(), scrolled: pb.scrollTop > 0 }; });
    say(fx.before === fx.after && fx.scrolled, `pc7 ${w}: the panel's header and footer keep their place, the blocks scroll between them`, fx);
    /* the head of the table (views, find box) wraps to a second line when the panel narrows the list: screen-table.js and the views, not this lane's files; the same on 67ca29f. Printed, not counted. */
    console.log((y0 === y1 ? "OK  " : "GAP ") + `pc7 ${w}: opening a person moves no other part (tiles, views, find box tops ${y0} then ${y1})`);
    if (process.env.SHOTS) { await q.evaluate(() => { const pb = document.querySelector("aside.o01pp-pn .o01pb"); pb.scrollTop = 0; }); await q.waitForTimeout(250); await q.screenshot({ path: path.join(process.env.SHOTS, `panel-${w}.png`) }); await q.evaluate(() => { const pb = document.querySelector("aside.o01pp-pn .o01pb"); pb.scrollTop = pb.scrollHeight; }); await q.waitForTimeout(250); await q.screenshot({ path: path.join(process.env.SHOTS, `panel-${w}-foot.png`) }); }
    /* "2 more" opens the main page of that person */
    await q.click(".o01pc-b[data-pc-exp] [data-pp-full]").catch(() => {}); await q.waitForTimeout(900);
    const sc = await q.evaluate(() => (document.querySelector("#view .scr") || {}).className || "");
    say(/v-o01-person/.test(sc) && /Invented Trainee/.test(await q.evaluate(() => document.body.innerText)), `pc1 ${w}: "2 more" opens the person's main page with every job`, sc);
    /* a person with none: no Experience, no Education, no CV line */
    await q.goto(PB + "?view=o01-people&chrome=0&real=1&nopdl=1", { waitUntil: "load" }); await q.waitForSelector(ROWC, { timeout: 12000 }); await q.waitForTimeout(300);
    try { await openRow(1, false); const L2 = await labs(), c2 = await P("[data-pc-cv]"); say(!L2.includes("Experience") && !L2.includes("Education") && c2 && c2.length === 0 && L2.includes("CRM history"), `pc1-3 ${w}: a person with no job, no diploma and no CV shows no Experience title, no Education title and no CV line`, { L2, c2 }); }
    catch (e) { say(false, `pc1-3 ${w}: a person with none`, String(e).slice(0, 160)); }
    await q.close();
  }
  /* sample mode: the panel of a person of the sample copy opens, with no page error */
  { const SB = process.env.SAMPLE_BASE; if (SB) for (const [w, h] of [[1440, 900], [1280, 800]]) { const q = await b.newPage({ viewport: { width: w, height: h } }); const pe = []; q.on("pageerror", e => pe.push(String(e).slice(0, 160)));
    await q.goto(SB + "?view=o01-people&chrome=0&nostore=1&nopdl=1", { waitUntil: "load" }); await q.waitForSelector(ROWC, { timeout: 12000 }); await q.locator(ROWC + " .who .t").nth(1).click(); await q.waitForTimeout(900);
    const t = await q.evaluate(() => (document.querySelector("aside.o01pp-pn") || {}).innerText || "");
    say(pe.length === 0 && /CRM history/.test(t) && /In needs/.test(t), `pc8 ${w}: sample mode, the panel of a person of the sample copy opens with 0 page errors`, { pe, t: t.slice(0, 80) }); await q.close(); } }
}

/* PERSON PHOTOS r1 (lane person-photos, 6 Dec): the picture in the circle of a list line and of the side panel. Real mode; the list's answer gets
   `photo` on every other line (the 1st, 3rd, ... line of the answer), the detail answer the same, and the picture route answers an invented square. */
async function phSteps() {
  const PB = process.env.PCBASE || BASE, fs = await import("node:fs"), { fakePerson, photoRoute, PHOTO_V } = await import("./drive-person-copy.mjs");
  const ROWC = '.o01pp-page [data-t-row*=":"]:not(.o01pp-sk)', SH = process.env.SHOTS;
  const circ = (q, sel) => q.evaluate(sel => { const c = document.querySelector(sel); if (!c) return null; const i = c.querySelector("img"), r = c.getBoundingClientRect(); return { img: !!i, src: i ? (i.getAttribute("src") || i.dataset.phSrc || "") : "", on: !!i && i.classList.contains("on") && i.complete && i.naturalWidth > 0, letters: [...c.childNodes].filter(n => n.nodeType === 3).map(n => n.textContent).join("").trim(), box: [Math.round(r.width), Math.round(r.height)], wh: i ? [i.getAttribute("width"), i.getAttribute("height")] : null }; }, sel);
  for (const [w, h] of [[1440, 900], [1280, 800]]) {
    const q = await b.newPage({ viewport: { width: w, height: h } }); q.setDefaultTimeout(6000);
    q.on("pageerror", e => errs.push(w + " PAGEERROR " + String(e).slice(0, 200)));
    if (process.env.PCFILES) await q.route(/\/app\/app\/ui\/(screen-people\.js|screen-person\.js|lane-people\.css|lane-person\.css)(\?|$)/, r => { const f = new URL(r.request().url()).pathname.split("/").pop(); r.fulfill({ body: fs.readFileSync(path.join(process.env.PCFILES, f), "utf8"), contentType: f.endsWith(".css") ? "text/css" : "text/javascript" }); });
    await photoRoute(q); const withP = new Set();
    await q.route(/\/api\/app\/v3\/copy\/people(\?|$)/, async r => { const res = await r.fetch(); let j = null; try { j = await res.json(); } catch (e) { return r.fulfill({ response: res }); }
      if (j && Array.isArray(j.people)) j.people.forEach((p, i) => { p.photo = i % 2 === 0 ? PHOTO_V : null; if (p.photo) withP.add(p.id); });
      r.fulfill({ status: res.status(), contentType: "application/json", body: JSON.stringify(j) }); });
    await q.route(/\/api\/app\/v3\/copy\/person\?/, r => { const id = new URL(r.request().url()).searchParams.get("id"), a = fakePerson(id, false); if (a.person) a.person.photo = withP.has(id) ? PHOTO_V : null; r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(a) }); });
    await q.goto(PB + "?view=o01-people&chrome=0&real=1&nopdl=1", { waitUntil: "load" }); await q.waitForSelector(ROWC, { timeout: 12000 }); await q.waitForTimeout(1200);
    /* B5 (list): no picture asked for a line below the fold before a scroll */
    const fold = await q.evaluate(() => { const bw = document.querySelector(".o01pp-page .o01bw"), B = bw.getBoundingClientRect(); return [...document.querySelectorAll('.o01pp-page [data-t-row*=":"]:not(.o01pp-sk)')].map(r => ({ id: r.dataset.tRow, inView: r.getBoundingClientRect().top < B.bottom && r.getBoundingClientRect().bottom > B.top + 1 })); });
    const asked = q.__phAsk.slice(), below = asked.filter(id => (fold.find(x => x.id === id) || {}).inView === false), seen = fold.filter(x => x.inView && withP.has(x.id)).length;
    say(fold.length >= 30 && asked.length > 0 && below.length === 0 && asked.length <= seen, `PH-B5 ${w}: the first page of 50 (the table draws ${fold.length} lines near the view) asks a picture only for lines in view (${asked.length} asked, ${seen} in view with a picture, 0 below the fold)`, { lines: fold.length, asked: asked.length, seen, below });
    /* B1: a line with photo shows an image in its circle; a line without shows the letters and no image */
    const ids = fold.map(x => x.id), i1 = ids.findIndex(x => withP.has(x)), i0 = ids.findIndex(x => !withP.has(x));
    const c1 = await circ(q, `.o01pp-page [data-t-row="${ids[i1]}"] .who .av`), c0 = await circ(q, `.o01pp-page [data-t-row="${ids[i0]}"] .who .av`);
    const want = "/api/v3/copy/person/photo?person=" + encodeURIComponent(ids[i1]) + "&v=" + PHOTO_V;
    say(!!c1 && c1.img && c1.on && c1.src === want && JSON.stringify(c1.wh) === '["30","30"]' && !!c1.letters && !!c0 && !c0.img && !!c0.letters, `PH-B1 ${w}: a list line with photo shows the image in its circle (the address with &v=, its size written); a line without shows the letters and no image`, { c1, c0 });
    /* B5 (list): the line's circle has the same box with and without the picture */
    say(!!c1 && !!c0 && JSON.stringify(c1.box) === JSON.stringify(c0.box) && c1.box[0] === 30, `PH-B5 ${w}: a list circle keeps its box (30 by 30) with and without a picture`, { a: c1 && c1.box, b: c0 && c0.box });
    if (SH) await q.screenshot({ path: path.join(SH, `photo-list-${w}.png`) });
    /* after a scroll the lines that come into view ask their picture */
    await q.evaluate(() => { document.querySelector(".o01pp-page .o01bw").scrollTop = 1400; }); await q.waitForTimeout(900);
    say(q.__phAsk.length > asked.length, `PH-B5 ${w}: a scroll down asks the pictures of the lines that come into view`, { before: asked.length, after: q.__phAsk.length });
    await q.evaluate(() => { document.querySelector(".o01pp-page .o01bw").scrollTop = 0; }); await q.waitForTimeout(400);
    /* B2: the side panel, with and without a picture; the circle keeps its box while the picture arrives */
    q.__phDelay = 600; await q.locator(`.o01pp-page [data-t-row="${ids[i1]}"] .who .t`).click(); await q.waitForTimeout(150);
    const p0 = await circ(q, "aside.o01pp-pn > header > .av"); await q.waitForTimeout(1200); const p1 = await circ(q, "aside.o01pp-pn > header > .av"); q.__phDelay = 0;
    say(!!p1 && p1.img && p1.on && p1.src === want && !!p1.letters, `PH-B2 ${w}: the side panel of a person with photo shows the image in the header circle`, p1);
    say(!!p0 && !!p1 && JSON.stringify(p0.box) === JSON.stringify(p1.box) && p1.box[0] === 42, `PH-B5 ${w}: the panel circle's box is the same before and after the picture (42 by 42)`, { p0, p1 });
    if (SH) await q.screenshot({ path: path.join(SH, `photo-panel-with-${w}.png`) });
    await q.locator(`.o01pp-page [data-t-row="${ids[i0]}"] .who .t`).click(); await q.waitForTimeout(700);
    const pn = await circ(q, "aside.o01pp-pn > header > .av");
    say(!!pn && !pn.img && !!pn.letters, `PH-B2 ${w}: the side panel of a person without photo shows the letters and no image`, pn);
    if (SH) await q.screenshot({ path: path.join(SH, `photo-panel-without-${w}.png`) });
    await q.close();
  }
  /* B6: sample mode asks the picture route nothing (list, panel, main page) */
  { const SB = process.env.SAMPLE_BASE; if (SB) { const q = await b.newPage({ viewport: { width: 1440, height: 900 } }); const pe = [], asked = []; q.on("pageerror", e => pe.push(String(e).slice(0, 160))); q.on("request", r => { if (/\/copy\/person\/photo/.test(r.url())) asked.push(r.url()); });
    await q.goto(SB + "?view=o01-people&chrome=0&nostore=1&nopdl=1", { waitUntil: "load" }); await q.waitForSelector(ROWC, { timeout: 12000 }); await q.waitForTimeout(500);
    await q.locator(ROWC + " .who .t").nth(0).click(); await q.waitForTimeout(700); await q.evaluate(() => { document.querySelector(".o01pp-page .o01bw").scrollTop = 1400; }); await q.waitForTimeout(600);
    const imgs = await q.locator("img.o01ph-i").count();
    say(asked.length === 0 && imgs === 0 && pe.length === 0, "PH-B6 sample mode: the list, a scroll and the side panel ask the picture route nothing", { asked: asked.length, imgs, pe }); await q.close(); } }
}

/* PERSON CV r1 (lane person-cv, 6 Dec): the short form of the CV in the People side panel, above its files; "Open the full CV" lands on the
   person's main page with the block in view. Real mode; the CV route, the files list and the person detail are answered here (invented records). */
async function cvSteps() {
  const PB = process.env.PCBASE || BASE, fs = await import("node:fs"), { fakePerson, cvRoute, CV1, FILES3 } = await import("./drive-person-copy.mjs");
  const ROWC = '.o01pp-page [data-t-row*=":"]:not(.o01pp-sk)', SH = process.env.SHOTS;
  for (const [w, h] of [[1440, 900], [1280, 800]]) {
    const q = await b.newPage({ viewport: { width: w, height: h } }); q.setDefaultTimeout(6000);
    q.on("pageerror", e => errs.push(w + " PAGEERROR " + String(e).slice(0, 200)));
    if (process.env.PCFILES) await q.route(/\/app\/app\/ui\/(screen-people\.js|screen-person\.js|lane-people\.css|lane-person\.css)(\?|$)/, r => { const f = new URL(r.request().url()).pathname.split("/").pop(); r.fulfill({ body: fs.readFileSync(path.join(process.env.PCFILES, f), "utf8"), contentType: f.endsWith(".css") ? "text/css" : "text/javascript" }); });
    await cvRoute(q);
    await q.route(/\/api\/app\/v3\/copy\/person\/files\?/, r => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ files: FILES3 }) }));
    await q.route(/\/api\/app\/v3\/copy\/person\?/, r => { const id = new URL(r.request().url()).searchParams.get("id"); r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(fakePerson(id, true)) }); });
    await q.goto(PB + "?view=o01-people&chrome=0&real=1&nopdl=1", { waitUntil: "load" }); await q.waitForSelector(ROWC, { timeout: 12000 }); await q.waitForTimeout(500);
    const id = await q.locator(ROWC).nth(0).getAttribute("data-t-row"); q.__cv[id] = [CV1];
    await q.locator(ROWC + " .who .t").nth(0).click(); await q.waitForSelector("aside.o01pp-pn .o01pp-hi", { timeout: 6000 }); await q.waitForTimeout(700);
    const r = await q.evaluate(() => { const a = document.querySelector("aside.o01pp-pn"), s = a && a.querySelector("[data-cv-short]"), f = a && a.querySelector("[data-fl-panel]"); if (!s) return { short: false };
      return { short: true, before: !!f && !!(s.compareDocumentPosition(f) & Node.DOCUMENT_POSITION_FOLLOWING), role: (s.querySelector(".o01cv-role") || {}).textContent || "", langs: [...s.querySelectorAll(".chip")].map(c => c.textContent.trim()), jobs: [...s.querySelectorAll(".o01cv-sj b")].map(b => b.textContent), open: (s.querySelector("[data-cv-go]") || {}).textContent || "", out: [...s.querySelectorAll("*")].filter(e => e.getBoundingClientRect().right > s.getBoundingClientRect().right + 0.5).length }; });
    say(r.short && r.before && /First: invented site lead/.test(r.role) && r.langs.length === 3 && r.langs[0] === "French · Native" && r.jobs.length === 3 && /^First role 0 · Invented Works 0$/.test(r.jobs[0]) && /Open the full CV/.test(r.open) && r.out === 0, `CV-B7 ${w}: the side panel shows the CV's short form above its files: role line, 3 languages, 3 jobs, "Open the full CV"`, r);
    if (SH) { await q.evaluate(() => { const s = document.querySelector("aside.o01pp-pn [data-cv-short]"); if (s) s.scrollIntoView({ block: "center" }); }); await q.waitForTimeout(250); await q.screenshot({ path: path.join(SH, `cv-panel-${w}.png`) }); }
    let g = null; try { await q.click("aside.o01pp-pn [data-cv-go]"); await q.waitForFunction(() => /v-o01-person/.test((document.querySelector("#view .scr") || {}).className || ""), null, { timeout: 6000 }); await q.waitForTimeout(900);
      g = await q.evaluate(() => { const s = document.querySelector(".o01pn-main .o01cv"), sc = document.querySelector("#view .scr"); if (!s) return { sec: false }; const t = s.getBoundingClientRect().top, R = sc.getBoundingClientRect(); return { sec: true, top: Math.round(t - R.top), inView: t >= R.top - 1 && t < R.bottom - 60, scrolled: Math.round(sc.scrollTop) }; });
      g.asked = q.__cvAsk[id]; } catch (e) { g = String(e).slice(0, 120); }
    say(!!g && g.sec && g.inView && g.scrolled > 0 && g.asked === 1, `CV-B7 ${w}: "Open the full CV" lands on the person's main page with the block in view (and the CV route was asked once)`, g);
    if (SH) await q.screenshot({ path: path.join(SH, `cv-open-full-${w}.png`) });
    await q.close();
  }
  /* B8: sample mode, the People panel asks the CV route nothing */
  { const SB = process.env.SAMPLE_BASE; if (SB) { const q = await b.newPage({ viewport: { width: 1440, height: 900 } }); const asked = []; q.on("request", r => { if (/\/copy\/person\/cv/.test(r.url())) asked.push(r.url()); });
    if (process.env.PCFILES) await q.route(/\/app\/app\/ui\/(screen-people\.js|screen-person\.js|lane-people\.css|lane-person\.css)(\?|$)/, r => { const f = new URL(r.request().url()).pathname.split("/").pop(); r.fulfill({ body: fs.readFileSync(path.join(process.env.PCFILES, f), "utf8"), contentType: f.endsWith(".css") ? "text/css" : "text/javascript" }); }); /* person-cv r1: the sample step too */ 
    const SBN = /^https?:\/\/[^/]+\/?$/.test(SB) ? SB.replace(/\/?$/, "/app/ui/index.html") : SB;
    await q.goto(SBN + "?view=o01-people&chrome=0&nostore=1&nopdl=1", { waitUntil: "load" }); await q.waitForSelector(ROWC, { timeout: 12000 }); await q.locator(ROWC + " .who .t").nth(0).click(); await q.waitForTimeout(900);
    say(asked.length === 0 && await q.locator("[data-cv-short]").count() === 0, "CV-B8 sample mode: the People panel asks the CV route nothing and shows no CV", asked); await q.close(); } }
}

/* Real mode; the files list, the file bytes and the person detail are answered here (invented). */
async function dlPanel() {
  const PB = process.env.PCBASE || BASE, fs = await import("node:fs"), { fakePerson, FILES3, bytesOf } = await import("./drive-person-copy.mjs");
  const ROWC = '.o01pp-page [data-t-row*=":"]:not(.o01pp-sk)', SH = process.env.SHOTS;
  for (const [w, h] of [[1440, 900], [1280, 800]]) {
    const q = await b.newPage({ viewport: { width: w, height: h } }); q.setDefaultTimeout(6000);
    q.on("pageerror", e => errs.push(w + " PAGEERROR " + String(e).slice(0, 200)));
    if (process.env.PCFILES) await q.route(/\/app\/app\/ui\/(screen-people\.js|screen-person\.js|lane-people\.css|lane-person\.css)(\?|$)/, r => { const f = new URL(r.request().url()).pathname.split("/").pop(); r.fulfill({ body: fs.readFileSync(path.join(process.env.PCFILES, f), "utf8"), contentType: f.endsWith(".css") ? "text/css" : "text/javascript" }); });
    const asked = {};
    await q.route(/\/api\/app\/v3\/copy\/person\/cv\?/, r => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ records: [] }) }));
    await q.route(/\/api\/app\/v3\/copy\/person\/files\?/, r => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ files: FILES3 }) }));
    await q.route(/\/api\/app\/v3\/copy\/person\/file\?/, r => { const fid = new URL(r.request().url()).searchParams.get("id"), f = FILES3.find(x => x.id === fid); asked[fid] = (asked[fid] || 0) + 1; if (!f) return r.fulfill({ status: 404, contentType: "application/json", body: "{}" }); r.fulfill({ status: 200, headers: { "content-type": "application/octet-stream" }, body: bytesOf(f) }); });
    await q.route(/\/api\/app\/v3\/copy\/person\?/, r => { const id = new URL(r.request().url()).searchParams.get("id"); r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(fakePerson(id, true)) }); });
    let R = null, got = [], ov = -1, panel = -1;
    try { await q.goto(PB + "?view=o01-people&chrome=0&real=1&nopdl=1", { waitUntil: "load" }); await q.waitForSelector(ROWC, { timeout: 12000 }); await q.waitForTimeout(400);
      await q.locator(ROWC + " .who .t").nth(0).click(); await q.waitForSelector("aside.o01pp-pn .o01fl-ln", { timeout: 6000 }); await q.waitForTimeout(500);
      R = await q.evaluate(() => [...document.querySelectorAll("aside.o01pp-pn .o01fl-row")].map(r => { const l = r.querySelector(".o01fl-ln"), d = r.querySelector("[data-fl-dl]"), A = r.closest("aside").getBoundingClientRect(), D = d ? d.getBoundingClientRect() : null; return { name: l.title, lab: (r.querySelector(".o01fl-lb") || {}).textContent, dl: !!d && d.dataset.flDl === l.dataset.flOpen, aria: d ? d.getAttribute("aria-label") : "", inside: !!D && D.width > 0 && D.right <= A.right - 8 }; }));
      if (SH) { await q.evaluate(() => { const b = document.querySelector("aside.o01pp-pn [data-fl-panel]"); if (b) b.scrollIntoView({ block: "center" }); }); await q.waitForTimeout(250); await q.hover("aside.o01pp-pn .o01fl-row:nth-child(2) [data-fl-dl]"); await q.waitForTimeout(700); await q.screenshot({ path: path.join(SH, `dl-panel-${w}.png`) }); await q.mouse.move(5, 5); }
      for (const f of [FILES3[2], FILES3[0]]) { const [d] = await Promise.all([q.waitForEvent("download", { timeout: 6000 }), q.click(`aside.o01pp-pn [data-fl-dl="${f.id}"]`)]); got.push({ name: d.suggestedFilename(), ok: Buffer.compare(fs.readFileSync(await d.path()), bytesOf(f)) === 0 && d.suggestedFilename() === f.name }); await q.waitForTimeout(200); }
      ov = await q.locator(".o01fl-ov").count(); panel = await q.locator("aside.o01pp-pn").count(); } catch (e) { got.push(String(e).slice(0, 140)); }
    say(Array.isArray(R) && R.length === 3 && R[0].name === FILES3[2].name && R[0].lab === "Competence file" && R.every(x => x.dl && x.inside && /^Download /.test(x.aria)) && got.length === 2 && got.every(g => g && g.ok) && ov === 0 && panel === 1, `DL-D5 ${w}: the side panel's files lines (PowerPoint first) each have the Download button; a click downloads that file (name and bytes), no viewer, the panel stays`, { R, got, ov, panel });
    await q.close();
  }
}
