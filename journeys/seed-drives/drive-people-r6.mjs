// import state, the source of a LinkedIn link, and no file link in a CRM write. Real mode over the invented database (APP_BASE); every address
// carries nopdl=1 and real=1 (the real mode). Routes are faked only where a state is needed; a CRM write is never sent: its request is read and answered here.
// Steps R6-Q1 to R6-Q9 run at 1440x900 and 1280x800. R6FILES=<folder> serves the four page files (screen-people.js, lane-people.css,
// crm-write.js, data.js) from that folder, e.g. those of commit 80d1c30, to see the steps red first without touching the working copy.
import "./lib/env.mjs";
import path from "node:path";
import fs from "node:fs";
const BASE = process.env.APP_BASE || "http://localhost:5223/app/ui/index.html";
const pw = await import("playwright");
const { chromium } = pw.default || pw;
const kill = setTimeout(() => { console.log("HARD TIMEOUT"); process.exit(3); }, 280000);
const b = await chromium.launch({ headless: true });
const errs = [];
let bad = 0, n = 0;
const say = (ok, l, x) => { n++; if (!ok) bad++; console.log((ok ? "OK  " : "BAD ") + l + (ok || x === undefined ? "" : " -> " + JSON.stringify(x).slice(0, 400))); };
const ROWS = ".o01pp-page [data-t-row]:not(.o01pp-sk)";
const SIZES = [[1440, 900], [1280, 800]];
const H1440 = {};

/* the faked answers: invented values only */
const FAKE = { status: null, write: [], li: {} };
const statusOf = kind => ({ mode: "real", available: true, crm: "wired", lastFailed: null, logos: { withDomain: 0, found: 0, none: 0, unknown: 0, noDomain: 0 },
  counts: { candidate: 23000, resource: 553, company: 10, contact: 10, opportunity: 10, positioning: 10, action: 10, removedPeople: 3, ...(kind === "paused" ? { fullPeople: 372 } : {}) },
  syncedAt: kind === "done" ? new Date(Date.now() - 2 * 3600e3).toISOString() : null,
  run: kind === "run" ? { id: "r6-run", kind: "manual", state: "running", startedAt: new Date(Date.now() - 600e3).toISOString(), heartbeatAt: new Date().toISOString(),
    progress: { objects: { candidate: { total: 23000, read: 9000, written: 300, failed: 0 }, resource: { total: 553, read: 553, written: 72, failed: 0 } }, speed: null } } : null });

async function page(w, h) {
  const pg = await b.newPage({ viewport: { width: w, height: h } });
  pg.setDefaultTimeout(8000);
  pg.on("pageerror", e => errs.push(w + " PAGEERROR " + String(e).slice(0, 200)));
  if (process.env.R6FILES) await pg.route(/\/app\/app\/ui\/(screen-people\.js|lane-people\.css|crm-write\.js|data\.js)(\?|$)/, r => { const f = new URL(r.request().url()).pathname.split("/").pop(); r.fulfill({ body: fs.readFileSync(path.join(process.env.R6FILES, f), "utf8"), contentType: f.endsWith(".css") ? "text/css" : "text/javascript" }); });
  /* the status of the copy, when a step asks for a state */
  await pg.route(/\/api\/app\/v3\/copy(\?|$)/, async r => { if (r.request().method() !== "GET" || !FAKE.status) return r.continue(); r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(statusOf(FAKE.status)) }); });
  /* the first page of people: three LinkedIn sources (crm, file, none) and one invented owner whose first name and initial are those of a member of Moonshine */
  await pg.route(/\/api\/app\/v3\/copy\/people$/, async r => { const q = JSON.parse(r.request().postData() || "{}"); const res = await r.fetch(); const j = await res.json();
    if (!q.offset && q.limit && Array.isArray(j.people) && j.people.length > 3 && !q.q) { const P = j.people;
      P[0].linkedinFrom = "crm"; P[1].linkedinFrom = "file"; delete P[2].linkedinFrom; P[3].owner = { id: "r6-901", name: "Camille Rostavane" };
      FAKE.li = { [P[0].id]: "crm", [P[1].id]: "file", [P[2].id]: "none" }; }
    r.fulfill({ status: res.status(), contentType: "application/json", body: JSON.stringify(j) }); });
  await pg.route(/\/api\/app\/v3\/copy\/person\?/, async r => { const id = new URL(r.request().url()).searchParams.get("id"), res = await r.fetch(), j = await res.json(), f = FAKE.li[id];
    if (j && j.person && f) { if (f === "none") delete j.person.linkedinFrom; else j.person.linkedinFrom = f; }
    r.fulfill({ status: res.status(), contentType: "application/json", body: JSON.stringify(j) }); });
  /* the CRM write: the server says writing is on; a POST is read here and never reaches the server */
  await pg.route(/\/api\/app\/v3\/crm\/write/, r => { if (r.request().method() === "GET") return r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ mode: "real", enabled: true, reason: "" }) });
    FAKE.write.push(JSON.parse(r.request().postData() || "{}")); r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true, id: "candidate:99999", crmId: "99999" }) }); });
  return pg;
}
async function open(pg) {
  await pg.goto(BASE + "?view=o01-people&chrome=0&real=1&nopdl=1", { waitUntil: "load" });
  await pg.waitForFunction(() => window.O01PEOPLE && document.querySelector(".o01pp-page"), null, { timeout: 15000 });
  await pg.evaluate(() => { const T = window.O01PEOPLE.T; if ((T.state.sort || []).length) T.set({ sort: [] }); }); /* a sort left in the store by an older run */
  await pg.goto(BASE + "?view=o01-people&chrome=0&real=1&nopdl=1", { waitUntil: "load" });
  await pg.waitForFunction(() => document.querySelectorAll(".o01pp-page [data-t-row]:not(.o01pp-sk)").length > 12, null, { timeout: 15000 });
  await pg.waitForTimeout(500);
}
const shot = (pg, f) => pg.screenshot({ path: path.join(process.env.R6SHOTS || "/tmp", f) }).catch(() => {});
const noSide = pg => pg.evaluate(() => { const s = document.scrollingElement; return s.scrollWidth <= innerWidth && document.body.scrollWidth <= innerWidth; });

for (const [w, h] of (process.env.R7ONLY === "1" ? [] : SIZES)) {
  const at = w + "x" + h;
  /* ---- Q1 to Q6 and Q8: the list as a person opens it ---- */
  FAKE.status = null;
  let pg = await page(w, h);
  try {
    await open(pg);
    const tiles = await pg.evaluate(() => [...document.querySelectorAll(".o01pp-strip > .o01pp-k")].filter(e => e.getClientRects().length).map((e, i) => [e.matches("[data-pp-copy]") ? "copy" : e.dataset.ppOpen || (e.querySelector("[data-pp-total]") ? "total" : "t" + i), Math.round(e.getBoundingClientRect().height)]));
    /* Q1 the Do not contact pill */
    const q1 = await pg.evaluate(() => { const ps = [...document.querySelectorAll(".o01pp-page [data-t-row] .bc>.pill.o01pp-dnc")].filter(e => e.getClientRects().length); if (!ps.length) return { none: true };
      return ps.slice(0, 4).map(p => { const r = p.getBoundingClientRect(), t = [...p.childNodes].find(x => x.nodeType === 3 && x.textContent.trim()), rg = document.createRange(); rg.selectNodeContents(t); const tr = rg.getBoundingClientRect(), ic = p.querySelector("svg,.ic").getBoundingClientRect();
        return { l: Math.round(ic.left - r.left), rr: Math.round(r.right - tr.right), clip: p.scrollWidth > p.clientWidth + 1, ell: getComputedStyle(p).textOverflow }; }); });
    say(Array.isArray(q1) && q1.every(x => x.l >= 6 && x.rr >= 6 && !x.clip), `R6-Q1 ${at} the Do not contact pill is whole: at least 6 px inside it on each side of its content`, q1);
    if (Array.isArray(q1)) { const el = pg.locator(".o01pp-page [data-t-row] .bc>.pill.o01pp-dnc").first(); const bx = await el.boundingBox(); if (bx) await pg.screenshot({ path: path.join(process.env.R6SHOTS || "/tmp", `r6-q1-pill-${w}.png`), clip: { x: bx.x - 20, y: bx.y - 12, width: bx.width + 40, height: bx.height + 24 } }).catch(() => {}); }
    /* Q3 the Owner cells */
    const q3 = await pg.evaluate(() => { const cell = r => { const hs = [...document.querySelectorAll(".o01tr.th:not(.grp) > .bc")].map(x => x.textContent.trim()), i = hs.indexOf("Owner"), c = r.querySelectorAll(":scope > .bc")[i]; return c ? c.textContent.trim() : null; };
      const rs = [...document.querySelectorAll(".o01pp-page [data-t-row]:not(.o01pp-sk)")], at = rs.filter(r => r.querySelector(".o01pp-ao")), bo = rs.filter(r => !r.querySelector(".o01pp-ao"));
      const two = s => !!s && s.split(/\s+/).length >= 2 && !/^\S\.?$/.test(s.split(/\s+/).pop());
      const atC = at.map(cell), boC = bo.slice(0, 6).map(cell); return { appShort: atC.filter(x => !two(x)).length, appFull: atC.filter(two).length, crmFull: boC.filter(two).length, crm: boC.length, camille: atC.filter(x => /^Camille\b/.test(x || "")).map(two) }; });
    say(q3.appShort === 0 && q3.camille.every(Boolean) && q3.crmFull === q3.crm && q3.crm > 0, `R6-Q3 ${at} no Owner cell holds a short name: every person of CRM, and every person of Moonshine the page lists, shows a first name and a last name`, q3); 
    /* Q2 a sort never moves the tabs; Save view is in the tools row */
    const tabs = () => pg.evaluate(() => [...document.querySelectorAll(".o01nt-mh [data-t-view]")].map(e => { const r = e.getBoundingClientRect(); return e.dataset.tView + ":" + (e.hidden ? "hidden" : Math.round(r.left) + "," + Math.round(r.top) + "," + Math.round(r.width)); }).join("|"));
    const t0 = await tabs();
    await pg.click(".o01tr.th:not(.grp) [data-t-sort='loc']"); await pg.waitForTimeout(900);
    const t1 = await tabs(), sv = await pg.evaluate(() => { const s = document.querySelector("[data-t-menu='save']"); return s ? { inBar: !!s.closest(".o01nt-bar"), inHead: !!s.closest(".o01nt-mh"), afterCols: (() => { const c = document.querySelector("[data-t-menu='cols']"); return !!c && c.getBoundingClientRect().right <= s.getBoundingClientRect().left; })() } : null; });
    await shot(pg, `r6-q2-tabs-after-sort-${w}.png`);
    say(t0 === t1 && !!sv && sv.inBar && !sv.inHead && sv.afterCols, `R6-Q2 ${at} after a click on the Location head the tabs are where they were, and Save view is in the tools row beside Columns`, { same: t0 === t1, t0, t1, sv });
    /* the sort is kept in the store of the test identity: the view All people puts the list back as it was */
    await pg.click("[data-t-view='all']"); await pg.waitForTimeout(500);
    const left = await pg.evaluate(() => (window.O01PEOPLE.T.state.sort || []).length);
    if (left) { await pg.evaluate(() => { window.O01PEOPLE.T.set({ sort: [] }); }); await pg.waitForTimeout(500); }
    await open(pg);
    /* Q4 experience: the same text in the table and in the panel */
    const pick = await pg.evaluate(() => { const hs = [...document.querySelectorAll(".o01tr.th:not(.grp) > .bc")].map(x => x.textContent.trim()), i = hs.indexOf("Experience");
      const r = [...document.querySelectorAll(".o01pp-page [data-t-row]:not(.o01pp-sk)")].find(r => !r.querySelector(".o01pp-ao") && / to /.test((r.querySelectorAll(":scope > .bc")[i].querySelector("[data-tip]") || {}).dataset?.tip || "")); return r ? { id: r.dataset.tRow, t: r.querySelectorAll(":scope > .bc")[i].textContent.trim() } : null; });
    /* Q6 widths of the eight columns before the panel */
    const widths = () => pg.evaluate(() => [...document.querySelectorAll(".o01tr.th:not(.grp) > .bc")].slice(0, 8).map(x => Math.round(x.getBoundingClientRect().width)).join(","));
    const w0 = await widths();
    if (pick) await pg.click(`[data-t-row="${pick.id}"] .o01pp-loc`); await pg.waitForSelector("aside.o01pp-pn .o01pp-facts"); await pg.waitForTimeout(700);
    const pe = await pg.evaluate(() => { const b = document.querySelector("aside.o01pp-pn .o01pp-facts > span:first-child b"); return b ? b.textContent.trim() : null; });
    say(!!pick && pe === pick.t, `R6-Q4 ${at} the experience of one person reads the same in the table and in the panel`, { table: pick && pick.t, panel: pe });
    const w1 = await widths(), q6 = await pg.evaluate(() => { const p = document.querySelector("aside.o01pp-pn"), r = p.getBoundingClientRect(), cs = getComputedStyle(p), top = document.querySelector(".main > .top"), tb = top ? top.getBoundingClientRect().bottom : 0;
      return { top: Math.round(r.top), bar: Math.round(tb), right: Math.round(r.right), win: innerWidth, bottom: Math.round(r.bottom), wh: innerHeight, rad: [cs.borderTopLeftRadius, cs.borderTopRightRadius, cs.borderBottomLeftRadius, cs.borderBottomRightRadius].join(" "), bl: cs.borderLeftWidth + " " + cs.borderLeftStyle, bt: cs.borderTopWidth }; });
    await pg.waitForTimeout(300); await shot(pg, `r6-q6-panel-${w}.png`);
    say(q6.top === q6.bar && q6.right === q6.win && q6.bottom === q6.wh && /^0px 0px 0px 0px$/.test(q6.rad) && /^1px solid$/.test(q6.bl) && q6.bt === "0px" && w0 === w1, `R6-Q6 ${at} the panel runs from the top bar to the window's foot, flush right, square, one line on its left; the eight column widths do not change`, { ...q6, w0, w1 });
    /* Q8 the LinkedIn hint, on the line and in the panel */
    const lines = await pg.evaluate(li => Object.entries(li).map(([id, f]) => { const a = document.querySelector(`[data-t-row="${CSS.escape(id)}"] .pf a[href]`); return [f, a ? a.dataset.tip : null]; }), FAKE.li);
    const want = { crm: "Open on LinkedIn · From the CRM", file: "Open on LinkedIn · From their CV", none: "Open on LinkedIn" };
    const panels = [];
    for (const [id, f] of Object.entries(FAKE.li)) { await pg.evaluate(id => { const r = document.querySelector(`[data-t-row="${CSS.escape(id)}"]`); r.scrollIntoView({ block: "center" }); (r.querySelector(".who .t") || r.querySelector(".t")).click(); }, id); await pg.waitForTimeout(250); await pg.waitForFunction(() => !/Reading the copy/.test((document.querySelector("aside.o01pp-pn") || {}).textContent || ""), null, { timeout: 8000 }).catch(() => {});
      panels.push([f, await pg.evaluate(() => { const a = document.querySelector("aside.o01pp-pn a.o01pp-li, aside.o01pp-pn header a[href*='invented'], aside.o01pp-pn .o01pt2 a[href]"); return a ? a.dataset.tip || "no hint" : null; })]); }
    say(lines.length === 3 && lines.every(([f, t]) => t === want[f]) && panels.every(([f, t]) => t === want[f]), `R6-Q8 ${at} the LinkedIn hint says the source: From CRM, From their CV, or no source when the field is absent (lines and panel)`, { lines, panels });
    say(await noSide(pg), `R6-Q10 ${at} no sideways scroll of the page with the panel open`);
    if (w === 1440) for (const [k, v] of tiles) H1440[k] = v;
    else { const q5 = await pg.evaluate(() => { const s = [...document.querySelectorAll('.o01pp-strip [data-pp-open="removed"] .o01pp-t > small')][0], rg = document.createRange(); rg.selectNodeContents(s); const lines = new Set([...rg.getClientRects()].map(r => Math.round(r.top))).size; return { lines, tip: s.dataset.tip || null }; });
      const diff = tiles.filter(([k, v]) => H1440[k] !== undefined && Math.abs(H1440[k] - v) > 0.5);
      say(!diff.length && tiles.length > 3 && q5.lines === 1, `R6-Q5 ${at} every top tile keeps its 1440 height and the Removed tile's second line is one line`, { tiles, at1440: H1440, removed: q5 }); }
  } catch (e) { say(false, `R6 ${at} list steps stopped`, String(e).slice(0, 300)); }
  await pg.close();

  /* ---- Q7 the import state, three faked states ---- */
  pg = await page(w, h);
  try {
    FAKE.status = "paused"; await open(pg); await pg.waitForTimeout(400);
    const p = await pg.evaluate(() => ({ tile: (document.querySelector("[data-pp-copy]") || {}).innerText || "", btn: ((document.querySelector("[data-pp-copy] button") || {}).innerText || "").trim(), banner: document.querySelectorAll("[data-pp-banner]").length, full: (() => { const s = document.querySelector("[data-pp-copy] small"); return s ? s.scrollWidth <= s.clientWidth + 1 : null; })() }));
    await shot(pg, `r6-q7-paused-${w}.png`);
    const tile = p.tile.replace(/\s+/g, " ");
    say(/Import paused/.test(tile) && /372 of 23,553 full records/.test(tile) && p.btn === "Resume import" && p.banner === 0 && p.full === true, `R6-Q7a ${at} no run, no finished import, counts 372 of 23,553: the tile reads Import paused, 372 of 23,553 full records, Resume import; no banner`, p);
    FAKE.status = "run"; await open(pg); await pg.waitForTimeout(400);
    const r = await pg.evaluate(() => ({ banner: ((document.querySelector("[data-pp-banner]") || {}).innerText || "").replace(/\s+/g, " "), tile: (document.querySelector("[data-pp-copy]") || {}).innerText || "" }));
    say(/Importing from the CRM/.test(r.banner) && /Importing/.test(r.tile), `R6-Q7b ${at} a run faked as running: the banner Importing from the CRM shows`, r);
    FAKE.status = "done"; await open(pg); await pg.waitForTimeout(400);
    const d = await pg.evaluate(() => ({ tile: ((document.querySelector("[data-pp-copy]") || {}).innerText || "").replace(/\s+/g, " "), sync: document.querySelectorAll("[data-pp-copy] [data-pp-sync]").length, paused: document.querySelectorAll("[data-pp-paused]").length, banner: document.querySelectorAll("[data-pp-banner]").length }));
    say(/CRM/.test(d.tile) && /ago/.test(d.tile) && d.sync === 1 && d.paused === 0 && d.banner === 0, `R6-Q7c ${at} a finished import: the tile is as before (CRM, "2 h ago", Sync now), no banner`, d);
    FAKE.status = null;
  } catch (e) { say(false, `R6 ${at} import steps stopped`, String(e).slice(0, 300)); }
  await pg.close();

  /* ---- Q9 a CRM write: a link read from a file never reaches CRM ---- */
  pg = await page(w, h);
  try {
    await open(pg);
    const send = async (person, kind) => { FAKE.write = []; await pg.evaluate(([p, k]) => { const P = k === "copy" ? window.O01(window.APP).crm.toPerson(p) : p; window.AppCrmWrite.open(P, k === "copy" ? { kind: "note", text: "An invented note" } : { kind: "candidate" }); }, [person, kind]);
      await pg.waitForSelector("[data-bw-write]:not([disabled])"); await pg.click("[data-bw-write]"); await pg.waitForTimeout(400); const body = FAKE.write[0] || null; await pg.evaluate(() => window.AppCrmWrite.close()); return body; };
    const L = "https://invented.invalid/in/r6-";
    const line = f => ({ id: "candidate:990" + (f === "file" ? 1 : 2), kind: "candidate", name: "Invented Person " + f, title: "Invented Engineer", city: "Invent City", country: "Inventland", linkedin: L + f, linkedinFrom: f, state: { code: 1, label: "Sourced" } });
    const cand = f => ({ id: "r6-" + f, name: "Invented Person " + f, headline: "Invented Engineer", location: "Invent City, Inventland", linkedin: L + f, linkedinFrom: f, email: "invented@invented.invalid" });
    const nf = await send(line("file"), "copy"), nb = await send(line("crm"), "copy"), cf = await send(cand("file"), "cand"), cb = await send(cand("crm"), "cand");
    const ok = nf && nb && cf && cb && nf.person.linkedin === null && nb.person.linkedin === L + "crm" && cf.person.linkedin === null && cf.fields.source !== "LinkedIn" && cb.person.linkedin === L + "crm" && cb.fields.source === "LinkedIn";
    say(!!ok, `R6-Q9 ${at} the request a CRM write sends: no link and no LinkedIn source for a link from a file; both for a link from CRM`, { noteFile: nf && nf.person, noteCrm: nb && nb.person, candFile: cf && [cf.person.linkedin, cf.fields.source], candCrm: cb && [cb.person.linkedin, cb.fields.source] });
  } catch (e) { say(false, `R6-Q9 ${at} write steps stopped`, String(e).slice(0, 300)); }
  await pg.close();
}
const SAMPLE = process.env.SAMPLE_BASE || "http://localhost:5222/app/ui/index.html";
for (const [mode, url] of [["real", BASE + "?view=o01-people&chrome=0&real=1&nopdl=1"], ["sample", SAMPLE + "?view=o01-people&chrome=0&nostore=1&nopdl=1&copy=1"]]) for (const [w, h] of SIZES) {
  const at = mode + " " + w + "x" + h; FAKE.status = null;
  const pg = await page(w, h);
  try {
    await pg.goto(url, { waitUntil: "load" });
    await pg.waitForFunction(() => document.querySelectorAll(".o01pp-page [data-t-row]:not(.o01pp-sk)").length > 5, null, { timeout: 15000 }); await pg.waitForTimeout(800);
    const n1 = await pg.evaluate(() => { const card = document.querySelector(".o01pp-page .o01nt-card").getBoundingClientRect(), bw = document.querySelector(".o01pp-page .o01bw").getBoundingClientRect(), hs = [...document.querySelectorAll(".o01pp-page .o01tr.th:not(.grp) > .bc")];
      const shown = hs.map((x, i) => [i, x.getBoundingClientRect()]).filter(([, r]) => r.width && r.left < bw.right - 1), li = shown.length ? shown[shown.length - 1][0] : -1, next = hs[li + 1] ? Math.round(hs[li + 1].getBoundingClientRect().left - bw.right) : null;
      let worst = -1e9, cells = 0; document.querySelectorAll(".o01pp-page [data-t-row]:not(.o01pp-sk)").forEach(r => { const c = r.querySelectorAll(":scope > .bc")[li]; if (!c) return; cells++; c.querySelectorAll("*").forEach(e => { const x = e.getBoundingClientRect(); if (x.width && !e.children.length) worst = Math.max(worst, x.right); }); });
      return { gt: document.querySelector(".o01pp-page .o01nt-tb").style.getPropertyValue("--gt"), col: hs[li] ? hs[li].textContent.trim() : null, cells, room: Math.round(card.right - worst), nextStartsAtEdge: next, sx: document.scrollingElement.scrollWidth > innerWidth }; });
    if (w === 1440 || mode === "sample") await shot(pg, `r7-edge-${mode}-${w}.png`);
    say(n1.cells > 5 && n1.room >= 8 && (n1.nextStartsAtEdge === null || n1.nextStartsAtEdge >= -1) && !n1.sx, `R7-N1 ${at} no panel: every chip and number of the last column shown (and of every line) ends at least 8 px left of the card's right edge; no column is shown half`, n1);
    const first = await pg.evaluate(() => document.querySelectorAll(".o01pp-page [data-t-row]:not(.o01pp-sk)")[12].dataset.tRow);
    await pg.evaluate(id => { const r = document.querySelector(`[data-t-row="${CSS.escape(id)}"]`); (r.querySelector(".who .t") || r.querySelector(".t")).click(); }, first);
    await pg.waitForSelector("aside.o01pp-pn"); await pg.waitForTimeout(700);
    const n2 = await pg.evaluate(() => ({ gt: document.querySelector(".o01pp-page .o01nt-tb").style.getPropertyValue("--gt"), mark: (() => { const m = document.querySelector("[data-t-mc]"); return m && !m.hidden && m.getClientRects().length ? m.textContent.trim() : null; })() }));
    say(n2.gt === n1.gt && !!n2.mark && /more column/.test(n2.mark), `R7-N2 ${at} with the panel open every column keeps the width it has with no panel, and the mark "N more columns" shows`, { ...n2, noPanel: n1.gt });
  } catch (e) { say(false, `R7 ${at} steps stopped`, String(e).slice(0, 300)); }
  await pg.close();
}
say(errs.length === 0, "R6-Q10 no page error in any step", errs.slice(0, 4));
console.log("RESULT " + (bad ? bad + " of " + n + " steps BAD" : "all " + n + " steps OK"));
clearTimeout(kill); await b.close(); process.exit(bad ? 1 : 0);
