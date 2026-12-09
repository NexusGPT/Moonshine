// anywhere"), Team and Connections are real ("You have all the members and all the teams in CRM") and accounts that are not connected stand out
// ("A lot of people haven't connected their account (technically nobody did) we need to highlight it").
// Every page is opened with the store ON and nopdl=1. This test answers every /api route itself, so nothing reaches a server:
//   GET /api/v3/crm          the scenario's mode answer (part A: { mode: "real", available: false, reason: "CRM is not connected" })
//   GET /api/v3/state          an empty store, signed in as the invented person noa.vermeer@example.test; PUTs kept in memory
//   GET /api/v3/crm/team     part B: 6 invented people in 2 teams (the signed-in person is one of them); counted in every part
//   other /api/v3/crm/*      counted; part A must call none. Unipile accounts and Outlook status: the scenario's answer.
//   every other /api route           503; every request that leaves localhost is aborted and counted
// A. Real mode, CRM not connected, nothing connected: the 17 screens. Per screen: page errors, "sample" tags, invented names (read at run
//    time from the sample page: people, companies, needs, clients, the members of the kit, the sample signed-in person), CRM data calls, a
//    capture at 1440 wide. Plus: the sidebar shows the signed-in person with "No team yet"; Connections opens with the state in words and
//    numbers; "Not connected" is a warning label; no invented figure; the Team tab and the Team screen show only you and the line that says
//    why; Test all says nothing is connected; Criteria says a need is required.
// B. Real mode, CRM connected, the team route answers; you have LinkedIn and Outlook connected: the Team screen and the Team tab of
//    Connections list the 6 people in 2 teams named after their partner, roles Partner / Senior member / member, the 5 others "Not connected";
//    the filter "Not connected" lists them first; the state line counts 1 of 6.
// Static files: served by this test from public/ (NOSAMPLE_PUB=<folder> serves another copy, used to prove the check red on older files).
// NOSAMPLE_DATA_JS=<file> serves that file in place of app/ui/data.js. OUT=<folder> writes captures/ and screens.json there.
import "./lib/env.mjs";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
const here = path.dirname(fileURLToPath(import.meta.url)), PUB = path.resolve(process.env.NOSAMPLE_PUB || path.join(here, "../../public"));
const OUT = process.env.OUT || ""; if (OUT) fs.mkdirSync(path.join(OUT, "captures"), { recursive: true });
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".json": "application/json", ".woff2": "font/woff2", ".ico": "image/x-icon" };
let srv = null, BASE = process.env.APP_BASE;
if (!BASE) {
  srv = http.createServer((q, r) => {
    const u = decodeURIComponent(new URL(q.url, "http://x").pathname), f = path.join(PUB, u);
    if (!f.startsWith(PUB) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end("no"); }
    r.writeHead(200, { "content-type": TYPES[path.extname(f)] || "application/octet-stream", "cache-control": "no-store" }); fs.createReadStream(f).pipe(r);
  });
  await new Promise(ok => srv.listen(0, "127.0.0.1", ok));
  BASE = `http://127.0.0.1:${srv.address().port}/app/ui/index.html`;
}
const pw = await import("playwright");
const b = await (pw.default || pw).chromium.launch({ headless: true });
const kill = setTimeout(() => { console.log("HARD TIMEOUT"); process.exit(3); }, 300000);
let bad = 0; const say = (ok, l, x) => { if (!ok) bad++; console.log((ok ? "OK  " : "BAD ") + l + (x === undefined ? "" : " " + JSON.stringify(x).slice(0, 600))); };
const DATAJS = process.env.NOSAMPLE_DATA_JS ? fs.readFileSync(process.env.NOSAMPLE_DATA_JS, "utf8") : null;
const ME = { userId: "u-test", email: "noa.vermeer@example.test" };
/* six invented people, two teams; the signed-in person is a member of the first team. As the server answers since 6 Dec: no email, and the flag me on the signed-in person */
const TEAM = { mode: "real", available: true, total: 6,
  people: [
    { id: "d1", firstName: "Ilse", lastName: "Brandwijk", role: "director", managerId: null, team: "d1", me: false },
    { id: "s1", firstName: "Ruben", lastName: "Oostkamp", role: "senior_member", managerId: "d1", team: "d1", me: false },
    { id: "b1", firstName: "Noa", lastName: "Vermeer", role: "member", managerId: "s1", team: "d1", me: true },
    { id: "d2", firstName: "Joris", lastName: "Kalmthout", role: "director", managerId: null, team: "d2", me: false },
    { id: "b2", firstName: "Mira", lastName: "Zonhoven", role: "member", managerId: "d2", team: "d2", me: false },
    { id: "b3", firstName: "Thijs", lastName: "Lommelaar", role: "member", managerId: "d2", team: "d2", me: false },
  ],
  teams: [{ id: "d1", partnerId: "d1", name: "Ilse Brandwijk", members: ["d1", "s1", "b1"] }, { id: "d2", partnerId: "d2", name: "Joris Kalmthout", members: ["d2", "b2", "b3"] }] };
/* part U: the month's paid searches; 7 invented records, 23 profiles, one of them by another person */
const USAGE = { fail: "", records: [] };
const seedUsage = () => { USAGE.fail = ""; USAGE.records = [3, 5, 2, 5, 1, 4, 3].map((n, i) => ({ at: new Date(Date.UTC(2026, 11, 1 + i, 9, 30)).toISOString(), userId: i === 2 ? "u-other" : ME.userId, size: 5, profiles: n, total: 40, status: 200, ms: 800 })); };
const PARTS = {
  A: { mode: { mode: "real", available: false, reason: "CRM is not connected" }, unipile: { accounts: [] }, outlook: { connected: false, account: null, since: null } },
  B: { mode: { mode: "real", available: true, reason: null }, unipile: { accounts: [{ id: "acc-1", provider: "LINKEDIN", name: "Noa Vermeer", status: "connected", since: "2026-12-01" }] }, outlook: { connected: true, account: "noa.vermeer@example.test", since: "2026-12-01" } },
};
async function page(part) {
  const pg = await b.newPage({ viewport: { width: 1440, height: 900 } }); pg.setDefaultTimeout(6000);
  const o = { pg, errs: [], outside: [], crmData: [], team: 0, toasts: [], usage: 0 };
  pg.on("pageerror", e => o.errs.push(String(e.message).slice(0, 200)));
  pg.on("request", r => { const u = new URL(r.url()); if (!/^(localhost|127\.0\.0\.1)$/.test(u.hostname) && !/^(data|blob):/.test(r.url())) o.outside.push(r.url()); });
  await pg.route(u => !/^(localhost|127\.0\.0\.1)$/.test(new URL(u).hostname), r => r.abort());
  if (DATAJS) await pg.route(u => new URL(u).pathname.endsWith("/app/ui/data.js"), r => r.fulfill({ status: 200, contentType: "text/javascript", body: DATAJS }));
  if (part) {
    const S = PARTS[part];
    await pg.route(u => new URL(u).pathname.startsWith("/api/"), r => {
      const q = r.request(), p = new URL(q.url()).pathname, m = q.method(), J = (s, v) => r.fulfill({ status: s, contentType: "application/json", body: JSON.stringify(v) });
      if (p === "/api/v3/crm") return J(200, S.mode);
      if (p === "/api/v3/copy/team") return J(200, { people: [], teams: [], total: 0, at: null }); /* the copy holds no team in these parts, so the page falls back to the faked live read below (team-copy, 6 Dec) */
      if (p === "/api/v3/crm/team") { o.team++; o.crmData.push(m + " " + p); return J(200, S.mode.available ? TEAM : { mode: "real", available: false, reason: S.mode.reason }); }
      if (p.startsWith("/api/v3/crm/")) { o.crmData.push(m + " " + p); return J(200, S.mode.available ? { mode: "real", available: true, total: 0, needs: [], people: [], clients: [], history: [] } : { mode: "real", available: false, reason: S.mode.reason }); }
      if (p === "/api/v3/state" && m === "GET") return J(200, { docs: {}, at: {}, me: ME });
      if (p.startsWith("/api/v3/state/") && m === "GET") return J(404, { error: { code: "not-found", message: "no document under this key" } });
      if (p.startsWith("/api/v3/state/") && m === "PUT") return J(200, { ok: true, at: "t1" });
      if (p === "/api/v3/unipile/accounts") return J(200, S.unipile);
      if (p === "/api/v3/outlook/status") return J(200, S.outlook);
      if (p === "/api/v3/people-search/status") return J(200, { live: false, cap: 5 });
      /* the month's paid searches, answered from USAGE (part U); a paid search adds one record of the profiles it returns, as the server does */
      if (p === "/api/v3/people-search/usage") { o.usage++; if (USAGE.fail) return J(503, { error: { code: "unavailable", message: USAGE.fail } }); const r = USAGE.records; return J(200, { month: "2026-12", calls: r.length, profiles: r.reduce((n, x) => n + x.profiles, 0), last: r.slice(-20).reverse() }); }
      if (p === "/api/v3/people-search" && m === "POST") { USAGE.records.push({ at: new Date().toISOString(), userId: ME.userId, size: 5, profiles: 5, total: 40, status: 200, ms: 900 }); return J(200, { source: "people-data-labs", live: true, total: 40, cap: 5, people: [] }); }
      return J(503, { error: { code: "unavailable", message: "the service is not reached in this test" } });
    });
  }
  return o;
}
const open = async (part, q, wait = 1200) => { const o = await page(part); await o.pg.goto(BASE + `?${q}&nopdl=1&chrome=0`, { waitUntil: "load" }); await o.pg.waitForTimeout(wait); return o; };
const shot = async (o, name) => { if (!OUT) return ""; const f = path.join(OUT, "captures", name + ".png"); await o.pg.screenshot({ path: f, fullPage: true }); return f; };
const text = o => o.pg.evaluate(() => document.body.innerText || "");
/* a figure with no real source: limits, counters, credits, sends */
const FIG = /InMail credits|credits left|Limit reached today|Need a sign-in|Sends this week|Accounts working|invitations today|messages today|\bof 80\b|\bof 150\b|\bof 300\b/i;

/* ---- the invented names, read from the sample page ---- */
const S0 = await page(null);
await S0.pg.goto(BASE + "?view=o01-home&nostore=1&nopdl=1&chrome=0", { waitUntil: "load" }); await S0.pg.waitForTimeout(800);
const NAMES = await S0.pg.evaluate(() => {
  const K = window.APP, D = window.DATA || {}, T = window.TEAM || {}, out = new Map(), add = (v, kind) => { const s = String(v || "").trim(); if (s.length >= 4 && !out.has(s)) out.set(s, kind); };
  (D.people || []).forEach(p => { add(p.name, "person"); const c = (p.positions || [])[0]; if (c) add(c.company, "company"); });
  (K && K.NEEDS ? K.NEEDS() : []).forEach(n => { add(n.need, "need"); add(n.client, "client"); (n.own || []).forEach(o => add(o.n || o.name, "member")); });
  (T.members || []).filter(o => !o.me).forEach(o => add(o.n || o.name, "member"));
  if (T.partner) add(T.partner.n, "partner");
  if (D.need) { add(D.need.title, "need"); add(D.need.client, "client"); }
  if (D.home && D.home.member) add(D.home.member, "signed-in sample");
  return [...out.entries()];
});
await S0.pg.close();
say(NAMES.length >= 10, "the invented names are read from the sample page", { count: NAMES.length });

/* ---- A: every screen, real mode, nothing connected ---- */
const SCREENS = [
  ["Home", "o01-home"], ["Dashboard", "o01-dash"], ["Needs", "o01-needs"], ["New need", "o01-newneed"], ["Need", "o01-need"],
  ["New search", "o01-search"], ["Searches", "o01-searches"], ["People", "o01-people"], ["Criteria", "o01-criteria"],
  ["Sequences", "o01-sequences"], ["Inbox", "o01-inbox"], ["Connections", "o01-connections"], ["Team", "o01-team"],
  ["Person panel", "o01-person"], ["Profile", "o01-profile"], ["Welcome", "o01-welcome"],
];
const rows = [];
for (const [label, view] of SCREENS) {
  const o = await open("A", `view=${view}`);
  const r = await o.pg.evaluate(names => {
    const vis = e => { const s = getComputedStyle(e), b = e.getBoundingClientRect(); return s.display !== "none" && s.visibility !== "hidden" && b.width > 0 && b.height > 0; };
    const tags = [...document.querySelectorAll("body *")].filter(e => vis(e) && (/^sample$/i.test((e.textContent || "").trim()) && ![...e.children].some(c => /^sample$/i.test((c.textContent || "").trim()))));
    const txt = document.body.innerText || "", esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const shown = names.filter(([n]) => new RegExp("(^|[^\\p{L}\\p{N}])" + esc(n) + "($|[^\\p{L}\\p{N}])", "iu").test(txt)).map(([n, k]) => `${k}: ${n}`);
    const h = document.querySelector("#view h1, main h1, h1"), real = !!(window.O01X && window.O01X.real), bo = window.O01X && window.O01X.crm;
    const me = document.querySelector(".side .me, .me"), mb = me && me.querySelector("b"), ms = me && me.querySelector("small");
    return { tags: tags.length, tagAt: tags.slice(0, 4).map(e => (e.parentElement && e.parentElement.innerText || "").replace(/\s+/g, " ").slice(0, 90)), shown, h1: h ? h.innerText.replace(/\s+/g, " ").slice(0, 80) : "", real, crm: bo ? { available: bo.available, reason: bo.reason } : null, notConnected: /The CRM is not connected/i.test(txt), me: me ? { name: mb && mb.textContent, sub: ms && ms.textContent } : null };
  }, NAMES);
  const cap = await shot(o, `${view}-1440`);
  const row = { screen: label, view, errors: o.errs, sampleTags: r.tags, tagAt: r.tagAt, names: r.shown, crmCalls: o.crmData, outside: o.outside.length, h1: r.h1, real: r.real, crm: r.crm, saysNotConnected: r.notConnected, me: r.me, capture: cap };
  rows.push(row);
  say(r.real === true && r.crm && r.crm.available === false, `A ${label}: real mode, CRM not available`, { real: r.real, crm: r.crm });
  say(o.errs.length === 0, `A ${label}: no page error`, o.errs.slice(0, 3));
  say(r.tags === 0, `A ${label}: no "sample" tag`, { tags: r.tags, at: r.tagAt });
  say(r.shown.length === 0, `A ${label}: no invented name`, r.shown.slice(0, 12));
  say(o.crmData.length === 0, `A ${label}: no CRM data route called`, o.crmData.slice(0, 4));
  say(o.outside.length === 0, `A ${label}: no request leaves localhost`, o.outside.slice(0, 2));
  if (r.me) say(r.me.name === "Noa Vermeer" && /No team yet/.test(r.me.sub || ""), `A ${label}: the sidebar shows the signed-in person and "No team yet"`, r.me);
  else say(false, `A ${label}: the sidebar shows the signed-in person`, "no .me element");
  await o.pg.close();
}

/* ---- A: Connections, Team, Criteria in detail ---- */
{ const o = await open("A", "view=o01-connections", 1600);
  const r = await o.pg.evaluate(() => {
    const view = document.querySelector("#view .o01cn"), first = view && view.firstElementChild, st = document.querySelector("[data-cn-state]");
    const offPills = [...document.querySelectorAll(".o01cn-card .o01cn-st")].filter(e => /Not connected/.test(e.textContent)).map(e => e.className);
    return { firstIsState: !!(first && first.matches("[data-cn-state]")), state: st ? st.innerText.replace(/\s+/g, " ") : null, label: st ? (st.querySelector(".pill") || {}).className : null, offPills };
  });
  const t = await text(o);
  say(r.firstIsState, "A Connections: the first thing on the page is the state of the accounts", r);
  say(!!r.state && /You have not connected an account yet|Nobody has connected an account yet/.test(r.state) && /LinkedIn 0 of 1/.test(r.state), "A Connections: the state says it in words and numbers", r.state);
  say(!!r.label && /t-warn/.test(r.label), "A Connections: the state carries a filled warning label", r.label);
  say(r.offPills.length >= 3 && r.offPills.every(c => /t-warn/.test(c)), "A Connections: each \"Not connected\" account is a warning label, not grey", r.offPills);
  say(!/not connected \(test\)|the service is not reached in this test|the CRM did not answer: the CRM is not connected/i.test(t), "A Connections: plain states, no server message", (t.match(/[^\n]*(not reached in this test|did not answer: CRM)[^\n]*/i) || [""])[0]);
  say(!FIG.test(t), "A Connections, My accounts: no invented figure", (t.match(FIG) || [""])[0]);
  await shot(o, "A-connections-mine");
  await o.pg.click("[data-cn-top=test], .top [data-cn-top=test]").catch(() => {}); await o.pg.waitForTimeout(900);
  const toast = await text(o);
  say(/Nothing to test: no account is connected yet/.test(toast) && !/Sample result/.test(toast), "A Connections: Test all says nothing is connected, no sample result", (toast.match(/[^\n]*(Nothing to test|Sample result)[^\n]*/) || [""])[0]);
  await o.pg.click("[data-cn-tab=team]", { timeout: 2000 }).catch(() => {}); await o.pg.waitForTimeout(900);
  const tm = await o.pg.evaluate(() => ({ rows: document.querySelectorAll("[data-rt-row]").length, why: (document.querySelector("[data-rt-off]") || {}).innerText || "", link: !!document.querySelector('[data-rt-off] [data-go="o01-connections"]'), me: !!document.querySelector("[data-rt-row] em") }));
  const tt = await text(o);
  say(tm.rows === 1 && tm.me, "A Connections, Team tab: only you", tm);
  say(/The CRM is not connected, so the team list is not read\./.test(tm.why) && tm.link, "A Connections, Team tab: the line that says why, with a link to the CRM card", tm);
  say(!FIG.test(tt), "A Connections, Team tab: no invented figure", (tt.match(FIG) || [""])[0]);
  await shot(o, "A-connections-team");
  say(o.errs.length === 0 && o.team === 0, "A Connections: no page error, the team route is not called", { errs: o.errs.slice(0, 2), team: o.team });
  await o.pg.close(); }
{ const o = await open("A", "view=o01-team", 1400);
  const tm = await o.pg.evaluate(() => ({ rows: document.querySelectorAll("[data-rt-row]").length, why: (document.querySelector("[data-rt-off]") || {}).innerText || "", nc: [...document.querySelectorAll("[data-rt-row] .pill")].map(e => e.className + "|" + e.textContent) }));
  const t = await text(o);
  say(tm.rows === 1 && /The CRM is not connected, so the team list is not read\./.test(tm.why), "A Team: only you, and the line that says why", tm);
  say(tm.nc.length === 3 && tm.nc.every(x => /t-warn/.test(x) && /Not connected/.test(x)), "A Team: your three accounts read \"Not connected\" in the warning style", tm.nc);
  say(!FIG.test(t), "A Team: no invented figure", (t.match(FIG) || [""])[0]);
  await shot(o, "A-team"); await o.pg.close(); }
{ const o = await open("A", "view=o01-criteria");
  const ok = await o.pg.evaluate(() => !!document.querySelector("[data-cr-noneed]") && !document.querySelector(".o01cr-c, [data-cr-crit]"));
  const t = await text(o);
  say(ok && /Criteria belong to a need/.test(t) && !/Master or equivalent|5 years contract or claim/.test(t), "A Criteria: no criterion from the data file, an empty state that says a need is required", { ok });
  await shot(o, "A-criteria"); await o.pg.close(); }

/* ---- A: Save search from a pasted job description, nothing typed, real mode with no need (screen.js reads the data file's need only
   when it exists): no page error, a search is kept ---- */
{ const o = await open("A", "view=o01-search&state=jd", 1200);
  /* one invented need, made in the page as New need would keep it (the store of this test is empty) */
  await o.pg.evaluate(() => { const X = window.O01X; X.needs.push({ need: "Invented role", client: "Invented client", i: 0, g: 0, own: [], found: 0, kept: 0, contacted: 0, replied: 0, interview: 0, submitted: 0, domain: "", tone: "ink", clientTeam: "", critOK: { at: new Date().toISOString(), by: "test" } }); X.open = X.needs[0]; window.APP.setState("jd"); });
  await o.pg.waitForTimeout(500);
  await o.pg.click('[data-s-jd="paste"]', { timeout: 2000 }).catch(() => {}); await o.pg.waitForTimeout(400);
  const before = await o.pg.evaluate(() => (window.O01X.searches || []).length), ta = await o.pg.evaluate(() => { const t = document.querySelector("[data-s-jdq]"); return t ? t.value : null; });
  const run = o.pg.locator("[data-s-run]").last() /* the button of the job description window */, can = await run.count() ? await run.isEnabled() : false;
  /* the search screen's rule since 5 Dec: with nothing typed there is nothing to save, so the button is off; with a text it saves */
  await o.pg.fill("[data-s-jdq]", "Invented job description: a tender manager for public works, five years of experience, French.").catch(() => {}); await o.pg.waitForTimeout(350);
  const can2 = await run.count() ? await run.isEnabled() : false;
  if (can2) await run.click({ timeout: 2000 }).catch(() => {}); await o.pg.waitForTimeout(1200);
  /* part F: since part E the sheet's button reads the text into the box of the screen and the search is kept at "Run the search"
     (screen.js, data-s-go; above 250 people one more confirm, data-s-gook). On the page of e8c3666 neither button exists and nothing changes. */
  await o.pg.waitForSelector("[data-s-go]", { timeout: 8000 }).catch(() => {});
  if (await o.pg.locator("[data-s-go]").count()) { await o.pg.click("[data-s-go]", { timeout: 2000 }).catch(() => {}); await o.pg.waitForTimeout(400); }
  if (await o.pg.locator("[data-s-gook]").count()) { await o.pg.click("[data-s-gook]", { timeout: 2000 }).catch(() => {}); await o.pg.waitForTimeout(400); }
  await o.pg.waitForTimeout(800);
  const after = await o.pg.evaluate(() => (window.O01X.searches || []).length);
  say(ta === "" && !can && can2 && after === before + 1 && o.errs.length === 0, "A New search, pasted job description: nothing typed keeps Save search off; with a text it saves, with no page error", { textarea: ta, buttonEmpty: can, buttonTyped: can2, errs: o.errs.slice(0, 2), searches: [before, after] });
  await shot(o, "A-search-paste"); await o.pg.close(); }

/* ---- B: CRM connected, the team route answers ---- */
{ const o = await open("B", "view=o01-team", 1800);
  const r = await o.pg.evaluate(() => ({ rows: [...document.querySelectorAll("[data-rt-row]")].map(e => e.innerText.replace(/\s+/g, " ")), groups: [...document.querySelectorAll(".o01rt-g")].map(e => e.innerText.replace(/\s+/g, " ")), me: (document.querySelector(".me small") || {}).textContent, meTitle: (document.querySelector(".me small") || { getAttribute: () => null }).getAttribute("title"), meCut: (() => { const e = document.querySelector(".me small"); return e ? e.scrollWidth > e.clientWidth && getComputedStyle(e).textOverflow === "ellipsis" : false; })(), meName: (document.querySelector(".me b") || {}).textContent, why: !!document.querySelector("[data-rt-off]") }));
  say(r.rows.length === 6 && !r.why, "B Team: the 6 people of the team route", { n: r.rows.length });
  say(r.groups.length === 2 && /Team Ilse Brandwijk/.test(r.groups[0]) && /Team Joris Kalmthout/.test(r.groups[1]), "B Team: 2 teams, named after their partner", r.groups);
  const all = r.rows.join(" | ");
  say(/Ilse Brandwijk[^|]*Partner/.test(all) && /Ruben Oostkamp[^|]*Senior member/.test(all) && /Mira Zonhoven[^|]*member/.test(all), "B Team: roles Partner, Senior member, member", r.rows.slice(0, 3));
  const meRow = r.rows.find(x => /Noa Vermeer/.test(x)) || "", others = r.rows.filter(x => !/Noa Vermeer/.test(x));
  say(/you/.test(meRow) && (meRow.match(/Connected/g) || []).length === 3 && !/Not connected/.test(meRow), "B Team: your LinkedIn, Outlook and CRM read Connected", meRow);
  say(others.length === 5 && others.every(x => (x.match(/Not connected/g) || []).length === 2), "B Team: the 5 others read \"Not connected\" for LinkedIn and Outlook", others.slice(0, 2));
  say(r.meName === "Noa Vermeer" && /member · Ilse Brandwijk team/.test(r.me || ""), "B the sidebar shows the person from CRM with role and team", { name: r.meName, sub: r.me });
  say(r.meTitle === r.me && r.meCut, "B the sidebar line is cut with an ellipsis and its full text is in the title", { title: r.meTitle, cut: r.meCut });
  await shot(o, "B-team");
  await o.pg.click("[data-rt-filter]", { timeout: 2000 }).catch(() => {}); await o.pg.waitForTimeout(500);
  const f = await o.pg.evaluate(() => ({ rows: [...document.querySelectorAll("[data-rt-row]")].map(e => e.innerText.replace(/\s+/g, " ")), on: (document.querySelector("[data-rt-filter]") || {}).getAttribute && document.querySelector("[data-rt-filter]").getAttribute("aria-pressed") }));
  const firstMe = f.rows.findIndex(x => /Noa Vermeer/.test(x)), firstOk = f.rows.findIndex(x => !/Not connected/.test(x));
  say(f.on === "true" && f.rows.length === 6 && firstOk === 5 && firstMe === 5, "B Team: the filter \"Not connected\" lists those people first", { on: f.on, order: f.rows.map(x => x.split(" ").slice(0, 2).join(" ")) });
  await shot(o, "B-team-filter");
  say(o.errs.length === 0 && o.team === 1, "B Team: no page error, the team route is read once", { errs: o.errs.slice(0, 2), team: o.team });
  await o.pg.close(); }
{ const o = await open("B", "view=o01-connections", 1800);
  const st = await o.pg.evaluate(() => (document.querySelector("[data-cn-state]") || {}).innerText || "");
  say(/1 of 6 people have connected LinkedIn, 1 of 6 Outlook/.test(st.replace(/\s+/g, " ")) && /5 of 6 not connected/.test(st), "B Connections: the state counts 1 of 6", st.replace(/\s+/g, " "));
  await shot(o, "B-connections-mine");
  await o.pg.click("[data-cn-tab=team]", { timeout: 2000 }).catch(() => {}); await o.pg.waitForTimeout(900);
  const n = await o.pg.locator("[data-rt-row]").count(), t = await text(o);
  say(n === 6 && !FIG.test(t), "B Connections, Team tab: the 6 people, no invented figure", { n, fig: (t.match(FIG) || [""])[0] });
  await shot(o, "B-connections-team");
  say(o.errs.length === 0, "B Connections: no page error", o.errs.slice(0, 2));
  await o.pg.close(); }

/* ---- U: the month's paid searches on the card "People search, paid" of Connections ---- */
const useOf = o => o.pg.evaluate(() => { const e = document.querySelector("[data-cn-use]"); return e ? { st: e.dataset.cnUse, text: e.innerText.replace(/\s+/g, " ").trim() } : null; });
{ seedUsage(); const o = await open("A", "view=o01-connections", 1600);
  const u = await useOf(o);
  say(!!u && u.st === "ok" && /23 profiles fetched this month, in 7 searches/.test(u.text) && !/credit/i.test(u.text), "U figures: the month's profiles fetched and searches", u);
  await o.pg.click("[data-cn-usel]", { timeout: 2000 }).catch(() => {}); await o.pg.waitForTimeout(400);
  const l = await o.pg.evaluate(() => [...document.querySelectorAll("[data-cn-uselist] li")].map(e => e.innerText.replace(/\s+/g, " ").trim()));
  say(l.length === 7 && /3 profiles fetched you$/.test(l[0]) && l.filter(x => / you$/.test(x)).length === 6 && /2 profiles fetched$/.test(l[4]), "U Last searches: time, profiles fetched, \"you\" or nothing, newest first", l.slice(0, 5));
  await shot(o, "U-usage-list");
  /* a paid search of 5 profiles (the route the search screen calls), then the screen read again */
  await o.pg.evaluate(() => fetch("/api/v3/people-search", { method: "POST", headers: { "content-type": "application/json" }, body: "{}" }));
  await o.pg.reload({ waitUntil: "load" }); await o.pg.waitForTimeout(1600);
  const u2 = await useOf(o);
  say(!!u2 && /28 profiles fetched this month, in 8 searches/.test(u2.text), "U a search of 5 profiles adds 5 after a reload", u2);
  say(o.errs.length === 0, "U figures: no page error", o.errs.slice(0, 2)); await o.pg.close(); }
{ USAGE.fail = ""; USAGE.records = []; const o = await open("A", "view=o01-connections", 1600);
  const u = await useOf(o);
  say(!!u && u.st === "zero" && /No paid search this month/.test(u.text), "U zero: \"No paid search this month\"", u);
  await shot(o, "U-usage-zero"); await o.pg.close(); }
{ USAGE.fail = "the usage of the people search could not be read: no database on this server"; USAGE.records = []; const o = await open("A", "view=o01-connections", 1600);
  const u = await useOf(o);
  say(!!u && u.st === "off" && /^Not read: .*no database on this server/.test(u.text) && !/\b0\b/.test(u.text), "U route fails: \"Not read\" with the reason, never a zero", u);
  await shot(o, "U-usage-fail"); await o.pg.close(); }
{ seedUsage(); const o = await page("A"); await o.pg.goto(BASE + "?view=o01-connections&nostore=1&nopdl=1&chrome=0", { waitUntil: "load" }); await o.pg.waitForTimeout(1400);
  const u = await useOf(o);
  say(!!u && u.st === "na" && /shown when the app is connected/i.test(u.text) && o.usage === 0, "U store off: \"Shown when the app is connected\", the route is not called", { u, calls: o.usage });
  await o.pg.close(); }

if (OUT) fs.writeFileSync(path.join(OUT, "screens.json"), JSON.stringify(rows, null, 1));
const failing = rows.filter(x => x.errors.length || x.sampleTags || x.names.length || x.crmCalls.length || x.outside).map(x => x.screen);
clearTimeout(kill); await b.close(); if (srv) srv.close();
console.log(`RESULT: ${rows.length - failing.length} of ${rows.length} screens show no sample data${failing.length ? " (failing: " + failing.join(", ") + ")" : ""}; ${bad} bad line(s)`);
process.exit(bad ? 1 : 0);
