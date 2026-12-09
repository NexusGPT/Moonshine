// APP_BASE: the sample front; APP_REAL: the real-mode front (over the invented database). Every address carries nopdl=1 and a test store scope.
// Each mode runs at 1440x900 and 1280x800. The routes of the providers (/api/v3/connections, not written on the server yet) are answered
// a key that cannot be read, a 404 server.
// The people search status and usage, Unipile accounts and Outlook status are answered inside the page too; every other people-search route
// and every address that leaves localhost is refused, so no paid or outside call is made. Keys are invented. SHOTS=<folder> writes pictures.
// One line per step: OK or BAD plus what is on screen. Last line: RESULT.
import "./lib/env.mjs";
import path from "node:path";
const SAMPLE = process.env.APP_BASE || "http://localhost:5303/app/ui/index.html";
const REAL = process.env.APP_REAL || "http://localhost:5304/app/ui/index.html";
const SHOTS = process.env.SHOTS || "", MODES = (process.env.MODES || "sample,real").split(","), SIZES = (process.env.SIZES || "1440x900,1280x800").split(",").map(s => s.split("x").map(Number));
const pw = await import("playwright");
const { chromium } = pw.default || pw;
const kill = setTimeout(() => { console.log("HARD TIMEOUT"); process.exit(3); }, 540000);
const b = await chromium.launch({ headless: true });
let bad = 0, n = 0;
const say = (ok, l, x) => { n++; if (!ok) bad++; console.log((ok ? "OK  " : "BAD ") + l + (ok || x === undefined ? "" : " -> " + JSON.stringify(x).slice(0, 500))); };
const KEY_BAD = "invented-refused-key-0000-zz99", KEY_OK = "invented-test-key-0000-a1b2";
const ALL = ["unipile", "linkup", "renidly", "pdl", "crm", "salesforce", "hubspot"];
const KIND = { unipile: "messages", linkup: "messages", renidly: "people search", pdl: "people search", crm: "crm", salesforce: "crm", hubspot: "crm" };
const NAME = { unipile: "Unipile", linkup: "Linkup", renidly: "renidly", pdl: "People Data Labs", crm: "CRM", salesforce: "Salesforce", hubspot: "HubSpot" };
const COST = { renidly: "1 credit for a call of up to 50 people", pdl: "1 credit for each person found", unipile: "billed for each connected account" };
const TESTCOST = { renidly: "saving a key makes one test call: up to 1 credit", pdl: "saving a key makes one test call: 1 credit", unipile: "saving a key makes one free test call" };
const SOON = ["linkup", "salesforce", "hubspot"];
const ME_NO = "only an admin of the firm can change a provider's key or default", STORE_NO = "the keys cannot be kept on this server: it has no database";
const UNREAD = "the key typed here cannot be read on this server: its setting APP_KEYS_SECRET is not the one the key was kept with", WARN = "typing a key here replaces the key typed on another server: a server with the other secret will then no longer read it";
function server(o) {
  const S = { admin: o.canWrite !== false, ready: o.storeReady !== false, none: !!o.none, typed: o.noKey ? {} : { renidly: "9f3c" }, setting: { unipile: true }, people: "renidly", unread: o.unread ? { pdl: "e5f6" } : {}, calls: [], bodies: [] };
  const describe = id => { const base = { id, name: NAME[id], kind: KIND[id], cost: COST[id] || "", testCost: TESTCOST[id] || "", last4: null, typedBy: null, typedAt: null };
    if (SOON.includes(id)) return { ...base, state: "soon", from: "none", default: false, can: [] };
    if (id === "crm") return { ...base, state: "connected", from: "a setting of the server", default: true, link: "the firm's CRM, through the firm's Nexus organisation", can: [] };
    if (S.unread[id]) return { ...base, state: "cannot be read", from: "typed here", last4: S.unread[id], default: false, reason: UNREAD, warning: WARN, can: S.admin ? ["put-key", "delete-key"] : [] };
    const typed = !!S.typed[id], from = typed ? "typed here" : S.setting[id] ? "a setting of the server" : "none", state = from === "none" ? "no key" : "connected";
    const def = KIND[id] === "people search" ? S.people === id : state === "connected";
    const can = !S.admin ? [] : ["put-key", ...(typed ? ["delete-key"] : []), ...(state === "connected" ? ["test"] : []), ...(KIND[id] === "people search" && state === "connected" && !def ? ["set-default"] : [])];
    return { ...base, state, from, last4: typed ? S.typed[id] : null, default: def, can, ...(id === "unipile" ? { address: "a setting of the server" } : {}) }; };
  S.list = () => ({ providers: ALL.map(describe), defaults: { people: S.people }, store: { ready: S.ready, reason: S.ready ? null : STORE_NO }, me: { admin: S.admin, reason: S.admin ? null : ME_NO } });
  S.handle = async r => { const q = r.request(), u = new URL(q.url()), m = q.method(), p = u.pathname.replace("/api/v3/connections", ""), body = q.postData() || "";
    S.calls.push(m + " " + (p || "/")); if (body) S.bodies.push(m + " " + p + " " + body);
    const json = (st, j) => r.fulfill({ status: st, contentType: "application/json", body: JSON.stringify(j) });
    if (S.none) return json(404, { error: { code: "not-found", message: "no route for " + m + " /api/v3/connections" + p } });
    if (m === "GET" && !p) return json(200, S.list());
    if (m !== "GET" && !S.admin) return json(403, { error: { code: "forbidden", message: ME_NO } });
    if (m !== "GET" && !S.ready) return json(503, { error: { code: "unavailable", message: STORE_NO }, store: { ready: false, reason: STORE_NO } });
    const k = p.match(/^\/([a-z]+)\/key$/), t = p.match(/^\/([a-z]+)\/test$/);
    if (k && m === "PUT") { const b = JSON.parse(body || "{}"); if (Object.keys(b).join() !== "key") return json(400, { error: { code: "bad-request", message: "the body holds { key } only" } }); const key = String(b.key || "");
      if (key.length < 12) return json(422, { error: { code: "refused", message: "a key has 12 characters or more: this one is shorter, nothing was kept" } });
      if (key === KEY_BAD) return json(422, { error: { code: "refused", message: "People Data Labs refused the key: it is not valid (the setting PDL_API_URL answered 401)" } });
      delete S.unread[k[1]]; S.typed[k[1]] = key.slice(-4); return json(200, { ok: true, provider: describe(k[1]) }); }
    if (k && m === "DELETE") { delete S.typed[k[1]]; delete S.unread[k[1]]; return json(200, { ok: true, provider: describe(k[1]) }); }
    if (p === "/default" && m === "PUT") { const j = JSON.parse(body || "{}"); if (j.kind !== "people search" || !["renidly", "pdl"].includes(j.provider) || describe(j.provider).state !== "connected") return json(400, { error: { code: "bad-request", message: "only a people search provider with a key" } }); S.people = j.provider; return json(200, { ok: true, defaults: { people: S.people } }); }
    if (t && m === "POST") { const d = describe(t[1]); return json(200, d.state === "connected" ? { ok: true, works: true } : { ok: true, works: false, reason: "no key to test" }); }
    return json(404, { error: { message: "unknown" } }); };
  return S;
}
async function page(mode, [w, h], o = {}) {
  const ctx = await b.newContext({ viewport: { width: w, height: h }, reducedMotion: o.reduce ? "reduce" : "no-preference" }), pg = await ctx.newPage(); pg.setDefaultTimeout(2500);
  const errs = [], logs = []; pg.on("pageerror", e => errs.push(String(e).slice(0, 200))); pg.on("console", m => logs.push(m.text()));
  const S = server(o), real = mode === "real";
  await pg.route(u => !/^(localhost|127\.0\.0\.1)$/.test(new URL(u).hostname), r => r.abort());
  await pg.route(u => /^\/api\/app\/v3\/people-search(\/|$)/.test(new URL(u).pathname), r => r.abort());
  await pg.route(u => new URL(u).pathname === "/api/v3/people-search/status", r => { S.status = (S.status || 0) + 1; return r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ source: "renidly", live: o.psLive !== false, switchedOn: true, hasKey: true, cap: null, page: 100 }) }); });
  await pg.route(u => new URL(u).pathname === "/api/v3/people-search/usage", r => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ month: "2026-12", calls: 3, profiles: 150, last: [], renidly: { calls: 3, people: 150 } }) }));
  await pg.route(u => new URL(u).pathname.startsWith("/api/v3/unipile/"), r => real ? r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ accounts: o.liOff ? [] : [{ provider: "LINKEDIN", status: "connected", since: "2026-11-12T09:00:00Z" }] }) }) : r.fulfill({ status: 503, contentType: "application/json", body: JSON.stringify({ error: { message: "Unipile is not set up on this server" } }) }));
  await pg.route(u => new URL(u).pathname.startsWith("/api/v3/outlook/"), r => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ connected: false }) }));
  await pg.route(u => new URL(u).pathname.startsWith("/api/v3/connections"), S.handle);
  if (o.bare) await pg.route(u => /^\/api\/app\/v3\/(people-search|unipile|outlook|providers)/.test(new URL(u).pathname), r => r.fulfill({ status: 404, contentType: "application/json", body: "{}" })); 
  await pg.goto((real ? REAL : SAMPLE) + `?view=o01-connections&chrome=0&nopdl=1&store=${o.store || `ccards-${mode}-${w}`}`, { waitUntil: "load" });
  await pg.waitForTimeout(1500);
  return { pg, ctx, errs, logs, S };
}
const T = (mode, [w]) => `${mode} ${w}`;
const ev = (pg, f, a) => pg.evaluate(f, a).catch(e => ({ crash: String(e).slice(0, 160) }));
const click = async (pg, sel) => { await pg.click(sel, { timeout: 2500 }); await pg.waitForTimeout(450); };
const cardInfo = pg => ev(pg, () => [...document.querySelectorAll("#view .o01cn-cards > *")].map(c => { const r = c.getBoundingClientRect(); return { card: c.dataset.ccCard || null, acc: c.dataset.cnAcc || null, cls: c.className, name: (c.querySelector("header .tt b") || {}).textContent || "", top: Math.round(r.top), w: Math.round(r.width), test: (c.querySelector("[data-cn-test]") || {}).dataset?.cnTest || null, hist: (c.querySelector("[data-cn-hist]") || {}).dataset?.cnHist || null, more: (c.querySelector("footer [data-cn-more]") || {}).dataset?.cnMore || null, pill: !!c.querySelector("header .pill"), chk: !!c.querySelector(".o01cn-chk") || c.classList.contains("off") }; }));
const inCard = (pg, card, sel) => ev(pg, ([c, s]) => { const e = document.querySelector(`#view [data-cc-card="${c}"]`); return e ? e.querySelectorAll(s).length : -1; }, [card, sel]);
const canRows = (pg, card) => ev(pg, c => [...document.querySelectorAll(`#view [data-cc-card="${c}"] [data-cc-row]`)].map(r => [r.dataset.ccRow, ["test", "del", "use", "key"].filter(k => r.querySelector(`[data-cc-${k}]`)).join("+") || "-"].join(":")).join("|"), card);
/* edges: every button and chip of the four cards ends inside its card's inner edge. rowsV1: each provider block. */
const edges = pg => ev(pg, () => { const out = []; document.querySelectorAll("#view [data-cc-card]").forEach(c => { const R = c.getBoundingClientRect(), cs = getComputedStyle(c), l = R.left + parseFloat(cs.paddingLeft) + parseFloat(cs.borderLeftWidth) - 0.5, r = R.right - parseFloat(cs.paddingRight) - parseFloat(cs.borderRightWidth) + 0.5;
  c.querySelectorAll("button, .chip, .pill").forEach(b => { const q = b.getBoundingClientRect(); if (!q.width) return; if (q.right > r || q.left < l) out.push(c.dataset.ccCard + ":" + (b.textContent || "").trim().slice(0, 24) + ":" + Math.round(q.right - r)); }); }); return out; });
const rowsV1 = (pg, card) => ev(pg, c => [...document.querySelectorAll(`#view [data-cc-card="${c}"] [data-cc-row]`)].map(r => { const b = r.querySelector(".t b"), sm = r.querySelector(".t small"), cl = r.querySelector(".o01cc-cl"), ctl = r.querySelector(".o01cc-ctl"), msg = r.querySelector(".o01cc-msg"), R = r.getBoundingClientRect(), rs = getComputedStyle(r);
  const lh = parseFloat(getComputedStyle(b).lineHeight) || 16, clh = cl ? parseFloat(getComputedStyle(cl).lineHeight) || 15 : 15;
  return { id: r.dataset.ccRow, oneLine: b.getClientRects().length === 1 && b.getBoundingClientRect().height <= lh * 1.4 && b.scrollWidth <= b.clientWidth + 1, textW: Math.round(sm.getBoundingClientRect().width), costLines: cl ? Math.round(cl.getBoundingClientRect().height / clh) : 0,
    ctlGap: ctl ? Math.round(R.right - parseFloat(rs.paddingRight) - ctl.getBoundingClientRect().right) : null, msgBelow: msg && ctl ? msg.getBoundingClientRect().top >= ctl.getBoundingClientRect().bottom - 1 : true }; }), card);
const v1ok = rows => Array.isArray(rows) && rows.length > 0 && rows.every(x => x.oneLine && x.textW >= 180 && x.costLines <= 2 && (x.ctlGap === null || (x.ctlGap >= 0 && x.ctlGap <= 2)) && x.msgBelow);
const cardText = (pg, card) => ev(pg, c => ((document.querySelector(`#view [data-cc-card="${c}"]`) || {}).innerText || "").replace(/\s+/g, " "), card);

for (const mode of MODES) for (const vp of SIZES) {
  const tag = T(mode, vp), shot = async (pg, name) => { if (SHOTS) await pg.screenshot({ path: path.join(SHOTS, `${mode}-${name}${vp[0] === 1280 ? "-1280" : ""}.png`) }); };
  /* ---- the admin ---- */
  { const { pg, ctx, errs, logs, S } = await page(mode, vp);
    try {
      await shot(pg, "1-rest");
      const c = await cardInfo(pg);
      say(Array.isArray(c) && c.length === 4 && c.map(x => x.name).join("|") === "LinkedIn messages|LinkedIn search|Outlook mail|CRM" && c.every(x => /\bcard\b/.test(x.cls) && /\bo01cn-card\b/.test(x.cls)), `${tag} C1 four cards in the page's own card, in order: LinkedIn messages, LinkedIn search, Outlook mail, CRM`, c);
      say(Array.isArray(c) && c.length === 4 && new Set(c.map(x => x.top)).size === 1 && c.every(x => x.w > 200), `${tag} C1 the four cards stand in one line`, Array.isArray(c) ? c.map(x => [x.top, x.w]) : c);
      say(Array.isArray(c) && c.map(x => [x.acc, x.test, x.hist, x.more].join(",")).join("|") === "li,li,li,li|li,li,li,li|ol,ol,ol,ol|bd,bd,bd,bd" && c.every(x => x.pill && x.chk), `${tag} C1 state pill, last check, Test, History and three dots are the account's: LinkedIn, LinkedIn, Outlook, CRM`, c);
      const g = await ev(pg, () => Object.fromEntries([...document.querySelectorAll("#view [data-cc-card]")].map(c => [c.dataset.ccCard, { lines: [...c.querySelectorAll(".o01cn-w .t b")].map(b => b.textContent), count: (c.querySelector("[data-cc-count]") || {}).textContent || "", ok: c.querySelectorAll(".o01cn-w .o01cn-tk.ok").length }])));
      const want = { msg: "Send invitations|Send messages and InMail|Read LinkedIn replies", search: "Search people on LinkedIn|Read full profiles", mail: "Send mails|Read mail replies|Book interviews", crm: "Search the CRM|Add a person to the CRM" };
      say(g && !g.crash && Object.keys(want).every(k => g[k] && g[k].lines.join("|") === want[k]), `${tag} C4 the ten lines of "What works now" stand in their cards`, g);
      say(g && !g.crash && g.search && g.search.lines[0] === "Search people on LinkedIn", `${tag} V7 with a data provider the search card's first line reads "Search people on LinkedIn"`, g && g.search);
      say(g && !g.crash && Object.keys(want).every(k => g[k] && g[k].count === `${g[k].ok} of ${g[k].lines.length}`), `${tag} C4 each card says its count ("N of M", N = the lines that work)`, g);
      say(await pg.locator("#view .o01cn-works").count() === 0 && await pg.locator("#view .o01cn-ppl").count() === 0, `${tag} C4 C5 the block "What works now" and the grey line "People search, paid" are gone`, { works: await pg.locator("#view .o01cn-works").count(), ppl: await pg.locator("#view .o01cn-ppl").count() });
      const st = await cardText(pg, "search");
      const blk = await ev(pg, () => { const b = document.querySelector('#view [data-cc-card="search"] [data-cc-ps]'); return b ? { title: (b.querySelector(".o01cc-psh b") || {}).textContent || "", pills: b.querySelectorAll(".pill").length, text: b.innerText.replace(/\s+/g, " "), dots: b.querySelectorAll('[data-cn-more="pd"]').length, ask: b.querySelectorAll("[data-cn-req]").length } : null; });
      say(blk && blk.title === "This month" && blk.pills === 0 && !/finds people outside|Connected\. A run|real paid search/.test(blk.text) && /\b3 calls\b/.test(blk.text) && /\b150 people\b/.test(blk.text) && blk.dots === 1 && blk.ask === 0, `${tag} V4 C5 the people search block keeps "This month", the use of the month and its three dots; no description, state, chip or cost sentence; no "Ask the firm" for an admin`, blk);
      const p3 = await ev(pg, () => { const c = document.querySelector('#view [data-cc-card="search"]'), p = c && c.querySelector("header .pill"); return { pill: p ? p.textContent.trim() : "", good: !!(p && p.classList.contains("t-good")), lines: [...c.querySelectorAll(".o01cn-w .t small")].map(x => x.textContent), count: (c.querySelector("[data-cc-count]") || {}).textContent }; });
      say(p3 && p3.pill === "Connected" && p3.good && p3.lines.join("|") === "On, through renidly|On, through renidly" && p3.count === "2 of 2", `${tag} V3 the LinkedIn search card tells its provider's state: "Connected", both lines "On, through renidly", 2 of 2`, p3);
      const e0 = await edges(pg);
      say(Array.isArray(e0) && e0.length === 0, `${tag} V2 at rest no button or chip passes its card's inner edge`, e0);
      /* C6 */
      const td = await ev(pg, () => { const t = document.querySelector("#view .o01cn-today"); if (!t) return null; const r = t.getBoundingClientRect(), evs = [...t.querySelectorAll(".o01cc-ev")], vis = evs.filter(e => !e.hidden), box = t.querySelector(".o01cc-evl"), more = t.querySelector("[data-cc-more]");
        return { h: Math.round(r.height), n: evs.length, vis: vis.length, more: more && !more.hidden ? more.textContent : "", over: vis.some(e => e.getBoundingClientRect().right > box.getBoundingClientRect().right + 1), empty: (t.querySelector(".o01cn-empty") || {}).textContent || "", link: !!t.querySelector('[data-cn-tab="history"]'), text: t.innerText.replace(/\s+/g, " ").slice(0, 200), first: (vis[0] && vis[0].querySelector("b") || {}).textContent || "" }; });
      say(td && td.h <= 56 && td.link && (td.n ? td.vis >= 1 && !td.over && (td.vis === td.n ? td.more === "" : td.more === "+" + (td.n - td.vis)) : /Nothing done on your accounts today/.test(td.empty)), `${tag} C6 "Today" is one line: the day, the events that fit then "+N" (or the sentence), the History link`, td);
      /* C2 chips */
      const ch = await ev(pg, () => Object.fromEntries([...document.querySelectorAll("#view [data-cc-card]")].map(c => { const b = c.querySelector("[data-cc-open]"); return [c.dataset.ccCard, b ? { img: (b.querySelector("img") || {}).getAttribute?.("src") || "", name: (b.querySelector("b") || {}).textContent || "", chev: !!b.querySelector("svg, .ic"), choices: (b.parentElement.querySelector("small") || {}).textContent || "" } : null]; })));
      say(ch && ch.msg && ch.msg.img.endsWith("provider-logos/unipile.png") && ch.msg.name === "Unipile" && ch.msg.choices === "2 choices" && ch.search && ch.search.img.endsWith("provider-logos/renidly.svg") && ch.search.choices === "2 choices" && ch.crm && ch.crm.img.endsWith("provider-logos/crm.svg") && ch.crm.choices === "3 choices" && ch.mail === null && [ch.msg, ch.search, ch.crm].every(x => x.chev), `${tag} C2 C3 a chip with the provider's logo, name and chevron, "N choices"; Outlook mail has no chip to click`, ch);
      const logos = await ev(pg, async () => { const out = {}; for (const f of ["renidly.svg", "pdl.svg", "unipile.png", "linkup.png", "hubspot.png", "salesforce.svg", "crm.svg"]) { const r = await fetch("provider-logos/" + f); out[f] = r.status; } return out; });
      say(logos && Object.values(logos).every(s => s === 200), `${tag} C3 the seven logos are served from provider-logos/ (their notes file is docs/provider-logos.md)`, logos);
      /* C2 + C8 open the search list */
      const lay = () => ev(pg, () => { const b = document.querySelector('#view [data-cc-open="search"]'), c = b && b.closest("[data-cc-card]"); return b ? [Math.round(c.getBoundingClientRect().top), b.offsetTop, b.offsetLeft, Math.round(c.getBoundingClientRect().width)].join(",") : null; });
      const before = await lay();
      await click(pg, '#view [data-cc-open="search"]').catch(e => {});
      await pg.waitForTimeout(100); await shot(pg, "2-search-open");
      const al = await ev(pg, () => { const a = document.querySelector("#view .o01cc-alts"); if (!a) return null; const s = getComputedStyle(a), b = document.querySelector('#view [data-cc-open="search"]');
        return { card: a.closest("[data-cc-card]")?.dataset.ccCard, dialog: !!document.querySelector("#view .o01sheet, #view [role=dialog]"), rows: [...a.querySelectorAll("[data-cc-row]")].map(r => r.dataset.ccRow + ":" + r.className.replace(/.*o01cc-/, "") + ":" + (r.querySelector(".o01cc-cur") || {}).textContent + ":" + !!r.querySelector("[data-cc-key]")), dur: s.animationDuration, ease: s.animationTimingFunction, kitEase: getComputedStyle(document.documentElement).getPropertyValue("--ease").trim(), }; });
      if (al) al.chipTop = await lay();
      say(al && al.card === "search" && !al.dialog && al.rows.join("|") === "renidly:inuse:In use:false|pdl:nokey:undefined:true", `${tag} C2 a click lists the alternatives INSIDE the card: renidly "In use", People Data Labs with a key field`, al);
      say(al && al.dur === "0.22s" && al.kitEase && JSON.stringify((al.ease.match(/[\d.]+/g) || []).map(Number)) === JSON.stringify((al.kitEase.match(/[\d.]+/g) || []).map(Number)) && /^cubic-bezier/.test(al.ease), `${tag} C8 the list comes in 220 ms with the page's ease`, al && { dur: al.dur, ease: al.ease, kit: al.kitEase });
      say(al && before !== null && al.chipTop === before, `${tag} C8 no layout jump: the card and the chip keep their place and width when the list opens (card top, chip offset in the card, card width)`, { before, after: al && al.chipTop });
      const cr = await canRows(pg, "search");
      say(cr === "renidly:test+del|pdl:key", `${tag} R1 the controls follow \`can\`: renidly (put-key, delete-key, test, in use) has Test and remove, People Data Labs (put-key, no key) has the key field`, cr);
      const open1 = await pg.locator("#view .o01cc-alts").count(); await pg.keyboard.press("Escape"); await pg.waitForTimeout(300);
      const esc1 = await pg.locator("#view .o01cc-alts").count();
      say(open1 === 1 && esc1 === 0, `${tag} C2 Escape closes the list`, { open: open1, after: esc1 });
      await click(pg, '#view [data-cc-open="search"]').catch(e => {}); const open2 = await pg.locator("#view .o01cc-alts").count(); await click(pg, "#view .o01cn-meta").catch(e => {});
      const out2 = await pg.locator("#view .o01cc-alts").count();
      say(open2 === 1 && out2 === 0, `${tag} C2 a click outside closes the list`, { open: open2, after: out2 });
      /* a key refused, then saved */
      await click(pg, '#view [data-cc-open="search"]').catch(e => {});
      await pg.fill('#view [data-cc-key="pdl"]', "short-key-1").catch(e => {}); await click(pg, '#view [data-cc-save="pdl"]').catch(e => {}); await pg.waitForTimeout(300);
      const short = await ev(pg, () => (document.querySelector('#view [data-cc-row="pdl"] .o01cc-msg') || {}).textContent || "");
      say(short === "a key has 12 characters or more: this one is shorter, nothing was kept", `${tag} R5 a key shorter than 12 characters: the server's 422 sentence as it is`, short);
      await pg.fill('#view [data-cc-key="pdl"]', KEY_BAD).catch(e => {}); await click(pg, '#view [data-cc-save="pdl"]').catch(e => {}); await pg.waitForTimeout(300);
      const refused = await ev(pg, () => ({ msg: (document.querySelector('#view [data-cc-row="pdl"] .o01cc-msg') || {}).textContent || "", field: !!document.querySelector('#view [data-cc-key="pdl"]') }));
      say(refused && refused.msg === "People Data Labs refused the key: it is not valid (the setting PDL_API_URL answered 401)" && refused.field, `${tag} R5 C2 a refused key (422): the card says the server's sentence as it is and keeps the field`, refused);
      await pg.fill('#view [data-cc-key="pdl"]', KEY_OK).catch(e => {}); await pg.waitForTimeout(150); await shot(pg, "3-key-typed");
      const fw = await ev(pg, () => { const r = document.querySelector('#view [data-cc-row="pdl"]'), k = r && r.querySelector(".o01cc-key"); if (!k) return null; const rs = getComputedStyle(r); return { field: Math.round(k.getBoundingClientRect().width), inner: Math.round(r.getBoundingClientRect().width - parseFloat(rs.paddingLeft) - parseFloat(rs.paddingRight)) }; });
      say(fw && Math.abs(fw.field - fw.inner) <= 1, `${tag} V1 the key field with Save takes the provider block's full width`, fw);
      const tc = await ev(pg, () => { const e = document.querySelector('#view [data-cc-tc="pdl"]'); return e ? { hidden: e.hidden, text: e.textContent } : null; });
      say(tc && !tc.hidden && tc.text === "saving a key makes one test call: 1 credit", `${tag} R3 while a key is typed, the server's testCost shows under the field`, tc);
      await pg.press('#view [data-cc-key="pdl"]', "Enter").catch(e => {}); await pg.waitForTimeout(700); await shot(pg, "4-key-saved");
      const v1 = await rowsV1(pg, "search");
      say(v1ok(v1), `${tag} V1 two keys saved, the list open: each name on one line, text column 180 px or more, cost on 2 lines at most, actions right aligned, the message under the actions`, v1);
      const e1 = await edges(pg);
      say(Array.isArray(e1) && e1.length === 0, `${tag} V2 with the list open and two keys saved no button or chip passes its card's inner edge`, e1);
      const saved = await ev(pg, () => ({ msg: (document.querySelector('#view [data-cc-row="pdl"] .o01cc-msg') || {}).textContent || "", use: !!document.querySelector('#view [data-cc-use="pdl"]'), field: !!document.querySelector('#view [data-cc-key="pdl"]'), sub: (document.querySelector('#view [data-cc-row="pdl"] .t small') || {}).textContent || "" }));
      say(saved && saved.msg === "The key works" && saved.use && !saved.field && /••••a1b2/.test(saved.sub), `${tag} C2 a key saved: the server tested it, the card says "The key works", shows its last 4 and offers "Use"`, saved);
      const puts = S.bodies.filter(x => x.startsWith("PUT /pdl/key"));
      say(puts.length === 3 && puts.filter(x => x === `PUT /pdl/key ${JSON.stringify({ key: KEY_OK })}`).length === 1 && puts[2] === `PUT /pdl/key ${JSON.stringify({ key: KEY_OK })}`, `${tag} C7 the typed key went once, in the body of the PUT`, puts);
      const leak = await ev(pg, k => { const st = JSON.stringify({ ...localStorage }) + JSON.stringify({ ...sessionStorage }); const docs = (() => { try { return JSON.stringify(window.AppStore && window.AppStore.get ? window.AppStore.get("x.connections") : null); } catch (e) { return ""; } })(); return { html: document.documentElement.outerHTML.includes(k), storage: st.includes(k), store: String(docs).includes(k), inputs: [...document.querySelectorAll("input")].some(i => i.value.includes(k)) }; }, KEY_OK);
      say(saved && saved.msg === "The key works" && leak && !leak.html && !leak.storage && !leak.store && !leak.inputs && !logs.some(l => l.includes(KEY_OK) || l.includes(KEY_BAD)), `${tag} C7 the key is not in the page, its storage, the store or the console`, leak);
      /* test, use, remove */
      await pg.click('#view [data-cc-use="pdl"]').catch(e => {}); await pg.waitForSelector('#view [data-cc-open="search"][data-cc-pop]', { timeout: 1500 }).catch(e => {});
      const pop = await ev(pg, () => { const b = document.querySelector('#view [data-cc-open="search"]'); return b ? { pop: b.dataset.ccPop || "", name: (b.querySelector("b") || {}).textContent, anim: (b.getAnimations ? b.getAnimations() : []).map(a => a.id + ":" + a.effect.getTiming().duration).join(","), list: !!document.querySelector("#view .o01cc-alts") } : null; });
      await pg.waitForTimeout(700); await shot(pg, "5-in-use");
      say(pop && pop.name === "People Data Labs" && pop.pop === "1" && /o01cc-pop:420/.test(pop.anim) && !pop.list && S.bodies.includes(`PUT /default ${JSON.stringify({ kind: "people search", provider: "pdl" })}`), `${tag} R2 C2 C8 "Use" sends { kind: "people search", provider }, closes the list and gives the chip a short pop`, { pop, bodies: S.bodies.filter(x => x.includes("default")) });
      await pg.waitForTimeout(300); say(S.status >= 2, `${tag} C5 after "Use" the people search block reads its provider again (status asked again)`, { status: S.status });
      await click(pg, '#view [data-cc-open="search"]').catch(e => {});
      await click(pg, '#view [data-cc-test="renidly"]').catch(e => {}); await pg.waitForTimeout(300);
      const tested = await ev(pg, () => (document.querySelector('#view [data-cc-row="renidly"] .o01cc-msg') || {}).textContent || "");
      say(tested === "The key works" && S.calls.includes("POST /renidly/test"), `${tag} C7 a key tested on the server: "The key works"`, { tested, calls: S.calls });
      await click(pg, '#view [data-cc-del="renidly"]').catch(e => {}); await pg.waitForTimeout(300);
      const removed = await ev(pg, () => ({ field: !!document.querySelector('#view [data-cc-key="renidly"]'), use: !!document.querySelector('#view [data-cc-use="renidly"]') }));
      say(removed && removed.field && !removed.use && S.calls.includes("DELETE /renidly/key"), `${tag} C7 a key removed: the row offers the key field again`, { removed, calls: S.calls });
      /* CRM and messages */
      await click(pg, '#view [data-cc-open="crm"]').catch(e => {}); await pg.waitForTimeout(150); await shot(pg, "6-crm-open");
      const crm = await ev(pg, () => [...document.querySelectorAll('#view [data-cc-card="crm"] [data-cc-row]')].map(r => r.dataset.ccRow + ":" + ((r.querySelector(".o01cc-cur,.pill") || {}).textContent || "") + ":" + r.querySelectorAll("button,input").length));
      say(Array.isArray(crm) && crm.join("|") === "crm:In use:0|salesforce:Soon:0|hubspot:Soon:0" && await pg.locator("#view .o01cc-alts").count() === 1, `${tag} C2 CRM: CRM in use, Salesforce and HubSpot greyed "Soon", nothing to click; one list open at a time`, crm);
      await click(pg, '#view [data-cc-open="msg"]').catch(e => {}); await pg.waitForTimeout(150); await shot(pg, "7-messages-open");
      const msg = await ev(pg, () => [...document.querySelectorAll('#view [data-cc-card="msg"] [data-cc-row]')].map(r => r.dataset.ccRow + ":" + ((r.querySelector(".o01cc-cur,.pill") || {}).textContent || "") + ":" + r.querySelectorAll("button,input").length));
      say(Array.isArray(msg) && msg.join("|") === "unipile:In use:1|linkup:Soon:0", `${tag} R1 C2 LinkedIn messages: Unipile in use (its Test, as can says), Linkup "Soon"`, msg);
      const uni = await ev(pg, () => (document.querySelector('#view [data-cc-row="unipile"] .t small') || {}).textContent || "");
      say(uni === "Key set on the server · billed for each connected account", `${tag} R3 a key from a setting of the server: "Key set on the server", then the server's cost`, uni);
      const soonImg = await ev(pg, () => getComputedStyle(document.querySelector('#view [data-cc-row="linkup"] img')).filter);
      say(/grayscale/.test(String(soonImg)), `${tag} C2 a provider Moonshine cannot use yet is greyed`, soonImg);
      await pg.keyboard.press("Escape"); await pg.waitForTimeout(250);
      /* C6 with events: the history of today (real) or the sample events */
      const td2 = await ev(pg, () => { const t = document.querySelector("#view .o01cn-today"); const evs = [...t.querySelectorAll(".o01cc-ev")]; return { n: evs.length, first: (evs[0] && evs[0].querySelector("b") || {}).textContent || "" }; });
      say(td2 && td2.n >= 1 && (mode === "sample" || /Provider changed|Key saved/.test(td2.first)), `${tag} C6 the newest event of today comes first on the line`, td2);
      /* C9: the tabs, the banner, Connect an account, Test all */
      await click(pg, '#view [data-cn-tab="team"]').catch(e => {});
      const tm = { on: await pg.locator('#view [data-cn-tab="team"].on').count(), cards: await pg.locator("#view .o01cn-card").count(), list: await pg.locator("#view .o01cn-team, #view [data-rt-row], #view [data-rt-off]").count() };
      say(tm.on === 1 && tm.cards === 0 && tm.list >= 1, `${tag} C9 the Team tab is the team list`, tm);
      await click(pg, '#view [data-cn-tab="history"]').catch(e => {});
      say(await pg.locator("#view .o01cn-evs").count() === 1, `${tag} C9 the History tab is the history`, await pg.locator("#view .o01cn-evs").count());
      await click(pg, '#view [data-cn-tab="mine"]').catch(e => {});
      await click(pg, '.top [data-cn-top="connect"]').catch(e => {});
      say(await pg.locator(".o01cn-sheet").count() === 1, `${tag} C9 "Connect an account" opens its window`, await pg.locator(".o01cn-sheet").count());
      await pg.keyboard.press("Escape"); await pg.waitForTimeout(300);
      say(errs.length === 0, `${tag} 0 page errors (admin)`, errs);
    } catch (e) { say(false, `${tag} admin run`, String(e).slice(0, 300)); }
    await ctx.close(); }
  /* ---- a person who may not write ---- */
  { const { pg, ctx, errs, S } = await page(mode, vp, { canWrite: false, noKey: true, psLive: false, liOff: true });
    try {
      const na = await ev(pg, () => { const c = document.querySelector('#view [data-cc-card="search"]'), p = c && c.querySelector("header .pill"); return { pill: p ? p.textContent.trim() : "", warn: !!(p && p.classList.contains("t-warn")), lines: [...c.querySelectorAll(".o01cn-w .t small")].map(x => x.textContent), signIn: c.querySelectorAll("[data-cn-connect],[data-cn-lic],[data-cn-olc],.o01cn-note").length, ask: c.querySelectorAll("[data-cc-ps] [data-cn-req]").length }; });
      say(na && na.pill === "No key yet" && na.warn && na.lines.join("|") === "An admin sets the key|An admin sets the key" && na.signIn === 0 && na.ask === 1, `${tag} V3 V4 no usable key, not an admin: the search card's pill "No key yet" (warning), its lines "An admin sets the key", no sign-in button or note, "Ask the firm" shown`, na);
      const e2 = await edges(pg); await shot(pg, "11-no-key-not-admin");
      say(Array.isArray(e2) && e2.length === 0, `${tag} V2 not an admin, no key, search off: no button or chip passes its card's inner edge`, e2);
      await click(pg, '#view [data-cc-open="search"]').catch(e => {});
      const ro = await ev(pg, () => ({ inputs: document.querySelectorAll("#view .o01cc-alts input").length, use: document.querySelectorAll("#view .o01cc-alts [data-cc-use],#view .o01cc-alts [data-cc-del],#view .o01cc-alts [data-cc-save]").length, adm: (document.querySelector("#view .o01cc-alts [data-cc-adm]") || {}).textContent || "", rows: [...document.querySelectorAll("#view .o01cc-alts [data-cc-row]")].map(r => r.dataset.ccRow + ":" + (r.querySelector(".t small") || {}).textContent) }));
      await shot(pg, "10-not-admin");
      say(ro && ro.inputs === 0 && ro.use === 0 && ro.adm === "only an admin of the firm can change a provider's key or default" && ro.rows.length === 2, `${tag} R4 C2 a person who is not an admin sees the states and the server's me.reason, no field, no "Use"`, ro);
      say(errs.length === 0 && !S.calls.some(c => !c.startsWith("GET")), `${tag} 0 page errors, no write call (not an admin)`, { errs, calls: S.calls });
    } catch (e) { say(false, `${tag} not-admin run`, String(e).slice(0, 300)); }
    await ctx.close(); }
  if (mode === "real") { const { pg, ctx, errs } = await page(mode, vp, { bare: true, store: `cce${Date.now() % 1000000}` });
    try { await pg.waitForSelector("#view [data-cn-state]", { timeout: 4000 }).catch(e => {});
      const cleared = await ev(pg, () => { const d = window.AppStore && AppStore.get && AppStore.get("x.connections"); if (!d || !Array.isArray(d.log)) return -1; const n = d.log.length; d.log.length = 0; return n; }); /* an empty history: the store scope of this page may hold lines of earlier runs */
      await click(pg, '#view [data-cn-tab="history"]').catch(e => {});
      const em = await ev(pg, () => { const p = document.querySelector("#view .o01cn-empty"), c = p && p.closest(".card"), h = c && c.querySelector("h3"); if (!p || !h) return { p: !!p, h: !!h, rows: document.querySelectorAll("#view .o01cn-er").length, st: (document.querySelector("#view .scr") || {}).dataset?.st }; const r = document.createRange(); r.selectNodeContents(p); return { text: Math.round(r.getBoundingClientRect().left * 10) / 10, title: Math.round(h.getBoundingClientRect().left * 10) / 10 }; });
      say(em && Math.abs(em.text - em.title) <= 1 && cleared >= 0, `${tag} V6 the empty line of the History card starts at its title's left edge (1 px)`, em);
      say(errs.length === 0, `${tag} 0 page errors (empty history)`, errs);
    } catch (e) { say(false, `${tag} empty run`, String(e).slice(0, 300)); }
    await ctx.close(); }
  { const { pg, ctx, errs } = await page(mode, vp, { storeReady: false, noKey: true });
    try {
      const ad = await ev(pg, () => [...document.querySelectorAll('#view [data-cc-card="search"] .o01cn-w .t small')].map(x => x.textContent).join("|"));
      say(ad === "Type the key of renidly|Type the key of renidly", `${tag} V3 no usable key, an admin: the search card's lines say "Type the key of renidly"`, ad);
      await click(pg, '#view [data-cc-open="search"]').catch(e => {});
      const sr = await ev(pg, () => ({ inputs: document.querySelectorAll("#view .o01cc-alts input").length, line: (document.querySelector("#view .o01cc-alts [data-cc-store]") || {}).textContent || "" }));
      await shot(pg, "8-store-not-ready");
      say(sr && sr.inputs === 0 && sr.line === "the keys cannot be kept on this server: it has no database", `${tag} R4 a store that is not ready: the server's store.reason in one line, no key field`, sr);
      say(errs.length === 0, `${tag} 0 page errors (store not ready)`, errs);
    } catch (e) { say(false, `${tag} store run`, String(e).slice(0, 300)); }
    await ctx.close(); }
  { const { pg, ctx, errs, S } = await page(mode, vp, { unread: true });
    try { await click(pg, '#view [data-cc-open="search"]').catch(e => {});
      const ur = await ev(pg, () => ({ sub: (document.querySelector('#view [data-cc-row="pdl"] .t small') || {}).textContent || "", field: !!document.querySelector('#view [data-cc-key="pdl"]'), del: !!document.querySelector('#view [data-cc-del="pdl"]') }));
      say(ur && ur.sub.startsWith("Cannot be read: the key typed here cannot be read on this server") && ur.field && ur.del, `${tag} R3 "cannot be read": the state in words, the server's reason, the key field and remove`, ur);
      await pg.fill('#view [data-cc-key="pdl"]', KEY_OK).catch(e => {}); await click(pg, '#view [data-cc-save="pdl"]').catch(e => {}); await shot(pg, "9-cannot-be-read-warning");
      const w1 = await ev(pg, () => ({ warn: (document.querySelector('#view [data-cc-row="pdl"] [data-cc-warn]') || {}).textContent || "", kept: (document.querySelector('#view [data-cc-key="pdl"]') || {}).value ? true : false }));
      const sent1 = S.bodies.filter(x => x.startsWith("PUT /pdl/key")).length;
      say(w1 && w1.warn.startsWith("typing a key here replaces the key typed on another server") && w1.kept && sent1 === 0, `${tag} R3 the server's warning shows BEFORE the key is sent (first Save sends nothing)`, { w1, sent1 });
      await click(pg, '#view [data-cc-save="pdl"]').catch(e => {}); await pg.waitForTimeout(300);
      const sent2 = S.bodies.filter(x => x.startsWith("PUT /pdl/key")).length, after = await ev(pg, () => (document.querySelector('#view [data-cc-row="pdl"] .o01cc-msg') || {}).textContent || "");
      say(sent2 === 1 && after === "The key works", `${tag} R3 Save a second time sends the key once`, { sent2, after });
      say(errs.length === 0, `${tag} 0 page errors (cannot be read)`, errs);
    } catch (e) { say(false, `${tag} unread run`, String(e).slice(0, 300)); }
    await ctx.close(); }
  /* ---- a server without the routes (404) ---- */
  { const { pg, ctx, errs } = await page(mode, vp, { none: true });
    try {
      const ch = await ev(pg, () => ((document.querySelector('#view [data-cc-open="search"] b') || {}).textContent || ""));
      await click(pg, '#view [data-cc-open="search"]').catch(e => {});
      const nf = await ev(pg, () => ({ inputs: document.querySelectorAll("#view .o01cc-alts input").length, adm: (document.querySelector("#view .o01cc-alts [data-cc-adm]") || {}).textContent || "", rows: [...document.querySelectorAll("#view .o01cc-alts [data-cc-row]")].map(r => r.dataset.ccRow) }));
      say(ch === "renidly" && nf && nf.inputs === 0 && nf.rows.join("|") === "renidly|pdl" && /set on the server/.test(nf.adm), `${tag} C7 a 404 server: the card draws from the people search status (renidly) and offers no key field`, { ch, nf });
      say(errs.length === 0, `${tag} 0 page errors (404 server)`, errs);
    } catch (e) { say(false, `${tag} 404 run`, String(e).slice(0, 300)); }
    await ctx.close(); }
  /* ---- reduce motion ---- */
  { const { pg, ctx } = await page(mode, vp, { reduce: true });
    try { await click(pg, '#view [data-cc-open="search"]').catch(e => {});
      const an = await ev(pg, () => { const a = document.querySelector("#view .o01cc-alts"); return a ? getComputedStyle(a).animationName : null; });
      say(an === "none", `${tag} C8 with reduce motion the list comes without motion`, an);
      await pg.fill('#view [data-cc-key="pdl"]', KEY_OK).catch(e => {}); await pg.press('#view [data-cc-key="pdl"]', "Enter").catch(e => {}); await pg.waitForTimeout(600);
      await click(pg, '#view [data-cc-use="pdl"]').catch(e => {}); await pg.waitForTimeout(100);
      const rp = await ev(pg, () => { const b = document.querySelector('#view [data-cc-open="search"]'); return b ? { name: (b.querySelector("b") || {}).textContent, anim: (b.getAnimations ? b.getAnimations() : []).map(a => a.id).join(",") } : null; });
      say(rp && rp.name === "People Data Labs" && !/o01cc-pop/.test(rp.anim), `${tag} C8 with reduce motion "Use" gives no pop`, rp);
    } catch (e) { say(false, `${tag} reduce run`, String(e).slice(0, 300)); }
    await ctx.close(); }
}
console.log("RESULT " + (bad ? `${bad} of ${n} steps BAD` : `all ${n} steps OK`));
clearTimeout(kill); await b.close(); process.exit(bad ? 1 : 0);
