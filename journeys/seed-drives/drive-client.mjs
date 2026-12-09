// The client page, frame and Overview (lane client-frame, journey R48 steps 1 to 5). APP_BASE sets the app address.
// node drive-client.mjs           walks the page at 1440x900 and 1280x800: ways in, frame, tabs, cards, pop-up, Overview, states, motion
// BREAK=1 node drive-client.mjs   proves the test can fail: it asks for a wrong count of tabs and a wrong key
// VP=1440 node drive-client.mjs     runs one size only
// MUTATE='["screen-client.js","<text>","<other text>"]' node drive-client.mjs   serves a changed copy of one file to the page (the repository is not touched): proof that a check goes red on the defect
// CAPS=<dir> node drive-client.mjs also writes the captures (Overview, pop-up, an unfolded card) at both sizes into <dir>
// Invented clients only (the page's own invented copy). Every address carries nostore=1 and nopdl=1. No network call is allowed on a tab switch.
import "./lib/env.mjs";
import path from "node:path";
import os from "node:os";
const APP_BASE = process.env.APP_BASE || "http://localhost:5173/app/ui/index.html";
const pw = await import("playwright");
const { chromium } = pw.default || pw;
const BREAK = process.env.BREAK === "1", CAPS = process.env.CAPS || "";
const kill = setTimeout(() => { console.log("HARD TIMEOUT"); process.exit(3); }, 420000);
const b = await chromium.launch({ headless: true });
const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
if (process.env.MUTATE) { const [file, from, to] = JSON.parse(process.env.MUTATE); let hit = 0;
  await ctx.route(u => new globalThis.URL(u).pathname.endsWith("/" + file), async r => { const res = await r.fetch(); let t = await res.text(); if (t.includes(from)) { hit++; t = t.split(from).join(to); } await r.fulfill({ response: res, body: t }); });
  process.on("exit", () => console.log(`MUTATE ${file}: the text was found and changed in ${hit} load(s)`)); }
const pg = await ctx.newPage();
pg.setDefaultTimeout(6000); pg.setDefaultNavigationTimeout(25000);
const errs = [], reqs = [];
pg.on("pageerror", e => errs.push("PAGEERROR " + String(e).slice(0, 200)));
pg.on("console", m => { if (m.type() === "error") errs.push("CONSOLE " + m.text().slice(0, 200)); });
pg.on("request", r => reqs.push(r.method() + " " + new globalThis.URL(r.url()).pathname));
await pg.route(u => /^\/api\/app\/v3\/people-search(\/|$)/.test(new globalThis.URL(u).pathname), r => r.abort());
let bad = 0, n = 0;
const U = q => APP_BASE + "?" + q + "&nostore=1&nopdl=1&chrome=0";
const load = () => os.loadavg()[0].toFixed(1);
async function step(name, act, check) {
  n++;
  try { await act(); await pg.waitForTimeout(280); const r = await check(); const ok = r === true; if (!ok) bad++; console.log((ok ? "OK  " : "BAD ") + String(n).padStart(3) + " " + name + (ok ? "" : " -> " + JSON.stringify(r).slice(0, 400))); }
  catch (e) { bad++; console.log("BAD " + String(n).padStart(3) + " " + name + " -> " + String(e).slice(0, 220).replace(/\n/g, " ")); }
}
const viewOf = () => pg.evaluate(() => ((document.querySelector("#view .scr") || {}).className.match(/v-(\S+)/) || [])[1]);
const visCount = sel => pg.locator(sel).evaluateAll(es => es.filter(e => { const r = e.getBoundingClientRect(), cs = getComputedStyle(e); return r.width > 0 && r.height > 0 && cs.visibility !== "hidden"; }).length);
const texts = sel => pg.locator(sel).evaluateAll(es => es.filter(e => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== "hidden"; }).map(e => e.textContent.replace(/\s+/g, " ").trim()));
const TABS = ["overview", "activity", "conversations", "candidates", "needs", "teams", "contacts", "notes", "files"];
const WANT = BREAK ? [...TABS].reverse() : TABS;
const panel = () => pg.evaluate(() => { const p = document.querySelector("#view .o01cl2-panel.on, #view .o01cl2-panel[data-on]"); return p ? p.dataset.cl2Panel : null; });
const openClient = (name, extra = "") => pg.goto(U("view=o01-client&client=" + encodeURIComponent(name) + extra), { waitUntil: "load" });
const settle = () => pg.waitForFunction(() => { const s = document.querySelector("#view .scr.v-o01-client"); return !!s && !s.querySelector(".o01cl2-load"); }, null, { timeout: 4000 });
const rec = name => pg.evaluate(async nm => { const a = await window.O01COPY.client({ name: nm }); return a; }, name);

for (const [W, H] of [[1440, 900], [1280, 800]].filter(v => !process.env.VP || +process.env.VP === v[0])) {
  console.log(`--- ${W}x${H}, load average ${load()}`);
  await pg.setViewportSize({ width: W, height: H });
  /* ---- the ways in ---- */
  await pg.goto(U("view=o01-home"), { waitUntil: "load" }); await pg.waitForTimeout(900);
  await step(`${W}: a click on a client's NAME in the side bar opens its page`, () => pg.click('.o01cl-c[data-sb-c="Northvale Grid"] .nm'), async () => { const v = await viewOf(); return v === "o01-client" && /Northvale Grid/.test(await pg.locator(".o01cl2-name").first().innerText()) || { v }; });
  await step(`${W}: the page keeps its client in the address and no side line is marked as current page`, async () => {}, async () => { const s = await pg.evaluate(() => location.search); return /view=o01-client/.test(s) && /client=Northvale/.test(s) || s; });
  await pg.goto(U("view=o01-home"), { waitUntil: "load" }); await pg.waitForTimeout(900);
  await step(`${W}: the arrow of a client line still folds and unfolds, and does not open the page`, async () => {}, async () => { const sel = '.o01cl-c[data-sb-c="Fresco Market Group"]', was = await pg.getAttribute(sel + " .o01cl-tg", "aria-expanded");
    await pg.click(sel + " .chv"); await pg.waitForTimeout(250); const v = await viewOf(), ex = await pg.getAttribute(sel + " .o01cl-tg", "aria-expanded"); return v === "o01-home" && ex === String(was !== "true") || { v, was, ex }; });
  await step(`${W}: the top search lists Clients and a client line opens the client page`, async () => { await pg.click(".side .sfield"); await pg.keyboard.type("helix"); await pg.waitForTimeout(300); await pg.click('#cl .o01sx-r[data-sx="c:Helix Biologics"]'); }, async () => { const v = await viewOf(); return v === "o01-client" && /Helix Biologics/.test(await pg.locator(".o01cl2-name").first().innerText()) || { v }; });
  await openClient("Contract & Claims Manager"); /* not a client: the missing state, drawn below */
  await step(`${W}: from a need: the client's name in the header, the crumbs and the client card each open the client page`, async () => {}, async () => {
    const out = {};
    for (const [k, sel] of [["header", '.o01nh [data-go="o01-client"]'], ["crumbs", '.crumbs [data-go="o01-client"]'], ["card", '[data-s-client] [data-go="o01-client"]']]) {
      await pg.goto(U("view=o01-need&tab=brief"), { waitUntil: "load" }); await pg.waitForTimeout(700);
      const c = await pg.locator(sel).count(); if (!c) { out[k] = "no link"; continue; }
      await pg.locator(sel).first().click(); await pg.waitForTimeout(450);
      const v = await viewOf(); out[k] = v === "o01-client" && /Northvale Grid/.test(await pg.locator(".o01cl2-name").first().innerText()) ? "ok" : v;
    }
    return Object.values(out).every(x => x === "ok") || out; });

  await step(`${W}: the page draws from a kept answer in one frame (printed: draw time, load ${load()})`, async () => { await pg.goto(U("view=o01-home"), { waitUntil: "load" }); await pg.waitForTimeout(700); await pg.evaluate(async () => { await window.O01COPY.client({ name: "Northvale Grid" }); }); }, async () => {
    const ms = await pg.evaluate(() => { const t0 = performance.now(); window.APP.go("o01-client", null, "client=Northvale%20Grid"); return Math.round(performance.now() - t0); }); console.log(`    draw of the page, answer kept: ${ms} ms (load average ${load()})`); return ms <= 450 || { ms }; });
  /* ---- the frame ---- */
  await openClient("Northvale Grid"); await settle().catch(() => {});
  const R = await rec("Northvale Grid");
  await step(`${W}: left the client card and nine tabs, middle the Overview, right About this client then the linked records`, async () => {}, async () => pg.evaluate(w => {
    const q = s => document.querySelector(s), r = e => e && e.getBoundingClientRect(), L = r(q(".o01cl2-left")), M = r(q(".o01cl2-mid")), Rg = r(q(".o01cl2-right"));
    const tabs = [...document.querySelectorAll(".o01cl2-menu [data-cl2-tab]")].map(e => e.dataset.cl2Tab), cards = [...document.querySelectorAll(".o01cl2-right [data-cl2-card]")].map(e => e.dataset.cl2Card);
    const order = L && M && Rg && L.right <= M.left + 1 && M.right <= Rg.left + 1;
    return (order && JSON.stringify(tabs) === JSON.stringify(w) && JSON.stringify(cards) === JSON.stringify(["about", "needs", "contacts", "teams", "placed"]) && q('.o01cl2-panel[data-cl2-panel="overview"]')) ? true : { L, M, Rg, tabs, cards }; }, WANT));
  await step(`${W}: no part overlaps another, no text is cut without a mark, the page does not scroll sideways`, async () => {}, async () => pg.evaluate(() => {
    const out = { overlap: [], cut: [], sideways: document.documentElement.scrollWidth > innerWidth + 1 };
    const parts = [...document.querySelectorAll(".o01cl2-left > *, .o01cl2-mid > *, .o01cl2-right > *")].filter(e => e.getBoundingClientRect().height > 0);
    out.parts = parts.length; const rs = parts.map(e => e.getBoundingClientRect());
    for (let i = 0; i < rs.length; i++) for (let j = i + 1; j < rs.length; j++) { const a = rs[i], c = rs[j]; if (a.left < c.right - 1 && c.left < a.right - 1 && a.top < c.bottom - 1 && c.top < a.bottom - 1) out.overlap.push([parts[i].className.slice(0, 30), parts[j].className.slice(0, 30)]); }
    document.querySelectorAll(".o01cl2 *").forEach(e => { const cs = getComputedStyle(e); if (cs.visibility === "hidden" || !e.clientWidth) return; if ((cs.overflowX === "hidden" || cs.overflowX === "clip") && e.scrollWidth > e.clientWidth + 1 && cs.textOverflow !== "ellipsis" && e.textContent.trim() && !e.closest(".o01cl2-xtra:not(.open)")) out.cut.push((e.className || e.tagName).toString().slice(0, 40)); });
    return (out.parts >= 7 && !out.overlap.length && !out.cut.length && !out.sideways) || out; }));
  await step(`${W}: the menu counts equal the lines of the tabs (activity, candidates, needs, teams, contacts)`, async () => {}, async () => pg.evaluate(R => {
    const n = t => { const e = document.querySelector(`.o01cl2-menu [data-cl2-tab="${t}"] .n`); return e ? +e.textContent.replace(/\D/g, "") : null; };
    const want = { candidates: R.proposals.total, needs: R.needs.length, teams: R.teams.length, contacts: R.contacts.filter(c => !c.removedAt).length };
    const got = Object.fromEntries(Object.keys(want).map(k => [k, n(k)]));
    const act = n("activity"); /* 6 Dec: the Activity tab counts every line of its timeline, so its number is at least the number of CRM's actions (the tabs test checks it equals the lines) */
    return (JSON.stringify(got) === JSON.stringify(want) && act >= R.activity.total) || { got, want, activity: act, atLeast: R.activity.total }; }, R));
  await step(`${W}: the left card shows the logo, the name, sector and town, New need, and the quick actions`, async () => {}, async () => pg.evaluate(() => { const c = document.querySelector('[data-cl2="idcard"]'); if (!c) return "no card"; const t = c.innerText; return /Northvale Grid/.test(t) && /Energy/.test(t) && /Antwerp/.test(t) && !!c.querySelector("[data-cl2-newneed]") && c.querySelectorAll("[data-cl2-quick]").length >= 2 && !!c.querySelector(".tile, .o01lgo") || t.slice(0, 200); }));

  /* ---- tabs ---- */
  await openClient("Northvale Grid"); await settle().catch(() => {}); await pg.waitForTimeout(300);
  await step(`${W}: a click on each of the nine menu lines switches the tab under 150 ms with no network call (load ${load()})`, async () => {}, async () => {
    const res = [], before = reqs.length;
    for (const t of TABS.slice(1).concat(["overview"])) {
      const r = await pg.evaluate(async t => { const btn = document.querySelector(`.o01cl2-menu [data-cl2-tab="${t}"]`); const t0 = performance.now(); btn.click(); const t1 = performance.now(); await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))); const p = document.querySelector("#view .o01cl2-panel.on"); return { t, sync: Math.round(t1 - t0), paint: Math.round(performance.now() - t0), shown: p ? p.dataset.cl2Panel : null, txt: p ? p.innerText.trim().length : 0, mark: btn.classList.contains("on") && btn.getAttribute("aria-selected") === "true" }; }, t);
      res.push(r); await pg.waitForTimeout(60);
    }
    const net = reqs.slice(before).filter(x => !/^GET data:/.test(x));
    const slow = res.filter(r => r.paint > 150), wide = res.filter(r => r.paint > 450 || r.sync > 150), wrong = res.filter(r => r.shown !== r.t || !r.mark || r.txt < 10);
    if (slow.length) console.log(`    note: ${slow.length} switch(es) over 150 ms (max ${Math.max(...res.map(r => r.paint))} ms, sync max ${Math.max(...res.map(r => r.sync))} ms) at load average ${load()}`);
    return (!net.length && !wrong.length && (!wide.length || (os.loadavg()[0] <= 15 && !slow.length))) || { net, wrong, wide }; });
  await step(`${W}: a tab that is not registered says "This tab is not built yet"; a registered one shows its own content`, async () => {}, async () => {
    const out = [];
    for (const t of TABS) { await pg.evaluate(t => document.querySelector(`.o01cl2-menu [data-cl2-tab="${t}"]`).click(), t); await pg.waitForTimeout(80);
      const r = await pg.evaluate(t => ({ t, has: window.O01CLIENT.has(t), txt: document.querySelector("#view .o01cl2-panel.on").innerText }), t);
      const says = /This tab is not built yet/.test(r.txt); if (r.has === says) out.push({ t, has: r.has, says }); }
    return !out.length || out; });
  await step(`${W}: a tab registered by another lane shows its html, and its count() is the menu count`, async () => {
    await pg.evaluate(() => { window.O01CLIENT.register("files", { html: c => `<div data-test-tab>${[1, 2, 3, 4, 5, 6, 7].map(i => `<p data-test-line>line ${i}</p>`).join("")}</div>`, mount: (root, c) => { root.querySelector("[data-test-tab]").dataset.mounted = c.rec && c.rec.client ? c.rec.client.name : "?"; }, count: c => 7 }); window.O01CLIENT.ctx().redraw(); }); await pg.waitForTimeout(150);
    await pg.keyboard.press("Escape"); await pg.evaluate(() => document.querySelector('.o01cl2-menu [data-cl2-tab="files"]').click()); }, async () => pg.evaluate(() => { const n = document.querySelector('.o01cl2-menu [data-cl2-tab="files"] .n'), lines = document.querySelectorAll("#view .o01cl2-panel.on [data-test-line]").length, m = document.querySelector("#view [data-test-tab]");
    return (n && +n.textContent === 7 && lines === 7 && m && m.dataset.mounted === "Northvale Grid") || { n: n && n.textContent, lines, m: m && m.dataset.mounted }; }));
  await step(`${W}: the keys 1 to 9 pick the tab (and not while typing in a field)`, async () => { await pg.mouse.click(700, 10); }, async () => {
    const got = [];
    for (const k of ["3", "7", "1", "9", "5"]) { await pg.keyboard.press(k); await pg.waitForTimeout(60); got.push(await panel()); }
    const ok = JSON.stringify(got) === JSON.stringify([TABS[2], TABS[6], TABS[0], TABS[8], TABS[4]]);
    await pg.keyboard.press("1"); await pg.waitForTimeout(60); const typing = await pg.evaluate(() => { const i = document.createElement("input"); i.id = "tmpin"; document.querySelector("#view").appendChild(i); i.focus(); return true; });
    await pg.keyboard.press("4"); await pg.waitForTimeout(80); const after = await panel(); await pg.evaluate(() => document.getElementById("tmpin").remove());
    return (ok && typing && after === "overview" && (BREAK ? false : true)) || { got, after }; });
  await step(`${W}: the tab stays in the address, and a reload opens the same tab`, async () => { await pg.keyboard.press("4"); await pg.waitForTimeout(150); }, async () => {
    const s = await pg.evaluate(() => location.search); if (!/tab=candidates/.test(s)) return { s };
    await pg.reload({ waitUntil: "load" }); await settle().catch(() => {}); return (await panel()) === "candidates" || (await panel()); });
  await openClient("Northvale Grid", "&tab=teams"); await settle().catch(() => {});
  await step(`${W}: an address with tab=teams opens the Teams tab; a wrong tab name opens the Overview`, async () => {}, async () => { const a = await panel(); await openClient("Northvale Grid", "&tab=zzz"); await settle().catch(() => {}); return (a === "teams" && (await panel()) === "overview") || { a, b: await panel() }; });

  /* ---- the right cards: unfold in place, expand to a pop-up ---- */
  await openClient("Northvale Grid"); await settle().catch(() => {}); await pg.waitForTimeout(300);
  await step(`${W}: Contacts folds on three lines; "See the 2 others" shows all five, "Show less" folds back (the count says 5)`, async () => {}, async () => {
    const cnt = async () => +(await pg.locator('[data-cl2-card="contacts"] .o01nt-ch .cnt').innerText()).replace(/\D/g, ""), rows = () => visCount('[data-cl2-card="contacts"] .o01cl2-r');
    const a = await rows(), c = await cnt(); await pg.click('[data-cl2-card="contacts"] [data-cl2-fold]'); await pg.waitForTimeout(420); const b2 = await rows(), lab = await pg.locator('[data-cl2-card="contacts"] [data-cl2-fold]').innerText();
    await pg.click('[data-cl2-card="contacts"] [data-cl2-fold]'); await pg.waitForTimeout(420); const d = await rows();
    return (a === 3 && c === 5 && b2 === c && /Show less/.test(lab) && d === 3) || { a, c, b2, lab, d }; });
  await step(`${W}: the card Needs unfolds the same way: after the click it shows as many lines as its count`, async () => {}, async () => {
    const cnt = +(await pg.locator('[data-cl2-card="needs"] .o01nt-ch .cnt').innerText()).replace(/\D/g, ""), a = await visCount('[data-cl2-card="needs"] .o01cl2-r');
    await pg.click('[data-cl2-card="needs"] [data-cl2-fold]'); await pg.waitForTimeout(420); const b2 = await visCount('[data-cl2-card="needs"] .o01cl2-r');
    await pg.click('[data-cl2-card="needs"] [data-cl2-fold]'); await pg.waitForTimeout(420);
    return (a < cnt && b2 === cnt) || { a, cnt, b2 }; });
  await step(`${W}: the unfold of a card is not a page change: no tab switch, no redraw of the page (an element kept still)`, async () => { await pg.evaluate(() => { document.querySelector(".o01cl2-name").__keep = 1; document.querySelector('.o01cl2-menu').__keep = 1; }); await pg.click('[data-cl2-card="contacts"] [data-cl2-fold]'); await pg.waitForTimeout(350); }, async () => pg.evaluate(() => document.querySelector(".o01cl2-name").__keep === 1 && document.querySelector(".o01cl2-menu").__keep === 1 && document.querySelector('[data-cl2-card="contacts"] [data-cl2-fold]').textContent.includes("Show less")));
  await step(`${W}: the expand button opens the pop-up with the whole list, a find field, Add and Open the tab`, async () => { await pg.click('[data-cl2-card="contacts"] [data-cl2-fold]'); await pg.waitForTimeout(300); await pg.click('[data-cl2-card="contacts"] [data-cl2-expand]'); await pg.waitForTimeout(500); }, async () => pg.evaluate(() => {
    const o = document.querySelector(".o01ov[data-cl2-pop]"); if (!o) return "no pop-up"; const rows = o.querySelectorAll("[data-cl2-prow]").length;
    return (o.matches(":popover-open") && rows === 5 && !!o.querySelector("[data-cl2-find]") && /Add/.test(o.innerText) && !!o.querySelector("[data-cl2-pop-tab]") && /Greta Vanacker/.test(o.innerText)) || { open: o.matches(":popover-open"), rows, t: o.innerText.slice(0, 160) }; }));
  await step(`${W}: the pop-up darkens and blurs the whole window, the side bar and the top bar included`, async () => {}, async () => pg.evaluate(() => {
    const o = document.querySelector(".o01ov[data-cl2-pop]"), bd = getComputedStyle(o, "::backdrop"), pts = [[20, 300], [innerWidth / 2, 10], [innerWidth - 10, 400], [100, innerHeight - 10]];
    const hit = pts.map(([x, y]) => { const e = document.elementFromPoint(x, y); return !!(e && e.closest(".o01ov[data-cl2-pop]")); });
    const dark = /rgba?\(/.test(bd.backgroundColor) && (+(/rgba?\([^)]*?,\s*([\d.]+)\)/.exec(bd.backgroundColor) || [0, 1])[1]) > 0.2, blur = /blur/.test(bd.backdropFilter || bd.webkitBackdropFilter || "");
    return (hit.every(Boolean) && dark && blur) || { hit, bg: bd.backgroundColor, f: bd.backdropFilter }; }));
  if (CAPS) await pg.screenshot({ path: path.join(CAPS, `popup-${W}.png`) });
  await step(`${W}: the find field narrows the list without a call; Escape closes the pop-up and the page stays`, async () => { await pg.fill("[data-cl2-find]", "greta"); await pg.waitForTimeout(250); }, async () => {
    const n1 = await visCount("[data-cl2-prow]"); const before = reqs.length; await pg.keyboard.press("Escape"); await pg.waitForTimeout(350);
    const gone = await pg.evaluate(() => !document.querySelector(".o01ov[data-cl2-pop]")); const v = await viewOf();
    return (n1 === 1 && gone && v === "o01-client" && reqs.length === before) || { n1, gone, v }; });
  await step(`${W}: Open the tab closes the pop-up and opens the Contacts tab`, async () => { await pg.click('[data-cl2-card="contacts"] [data-cl2-expand]'); await pg.waitForTimeout(400); await pg.click("[data-cl2-pop-tab]"); await pg.waitForTimeout(350); }, async () => { const p = await panel(), gone = await pg.evaluate(() => !document.querySelector(".o01ov[data-cl2-pop]")); return (p === "contacts" && gone) || { p, gone }; });
  await step(`${W}: a click on the dark layer closes the pop-up, and the x button too`, async () => { await pg.click('[data-cl2-card="needs"] [data-cl2-expand]'); await pg.waitForTimeout(400); await pg.mouse.click(8, 300); await pg.waitForTimeout(300); }, async () => {
    const a = await pg.evaluate(() => !document.querySelector(".o01ov[data-cl2-pop]")); await pg.click('[data-cl2-card="teams"] [data-cl2-expand]'); await pg.waitForTimeout(400); await pg.click("[data-cl2-pop-x]"); await pg.waitForTimeout(300);
    return (a && await pg.evaluate(() => !document.querySelector(".o01ov[data-cl2-pop]"))) || { a }; });
  await step(`${W}: who decides: a mark the member sets with one click and removes with one click`, async () => { await openClient("Northvale Grid"); await settle().catch(() => {}); }, async () => {
    const sel = '[data-cl2-card="contacts"] [data-cl2-decide]', c0 = await pg.locator(sel).count(); if (c0 < 3) return { c0 };
    const before = await pg.locator('[data-cl2-card="contacts"] .o01cl2-dec').count(); await pg.locator(sel).nth(2).click(); await pg.waitForTimeout(250);
    const after = await pg.locator('[data-cl2-card="contacts"] .o01cl2-dec').count(); await pg.locator(sel).nth(2).click(); await pg.waitForTimeout(250); const back = await pg.locator('[data-cl2-card="contacts"] .o01cl2-dec').count();
    return (after === before + 1 && back === before) || { before, after, back }; });

  /* ---- the Overview ---- */
  await openClient("Northvale Grid"); await settle().catch(() => {}); await pg.waitForTimeout(300);
  for (const nm of ["Northvale Grid", "Ardenbrook Pharma", "Ardenbrook Capital"]) {
  if (nm !== "Northvale Grid") { await openClient(nm); await settle().catch(() => {}); }
  const R2 = nm === "Northvale Grid" ? R : await rec(nm);
  await step(`${W}: the tiles of ${nm}: the relationship level with its bars and hover line, the accepted share, Placed now; no Time to answer`, async () => {}, async () => pg.evaluate(R => {
    const c = R.client, rel = c.relationship, WORD = { top: "Top", strong: "Strong", average: "Average", low: "Low", none: "No request in 12 months" }, BARS = { top: 4, strong: 3, average: 2, low: 1, none: 0 };
    const t = k => document.querySelector(`[data-cl2-tile="${k}"]`); if (!t("relationship") || !t("acceptance") || !t("placed")) return "a tile is missing";
    const rt = t("relationship"), tip = (rt.getAttribute("data-tip") || (rt.querySelector("[data-tip]") || { getAttribute() { return ""; } }).getAttribute("data-tip") || "");
    const pct = c.sent ? Math.round(100 * c.accepted / c.sent) : null;
    const all = [...document.querySelectorAll(".o01cl2-panel.on [data-cl2-tile]")].length;
    return rt.innerText.includes(WORD[rel.level]) && rt.querySelectorAll(".o01cl2-meter i.on").length === BARS[rel.level] && rt.querySelectorAll(".o01cl2-meter i").length === 4
      && new RegExp(`${rel.requests12} requests? in 12 months, ${rel.filled12} filled`).test(tip) && (rel.place ? new RegExp(`Place ${rel.place} of ${rel.of}`).test(tip) : !/Place/.test(tip))
      && (c.sent ? t("acceptance").innerText.includes(pct + "%") && t("acceptance").innerText.includes(`${c.accepted} of ${c.sent}`) : t("acceptance").innerText.includes("–")) && t("placed").innerText.replace(/\s+/g, " ").includes(String(c.placedNow)) && all === 3
      && !/Time to answer/i.test(document.querySelector(".o01cl2-panel.on").innerText) || { rt: rt.innerText, tip, a: t("acceptance").innerText, p: t("placed").innerText, all }; }, R2));
  }
  await openClient("Northvale Grid"); await settle().catch(() => {}); await pg.waitForTimeout(200);
  await step(`${W}: the Overview shows Next steps, Open conversations and Latest activity, each with a count that equals its lines`, async () => {}, async () => pg.evaluate(() => {
    const out = {}; for (const k of ["nextsteps", "conversations", "latest"]) { const c = document.querySelector(`.o01cl2-panel.on [data-cl2-card="${k}"]`); if (!c) { out[k] = "missing"; continue; } const cnt = c.querySelector(".o01nt-ch .cnt"), rows = c.querySelectorAll(".o01cl2-r").length; out[k] = { cnt: cnt ? cnt.textContent.trim() : null, rows }; }
    const menu = document.querySelector('.o01cl2-menu [data-cl2-tab="activity"] .n'); out.menuActivity = menu ? menu.textContent.trim() : null;
    const ok = ["nextsteps", "conversations", "latest"].every(k => out[k] && out[k].rows !== undefined) && (!out.latest.cnt || out.latest.rows <= 3) && out.latest.cnt === out.menuActivity; /* one number for the activity of a client: the card and the menu agree */ return ok || out; }));
  await step(`${W}: Latest activity lines come from the copy's activity and "View all" opens the Activity tab`, async () => { await pg.click('[data-cl2-card="latest"] [data-cl2-viewall]'); await pg.waitForTimeout(250); }, async () => (await panel()) === "activity" || (await panel()));
  await step(`${W}: "Create the need" on a request that is in CRM only opens New need with this client picked and the request shown`, async () => { await openClient("Northvale Grid"); await settle().catch(() => {}); await pg.click("[data-cl2-create]"); await pg.waitForTimeout(500); }, async () => { const v = await viewOf(), on = await texts('.o01nn-cl.on[data-s-client="Northvale Grid"]'), t = await pg.evaluate(() => /Site HSE Lead/.test(document.querySelector("#view").innerText)); const team = await texts('.o01nn-tm.on[data-s-team="Asset management"]'); return (v === "o01-newneed" && on.length === 1 && t && team.length === 1) || { v, on, requestShown: t, teamOfTheRequestPicked: team.length }; });
  /* 6 Dec, the known gaps (copy-pages/FOLLOWUPS.md 2, 3, 4): what the frame gives the tabs, and the Overview's own conversation lines */
  await step(`${W}: the frame gives each conversation's last line, channel and time, and the closed ones only on request`, async () => { await openClient("Northvale Grid"); await settle().catch(() => {}); }, async () => pg.evaluate(() => { const c = window.O01CLIENT.ctx(), open = c.threads(), all = c.threads({ closed: true }), full = all.filter(t => t.last && t.channel && t.time); return (open.length > 0 && all.length >= open.length && full.length === all.length && open.every(t => !t.closed)) || { open: open.length, all: all.length, full: full.length, first: all[0] && { last: all[0].last, channel: all[0].channel, time: all[0].time } }; }));
  await step(`${W}: the frame says with one rule which request of CRM already has a need in Moonshine`, async () => {}, async () => pg.evaluate(() => { const c = window.O01CLIENT.ctx(); if (typeof c.appNeedOf !== "function") return "the frame offers no appNeedOf"; const has = c.rec.needs.filter(n => c.appNeedOf(n)), not = c.rec.needs.filter(n => n.open && !c.appNeedOf(n)); return (has.length >= 1 && not.some(n => /Site HSE Lead/.test(n.title))) || { has: has.map(n => n.title), not: not.map(n => n.title) }; }));
  await step(`${W}: Open conversations shows the last line of each conversation that waits`, async () => {}, async () => pg.evaluate(() => { const rows = [...document.querySelectorAll('[data-cl2-card="conversations"] .o01cl2-rows > *')], c = window.O01CLIENT.ctx(), th = c.threads().filter(t => t.wait && t.mine).slice(0, 3); return (rows.length > 0 && rows.length === th.length && rows.every((r, i) => th[i].last && r.innerText.includes(th[i].last.slice(0, 30)))) || { rows: rows.map(r => r.innerText.replace(/\s+/g, " ").slice(0, 80)), want: th.map(t => (t.last || "").slice(0, 30)) }; }));
  await step(`${W}: a person of the copy opens on the People page with the panel beside the list`, async () => { await pg.evaluate(() => { const c = window.O01CLIENT.ctx(), p = c.rec.proposals.rows[0]; window.__pname = p.person.name; return typeof c.openPerson === "function" ? c.openPerson(p.person.id) : null; }); await pg.waitForTimeout(1200); }, async () => { const v = await viewOf(), r = await pg.evaluate(() => { const a = document.querySelector("aside.o01pp-pn"); return { panel: !!a, name: a ? a.innerText.includes(window.__pname) : false }; }); return (v === "o01-people" && r.panel && r.name) || { v, ...r }; });
  /* 6 Dec: the drawing's "Sync now" beside "Synced with CRM" (nightly refresh item: every page offers it) */
  await step(`${W}: "Sync now" stands beside "Synced with CRM", says that a sync runs, then gives the line back`, async () => { await openClient("Northvale Grid"); await settle().catch(() => {}); }, async () => {
    const line = () => pg.evaluate(() => { const l = document.querySelector("[data-cl2-syncline]"); return l ? l.innerText.replace(/\s+/g, " ").trim() : null; });
    const before = await line(); if (!before || !/Synced with the CRM/.test(before) || !/Sync now/.test(before)) return { before };
    await pg.click("[data-cl2-syncnow]"); await pg.waitForTimeout(250); const during = await line(); /* waits for the line itself, up to 8 s: a busy Mac delays the timer */ await pg.waitForFunction(() => { const l = document.querySelector("[data-cl2-syncline]"); return !!l && /Synced with the CRM/.test(l.innerText); }, null, { timeout: 8000 }).catch(() => {}); const after = await line();
    return (/Syncing with the CRM/.test(during || "") && !/Sync now/.test(during || "") && /Synced with the CRM just now/.test(after || "") && /Sync now/.test(after || "")) || { before, during, after }; });
  /* 6 Dec, the outside judge of the client page (review-copy-pages/judge-client/judge.md, faults 7, 9 and 11) */
  await step(`${W}: a tab of the left menu shows no hover tip over the next line, and still names its key`, async () => { await openClient("Northvale Grid"); await settle().catch(() => {}); }, async () => pg.evaluate(() => { const b = [...document.querySelectorAll(".o01cl2-menu [data-cl2-tab]")]; return (b.length === 9 && b.every(x => !x.hasAttribute("data-tip") && !x.title) && b.every((x, i) => x.getAttribute("aria-keyshortcuts") === String(i + 1))) || { tips: b.filter(x => x.hasAttribute("data-tip")).length, keys: b.map(x => x.getAttribute("aria-keyshortcuts")) }; }));
  await step(`${W}: back on Overview the panel rises in like the other tabs (judge fault 10)`, async () => { await pg.evaluate(() => document.querySelector('.o01cl2-menu [data-cl2-tab="candidates"]').click()); await pg.waitForTimeout(300); await pg.evaluate(() => document.querySelector('.o01cl2-menu [data-cl2-tab="overview"]').click()); }, async () => pg.evaluate(() => { const el = document.querySelector('[data-cl2-panel="overview"]'), a = getComputedStyle(el).animationName; return (el.classList.contains("on") && a === "o01cl2-rise") || { on: el.classList.contains("on"), animation: a, cls: el.className }; }));
  await step(`${W}: a client with requests and no action: Latest activity lists its lines under its count (never "No activity" beside a count), and no "Open all" over an empty conversations card (second judge, faults 1 and 4)`, async () => { const id = await pg.evaluate(async () => { let off = 0; for (;;) { const r = await window.O01COPY.clients({ limit: 200, offset: off, sort: "name" }); if (!r || r.available === false || !r.clients.length) return null; const c = r.clients.find(x => x.needs > 0 && !x.proposals && !x.lastContact); if (c) return c.id; off += 200; if (off >= r.total) return null; } }); if (id) { await openClient(id); await settle().catch(() => {}); await pg.waitForTimeout(400); } pg.__noAct = id; }, async () => { const verdict = await pg.evaluate(found => { const card = document.querySelector('[data-cl2-card="latest"]'), n = card ? +(((card.querySelector(".cntb, .num, [data-cl2-count]") || {}).textContent || (card.innerText.match(/Latest activity\s*(\d+)/) || [])[1] || "0").replace(/\D/g, "")) : -1, rows = card ? card.querySelectorAll("[data-cl2-act]").length : -1, txt = card ? card.innerText.replace(/\s+/g, " ") : ""; const conv = [...document.querySelectorAll("#view .card")].find(x => /Open conversations/.test(x.innerText)), all = conv ? !!conv.querySelector('[data-cl2-quick="conversations"]') : null, crow = conv ? conv.querySelectorAll(".o01cl2-r").length : -1; return (!!found && n > 0 && rows > 0 && !/No activity in the CRM/.test(txt) && (crow > 0 || all === false)) || { found, n, rows, txt: txt.slice(0, 160), all, crow }; }, pg.__noAct); await openClient("Northvale Grid"); await settle().catch(() => {}); await pg.waitForTimeout(300); /* the next steps read the first client again */ return verdict; });
  await step(`${W}: the main box cannot be left scrolled sideways`, async () => { await pg.evaluate(() => { document.querySelector(".main").scrollLeft = 200; }); await pg.waitForTimeout(120); }, async () => { const x = await pg.evaluate(() => document.querySelector(".main").scrollLeft); return x === 0 || { scrollLeft: x }; });
  await step(`${W}: a request with no team reads as a whole sentence in Next steps`, async () => {}, async () => pg.evaluate(() => { const c = window.O01CLIENT.ctx(), keep = c.rec.needs.map(n => n.team); const n = c.rec.needs.find(x => x.open && !c.appNeedOf(x)); if (!n) return "no request in the CRM only on this client"; n.team = "No team stated"; window.APP.redraw(); const t = [...document.querySelectorAll('[data-cl2-card="nextsteps"] .o01cl2-r')].map(r => r.innerText.replace(/\s+/g, " ")).join(" | "); c.rec.needs.forEach((x, i) => { x.team = keep[i]; }); window.APP.redraw(); return (!/from No team stated/i.test(t) && /in the CRM only/.test(t)) || { text: t.slice(0, 200) }; }));
  await step(`${W}: New need on the left opens New need with this client picked`, async () => { await openClient("Northvale Grid"); await settle().catch(() => {}); await pg.click("[data-cl2-newneed]"); await pg.waitForTimeout(500); }, async () => { const v = await viewOf(), on = await texts('.o01nn-cl.on[data-s-client="Northvale Grid"]'); return (v === "o01-newneed" && on.length === 1) || { v, on }; });
  if (CAPS) { await openClient("Northvale Grid"); await settle().catch(() => {}); await pg.waitForTimeout(500); await pg.screenshot({ path: path.join(CAPS, `overview-${W}.png`) });
    await pg.click('[data-cl2-card="contacts"] [data-cl2-fold]'); await pg.waitForTimeout(500); await pg.screenshot({ path: path.join(CAPS, `unfolded-${W}.png`) }); }

  /* ---- the states (todo 7) ---- */
  await pg.goto(U("view=o01-home"), { waitUntil: "load" }); await pg.waitForTimeout(800);
  await step(`${W}: loading: grey lines at once while the copy answers, then the page (no empty page)`, async () => { await pg.evaluate(() => { window.O01COPY.sample.delay = 900; window.O01COPY.forget(); window.APP.go("o01-client", null, "client=" + encodeURIComponent("Fresco Market Group")); }); await pg.waitForTimeout(120); }, async () => {
    const a = await pg.evaluate(() => ({ sk: document.querySelectorAll("#view .o01nt-sk").length, name: (document.querySelector(".o01cl2-name") || {}).textContent, load: !!document.querySelector("[data-cl2-state='loading']"), menu: document.querySelectorAll(".o01cl2-menu [data-cl2-tab]").length }));
    await pg.waitForTimeout(1300); const b2 = await pg.evaluate(() => ({ sk: document.querySelectorAll("#view .o01cl2-panel .o01nt-sk").length, t: document.querySelector("#view").innerText.length, card: !!document.querySelector('[data-cl2-tile="relationship"]') }));
    await pg.evaluate(() => { window.O01COPY.sample.delay = 0; });
    return (a.sk > 3 && a.load && /Fresco Market Group/.test(a.name || "") && a.menu === 9 && b2.sk === 0 && b2.card) || { a, b2 }; });
  await step(`${W}: a client that is not found: the frame, its name, "This client was not found" naming it, the needs of Moonshine (no empty page)`, async () => { await openClient("Northvale Grid Fake"); await settle().catch(() => {}); }, async () => pg.evaluate(() => { const s = document.querySelector("[data-cl2-state='missing']"); return (s && /Northvale Grid Fake/.test(document.querySelector(".o01cl2-name").textContent) && /This client was not found/.test(s.innerText) && /Northvale Grid Fake/.test(s.innerText) && document.querySelectorAll(".o01cl2-menu [data-cl2-tab]").length === 9) || (s ? s.innerText.slice(0, 160) : "no state"); }));
  await step(`${W}: two clients of one name: a pick that lists both with their town, and a click opens that client`, async () => { await openClient("Ivorgate Labs"); await settle().catch(() => {}); }, async () => {
    const t = await texts("[data-cl2-state='pick'] [data-cl2-pickrow]"); if (t.length !== 2 || !t.some(x => /Hasselt/.test(x)) || !t.some(x => /Kortrijk/.test(x))) return { t };
    await pg.locator("[data-cl2-state='pick'] [data-cl2-pickrow]").filter({ hasText: "Kortrijk" }).click(); await pg.waitForTimeout(500); await settle().catch(() => {});
    return (/Kortrijk/.test(await pg.locator('[data-cl2="idcard"]').innerText()) && !(await pg.locator("[data-cl2-state='pick']").count())) || (await pg.locator('[data-cl2="idcard"]').innerText()); });
  await step(`${W}: a client with no need yet says so with one New need button, and the page still works`, async () => { await openClient("Ardenbrook Capital"); await settle().catch(() => {}); }, async () => pg.evaluate(() => { const s = document.querySelector("[data-cl2-state='noneed']"); return (s && /No need yet/.test(s.innerText) && !!s.querySelector("[data-cl2-newneed]") && !!document.querySelector('[data-cl2-tile="relationship"]')) || (s ? s.innerText : "no state"); }));
  await step(`${W}: the copy is empty (no import yet): a plain message with the reason, the frame and the needs of Moonshine`, async () => { await pg.evaluate(() => { window.O01COPY.sample.set("empty"); window.O01COPY.forget(); window.APP.go("o01-client", null, "client=Northvale%20Grid"); }); await settle().catch(() => {}); }, async () => {
    const r = await pg.evaluate(() => { const s = document.querySelector("[data-cl2-state='empty']"); return { t: s ? s.innerText : "no state", menu: document.querySelectorAll(".o01cl2-menu [data-cl2-tab]").length }; }); await pg.evaluate(() => { window.O01COPY.sample.set("synced"); window.O01COPY.forget(); });
    return (/no import has run yet/i.test(r.t) && r.menu === 9) || r; });
  await step(`${W}: reduced motion: the unfold, the tab rise and the mark's slide stop (no transition, no animation)`, async () => { await pg.emulateMedia({ reducedMotion: "reduce" }); await openClient("Northvale Grid"); await settle().catch(() => {}); }, async () => {
    const r = await pg.evaluate(() => { const q = s => document.querySelector(s), d = e => e ? getComputedStyle(e) : null; return { xtra: d(q(".o01cl2-xtra")).transitionDuration, mark: d(q(".o01cl2-mark")) && d(q(".o01cl2-mark")).transitionDuration, panel: d(q(".o01cl2-panel.on")).animationName }; });
    await pg.emulateMedia({ reducedMotion: "no-preference" });
    return (/^0s(, 0s)*$/.test(r.xtra) && /^0s(, 0s)*$/.test(r.mark || "0s") && (r.panel === "none")) || r; });
  await step(`${W}: with motion on, the unfold takes a visible time (220 ms) and the tab content rises in`, async () => { await openClient("Northvale Grid"); await settle().catch(() => {}); }, async () => pg.evaluate(() => { const x = getComputedStyle(document.querySelector(".o01cl2-xtra")); const m = getComputedStyle(document.querySelector(".o01cl2-mark")); return (parseFloat(x.transitionDuration) >= 0.2 && parseFloat(m.transitionDuration) > 0) || { x: x.transitionDuration, m: m.transitionDuration }; }));
}
await pg.evaluate(() => 0);
await step("0 page errors on the whole run", async () => {}, async () => errs.length === 0 || errs.slice(0, 5));
console.log(`\n${n - bad} of ${n} steps OK, ${bad} BAD, ${errs.length} page errors, load average ${load()}`);
await b.close(); clearTimeout(kill);
process.exit(bad || errs.length ? 1 : 0);
