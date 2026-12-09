/* Moonshine: Connections (docs/surfaces/connections.md: layout "2 What needs you first", style "C With a map strip";
   the picked page is design/connections/index.html, style C).
   One card per connector of the settings file, from GET /api/v3/connections (cards: kind, kindWords, name, label, state, reason,
   source, last4, testedAt, can). A strip of tiles on top, one per kind with its state; "Needs attention" (a connector that waits
   for its key or failed: a full card with its key box, Test and its own Connect window); "Connected", one line per connector, a
   click opens its card in place; on the right "What works now", "Today" and "History" (from the cards' own last test and key).
   A key typed here is read from its field at the click, sent once to POST /api/v3/connections/<kind>/<name>/test and dropped: it
   is never kept in this page, never logged; a kept key shows only its last 4 characters. "Connect" opens the connector's own
   window (/connectors/<kind>/<name>/connect-window.js) in the kit's pop-up frame (public/app/_kit/connect-kit.js).
   A connector is named only by its kind, its name in the settings and the label the connector declares.
   With ?nostore=1 (the pages' own sample mode) no server is asked: the cards are an invented sample and the head says so.

   window.O01CONN stays as the other screens read it (Inbox, Sequences, Team): accounts(), live(kind), refresh(), and the
   "o01conn" event after each answer. */
(function () {
  const reg = (id, def) => { (window.SCREENS = window.SCREENS || {})[id] = { states: [["loaded", "Loaded"]], ...def }; };

  /* ---------- the accounts other screens read (window.O01CONN), unchanged in what they answer ---------- */
  const ST = window.AppStore;
  const SEED = () => ({
    accounts: {
      li: { kind: "linkedin", state: "ok", real: false, paused: false, lim: [80, 150, 150], rules: { spread: true, wait: true } },
      ol: { kind: "outlook", state: "ok", real: false, paused: false, lim: [300, 0, 0], rules: { spread: true, wait: true } },
      bd: { kind: "crm", state: "ok", real: false, paused: false, lim: [5000, 0, 0], rules: { spread: true, wait: true } },
      pd: { kind: "people", state: "off", real: false, paused: false, lim: [50, 0, 0], rules: { spread: true, wait: true } },
    },
    log: [], range: "7 days", team: "",
  });
  const CD = ST ? ST.get("x.connections", SEED, 1) : SEED();
  window.O01CONN = {
    /* state: ok, fresh, fixed (connected), off (not connected), down (stopped); live: connected for real; sample: true while the account is the drawing.
       refresh(): asks the servers once (never with nostore=1) and resolves when the answers are in; a "o01conn" event fires on window after each answer. */
    /* the server serves no per-vendor account route (the messaging connector stands behind it): only the people search's status is asked */
    refresh: () => Promise.all([!PS.asked && !OFFLINE ? (PS.asked = true, psStatus()) : 0]).then(() => window.O01CONN.accounts()),
    accounts: () => Object.keys(CD.accounts).map(id => id === "bd" && isReal() ? ({ id, kind: "crm", state: BD().available ? "ok" : "off", paused: !!CD.accounts.bd.paused, sample: false, live: BD().available, reason: BD().available ? null : BD().reason, lim: CD.accounts.bd.lim.slice(), rules: { ...CD.accounts.bd.rules } }) : id === "li" && !OFFLINE && UL.real ? ({ id, kind: "linkedin", state: ulLive() ? "ok" : "off", paused: !!CD.accounts.li.paused, sample: false, live: ulLive(), account: null, label: UL.acc ? "LinkedIn account connected through Unipile" : null, since: UL.acc ? UL.acc.since : null, lim: CD.accounts.li.lim.slice(), rules: { ...CD.accounts.li.rules } }) : id === "pd" && !OFFLINE && PS.answered ? ({ id, kind: "people", state: PS.live ? "ok" : "off", paused: !!CD.accounts.pd.paused, sample: false, live: PS.live, cap: PS.cap, lim: CD.accounts.pd.lim.slice(), rules: { ...CD.accounts.pd.rules } }) : olReal(id) ? ({ id, kind: "outlook", state: OL.connected ? "ok" : "off", paused: false, sample: false, live: OL.connected, account: OL.account, since: OL.since, lim: CD.accounts.ol.lim.slice(), rules: { ...CD.accounts.ol.rules } }) : ({ id, kind: CD.accounts[id].kind, state: CD.accounts[id].state, paused: !!CD.accounts[id].paused, sample: !CD.accounts[id].real, live: CD.accounts[id].real === true && !CD.accounts[id].paused && CD.accounts[id].state !== "off" && CD.accounts[id].state !== "down", lim: CD.accounts[id].lim.slice(), rules: { ...CD.accounts[id].rules } })),
    live: kind => (kind === "crm" && isReal() && BD().available) || (kind === "outlook" && !OFFLINE && OL.connected) || (kind === "linkedin" && !OFFLINE && ulLive()) || (kind === "people" && !OFFLINE && PS.live) || Object.values(CD.accounts).some(a => a.kind === kind && a.real === true && !a.paused && a.state !== "off" && a.state !== "down"),
  };
  const XX = () => window.O01X || (typeof window.O01 === "function" && window.APP ? window.O01(window.APP) : null);
  const isReal = () => { const x = XX(); return !!(x && x.crm && x.crm.mode === "real"); };
  const BDS = { init: false, available: false, reason: null, at: null };
  const BD = () => { if (!BDS.init) { const b = (XX() || {}).crm || {}; BDS.init = true; BDS.available = b.available === true; BDS.reason = b.reason || null; BDS.at = new Date(); } return BDS; };
  const OFFLINE = !ST || ST.off, OLAPI = "/api/v3/outlook/";
  const OL = { connected: false, account: null, since: null, asked: false };
  const told = () => { try { window.dispatchEvent(new CustomEvent("o01conn")); } catch (e) { console.info("[app connections] event: " + e); } };
  async function getJson(url) {
    const r = await fetch(url, { method: "GET" });
    let j = null; try { j = await r.json(); } catch (e) { j = null; }
    if (!r.ok) throw new Error((j && j.error && j.error.message) || (url + " answered " + r.status));
    if (!j || typeof j !== "object") throw new Error(url + " answered with no readable data");
    return j;
  }
  function olStatus() { if (OFFLINE) return Promise.resolve(); return getJson(OLAPI + "status").then(j => { OL.connected = j.connected === true; OL.account = OL.connected ? String(j.account || "") : null; OL.since = OL.connected ? j.since || null : null; told(); }).catch(e => { console.info("[app connections] outlook status: " + (e && e.message || e)); told(); }); }
  const olReal = id => id === "ol" && !OFFLINE;
  /* the paid people search: GET /api/v3/people-search/status -> { live, cap }, no vendor call. Never with nostore=1. */
  const PS = { asked: false, answered: false, live: false, cap: null };
  function psStatus() { if (OFFLINE) return Promise.resolve(); return fetch("/api/v3/people-search/status").then(r => r.ok ? r.json() : null).then(j => { if (j && typeof j.live === "boolean") { PS.answered = true; told(); } if (j && j.live === true) { PS.live = true; PS.cap = Number.isFinite(+j.cap) && +j.cap > 0 ? +j.cap : null; told(); } }).catch(e => console.info("[app connections] people search status: " + (e && e.message || e))); }
  /* the messaging account of a person: /api/v3/unipile/accounts, never with nostore=1 */
  const UL = { asked: false, real: false, acc: null };
  function ulAccounts() { if (OFFLINE) return Promise.resolve(); return getJson("/api/v3/unipile/accounts").then(j => { const li = (Array.isArray(j.accounts) ? j.accounts : []).filter(a => a && a.provider === "LINKEDIN"); UL.real = true; UL.acc = li.find(a => a.status === "connected") || li[0] || null; told(); }).catch(e => { console.info("[app connections] accounts: " + (e && e.message || e)); told(); }); }
  const ulLive = () => !!(UL.real && UL.acc && UL.acc.status === "connected");

  /* ---------- the Connections page ---------- */
  const API = "/api/v3/connections";
  /* the kinds, in the order of the settings file (server/connectors/kinds.mjs), each with its icon and the short name of its tile */
  const KINDS = {
    "crm": ["database", "CRM"], "people-search": ["search", "People search"], "messaging": ["send", "Messaging"], "ai-steps": ["sparkles", "AI steps"],
    "file-reading": ["file-text", "File reading"], "typing-suggestions": ["text-cursor-input", "Typing help"], "company-logos": ["image", "Company logos"],
    "sign-in": ["key-round", "Sign-in"], "scheduled-jobs": ["clock", "Scheduled jobs"] };
  const icOf = k => (KINDS[k] || ["plug"])[0], shortOf = c => (KINDS[c.kind] || [null, c.kindWords || c.kind])[1];
  /* A server message may name a setting, a file or an address: the page never shows those. The detail goes to the console only. */
  const SECRETY = /[A-Z][A-Z0-9]*_[A-Z0-9_]+|https?:\/\/|~\/|\.key\b|\/[\w.-]+\/[\w.-]+|environment variable/i;
  function safeMsg(m, fallback) { const t = String(m || "").trim(); if (!t || SECRETY.test(t)) { if (t) console.info("[app connections] " + t); return fallback; } return t; }
  const cap1 = s => { const t = String(s || ""); return t ? t[0].toUpperCase() + t.slice(1) : t; };
  const keyOf = c => c.kind + "/" + c.name;
  const N = { cards: null, me: null, err: "", busy: {}, msg: {}, open: null, ev: null, all: null, copy: null, asked: false };
  /* the sample of ?nostore=1: invented, as the picked page draws it */
  const SAMPLE = () => [
    { kind: "crm", kindWords: "CRM", name: "sample", label: "Invented CRM of the sample agency", state: "waits for its key", source: null, last4: null, can: ["test"] },
    { kind: "people-search", kindWords: "people search", name: "sample", label: "Invented people", state: "connected", source: null, last4: null, can: ["test"] },
    { kind: "messaging", kindWords: "messaging", name: "dry-run", label: "Sends nothing: every message is a dry run", state: "connected", source: null, last4: null, can: ["test"] },
    { kind: "file-reading", kindWords: "file reading", name: "builtin", label: "Reads PDF and Word files", state: "connected", source: null, last4: null, can: ["test"] },
    { kind: "typing-suggestions", kindWords: "typing suggestions", name: "off", label: "Switched off", state: "connected", source: null, last4: null, can: [] },
    { kind: "company-logos", kindWords: "company logos", name: "site", label: "Reads a company's own site", state: "connected", source: null, last4: null, can: ["test"] },
    { kind: "sign-in", kindWords: "sign-in", name: "local", label: "Accounts of this app", state: "connected", source: null, last4: null, can: [] },
    { kind: "scheduled-jobs", kindWords: "scheduled jobs", name: "timer", label: "Runs the nightly jobs", state: "connected", source: null, last4: null, can: [] },
    { kind: "ai-steps", kindWords: "AI steps", name: "canned", label: "Sample answers: no AI is connected", state: "connected", source: null, last4: null, can: [] }];
  const redraw = () => { const K = window.APP; if (K && document.querySelector(".scr.v-o01-connections")) { const r = document.querySelector("#view .scr"); N.top = r ? r.scrollTop : 0; N.keep = true; K.redraw(); } };
  function load() {
    if (OFFLINE) { N.cards = N.cards || SAMPLE(); N.me = { admin: true }; return Promise.resolve(); }
    return getJson(API).then(j => { N.cards = Array.isArray(j.cards) ? j.cards : []; N.me = j.me || null; N.err = ""; })
      .catch(e => { N.err = safeMsg(e && e.message, "The connections could not be read. Try again in a moment."); if (!N.cards) N.cards = []; })
      .then(redraw);
  }
  async function post(url, body, extra) {
    let r; try { r = await fetch(url, { method: "POST", headers: { "content-type": "application/json", ...(extra || {}) }, body: JSON.stringify(body || {}) }); }
    catch (e) { return { status: 0, j: null }; }
    let j = null; try { j = await r.json(); } catch (e) { j = null; }
    return { status: r.status, j };
  }
  const why = (r, fb) => safeMsg(r && r.j && (r.j.reason || (r.j.error && r.j.error.message)), fb);
  /* Test: the key of the field (or the key the server keeps when the field is empty), sent once; the field is emptied */
  async function test(c, key) {
    const k = keyOf(c); if (N.busy[k]) return;
    N.busy[k] = "test"; N.msg[k] = null; redraw();
    if (OFFLINE) { await new Promise(r => setTimeout(r, 300)); N.busy[k] = null; N.msg[k] = { ok: false, t: "Sample: no server is asked, nothing was tested." }; return redraw(); }
    const r = await post(`${API}/${encodeURIComponent(c.kind)}/${encodeURIComponent(c.name)}/test`, key ? { key } : {});
    N.busy[k] = null;
    if (r.status === 200 && r.j && r.j.state === "connected") N.msg[k] = { ok: true, t: r.j.last4 ? `Connected. The kept key ends in ${r.j.last4}.` : "Connected." };
    else if (r.status === 200 && r.j) N.msg[k] = { ok: false, t: "Not connected: " + safeMsg(r.j.reason, "the test failed") + "." };
    else if (r.status === 0) N.msg[k] = { ok: false, t: "Moonshine's server does not answer. Check that it runs, then try again." };
    else N.msg[k] = { ok: false, t: why(r, "The test could not run here.") };
    return load();
  }
  async function testAll(K) {
    if (N.all || !N.cards) return;
    const list = N.cards.filter(c => (c.can || []).includes("test"));
    if (!list.length) { K.toast(safeMsg(N.me && N.me.reason, "Only an admin of the firm can test the connectors.")); return; }
    N.all = { done: 0, of: list.length }; redraw();
    for (const c of list) { await test(c, ""); N.all.done++; redraw(); }
    const failed = N.cards.filter(c => c.state === "failed").length;
    N.all = null; K.toast(failed ? `${list.length} tested: ${failed} failed` : `${list.length} tested: all connected`); redraw();
  }
  /* the connector's own Connect window, in the kit's pop-up frame */
  let kitP = null;
  const kit = () => window.ConnectKit ? Promise.resolve(window.ConnectKit) : (kitP = kitP || new Promise((res, rej) => { const s = document.createElement("script"); s.src = "../_kit/connect-kit.js"; s.onload = () => res(window.ConnectKit); s.onerror = () => rej(new Error("the window kit did not load")); document.head.appendChild(s); }));
  async function connect(c) {
    const k = keyOf(c);
    try {
      const ck = await kit();
      const mod = await import(`/connectors/${encodeURIComponent(c.kind)}/${encodeURIComponent(c.name)}/connect-window.js`);
      const st = c.state === "connected" ? "connected" : c.state === "failed" ? "failed" : "not-connected";
      N.win = k;
      ck.open(mod, { kind: c.kind, name: c.name, state: { state: st, last4: c.last4 || null }, brand: window.APPBRAND || {},
        done: a => { N.win = null; if (a && a.result === "connected") N.msg[k] = { ok: true, t: "Connected through its window." }; else if (a && a.result === "failed") N.msg[k] = { ok: false, t: "Not connected: " + safeMsg(a.reason, "the window says it failed") + "." }; load(); } });
    } catch (e) { N.msg[k] = { ok: false, t: "Its Connect window could not open here." }; console.info("[app connections] window: " + (e && e.message || e)); redraw(); }
  }
  /* "Copy now" on the CRM card: POST /api/v3/crm-sync/start, then the run's progress per object until it ends, then the last counts */
  async function copyNow() {
    if (N.copy && N.copy.busy) return;
    N.copy = { busy: true, line: "Starting the copy", rows: null }; redraw();
    if (OFFLINE) { N.copy = { busy: false, line: "Sample: no server is asked, nothing was copied.", rows: null }; return redraw(); }
    const s = await post("/api/v3/crm-sync/start", { kind: "manual" });
    if (!(s.status === 200 && s.j && (s.j.started || s.j.reason === "already-running"))) { N.copy = { busy: false, line: s.j && s.j.available === false ? safeMsg(s.j.reason, "No CRM is connected.") : why(s, "The copy did not start."), rows: null }; return redraw(); }
    const step = async () => {
      let j = null; try { j = await getJson("/api/v3/crm-sync"); } catch (e) { N.copy = { busy: false, line: "The copy's progress could not be read.", rows: null }; return redraw(); }
      const run = j.run || j.last, p = run && run.progress && typeof run.progress === "object" ? run.progress : {};
      const per = p.objects && typeof p.objects === "object" ? p.objects : p;
      const rows = Object.keys(per).filter(o => per[o] && typeof per[o] === "object" && ["read", "written", "failed"].some(x => Number.isFinite(+per[o][x]))).map(o => [o, +per[o].read || 0, +per[o].written || 0, +per[o].failed || 0]);
      const counts = j.counts && typeof j.counts === "object" ? Object.entries(j.counts) : [];
      if (j.run) { N.copy = { busy: true, line: "Copying", rows }; redraw(); setTimeout(step, 1000); return; }
      N.copy = { busy: false, line: run ? `The last copy ${run.state || "ended"}` : "No copy has run yet.", rows, counts }; redraw();
    };
    step();
  }

  /* ---------- drawing ---------- */
  const STATE = { "connected": ["good", "Connected"], "waits for its key": ["warn", "Waits for its key"], "failed": ["bad", "Failed"] };
  const TILE = { "connected": ["", "Connected"], "waits for its key": ["warn", "Waits"], "failed": ["bad", "Failed"] };
  const chip = (K, c) => { const s = STATE[c.state] || ["plain", cap1(c.state)]; return `<span class="o01cx-chip ${s[0]}">${K.esc(s[1])}</span>`; };
  const when = v => { const d = v ? new Date(v) : null; if (!d || isNaN(d)) return ""; const t = d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" }); return d.toDateString() === new Date().toDateString() ? t : d.toLocaleDateString("en-GB", { day: "numeric", month: "short" }) + " " + t; };
  const lineOf = c => c.state === "failed" ? "The last test failed" : c.testedAt ? `Tested ${when(c.testedAt)}` : c.label || "";
  function card(K, c, attn) {
    const k = keyOf(c), m = N.msg[k], busy = N.busy[k], can = (c.can || []).includes("test");
    const reason = c.state === "failed" ? `The last test failed: ${safeMsg(c.reason, "no reason was given")}.` : c.state === "waits for its key" ? "This connector waits for its key. Paste it below and press Test." : c.last4 ? `Connected with the key that ends in ${c.last4}.` : "Connected.";
    return `<div class="o01cx-card ${attn ? "o01cx-attn" : "o01cx-in"}" data-cx-card="${K.esc(k)}">
      <div class="o01cx-top"><span class="o01cx-tile">${K.ic(icOf(c.kind))}</span><div class="o01cx-tt"><b>${K.esc(cap1(c.kindWords || c.kind))} · ${K.esc(c.name)}</b><small>${K.esc(c.label || "")}</small></div><span class="o01cx-sp"></span>${chip(K, c)}</div>
      <p class="o01cx-why">${K.esc(reason)}</p>
      ${can ? `<div class="o01cx-key"><label class="o01cx-in-k">${K.ic("key-round")}<input type="password" autocomplete="off" spellcheck="false" data-cx-key="${K.esc(k)}" aria-label="Key of ${K.esc(c.kindWords || c.kind)}" placeholder="${c.last4 ? "•••• " + K.esc(String(c.last4).slice(-4)) : "Paste the key"}" ${busy ? "disabled" : ""}></label>
        <button class="o01cx-btn" data-cx-test="${K.esc(k)}" ${busy ? "disabled" : ""}>${busy === "test" ? `<i class="o01cx-spin"></i>Testing` : "Test"}</button><button class="o01cx-btn pri" data-cx-connect="${K.esc(k)}" ${busy ? "disabled" : ""}>Connect</button></div>
        <p class="o01cx-note">The key stays on the server. This page shows only its last 4 characters.</p>`
      : `<p class="o01cx-note">${K.esc(safeMsg(N.me && N.me.reason, "Only an admin of the firm can change a key here."))}</p>`}
      ${m ? `<p class="o01cx-msg ${m.ok ? "ok" : "no"}" role="status">${K.esc(m.t)}</p>` : ""}
      ${c.kind === "crm" && c.state === "connected" && can ? copyBlock(K) : ""}</div>`;
  }
  function copyBlock(K) {
    const C = N.copy;
    return `<div class="o01cx-copy"><button class="o01cx-btn" data-cx-copy ${C && C.busy ? "disabled" : ""}>${C && C.busy ? `<i class="o01cx-spin"></i>Copying` : `${K.ic("refresh-cw")}Copy now`}</button>${C ? `<span class="o01cx-cl" role="status">${K.esc(C.line)}</span>` : ""}
      ${C && C.rows && C.rows.length ? `<div class="o01cx-ct"><span></span><b>Read</b><b>Written</b><b>Failed</b>${C.rows.map(([o, r, w, f]) => `<span>${K.esc(cap1(o))}</span><i>${r}</i><i>${w}</i><i>${f}</i>`).join("")}</div>` : ""}
      ${C && !C.busy && C.counts && C.counts.length ? `<div class="o01cx-kv2">${C.counts.map(([o, n]) => `<span>${K.esc(cap1(o))}</span><b>${Number(n).toLocaleString("en")}</b>`).join("")}</div>` : ""}</div>`;
  }
  function strip(K, cards) {
    return `<div class="o01cx-strip" role="list">${cards.map(c => { const t = TILE[c.state] || ["", cap1(c.state)]; return `<button class="o01cx-st ${t[0]}" role="listitem" data-cx-tile="${K.esc(keyOf(c))}" aria-label="${K.esc(cap1(c.kindWords || c.kind))}: ${K.esc(t[1])}">${K.ic(icOf(c.kind))}<b>${K.esc(shortOf(c))}</b><small><span class="o01cx-dot ${t[0]}"></span>${K.esc(t[1])}</small></button>`; }).join("")}</div>`;
  }
  function row(K, c) {
    const k = keyOf(c), open = N.open === k;
    return `<div class="o01cx-row ${open ? "open" : ""}"><button class="o01cx-rb" data-cx-row="${K.esc(k)}" aria-expanded="${open}"><span class="k">${K.ic(icOf(c.kind))}${K.esc(cap1(c.kindWords || c.kind))}</span><span class="nm">${K.esc(c.name)}</span><span class="st">${K.esc(lineOf(c))}</span>${chip(K, c)}${K.ic(open ? "chevron-up" : "chevron-down", "ch")}</button>${open ? card(K, c, false) : ""}</div>`;
  }
  /* the right column, from the cards only: nothing is counted that the server did not answer */
  const WORKS = [["people-search", "Searches"], ["messaging", "Messages"], ["crm", "CRM copy"], ["ai-steps", "AI answers"]];
  function events(cards) {
    const out = [];
    cards.forEach(c => {
      if (c.testedAt) out.push({ at: c.testedAt, c, t: c.state === "failed" ? `${cap1(c.kindWords || c.kind)} tested: failed` : `${cap1(c.kindWords || c.kind)} tested: connected`, d: c.state === "failed" ? safeMsg(c.reason, "no reason was given") : (c.last4 ? `The key that ends in ${c.last4} works.` : "The connector answered.") });
      if (c.typedAt) out.push({ at: c.typedAt, c, t: `${cap1(c.kindWords || c.kind)}: a key was kept`, d: `Typed on this page. It ends in ${c.last4 || "····"}.` });
    });
    return out.filter(e => !isNaN(new Date(e.at))).sort((a, b) => new Date(b.at) - new Date(a.at)).slice(0, 40);
  }
  function right(K, cards) {
    const by = k => cards.find(c => c.kind === k);
    const today = cards.filter(c => c.testedAt && new Date(c.testedAt).toDateString() === new Date().toDateString());
    const ev = events(cards), sel = N.ev != null ? ev[N.ev] : null;
    return `<div class="o01cx-right">
      <section class="o01cx-card"><div class="o01cx-lab">What works now</div>${WORKS.filter(([k]) => by(k)).map(([k, l]) => `<div class="o01cx-kv"><span>${l}</span><b>${K.esc((STATE[by(k).state] || [0, cap1(by(k).state)])[1])}</b></div>`).join("")}</section>
      <section class="o01cx-card"><div class="o01cx-lab">Today</div><div class="o01cx-kv"><span>Tested today</span><b>${today.length}</b></div><div class="o01cx-kv"><span>Passed</span><b>${today.filter(c => c.state === "connected").length}</b></div><div class="o01cx-kv"><span>Waiting</span><b>${cards.filter(c => c.state === "waits for its key").length}</b></div></section>
      <section class="o01cx-card o01cx-hist" id="o01cx-hist" tabindex="-1" aria-label="History"><div class="o01cx-lab">History</div>${ev.length ? ev.map((e, i) => `<button class="o01cx-ev ${N.ev === i ? "on" : ""}" data-cx-ev="${i}"><time>${K.esc(when(e.at))}</time><span>${K.esc(e.t)}</span></button>`).join("") : `<p class="o01cx-none">No test yet. Test all runs one test per connector.</p>`}
        ${sel ? `<aside class="o01cx-evp" role="dialog" aria-label="${K.esc(sel.t)}"><header><b>${K.esc(sel.t)}</b><button class="o01cx-x" data-cx-evx aria-label="Close">${K.ic("x")}</button></header><p>${K.esc(sel.d)}</p><small>${K.esc(when(sel.at))} · ${K.esc(sel.c.kindWords || sel.c.kind)} · ${K.esc(sel.c.name)}</small></aside>` : ""}</section></div>`;
  }
  function page(K) {
    if (!N.cards) return `<div class="o01cx"><p class="o01cx-wait" role="status">Reading the connectors of the settings…</p></div>`;
    const cards = N.cards, attn = cards.filter(c => c.state !== "connected"), ok = cards.filter(c => c.state === "connected");
    return `<div class="o01cx">
      <div class="o01cx-head"><div><h3>Connections</h3><p>${cards.length} connector${cards.length === 1 ? "" : "s"}, as named in the settings file${OFFLINE ? ". Sample: no server is asked" : ""}</p></div><span class="o01cx-sp"></span>
        <button class="o01cx-btn" data-cx-history>${K.ic("history")}History</button><button class="o01cx-btn pri" data-cx-all ${N.all ? "disabled" : ""}>${N.all ? `<i class="o01cx-spin"></i>Testing ${N.all.done} of ${N.all.of}` : `${K.ic("play")}Test all ${K.kbd("T")}`}</button></div>
      ${N.err ? `<p class="o01cx-err" role="alert">${K.esc(N.err)}</p>` : ""}
      ${strip(K, cards)}
      <div class="o01cx-cols"><div class="o01cx-left">
        ${attn.length ? `<section class="o01cx-card o01cx-attn-g"><div class="o01cx-lab">Needs attention <span class="o01cx-n">${attn.length}</span></div>${attn.map(c => card(K, c, true)).join("")}</section>` : ""}
        <section class="o01cx-card"><div class="o01cx-lab">Connected <span class="o01cx-n">${ok.length}</span></div>${ok.length ? ok.map(c => row(K, c)).join("") : `<p class="o01cx-none">No connector is connected yet.</p>`}</section>
      </div>${right(K, cards)}</div></div>`;
  }

  reg("o01-connections", {
    title: "Connections", icon: "plug", nav: "o01-connections",
    states: [["loaded", "Loaded"]],
    crumbs: () => `<b>Connections</b>`,
    acts: () => "",
    html(K) { if (!N.asked) { N.asked = true; load(); } return page(K); },
    mount(root, K) {
      if (N.keep) { root.scrollTop = N.top; N.keep = false; }
      root.addEventListener("click", e => {
        const t = e.target.closest("[data-cx-test],[data-cx-connect],[data-cx-row],[data-cx-all],[data-cx-history],[data-cx-ev],[data-cx-evx],[data-cx-tile],[data-cx-copy]");
        if (!t || t.disabled) return;
        const d = t.dataset, find = k => (N.cards || []).find(c => keyOf(c) === k);
        if (d.cxTest) { const f = root.querySelector(`[data-cx-key="${CSS.escape(d.cxTest)}"]`), v = f ? f.value.trim() : ""; if (f) f.value = ""; const c = find(d.cxTest); if (c) test(c, v); return; }
        if (d.cxConnect) { const c = find(d.cxConnect); if (c) connect(c); return; }
        if (d.cxRow) { N.open = N.open === d.cxRow ? null : d.cxRow; return redraw(); }
        if (t.hasAttribute("data-cx-all")) return testAll(K);
        if (t.hasAttribute("data-cx-history")) { const h = root.querySelector("#o01cx-hist"); if (h) { h.scrollIntoView({ block: "nearest" }); h.focus(); } return; }
        if (d.cxEv != null) { N.ev = N.ev === +d.cxEv ? null : +d.cxEv; return redraw(); }
        if (t.hasAttribute("data-cx-evx")) { N.ev = null; return redraw(); }
        if (d.cxTile) { const c = find(d.cxTile); if (!c) return; if (c.state === "connected") { N.open = d.cxTile; redraw(); } const el = document.querySelector(`[data-cx-card="${CSS.escape(d.cxTile)}"]`) || document.querySelector(`[data-cx-row="${CSS.escape(d.cxTile)}"]`); if (el) el.scrollIntoView({ block: "nearest" }); return; }
        if (t.hasAttribute("data-cx-copy")) return copyNow();
      });
      root.addEventListener("keydown", e => { const t = e.target; if (e.key === "Enter" && t.matches && t.matches("[data-cx-key]")) { e.preventDefault(); const b = root.querySelector(`[data-cx-test="${CSS.escape(t.dataset.cxKey)}"]`); if (b) b.click(); } });
    },
    key(k, e, K) { if (k === "t") { testAll(K); return true; } if (k === "h") { const h = document.querySelector("#o01cx-hist"); if (h) h.focus(); return true; } },
  });
  /* Escape: the open event of the history first, then an open card (the kit's own Escape handles pop-ups and fields) */
  document.addEventListener("keydown", e => {
    if (e.key !== "Escape" || !document.querySelector(".scr.v-o01-connections")) return;
    const veil = document.querySelector("[data-ck-veil]");
    if (veil) { const x = veil.querySelector(".ck-close"); if (x) { e.preventDefault(); e.stopImmediatePropagation(); x.click(); } return; }
    if (N.ev != null) { e.preventDefault(); e.stopImmediatePropagation(); N.ev = null; redraw(); return; }
    if (N.open && !/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) { e.preventDefault(); e.stopImmediatePropagation(); N.open = null; redraw(); }
  }, true);
})();
