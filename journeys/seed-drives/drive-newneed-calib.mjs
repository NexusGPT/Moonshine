// "current assessment" so we know it will improve"; "7 is the best layout option"; "Make sure that this part's math is correct with our model".
// One line per step: OK or BAD, what is on screen. Sample mode and real mode, 1440x900 and 1280x800.
//   APP_SAMPLE=<sample front, /app/ui/index.html>   (sample mode: every /api route answered inside the page, nostore=1, nopdl=1)
//   APP_BASE=<real-mode front over the invented database>  (real mode: the CRM copy's records come from the invented database through the
//     front; answered inside the page: the job text reading (no AI), the store (kept in this run's memory), and copy/match, which the invented
//     database's server does not have: it is answered with the first 30 people of that database's own copy/people, as they are)
//   SHOTS=<folder> writes the pictures   ONLY=<config label> runs one config ("sample 1440", "real 1280", "later")
import "./lib/env.mjs";
import path from "node:path";
const SAMPLE = process.env.APP_SAMPLE || "http://localhost:5491/app/ui/index.html";
const REAL = process.env.APP_BASE || "http://localhost:5492/app/ui/index.html";
const SHOTS = process.env.SHOTS || "";
const pw = await import("playwright");
const { chromium } = pw.default || pw;
const kill = setTimeout(() => { console.log("HARD TIMEOUT"); process.exit(3); }, 900000);
const b = await chromium.launch({ headless: true });
let bad = 0;
const say = (ok, l, x) => { if (!ok) bad++; console.log((ok ? "OK  " : "BAD ") + l + (ok || x === undefined ? "" : " -> " + JSON.stringify(x).slice(0, 600))); };
const shot = async (p, n) => { if (SHOTS) await p.screenshot({ path: path.join(SHOTS, n + ".png") }).catch(e => console.log("SHOT FAILED " + n + " " + String(e).slice(0, 120))); };
const BANNED = /\bAI\b|\bmodel\b|algorithm|\bElo\b|LinkedIn|CRM/i;

/* the job text reading, answered in the page (no AI): sample criteria as the old test; real criteria named after skills of the invented database */
const READS = { title: null, criteria: [{ name: "Infrastructure projects", type: "soft", weight: 3, assess: "Stated" }, { name: "Negotiation", type: "soft", weight: 2, assess: "Stated" }, { name: "French Dutch", type: "soft", weight: 2, assess: "Stated" }] };
/* three scored criteria of equal weight, each named by three skills of the invented database: the page's rule reads a criterion by the words of
   its name found in the profile (1 found: 5, 2: 8, 3: 10), so most people read on two or three criteria and score above the engine's floor of 25 */
const READR = { title: "Invented need", criteria: [{ name: "Kelvorix Mirathon Wenzaro", type: "soft", weight: 2, assess: "Stated in the need" }, { name: "Dramuth Belquor Gorvane", type: "soft", weight: 2, assess: "Stated in the need" }, { name: "Fenwick9 Sorbelane Luvarium", type: "soft", weight: 2, assess: "Stated in the need" }, { name: "Invented-lang", type: "hard", weight: 1, assess: "Stated in the need" }] };
/* the invented database's first 30 people (its own copy/people route), for the copy/match answer */
const INV = await fetch(new URL("/api/v3/copy/people", REAL), { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ limit: 30, offset: 0 }) }).then(r => r.json()).catch(e => ({ error: String(e) }));
const INVP = Array.isArray(INV.people) ? INV.people : [];
console.log(`NOTE invented database: ${INVP.length} people read for copy/match (${INV.error || "ok"})`);
const STORE = {};
const SAMPLE_IDS = new Set(); /* the ids of the sample's people, read in the sample runs (the step names a sample person "s" + its place) */

async function open(mode, w, h, RS) {
  const p = await b.newPage({ viewport: { width: w, height: h } }); p.setDefaultTimeout(5000);
  const W = { p, e: [], match: [] };
  p.on("pageerror", e => W.e.push("PAGEERROR " + String(e.message).slice(0, 200)));
  await p.route(u => !/^(localhost|127\.0\.0\.1)$/.test(new URL(u).hostname), r => r.abort());
  await p.route(u => new URL(u).pathname.startsWith("/api/"), async r => {
    const q = r.request(), U = new URL(q.url()), pa = U.pathname, J = (c, v) => r.fulfill({ status: c, contentType: "application/json", body: JSON.stringify(v) });
    if (pa === "/api/v3/ai/read-need") return J(200, RS || (mode === "real" ? READR : READS));
    if (pa === "/api/v3/state" && q.method() === "GET") return J(200, { docs: mode === "real" ? { ...STORE } : {}, at: {}, me: { userId: "u-test", email: "tester@example.test" } });
    if (pa.startsWith("/api/v3/state/")) { const k = decodeURIComponent(pa.slice("/api/v3/state/".length));
      if (q.method() === "PUT") { try { STORE[k] = JSON.parse(q.postData() || "{}").value; } catch (e) { /* not JSON */ } return J(200, { ok: true, at: "t" + Date.now() }); }
      return k in STORE && mode === "real" ? J(200, { value: STORE[k], at: "t1" }) : J(404, { error: { code: "not-found", message: "no document under this key" } }); }
    if (mode === "sample") { if (pa === "/api/v3/crm") return J(200, { mode: "sample", available: false, reason: "sample mode" }); return J(503, { error: { code: "unavailable", message: "not in this test" } }); }
    if (pa === "/api/v3/copy/match") { const body = JSON.parse(q.postData() || "{}"); W.match.push(body);
      const list = body.withCv === false ? INVP.slice(0, body.limit || 30) : INVP.filter(x => x.hasCv === true).slice(0, body.limit || 30);
      W.sent = list.map(x => x.id);
      return J(200, { available: true, building: false, tookMs: 1, indexed: INVP.length, total: list.length, people: list.map((x, i) => ({ ...x, rank: i + 1 })) }); }
    if (pa.startsWith("/api/v3/ai/")) return J(503, { error: { code: "unavailable", message: "no AI in this test" } });
    return r.continue();
  });
  await p.goto((mode === "sample" ? SAMPLE : REAL) + "?view=o01-newneed&chrome=0&nopdl=1" + (mode === "sample" ? "&nostore=1" : ""), { waitUntil: "load" }); await p.waitForTimeout(1500);
  return W;
}
const step = p => p.evaluate(() => (document.querySelector("#view .scr .o01nn") || {}).dataset?.step || "none");
const click = async (p, sel, ms = 350) => { await p.click(sel, { timeout: 2500 }).catch(async e => console.log("NOTE click " + sel + " did not happen: " + String(e).split("\n")[0].slice(0, 140) + " | page then: " + await p.evaluate(s => { const o = document.querySelector("#view .scr .o01nn"), b = document.querySelector(s); return JSON.stringify({ step: o && o.dataset.step, el: b ? { disabled: b.disabled, text: b.innerText.trim().slice(0, 40), box: b.getBoundingClientRect().toJSON(), top: (() => { const r = b.getBoundingClientRect(), t = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return t ? (t.className || t.tagName) + " " + (t.innerText || "").trim().slice(0, 60) : null; })() } : null, text: ((o && o.innerText) || "").replace(/\s+/g, " ").slice(0, 300) }); }, sel).catch(x => "unreadable: " + String(x).slice(0, 80)))); await p.waitForTimeout(ms); };
async function toCalibrate(W, mode) {
  const p = W.p;
  if (mode === "real") await click(p, '[data-s-req="0"]', 2000);
  else { const i = await p.evaluate(() => window.O01X.crm.findIndex(x => !x.on)); await click(p, `.o01nn-rq[data-s-req="${i}"]`, 300); }
  await click(p, "[data-s-next]", 800);
  if (mode === "sample") await click(p, "[data-s-read]", 1500);
  await click(p, "[data-s-next]", 1200);
  await click(p, "[data-s-next]", 600);
  if (mode === "real") { for (let i = 0; i < 40 && !(await p.locator("[data-cd], [data-cal-wide], [data-cal-state]").count()); i++) await p.waitForTimeout(500);
    if (await p.locator("[data-cal-wide]").count()) await click(p, "[data-cal-wide]", 500);
    for (let i = 0; i < 40 && !(await p.locator("[data-cd]").count()); i++) await p.waitForTimeout(500); }
}
/* what is on screen, and the engine's own numbers (the controller's session, read only) */
const look = p => p.evaluate(() => {
  const q = s => document.querySelector(s), qa = s => [...document.querySelectorAll(s)], R = e => { if (!e) return null; const r = e.getBoundingClientRect(); return { l: r.left, t: r.top, w: r.width, h: r.height, r: r.right, b: r.bottom }; };
  const c = window.O01CALDOCK && window.O01CALDOCK.active(), st = c ? c.state() : null, es = c && c.session ? c.session.state() : null;
  const ppl = c ? c.people() : [], byId = Object.fromEntries(ppl.map(x => [x.id, x]));
  const cd = q("[data-cd]");
  return { step: (q("#view .scr .o01nn") || {}).dataset?.step, has: !!cd, st, eng: es ? { weights: es.weights, answers: es.answers.length, round: es.round, quality: es.quality, poolLeft: es.poolLeft } : null, ready: ppl.length,
    names: qa("[data-cd-col] [data-pk-name]").map(e => e.innerText.trim()), rows: qa("[data-cd-col] .pk-asm-row .pk-asm-word").map(e => e.innerText.trim()),
    match: qa("[data-cd-col] .pk-profile").map(e => ({ id: e.dataset.person, shown: +(e.querySelector("[data-match]") || {}).dataset?.match, eng: byId[e.dataset.person] && es ? Math.round(window.CalibEngine.score(byId[e.dataset.person], es.weights)) : null })),
    sw: (q("[data-cd-blind]") || {}).getAttribute ? q("[data-cd-blind]").getAttribute("aria-checked") : null,
    dock: R(q("[data-cd-dock] .cd-card")), rowB: Math.max(0, ...qa("[data-cd-col] .pk-asm-row").map(e => e.getBoundingClientRect().bottom)), stage: R(q("[data-cd-stage]")), dstate: (q("[data-cd-dock]") || {}).dataset?.state || null,
    calls: qa('[data-cd-choose="a"], [data-cd-choose="b"]').map(e => e.innerText.replace(/\s+/g, " ").trim()), qn: (q(".cd-qn") || {}).innerText || "", msg: (q("[data-cd-msg]") || {}).innerText || "",
    tiles: qa("[data-cd-reason]").length, cells: qa("[data-cd-crit]").map(e => ({ id: e.dataset.cdCrit, w: +e.querySelector("[data-cd-weight]").dataset.cdWeight, mv: +e.querySelector("[data-cd-move]").dataset.cdMove, txt: e.innerText.replace(/\s+/g, " ") })),
    nums: cd && q(".cd-cells") ? (() => { const k = q("[data-cd-dock]").cloneNode(true); k.querySelectorAll(".cd-cn").forEach(e => e.remove()); const tw = document.createTreeWalker(k, NodeFilter.SHOW_TEXT), out = []; while (tw.nextNode()) out.push(tw.currentNode.nodeValue); return (out.join(" ").match(/\d+/g) || []).map(Number); })() : [], /* every number of the dock but the criteria's own names */ quality: +((q("[data-cd-quality]") || {}).dataset?.cdQuality ?? NaN),
    end: !!q("[data-cd-end]"), empty: (q("[data-cd-empty]") || {}).innerText || "", text: cd ? cd.innerText : "",
    draft: window.AppStore ? (window.AppStore.get("ui.newneed", { d: null }, 1) || {}).d : null };
});
const sum = o => Object.values(o || {}).reduce((a, x) => a + x, 0);
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
/* the "what changed" cells against the engine: one per scored criterion, the printed weights sum to 100 and are the engine's, each move is after minus before */
function cellsOk(l, before) {
  const w = l.eng.weights, ids = Object.keys(w);
  return l.cells.length === ids.length && sum(Object.fromEntries(l.cells.map(c => [c.id, c.w]))) === 100 && l.cells.every(c => c.w === w[c.id] && c.mv === w[c.id] - before[c.id]);
}
/* one decision by mouse: pick, a reason (the first tile, or No particular reason), Confirm, check the cells, Next pair */
async function decideMouse(p, side, tag, n, quiet) {
  const l0 = await look(p); if (l0.end || l0.dstate !== "choose") return { ok: false, end: l0.end, l: l0 };
  const before = l0.eng.weights, a0 = l0.eng.answers;
  await click(p, `[data-cd-choose="${side}"]`, 250);
  if (await p.locator("[data-cd-reason]").count()) await click(p, "[data-cd-reason] >> nth=0", 150); else await click(p, "[data-cd-noreason]", 150);
  await click(p, "[data-cd-confirm]", 300);
  const l1 = await look(p), ok = l1.dstate === "changed" && l1.eng.answers === a0 + 1 && cellsOk(l1, before) && sum(l1.eng.weights) === 100;
  if (!quiet || !ok) say(ok, `D [${tag}] decision ${n} by mouse (${side}): "what changed" shows ${l1.cells.length} weights, sum 100, each the engine's, each move after minus before`, { cells: l1.cells, eng: l1.eng && l1.eng.weights, before });
  await click(p, "[data-cd-next]", 350);
  return { ok, l: l1 };
}

for (const [mode, w, h] of [["sample", 1440, 900], ["sample", 1280, 800], ["real", 1440, 900], ["real", 1280, 800]]) {
  const tag = `${mode} ${w}`; if (process.env.ONLY && process.env.ONLY !== tag) continue;
  for (const k of Object.keys(STORE)) delete STORE[k];
  const W = await open(mode, w, h), p = W.p;
  try {
    await toCalibrate(W, mode);
    const l0 = await look(p);
    say(l0.step === "calibrate" && l0.has && l0.dstate === "choose", `S1 [${tag}] the Calibration step shows the calibration screen with the dock at "choose"`, { step: l0.step, has: l0.has, dstate: l0.dstate, empty: l0.empty, ready: l0.ready, match: W.match.map(m => m.withCv) });
    if (!l0.dstate) { await shot(p, `${mode}-${w}-nodock`); throw new Error("no dock: " + l0.empty); }
    console.log(`NOTE [${tag}] people with readings: ${l0.ready}; engine people left: ${l0.eng.poolLeft}`);
    if (process.env.DUMP) console.log("DUMP " + JSON.stringify(await p.evaluate(() => window.O01CALDOCK.active().people().map(x => [x.id, x.scores, x.musts]))));
    say(l0.names.length === 2 && same(l0.names, ["Candidate A", "Candidate B"]) && l0.sw === "true" && same(l0.calls, ["A Candidate A", "Candidate B B"]), `S2 [${tag}] blind by default: "Candidate A" and "Candidate B" on the profiles and the dock, "Names hidden" on`, { names: l0.names, sw: l0.sw, calls: l0.calls });
    say(same(l0.rows, ["Current assessment", "Current assessment"]) && l0.match.length === 2 && l0.match.every(m => m.shown === m.eng), `S3 [${tag}] each profile has "Current assessment" with the match the engine gives (CalibEngine.score with the session's weights)`, { rows: l0.rows, match: l0.match });
    const mid = l0.stage ? l0.stage.l + l0.stage.w / 2 : 0;
    say(l0.dock && Math.abs(l0.dock.w - 640) <= 1 && Math.abs(l0.dock.l + l0.dock.w / 2 - mid) <= 1 && Math.abs(l0.stage.b - l0.dock.b - 16) <= 1.5 && Math.abs(l0.dock.h - 62) <= 2, `S4 [${tag}] the dock: one card 640 px wide, centred on the stage, 16 px above its bottom, 60 px high at "choose"`, { dock: l0.dock, stage: l0.stage });
    say(!BANNED.test(l0.text), `S5 [${tag}] no word AI, model, algorithm, Elo, LinkedIn or CRM on the calibration screen`, (l0.text.match(BANNED) || [])[0]);
    await shot(p, `${mode}-${w}-1-choose`);
    /* the names switch, key N */
    await p.keyboard.press("n"); await p.waitForTimeout(250); const ln = await look(p);
    say(ln.sw === "false" && ln.names.every(x => x && !/^Candidate [AB]$/.test(x)), `S6 [${tag}] key N shows the names (switch off)`, { sw: ln.sw, names: ln.names.map(x => x.length) });
    await p.keyboard.press("n"); await p.waitForTimeout(250); const ln2 = await look(p);
    say(ln2.sw === "true" && same(ln2.names, ["Candidate A", "Candidate B"]), `S6 [${tag}] key N again hides them`, { sw: ln2.sw, names: ln2.names });
    /* the refused empty confirm, then Back by Escape */
    await click(p, '[data-cd-choose="a"]', 300); const lw = await look(p);
    say(lw.dstate === "why" && lw.qn === "Why Candidate A?" && lw.tiles === Object.keys(l0.eng.weights).length, `S7 [${tag}] A opens "say why": "Why Candidate A?", one tile per scored criterion`, { dstate: lw.dstate, qn: lw.qn, tiles: lw.tiles });
    say(lw.dock && Math.abs(lw.dock.w - 640) <= 1 && lw.rowB > 0 && lw.rowB <= lw.dock.t && l0.rowB <= l0.dock.t, `S7 [${tag}] the dock stays 640 px wide and never reaches a "Current assessment" row (at "choose" and at "say why")`, { rowB: [l0.rowB, lw.rowB], dockTop: [l0.dock && l0.dock.t, lw.dock && lw.dock.t] });
    await shot(p, `${mode}-${w}-2-why`);
    await click(p, "[data-cd-confirm]", 300); const le = await look(p);
    say(le.dstate === "why" && le.msg.trim() === "Pick a reason, or No particular reason." && le.eng.answers === 0, `S8 [${tag}] an empty Confirm is refused with "Pick a reason, or No particular reason." and records nothing`, { dstate: le.dstate, msg: le.msg, answers: le.eng.answers });
    await p.keyboard.press("Escape"); await p.waitForTimeout(300); const lb = await look(p);
    say(lb.dstate === "choose" && lb.eng.answers === 0 && same(lb.st.ids, l0.st.ids), `S9 [${tag}] Escape goes back to "choose", same pair, nothing recorded`, { dstate: lb.dstate, answers: lb.eng.answers });
    /* one decision by keys: A, 1, Enter, (what changed), Enter */
    const bk = lb.eng.weights;
    await p.keyboard.press("a"); await p.waitForTimeout(200); await p.keyboard.press("1"); await p.waitForTimeout(150); await p.keyboard.press("Enter"); await p.waitForTimeout(350);
    const lk = await look(p);
    say(lk.dstate === "changed" && lk.eng.answers === 1 && cellsOk(lk, bk) && lk.nums.length === lk.cells.length * 2 - lk.cells.filter(c => c.mv === 0).length, `S10 [${tag}] a decision by keys (A, 1, Enter): "what changed" holds every scored criterion's weight, sum 100, the engine's, the move after minus before, and no other number`, { cells: lk.cells, eng: lk.eng.weights, nums: lk.nums });
    await shot(p, `${mode}-${w}-3-changed`);
    say(lk.dock && Math.abs(lk.dock.w - 640) <= 1 && lk.rowB <= lk.dock.t, `S10 [${tag}] at "what changed" the dock is 640 px wide and clear of the "Current assessment" rows`, { rowB: lk.rowB, dock: lk.dock });
    const dk = lk.draft || {};
    say(dk.pick && dk.pick.list.length === 1 && dk.pick.list[0].k === "A" && Object.keys(lk.eng.weights).every(id => dk.w[id] === lk.eng.weights[id]), `S11 [${tag}] the answer is saved in the need's draft: one pick (k "A") and the weights the engine gives`, { pick: dk.pick && dk.pick.list, w: dk.w, eng: lk.eng.weights });
    /* Undo at "what changed" */
    await click(p, "[data-cd-undo]", 350); const lu = await look(p);
    const du = lu.draft || {};
    say(lu.dstate === "choose" && lu.eng.answers === 0 && same(lu.eng.weights, bk) && same(lu.st.ids, lb.st.ids) && du.pick && du.pick.list.length === 0 && Object.keys(bk).every(id => du.w[id] === bk[id]), `S12 [${tag}] Undo takes the answer back: "choose" on the same pair, the engine's weights and the saved ones as before`, { dstate: lu.dstate, answers: lu.eng.answers, w: [bk, lu.eng.weights, du.w] });
    /* About equal */
    const be = lu.eng.weights;
    await click(p, '[data-cd-choose="equal"]', 300); const lq = await look(p);
    say(lq.dstate === "why" && lq.qn === "Why about equal?" && lq.tiles === 0, `S13 [${tag}] "About equal" asks "Why about equal?" with Another reason only`, { qn: lq.qn, tiles: lq.tiles });
    await click(p, "[data-cd-noreason]", 150); await click(p, "[data-cd-confirm]", 350); const lq2 = await look(p);
    say(lq2.dstate === "changed" && lq2.eng.answers === 1 && cellsOk(lq2, be) && (lq2.draft.pick.list.slice(-1)[0] || {}).k === "same", `S13 [${tag}] About equal recorded (k "same"): the cells are the engine's weights, sum 100`, { cells: lq2.cells, eng: lq2.eng.weights });
    await click(p, "[data-cd-next]", 400);
    /* Cannot tell */
    const lc0 = await look(p); await click(p, "[data-cd-cannot]", 400); const lc = await look(p);
    say(lc.dstate === "choose" && lc.eng.answers === lc0.eng.answers + 1 && same(lc.eng.weights, lc0.eng.weights) && !same(lc.st.ids, lc0.st.ids) && (lc.draft.pick.list.slice(-1)[0] || {}).k === "cannot", `S14 [${tag}] "Cannot tell" asks nothing, moves no weight, and brings a new pair`, { ids: [lc0.st.ids, lc.st.ids], w: [lc0.eng.weights, lc.eng.weights] });
    /* the round: decisions by mouse until 10 decisions (the key one was undone; About equal counts) or the engine's end */
    let n = 1, okAll = true, end = false;
    for (let i = 0; n < 10 && i < 20; i++) { const r = await decideMouse(p, i % 2 ? "b" : "a", tag, n + 1, true); if (r.end) { end = true; break; } if (!r.ok) { okAll = false; break; } n++; }
    const lr = await look(p);
    if (mode === "real") say(n === 10 && okAll, `S15 [${tag}] a full round of 10 decisions by mouse, each "what changed" the engine's weights, sum 100`, { n, okAll, end: lr.end });
    else say(okAll && (n === 10 || lr.end), `S15 [${tag}] decisions by mouse until 10 or the engine's end (the sample holds ${l0.ready} people with readings, never shown twice): ${n} decisions${lr.end ? ", then the end card" : ""}`, { n, okAll, end: lr.end });
    if (lr.end) await shot(p, `${mode}-${w}-4-end`);
    if (mode === "sample") say(lr.end && new RegExp(`You have seen all ${l0.ready} people of this need`).test(lr.text), `S15 [${tag}] the end card says in plain words that every person of the need was shown ("You have seen all ${l0.ready} people of this need")`, (lr.text || "").slice(0, 200));
    const dr = lr.draft || {}, kept = dr.pick ? dr.pick.list.filter(e => e.k !== "cannot").length : -1;
    say(kept === n && Object.keys(lr.eng.weights).every(id => dr.w[id] === lr.eng.weights[id]) && sum(lr.eng.weights) === 100, `S16 [${tag}] the need's draft holds the ${n} decisions and the engine's weights (sum 100)`, { kept, w: dr.w, eng: lr.eng.weights });
    /* the quality bar shows the engine's quality */
    /* real mode never compares sample people: every person of the step, and every one compared, comes from the database route's answer */
    const who = await p.evaluate(() => { const c = window.O01CALDOCK.active(); return { all: c.people().map(x => x.id), compared: [...new Set(c.list().flatMap(e => [e.a, e.b]).concat(c.state().ids || []))] }; });
    if (mode === "sample") who.all.forEach(id => SAMPLE_IDS.add(id));
    else { const sent = new Set(W.sent || []), sam = SAMPLE_IDS.size ? SAMPLE_IDS : new Set(Array.from({ length: 10 }, (_, i) => "s" + i));
      say(sent.size > 0 && who.all.length === sent.size && who.all.every(id => sent.has(id)) && who.compared.length >= 2 && who.compared.every(id => sent.has(id)) && !who.all.some(id => sam.has(id)),
        `R1 [${tag}] real mode compares only the database route's people: ${who.all.length} people, all of the ${sent.size} the route sent, ${who.compared.length} compared, none of the sample's ${sam.size}`, { all: who.all.slice(0, 12), compared: who.compared.slice(0, 6), sent: sent.size, sampleHit: who.all.filter(id => sam.has(id)) }); }
    say(lr.quality === lr.eng.quality.value, `S17 [${tag}] the quality bar shows the engine's quality (${lr.eng.quality.value}%, ${lr.eng.quality.word})`, { shown: lr.quality, eng: lr.eng.quality });
    /* Create the need: the weights saved on the need equal the engine's */
    const engW = lr.eng.weights;
    await click(p, "[data-s-next]", 600); const s1 = await step(p); await click(p, "[data-s-next]", 1200);
    const nd = await p.evaluate(() => { const n = window.O01X.open || {}, m = window.O01X.model; return { need: n.need, picks: n.calib && n.calib.picks ? n.calib.picks.length : 0, kinds: n.calib ? [...new Set(n.calib.picks.map(x => x.k))] : [], mw: m && m.scored ? Object.fromEntries(m.scored.map(c => [c.name, m.S.w[c.id]])) : null }; });
    const byName = Object.fromEntries((l0.st && lr.draft && lr.draft.ac ? lr.draft.ac.filter(c => !c.must).map(c => [c.name, engW[c.id]]) : []));
    say(s1 === "schedule" && nd.picks === n && !nd.kinds.includes("cannot") && nd.mw && Object.keys(byName).length >= 2 && Object.keys(byName).every(k => nd.mw[k] === byName[k]), `S18 [${tag}] Create the need: n.calib holds the ${n} picks (no "Cannot tell"), the need's weights equal the engine's`, { s1, nd, byName });
    say(W.e.length === 0, `[${tag}] no page error`, W.e.slice(0, 3));
  } catch (e) { bad++; console.log(`BAD [${tag}] crashed -> ` + String(e).slice(0, 300)); }
  await p.close();
}

/* Calibrate later: the step is skipped, the weights stay, the need stores no choices (sample, 1440x900) */
if (!process.env.ONLY || process.env.ONLY === "later") {
  const W = await open("sample", 1440, 900), p = W.p;
  try {
    await toCalibrate(W, "sample");
    const w0 = (await look(p)).eng.weights; await decideMouse(p, "a", "later", 1, false);
    await click(p, "[data-cal-later]", 600); const s = await step(p); const l = await look(p);
    say(s === "schedule" && l.draft && l.draft.pick && l.draft.pick.skipped === true && l.draft.pick.list.length === 0 && Object.keys(w0).every(id => l.draft.w[id] === w0[id]), "L1 [later] Calibrate later goes to the next step, keeps no choice, the weights as before the choices", { step: s, pick: l.draft && l.draft.pick, w: [w0, l.draft && l.draft.w] });
    await click(p, "[data-s-next]", 1200);
    const st = await p.evaluate(() => { const n = window.O01X.open || {}; return { step: (document.querySelector("#view .scr .o01nn") || {}).dataset?.step, calib: n.calib === undefined ? "none" : n.calib }; });
    say(st.step === "done" && st.calib === "none", "L2 [later] a need created after Calibrate later stores no choices", st);
    say(W.e.length === 0, "[later] no page error", W.e.slice(0, 3));
  } catch (e) { bad++; console.log("BAD [later] crashed -> " + String(e).slice(0, 300)); }
  await p.close();
}
/* ---- a case (shape only, invented words): a sample need whose five drafted criteria (a role, a field of study, a country,
   a soft skill, a sector "is a plus") give 0 to 9 of the 10 sample people; and the same with all 10 at 0. The step must start, pair, decide, end. ---- */
const C5 = (sector) => ({ title: null, criteria: [["Quarnix", 3], ["Velbritics", 2], ["Ostrovania", 2], ["Plimsiness", 1], [sector, 1]].map(([name, weight]) => ({ name, type: "soft", weight, assess: "Stated" })) });
for (const [name, RS, unread] of [["owner", C5("Aerospace"), 4], ["zero", C5("Zentharine"), 5]]) for (const [w, h] of [[1440, 900], [1280, 800]]) {
  const tag = `${name} ${w}`; if (process.env.ONLY && process.env.ONLY !== tag && process.env.ONLY !== name) continue;
  const W = await open("sample", w, h, RS), p = W.p;
  try {
    await toCalibrate(W, "sample");
    const l0 = await look(p), zeros = l0.st ? await p.evaluate(() => window.O01CALDOCK.active().people().filter(x => Object.values(x.scores).every(v => !v)).length) : null;
    say(l0.has && l0.dstate === "choose" && l0.names.length === 2 && l0.ready === 10, `O1 [${tag}] the step starts: two profiles and the dock at "choose", all 10 sample people in (${zeros} of them at 0 on every criterion)`, { has: l0.has, dstate: l0.dstate, names: l0.names, ready: l0.ready, empty: l0.empty, zeros });
    if (!l0.dstate) throw new Error("no dock");
    const plain = await p.evaluate(() => (document.querySelector("[data-cd-plain]") || {}).innerText || "");
    const inBar = await p.evaluate(() => { const b = document.querySelector("[data-cd-bar]").getBoundingClientRect(); return [...document.querySelectorAll("[data-cd-bar] button, [data-cd-bar] [data-cd-note]")].map(e => { const r = e.getBoundingClientRect(); return { t: e.innerText.trim(), tip: e.title || "", learned: e.hasAttribute("data-cd-learned"), undo: e.hasAttribute("data-cd-undo"), note: e.hasAttribute("data-cd-note"), in: r.left >= b.left - 0.5 && r.right <= b.right + 0.5, whole: e.scrollWidth <= e.clientWidth + 1 }; }); });
    const narrow = (await p.evaluate(() => document.querySelector("[data-cd]").getBoundingClientRect().width)) < 1360, formOk = x => x.note ? x.t === (narrow ? "Differ little" : "These two differ little on your criteria") && x.tip === "These two differ little on your criteria" : x.learned ? x.t === (narrow ? "Learned" : "What Moonshine learned") : x.undo ? x.t === (narrow ? "" : "Undo") && /Undo/.test(x.tip) : true;
    say(inBar.length >= 5 && inBar.every(x => x.in && x.whole && formOk(x)) && inBar.some(x => x.note) && inBar.some(x => x.learned), `O5 [${tag}] every control of the thin bar and its note lie whole inside the bar, ${narrow ? 'in their short forms ("Differ little", "Learned", Undo as its icon) as the panel is under 1,360 px' : "in words"}`, inBar);
    say(l0.st.plain === true && plain === "These two differ little on your criteria", `O2 [${tag}] a pair from the fallback says so on the thin bar ("These two differ little on your criteria")`, { plain: l0.st.plain, text: plain });
    await click(p, "[data-cd-col] .pk-asm-row >> nth=0", 300);
    const nr = await p.evaluate(() => document.querySelectorAll('[data-cd-col="a"] [data-unread]').length);
    say(nr === unread, `O3 [${tag}] "Current assessment" says "not read yet" for the ${unread} criteria nobody of the need has a result on`, nr);
    await shot(p, `${name}-${w}-1-choose`);
    let n = 0, okAll = true;
    for (let i = 0; i < 8; i++) { const r = await decideMouse(p, i % 2 ? "b" : "a", tag, n + 1, n > 0); if (r.end) break; if (!r.ok) { okAll = false; break; } if (n === 0) { /* the first "what changed" picture */ } n++; }
    const lr = await look(p);
    say(okAll && n === 5 && lr.end && /You have seen all 10 people of this need/.test(lr.text) && sum(lr.eng.weights) === 100 && Object.keys(lr.eng.weights).length === 5, `O4 [${tag}] 5 decisions by mouse, each "what changed" with all 5 weights, the engine's, sum 100; then the end card`, { n, okAll, end: lr.end, w: lr.eng && lr.eng.weights });
    await shot(p, `${name}-${w}-4-end`);
    say(W.e.length === 0, `[${tag}] no page error`, W.e.slice(0, 3));
  } catch (e) { bad++; console.log(`BAD [${tag}] crashed -> ` + String(e).slice(0, 300)); }
  await p.close();
}
/* ---- the owner's case of 15:04 (shape only, invented words): five drafted criteria, THREE must-haves that no sample person passes and two
   scored criteria. ---- */
const M5 = { title: null, criteria: [["Quarnixing", "hard", 1], ["Velbritics", "hard", 1], ["Ostrovanian", "hard", 1], /* invented words only: "degree" or "licence" would be passed by a sample person */ ["Plimsiness", "soft", 2], ["Aerospace", "soft", 1]].map(([name, type, weight]) => ({ name, type, weight, assess: "Stated" })) };
for (const [w, h] of [[1440, 900], [1280, 800]]) {
  const tag = `musts ${w}`; if (process.env.ONLY && process.env.ONLY !== tag && process.env.ONLY !== "musts") continue;
  const W = await open("sample", w, h, M5), p = W.p;
  try {
    await toCalibrate(W, "sample");
    const roundT = () => p.evaluate(() => ((document.querySelector("[data-cd-round]") || {}).innerText || "").replace(/\s+/g, " ").trim());
    const l0 = await look(p), r0 = await roundT();
    const mu = await p.evaluate(() => { const c = window.O01CALDOCK.active(); return c ? c.people().filter(x => Object.values(x.musts).some(v => v === false)).length : null; });
    say(l0.has && l0.dstate === "choose" && l0.names.length === 2, `M1 [${tag}] the step starts: two profiles and the dock at "choose" (${mu} of 10 sample people miss a must-have)`, { dstate: l0.dstate, names: l0.names, empty: l0.empty, end: l0.end, mu });
    say(r0 === "Round 1 · 10 people left", `M2 [${tag}] the bar reads "Round 1 · 10 people left"`, r0);
    const fails = await p.evaluate(() => [...document.querySelectorAll("[data-cd-col] .pk-profile")].map(e => e.querySelectorAll(".pk-asm-must.is-no").length));
    say(fails.length === 2 && fails.every(n => n === 3), `M3 [${tag}] each profile's Current assessment shows its 3 must-haves as failed`, fails);
    const note = await p.evaluate(() => (document.querySelector("[data-cd-mustnote]") || {}).innerText || "");
    say(note === "Neither meets every must-have", `M4 [${tag}] the bar says it in one line: "Neither meets every must-have"`, note);
    const nv = await p.evaluate(() => { const e = document.querySelector("[data-cd-note]"), b = document.querySelector("[data-cd-bar]").getBoundingClientRect(); if (!e) return { t: null }; const r = e.getBoundingClientRect(); return { t: e.innerText.trim(), tip: e.title, in: r.left >= b.left - 0.5 && r.right <= b.right + 0.5, whole: e.scrollWidth <= e.clientWidth + 1 }; });
    const pw = await p.evaluate(() => document.querySelector("[data-cd]").getBoundingClientRect().width);
    say(nv.t === (pw < 1360 ? "Both miss a must-have" : "Neither meets every must-have") && nv.tip === "Neither meets every must-have" && nv.in && nv.whole, `M4 [${tag}] on screen the note reads "${pw < 1360 ? "Both miss a must-have" : "Neither meets every must-have"}" (panel ${Math.round(pw)} px), whole, the full sentence in its tip`, nv);
    await shot(p, `musts-${w}-1-choose`);
    const counts = [r0]; let okAll = true, endAt = -1;
    for (let i = 0; i < 6; i++) {
      const r = await decideMouse(p, i % 2 ? "b" : "a", tag, i + 1, true); if (r.end) { endAt = i; break; } if (!r.ok) { okAll = false; break; }
      const l = await look(p); counts.push(l.end ? "end" : await roundT());
      if (!l.end) { const f = await p.evaluate(() => [...document.querySelectorAll("[data-cd-col] .pk-profile")].map(e => e.querySelectorAll(".pk-asm-must.is-no").length)); if (!f.every(n => n === 3)) okAll = false; }
      if (i === 0) await shot(p, `musts-${w}-2-after-one`);
    }
    const ppl = counts.map(t => t === "end" ? "end" : +((/· (\d+) (people|person) left/.exec(t) || [])[1]));
    say(okAll && JSON.stringify(ppl) === JSON.stringify([10, 8, 6, 4, 2, "end"]), `M5 [${tag}] decisions by mouse, each the engine's weights summing to 100, the must-haves still failed on every pair: the count goes 10, 8, 6, 4, 2, and the end card comes only when fewer than 2 are left`, { ppl, okAll, endAt });
    await shot(p, `musts-${w}-4-end`);
    say(W.e.length === 0, `[${tag}] no page error`, W.e.slice(0, 3));
  } catch (e) { bad++; console.log(`BAD [${tag}] crashed -> ` + String(e).slice(0, 300)); }
  await p.close();
}
/* ---- calib-end: the end card "What Moonshine learned" and the empty About cell. Sample, both windows. Every number and sentence
   of the card is the formula's summary(); "Use these weights" saves exactly what apply(accepted ids) returns. ---- */
const endLook = p => p.evaluate(() => {
  const q = s => document.querySelector(s), qa = s => [...document.querySelectorAll(s)], R = e => { if (!e) return null; const r = e.getBoundingClientRect(); return { l: r.left, t: r.top, w: r.width, h: r.height, r: r.right, b: r.bottom }; };
  const c = window.O01CALDOCK.active(), sm = c.session.summary(), card = q(".ce-card"), cs = card ? getComputedStyle(card) : null;
  const txt = card ? (() => { const k = card.cloneNode(true); k.querySelectorAll(".ce-cn, [data-ce-kind='unused'] .ce-seg, [data-ce-kind='unused'] .ce-pd").forEach(e => e.remove()); return k.innerText;  })() : "";
  return { sm, ready: c.people().length, n: c.list().filter(e => e.k !== "cannot").length, card: R(card), stage: R(q("[data-cd-stage]")),
    look: cs ? { bg: cs.backgroundColor, radius: cs.borderTopLeftRadius, border: cs.borderTopWidth } : null,
    head: (q("[data-ce-head]") || {}).innerText || "", taught: (q("[data-ce-taught]") || {}).innerText || "", ttl: qa(".ce-st").map(e => e.innerText.trim()),
    rows: qa("[data-ce-crit]").map(e => ({ id: e.dataset.ceCrit, name: e.querySelector(".ce-cn").innerText.trim(), before: +e.querySelector("[data-ce-before]").dataset.ceBefore, after: +e.querySelector("[data-ce-after]").dataset.ceAfter, bt: e.querySelector("[data-ce-before]").innerText.trim(), at: e.querySelector("[data-ce-after]").innerText.trim(), mv: e.querySelector("[data-ce-move]").dataset.ceMove, mvc: getComputedStyle(e.querySelector("[data-ce-move]")).color, sure: e.querySelector("[data-ce-sure]").innerText.trim() })),
    props: qa("[data-ce-prop]:not([data-ce-kind='must']):not([data-ce-kind='new'])").map(e => ({ id: e.dataset.ceProp, kind: e.dataset.ceKind, text: e.querySelector("[data-ce-ptext]").innerText.trim(), pd: (e.querySelector(".ce-pd") || {}).innerText || "", acc: e.querySelector("[data-ce-acc]").classList.contains("on"), ref: e.querySelector("[data-ce-ref]").classList.contains("on"), accT: e.querySelector("[data-ce-acc]").innerText.trim(), refT: e.querySelector("[data-ce-ref]").innerText.trim() })),
    kept: (q("[data-ce-kept]") || {}).innerText || "",
    fit: (() => { const b = q(".ce-body"), f = q(".ce-foot"); return b && f ? { sh: b.scrollHeight, ch: b.clientHeight, top: b.scrollTop, scr: card.classList.contains("ce-scr"), shadow: getComputedStyle(f).boxShadow, foot: R(f) } : null; })(),
    checks: qa("[data-ce-check]").map(e => ({ text: e.innerText.trim(), sign: !!e.querySelector("svg.cd-warn") })), agree: (q("[data-ce-agree]") || {}).innerText || "",
    use: (() => { const u = q("[data-ce-use]"); return u ? { t: u.innerText.trim(), bg: getComputedStyle(u).backgroundColor } : null; })(), goon: !!q("[data-ce-goon]"), txt,
    names: qa("[data-ce-crit] .ce-cn").map(e => e.innerText) };
});
const aboutLook = p => p.evaluate(() => {
  const c = window.O01CALDOCK.active(), st = c.state(), by = Object.fromEntries(c.people().map(x => [x.id, x]));
  return ["a", "b"].map((s, i) => { const col = document.querySelector(`[data-cd-col="${s}"]`), card = col.querySelector('[data-section="about"]'), no = col.querySelector("[data-noabout]"), r = e => e ? e.getBoundingClientRect() : null;
    const ln = no && no.querySelector(".pk-noab"); return { id: st.ids[i], has: !!String(by[st.ids[i]].about || "").trim(), card: card ? { t: r(card).top, h: r(card).height } : null,
      no: no ? { t: r(no).top, h: r(no).height, text: no.innerText.trim(), lineT: r(ln).top - r(no).top, color: getComputedStyle(ln).color, vis: getComputedStyle(no).visibility } : null,
      exp: (() => { const e = col.querySelector('[data-section="exp"]'); return e ? r(e).top : null; })() }; });
});
for (const [w, h] of [[1440, 900], [1280, 800]]) {
  const tag = `end ${w}`; if (process.env.ONLY && process.env.ONLY !== tag && process.env.ONLY !== "end") continue;
  const W = await open("sample", w, h), p = W.p;
  try {
    await toCalibrate(W, "sample");
    const l0 = await look(p); if (!l0.dstate) throw new Error("no dock: " + l0.empty);
    /* the empty About cell, on every pair where one profile has an About and the other has none */
    const abouts = []; let aboutShot = false;
    const checkAbout = async () => { const ab = await aboutLook(p); if (ab[0].has !== ab[1].has) { abouts.push(ab); if (!aboutShot) { aboutShot = true; await shot(p, `end-${w}-about`); } } };
    await checkAbout();
    /* "Go on calibrating" while people are left: the end card opened mid-way returns to the same pair */
    let n = 0, okAll = true, goon = null;
    let agree1 = null, esc = null;
    for (let i = 0; i < 8; i++) {
      if (n === 1 && !agree1) { await click(p, "[data-cd-learned]", 300); const e1 = await endLook(p);
        agree1 = { card: !!e1.card, line: e1.agree, hit: e1.sm.hitRate, answers: e1.n }; await click(p, "[data-ce-goon]", 400); }
      if (n === 2 && !goon) { const ids0 = (await look(p)).st.ids; await click(p, "[data-cd-learned]", 300); const e0 = await endLook(p);
        await click(p, "[data-ce-goon]", 400); const l2 = await look(p); goon = { card: !!e0.card, shown: e0.goon, back: l2.dstate === "choose" && !l2.end && same(l2.st.ids, ids0) }; }
      if (n === 3 && !esc) { const ids0 = (await look(p)).st.ids; await click(p, "[data-cd-learned]", 300); const o1 = !!(await endLook(p)).card;
        await p.keyboard.press("Escape"); await p.waitForTimeout(300); const l3 = await look(p);
        await click(p, "[data-cd-learned]", 300); const o2 = !!(await endLook(p)).card; await click(p, "[data-cd-learned]", 300); const l4 = await look(p);
        esc = { o1, escBack: l3.dstate === "choose" && !l3.end && same(l3.st.ids, ids0), o2, btnBack: l4.dstate === "choose" && !l4.end && same(l4.st.ids, ids0) }; }
      const r = await decideMouse(p, i % 2 ? "b" : "a", tag, n + 1, true); if (r.end) break; if (!r.ok) { okAll = false; break; } n++;
      const lx = await look(p); if (!lx.end) await checkAbout();
    }
    say(!!agree1 && agree1.card && agree1.answers === 1 && agree1.line === "" && agree1.hit.of < 2, `E7 [${tag}] after one answer the end card has no agreement line (the summary counts ${agree1 && agree1.hit.of} choice)`, agree1);
    say(!!goon && goon.card && goon.shown && goon.back, `E0 [${tag}] with people left, the thin bar's "What Moonshine learned" opens the card with "Go on calibrating", which returns to the same pair`, goon);
    say(!!esc && esc.o1 && esc.escBack && esc.o2 && esc.btnBack, `E0 [${tag}] Escape, or the bar's button again, closes the card and the pair is unchanged`, esc);
    say(abouts.length > 0 && abouts.every(ab => { const [x, y] = ab[0].has ? [ab[0], ab[1]] : [ab[1], ab[0]]; return x.card && y.no && y.no.text === "No About in this profile" && y.no.vis === "visible" && Math.abs(x.card.t - y.no.t) <= 1 && Math.abs(x.card.h - y.no.h) <= 1 && y.no.lineT <= 20 && y.no.color === "rgba(0, 0, 0, 0.6)" && Math.abs(ab[0].exp - ab[1].exp) <= 1; }),
      `A1 [${tag}] where one profile has no About and the other has one, the empty cell shows one quiet line "No About in this profile" in second-level text, top-aligned, and the sections stay level (${abouts.length} pairs)`, abouts);
    await p.mouse.move(2, 2); await p.waitForTimeout(200); /* the pointer off the card: a hovered button shows its hover colour */
    const e = await endLook(p), sm = e.sm, ids = Object.keys(sm.before), lr = await look(p);
    say(okAll && lr.end, `E1 [${tag}] decisions by mouse until the end card (${n} decisions)`, { n, okAll, end: lr.end });
    if (lr.end) await shot(p, `end-${w}-card`);
    const mid = e.stage ? e.stage.l + e.stage.w / 2 : 0, cw = w === 1440 ? 720 : 640;
    say(e.card && Math.abs(e.card.w - cw) <= 1 && Math.abs(e.card.l + e.card.w / 2 - mid) <= 1 && e.look.bg === "rgb(255, 255, 255)" && e.look.radius === "16px" && e.look.border === "1px", `E2 [${tag}] one white card, ${cw} px wide, centred on the stage, radius 16, 1 px line`, { card: e.card, mid, look: e.look });
    say(e.head === `You have seen all ${e.ready} people of this need.` && e.taught === `${e.n} answers taught the weights.`, `E3 [${tag}] the head: "You have seen all ${e.ready} people of this need." and "${e.n} answers taught the weights."`, { head: e.head, taught: e.taught });
    const UPC = "rgb(15, 123, 85)", DNC = "rgb(107, 114, 128)", SAMEC = "rgb(160, 166, 176)";
    say(e.ttl[0] === "What Moonshine learned" && e.rows.length === ids.length && sum(Object.fromEntries(e.rows.map(r => [r.id, r.after]))) === 100 && e.rows.every(r => r.before === sm.before[r.id] && r.after === sm.after[r.id] && r.bt === sm.before[r.id] + "%" && r.at === sm.after[r.id] + "%" && r.sure === sm.sure[r.id] && r.mv === (sm.after[r.id] > sm.before[r.id] ? "up" : sm.after[r.id] < sm.before[r.id] ? "down" : "same") && r.mvc === (r.mv === "up" ? UPC : r.mv === "down" ? DNC : SAMEC)),
      `E4 [${tag}] "What Moonshine learned": one line per scored criterion with the summary's weight before, after (sum 100), its move (green up, grey down, light grey same) and sure word`, { rows: e.rows, before: sm.before, after: sm.after, sure: sm.sure });
    const sp = sm.proposals.filter(x => x.kind !== "said-done"), sc = sm.proposals.filter(x => x.kind === "said-done").concat(sm.checks);
    const random = sm.checks.some(x => x.kind === "random"), cname = id => (e.rows.find(r => r.id === id) || {}).name;
    const propOk = (x, q) => x.id === q.id && x.acc !== x.ref && x.acc === (q.kind === "weight" && !random) && (q.kind === "unused"
      ? x.text === `${cname(q.detail.criterion)} did not explain any of your choices.` && x.accT === "Set to 0" && x.refT === "Keep its weight" && x.pd === "Set to 0: it stays in the list and no longer counts. Keep: it stays with its weight."
      : x.text === q.text && x.accT === "Accept" && x.refT === "Refuse");
    say(e.props.length === sp.length && e.props.every((x, i) => propOk(x, sp[i])), `E5 [${tag}] the proposals are the summary's (${sp.length}); "unused" reads "<name> did not explain any of your choices." with "Set to 0" / "Keep its weight" (Keep at the start); weight changes start ${random ? "refused (answers no better than chance)" : "accepted"}`, { shown: e.props, sm: sp, random });
    say(random && e.kept === "Start weights kept: your answers do not yet tell the weights.", `E5 [${tag}] the summary says the answers are no better than chance: one quiet line "Start weights kept: your answers do not yet tell the weights."`, { random, kept: e.kept });
    /* the card inside the stage: at most the stage's height minus 32, its body scrolls, a shadow over the foot while content is under it */
    const fitOk = f => f && e.card.h <= e.stage.h - 32 + 1 && e.card.t >= e.stage.t && e.card.b <= e.stage.b && f.foot.b <= e.stage.b;
    const f0 = e.fit, under0 = f0 && f0.sh > f0.ch + f0.top + 1;
    say(fitOk(f0) && (w === 1280 ? under0 : true) && f0.scr === under0 && (f0.shadow !== "none") === under0, `E14 [${tag}] the card fits the stage (height ${e.card && Math.round(e.card.h)} <= ${e.stage && Math.round(e.stage.h - 32)}); ${under0 ? "its body scrolls and a shadow shows over the foot" : "nothing is under the foot, no shadow"}`, { card: e.card, stage: e.stage, fit: f0 });
    if (under0) { await p.evaluate(() => { const b = document.querySelector(".ce-body"); b.scrollTop = b.scrollHeight; b.dispatchEvent(new Event("scroll")); }); await p.waitForTimeout(250); await shot(p, `end-${w}-card-scrolled`); const f1 = (await endLook(p)).fit;
      say(f1 && !f1.scr && f1.shadow === "none" && f1.sh <= f1.ch + f1.top + 1, `E14 [${tag}] scrolled to its end, the body leaves nothing under the foot and the shadow goes`, f1);
      await p.evaluate(() => { const b = document.querySelector(".ce-body"); b.scrollTop = 0; b.dispatchEvent(new Event("scroll")); }); await p.waitForTimeout(150); }
    say(e.checks.length === sc.length && e.checks.every((x, i) => x.text === sc[i].text && x.sign), `E6 [${tag}] the checks are the summary's (${sc.length}), one quiet line each with the warning sign`, { shown: e.checks, sm: sc.map(x => x.text) });
    const ag = sm.hitRate && sm.hitRate.of >= 2 ? `Moonshine agrees with ${sm.hitRate.agree} of your ${sm.hitRate.of} choices` : "";
    say(e.agree === ag, `E7 [${tag}] the agreement line is the summary's hitRate ("${ag}")`, { shown: e.agree, hit: sm.hitRate });
    /* every number on the card is the summary's (or the count of people and answers) */
    const allowed = new Set([e.ready, e.n, ...Object.values(sm.before), ...Object.values(sm.after), sm.hitRate.agree, sm.hitRate.of, ...[...sm.proposals, ...sm.checks].flatMap(x => (x.text.match(/\d+/g) || []).map(Number))]);
    const nums = (e.txt.match(/\d+/g) || []).map(Number);
    say(nums.every(x => allowed.has(x)) && !BANNED.test(e.txt + e.names.join(" ")), `E8 [${tag}] every number on the card comes from the summary, and no word AI, model, algorithm, Elo, LinkedIn or CRM`, { nums, allowed: [...allowed] });
    const useT0 = e.props.some(x => x.acc) ? "Use these weights" : "Keep the start weights";
    say(e.use && e.use.t === useT0 && e.use.bg === "rgb(20, 20, 20)" && !e.goon, `E9 [${tag}] the foot: the dark button reads "${useT0}" (${e.props.filter(x => x.acc).length} proposals accepted at the start); no "Go on calibrating" when nobody is left`, { use: e.use, goon: e.goon });
    /* Use these weights, with the default answers, then with every proposal flipped: what is saved is exactly apply(accepted ids) */
    const saveWith = async () => { await click(p, "[data-ce-use]", 400); return p.evaluate(() => { const c = window.O01CALDOCK.active(), s = c.saved ? c.saved() : null, d = (window.AppStore.get("ui.newneed", { d: null }, 1) || {}).d; return { saved: s, ap: s ? c.session.apply(s.accepted) : null, dw: d && d.w, said: (document.querySelector("[data-ce-said]") || {}).innerText || "" }; }); };
    const s1 = await saveWith(), acc0 = random ? [] : sp.filter(x => x.kind === "weight").map(x => x.id), acc1 = sp.filter(x => x.kind === "weight").map(x => x.id);
    const scoredOk = x => x.saved && Object.keys(sm.before).every(id => x.dw[id] === (x.ap.weights[id] != null ? x.ap.weights[id] : 0)) && sum(Object.fromEntries(Object.keys(sm.before).map(id => [id, x.dw[id]]))) === 100 && same(x.saved.weights, x.ap.weights);
    say(scoredOk(s1) && same(s1.saved.accepted, acc0) && /Saved with the need/.test(s1.said), `E10 [${tag}] "Use these weights" with the start choices saves through onSave exactly apply(${JSON.stringify(acc0)}): the need's draft holds those weights`, s1);
    for (const x of sp.filter(x => x.kind === "weight")) await click(p, `[data-ce-acc="${x.id}"]`, 250);
    const s1b = await saveWith(), useT1 = await p.evaluate(() => (document.querySelector("[data-ce-use]") || {}).innerText || "");
    say(acc1.length > 0 && scoredOk(s1b) && same(s1b.saved.accepted, acc1) && useT1.trim() === "Use these weights" && useT0 === "Keep the start weights", `E10 [${tag}] Accept on the ${acc1.length} weight proposals saves apply(${JSON.stringify(acc1)}), and the button now reads "Use these weights" (it read "Keep the start weights" with none accepted)`, { s1b, useT0, useT1 });
    for (const x of sp.filter(x => x.kind === "weight")) await click(p, `[data-ce-ref="${x.id}"]`, 250);
    const e2 = await endLook(p);
    const s2 = await saveWith();
    say(acc1.length > 0 && e2.props.every(x => x.acc !== x.ref && !x.acc) && scoredOk(s2) && same(s2.saved.accepted, []) && !same(s2.saved.weights, s1b.saved.weights),
      `E11 [${tag}] Refuse changes what is saved exactly as apply says: the ${acc1.length} weight proposals refused save apply([]), not apply(${JSON.stringify(acc1)})`, { s2, before: s1b.saved && s1b.saved.weights });
    await click(p, `[data-ce-acc="${acc1[0]}"]`, 250); const s3 = await saveWith();
    say(scoredOk(s3) && same(s3.saved.accepted, [acc1[0]]), `E11 [${tag}] Accept again on ${acc1[0]} saves apply(["${acc1[0]}"])`, s3);
    /* an accepted "unused" proposal: the criterion stays in the need's list at 0, the sum stays 100 */
    const un = sp.filter(x => x.kind === "unused");
    for (const x of un) await click(p, `[data-ce-acc="${x.id}"]`, 250);
    const s4 = await saveWith(), ac4 = await p.evaluate(() => ((window.AppStore.get("ui.newneed", { d: null }, 1) || {}).d || {}).ac || []);
    say(un.length > 0 && scoredOk(s4) && un.every(x => s4.saved.accepted.includes(x.id) && s4.dw[x.detail.criterion] === 0 && ac4.some(c => c.id === x.detail.criterion && !c.must)),
      `E13 [${tag}] accepting the ${un.length} "unused" proposal(s) saves apply(${JSON.stringify(s4.saved && s4.saved.accepted)}): the criterion stays in the need's list at 0, the weights sum to 100`, { s4, un: un.map(x => x.detail), ac: ac4.map(c => [c.id, c.must]) });
    /* Undo in the thin bar still takes back the last answer */
    const a0 = lr.eng.answers; await click(p, "[data-cd-undo]", 400); const lu = await look(p);
    say(!lu.end && lu.dstate === "choose" && lu.eng.answers === a0 - 1, `E12 [${tag}] Undo on the end card takes back the last answer and brings its pair back`, { end: lu.end, dstate: lu.dstate, answers: [a0, lu.eng.answers] });
    say(W.e.length === 0, `[${tag}] no page error`, W.e.slice(0, 3));
  } catch (e) { bad++; console.log(`BAD [${tag}] crashed -> ` + String(e).slice(0, 300)); }
  await p.close();
}
/* Driven through the real
   O01CALDOCK.create with invented people and two saved answers in which the chosen person lacks the must-have and a typed reason repeats. ---- */
for (const [w, h] of [[1440, 900], [1280, 800]]) {
  const tag = `notes ${w}`; if (process.env.ONLY && process.env.ONLY !== tag && process.env.ONLY !== "notes") continue;
  const W = await open("sample", w, h), p = W.p;
  try {
    await toCalibrate(W, "sample");
    const r = await p.evaluate(() => {
      const P = (id, a, b, m) => ({ id, name: "Invented " + id, title: "Invented role", scores: { C1: a, C2: b }, musts: { M1: m }, proof: {} });
      const saves = [];
      const host = document.createElement("div"); host.style.cssText = "position:fixed;inset:0;z-index:999;background:#fff"; document.body.appendChild(host);
      const ctl = window.O01CALDOCK.create({ people: [P("q1", 3, 7, false), P("q2", 8, 2, true), P("q3", 4, 6, false), P("q4", 7, 3, true)], criteria: [{ id: "C1", name: "Quarnix", w0: 50 }, { id: "C2", name: "Velbritics", w0: 50 }], musts: [{ id: "M1", name: "Ostrovanian licence" }],
        saved: [{ a: "q1", b: "q2", k: "A", reasons: [], other: "zorblat ease", noReason: false }, { a: "q3", b: "q4", k: "A", reasons: [], other: "zorblat ease", noReason: false }], onSave: (l, wt, ap) => saves.push({ wt, ap }) });
      ctl.mount(host);
      const sm = ctl.session.summary(), props = [...host.querySelectorAll("[data-ce-prop]")].map(e => ({ id: e.dataset.ceProp, kind: e.dataset.ceKind, note: (e.querySelector("[data-ce-note]") || {}).innerText || "", buttons: e.querySelectorAll("button").length }));
      host.querySelector("[data-ce-use]").click();
      const wp = host.querySelector('[data-ce-prop^="weight-"]');
      const out = { sm: sm.proposals, checks: sm.checks.map(x => x.kind), props, saved: ctl.saved(), saves: saves.length, weightAcc: wp ? wp.querySelector("[data-ce-acc]").classList.contains("on") : null, kept: !!host.querySelector("[data-ce-kept]") };
      return out; });
    const must = r.sm.find(x => x.kind === "must"), nw = r.sm.find(x => x.kind === "new"), pm = must && r.props.find(x => x.id === must.id), pn = nw && r.props.find(x => x.id === nw.id);
    say(!!pm && pm.buttons === 0 && pm.note === `You chose against this must-have ${must.detail.times} times. Change it in Criteria.`, `N1 [${tag}] a "must" proposal shows as a quiet note with no button: "You chose against this must-have N times. Change it in Criteria."`, { must, pm, props: r.props });
    say(!!pn && pn.buttons === 0 && pn.note === `You gave this reason ${nw.detail.times} times: ${nw.detail.reason}. Add it as a criterion in Criteria.`, `N2 [${tag}] a "new" proposal shows as a quiet note with no button: "You gave this reason N times: <text>. Add it as a criterion in Criteria."`, { nw, pn });
    say(!r.checks.includes("random") && r.weightAcc === true && !r.kept, `N4 [${tag}] when the summary has no "no better than chance" check, a weight proposal starts accepted and no "Start weights kept" line shows`, { checks: r.checks, weightAcc: r.weightAcc, kept: r.kept });
    say(r.saved && r.saves === 1 && !r.saved.accepted.some(id => /^(must|new)-/.test(id)), `N3 [${tag}] "Use these weights" never accepts a "must" or "new" proposal`, r.saved);
    say(W.e.length === 0, `[${tag}] no page error`, W.e.slice(0, 3));
  } catch (e) { bad++; console.log(`BAD [${tag}] crashed -> ` + String(e).slice(0, 300)); }
  await p.close();
}
/* ---- each judgment stores its reason: one ticked criterion, a typed reason, "No particular reason"; then the stored entries
   are replayed into a new session by the dock's own create({ saved }) (the path calDock takes with the draft's list) and still hold them. ---- */
const TYPED = "Invented reason Zelvarine";
for (const [w, h] of [[1440, 900], [1280, 800]]) {
  const tag = `reasons ${w}`; if (process.env.ONLY && process.env.ONLY !== tag && process.env.ONLY !== "reasons") continue;
  const W = await open("sample", w, h), p = W.p;
  try {
    await toCalibrate(W, "sample");
    if (!(await look(p)).dstate) throw new Error("no dock");
    const last = () => p.evaluate(() => { const d = (window.AppStore.get("ui.newneed", { d: null }, 1) || {}).d; const l = (d && d.pick && d.pick.list) || []; return { n: l.length, e: l[l.length - 1] || null }; });
    /* 1. one ticked criterion */
    await click(p, '[data-cd-choose="a"]', 300); const rid = await p.evaluate(() => (document.querySelector("[data-cd-reason]") || {}).dataset?.cdReason || null);
    await click(p, "[data-cd-reason] >> nth=0", 150); await click(p, "[data-cd-confirm]", 350); const r1 = await last(); await click(p, "[data-cd-next]", 400);
    say(!!rid && r1.n === 1 && r1.e && r1.e.k === "A" && same(r1.e.reasons, [rid]) && r1.e.other === "" && r1.e.noReason === false, `J1 [${tag}] an answer with one ticked criterion stores reasons ["${rid}"] and nothing else`, r1);
    /* 2. a typed reason */
    await click(p, '[data-cd-choose="b"]', 300); await click(p, "[data-cd-other]", 200); await p.keyboard.type(TYPED); await p.keyboard.press("Enter"); await p.waitForTimeout(350); const r2 = await last(); await click(p, "[data-cd-next]", 400);
    say(r2.n === 2 && r2.e && r2.e.k === "B" && r2.e.other === TYPED && same(r2.e.reasons, []) && r2.e.noReason === false, `J2 [${tag}] an answer with a typed reason stores other "${TYPED}"`, r2);
    /* 3. No particular reason */
    await click(p, '[data-cd-choose="a"]', 300); await click(p, "[data-cd-noreason]", 150); await click(p, "[data-cd-confirm]", 350); const r3 = await last(); await click(p, "[data-cd-next]", 400);
    say(r3.n === 3 && r3.e && r3.e.k === "A" && r3.e.noReason === true && same(r3.e.reasons, []) && r3.e.other === "", `J3 [${tag}] "No particular reason" stores noReason true and no reasons`, r3);
    /* 4. the stored entries replayed into a new session */
    const rp = await p.evaluate(() => { const c = window.O01CALDOCK.active(), d = (window.AppStore.get("ui.newneed", { d: null }, 1) || {}).d, list = d.pick.list;
      const crit = Object.keys(c.weights()).map(id => ({ id, name: id, w0: 1 })); /* the replay needs the ids only */
      const n = window.O01CALDOCK.create({ people: c.people(), criteria: crit, musts: [], saved: list });
      const r = { list: n.list().map(e => ({ k: e.k, reasons: e.reasons, other: e.other, noReason: e.noReason })), eng: n.session.state().answers.map(x => ({ reasons: x.a.reasons, other: x.a.other, noReason: x.a.noReason })) };
      n.destroy(); return r; });
    const want = [{ reasons: [rid], other: "", noReason: false }, { reasons: [], other: TYPED, noReason: false }, { reasons: [], other: "", noReason: true }];
    say(rp.list.length === 3 && rp.eng.length === 3 && want.every((x, i) => same(rp.list[i].reasons, x.reasons) && rp.list[i].other === x.other && rp.list[i].noReason === x.noReason && same(rp.eng[i].reasons, x.reasons) && rp.eng[i].other === x.other && rp.eng[i].noReason === x.noReason),
      `J4 [${tag}] the stored entries, replayed into a new session by create({ saved }), still hold the ticked criterion, the typed reason and "No particular reason"`, rp);
    say(W.e.length === 0, `[${tag}] no page error`, W.e.slice(0, 3));
  } catch (e) { bad++; console.log(`BAD [${tag}] crashed -> ` + String(e).slice(0, 300)); }
  await p.close();
}
console.log("RESULT " + (bad ? bad + " steps BAD" : "all steps OK"));
clearTimeout(kill); await b.close(); process.exit(bad ? 1 : 0);
