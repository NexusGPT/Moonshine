// node reload-all.mjs   One save-and-reload proof per connected screen (13 proofs), headless, with the store ON.
// Each proof: open the screen, change it through its own controls, reload, read the change back from the page,
// then put every saved document back as it was before the proof (the documents that changed are written back;
// a document that did not exist gets { v: -1, d: null }, so the seed is used again).
// Prints one line per proof (OK or BAD and what was read), then "RESULT: <n> of 13 proofs pass". Exit 0 only at 13.
// PAID SEARCH GUARD: every address opened carries nopdl=1 (the script refuses any other), the people search route and
// the Outlook routes are cut in the browser, and "Confirm and search" is never clicked.
// FORCE=1 makes proof 9 read back a wrong value on purpose (the run must then exit 1).
// APP_BASE sets the app address. V3_LOGS=<folder> writes the documents before each proof there (keep it outside the repo).
import "./lib/env.mjs";
import fs from "node:fs";
import crypto from "node:crypto";
const safe = d => JSON.stringify(Object.fromEntries(Object.entries(d).map(([k, v]) => [k, k === "data" ? { sha256: crypto.createHash("sha256").update(JSON.stringify(v)).digest("hex") } : v])));
import path from "node:path";
const pw = await import("playwright");
const { chromium } = pw.default || pw;
const BASE = process.env.APP_BASE || "http://localhost:5173/app/ui/index.html";
const FORCE = process.env.FORCE === "1";
// The saved state is shared with the owner's demo and with other pages that save whole documents: a proof can leak through them.
// Until the separate test scope exists, the script runs only when asked in so many words.
const SCOPE = "v3-tests"; // the test scope of the saved state (store.js ?store=, state API ?scope=): the normal documents are never written
const LOGS = process.env.V3_LOGS || "";
let finalCheck = async () => {};
const kill = setTimeout(async () => { console.log("HARD TIMEOUT: putting the documents back"); try { await finalCheck(); } catch (e) { console.log("final check failed: " + String(e).slice(0, 120)); } console.log("RESULT: HARD TIMEOUT"); process.exit(3); }, 900000);
const b = await chromium.launch({ headless: true });
const pg = await b.newPage({ viewport: { width: 1440, height: 900 } });
pg.setDefaultTimeout(6000);
const errs = [], cut = [];
pg.on("pageerror", e => errs.push("PAGEERROR " + String(e).slice(0, 160)));
await pg.route("**/api/v3/people-search**", r => { cut.push("people-search"); return r.abort(); });
await pg.route("**/api/v3/outlook/**", r => { cut.push("outlook"); return r.abort(); });
const normalWrites = [];
await pg.route("**/api/v3/state**", r => { const q = r.request(); if (q.method() !== "GET" && new URL(q.url()).searchParams.get("scope") !== SCOPE) { normalWrites.push(q.method() + " " + new URL(q.url()).pathname.split("/").pop()); return r.abort(); } return r.continue(); });
const inScope = u => { const p = new URL(u).searchParams; return p.get("nopdl") === "1" && p.get("store") === SCOPE && p.get("nostore") !== "1"; };
const addr = q => {
  const u = new URL(BASE);
  for (const [k, v] of new URLSearchParams(q)) u.searchParams.set(k, v);
  u.searchParams.set("nopdl", "1"); u.searchParams.set("store", SCOPE);
  if (!inScope(u.toString())) throw new Error("refused: an address without nopdl=1 or outside the test scope");
  return u.toString();
};
// The page must say it reads and writes the test scope before any step acts; otherwise the run stops at once.
const scopeOk = async () => { const sc = await pg.evaluate(() => window.AppStore && window.AppStore.scope); if (sc !== SCOPE) { console.log(`RESULT: stopped, AppStore.scope is ${JSON.stringify(sc)}, not "${SCOPE}"`); await b.close(); process.exit(2); } };
const open = async (q, w = 1000) => { const u = addr(q); await pg.goto(u, { waitUntil: "load" }); await scopeOk(); await pg.waitForTimeout(w); };
const reload = async (w = 1000) => { if (!inScope(pg.url())) throw new Error("refused: reload of an address without nopdl=1 or outside the test scope: " + new URL(pg.url()).search); await pg.reload({ waitUntil: "load" }); await scopeOk(); await pg.waitForTimeout(w); };
const flush = () => pg.evaluate(() => window.AppStore.flush());
const cnt = s => pg.locator(s).count();
const txt = s => pg.locator(s).first().innerText().catch(() => "");
const click = async (s, w = 250) => { await pg.click(s); await pg.waitForTimeout(w); };
const norm = x => (x && x.v === -1 && x.d === null ? undefined : x);
const canon0 = x => JSON.stringify(x, (k, v) => v && typeof v === "object" && !Array.isArray(v) ? Object.fromEntries(Object.keys(v).sort().map(j => [j, v[j]])) : v);
const canon = x => canon0(norm(x));
const docs = async () => { let e; for (let i = 0; i < 3; i++) { try { return await pg.evaluate(async sc => { const u = new URL("/api/v3/state", location.origin); u.searchParams.set("scope", sc); return (await (await fetch(u)).json()).docs || {}; }, SCOPE); } catch (x) { e = x; await new Promise(r => setTimeout(r, 1500)); } } throw e; };
const demoDocs = async () => { let e; for (let i = 0; i < 3; i++) { try { return await pg.evaluate(async () => (await (await fetch("/api/v3/state")).json()).docs || {}); } catch (x) { e = x; await new Promise(r => setTimeout(r, 1500)); } } throw e; }; // read only: the normal documents
async function putBack(before, mine) {
  const now = await docs(), changed = [...new Set([...Object.keys(before), ...Object.keys(now)])].filter(k => canon(before[k]) !== canon(now[k]));
  const keys = changed.filter(k => mine.includes(k)), other = changed.filter(k => !mine.includes(k));
  const st = await pg.evaluate(async ([keys, before, SC]) => { const r = {}; for (const k of keys) { const x = await fetch((u => (u.searchParams.set("scope", SC), u))(new URL("/api/v3/state/" + encodeURIComponent(k), location.origin)), { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify({ value: k in before ? before[k] : { v: -1, d: null } }) }); r[k] = x.status; } return r; }, [keys, before, SCOPE]);
  const again = await docs(), left = keys.filter(k => canon(again[k]) !== canon(k in before ? before[k] : { v: -1, d: null }));
  return { keys, st, left, other };
}
let pass = 0, n = 0;
// The page leaves the app before a put back: a save the app still holds is written now, never after the put back.
const STATE_URL = (() => { const u = new URL("/api/v3/state", BASE); u.searchParams.set("nopdl", "1"); u.searchParams.set("scope", SCOPE); return u.toString(); })();
async function leaveApp() { if (new URL(STATE_URL).searchParams.get("scope") !== SCOPE) throw new Error("refused"); await pg.goto(STATE_URL, { waitUntil: "load" }); await pg.waitForTimeout(300); }
const MARK = /Invented (intrinsic R3|level five text|view R2|note R5|body R6|dry run reply R7|search name R4|Depot Planner R12|Person R13|planners in Ghent|role: a planner)|invented\.member@example\.com|An invented intrinsic for the reload proof|Invented planner/;
const ALL = ["x.searches", "data", "ui.table", "x.spec", "x.model", "ui.criteria", "ui.searches", "x.sequences", "x.inbox", "x.connections", "x.team", "ui.dash", "x.ui", "x.needs", "ui.newneed", "ui.people"];
async function proof(id, name, mine, run) {
  n++;
  let before;
  try { await open("view=o01-home", 800); before = await docs(); }
  catch (e) { console.log(`BAD P${id} ${name} -> "the state could not be read before the proof: ${String(e).slice(0, 120)}" | nothing changed`); return; }
  if (LOGS) { fs.mkdirSync(LOGS, { recursive: true }); fs.writeFileSync(path.join(LOGS, `before-p${id}.json`), safe(before)); }
  let ok = false, read, back;
  try { const r = await run(); ok = r.ok === true; read = r.read; }
  catch (e) { read = "stopped: " + String(e).slice(0, 220); }
  finally {
    try { await flush().catch(() => {}); await leaveApp(); back = await putBack(before, mine); }
    catch (e) { back = { keys: [], other: [], left: ["putback failed: " + String(e).slice(0, 100)] }; }
  }
  if (back.left.length) ok = false;
  if (ok) pass++;
  console.log(`${ok ? "OK " : "BAD"} P${id} ${name} -> ${JSON.stringify(read)} | put back: ${back.keys.join(",") || "nothing changed"}${back.left.length ? " NOT RESTORED " + back.left.join(",") : ""}${back.other.length ? " | changed meanwhile by another writer, not touched: " + back.other.join(",") : ""}`);
}

await leaveApp();
const start = await docs();
const demo0 = await demoDocs();
if (LOGS) { fs.mkdirSync(LOGS, { recursive: true }); fs.writeFileSync(path.join(LOGS, "before-run.json"), safe(start)); }
finalCheck = async () => {
  await leaveApp(); await pg.waitForTimeout(3000);
  let now = await docs();
  const marked = ALL.filter(k => MARK.test(JSON.stringify(now[k] || "")));
  if (marked.length) { await pg.evaluate(async ([keys, start, SC]) => { for (const k of keys) await fetch((u => (u.searchParams.set("scope", SC), u))(new URL("/api/v3/state/" + encodeURIComponent(k), location.origin)), { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify({ value: k in start ? start[k] : { v: -1, d: null } }) }); }, [marked, start, SCOPE]); now = await docs(); }
  const keys = [...new Set([...Object.keys(start), ...Object.keys(now)])].sort(), diff = keys.filter(k => canon(start[k]) !== canon(now[k]));
  const left = Object.keys(now).filter(k => MARK.test(JSON.stringify(now[k])));
  console.log(`STATE after the run: ${keys.length - diff.length} of ${keys.length} documents equal to before (keys sorted)` + (diff.length ? `; different: ${diff.join(",")} (not written by a proof after its put back unless listed as marked)` : "") + `; marked by a proof and put back now: ${marked.join(",") || "none"}; proof text left anywhere: ${left.join(",") || "none"}`);
  const demo1 = await demoDocs(), dk = [...new Set([...Object.keys(demo0), ...Object.keys(demo1)])].sort(), ddiff = dk.filter(k => canon(demo0[k]) !== canon(demo1[k]));
  const demoLeft = Object.keys(demo1).filter(k => MARK.test(JSON.stringify(demo1[k])));
  const h = x => crypto.createHash("sha256").update(canon0(Object.fromEntries(Object.keys(x).sort().map(k => [k, JSON.parse(canon0(x[k]))])))).digest("hex");
  console.log(`NORMAL documents sha256 (canonical, keys sorted): before ${h(demo0)} after ${h(demo1)} ${h(demo0) === h(demo1) ? "EQUAL" : "DIFFERENT"}`);
  console.log(`DEMO documents (outside the test scope): ${dk.length - ddiff.length} of ${dk.length} equal to before (keys sorted)` + (ddiff.length ? `; changed during the run by another writer: ${ddiff.join(",")}` : "") + `; proof text in them: ${demoLeft.join(",") || "none"}`);
  return { diff, left: left.concat(demoLeft) };
};
await open("view=o01-home");
const live = await pg.evaluate(() => ({ off: window.AppStore.off, online: window.AppStore.online(), scope: window.AppStore.scope }));
console.log("store off=" + live.off + " online=" + live.online + " scope=" + live.scope + " (the proofs need off=false online=true scope=" + SCOPE + ")");

// 1. New search: a search a person creates is listed after a reload, with its fields
await proof(1, "New search: the created search is listed after a reload with its fields", ["x.searches", "ui.search"], async () => {
  /* wire-read-search: with the store on, Run search asks the AI engine (POST ai/read-search) once and stores the search only when it
     answers, then opens it. The sentence service and the engine are answered inside the page (no live call), and the proof waits for the
     search to open before it saves. A sentence search is listed on New search under its sentence. */
  const SENT = "Invented planners in Ghent with 5 years, Dutch", V = (value, words) => ({ value, words, origin: "said", sure: true, intended_field: null });
  const AC = [["planners", "job_titles"], ["Ghent", "locations"], ["5 years", "years_of_experience"], ["Dutch", "spoken_languages"]];
  await pg.route("**/api/v3/autocomplete", r => { let q = {}; try { q = JSON.parse(r.request().postData() || "{}"); } catch (e) { q = {}; } const lo = String(q.text || "").toLowerCase(), f = AC.filter(([t]) => lo.includes(t.toLowerCase())).map(([t, type]) => ({ field: null, type, text: t, unsure: false }));
    r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ source: "intent-1", live: true, fields: f, identified: f.map(x => ({ type: x.type, value: x.text })), session: q.session || "00000000-0000-4000-8000-000000000001" }) }).catch(() => {}); });
  await pg.route("**/api/v3/ai/read-search", r => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ available: true, ms: 900, dropped: [], set_aside: [], criteria: [
    { field: "titles", include: [V("Planner", "planners")], exclude: [], range: null }, { field: "loc", include: [V("Ghent", "Ghent")], exclude: [], range: null },
    { field: "years", include: [], exclude: [], range: { min: 5, max: null, words: "5 years", origin: "said" } }, { field: "lang", include: [V("Dutch", "Dutch")], exclude: [], range: null }] }) }).catch(() => {}));
  try {
    await open("view=o01-search");
    const n0 = await pg.evaluate(() => window.O01X.searches.length);
    await pg.fill("[data-s-q]", SENT); await pg.locator("[data-s-q]").dispatchEvent("input"); await pg.waitForTimeout(900);
    await click(".o01bx [data-s-run]", 300);
    for (let t = 0; t < 40 && !/v-o01-searches(\s|$)/.test(await pg.evaluate(() => (document.querySelector("#view .scr") || {}).className || "")); t++) await pg.waitForTimeout(250);
    await flush();
    await open("view=o01-search");
    const r = await pg.evaluate(() => { const s = window.O01X.searches, l = s[s.length - 1] || {}, names = [...document.querySelectorAll(".o01sa .list .li b")].map(x => x.textContent); return { n: s.length, text: l.text || "", fields: l.fieldsFound || [], listed: names.includes(l.text) || names.includes(l.name) }; });
    return { ok: r.n === n0 + 1 && r.text.includes("Invented planners") && r.fields.length > 0 && r.listed, read: { before: n0, after: r.n, fields: r.fields, listed: r.listed } };
  } finally { await pg.unroute("**/api/v3/autocomplete"); await pg.unroute("**/api/v3/ai/read-search"); }
});

// 2. Need page: a status change, a tick and a saved view survive a reload
await proof(2, "Need page: status, tick and saved view survive a reload", ["data", "ui.table"], async () => {
  await open("view=o01-need&tab=people");
  const ids = await pg.evaluate(() => [...document.querySelectorAll(".o01tb.ppl [data-t-row]")].map(r => r.dataset.tRow));
  const id = ids[0], st0 = await pg.evaluate(i => document.querySelector(`.o01tb.ppl [data-t-row="${i}"] .o01stt`).innerText.trim(), id);
  const want = st0 === "Interviewed" ? "Replied" : "Interviewed";
  await click(`.o01tb.ppl [data-t-row="${id}"] .o01stt`); await click(`[data-t-cedit="status"][data-v="${want}"]`);
  await pg.keyboard.press("Escape"); await pg.waitForTimeout(200);
  await click('[data-t-menu="group"]'); await click('[data-t-grp="status"]'); await click('[data-t-menu="save"]'); await pg.fill("[data-t-vname]", "Invented view R2"); await click("[data-t-vsave]");
  await pg.check(`[data-t-tick="${ids[1]}"]`); await pg.waitForTimeout(200);
  const tick0 = await pg.evaluate(t => !!(document.querySelector(`[data-t-tick="${t}"]`) || {}).checked, ids[1]);
  await flush(); await reload();
  const r = await pg.evaluate(([id, t]) => ({ status: document.querySelector(`.o01tb.ppl [data-t-row="${id}"] .o01stt`).innerText.trim(), tick: !!(document.querySelector(`[data-t-tick="${t}"]`) || {}).checked, view: (document.querySelector(".o01nt-vt") || { innerText: "" }).innerText.includes("Invented view R2") }), [id, ids[1]]);
  return { ok: r.status === want && tick0 && r.tick && r.view, read: { status: [st0, r.status], tick: [tick0, r.tick], view: r.view } };
});

// 3. Criteria: weight, new criterion and an edited scale step survive a reload, and the scores follow the weights
await proof(3, "Criteria: weight, new criterion and scale step survive a reload, scores follow", ["x.spec", "x.model", "ui.criteria", "x.rules"], async () => {
  await open("view=o01-criteria");
  const model = () => pg.evaluate(() => ({ w: JSON.stringify((window.O01M && window.O01M.w) || window.O01X.model.w || {}), n: (window.O01X.model.crit || []).length, rows: document.querySelectorAll("[data-cr-row]").length, scores: window.APP.P.map(p => p.score).join(",") }));
  const m0 = await model();
  await click('[data-cr-row="c3"]', 400); await click('[data-cr-edit="c3"]', 500);
  await click('[data-a="w"][data-v="5"]', 300);
  await pg.fill('[data-in="stps"][data-j="2"]', "6"); await pg.locator('[data-in="stps"][data-j="2"]').dispatchEvent("input"); await pg.locator('[data-in="stps"][data-j="2"]').dispatchEvent("change");
  await pg.fill('[data-in="desc"]', (await pg.inputValue('[data-in="desc"]')) + " Invented level five text"); await pg.locator('[data-in="desc"]').dispatchEvent("input");
  await click("[data-cr-save]", 500);
  await click("[data-cr-add]", 400); await click("[data-libadd] >> nth=0", 500);
  if (await pg.locator("[data-cr-save]:visible").count()) await click("[data-cr-save]", 500);
  await flush(); const m1 = await model();
  await reload(1200); const m2 = await model();
  await click('[data-cr-row="c3"]', 400); await click('[data-cr-edit="c3"]', 500);
  const step = await pg.inputValue('[data-in="stps"][data-j="2"]').catch(() => ""), desc = (await pg.inputValue('[data-in="desc"]').catch(() => "")).includes("Invented level five text");
  return { ok: m1.w !== m0.w && m2.w === m1.w && m2.n === m0.n + 1 && m2.rows === m0.rows + 1 && m1.scores !== m0.scores && m2.scores === m1.scores && step === "6" && desc,
    read: { weights: [m0.w, m2.w], criteria: [m0.n, m2.n], rows: [m0.rows, m2.rows], scoresMoved: m1.scores !== m0.scores, scoresKept: m2.scores === m1.scores, step, desc } };
});

// 4. Searches of a need: renamed and scheduled search survives a reload
await proof(4, "Searches: a renamed and scheduled search survives a reload", ["x.searches", "ui.searches"], async () => {
  await open("view=o01-searches&state=loaded", 1500); await pg.waitForSelector('[data-sr-sched="0"]', { timeout: 10000 });
  const sc0 = await txt(".o01sr-row >> nth=0 >> .o01sr-sc");
  await click('[data-sr-sched="0"]'); await click('[data-sr-pre="5"]'); await click("[data-sr-save]"); await flush();
  await click(".o01sr-row >> nth=0 >> .o01sr-nm", 500); await click("[data-sr-ren]"); await pg.fill("[data-sr-name]", "Invented search name R4"); await pg.press("[data-sr-name]", "Enter"); await pg.waitForTimeout(300); await flush();
  await open("view=o01-searches&state=loaded", 1500);
  const r = { name: await txt(".o01sr-row >> nth=0 >> .o01sr-nm"), sched: await txt(".o01sr-row >> nth=0 >> .o01sr-sc") };
  return { ok: r.name.includes("Invented search name R4") && r.sched !== sc0 && /3 months/i.test(r.sched), read: { name: r.name.includes("Invented search name R4"), sched: [sc0.replace(/\s+/g, " "), r.sched.replace(/\s+/g, " ")] } };
});

// 5. Profile inside a need: a status change and a note survive a reload
await proof(5, "Profile: a status change and a note survive a reload", ["data"], async () => {
  await open("view=o01-profile&state=loaded");
  const s0 = await txt("[data-pf-menu]");
  await click("[data-pf-menu]"); await click('.o01pf-menu [data-pf-set="4"]');
  await click('.o01pf-tabs [data-pf-tab="notes"]'); await pg.fill("[data-pf-note]", "Invented note R5"); await click("[data-pf-addnote]"); await flush();
  await reload();
  const st = await txt("[data-pf-menu]"); await click('.o01pf-tabs [data-pf-tab="notes"]');
  const note = (await pg.locator("#view").innerText()).includes("Invented note R5");
  return { ok: st.includes("Interviewed") && note, read: { status: [s0.trim(), st.trim()], note } };
});

// 6. Sequences: an edited sequence survives a reload; a send stays a dry run
await proof(6, "Sequences: an edited name and step text survive a reload; dry run kept", ["x.sequences"], async () => {
  await open("view=o01-sequences");
  await click('[data-sq-row="s1"]'); await click("aside.o01sq-pn [data-sq-open] >> nth=0", 300);
  const name0 = await txt("[data-sq-name]");
  await pg.click("[data-sq-name]"); await pg.keyboard.press("ControlOrMeta+a"); await pg.keyboard.type(name0 + " R6"); await pg.keyboard.press("Enter"); await pg.waitForTimeout(200);
  await click('.o01sq-st >> nth=1 >> [data-sq-step="1"] >> nth=0', 300);
  await pg.click(".o01sq-tx"); await pg.keyboard.press("End"); await pg.keyboard.type(" Invented body R6."); await pg.waitForTimeout(300);
  await flush();
  await open("view=o01-sequences");
  await click('[data-sq-row="s1"]'); await click("aside.o01sq-pn [data-sq-open] >> nth=0", 300);
  const name1 = await txt("[data-sq-name]");
  await click('.o01sq-st >> nth=1 >> [data-sq-step="1"] >> nth=0', 300);
  const all = await pg.locator("#view").innerText();
  await click('[data-sq-prev="1"]', 400);
  const prev = await pg.locator("body").innerText();
  const body = all.includes("Invented body R6."), dry = /dry run/i.test(prev);
  return { ok: name1 === name0 + " R6" && body && dry, read: { renamed: name1 === name0 + " R6", body, dryRun: dry } };
});

// 7. Inbox: a conversation answered by a dry-run reply keeps that state after a reload
await proof(7, "Inbox: a dry-run reply keeps its state after a reload", ["x.inbox"], async () => {
  await open("view=o01-inbox");
  const id = await pg.locator(".o01ib-lw [data-s-th] >> nth=0").getAttribute("data-s-th");
  await click(`.o01ib-lw [data-s-th="${id}"]`, 300);
  await pg.fill("[data-s-text]", "Invented dry run reply R7."); await click("[data-s-send]", 300); await flush();
  await reload();
  const d = await pg.evaluate(i => { const c = (window.AppStore.get("x.inbox") || {}).c || {}; const t = c[i] || {}; return (t.replies || []).map(r => ({ text: (r.t || r.text || "").slice(0, 40), note: r.note || "" })); }, id);
  await click(`.o01ib-lw [data-s-th="${id}"]`, 300);
  const shown = (await pg.locator("#view").innerText()).includes("Invented dry run reply R7.");
  const r = d.find(x => x.text.startsWith("Invented dry run reply R7"));
  return { ok: !!r && /dry run/i.test(r.note) && shown, read: { reply: !!r, note: r ? r.note : null, shown } };
});

// 8. Connections: the accounts keep their state after a reload; a sign-in account is labelled sample
await proof(8, "Connections: account state kept after a reload, each sign-in account labelled sample", ["x.connections"], async () => {
  await open("view=o01-connections");
  await click('[data-cn-more="li"]'); await click('[data-cn-pause="li"]'); await click("[data-cn-close]"); await flush();
  await reload();
  const r = { paused: (await txt('.o01cn-card[data-cn-acc="li"] .o01cn-st')).includes("Paused"), cards: await cnt(".o01cn-card"), sample: await cnt(".o01cn-card .o01cn-smp"), green: await cnt(".o01cn-card .pill.t-good"), liSample: await cnt('.o01cn-card[data-cn-acc="li"] .o01cn-smp'), olSample: await cnt('.o01cn-card[data-cn-acc="ol"] .o01cn-smp') };
  r.connectedNoLabel = await pg.evaluate(() => [...document.querySelectorAll(".o01cn-card")].filter(c => /\bConnected\b/.test(c.innerText.replace(/\s+/g, " ").replace(/Not connected/gi, "")) && !c.querySelector(".o01cn-smp")).map(c => c.dataset.cnAcc));
  return { ok: r.paused && r.liSample === 1 && r.green === 0 && r.connectedNoLabel.length === 0, read: r };
});

// 9. Team: an added member and a changed rule of contact survive a reload
await proof(9, "Team: an added member and a changed wait rule survive a reload", ["x.team"], async () => {
  await open("view=o01-team");
  const rows0 = await cnt(".o01tm-tr:not(.o01tm-th)");
  await pg.keyboard.press("i"); await pg.waitForTimeout(250); await pg.fill("[data-s-mail]", "invented.member@example.com"); await click("[data-s-send]"); await click("[data-s-add]");
  await click('.o01tm-tabs [data-s-tab="rules"]'); await click('[data-rule="wait"] [data-s-edit="wait"]'); await click('[data-s-wait="10"]'); await click('[data-s-save="wait"]');
  await flush(); await reload();
  const wait = await pg.evaluate(() => { for (const k of window.AppStore.keys()) { const d = window.AppStore.get(k); if (d && d.rules && d.rules.wait != null) return d.rules.wait; if (d && d.r && d.r.wait != null) return d.r.wait; } return null; });
  await click('.o01tm-tabs [data-s-tab="members"], .o01tm-tabs [data-s-tab]:first-child');
  const rows1 = await cnt(".o01tm-tr:not(.o01tm-th)");
  const want = FORCE ? 11 : 10;
  return { ok: rows1 === rows0 + 1 && wait === want, read: { members: [rows0, rows1], wait, want } };
});

// 10. Dashboard: the figures follow the saved people; an edited tile layout survives a reload
await proof(10, "Dashboard: figures follow a saved status change; tile layout survives a reload", ["data", "ui.table", "ui.dash"], async () => {
  const funnel = () => pg.evaluate(() => [...document.querySelectorAll(".t-funnel .o01fc .v b")].map(b => +b.textContent));
  await open("view=o01-dash&state=loaded", 1200); const f0 = await funnel();
  await open("view=o01-need&tab=people");
  const id = await pg.evaluate(() => { const r = [...document.querySelectorAll(".o01tb.ppl [data-t-row]")].find(x => x.querySelector(".o01stt").innerText.trim() === "Sourced"); return r ? r.dataset.tRow : null; });
  if (!id) return { ok: false, read: "no Sourced person on the need page" };
  await click(`.o01tb.ppl [data-t-row="${id}"] .o01stt`); await click('[data-t-cedit="status"][data-v="Interviewed"]'); await flush();
  await open("view=o01-dash&state=loaded", 1200); const f1 = await funnel();
  await pg.keyboard.press("e"); await pg.waitForTimeout(400); await click('[data-s-rm="week"]'); await click("[data-s-done]", 300); await flush();
  await reload(1200);
  const week = await cnt(".t-week"), f2 = await funnel();
  return { ok: f0.length > 0 && JSON.stringify(f1) !== JSON.stringify(f0) && week === 0 && JSON.stringify(f2) === JSON.stringify(f1), read: { funnel: [f0, f1], weekTile: week } };
});

// 12. New need: a need created on the New need screen is in the needs list after a reload
await proof(12, "New need: the created need is in the needs list after a reload", ["x.ui", "x.needs", "ui.newneed"], async () => {
  const T = "Invented Depot Planner R12", JD = "Invented role: a planner for a new tram depot, 6 years of civil works planning, Dutch and English, a master in engineering.";
  await open("view=o01-newneed&state=start");
  const n0 = await pg.evaluate(() => window.O01X.needs.length);
  await click("[data-s-next]", 400); await click('[data-s-tab="paste"]'); await pg.fill("[data-s-jd]", JD); await pg.fill("[data-s-title]", T); await pg.waitForTimeout(300);
  for (let k = 0; k < 4; k++) await click("[data-s-next]", 500);
  await flush();
  await open("view=o01-needs", 1200);
  const r = await pg.evaluate(t => ({ n: window.O01X.needs.length, inList: window.O01X.needs.some(x => x.need === t), shown: document.querySelector("#view").innerText.includes(t) }), T);
  return { ok: r.n === n0 + 1 && r.inList && r.shown, read: { needs: [n0, r.n], inList: r.inList, shown: r.shown } };
});

// 13. People: an added person and a need add survive a reload
await proof(13, "People: an added person and its need survive a reload", ["data", "x.needs", "ui.people"], async () => {
  await open("view=o01-people", 1200);
  await click('[data-pp-new="hand"]'); await pg.fill('[data-pp-f="name"]', "Invented Person R13"); await pg.fill('[data-pp-f="title"]', "Invented planner"); await click("[data-pp-newok]", 400);
  const id = await pg.evaluate(() => { const P = window.APP.P; return P[P.length - 1].id; });
  await click("aside.o01pp-pn footer [data-pp-addone]");
  const needName = await pg.locator("[data-pp-to]:not([disabled]) >> nth=0").innerText();
  await click("[data-pp-to]:not([disabled]) >> nth=0"); await click("[data-pp-addok]", 400); await flush();
  await reload(1200);
  const r = await pg.evaluate(i => ({ there: window.APP.P.some(p => p.id === i), inNeed: window.O01X.needs.some(n => (n.added || []).some(a => (a.id || a) === i)) }), id);
  return { ok: r.there && r.inNeed && needName.length > 0, read: r };
});

console.log("ERRORS " + errs.length + (errs.length ? " " + JSON.stringify(errs.slice(0, 4)) : "") + "; paid or sign-in calls cut in the browser: " + cut.length + (cut.length ? " " + JSON.stringify(cut) : ""));
let fin = { diff: ["final check not run"], left: [] };
try { fin = await finalCheck(); } catch (e) { console.log("final check failed: " + String(e).slice(0, 160)); }
console.log(`WRITES outside the test scope refused in the browser: ${normalWrites.length}${normalWrites.length ? " " + JSON.stringify(normalWrites.slice(0, 10)) : ""}`);
console.log(`RESULT: ${pass} of 13 proofs pass`);
clearTimeout(kill); await b.close(); process.exit(pass === 13 && n === 13 && fin.left.length === 0 ? 0 : 1);
