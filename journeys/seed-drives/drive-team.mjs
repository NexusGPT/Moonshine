// APP_BASE sets the app address.
// node drive-own01.mjs   Clicks through the Moonshine version like a user and prints one line per step: OK or BAD plus what is on screen.
import "./lib/env.mjs";
import path from "node:path";
const APP_BASE = ((v => /^https?:\/\/[^/]+\/?$/.test(v) ? v.replace(/\/?$/, "/app/ui/index.html") : v)(process.env.APP_BASE || "http://localhost:5173/app/ui/index.html")); // v3 port: the app address; a bare origin (http://localhost:5202) gets the app path
const pw = await import("playwright");
const { chromium } = pw.default || pw;
const kill = setTimeout(() => { console.log("HARD TIMEOUT"); process.exit(3); }, 240000);
const b = await chromium.launch({ headless: true });
const pg = await b.newPage({ viewport: { width: 1440, height: 800 } });
{ const __goto = pg.goto.bind(pg); pg.goto = async (u, o) => { const x = new globalThis.URL(u); x.searchParams.set("nostore", "1"); const r = await __goto(x.toString(), o); if (!globalThis.__shown) { globalThis.__shown = 1; console.log("ADDRESS " + x.toString() + " store-off=" + await pg.evaluate(() => !!(window.AppStore && window.AppStore.off))); } return r; }; } // v3 port: every address opened carries nostore=1
pg.setDefaultTimeout(5000);
const errs = [];
pg.on("pageerror", e => errs.push("PAGEERROR " + String(e).slice(0, 200)));
pg.on("console", m => { if (m.type() === "error") errs.push(m.text().slice(0, 200)); });
let bad = 0;
// puts the caret at the end of an editable text, as a person does with a click at its end
const caretEnd = sel => pg.evaluate(q => { const f = document.querySelector(q); f.focus(); const r = document.createRange(), x = getSelection(); r.selectNodeContents(f); r.collapse(false); x.removeAllRanges(); x.addRange(r); }, sel);
const scr = () => pg.evaluate(() => (document.querySelector("#view .scr") || {}).className || "none");
const cnt = sel => pg.locator(sel).count();
async function step(name, act, check) {
  try { await act(); await pg.waitForTimeout(350); const r = await check(); const ok = r === true; if (!ok) bad++; console.log((ok ? "OK  " : "BAD ") + name + (ok ? "" : " -> " + JSON.stringify(r))); }
  catch (e) { bad++; console.log("BAD " + name + " -> " + String(e).slice(0, 160)); }
}
await pg.goto(APP_BASE + "?view=o01-home&chrome=0", { waitUntil: "load" });
await pg.waitForTimeout(900);
const URL = APP_BASE + "?view=o01-team&chrome=0";
await pg.goto(URL, { waitUntil: "load" }); await pg.waitForTimeout(900);
const vis = async sel => pg.evaluate(q => [...document.querySelectorAll(q)].filter(e => !e.hidden && e.offsetParent).length, sel);
await step("team loads with 6 members and 5 figures", async () => {}, async () => (await scr()).includes("v-o01-team") && await cnt(".o01tm-tr:not(.o01tm-th)") === 6 && await cnt(".o01tm-k") === 5 || { scr: await scr(), rows: await cnt(".o01tm-tr:not(.o01tm-th)") });
await step("the menu item Team is lit", async () => {}, async () => await cnt('.side .nav a.on[data-go="o01-team"]') === 1 || "not lit");
await step("two members show an account to fix", async () => {}, async () => await cnt(".o01tm-ac small.o01tm-bad") === 2 || await cnt(".o01tm-ac small.o01tm-bad"));
await step("a click on a member opens the member beside the list", () => pg.click(".o01tm-tr:not(.o01tm-th) >> nth=2"), async () => await cnt("aside.o01tm-pn") === 1 && await cnt(".o01tm-tr.on") === 1 && await vis(".o01tm-ks") === 0 || { panel: await cnt("aside.o01tm-pn"), on: await cnt(".o01tm-tr.on") });
const n1 = await pg.locator("aside.o01tm-pn header .tt b").innerText().catch(() => "");
await step("the panel shows the week, 3 accounts and the needs", async () => {}, async () => await cnt("aside .o01tm-bars.o01tm-big i") === 5 && await cnt("aside .o01tm-ar") === 3 && await cnt("aside .o01tm-nr") >= 1 || { bars: await cnt("aside .o01tm-bars.o01tm-big i"), acc: await cnt("aside .o01tm-ar") });
await step("key J moves to the next member", () => pg.keyboard.press("j"), async () => { const n2 = await pg.locator("aside.o01tm-pn header .tt b").innerText(); return (n2 && n2 !== n1) || "same member"; });
await step("expand opens the full page of the member", () => pg.click("aside.o01tm-pn [data-s-full] >> nth=0"), async () => await cnt(".o01tm-full") === 1 && await cnt(".o01tm-tb") === 0 && await cnt(".o01tm-bars.o01tm-xl i") === 5 || { full: await cnt(".o01tm-full"), table: await cnt(".o01tm-tb") });
await step("Escape goes back to the member beside the list", () => pg.keyboard.press("Escape"), async () => await cnt(".o01tm-full") === 0 && await cnt("aside.o01tm-pn") === 1 || { full: await cnt(".o01tm-full"), panel: await cnt("aside.o01tm-pn") });
await step("Escape again closes the member", () => pg.keyboard.press("Escape"), async () => await cnt("aside.o01tm-pn") === 0 && await vis(".o01tm-ks") === 1 || await cnt("aside.o01tm-pn"));
await step("key I opens the invitation", () => pg.keyboard.press("i"), async () => await cnt(".o01tm-inv") === 1 && await pg.locator("[data-s-send]").isDisabled() || { sheet: await cnt(".o01tm-inv") });
await step("an address turns the send button on", () => pg.fill("[data-s-mail]", "new.member@example.com"), async () => !(await pg.locator("[data-s-send]").isDisabled()) || "still disabled");
await step("role Team lead and a second need are picked", async () => { await pg.click('[data-s-role="1"]'); await pg.check("[data-s-share] >> nth=2"); }, async () => await cnt(".o01tm-rl.on") === 1 && (await pg.locator(".o01tm-rl.on b").innerText()) === "Team lead" && await cnt("[data-s-share]:checked") === 2 || { role: await pg.locator(".o01tm-rl.on b").innerText(), ticked: await cnt("[data-s-share]:checked") });
await step("send closes the sheet with the dry run message", () => pg.click("[data-s-send]"), async () => await cnt(".o01tm-inv") === 0 && (await pg.locator("#toast").innerText()).includes("dry run") || { sheet: await cnt(".o01tm-inv"), toast: await pg.locator("#toast").innerText() });
await step("tab Rules of contact shows the 4 rules", () => pg.click('.o01tm-tabs [data-s-tab="rules"]'), async () => await cnt(".o01tm-rc") === 4 && await cnt(".o01tm-lr") === 4 || { rules: await cnt(".o01tm-rc") });
await step("change the daily limits: plus 5 on invitations frees the waiting ones", async () => { await pg.click('[data-rule="lim"] [data-s-edit="lim"]'); await pg.click('[data-s-lim="inv"][data-d="5"]'); }, async () => (await pg.locator('[data-s-limv="inv"]').innerText()) === "25" && (await pg.locator('[data-rule="lim"] .o01tm-stop').innerText()).includes("leave today") || { v: await pg.locator('[data-s-limv="inv"]').innerText().catch(() => ""), stop: await pg.locator('[data-rule="lim"] .o01tm-stop').innerText().catch(() => "") });
await step("minus 10 shows the sends it would have stopped", async () => { await pg.click('[data-s-lim="inv"][data-d="-5"]'); await pg.click('[data-s-lim="inv"][data-d="-5"]'); }, async () => (await pg.locator('[data-rule="lim"] .o01tm-stop').innerText()).includes("would have been stopped") || await pg.locator('[data-rule="lim"] .o01tm-stop').innerText());
await step("Cancel keeps the limit at 20", () => pg.click("[data-s-cancel]"), async () => await cnt(".o01tm-ed") === 0 && (await pg.locator('[data-rule="lim"] .o01tm-lr >> nth=0 >> .o01tm-lv b').innerText()) === "20" || "not 20");
await step("the wait goes to 10 days and the planned dates move", async () => { await pg.click('[data-rule="wait"] [data-s-edit="wait"]'); await pg.click('[data-s-wait="10"]'); }, async () => await cnt('[data-rule="wait"] .o01tm-stop .o01tm-mv') === 2 && (await pg.locator('[data-rule="wait"] .o01tm-tt b').innerText()) === "10 days" || { lines: await cnt('[data-rule="wait"] .o01tm-stop .o01tm-mv') });
await step("Enter saves the wait for the team", () => pg.keyboard.press("Enter"), async () => await cnt(".o01tm-ed") === 0 && (await pg.locator('[data-rule="wait"] .o01tm-tt b').innerText()) === "10 days" && (await pg.locator("#toast").innerText()).includes("Saved") || { ed: await cnt(".o01tm-ed"), toast: await pg.locator("#toast").innerText() });
await step("the client rule lists 2 people ruled out, computed from their employer", async () => {}, async () => await cnt(".o01tm-or") === 2 && await cnt(".o01tm-cl.o01tm-hit") === 2 || { out: await cnt(".o01tm-or"), hit: await cnt(".o01tm-cl.o01tm-hit") });
// The client is read from the page at run time: a client of the rule with exactly one person ruled out (no fixed client name in this test).
let cliPick = null;
await step("removing a client in the change mode shows one person fewer", async () => {
  cliPick = await pg.evaluate(() => { const c = {}; document.querySelectorAll('[data-rule="cli"] .o01tm-or .t small').forEach(s => { const m = /.* at (.+)$/.exec(s.textContent.trim()); if (m) c[m[1]] = (c[m[1]] || 0) + 1; }); const one = Object.keys(c).find(k => c[k] === 1); return { one, total: Object.values(c).reduce((a, v) => a + v, 0), people: (window.APP && window.APP.P || []).length }; });
  await pg.click('[data-rule="cli"] [data-s-edit="cli"]');
  if (!cliPick.one) throw new Error("no client of the rule with exactly one person ruled out");
  await pg.click(`[data-rule="cli"] [data-s-cdel="${cliPick.one.replace(/"/g, '\\"')}"]`); },
  async () => { const t = await pg.locator('[data-rule="cli"] .o01tm-stop').innerText(); return new RegExp(`\\b${cliPick.total - 1} of the ${cliPick.people}\\b`).test(t) ? true : { before: cliPick.total, people: cliPick.people, text: t }; });
await step("Escape cancels the change of clients", () => pg.keyboard.press("Escape"), async () => await cnt(".o01tm-ed") === 0 && await cnt(".o01tm-or") === 2 || { ed: await cnt(".o01tm-ed"), out: await cnt(".o01tm-or") });
await step("Bring back opens the person beside the rules", () => pg.click(".o01tm-or >> nth=1 >> button"), async () => await cnt("aside.o01tm-ro") === 1 && await cnt(".o01tm-rg.o01tm-one") === 1 || { panel: await cnt("aside.o01tm-ro") });
await step("key B brings the person back for the need", () => pg.keyboard.press("b"), async () => await cnt(".o01tm-done") === 1 && await cnt(".o01tm-or.o01tm-bk2") === 1 && (await pg.locator(".o01tm-k >> nth=4 >> b").innerText().catch(() => "x")) !== "2" || { done: await cnt(".o01tm-done"), bk: await cnt(".o01tm-or.o01tm-bk2") });
await step("Rule out again restores the rule", () => pg.click("[data-s-undo]"), async () => await cnt(".o01tm-done") === 0 && await cnt(".o01tm-or.o01tm-bk2") === 0 || await cnt(".o01tm-or.o01tm-bk2"));
await step("who may write: a choice is picked and saved", async () => { await pg.keyboard.press("Escape"); await pg.click('[data-rule="who"] [data-s-edit="who"]'); await pg.click('[data-s-who="0"]'); await pg.click('[data-s-save="who"]'); }, async () => (await pg.locator('[data-rule="who"] .o01tm-wo.on b').innerText()).startsWith("Only the member") || await pg.locator('[data-rule="who"] .o01tm-wo.on b').innerText());
await step("tab Members goes back to the list", () => pg.click('.o01tm-tabs [data-s-tab="members"]'), async () => await cnt(".o01tm-tr:not(.o01tm-th)") === 6 || await cnt(".o01tm-tr:not(.o01tm-th)"));
await step("the top button Invite a member opens the sheet", () => pg.click('.top [data-setstate="invite"]'), async () => await cnt(".o01tm-inv") === 1 || await cnt(".o01tm-inv"));
await step("a click outside the sheet closes it", () => pg.click(".o01ov", { position: { x: 40, y: 300 } }), async () => await cnt(".o01tm-inv") === 0 || await cnt(".o01tm-inv"));
/* Real mode, store on, nopdl=1; the CRM team route
   answers 31 invented people in 2 teams, every other route is answered here. A real mouse wheel over the list must bring the last person
   into the window, at 1440 by 900 and at 1280 by 800, on the Team screen and on the Team tab of Connections. NN_OUT=<folder> keeps captures.
   Lane team-no-email: the team route answers no email; the server flags the signed-in person (p3) with me: true. The step "no email"
   checks the page's copy of the team (window.O01X.team.people). ---- */
{
  const say = (ok, l, x) => { if (!ok) bad++; console.log((ok ? "OK  " : "BAD ") + l + (ok || x === undefined ? "" : " -> " + JSON.stringify(x).slice(0, 400))); };
  const FN = ["Aster", "Brin", "Coen", "Dagny", "Elko", "Fenna", "Gorm", "Hille", "Ivo", "Jorun", "Kaat", "Lenno", "Maud", "Niek", "Odile", "Pim"], LN = ["Varkel", "Dornhoek", "Wessant", "Ruisveld"];
  const ppl = Array.from({ length: 31 }, (_, i) => ({ id: "p" + i, firstName: FN[i % FN.length], lastName: LN[i % LN.length] + (i > 15 ? "e" : ""), role: i === 0 || i === 16 ? "director" : i % 5 === 1 ? "senior_member" : "member", managerId: i < 16 ? (i ? "p0" : null) : (i > 16 ? "p16" : null), team: i < 16 ? "p0" : "p16", me: i === 3 }));
  const TEAM31 = { mode: "real", available: true, total: 31, people: ppl, teams: [{ id: "p0", partnerId: "p0", name: "", members: ppl.slice(0, 16).map(p => p.id) }, { id: "p16", partnerId: "p16", name: "", members: ppl.slice(16).map(p => p.id) }] };
  const rp = async (w, h, view) => {
    const p2 = await b.newPage({ viewport: { width: w, height: h } }); p2.setDefaultTimeout(5000); const e2 = [];
    p2.on("pageerror", e => e2.push(String(e.message).slice(0, 200)));
    await p2.route(u => !/^(localhost|127\.0\.0\.1)$/.test(new globalThis.URL(u).hostname), r => r.abort());
    if (process.env.APP_TEAM_DATAJS) { const body = (await import("node:fs")).readFileSync(process.env.APP_TEAM_DATAJS, "utf8"); await p2.route(u => new globalThis.URL(u).pathname === "/app/ui/data.js", r => r.fulfill({ status: 200, contentType: "application/javascript", body })); }
    await p2.route(u => new globalThis.URL(u).pathname.startsWith("/api/"), r => { const q = r.request(), pa = new globalThis.URL(q.url()).pathname, J = (c, v) => r.fulfill({ status: c, contentType: "application/json", body: JSON.stringify(v) });
      if (pa === "/api/v3/crm") return J(200, { mode: "real", available: true, reason: null });
      if (pa === "/api/v3/crm/team") return J(200, TEAM31);
      if (pa.startsWith("/api/v3/crm/")) return J(200, { mode: "real", available: true, total: 0, needs: [], people: [], clients: [], history: [] });
      if (pa === "/api/v3/state" && q.method() === "GET") return J(200, { docs: {}, at: {}, me: { userId: "u-test", email: "person3@example.test" } });
      if (pa.startsWith("/api/v3/state/")) return q.method() === "PUT" ? J(200, { ok: true, at: "t1" }) : J(404, { error: { code: "not-found", message: "no document under this key" } });
      if (pa === "/api/v3/unipile/accounts") return J(200, { accounts: [] });
      if (pa === "/api/v3/outlook/status") return J(200, { connected: false, account: null, since: null });
      if (pa === "/api/v3/people-search/status") return J(200, { live: false, cap: 5 });
      if (pa === "/api/v3/people-search/usage") return J(200, { month: "2026-12", calls: 0, profiles: 0, last: [] });
      return J(503, { error: { code: "unavailable", message: "the service is not reached in this test" } }); });
    await p2.goto(APP_BASE + `?view=${view}&nopdl=1&chrome=0`, { waitUntil: "load" }); await p2.waitForTimeout(1800);
    return { p2, e2 };
  };
  /* the last row is reached when, after wheel scrolls over the list, its middle is inside the window and the point there is the row */
  const reach = async p2 => {
    const box = await p2.locator("[data-rt]").boundingBox();
    if (!box) return { rows: 0, reached: false };
    await p2.mouse.move(box.x + box.width / 2, Math.min(box.y + 120, (p2.viewportSize().height) - 60));
    for (let i = 0; i < 30; i++) { await p2.mouse.wheel(0, 400); await p2.waitForTimeout(40); }
    await p2.waitForTimeout(300);
    return p2.evaluate(() => { const rs = [...document.querySelectorAll("[data-rt-row]")], last = rs[rs.length - 1]; if (!last) return { rows: 0, reached: false };
      const r = last.getBoundingClientRect(), y = r.top + r.height / 2, x = r.left + Math.min(60, r.width / 2), hit = document.elementFromPoint(x, y);
      return { rows: rs.length, reached: y > 0 && y < innerHeight && !!hit && last.contains(hit), lastTop: Math.round(r.top), vh: innerHeight }; });
  };
  for (const [w, h] of [[1440, 900], [1280, 800]]) {
    if (w === 1440) { const { p2, e2 } = await rp(w, h, "o01-team");
      const r = await p2.evaluate(() => { const ps = ((window.O01X || {}).team || {}).people || [], rows = [...document.querySelectorAll("[data-rt-row]")], you = rows.filter(e => e.querySelector("b em"));
        return { people: ps.length, withEmail: ps.filter(p => Object.hasOwn(p, "email")).length, at: JSON.stringify(ps).includes("@") || ((document.querySelector("[data-rt]") || {}).innerText || "").includes("@"), me: ps.filter(p => p.me === true).map(p => p.id), rows: rows.length, you: you.map(e => e.getAttribute("data-rt-row")) }; });
      say(r.people === 31 && r.withEmail === 0 && !r.at && JSON.stringify(r.me) === '["p3"]' && r.rows === 31 && JSON.stringify(r.you) === '["p3"]', "no email: the page's copy of the team holds no email, and the signed-in person's line (p3) is marked you", r);
      say(e2.length === 0, "no email: no page error", e2.slice(0, 2)); await p2.close(); }
    { const { p2, e2 } = await rp(w, h, "o01-team"), r = await reach(p2);
      say(r.rows === 31 && r.reached, `r7 Team at ${w} by ${h}: a wheel scroll reaches the last of 31 people`, r);
      if (process.env.NN_OUT) await p2.screenshot({ path: path.join(process.env.NN_OUT, `R7-team-${w}-bottom.png`) });
      say(e2.length === 0, `r7 Team at ${w} by ${h}: no page error`, e2.slice(0, 2)); await p2.close(); }
    { const { p2, e2 } = await rp(w, h, "o01-connections");
      await p2.click("[data-cn-tab=team]", { timeout: 3000 }).catch(() => {}); await p2.waitForTimeout(900);
      const r = await reach(p2);
      say(r.rows === 31 && r.reached, `r7 Connections, Team tab, at ${w} by ${h}: a wheel scroll reaches the last of 31 people`, r);
      if (process.env.NN_OUT) await p2.screenshot({ path: path.join(process.env.NN_OUT, `R7-connections-team-${w}-bottom.png`) });
      say(e2.length === 0, `r7 Connections, Team tab, at ${w} by ${h}: no page error`, e2.slice(0, 2)); await p2.close(); }
  }
}
/* Real mode, store on, nopdl=1.
   The copy route (GET /api/v3/copy/team), the live route (GET /api/v3/crm/team) and the link (GET /api/v3/crm) are answered
   here; every request to the two team routes is counted. 30 invented people in 3 teams (3 partners, 7 senior members, 20 members), emails nowhere.
   TC_FILES=<folder>: data.js, screen-team.js and lane-team.css are served from that folder (the 80905e8 files, to see a step red). SHOTS=<folder>: pictures. ---- */
{
  const fs = await import("node:fs");
  const say = (ok, l, x) => { if (!ok) bad++; console.log((ok ? "OK  " : "BAD ") + l + (ok || x === undefined ? "" : " -> " + JSON.stringify(x).slice(0, 400))); };
  const FN = ["Aster", "Brin", "Coen", "Dagny", "Elko", "Fenna", "Gorm", "Hille", "Ivo", "Jorun"], LN = ["Varkel", "Dornhoek", "Wessant", "Ruisveld", "Moerkant", "Tillaert"];
  const team30 = meAt => { const ppl = []; for (let i = 0; i < 30; i++) { const role = i < 3 ? "director" : i < 10 ? "senior_member" : "member", dir = i < 3 ? i : i % 3, mgr = i < 3 ? null : i < 10 ? "resource:" + (990001 + dir) : "resource:" + (990001 + 3 + (i % 7));
      ppl.push({ id: "resource:" + (990001 + i), firstName: FN[i % FN.length], lastName: LN[i % LN.length] + (i >= 10 ? "s" : ""), role, managerId: mgr, team: "resource:" + (990001 + (i < 10 ? dir : (3 + (i % 7)) % 3)), me: i === meAt }); }
    const teams = [0, 1, 2].map(d => ({ id: "resource:" + (990001 + d), partnerId: "resource:" + (990001 + d), name: FN[d] + " " + LN[d], members: ppl.filter(p => p.team === "resource:" + (990001 + d) && p.role !== "director").map(p => p.id) }));
    return { people: ppl, teams, total: 30, at: "2026-12-06T08:00:00.000Z" }; };
  const LIVE31 = { mode: "real", available: true, total: 4, people: [{ id: "resource:7", firstName: "Odile", lastName: "Varkel", role: "director", managerId: null, team: "resource:7", me: false }, { id: "resource:8", firstName: "Pim", lastName: "Dornhoek", role: "member", managerId: "resource:7", team: "resource:7", me: false }, { id: "resource:9", firstName: "Kaat", lastName: "Wessant", role: "member", managerId: "resource:7", team: "resource:7", me: false }, { id: "resource:10", firstName: "Niek", lastName: "Ruisveld", role: "member", managerId: "resource:7", team: "resource:7", me: false }], teams: [{ id: "resource:7", partnerId: "resource:7", name: "", members: ["resource:8", "resource:9", "resource:10"] }] };
  /* o: { copy: answer | number (a status), live: answer, link: true|false } */
  const tc = async (w, h, view, o) => {
    const p2 = await b.newPage({ viewport: { width: w, height: h } }); p2.setDefaultTimeout(5000); const e2 = [], ask = { copy: 0, live: 0 };
    p2.on("pageerror", e => e2.push(String(e.message).slice(0, 200)));
    await p2.route(u => !/^(localhost|127\.0\.0\.1)$/.test(new globalThis.URL(u).hostname), r => r.abort());
    if (process.env.TC_FILES) await p2.route(u => /\/app\/app\/ui\/(data\.js|screen-team\.js|lane-team\.css)$/.test(new globalThis.URL(u).pathname), r => { const f = new globalThis.URL(r.request().url()).pathname.split("/").pop(); r.fulfill({ status: 200, contentType: f.endsWith(".css") ? "text/css" : "application/javascript", body: fs.readFileSync(path.join(process.env.TC_FILES, f), "utf8") }); });
    await p2.route(u => new globalThis.URL(u).pathname.startsWith("/api/"), r => { const q = r.request(), pa = new globalThis.URL(q.url()).pathname, J = (c, v) => r.fulfill({ status: c, contentType: "application/json", body: JSON.stringify(v) });
      if (pa === "/api/v3/crm") return J(200, { mode: "real", available: o.link !== false, reason: o.link === false ? "CRM is not connected" : null });
      if (pa === "/api/v3/copy/team") { ask.copy++; const c = typeof o.copy === "function" ? o.copy(ask.copy) : o.copy; return typeof c === "number" ? J(c, { error: { code: c === 404 ? "not-found" : "internal" } }) : J(200, c); }
      if (pa === "/api/v3/crm/team") { ask.live++; return J(200, o.live || { mode: "real", available: false, reason: "unavailable" }); }
      if (pa.startsWith("/api/v3/crm/")) return J(200, { mode: "real", available: true, total: 0, needs: [], people: [], clients: [], history: [] });
      if (pa === "/api/v3/state" && q.method() === "GET") return J(200, { docs: {}, at: {}, me: { userId: "u-test", email: "person@example.com" } });
      if (pa.startsWith("/api/v3/state/")) return q.method() === "PUT" ? J(200, { ok: true, at: "t1" }) : J(404, { error: { code: "not-found", message: "no document under this key" } });
      if (pa === "/api/v3/unipile/accounts") return J(200, { accounts: [] });
      if (pa === "/api/v3/outlook/status") return J(200, { connected: false, account: null, since: null });
      if (pa === "/api/v3/people-search/status") return J(200, { live: false, cap: 5 });
      if (pa === "/api/v3/people-search/usage") return J(200, { month: "2026-12", calls: 0, profiles: 0, last: [] });
      return J(503, { error: { code: "unavailable", message: "the service is not reached in this test" } }); });
    await p2.goto(APP_BASE + `?view=${view}&nopdl=1`, { waitUntil: "load" }); await p2.waitForTimeout(1500);
    if (view === "o01-connections") { await p2.click("[data-cn-tab=team]", { timeout: 3000 }).catch(() => {}); await p2.waitForTimeout(900); }
    return { p2, e2, ask };
  };
  const seen = p2 => p2.evaluate(() => { const t = s => [...document.querySelectorAll(s)].filter(e => !e.classList.contains("o01rt-out")); const why = t(".o01rt-why");
    return { rows: document.querySelectorAll("[data-rt-row]").length, groups: [...document.querySelectorAll(".o01rt-g")].map(g => g.firstChild.textContent.trim()), head: ((document.querySelector("[data-rt] .mh .muted") || {}).textContent || "").trim(), banner: why.map(e => e.hasAttribute("data-rt-fail") ? "fail" : e.hasAttribute("data-rt-off") ? "off" : e.hasAttribute("data-rt-wait") ? "wait" : "?"), bannerText: why.map(e => e.innerText).join(" | "), retry: !!document.querySelector("[data-rt-retry]"), me: ((document.querySelector("[data-me-sub]") || {}).textContent || "").trim() }; });
  const SH = process.env.SHOTS, shot = async (p2, n) => { if (SH) await p2.screenshot({ path: path.join(SH, n) }); };
  for (const [w, h] of [[1440, 900], [1280, 800]]) {
    /* B1 + B8: the copy answers 30 people in 3 teams; the signed-in person (a member of the first team) is in the list */
    { const { p2, e2, ask } = await tc(w, h, "o01-team", { copy: team30(12), link: true }), r = await seen(p2);
      say(r.rows === 30 && r.groups.length === 3 && r.groups.every(g => /^Team \S+ \S+$/.test(g)) && r.banner.length === 0 && r.head === "3 teams, from the CRM, as of 6 Dec" && ask.live === 0 && ask.copy === 1, `TC-B1 ${w}: the copy's 30 people under three "Team <name>" groups, no banner, the head "3 teams, from the CRM, as of 6 Dec", no request to the live team route`, { r, ask });
      say(/^member · \S+ \S+ team$/.test(r.me), `TC-B8 ${w}: the side bar foot of the signed-in person in the list shows their role and team`, r.me);
      await shot(p2, `team-ok-${w}.png`); say(e2.length === 0, `TC-B9 ${w}: B1 no page error`, e2.slice(0, 2)); await p2.close(); }
    /* B8: the signed-in person is not in the list */
    { const { p2, e2 } = await tc(w, h, "o01-team", { copy: team30(-1), link: true }), r = await seen(p2);
      say(/No team yet/.test(r.me) && r.rows === 31, `TC-B8 ${w}: a signed-in person who is not in the list keeps "No team yet" (and is shown once, as you)`, r); say(e2.length === 0, `TC-B9 ${w}: B8 no page error`, e2.slice(0, 2)); await p2.close(); }
    /* B2: the copy answers nobody, the link works, the live read answers people */
    { const { p2, e2, ask } = await tc(w, h, "o01-team", { copy: { people: [], teams: [], total: 0, at: null }, live: LIVE31, link: true }), r = await seen(p2);
      say(r.rows === 5 && r.groups.length === 2 && r.banner.length === 0 && r.head === "1 team, from the CRM" && ask.copy === 1 && ask.live === 1, `TC-B2 ${w}: the copy has nobody, the link works: the live read's people show as today (no day in the head)`, { r, ask }); say(e2.length === 0, `TC-B9 ${w}: B2 no page error`, e2.slice(0, 2)); await p2.close(); }
    /* B3: the copy has nobody, the link works, the live read fails: the fail banner; Try again reads the copy again, which now answers */
    { let now = { people: [], teams: [], total: 0, at: null }; const { p2, e2, ask } = await tc(w, h, "o01-team", { copy: () => now, link: true }), r = await seen(p2);
      say(JSON.stringify(r.banner) === '["fail"]' && /did not answer/.test(r.bannerText) && !/not connected/i.test(r.bannerText) && r.retry && ask.live === 1, `TC-B3 ${w}: the live read fails while the link works: the banner says "did not answer", never "not connected", with Try again`, { r, ask });
      await shot(p2, `team-fail-${w}.png`);
      now = team30(12); let r2 = null; try { await p2.click("[data-rt-retry]"); await p2.waitForTimeout(900); r2 = await seen(p2); } catch (e) { r2 = String(e).slice(0, 120); }
      say(!!r2 && r2.rows === 30 && r2.banner.length === 0 && ask.copy === 2, `TC-B3 ${w}: Try again asks the copy again; its people come and the banner leaves`, { r2, ask });
      say(e2.length === 0, `TC-B9 ${w}: B3 no page error`, e2.slice(0, 2)); await p2.close(); }
    /* B4: the copy has nobody and the link does not work */
    { const { p2, e2, ask } = await tc(w, h, "o01-team", { copy: { people: [], teams: [], total: 0, at: null }, link: false }), r = await seen(p2);
      say(JSON.stringify(r.banner) === '["off"]' && /not connected/.test(r.bannerText) && ask.live === 0, `TC-B4 ${w}: the link does not work: today's off banner, no request to the live team route`, { r, ask });
      await shot(p2, `team-off-${w}.png`); say(e2.length === 0, `TC-B9 ${w}: B4 no page error`, e2.slice(0, 2)); await p2.close(); }
    /* B5: a copy route that answers 500 or 404 is "nobody" */
    for (const code of [500, 404]) { const { p2, e2, ask } = await tc(w, h, "o01-team", { copy: code, live: LIVE31, link: true }), r = await seen(p2);
      say(r.rows === 5 && r.banner.length === 0 && ask.copy === 1 && ask.live === 1, `TC-B5 ${w}: a copy route answering ${code} is read as nobody: the live read's people show`, { r, ask }); say(e2.length === 0, `TC-B9 ${w}: B5 ${code} no page error`, e2.slice(0, 2)); await p2.close(); }
    /* the wait state: the copy answer is held, the picture is taken while it waits */
    { const p2 = await b.newPage({ viewport: { width: w, height: h } }); await p2.route(u => !/^(localhost|127\.0\.0\.1)$/.test(new globalThis.URL(u).hostname), r => r.abort());
      await p2.route(u => new globalThis.URL(u).pathname.startsWith("/api/"), async r => { const q = r.request(), pa = new globalThis.URL(q.url()).pathname, J = (c, v) => r.fulfill({ status: c, contentType: "application/json", body: JSON.stringify(v) });
        if (pa === "/api/v3/crm") return J(200, { mode: "real", available: true, reason: null });
        if (pa === "/api/v3/copy/team") { await new Promise(ok => setTimeout(ok, 4000)); return J(200, team30(12)); }
        if (pa === "/api/v3/state" && q.method() === "GET") return J(200, { docs: {}, at: {}, me: { userId: "u-test", email: "person@example.com" } });
        if (pa.startsWith("/api/v3/state/")) return q.method() === "PUT" ? J(200, { ok: true, at: "t1" }) : J(404, { error: { code: "not-found" } });
        return J(503, { error: { code: "unavailable" } }); });
      await p2.goto(APP_BASE + "?view=o01-team&nopdl=1", { waitUntil: "load" }); await p2.waitForTimeout(1200); const r = await seen(p2);
      say(JSON.stringify(r.banner) === '["wait"]', `TC-wait ${w}: while the copy is read the banner says "Reading the team in CRM"`, r.banner); await shot(p2, `team-wait-${w}.png`); await p2.close(); }
    /* B7: the Team tab of Connections, B1 and B3 */
    { const { p2, e2, ask } = await tc(w, h, "o01-connections", { copy: team30(12), link: true }), r = await seen(p2);
      say(r.rows === 30 && r.groups.length === 3 && r.banner.length === 0 && r.head === "3 teams, from the CRM, as of 6 Dec" && ask.live === 0, `TC-B7 ${w}: Connections, Team tab: the copy's 30 people in 3 teams, no banner, no live request`, { r, ask });
      await shot(p2, `connections-team-ok-${w}.png`); say(e2.length === 0, `TC-B9 ${w}: B7 ok no page error`, e2.slice(0, 2)); await p2.close(); }
    { const { p2, e2 } = await tc(w, h, "o01-connections", { copy: { people: [], teams: [], total: 0, at: null }, link: true }), r = await seen(p2);
      say(JSON.stringify(r.banner) === '["fail"]' && !/not connected/i.test(r.bannerText) && r.retry, `TC-B7 ${w}: Connections, Team tab: the fail banner with Try again, never "not connected"`, r);
      await shot(p2, `connections-team-fail-${w}.png`); say(e2.length === 0, `TC-B9 ${w}: B7 fail no page error`, e2.slice(0, 2)); await p2.close(); }
  }
  /* B6: sample mode asks neither team route; the sample list as today */
  { const p2 = await b.newPage({ viewport: { width: 1440, height: 900 } }), asked = [], e2 = []; p2.on("pageerror", e => e2.push(String(e).slice(0, 160))); p2.on("request", r => { if (/\/api\/app\/v3\/(copy|crm)\/team/.test(r.url())) asked.push(r.url()); });
    const SB = process.env.SAMPLE_BASE ? process.env.SAMPLE_BASE.replace(/\/?$/, "").replace(/(\/app\/app\/ui\/index\.html)?$/, "/app/ui/index.html") : APP_BASE;
    for (const v of ["o01-team", "o01-connections"]) { await p2.goto(SB + `?view=${v}&nostore=1&nopdl=1&chrome=0`, { waitUntil: "load" }); await p2.waitForTimeout(900); if (v === "o01-connections") { await p2.click("[data-cn-tab=team]", { timeout: 3000 }).catch(() => {}); await p2.waitForTimeout(600); } }
    await p2.goto(SB + "?view=o01-team&nostore=1&nopdl=1&chrome=0", { waitUntil: "load" }); await p2.waitForTimeout(900);
    const rows = await p2.locator(".o01tm-tr:not(.o01tm-th)").count();
    say(asked.length === 0 && rows === 6 && e2.length === 0, "TC-B6 sample mode: the Team page and the Team tab ask neither team route; the sample list of 6 as today", { asked, rows, e2 }); await p2.close(); }
}
/* With the clock frozen at 05:30, then at 17:30,
   a past time of today is never later than the clock and a planned send time is always later (the old fixed "07:00", "09:58", "15:42" fail one of the two). */
{ const name = "CT-team the Team screen: no past 'today' time (last activity, Signed out at, Read from the profile today at) is later than the page clock, at 05:30 and at 17:30"; let fail = null;
  try { for (const hh of [5, 17]) { const p5 = await b.newPage({ viewport: { width: 1440, height: 900 } }); p5.setDefaultTimeout(5000); const pe = []; p5.on("pageerror", e => pe.push(String(e).slice(0, 160)));
      const c0 = new Date(); c0.setHours(hh, 30, 0, 0); await p5.clock.setFixedTime(c0); const now = hh * 60 + 30, seen = [];
      const go5 = async q => { await p5.goto(APP_BASE + "?" + q + "&chrome=0&nostore=1&nopdl=1", { waitUntil: "load" }); await p5.waitForTimeout(900); };
      const grab = async w => { const t = await p5.evaluate(() => document.body.textContent + " " + [...document.querySelectorAll("[data-tip],[title]")].map(e => (e.getAttribute("data-tip") || "") + " " + (e.getAttribute("title") || "")).join(" "));
        for (const [re, k] of [[/\b(?:today,?\s+(?:at\s+)?|signed out at\s+|checked\s+|since\s+)(\d{1,2}):(\d{2})/gi, "past"], [/\b(?:would go from [^.<"]{0,60}? at|would start [^.<"]{0,80}? at|goes today from|goes from|next at|to you at)\s+(\d{1,2}):(\d{2})/gi, "plan"]]) for (const m of t.matchAll(re)) { const v = +m[1] * 60 + +m[2]; seen.push({ w, k, t: m[0].slice(-36), bad: k === "past" ? v > now : v <= now }); } };
      await go5("view=o01-team"); await grab("team");
      const late = seen.filter(x => x.bad); await p5.close();
      if (!(seen.some(x => x.k === "past")) || late.length || pe.length) { fail = { clock: hh + ":30", late: late.slice(0, 4), n: seen.length, first: seen.slice(0, 3), pe: pe.slice(0, 2) }; break; } } }
  catch (e) { fail = String(e).slice(0, 160); }
  if (fail) bad++; console.log((fail ? "BAD " : "OK  ") + name + (fail ? " -> " + JSON.stringify(fail) : "")); }
console.log("ERRORS " + errs.length + (errs.length ? " " + JSON.stringify(errs.slice(0, 4)) : ""));
console.log("RESULT " + (bad ? bad + " steps BAD" : "all steps OK"));
clearTimeout(kill); await b.close(); process.exit(bad || errs.length ? 1 : 0);
