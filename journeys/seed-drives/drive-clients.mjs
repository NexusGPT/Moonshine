// Sample mode only (nostore=1, nopdl=1), invented clients only. APP_BASE sets the page address; no server is started or stopped.
// It runs at 1440 by 900 and 1280 by 800. One line per step: OK, BAD, or WAIT (a thing another lane has not landed yet: named, never counted as a pass).
// The test asks window.O01COPY (the data layer) for every client line itself and works the right answer out from those lines,
// so a count on the screen is compared with the data and never with the screen's own code.
// CAPS=<folder> saves the four built states at each size as built-<width>-S1.png .. S4.png.
// BREAK=<name> proves a line can fail: it changes what the page shows after it loaded (count | find | tab | panel | escape).
// Speed lines carry the machine load (os.loadavg). A limit missed at a load over 15 is run again up to five times and reported with its load;
// it fails only when it is over three times the limit, or over the limit at a load of 15 or less.
import "./lib/env.mjs";
import path from "node:path";
import fs from "node:fs";
import os from "node:os";
import { fileURLToPath } from "node:url";
const APP_BASE = process.env.APP_BASE || "http://localhost:5173/app/ui/index.html";
const OLDDIR = process.env.OLDDIR || "", OLDTABLE = process.env.OLDTABLE || "", OLDCSS = process.env.OLDCSS || "", OLD = process.env.OLDJS || "", CAPS = process.env.CAPS || "", BREAK = process.env.BREAK || "";
const pw = await import("playwright");
const { chromium } = pw.default || pw;
const kill = setTimeout(() => { console.log("HARD TIMEOUT"); process.exit(3); }, 560000);
const here = path.dirname(fileURLToPath(import.meta.url)); void here;
const b = await chromium.launch({ headless: true });
let bad = 0, n = 0, waits = 0, pg = null, size = "";
const info = { errs: [], outside: [] };
const load = () => os.loadavg().map(x => x.toFixed(1)).join(" ");
const say = (ok, l, x) => { n++; if (!ok) bad++; console.log((ok ? "OK   " : "BAD  ") + String(n).padStart(3) + " [" + size + "] " + l + (ok || x === undefined ? "" : " -> " + JSON.stringify(x).slice(0, 380))); return ok; };
const wait = l => { waits++; console.log("WAIT      [" + size + "] " + l); };
async function step(name, act, check) { try { await act(); await pg.waitForTimeout(150); const r = await check(); say(r === true, name, r); } catch (e) { say(false, name, String(e).slice(0, 240)); } }
/* a speed line: fn() answers milliseconds (smaller is better) */
async function speed(name, limit, fn) {
  const tries = []; let ok = false, last = null;
  for (let i = 0; i < 5 && !ok; i++) { try { last = await fn(); } catch (e) { say(false, name, String(e).slice(0, 200)); return; } tries.push(Math.round(last)); const ld = os.loadavg()[0]; ok = last <= limit || (ld > 15 && last <= limit * 3 && i === 4); if (last <= limit) break; }
  const best = Math.min(...tries), ld = os.loadavg()[0], within = best <= limit, tolerated = !within && ld > 15 && best <= limit * 3;
  n++; const good = within || tolerated; if (!good) bad++;
  console.log((within ? "OK   " : tolerated ? "OK*  " : "BAD  ") + String(n).padStart(3) + " [" + size + "] SPEED " + name + ": " + best + " ms (limit " + limit + "; runs " + tries.join(", ") + "; load " + load() + ")" + (tolerated ? " over the limit at a load above 15: reported, not a failure" : ""));
}
const URLQ = (view, st, more = "") => APP_BASE + `?view=${view}&nostore=1&nopdl=1&chrome=0` + (st ? `&state=${st}` : "") + more;
async function newPage(w, h) {
  const p = await b.newPage({ viewport: { width: w, height: h } }); p.setDefaultTimeout(+process.env.TMO || 9000);
  p.on("pageerror", e => info.errs.push(String(e.message).slice(0, 200)));
  p.on("request", r => { const u = new URL(r.url()); if (!/^(localhost|127\.0\.0\.1)$/.test(u.hostname) && !/^(data|blob):/.test(r.url())) info.outside.push(r.url()); });
  await p.route(u => !/^(localhost|127\.0\.0\.1)$/.test(new URL(u).hostname), r => r.abort());
  if (OLD) await p.route("**/screen-clients.js*", r => r.fulfill({ body: fs.readFileSync(OLD), contentType: "text/javascript" }));
  if (OLDTABLE) await p.route("**/screen-table.js*", r => r.fulfill({ body: fs.readFileSync(OLDTABLE), contentType: "text/javascript" })); /* a test switch: serve another copy of the table to prove a step can fail */
  if (OLDCSS) await p.route("**/lane-clients.css*", r => r.fulfill({ body: fs.readFileSync(OLDCSS), contentType: "text/css" }));
  /* OLDDIR=<folder>: serve the files of another version (screen-clients.js, lane-clients.css, screen-table.js, copy.js, copy-sample.js) from that folder, to see a step RED on them */
  if (OLDDIR) for (const f of ["screen-clients.js", "lane-clients.css", "screen-table.js", "copy.js", "copy-sample.js"]) if (fs.existsSync(path.join(OLDDIR, f))) await p.route(u => new URL(u).pathname.endsWith("/" + f), r => r.fulfill({ body: fs.readFileSync(path.join(OLDDIR, f)), contentType: f.endsWith(".css") ? "text/css" : "text/javascript" }));
  return p;
}
const cnt = s => pg.locator(s).count();
const txt = s => pg.locator(s).first().innerText();
/* a read of a text that must be there: wait for the element (30 s, longer than a busy Mac needs) before judging; a missing element says so, it is never read as an empty text */
const WAITMS = +process.env.WAITMS || 30000;
const tx = async s => { try { await pg.waitForSelector(s, { state: "attached", timeout: WAITMS }); return await pg.locator(s).first().innerText({ timeout: WAITMS }); } catch (e) { return "(missing: " + s + ")"; } };
const norm = s => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
const num = s => +String(s).replace(/[^\d]/g, "");
const WORDS = { top: "Top", strong: "Strong", average: "Average", low: "Low", none: "No request in 12 months" };
async function lines() {
  return pg.evaluate(async () => { const a = []; let off = 0, t = 0; do { const r = await window.O01COPY.clients({ limit: 200, offset: off, sort: "name" }); if (r.available === false) return []; t = r.total; a.push(...r.clients); off += 200; } while (off < t); return a; });
}
const gotoClients = async (st = "", more = "") => { await pg.goto(URLQ("o01-clients", st, more), { waitUntil: "load" }); await pg.waitForFunction(() => document.querySelector(".o01cls-page") || (document.querySelector("#view .scr") || {}).className?.includes("o01-clients"), null, { timeout: 4000 }).catch(() => {}); await pg.waitForTimeout(700); };
const settle = () => pg.waitForFunction(() => !document.querySelector("[data-cls-loading]") && !document.querySelector("[data-cls-reading]"), null, { timeout: 30000 });
/* a view tab the table moved under "More views" (a narrow table) is picked from that menu */
const pickView = async v => { const hid = await pg.evaluate(v => { const b = document.querySelector(`.o01nt-vt [data-t-view="${v}"]`); return !b || b.hidden || !b.getClientRects().length; }, v); if (!hid) return pg.click(`.o01nt-vt [data-t-view="${v}"]`); await pg.click('[data-t-menu="vmore"]'); await pg.click(`[data-t-vmi="${v}"]`); };
const tabNum = async v => pg.evaluate(v => { const b = document.querySelector(`.o01nt-vt [data-t-view="${v}"]`), vis = b && !b.hidden && b.getClientRects().length, m = document.querySelector(`[data-t-vmi="${v}"] em`); const e = vis ? b.querySelector("em") : m; return e ? +e.textContent.replace(/\D/g, "") : null; }, v);
const myNames = () => pg.evaluate(() => { const o = []; try { if (window.O01ME && window.O01ME.name) o.push(window.O01ME.name); } catch (e) { /* none */ } try { if (window.APP && window.APP.H && window.APP.H.member) o.push(window.APP.H.member); } catch (e) { /* none */ } try { const me = (window.TEAM && window.TEAM.members || []).find(x => x && x.me); if (me && me.n) o.push(me.n); } catch (e) { /* none */ } return o; });
const daysOf = iso => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || "")); const t = new Date(); return m ? Math.round((Date.UTC(t.getFullYear(), t.getMonth(), t.getDate()) - Date.UTC(+m[1], +m[2] - 1, +m[3])) / 864e5) : null; };

/* LOOP=<n>: only the sequence that failed once: open the list afresh, wait the way the test does, find a client by name and click its line, n times at 1440 by 900.
   On a failure it prints what the find box held, the count, the lines drawn, the phase of the page and the requests since the page opened. */
if (process.env.LOOP) {
  const n = +process.env.LOOP; let fails = 0, nav = 0; size = "1440x900"; pg = await newPage(1440, 900); const reqs = []; pg.on("request", r => { if (/\/api\//.test(r.url())) reqs.push(r.method() + " " + new URL(r.url()).pathname); });
  await pg.goto(URLQ("o01-home"), { waitUntil: "load" }); await pg.waitForTimeout(700); const LL = await lines(); const tg = LL.find(c => c.openNeeds > 0 && c.contacts > 0 && c.proposals > 0 && c.name.length > 5);
  for (let i = 0; i < n; i++) {
    reqs.length = 0; const t0 = Date.now(); let err = "";
    try { await gotoClients("loaded"); await settle().catch(() => {}); await pg.fill("[data-t-q]", tg.name); if (process.env.WAITBEFORE !== undefined) await pg.waitForTimeout(+process.env.WAITBEFORE); else await pg.waitForSelector(`.o01cls-page [data-t-row="${tg.id}"] .who .t`, { timeout: WAITMS }); await pg.click(`.o01cls-page [data-t-row="${tg.id}"] .who .t`, { timeout: +process.env.LOOPMS || 9000 }); } catch (e) { err = String(e).slice(0, 120); }
    const st = await pg.evaluate(() => ({ box: (document.querySelector("[data-t-q]") || {}).value, count: (document.querySelector("[data-t-count]") || {}).textContent, rows: document.querySelectorAll("[data-t-row]").length, phase: window.O01CLIENTS && window.O01CLIENTS.Q.phase, q: window.O01CLIENTS && window.O01CLIENTS.T.state.q, panel: !!document.querySelector("aside.o01cls-pn") }));
    if (/page\.goto/.test(err) && (nav = (typeof nav === "number" ? nav : 0) + 1) <= 5) { i--; console.log(`navigation of the page timed out (the Mac, not the find): iteration repeated, ${nav} so far`); continue; } /* a page load that the busy Mac did not finish in 9 s is not the sequence under test */
    if (err || !st.panel) { fails++; console.log(`FAIL ${i + 1}/${n} after ${Date.now() - t0} ms: ${err} ${JSON.stringify(st)} requests: ${reqs.length} ${JSON.stringify(reqs.slice(0, 14))}`); }
  }
  console.log(`LOOP ${n}: ${n - fails} passes, ${fails} failures, load ${load()}`); await b.close(); clearTimeout(kill); process.exit(fails ? 1 : 0);
}
for (const [W, H] of [[1440, 900], [1280, 800]].filter(z => !process.env.SIZES || process.env.SIZES.split(",").includes(String(z[0])))) {
  size = W + "x" + H; pg = await newPage(W, H);
  try {
  await pg.goto(URLQ("o01-home"), { waitUntil: "load" }); await pg.waitForTimeout(900);
  const L = await lines(); const today = await pg.evaluate(() => Date.now());
  say(L.length === 1624, "the data layer answers 1,624 client lines (the test's own reading of the data)", L.length);

  /* ---------- S1: the list ---------- */
  await gotoClients("loaded"); await settle().catch(() => {});
  await step("S1 the list is the view o01-clients with the six tiles, the five views, the find box and five quick filters", async () => {}, async () => {
    const r = { scr: await pg.evaluate(() => (document.querySelector("#view .scr") || {}).className || "none"), tiles: await cnt("[data-cls-tile]"), views: await cnt("[data-t-view]"), q: await cnt("[data-t-q]"), qf: await cnt('[data-t-menu^="qf:"]') };
    return (r.scr.includes("v-o01-clients") && r.tiles === 6 && r.views === 5 && r.q === 1 && r.qf >= 5) || r; });
  await step("M4 the views row shows the five drawn tabs whole, Mine with its count (0 for this signed-in person), and still the five whichever view is open", async () => { await pg.waitForTimeout(500); }, async () => {
    const rd = () => pg.evaluate(() => [...document.querySelectorAll(".o01nt-vt [data-t-view]")].map(b => ({ v: b.dataset.tView, vis: !b.hidden && b.getClientRects().length > 0 && getComputedStyle(b).display !== "none", n: (b.querySelector("em") || {}).textContent })));
    const r = await rd(), mine = r.find(x => x.v === "mine"), per = {};
    if (r.length === 5 && r.every(x => x.vis)) for (const v of ["open", "mine", "cold", "placed", "all"]) { await pg.click(`.o01nt-vt [data-t-view="${v}"]`); await pg.waitForTimeout(500); per[v] = (await rd()).filter(x => !x.vis).map(x => x.v); }
    return (r.length === 5 && r.every(x => x.vis) && mine && mine.n === "0" && Object.values(per).length === 5 && Object.values(per).every(x => x.length === 0)) || { r, per }; });
  await step('S1 the count says "1,624" (the table, the tile and the first view) and is the number the data layer answers', async () => {}, async () => {
    const ans = await pg.evaluate(async () => (await window.O01COPY.clients({ limit: 1 })).total);
    const r = { count: await txt("[data-t-count]"), tile: await txt('[data-cls-tile="total"] b'), tab: await txt('[data-t-view="all"] em'), ans };
    return (r.count === (BREAK === "count" ? "1,625" : "1,624") && r.tile === "1,624" && r.tab === "1,624" && ans === 1624) || r; });
  await step("S1 the list opens on the strongest relationships: place 1 first, levels never rise, clients with no request after them by last contact (newest first), foot says sorted by relationship", async () => {}, async () => {
    const r = await pg.evaluate(() => [...document.querySelectorAll(".o01cls-page [data-t-row]")].slice(0, 30).map(x => ({ w: x.querySelector(".o01cls-rel").innerText.trim(), t: (x.querySelector(".o01cls-rel").dataset.tip || ""), last: x.querySelector(".o01cls-last b").innerText.trim() })));
    const rank = ["Top", "Strong", "Average", "Low", "No request in 12 months"], ix = r.map(x => rank.indexOf(x.w)), ok = ix[0] === 0 && ix.every((v, i) => i === 0 || v >= ix[i - 1]);
    const places = r.filter(x => x.w === "Top").map(x => +(/Place (\d+) of/.exec(x.t) || [])[1]), asc = places.every((p, i) => i === 0 || p >= places[i - 1]);
    const foot = await txt("[data-cls-ft]");
    const l = L.filter(c => c.relationship.level === "top").map(c => c.relationship.place).sort((a, b) => a - b)[0];
    return (ok && asc && places[0] === l && /sorted by relationship/.test(foot)) || { ix, places: places.slice(0, 5), l, foot }; });
  await step("R3 fault 3: the last contact shows its kind and its day whole on every line (the day is never cut; at 1440 the kind is whole too)", async () => {}, async () => {
    const r = await pg.evaluate(() => [...document.querySelectorAll(".o01cls-page [data-t-row] .o01cls-last")].map(c => { const sm = c.querySelector("small"), d = sm && sm.querySelector(".d"), t = sm && sm.querySelector(".k"), b = sm && sm.getBoundingClientRect(); return { b: c.querySelector("b").innerText, hasD: !!d, dCut: d ? d.getBoundingClientRect().right > b.right + 1 || d.scrollWidth > d.clientWidth + 1 : false, kCut: t ? t.scrollWidth > t.clientWidth + 1 : false }; }));
    const withDay = r.filter(x => x.b !== "Never"), bad = withDay.filter(x => !x.hasD || x.dCut || (W >= 1440 && x.kCut));
    return (withDay.length > 5 && bad.length === 0) || { n: withDay.length, bad: bad.slice(0, 3) }; });
  await step("R8 every menu of the list moves in like the People page's menu (160 ms, the app's easing, from 6 px above and transparent) and none moves under reduced motion", async () => {}, async () => {
    const menus = ["qf:sector", "qf:town", "qf:owner", "qf:rel", "qf:needs", "export"];
    const run = async () => { const out = []; for (const m of menus) { const r = await pg.evaluate(async id => { const b = document.querySelector(`[data-t-menu="${id}"]`); if (!b || !b.getClientRects().length) return { id, missing: true }; b.click(); await new Promise(r => requestAnimationFrame(() => r())); const p = document.querySelector(".o01nt-card .o01nt-pop"); if (!p) return { id, nopop: true }; const a = p.getAnimations().map(x => ({ d: x.effect.getTiming().duration, e: getComputedStyle(p).animationTimingFunction, from: (x.effect.getKeyframes()[0] || {}).transform, o: (x.effect.getKeyframes()[0] || {}).opacity })); b.click(); return { id, a }; }, m); out.push(r); await pg.waitForTimeout(80); } return out; };
    const on = await run(); await pg.emulateMedia({ reducedMotion: "reduce" }); const off = await run(); await pg.emulateMedia({ reducedMotion: "no-preference" });
    const okOn = on.every(r => r.a && r.a.some(x => x.d === 160 && /cubic-bezier\(0\.2, ?0\.8, ?0\.2, ?1\)/.test(x.e) && /translateY\(-6px\)/.test(x.from || "") && String(x.o) === "0")), okOff = off.every(r => r.a && r.a.length === 0);
    return (okOn && okOff) || { on, off }; });
  await step("R8 one meaning for the sort arrow: arrow down when the largest, strongest or newest comes first, arrow up for the opposite (every sortable column, both directions; first and last line read)", async () => {}, async () => {
    const key = { rel: c => ({ top: 4, strong: 3, average: 2, low: 1, none: 0 })[c.relationship.level], openreq: c => c.openNeeds, placed: c => c.placedNow, acc: c => c.sent ? Math.round(100 * c.accepted / c.sent) : 0, last: c => c.lastContact || "", name: c => c.name, owner: c => (c.owner ? c.owner.name : "") };
    const byId = new Map(L.map(c => [c.id, c])), bad = [];
    for (const col of Object.keys(key)) { for (let k = 0; k < 2; k++) {
      await pg.evaluate(c => document.querySelector(`.o01nt-card [data-t-sort="${c}"]`).click(), col); await pg.waitForTimeout(220);
      const r = await pg.evaluate(c => { const h = document.querySelector(`.o01nt-card [data-t-sort="${c}"]`), ic = h && h.querySelector("svg, i[data-lucide]"), n = ic ? (ic.getAttribute("data-lucide") || "") : "", ids = window.O01CLIENTS.T.state._vis; return { arrow: n, first: ids[0], ids: ids.length, last: ids[ids.length - 1], all: ids }; }, col);
      const ks = r.all.map(id => key[col](byId.get(id))).filter(v => col !== "last" || v !== ""), f = ks[0], l = ks[ks.length - 1], down = r.arrow === "arrow-down", up = r.arrow === "arrow-up";
      const ok = (down && f >= l) || (up && f <= l); if (!ok) bad.push({ col, round: k, arrow: r.arrow, f, l });
    } }
    await pickView("all"); await pg.waitForTimeout(250);
    return bad.length === 0 || bad; });
  /* L2: a click in the right 8 px of a sortable header cell (the edge that sizes the column) sorts; a drag of 3 px or more there sizes and never sorts */
  const edgeClick = async (col, dx) => { const b = await pg.evaluate(c => { const cell = document.querySelector(`.o01nt-card .o01tr.th:not(.grp) [data-t-sort="${c}"]`).closest(".bc"), r = cell.getBoundingClientRect(); return { x: r.right - 3, y: r.top + r.height / 2 }; }, col);
    const hit = await pg.evaluate(({ x, y }) => { const e = document.elementFromPoint(x, y); return e ? (e.matches("[data-t-rz]") ? "edge" : e.className.toString()) : null; }, b);
    if (dx) { await pg.mouse.move(b.x, b.y); await pg.mouse.down(); await pg.mouse.move(b.x + dx / 2, b.y, { steps: 3 }); await pg.mouse.move(b.x + dx, b.y, { steps: 3 }); await pg.mouse.up(); } else await pg.mouse.click(b.x, b.y);
    await pg.waitForTimeout(250); return hit; };
  await step("L2 a click in the right 8 px of each sortable header cell sorts by that column (the edge that sizes it included)", async () => {}, async () => {
    const out = []; for (const col of ["rel", "openreq", "placed", "acc", "last"]) { const hit = await edgeClick(col, 0); const s = await pg.evaluate(() => JSON.stringify(window.O01CLIENTS.T.state.sort)); out.push({ col, hit, sorted: JSON.parse(s)[0] && JSON.parse(s)[0].k === col }); }
    await pickView("all"); await pg.waitForTimeout(200); return (out.every(x => x.hit === "edge" && x.sorted)) || out; });
  await step("L2 a drag of 20 px from that edge makes the column 20 px wider and does not sort", async () => {}, async () => {
    const w = () => pg.evaluate(() => Math.round(document.querySelector('.o01nt-card .o01tr.th:not(.grp) [data-t-sort="placed"]').closest(".bc").getBoundingClientRect().width));
    const s0 = await pg.evaluate(() => JSON.stringify(window.O01CLIENTS.T.state.sort)), w0 = await w(); const hit = await edgeClick("placed", 20); const w1 = await w(), s1 = await pg.evaluate(() => JSON.stringify(window.O01CLIENTS.T.state.sort));
    await pg.evaluate(() => { window.O01CLIENTS.T.state.wd = {}; }); await pickView("open"); await pickView("all"); await pg.waitForTimeout(200);
    return (hit === "edge" && Math.abs(w1 - w0 - 20) <= 2 && s0 === s1) || { hit, w0, w1, s0, s1 }; });
  await step("R8 the open-need chip keeps at least 14 letters of the need's name before its ellipsis on the first screen of lines", async () => {}, async () => {
    const r = await pg.evaluate(() => { const cx = document.createElement("canvas").getContext("2d"), out = []; document.querySelectorAll(".o01cls-page [data-t-row] .o01cls-nds .o01pp-nd .e").forEach(e => { const t = e.textContent, cs = getComputedStyle(e); cx.font = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`; const room = e.clientWidth; let n = t.length; if (e.scrollWidth > e.clientWidth + 1) { n = 0; while (n < t.length && cx.measureText(t.slice(0, n + 1) + "\u2026").width <= room) n++; } out.push({ t, n }); }); return out; });
    const bad = r.filter(x => x.n < Math.min(14, x.t.length));
    return (r.length >= 1 && bad.length === 0) || { r: r.slice(0, 3), bad: bad.slice(0, 3) }; });
  await step('R3 fault 5: the "Open needs" header sorts (most open needs first) and the foot says so', async () => { await pg.click('[data-t-sort="openreq"]'); await pg.waitForTimeout(250); }, async () => {
    const r = await pg.evaluate(() => [...document.querySelectorAll(".o01cls-page [data-t-row] .who b")].slice(0, 12).map(b => b.innerText.replace(/\s+/g, " ").trim())), foot = await txt("[data-cls-ft]");
    const by = new Map(L.map(c => [c.name, c.openNeeds])), v = r.map(n => by.get(n));
    const ok = v.every((x, i) => i === 0 || x <= v[i - 1]) && v[0] >= 1 && /sorted by open needs/.test(foot);
    await pickView("all"); await pg.waitForTimeout(250); return ok || { v, foot }; });
  await step('R3 fault 6: the find box says "Find a client, a sector, a town" (a shorter form only when the room is short)', async () => { await pg.waitForTimeout(400); }, async () => {
    const ph = await pg.evaluate(() => document.querySelector("[data-t-q]").placeholder);
    return (W >= 1440 ? ph === "Find a client, a sector, a town" : /^Find a client/.test(ph)) || ph; });
  await step("S1 the columns: Relationship, Open needs, Placed now, Accepted, Last contact, Owner after the name", async () => {}, async () => {
    const hs = (await pg.locator(".o01cls-page .o01tr.th:not(.grp) .bc").allInnerTexts()).map(x => x.replace(/\s+/g, " ").trim()).filter(Boolean);
    const want = ["Name", "Relationship", "Open needs", "Placed now", "Accepted", "Last contact", "Owner"], pill = await cnt(".o01nt-mc:not([hidden])");
    /* a column that does not fit whole is hidden by the table and counted in its pill "N more columns" (at 1280 the last one) */
    return want.every(w => hs.some(h => h.startsWith(w)) || (w === "Owner" && pill === 1)) || { hs, pill }; });
  await step("S1 a line shows a letter tile, the name, the sector and the town, and the CRM mark", async () => {}, async () => {
    const r = await pg.evaluate(() => { const row = document.querySelector(".o01cls-page [data-t-row]"); if (!row) return null; const t = row.querySelector(".who .t"); return { letter: !!row.querySelector(".who .tile.letter"), name: t && t.querySelector("b").innerText, sub: t && t.querySelector("small").innerText, crm: !!row.querySelector('.who [data-tip="From CRM"]') }; });
    return !!(r && r.letter && r.name && / · /.test(r.sub) && r.crm) || r; });
  await step("S1 the relationship cell shows the level word and four bars, the hover line holds the two counts and the place", async () => {}, async () => {
    const want = L.filter(c => c.relationship.level === "top")[0], r = await pg.evaluate(async name => { const k = window.APP; void k; const q = document.querySelector("[data-t-q]"); q.value = name; q.dispatchEvent(new Event("input", { bubbles: true })); await new Promise(r => setTimeout(r, 200)); const row = [...document.querySelectorAll(".o01cls-page [data-t-row]")].find(x => x.querySelector(".who b").innerText.replace(/\s+/g, " ").trim().toLowerCase() === name.toLowerCase()); if (!row) return { missing: name }; const c = row.querySelector(".o01cls-rel"); return { word: c && c.innerText.trim(), on: row.querySelectorAll(".o01cls-meter i.on").length, all: row.querySelectorAll(".o01cls-meter i").length, tip: c && (c.dataset.tip || (c.closest("[data-tip]") || {}).dataset?.tip) }; }, want.name);
    await pg.evaluate(() => { const q = document.querySelector("[data-t-q]"); q.value = ""; q.dispatchEvent(new Event("input", { bubbles: true })); });
    const rl = want.relationship, tip = `${rl.requests12} requests in 12 months, ${rl.filled12} filled. Place ${rl.place} of ${rl.of} active clients.`;
    return (r.word === "Top" && r.on === 4 && r.all === 4 && r.tip === tip) || { r, tip }; });
  await step('S1 a client with no request in 12 months shows "No request in 12 months" and no bar on', async () => {}, async () => {
    const c = L.find(x => x.relationship.level === "none" && x.sent > 0), r = await pg.evaluate(async name => { const q = document.querySelector("[data-t-q]"); q.value = name; q.dispatchEvent(new Event("input", { bubbles: true })); await new Promise(r => setTimeout(r, 200)); const row = [...document.querySelectorAll(".o01cls-page [data-t-row]")].find(x => x.querySelector(".who b").innerText.replace(/\s+/g, " ").trim().toLowerCase() === name.toLowerCase()); if (!row) return { missing: name }; return { word: row.querySelector(".o01cls-rel").innerText.trim(), on: row.querySelectorAll(".o01cls-meter i.on").length }; }, c.name);
    await pg.evaluate(() => { const q = document.querySelector("[data-t-q]"); q.value = ""; q.dispatchEvent(new Event("input", { bubbles: true })); });
    return (r.word === WORDS.none && r.on === 0) || r; });
  await step('S1 the accepted cell shows the share and "accepted of sent", from the line (accepted over sent)', async () => {}, async () => {
    const c = L.find(x => x.sent >= 5 && x.accepted > 0), r = await pg.evaluate(async name => { const q = document.querySelector("[data-t-q]"); q.value = name; q.dispatchEvent(new Event("input", { bubbles: true })); await new Promise(r => setTimeout(r, 200)); const row = [...document.querySelectorAll(".o01cls-page [data-t-row]")].find(x => x.querySelector(".who b").innerText.replace(/\s+/g, " ").trim().toLowerCase() === name.toLowerCase()); if (!row) return { missing: name }; const a = row.querySelector(".o01cls-acc"); return a ? { pct: a.querySelector("b").innerText, of: a.querySelector("small").innerText } : { none: row.innerText.slice(0, 80) }; }, c.name);
    await pg.evaluate(() => { const q = document.querySelector("[data-t-q]"); q.value = ""; q.dispatchEvent(new Event("input", { bubbles: true })); });
    return (r.pct === Math.round(100 * c.accepted / c.sent) + "%" && r.of === `${c.accepted} of ${c.sent}`) || { r, c: [c.accepted, c.sent] }; });
  await step('S1 "Open needs" joins the needs of Moonshine of the client; a request that is no need in Moonshine says "N in the CRM only"', async () => {}, async () => {
    const app = await pg.evaluate(() => window.O01(window.APP).needs.map(n => ({ client: n.client, need: n.need })));
    const ac = app[0].client, c = L.find(x => norm(x.name) === norm(ac)), only = L.find(x => x.openNeeds > 0 && !app.some(a => norm(a.client) === norm(x.name)));
    const get = name => pg.evaluate(async nm => { const q = document.querySelector("[data-t-q]"); q.value = nm; q.dispatchEvent(new Event("input", { bubbles: true })); await new Promise(r => setTimeout(r, 200)); const row = [...document.querySelectorAll(".o01cls-page [data-t-row]")].find(x => x.querySelector(".who b").innerText.replace(/\s+/g, " ").trim().toLowerCase() === nm.toLowerCase()); return row ? row.querySelector(".o01cls-nds").innerText.replace(/\s+/g, " ").trim() : null; }, name);
    const a = await get(c.name), o = await get(only.name);
    await pg.evaluate(() => { const q = document.querySelector("[data-t-q]"); q.value = ""; q.dispatchEvent(new Event("input", { bubbles: true })); });
    return (a && a.includes(app[0].need.slice(0, 8)) && o && new RegExp(`${only.openNeeds} in the CRM only`).test(o)) || { a, o, only: only.openNeeds }; });
  /* the cells that wait for the data layer: a key still absent shows nothing and is named here, never passed */
  const keys = ["lastContactType", "sent", "accepted", "placedNow", "relationship"], absent = keys.filter(k => !L.some(c => k in c));
  if (absent.length) wait("the data layer lacks " + absent.join(", ") + ": those cells wait for the data layer"); else say(true, "the data layer holds the five new keys on every client line, so no cell waits for it");

  /* ---------- views and quick filters: the numbers agree with the answer ---------- */
  const me = (await myNames()).map(norm), cold = c => { const d = daysOf(c.lastContact); return d !== null && d > 60; };
  const EXP = { all: L.length, open: L.filter(c => c.openNeeds > 0).length, mine: L.filter(c => c.owner && me.includes(norm(c.owner.name))).length, cold: L.filter(cold).length, placed: L.filter(c => c.placedNow > 0).length };
  const ansOpen = await pg.evaluate(async () => (await window.O01COPY.clients({ withOpenNeeds: true, limit: 1 })).total);
  say(ansOpen === EXP.open, "the data layer's own answer for the open-need view equals the count of lines with an open need", { ansOpen, mine: EXP.open });
  for (const [v, label] of [["open", "With an open need"], ["mine", "Mine"], ["cold", "No contact for 60 days"], ["placed", "With people placed"], ["all", "All clients"]]) {
    if (v === "mine" && EXP.mine === 0) { await step('M4 view Mine with no client of the signed-in person: its tab says 0 and a click shows "No client is yours yet" (the empty state of a view, no Clear button)', async () => { await pickView("mine"); }, async () => {
      const r = await pg.evaluate(() => ({ on: !!document.querySelector('.o01nt-vt [data-t-view="mine"].on'), b: (document.querySelector(".o01nt-empty b") || {}).textContent, reset: document.querySelectorAll(".o01nt-empty [data-t-reset]").length, rows: document.querySelectorAll(".o01cls-page [data-t-row]").length, count: (document.querySelector("[data-t-count]") || {}).textContent }));
      if (CAPS || process.env.SHOTS) await pg.screenshot({ path: path.join(CAPS || process.env.SHOTS, `m4-mine-${W}.png`) });
      await pickView("all"); await pg.waitForTimeout(150); return (r.on && r.b === "No client is yours yet" && r.reset === 0 && r.rows === 0 && r.count === "0") || r; }); continue; }
    await step(`view ${label}: the tab, the count and the lines agree with the data (${EXP[v]})`, async () => { await pickView(v); }, async () => {
      const r = { tab: await tabNum(v), count: num(await txt("[data-t-count]")), want: EXP[v] + (BREAK === "tab" && v === "open" ? 1 : 0) };
      const shown = await pg.evaluate(() => document.querySelectorAll(".o01cls-page [data-t-row]").length);
      r.shown = shown; r.sel = await cnt(`.o01cls-page [data-t-view="${v}"].on`);
      return (r.tab === r.want && r.count === r.want && r.sel === 1 && (r.want === 0 ? shown === 0 : shown > 0 && shown <= r.want)) || r; }); }
  await step("quick filter Owner: the first owner's option number, the count and the data agree", async () => {
    await pickView("all"); await pg.click('[data-t-menu="qf:owner"]'); }, async () => {
    const o = await pg.evaluate(() => { const b = document.querySelector('[data-t-qv="owner"]'); return { v: b.dataset.v, n: +b.querySelector("em").innerText.replace(/\D/g, "") }; });
    await pg.click(`[data-t-qv="owner"][data-v="${o.v.replace(/"/g, '\\"')}"]`); await pg.waitForTimeout(150); await pg.keyboard.press("Escape");
    const want = L.filter(c => c.owner && c.owner.name === o.v).length, count = num(await txt("[data-t-count]"));
    const ans = await pg.evaluate(async id => (await window.O01COPY.clients({ owners: [id], limit: 1 })).total, L.find(c => c.owner && c.owner.name === o.v).owner.id);
    await pg.evaluate(() => { const c = document.querySelector(".o01nt-chips [data-t-fclr]"); if (c) c.click(); });
    return (o.n === want && count === want && ans === want) || { o, want, count, ans }; });
  await step("quick filter Relationship: Top shows the number of Top lines, equal to the answer of the data layer", async () => { await pg.waitForTimeout(100); await pg.click('[data-t-menu="qf:rel"]'); }, async () => {
    const n = await pg.evaluate(() => { const b = [...document.querySelectorAll('[data-t-qv="rel"]')].find(x => /^Top/.test(x.innerText.trim())); return b ? +b.querySelector("em").innerText.replace(/\D/g, "") : null; });
    await pg.click('[data-t-qv="rel"][data-v="Top"]'); await pg.waitForTimeout(150); await pg.keyboard.press("Escape");
    const count = num(await txt("[data-t-count]")), want = L.filter(c => c.relationship.level === "top").length, ans = await pg.evaluate(async () => (await window.O01COPY.clients({ levels: ["top"], limit: 1 })).total);
    await pg.evaluate(() => { const c = document.querySelector(".o01nt-chips [data-t-fclr]"); if (c) c.click(); });
    return (n === want && count === want && ans === want) || { n, want, count, ans }; });

  /* ---------- S3: a find ---------- */
  await gotoClients("find"); await settle().catch(() => {});
  const gridHits = L.filter(c => norm([c.name, c.sector, c.town].join(" ")).includes("grid")).length;
  await step('S3 the find "grid" is typed in the box, the count is "N of 1,624" and the line under the table says "N found"', async () => {}, async () => {
    const r = { q: await pg.inputValue("[data-t-q]"), count: num(await txt("[data-t-count]")), of: (await txt("[data-t-of]")).replace(/\s+/g, " ").trim(), found: await tx("[data-cls-found]") };
    const want = gridHits + (BREAK === "find" ? 1 : 0);
    return (r.q === "grid" && r.count === want && r.of === "of 1,624" && new RegExp("^" + want + " found").test(r.found.trim())) || { r, want }; });
  await step("S3 the find marks its letters in the name, the sector and the town of each line, and only the letters of the find", async () => {}, async () => {
    const r = await pg.evaluate(() => { const m = [...document.querySelectorAll(".o01cls-page [data-t-row] mark")]; return { n: m.length, bad: m.filter(x => x.textContent.toLowerCase() !== "grid").length, rows: document.querySelectorAll(".o01cls-page [data-t-row]").length }; });
    return (r.n >= r.rows && r.n > 0 && r.bad === 0) || r; });
  if (process.env.SHOTS) await pg.screenshot({ path: path.join(process.env.SHOTS, `l1-find-filter-${W}.png`) });
  await step('L1 with a find and a filter, "Clear all filters" brings the full list back: no chip, the find box empty, the count 1,624', async () => {}, async () => {
    const chips = await cnt(".o01nt-chips .o01nt-fc"), q0 = await pg.inputValue("[data-t-q]"); if (!chips || !q0) return { chips, q0 };
    await pg.click(".o01nt-chips [data-t-fclr]"); await pg.waitForTimeout(200);
    const r = { after: await cnt(".o01nt-chips .o01nt-fc"), q: await pg.inputValue("[data-t-q]"), count: await txt("[data-t-count]"), rows: await cnt(".o01cls-page [data-t-row]") }; return (r.after === 0 && r.q === "" && r.count === "1,624" && r.rows > 10) || r; });
  await step("L1 the find box has its own clear button: hidden while empty, shown with a text, a click empties the box and brings the full list back", async () => {}, async () => {
    const vis = () => pg.evaluate(() => { const b = document.querySelector(".o01nt-q [data-cls-qx]"); return !!b && b.getClientRects().length > 0; });
    const a = await vis(); await pg.fill("[data-t-q]", "gri"); await pg.waitForTimeout(200); const b2 = await vis(), c0 = await txt("[data-t-count]");
    if (process.env.SHOTS) await pg.screenshot({ path: path.join(process.env.SHOTS, `l1-clear-button-${W}.png`), clip: { x: 212, y: 150, width: W - 212, height: 180 } });
    if (b2) await pg.click(".o01nt-q [data-cls-qx]"); await pg.waitForTimeout(200);
    const r = { before: a, shown: b2, c0, q: await pg.inputValue("[data-t-q]"), count: await txt("[data-t-count]"), after: await vis() };
    return (!r.before && r.shown && r.c0 !== "1,624" && r.q === "" && r.count === "1,624" && !r.after) || r; });

  await step('adversarial: a find with no hit says "No client matches" and "0 found"; a very long text and Escape in the box do not break the page', async () => {
    await pg.fill("[data-t-q]", "zzzqqq"); await pg.waitForTimeout(250); }, async () => {
    const r = { empty: await tx(".o01nt-empty b"), small: await tx(".o01nt-empty small"), found: (await tx("[data-cls-found]")).trim() };
    await pg.fill("[data-t-q]", "x".repeat(4000)); await pg.waitForTimeout(250); const long = await cnt("[data-t-row]");
    await pg.fill("[data-t-q]", "grid"); await pg.press("[data-t-q]", "Escape"); await pg.waitForTimeout(250);
    const back = num(await txt("[data-t-count]"));
    return (r.empty === "No client matches" && /clients of this list/.test(r.small) && /^0 found/.test(r.found) && long === 0 && back === 1624) || { r, long, back }; });

  await step("R7 a find typed while the list is still being read keeps its text, says the list is not complete, and the list follows to the full answer", async () => {
    await pg.goto(URLQ("o01-home"), { waitUntil: "load" }); await pg.waitForTimeout(700);
    await pg.evaluate(() => { window.O01COPY.sample.delay = 500; window.O01COPY.forget(); window.APP.go("o01-clients"); });
    await pg.waitForSelector("[data-t-q]", { timeout: 10000 }); await pg.fill("[data-t-q]", "grid"); }, async () => {
    const early = await pg.evaluate(() => ({ box: document.querySelector("[data-t-q]").value, part: !!document.querySelector("[data-cls-part]") }));
    await settle(); await pg.waitForTimeout(300); await pg.evaluate(() => { window.O01COPY.sample.delay = 0; });
    const end = await pg.evaluate(() => ({ box: document.querySelector("[data-t-q]").value, count: document.querySelector("[data-t-count]").textContent, found: (document.querySelector("[data-cls-found]") || {}).textContent }));
    return (early.box === "grid" && early.part && end.box === "grid" && num(end.count) === gridHits && new RegExp("^" + gridHits + " found").test(end.found || "")) || { early, end, gridHits }; });

  const PARTS = { tiles: ".o01pp-strip > .card, .o01cls-strip > .card", views: ".o01nt-vt", find: "label.o01nt-q", quick: '.o01nt-bar [data-t-menu^="qf:"], .o01nt-bar [data-t-menu="qmore"]', groupRow: ".o01nt-tb .o01tr.th.grp", headRow: ".o01nt-tb .o01tr.th:not(.grp)" };
  const wheelOn = async (sel, total, stepPx = 300) => { const b = await pg.evaluate(s => { const e = document.querySelector(s), r = e.getBoundingClientRect(); return { x: r.left + Math.min(400, r.width / 2), y: Math.min(innerHeight - 60, r.top + r.height / 2) }; }, sel); await pg.mouse.move(b.x, b.y); for (let d = 0; d < total; d += stepPx) { await pg.mouse.wheel(0, stepPx); await pg.waitForTimeout(30); } await pg.waitForTimeout(400); };
  const inView = () => pg.evaluate(P => { const sc = document.querySelector("#view .scr").getBoundingClientRect(), o = {}; for (const [k, s] of Object.entries(P)) { const e = [...document.querySelectorAll(s)].find(x => x.getClientRects().length); if (!e) { o[k] = "absent"; continue; } const r = e.getBoundingClientRect(); o[k] = r.top >= sc.top - 1 && r.bottom <= innerHeight + 1 ? Math.round(r.top) : "out " + Math.round(r.top); } return o; }, PARTS);
  globalThis.__people = globalThis.__people || {};
  await step("H1 after 3,000 px of wheel the parts the People page keeps in view stay in view on the clients list: the column names right under the group row, inside the window, the lines passing under them; a click on a stuck header still sorts", async () => {
    await pg.goto(URLQ("o01-people"), { waitUntil: "load" }); await pg.waitForSelector(".o01nt-card [data-t-row]", { timeout: WAITMS }); await pg.waitForTimeout(600);
    await wheelOn(".o01nt-card .o01bw", 3000); globalThis.__people[W] = await inView();
    await gotoClients("loaded"); await settle().catch(() => {}); await wheelOn(".o01cls-page .o01bw", 3000);
    if (process.env.SHOTS) await pg.screenshot({ path: path.join(process.env.SHOTS, `r11-scrolled-${W}.png`) }); }, async () => {
    const ppl = globalThis.__people[W], cls = await inView();
    const geo = await pg.evaluate(() => { const h = document.querySelector(".o01cls-page .o01tr.th:not(.grp)"), g = document.querySelector(".o01cls-page .o01tr.th.grp"), bw = document.querySelector(".o01cls-page .o01bw"); const a = h.getBoundingClientRect(), b = g.getBoundingClientRect(), x = a.left + 300, y = a.top + a.height / 2, hit = document.elementFromPoint(x, y);
      const under = [...document.querySelectorAll(".o01cls-page [data-t-row]")].some(r => { const q = r.getBoundingClientRect(); return q.top < a.bottom && q.bottom > a.top; });
      return { headTop: Math.round(a.top), grpBottom: Math.round(b.bottom), scrolled: Math.round(bw.scrollTop), hitHead: !!(hit && hit.closest(".o01tr.th")), under, pos: getComputedStyle(h).position }; });
    const pb = await pg.evaluate(() => { const c = document.querySelector('.o01cls-page .o01tr.th:not(.grp) [data-t-sort="placed"]').closest(".bc").getBoundingClientRect(); return { x: c.left + 20, y: c.top + c.height / 2 }; });
    await pg.mouse.click(pb.x, pb.y); await pg.waitForTimeout(400);
    const sorted = await pg.evaluate(() => (window.O01CLIENTS.T.state.sort[0] || {}).k), still = await inView();
    await pickView("all"); await pg.waitForTimeout(200);
    const missing = Object.keys(ppl).filter(k => typeof ppl[k] === "number" && typeof cls[k] !== "number");
    return (missing.length === 0 && typeof cls.headRow === "number" && Math.abs(geo.headTop - geo.grpBottom) <= 1 && geo.scrolled >= 2900 && geo.hitHead && geo.under && sorted === "placed" && typeof still.headRow === "number") || { people: ppl, clients: cls, geo, sorted, still }; });
  await step("H1 scrolling stays fast: three wheel runs over the whole list, longest frame 50 ms or less in each run", async () => {}, async () => {
    const runs = [];
    for (let k = 0; k < 3; k++) {
      await pg.evaluate(() => { const bw = document.querySelector(".o01cls-page .o01bw"); bw.scrollTop = 0; const F = window.__fr = { worst: 0, n: 0, on: true }; let prev = performance.now(); const f = t => { if (!F.on) return; F.worst = Math.max(F.worst, t - prev); F.n++; prev = t; requestAnimationFrame(f); }; requestAnimationFrame(t => { prev = t; requestAnimationFrame(f); }); }); /* one recorder per run: the one before stops with its own object */
      await pg.waitForTimeout(200); const box = await pg.evaluate(() => { const r = document.querySelector(".o01cls-page .o01bw").getBoundingClientRect(); return { x: r.left + 300, y: r.top + r.height / 2 }; }); await pg.mouse.move(box.x, box.y);
      for (let i = 0; i < 400; i++) { await pg.mouse.wheel(0, 1200); await pg.waitForTimeout(16); const end = await pg.evaluate(() => { const b = document.querySelector(".o01cls-page .o01bw"); return b.scrollTop + b.clientHeight >= b.scrollHeight - 2; }); if (end) break; }
      const r = await pg.evaluate(() => { window.__fr.on = false; const b = document.querySelector(".o01cls-page .o01bw"); return { worst: Math.round(window.__fr.worst), frames: window.__fr.n, end: b.scrollTop + b.clientHeight >= b.scrollHeight - 2 }; });
      runs.push({ ...r, load: load() }); }
    console.log("      H1 frames [" + size + "] " + JSON.stringify(runs));
    await pg.evaluate(() => { document.querySelector(".o01cls-page .o01bw").scrollTop = 0; }); await pg.waitForTimeout(200);
    return runs.every(r => r.end && r.worst <= 50) || runs; });

  /* ---------- S2: a line opens beside the list ---------- */
  await gotoClients("loaded"); await settle().catch(() => {});
  const cardW = () => pg.evaluate(() => { const c = document.querySelector("[data-t-card]"); return c ? Math.round(c.getBoundingClientRect().width) : 0; });
  const w0 = await cardW();
  /* a client with open requests in CRM, contacts and no need in Moonshine (its panel has every part to fill) is found by its name and clicked */
  const appNames = await pg.evaluate(() => window.O01(window.APP).needs.map(n => n.client));
  const target = L.find(c => c.openNeeds > 0 && c.contacts > 0 && c.proposals > 0 && !appNames.some(a => norm(a) === norm(c.name))), clicked = target.name;
  const openByName = async c => { await pg.fill("[data-t-q]", c.name); await pg.waitForSelector(`.o01cls-page [data-t-row="${c.id}"] .who .t`, { timeout: WAITMS }); /* the line comes when the list has followed the find, as a person waits for it */ await pg.click(`.o01cls-page [data-t-row="${c.id}"] .who .t`); await settle().catch(() => {}); };
  await step("S2 a click on a line opens the client beside the list: the list gets narrower and the panel does not cover it", async () => { await openByName(target); }, async () => {
    const r = await pg.evaluate(() => { const p = document.querySelector("aside.o01cls-pn"), c = document.querySelector("[data-t-card]"); if (!p) return null; const a = p.getBoundingClientRect(), k = c.getBoundingClientRect(); return { name: p.querySelector("header .tt b").innerText.trim(), panelLeft: Math.round(a.left), cardRight: Math.round(k.right), cardW: Math.round(k.width), panelW: Math.round(a.width) }; });
    return !!(r && r.name === clicked && r.cardRight <= r.panelLeft + 1 && r.cardW < w0 && r.panelW >= 300) || { r, w0, clicked }; });
  await step("S2 the panel shows four figures (Relationship, Accepted, Last contact, Placed now) equal to the data of the client", async () => {}, async () => {
    const c = L.find(x => x.name === clicked), r = await pg.evaluate(() => [...document.querySelectorAll("aside.o01cls-pn .o01cls-fig")].map(f => ({ l: f.querySelector("small").innerText.trim(), v: f.querySelector("b").innerText.replace(/\s+/g, " ").trim() })));
    const acc = c.sent ? Math.round(100 * c.accepted / c.sent) + "%" : "No proposal yet";
    const ok = r.length === 4 && r[0].l === "Relationship" && r[0].v === WORDS[c.relationship.level] && r[1].l === "Accepted" && r[1].v === acc && r[2].l === "Last contact" && r[3].l === "Placed now" && +r[3].v === c.placedNow;
    return ok || { r, c: [c.relationship.level, c.accepted, c.sent, c.placedNow] }; });
  await step("S2 the panel lists the needs, the contacts and the latest activity of the client, from the client record, with their counts", async () => {}, async () => {
    const rec = await pg.evaluate(async name => { const a = await window.O01COPY.client({ name }); return a.client ? { needs: a.needs.length, open: a.needs.filter(x => x.open).length, contacts: a.contacts.length, act: (() => {  const u = xs => { const s = new Set(); return (xs || []).filter(x => !s.has(x.id) && s.add(x.id)); }, P = u(a.proposals && a.proposals.rows), t = new Date(), t0 = new Date(t.getFullYear(), t.getMonth(), t.getDate()), dd = v => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(v || "")); return m ? Math.round((new Date(+m[1], +m[2] - 1, +m[3]) - t0) / 864e5) : null; }; return u(a.activity && a.activity.rows).length + new Set(P.map(r => r.need.id + "|" + String(r.at).slice(0, 10))).size + P.filter(r => /^declined|^go$/.test((r.outcome && r.outcome.class) || "")).length + a.needs.filter(x => x.received).length + a.needs.filter(x => !x.open && x.closed).length + a.needs.filter(x => x.open && x.answerDue && dd(x.answerDue) >= 0).length; })() } : { matches: (a.matches || []).length }; }, clicked);
    const r = await pg.evaluate(() => { const s = n => document.querySelector(`aside.o01cls-pn [data-cls-sec="${n}"]`); const f = (n, cl) => { const e = s(n); return e ? { cnt: e.querySelector(".cnt") && e.querySelector(".cnt").innerText.trim(), rows: document.querySelectorAll(`aside.o01cls-pn [data-cls-list="${n}"] .o01cls-row`).length } : null; }; return { needs: f("needs"), contacts: f("contacts"), activity: f("activity") }; });
    if (rec.matches) return { skipped: "two clients of this name", rec };
    const ok = r.needs && r.contacts && r.activity && r.needs.rows === Math.min(4, rec.open) && r.contacts.rows === Math.min(3, rec.contacts) && r.activity.rows === Math.min(3, rec.act) && r.needs.cnt === rec.open + " open" && num(r.contacts.cnt) === rec.contacts && num(r.activity.cnt) === rec.act && rec.open > 0 && rec.contacts > 0 && rec.act > 0;
    return ok || { r, rec }; });
  const longC = L.find(c => c.relationship.level === "none" && c.sent > 0 && c.id !== target.id);
  await step("R5 the four figures of the panel share its width and none is cut, with the long relationship word (No request in 12 months)", async () => { await openByName(longC); }, async () => {
    const r = await pg.evaluate(() => { const p = document.querySelector("aside.o01cls-pn"), P = p.getBoundingClientRect(); return { name: p.querySelector("header .tt b").innerText.trim(), figs: [...p.querySelectorAll(".o01cls-fig")].map(f => { const b = f.getBoundingClientRect(), t = f.querySelector("small"), v = f.querySelector("b"); return { l: t.innerText.trim(), out: b.right > P.right + 1 || b.left < P.left - 1, cutL: t.scrollWidth > t.clientWidth + 1 || t.getBoundingClientRect().right > b.right + 1, cutV: v.scrollWidth > v.clientWidth + 1 || v.getBoundingClientRect().right > b.right + 1 }; }) }; });
    const bad = r.figs.filter(f => f.out || f.cutL || f.cutV);
    return (r.name === longC.name && r.figs.length === 4 && bad.length === 0) || { r, bad }; });
  await openByName(target);
  const brokenWords = () => pg.evaluate(() => { const out = []; document.querySelectorAll("aside.o01cls-pn .o01cls-fig").forEach(f => { const w = document.createTreeWalker(f, NodeFilter.SHOW_TEXT); let n; while ((n = w.nextNode())) { const re = /\S+/g; let m; while ((m = re.exec(n.nodeValue))) { const r = document.createRange(); r.setStart(n, m.index); r.setEnd(n, m.index + m[0].length); const lines = new Set([...r.getClientRects()].filter(q => q.width > 0).map(q => Math.round(q.top))); if (lines.size > 1) out.push(m[0]); } } }); const tops = [...document.querySelectorAll("aside.o01cls-pn .o01cls-fig b")].map(b => Math.round(b.getBoundingClientRect().top)); return { out, tops }; });
  await step("R6 no figure value of the panel breaks inside a word (long and short relationship words) and the four values share one top line", async () => {
    const shortC = L.find(c => c.relationship.level === "top" && c.id !== target.id);
    const wide = L.filter(c => c.relationship.level === "none" && c.sent === 0 && c.lastContact).sort((x, y) => (x.lastContact < y.lastContact ? -1 : 1))[0]; /* long values beside it: "No proposal yet", the oldest last contact */
    const a = await brokenWords(); await openByName(shortC); const b = await brokenWords(); await openByName(longC); const c = await brokenWords(); await openByName(wide); const d = await brokenWords();
    globalThis.__r6 = { a, b, c, d, short: shortC.name, wide: wide.name }; }, async () => {
    const { a, b, c, d } = globalThis.__r6, same = x => x.tops.length === 4 && Math.max(...x.tops) - Math.min(...x.tops) <= 1;
    return (c.out.length === 0 && b.out.length === 0 && a.out.length === 0 && d.out.length === 0 && same(c) && same(b) && same(d)) || globalThis.__r6; });
  await openByName(target);
  if (W >= 1440) await step("R3 fault 7: with the panel open the find box and the five quick filters stay (no More 5), the find box keeps its full words", async () => {}, async () => {
    const r = await pg.evaluate(() => ({ qf: [...document.querySelectorAll('.o01nt-qfs [data-t-menu^="qf:"]')].filter(b => b.getClientRects().length).length, more: [...document.querySelectorAll(".o01nt-qmw")].filter(b => !b.hidden && b.getClientRects().length).length, ph: document.querySelector("[data-t-q]").placeholder, q: document.querySelector("[data-t-q]").closest("label").getBoundingClientRect().width }));
    return (r.qf === 5 && r.more === 0 && r.ph === "Find a client, a sector, a town" && r.q >= 230) || r; });
  const open = (sel) => pg.evaluate(s => { const e = document.querySelector(s); return e ? { go: e.dataset.go, arg: e.dataset.arg } : null; }, sel);
  const hasPage = await pg.evaluate(() => !!(window.SCREENS && window.SCREENS["o01-client"]));
  await step('S2 "Open the page" and the expand button name the client page (o01-client) with client=<name>', async () => {}, async () => {
    const a = await open("aside.o01cls-pn [data-cls-page]"), e = await open("aside.o01cls-pn [data-cls-expand]"), want = "client=" + encodeURIComponent(clicked);
    const same = x => x && x.go === "o01-client" && (x.arg === want || new URLSearchParams(x.arg).get("client") === clicked);
    return (same(a) && same(e)) || { a, e, want }; });
  if (hasPage) {
    await step('S2 "Open the page" goes to the client page: the address names o01-client and the client', async () => { await pg.click("aside.o01cls-pn [data-cls-page]"); }, async () => {
      const q = await pg.evaluate(() => { const u = new URLSearchParams(location.search); return { view: u.get("view"), client: u.get("client") }; });
      return (q.view === "o01-client" && q.client === clicked) || q; });
    await gotoClients("loaded"); await settle().catch(() => {});
    await openByName(target);
    await step("S2 the expand button goes to the same page", async () => { await pg.click("aside.o01cls-pn [data-cls-expand]"); }, async () => {
      const q = await pg.evaluate(() => { const u = new URLSearchParams(location.search); return { view: u.get("view"), client: u.get("client") }; });
      return (q.view === "o01-client" && q.client === clicked) || q; });
    await gotoClients("loaded"); await settle().catch(() => {});
    await openByName(target);
  } else wait('the client page (o01-client) is not registered yet: the address after "Open the page" is not checked, only the link it carries');
  await step("S2 Escape closes the panel and the list is as wide as before", async () => { await pg.keyboard.press("Escape"); }, async () => {
    if (BREAK === "escape") return "forced"; const r = { panel: await cnt("aside.o01cls-pn"), w: await cardW(), w0 }; return (r.panel === 0 && Math.abs(r.w - w0) <= 2) || r; });
  await gotoClients("panel"); await settle().catch(() => {});
  await step("S2 the drawn state opens Northvale Grid beside the list, and its line is scrolled into view and marked", async () => {}, async () => {
    const r = await pg.evaluate(() => { const p = document.querySelector("aside.o01cls-pn"), row = document.querySelector(".o01cls-page [data-t-row].on"), b = row && row.getBoundingClientRect(); return { name: p && p.querySelector("header .tt b").innerText.trim(), seen: !!b && b.top >= 0 && b.bottom <= innerHeight }; }); return (r.name === (BREAK === "panel" ? "x" : "Northvale Grid") && r.seen) || r; });
  await step("R9 with the panel open every column keeps its own width (at most 24 px more), the column the right edge cuts is covered by the mark \"N more columns\", and the + of a need chip is whole when its column is whole", async () => {}, async () => {
    const OWN = { Name: 224, Relationship: 190, "Open needs": 220, "Placed now": 76, Accepted: 112, "Last contact": 164, Owner: 150 };
    const r = await pg.evaluate(own => { const bw = document.querySelector(".o01cls-page .o01bw"), R = bw.getBoundingClientRect(), mc = document.querySelector(".o01cls-page .o01nt-mc:not([hidden])"), M = mc && mc.getBoundingClientRect();
      const hs = [...document.querySelectorAll(".o01cls-page .o01tr.th:not(.grp) > .bc")].filter(c => c.getBoundingClientRect().width > 0 && !c.classList.contains("o01nt-xh")).map(c => { const b = c.getBoundingClientRect(), n = c.innerText.replace(/\s+/g, " ").trim().replace(/ [\u2191\u2193]$/, ""); return { n, w: Math.round(b.width), left: b.left, right: b.right }; }).filter(x => x.n && own[x.n] !== undefined);
      const wide = hs.filter(x => x.w > own[x.n] + 24).map(x => ({ n: x.n, w: x.w, own: own[x.n] })), cut = hs.filter(x => x.right > R.right + 1 && x.left < R.right - 1);
      const uncovered = cut.filter(x => !M || M.right < x.left || M.left > x.right).map(x => x.n);
      const whole = e => { const c = e.closest(".bc").getBoundingClientRect(); return c.right <= R.right + 1; };
      const plus = [...document.querySelectorAll(".o01cls-page [data-t-row] .o01cp.m")].filter(whole).map(e => { const c = e.closest(".bc").getBoundingClientRect(), b = e.getBoundingClientRect(); return b.right <= c.right + 1 && b.left >= c.left - 1; });
      return { wide, cut: cut.map(x => x.n), uncovered, pill: !!mc, plusOk: plus.every(Boolean), n: plus.length, cols: hs.length }; }, OWN);
    return (r.wide.length === 0 && r.uncovered.length === 0 && (r.cut.length === 0 || r.pill) && r.plusOk && (W < 1440 || r.n >= 1) && r.cols >= 2) || r; });
  await step("M3 the panel has the drawn shape: from the bottom of the top bar to the bottom of the window, flush with its right edge, square, a line on its left, no shadow; the list's columns keep their widths", async () => {}, async () => {
    const r = await pg.evaluate(() => { const p = document.querySelector("aside.o01cls-pn"), a = p.getBoundingClientRect(), sc = document.querySelector("#view .scr").getBoundingClientRect(), cs = getComputedStyle(p); return { top: Math.round(a.top), scTop: Math.round(sc.top), bottom: Math.round(a.bottom), right: Math.round(a.right), vw: innerWidth, vh: innerHeight, rad: cs.borderTopLeftRadius, bl: cs.borderLeftWidth, bt: cs.borderTopWidth, sh: cs.boxShadow }; });
    const ws = () => pg.evaluate(() => [...document.querySelectorAll(".o01cls-page .o01tr.th:not(.grp) > .bc")].map(c => Math.round(c.getBoundingClientRect().width)));
    const open1 = await ws(); await pg.keyboard.press("Escape"); await pg.waitForTimeout(300); const closed = await ws();
    if (process.env.SHOTS) { await gotoClients("panel"); await settle().catch(() => {}); await pg.waitForTimeout(600); await pg.screenshot({ path: path.join(process.env.SHOTS, `m3-panel-${W}.png`) }); } else { await gotoClients("panel"); await settle().catch(() => {}); }
    const same = open1.length === closed.length && open1.every((w, i) => Math.abs(w - closed[i]) <= 1);
    return (r.top === r.scTop && r.bottom === r.vh && r.right === r.vw && r.rad === "0px" && r.bl === "1px" && r.bt === "0px" && r.sh === "none" && same) || { r, open1, closed }; });
  const DRAWN = W >= 1440 ? { find: 211, quick: 247, filter: 247, cols: 281, first: 394 } : { find: 211, quick: 212, filter: 247, cols: 247, first: 360 };
  await step(`M1 with the panel open the toolbar has the drawn rows (find ${DRAWN.find}, quick filters ${DRAWN.quick}, Filter ${DRAWN.filter}, Columns ${DRAWN.cols}) and the first line starts at ${DRAWN.first}, each within 4 px; the views stay in the head row, no tab cut`, async () => {}, async () => {
    const r = await pg.evaluate(() => { const T = s => { const e = [...document.querySelectorAll(s)].find(x => x.getClientRects().length); return e ? Math.round(e.getBoundingClientRect().top) : null; };
      const vt = document.querySelector(".o01nt-vt"), cut = [...vt.querySelectorAll("[data-t-view]")].filter(b => b.getClientRects().length && b.getBoundingClientRect().right > vt.getBoundingClientRect().right + 1).length;
      return { find: T("label.o01nt-q"), quick: T('.o01nt-qfs [data-t-menu^="qf:"]'), filter: T('[data-t-menu="filter"]'), cols: T('[data-t-menu="cols"]'), first: T(".o01cls-page [data-t-row]"), views: T(".o01nt-vt"), mh: T(".o01nt-mh"), cut }; });
    const off = Object.keys(DRAWN).filter(k => r[k] == null || Math.abs(r[k] - DRAWN[k]) > 4);
    if (process.env.SHOTS) await pg.screenshot({ path: path.join(process.env.SHOTS, `r11-panel-${W}.png`) });
    return (off.length === 0 && r.views - r.mh < 20 && r.cut === 0) || { r, DRAWN, off }; });
  await step("L1 the panel head as drawn: the client name 16px weight 650, the sub line 12.5px", async () => {}, async () => {
    const r = await pg.evaluate(() => { const b = document.querySelector("aside.o01cls-pn header .tt b"), s = document.querySelector("aside.o01cls-pn header .tt small"), c = getComputedStyle(b), d = getComputedStyle(s); return { size: c.fontSize, weight: c.fontWeight, sub: d.fontSize, cut: b.scrollWidth > b.clientWidth + 1 }; });
    if (process.env.SHOTS) { const c = await pg.evaluate(() => { const r = document.querySelector("aside.o01cls-pn").getBoundingClientRect(); return { x: r.left, y: r.top, width: r.width, height: 170 }; }); await pg.screenshot({ path: path.join(process.env.SHOTS, `r11-head-${W}.png`), clip: c }); }
    return (r.size === "16px" && r.weight === "650" && r.sub === "12.5px" && !r.cut) || r; });
  if (W < 1440) await step("L2 at 1280 the panel is 446 px wide as drawn (1 px either way), flush right", async () => {}, async () => {
    const r = await pg.evaluate(() => { const a = document.querySelector("aside.o01cls-pn").getBoundingClientRect(); return { w: Math.round(a.width), right: Math.round(a.right), vw: innerWidth }; });
    return (Math.abs(r.w - 446) <= 1 && r.right === r.vw) || r; });
  await step("L3 the four figures of the panel share its width in four even parts (1 px either way), none cut", async () => {}, async () => {
    const r = await pg.evaluate(() => [...document.querySelectorAll("aside.o01cls-pn .o01cls-fig")].map(f => { const v = f.querySelector("b"); return { w: Math.round(f.getBoundingClientRect().width), cut: v.scrollWidth > v.clientWidth + 1 }; }));
    const ws = r.map(x => x.w); return (r.length === 4 && Math.max(...ws) - Math.min(...ws) <= 1 && r.every(x => !x.cut)) || r; });
  await step("S2 a second click on the open line closes the panel (a click opens, a click on the same line closes)", async () => {
    const i = await pg.evaluate(() => [...document.querySelectorAll(".o01cls-page [data-t-row]")].findIndex(x => x.classList.contains("on")));
    if (i >= 0) await pg.click(`.o01cls-page [data-t-row] >> nth=${i} >> .who .t`); }, async () => (await cnt("aside.o01cls-pn")) === 0 || "still open");

  await step('the Export button of the top bar opens the export menu: "CSV of this view" says clients, not people', async () => { await pg.click("[data-cls-export]"); await pg.waitForTimeout(200); }, async () => {
    const r = await pg.evaluate(() => { const b = document.querySelector('[data-t-csv="view"]'); return b ? b.innerText.replace(/\s+/g, " ").trim() : null; }); await pg.keyboard.press("Escape");
    return (r && /1,624 clients/.test(r) && !/people/.test(r)) || r; });
  const topExport = () => pg.evaluate(async () => { document.querySelector("[data-cls-export]").click(); await new Promise(r => requestAnimationFrame(() => r())); const p = document.querySelector(".o01nt-card .o01nt-pop"); const a = p ? p.getAnimations().map(x => ({ d: x.effect.getTiming().duration, e: getComputedStyle(p).animationTimingFunction, from: (x.effect.getKeyframes()[0] || {}).transform, o: (x.effect.getKeyframes()[0] || {}).opacity })) : null; const t = p ? p.innerText.replace(/\s+/g, " ").trim() : null; document.querySelector("[data-cls-export]").click(); await new Promise(r => setTimeout(r, 60)); return { a, t }; });
  await step("M1 the Export button of the top bar opens its menu with the move-in of the list's own Export (160 ms, the app's easing, 6 px, from transparent), and with no motion under reduced motion", async () => {}, async () => {
    const on = await topExport(); await pg.emulateMedia({ reducedMotion: "reduce" }); const off = await topExport(); await pg.emulateMedia({ reducedMotion: "no-preference" });
    const ok = on.a && on.a.some(x => x.d === 160 && /cubic-bezier\(0\.2, ?0\.8, ?0\.2, ?1\)/.test(x.e) && /translateY\(-6px\)/.test(x.from || "") && String(x.o) === "0") && off.a && off.a.length === 0;
    return ok || { on: on.a, off: off.a }; });
  await step('M2 on the clients list the export menu speaks of clients, never of people ("CSV of the ticked clients", "Tick clients first", then "1 client" once one is ticked)', async () => {}, async () => {
    const a = await topExport();
    await pg.evaluate(() => document.querySelector(".o01cls-page [data-t-row] [data-t-tick]").click()); await pg.waitForTimeout(400);
    const b2 = await pg.evaluate(async () => { document.querySelector("[data-cls-export]").click(); await new Promise(r => setTimeout(r, 120)); const p = document.querySelector(".o01nt-card .o01nt-pop"); const t = p ? p.innerText.replace(/\s+/g, " ").trim() : null; document.querySelector("[data-cls-export]").click(); return t; });
    await pg.evaluate(() => { const b = document.querySelector("[data-t-untick]"); if (b) b.click(); }); await pg.waitForTimeout(250);
    return (a.t && /CSV of the ticked clients/.test(a.t) && /Tick clients first/.test(a.t) && !/people|person/i.test(a.t) && b2 && /CSV of the ticked clients 1 client/.test(b2) && !/people|person/i.test(b2)) || { a: a.t, b: b2 }; });
  /* the flow of a new need reads and clears the client that was picked: the test notes it at the moment of the move */
  const spy = () => pg.evaluate(() => { const K = window.APP, g = K.go; window.__picks = []; K.go = function (v, ...a) { window.__picks.push([v, window.O01NNPICK ? window.O01NNPICK.client : null]); return g.call(K, v, ...a); }; });
  await step("New need of the top bar opens the flow with no client picked; New need of the panel opens it with the client picked", async () => { await spy(); await pg.click("[data-cls-newneed]"); await pg.waitForTimeout(300); }, async () => {
    const a = await pg.evaluate(() => window.__picks);
    await gotoClients("loaded"); await settle().catch(() => {}); await openByName(target); await spy(); await pg.click("aside.o01cls-pn [data-cls-newneed]"); await pg.waitForTimeout(300);
    const b = await pg.evaluate(() => window.__picks);
    return (a.length === 1 && a[0][0] === "o01-newneed" && a[0][1] === null && b.length === 1 && b[0][0] === "o01-newneed" && b[0][1] === target.name) || { a, b }; });

  await gotoClients("loaded"); await settle().catch(() => {});
  const slide = () => pg.evaluate(() => new Promise(res => { const row = document.querySelectorAll(".o01cls-page [data-t-row]")[3]; row.querySelector(".who .t").click(); requestAnimationFrame(() => { const p = document.querySelector("aside.o01cls-pn"); res(p ? p.getAnimations().map(a => ({ d: a.effect.getTiming().duration, e: getComputedStyle(p).animationTimingFunction })) : null); }); }));
  const closeP = () => pg.evaluate(() => { const b = document.querySelector("[data-cls-close]"); if (b) b.click(); });
  await step("R3 fault 2: the client panel slides in beside the list in about 200 ms with the app's easing", async () => {}, async () => {
    const a = await slide(); return (a && a.some(x => x.d >= 150 && x.d <= 260 && /cubic-bezier\(0\.2, ?0\.8, ?0\.2, ?1\)/.test(x.e))) || a; });
  await closeP();
  await step("R3 fault 2: reduced motion and html.still stop the slide", async () => { await pg.emulateMedia({ reducedMotion: "reduce" }); }, async () => {
    const a = await slide(); await closeP(); await pg.emulateMedia({ reducedMotion: "no-preference" });
    await pg.evaluate(() => document.documentElement.classList.add("still")); const b = await slide(); await closeP(); await pg.evaluate(() => document.documentElement.classList.remove("still"));
    return (a && a.length === 0 && b && b.length === 0) || { a, b }; });
  await step("R3 fault 9: from a page opened with no chrome parameter, Open the page goes to an address with no chrome=0", async () => {
    await pg.goto(APP_BASE + "?view=o01-clients&nostore=1&nopdl=1", { waitUntil: "load" }); await settle().catch(() => {}); await pg.waitForTimeout(500); await openByName(target); await pg.click("aside.o01cls-pn [data-cls-page]"); await pg.waitForTimeout(300); }, async () => {
    const q = await pg.evaluate(() => location.search); return (/view=o01-client\b/.test(q) && !/chrome=0/.test(q)) || q; });

  /* ---------- CRM tile: Sync now ---------- */
  await gotoClients("loaded"); await settle().catch(() => {});
  await step('the CRM tile says when the copy was synced; "Sync now" starts a sync through O01COPY.sync.start("manual")', async () => {
    await pg.evaluate(() => { window.__syncCalls = []; const o = window.O01COPY.sync.start; window.O01COPY.sync.start = k => { window.__syncCalls.push(k); return o.call(window.O01COPY.sync, k); }; });
    await pg.click("[data-cls-sync]"); }, async () => {
    const r = { calls: await pg.evaluate(() => window.__syncCalls), run: await pg.evaluate(async () => (await window.O01COPY.status()).run) };
    await pg.evaluate(() => window.O01COPY.sync.stop()); return (r.calls.length === 1 && r.calls[0] === "manual" && !!r.run) || r; });
  await gotoClients("loaded"); await settle().catch(() => {});
  await step("R3 fault 4: while a sync runs the CRM tile shows a moving sign and a percent that can be read, never cut", async () => { await pg.click("[data-cls-sync]"); await pg.waitForTimeout(500); }, async () => {
    const r = await pg.evaluate(() => { const t = document.querySelector('[data-cls-tile="crm"]'), sm = t.querySelector("small"), sp = t.querySelector(".o01cls-spin"); return { txt: sm.innerText.trim(), cut: sm.scrollWidth > sm.clientWidth + 1, tile: t.scrollWidth > t.clientWidth + 1, anim: sp ? sp.getAnimations().length : -1 }; });
    await pg.emulateMedia({ reducedMotion: "reduce" }); const still = await pg.evaluate(() => { const sp = document.querySelector('[data-cls-tile="crm"] .o01cls-spin'); return sp ? sp.getAnimations().length : -1; }); await pg.emulateMedia({ reducedMotion: "no-preference" });
    await pg.evaluate(() => window.O01COPY.sync.stop());
    return (/\d+%/.test(r.txt) && !r.cut && !r.tile && r.anim >= 1 && still === 0) || { r, still }; });
  await pg.evaluate(() => window.O01COPY.sample.set("synced"));
  if (W >= 1440) { await gotoClients("loaded"); await settle().catch(() => {});
  await step("L3 in sample mode a sync started by Sync now shows a percent that advances (read at 1 s, 9 s and 17 s), then the done state with no percent before 30 s", async () => { await pg.click("[data-cls-sync]"); }, async () => {
    const rd = () => pg.evaluate(() => { const t = document.querySelector('[data-cls-tile="crm"] small'); return t ? t.innerText.trim() : null; }), p = s => { const m = /(\d+)%/.exec(s || ""); return m ? +m[1] : null; };
    await pg.waitForTimeout(1000); const a = await rd(); await pg.waitForTimeout(8000); const b2 = await rd(); await pg.waitForTimeout(8000); const c = await rd();
    let d = null; for (let i = 0; i < 26 && (d === null || /%/.test(d)); i++) { await pg.waitForTimeout(1000); d = await rd(); }
    await pg.evaluate(() => window.O01COPY.sync.stop()); await pg.evaluate(() => window.O01COPY.sample.set("synced"));
    const ok = p(a) !== null && p(b2) !== null && p(b2) > p(a) && (p(c) === null || p(c) > p(b2)) && d && !/%/.test(d) && !/Importing/.test(d);
    return ok || { a, b: b2, c, d }; }); }

  /* ---------- S4: before the first import ---------- */
  await gotoClients("empty"); await pg.waitForTimeout(500);
  await step('S4 before the first import: "No client yet", a button "Start the import", the tiles at 0 and the count at 0', async () => {}, async () => {
    const r = { empty: await tx(".o01cls-empty b"), btn: await cnt(".o01cls-empty [data-cls-import]"), total: await tx('[data-cls-tile="total"] b'), placed: await tx('[data-cls-tile="placed"] b'), count: await tx("[data-t-count]"), rows: await cnt("[data-t-row]") };
    return (r.empty === "No client yet" && r.btn === 1 && r.total === "0" && r.placed === "0" && (r.count === "0" || r.count === "") && r.rows === 0) || r; });
  await step("S4 the button starts the first import and the screen leaves the empty state", async () => { await pg.click(".o01cls-empty [data-cls-import]"); await pg.waitForTimeout(500); }, async () => {
    const st = await pg.evaluate(async () => (await window.O01COPY.status()).run); await pg.evaluate(() => window.O01COPY.sync.stop()); return !!st || "no run"; });
  await pg.evaluate(() => window.O01COPY.sample.set("synced"));

  await step("S4 the copy itself empty (no import has run: the data layer answers empty) draws the same empty state", async () => {
    await pg.goto(URLQ("o01-home"), { waitUntil: "load" }); await pg.waitForTimeout(700); await pg.evaluate(() => { window.O01COPY.sample.set("empty"); window.APP.go("o01-clients"); }); await pg.waitForTimeout(700); }, async () => {
    const r = { empty: await tx(".o01cls-empty b"), btn: await cnt(".o01cls-empty [data-cls-import]"), rows: await cnt("[data-t-row]"), total: await tx('[data-cls-tile="total"] b') };
    await pg.evaluate(() => window.O01COPY.sample.set("synced")); return (r.empty === "No client yet" && r.btn === 1 && r.rows === 0 && r.total === "0") || r; });
  await step("the copy does not answer: the screen says so with a Try again, never an empty list that looks real", async () => {
    await pg.goto(URLQ("o01-home"), { waitUntil: "load" }); await pg.waitForTimeout(700); await pg.evaluate(() => { const o = window.O01COPY.clients; window.O01COPY.clients = () => Promise.resolve({ available: false, reason: "The copy could not be reached" }); window.__oc = o; window.APP.go("o01-clients"); }); await pg.waitForTimeout(700); }, async () => {
    const r = { off: await tx("[data-cls-off] b"), retry: await cnt("[data-cls-retry]") }; await pg.evaluate(() => { window.O01COPY.clients = window.__oc; }); await pg.click("[data-cls-retry]"); await pg.waitForTimeout(800);
    const back = await cnt("[data-t-row]"); return (r.off === "The copy did not answer" && r.retry === 1 && back > 0) || { r, back }; });

  /* ---------- R4: client logos, with the routes answered by the test from the keys of copy-shapes.json ---------- */
  {
    const keep = pg, PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");
    const L2 = L.map((c, i) => ({ ...c, logo: null })); L2[0] = { ...L2[0], domain: "app-invented-one.org", logo: true }; L2[1] = { ...L2[1], domain: "app-invented-two.org", logo: false }; L2[3] = { ...L2[3], domain: "app-invented-broken.org", logo: true };
    const logoPage = async unknown => {
      const p = await newPage(W, H), calls = { start: 0, icons: [] }; if (OLD) await p.route("**/screen-clients.js*", r => r.fulfill({ body: fs.readFileSync(OLD), contentType: "text/javascript" }));
      await p.addInitScript(() => { window.APP_ICON_TEST = true; });
      const js = (r, o) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(o) });
      await p.route("**/api/v3/icon**", r => { const u = r.request().url(); calls.icons.push(u); u.includes("broken") ? r.fulfill({ status: 404, body: "" }) : r.fulfill({ status: 200, contentType: "image/png", body: PNG }); });
      await p.route("**/api/v3/copy/logos", r => { calls.start++; js(r, { mode: "real", available: true, started: true, reason: null, running: true, total: unknown, asked: 0 }); });
      await p.route("**/api/v3/copy/clients", r => { const b = JSON.parse(r.request().postData() || "{}"), off = +b.offset || 0, lim = +b.limit || 50; js(r, { mode: "real", available: true, total: L2.length, offset: off, limit: lim, clients: L2.slice(off, off + lim) }); });
      await p.route(u => new URL(u).pathname === "/api/v3/copy", r => js(r, { mode: "real", available: true, crm: "wired", syncedAt: new Date(Date.now() - 7200000).toISOString(), run: null, lastFailed: null, counts: {}, logos: { withDomain: 15 + unknown, found: 12, none: 3, unknown, noDomain: 624 } }));
      await p.route("**/api/v3/copy/client?**", r => js(r, { mode: "real", available: false, reason: "not in this test" }));
      await p.goto(URLQ("o01-home"), { waitUntil: "load" }); await p.waitForTimeout(700);
      await p.evaluate(() => { window.O01COPY = window.O01COPYMAKE({ mode: "real" }); window.APP.go("o01-clients"); }); await p.waitForFunction(() => document.querySelector(".o01cls-page [data-t-row]"), null, { timeout: 8000 }).catch(() => {}); await p.waitForTimeout(900);
      return { p, calls };
    };
    const showRow = async c => { await pg.fill("[data-t-q]", c.name); await pg.waitForTimeout(250); };
    let { p: lp, calls } = await logoPage(5); pg = lp;
    await step("R4 a line with logo true draws the picture of the app's icon route for that line's domain; false and null keep the letter mark", async () => { await showRow(L2[0]); }, async () => {
      const g = async c => { await showRow(c); return pg.evaluate(id => { const t = document.querySelector(`[data-t-row="${id}"] .who .tile`), i = t && t.querySelector("img"); return t ? { letter: t.classList.contains("letter"), img: i ? { src: i.getAttribute("src"), ok: i.complete && i.naturalWidth > 0 } : null } : null; }, c.id); };
      const a = await g(L2[0]), f = await g(L2[1]), n = await g(L2[2]);
      return (a && a.img && a.img.src === "/api/v3/icon?domain=app-invented-one.org" && a.img.ok && f && f.letter && !f.img && n && n.letter && !n.img) || { a, f, n }; });
    await step("R4 a logo that fails to load falls back to the letter mark, no broken picture", async () => { await showRow(L2[3]); }, async () => {
      const r = await pg.evaluate(id => { const t = document.querySelector(`[data-t-row="${id}"] .who .tile`); return t ? { letter: t.classList.contains("letter") && t.textContent.trim().length === 1, img: t.querySelectorAll("img").length } : null; }, L2[3].id);
      return (r && r.letter && r.img === 0 && calls.icons.some(u => u.includes("app-invented-broken.org"))) || { r, icons: calls.icons.length }; });
    await step("R4 the panel head shows the same mark as its line", async () => { await showRow(L2[0]); await pg.click(`[data-t-row="${L2[0].id}"] .who .t`); await pg.waitForTimeout(500); }, async () => {
      const r = await pg.evaluate(() => { const i = document.querySelector("aside.o01cls-pn header .tile img"); return i && { src: i.getAttribute("src"), ok: i.complete && i.naturalWidth > 0 }; }); return (r && r.src === "/api/v3/icon?domain=app-invented-one.org" && r.ok) || r; });
    if (CAPS) { await pg.click("[data-cls-close]").catch(() => {}); await pg.waitForTimeout(400); await pg.screenshot({ path: path.join(CAPS, `r4-counts-${W}.png`), clip: { x: 220, y: 60, width: Math.min(1220, W - 220), height: 110 } }); await pg.click(`[data-t-row="${L2[0].id}"] .who .t`).catch(() => {}); await pg.waitForTimeout(400); }
    await step("R4 the counts give found, none and still to read as the status says, and they add up to the clients with a domain (read 7: in the CRM tile's tip, no longer a line of the tile)", async () => {}, async () => {
      const t = await pg.evaluate(() => { const e = document.querySelector("[data-cls-logos]"); return e ? e.getAttribute("data-tip") || "" : "(missing: [data-cls-logos])"; }), m = /(\d[\d,]*) found, (\d[\d,]*) none, (\d[\d,]*) to read/.exec(t), v = m ? m.slice(1).map(num) : [];
      return (v.length === 3 && v[0] === 12 && v[1] === 3 && v[2] === 5 && v[0] + v[1] + v[2] === 20) || { t, v }; });
    if (CAPS) await pg.screenshot({ path: path.join(CAPS, `r4-logos-${W}.png`) });
    await step("R4 the reading starts once when some logos are still to read, and once more at the next opening of the page (not at each redraw)", async () => {}, async () => {
      const a = calls.start; await pg.evaluate(() => { window.APP.go("o01-home"); }); await pg.waitForTimeout(500); await pg.evaluate(() => { window.APP.go("o01-clients"); }); await pg.waitForTimeout(1200); await pg.click("[data-t-view=\"open\"]").catch(() => {}); await pg.waitForTimeout(300);
      return (a === 1 && calls.start === 2) || { first: a, second: calls.start }; });
    say(info.outside.length === 0, "R4 no request leaves for any host but the app (logos, counts, start)", info.outside.slice(0, 3));
    await pg.close(); ({ p: lp, calls } = await logoPage(0)); pg = lp;
    await step("R4 no reading starts when none is left to read", async () => {}, async () => calls.start === 0 || calls.start);
    await pg.close(); pg = keep;
    await step("R4 in sample mode no reading starts, no icon is asked, no counts line shows (the invented clients keep their letters)", async () => {
      await pg.goto(URLQ("o01-home"), { waitUntil: "load" }); await pg.waitForTimeout(700); await pg.evaluate(() => { window.__lg = []; const f = window.fetch; window.fetch = (u, o) => { window.__lg.push(String(u)); return f(u, o); }; window.APP.go("o01-clients"); }); await pg.waitForTimeout(1200); }, async () => {
      const r = await pg.evaluate(() => ({ calls: window.__lg.filter(u => /copy\/logos|\/icon\?/.test(u)).length, imgs: document.querySelectorAll(".o01cls-page [data-t-row] .who .tile img").length, line: !!document.querySelector("[data-cls-logos]") })); return (r.calls === 0 && r.imgs === 0 && !r.line) || r; });
  }

  /* L2 lives in the shared table: the same edge click sorts on the People page, and a drag there still sizes */
  if (W >= 1440) await step("L2 on the People page too: a click in the right 8 px of a sortable header sorts by it, a drag of 20 px there sizes it and does not sort", async () => {
    await pg.goto(URLQ("o01-people"), { waitUntil: "load" }); await pg.waitForSelector(".o01nt-card .o01tr.th:not(.grp) [data-t-sort]", { timeout: WAITMS }); await pg.waitForTimeout(800); }, async () => {
    const cols = await pg.evaluate(() => [...document.querySelectorAll(".o01nt-card .o01tr.th:not(.grp) [data-t-sort]")].map(b => b.dataset.tSort).filter(k => k !== "name"));
    const col = cols[0];
    const at = () => pg.evaluate(c => { const cell = document.querySelector(`.o01nt-card .o01tr.th:not(.grp) [data-t-sort="${c}"]`).closest(".bc"), r = cell.getBoundingClientRect(), x = r.right - 3, y = r.top + r.height / 2, e = document.elementFromPoint(x, y); return { x, y, w: Math.round(r.width), edge: !!(e && e.matches("[data-t-rz]")) }; }, col);
    const on = () => pg.evaluate(c => { const b = document.querySelector(`.o01nt-card .o01tr.th:not(.grp) [data-t-sort="${c}"]`); return b.classList.contains("on") ? (b.querySelector("[data-lucide]") || {}).getAttribute?.("data-lucide") || "on" : "off"; }, col);
    const a = await at(), s0 = await on(); await pg.mouse.click(a.x, a.y); await pg.waitForTimeout(350); const s1 = await on();
    const b2 = await at(); await pg.mouse.move(b2.x, b2.y); await pg.mouse.down(); await pg.mouse.move(b2.x + 10, b2.y, { steps: 3 }); await pg.mouse.move(b2.x + 20, b2.y, { steps: 3 }); await pg.mouse.up(); await pg.waitForTimeout(350); const c = await at(), s2 = await on();
    return (a.edge && s0 === "off" && s1 !== "off" && Math.abs(c.w - b2.w - 20) <= 2 && s2 === s1) || { col, a, s0, s1, b: b2.w, c: c.w, s2 }; });

  /* ---------- pictures ---------- */
  if (CAPS) for (const [i, st] of [[1, "loaded"], [2, "panel"], [3, "find"], [4, "empty"]]) { await gotoClients(st); await settle().catch(() => {}); await pg.waitForTimeout(900); await pg.screenshot({ path: path.join(CAPS, `built-${W}-S${i}.png`) }); }

  /* ---------- speed ---------- */
  if (!process.env.NOSPEED) {
  await pg.goto(URLQ("o01-home"), { waitUntil: "load" }); await pg.waitForTimeout(900);
  await speed("first lines (the view opens, the first line is drawn)", 500, () => pg.evaluate(() => new Promise(res => { const t0 = performance.now(), mo = new MutationObserver(() => { if (document.querySelector("#view .o01cls-page [data-t-row]")) { mo.disconnect(); res(performance.now() - t0); } }); mo.observe(document.getElementById("view"), { childList: true, subtree: true }); window.APP.go("o01-clients"); setTimeout(() => { mo.disconnect(); res(99999); }, 8000); })));
  await settle().catch(() => {}); await pg.waitForTimeout(600);
  await speed("a key shows (the slowest of six keys: the lines are filtered and drawn, next frame)", 100, () => pg.evaluate(async () => { const q = document.querySelector("[data-t-q]"); let worst = 0; for (const v of ["g", "gr", "gri", "grid", "grid l", "grid li"]) { const t0 = performance.now(); q.value = v; q.dispatchEvent(new Event("input", { bubbles: true })); await new Promise(r => requestAnimationFrame(() => r())); worst = Math.max(worst, performance.now() - t0); await new Promise(r => setTimeout(r, 40)); } q.value = ""; q.dispatchEvent(new Event("input", { bubbles: true })); return worst; }));
  await speed("a view switch (the slowest of five, next frame)", 150, () => pg.evaluate(async () => { let worst = 0; for (const v of ["open", "cold", "placed", "mine", "all"]) { const t0 = performance.now(); document.querySelector(`[data-t-view="${v}"]`).click(); await new Promise(r => requestAnimationFrame(() => r())); worst = Math.max(worst, performance.now() - t0); await new Promise(r => setTimeout(r, 60)); } return worst; }));
  await speed("no frame over 50 ms while scrolling the 1,624 lines (the longest frame)", 50, () => pg.evaluate(async () => { const sc = (() => { const bw = document.querySelector(".o01cls-page .o01bw"); if (bw && bw.scrollHeight > bw.clientHeight + 10) return bw;  const t = document.querySelector("[data-t-card]"); for (let e = t && t.parentElement; e; e = e.parentElement) { const o = getComputedStyle(e).overflowY; if ((o === "auto" || o === "scroll") && e.clientHeight) return e; } return document.scrollingElement; })(); sc.scrollTop = 0; await new Promise(r => setTimeout(r, 300)); let prev = performance.now(), worst = 0, y = 0; const max = sc.scrollHeight - sc.clientHeight; const step = Math.max(300, Math.round(max / 160)); return await new Promise(res => { const f = t => { worst = Math.max(worst, t - prev); prev = t; y += step; sc.scrollTop = y; if (y < max) requestAnimationFrame(f); else { sc.scrollTop = 0; res(worst); } }; requestAnimationFrame(t => { prev = t; requestAnimationFrame(f); }); }); }));
  }
  say(info.errs.length === 0, "0 page errors at " + size, info.errs.slice(0, 3)); info.errs.length = 0;
  say(info.outside.length === 0, "no request left localhost at " + size, info.outside.slice(0, 3));
  } catch (e) { say(false, "the run stopped at this size", String(e).slice(0, 240)); }
  await pg.close();
}
await b.close(); clearTimeout(kill);
console.log(`RESULT: ${n - bad} of ${n} steps OK, ${bad} BAD, ${waits} WAIT (named, not passes), load ${load()}`);
process.exit(bad ? 1 : 0);
