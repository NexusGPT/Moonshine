/*
   Data: ../_data/data.js (10 profiles of the people search). Each alternative sets its layout in alts.js and its look in skins.css. */
/** @import { App, AppData, AppState, Counts, Member, Person } from "../../../src/screen-types.ts" */
/**
 * @typedef {{ f: string, op: string, v: string | number }} Filter
 * @typedef {{ label: string, type: string, get: (p: Person) => string | number | string[] | null, opts: () => (string | number)[] }} FieldDef
 * @typedef {[id: string, label: string, icon: string, keys?: string, n?: number | "!"]} NavItem
 * @typedef {"found" | "new" | "kept" | "contacted" | "replied" | "interview"} CountKey
 * @typedef {{ a: string, t: string, s: string, p: string, b: string, peek?: number, tab?: string }} TodayItem
 * @typedef {[group: string, label: string, icon: string | null, keys: string, run: () => void, person?: Person]} CmdRow
 * @typedef {{ k: string, v: number | string, suf?: string, l: string, t: string, s: string, i: string, a: string, go: string, attr: string, bad?: boolean }} GlItem
 */
import { AppStore } from "../ui/store.js";
import { APPBRAND, APPSERVICE, APPWORDS } from "../ui/words.js";
import { ALTS, TEAM } from "./alts.js";
import { ROUTES } from "./routes.js";
import { O01ME } from "../ui/data.js";
import { O01INBOX } from "../ui/screen-inbox.js";
import { APPSIDEBAR } from "../ui/shell.js";
import { shared } from "../ui/shared.js";
import { sampleTag } from "../ui/sample-tag.js";
import { field, hit, must, near, one, qsa } from "../ui/dom.js";

/** @type {App} */
export let APP;

/** What this file did when the page loaded: main.js calls it once, in the page's order. */
export function start() {
  (function () {
    "use strict";
    /* Kit start guard: a stored "data" document from real mode may hold no need, no Home figures or no person.
   The kit then reads empty values, never invented ones: DN() is the need or an empty one, H the Home figures or empty ones. */
    /** @type {AppData} */
    const D = shared.DATA || (shared.DATA = { criteria: [], people: [] });
    if (!Array.isArray(D.people)) D.people = [];
    const NEED0 = { title: "", client: "", unit: "", deadline: "", limit: "", received: "", text: "" },
      DN = () => D.need || NEED0;
    const HOME0 = {
      member: "",
      campaigns: [],
      accounts: [],
      week: { interviews_done: 0, interviews_target: 0 },
      credits: { left: 0, of: 0, used: 0 },
      replies_waiting: 0,
      inbox_waiting: 0,
      followups_due: 0,
      new_people: 0
    };
    const P = D.people,
      H = D.home || HOME0,
      A = ALTS[document.body.dataset.var || document.body.dataset.alt || ""],
      T = TEAM;
    const ROOT = "../../",
      SC = shared.SCREENS || {},
      RT = ROUTES || {},
      FULL = !!A.hero,
      CHROME =
        new URLSearchParams(location.search).get("chrome") ===
        "1"; /* in the app the review bar of the design boards is off; ?chrome=1 shows it */
    const $ = (/** @type {string} */ s, /** @type {ParentNode} */ r = document) => one(r, s),
      $$ = (/** @type {string} */ s, /** @type {ParentNode} */ r = document) => qsa(r, s);
    /** @type {{ [c: string]: string }} */
    const ESCAPES = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" };
    const esc = (/** @type {unknown} */ s) => String(s ?? "").replace(/[&<>"]/g, c => ESCAPES[c]);
    const qs = new URLSearchParams(location.search);
    const MAC = /Mac|iP(hone|ad)/.test(navigator.platform),
      MODK = MAC ? "⌘" : "Ctrl";
    if (qs.get("still") === "1") document.documentElement.classList.add("still");
    const ic = (/** @type {string} */ n, c = "") => `<i data-lucide="${n}" class="ic ${c}"></i>`;
    const kbd = (/** @type {string} */ k) =>
      `<span class="kbds">${k
        .split(" ")
        .map(x => `<kbd>${x === "mod" ? MODK : esc(x)}</kbd>`)
        .join("")}</span>`;
    const city = (/** @type {Person | Pick<Person, "location">} */ p) => String(p.location || "").split(",")[0];
    /* a person's picture: the https address a people search gave (picture), else a sample person's file (img); the letters stay under it,
   and for good when it does not load. No referrer: the picture's host is not told which page shows it. */
    const img = (/** @type {Person} */ p) =>
      /^https:\/\//i.test(String(p.picture))
        ? String(p.picture)
        : ROOT +
          "_data/img/" +
          encodeURIComponent(
            String(p.img || "")
              .split("/")
              .pop() ?? ""
          );
    const av = (/** @type {Person} */ p, s = 32) =>
      `<span class="av" style="--s:${s}px">${esc(p.initials)}${p.picture ? `<img src="${esc(img(p))}" alt="" referrerpolicy="no-referrer" onerror="this.remove()">` : ""}</span>`;
    const faces = (/** @type {Person[]} */ ps, s = 26, max = 4) =>
      `<span class="faces">${ps
        .slice(0, max)
        .map(p => av(p, s))
        .join(
          ""
        )}${ps.length > max ? `<span class="av more" style="--s:${s}px">+${ps.length - max}</span>` : ""}</span>`;
    const ST = {
      met: ["Met", "good", "check"],
      probable: ["Likely", "info", "equal"],
      not_stated: ["To check", "warn", "circle-help"],
      not_met: ["Not met", "bad", "x"]
    };
    const ev = (/** @type {Person} */ p, /** @type {string} */ c) =>
      (p.evaluation.find(e => e.criterion === c) || {}).status || "not_stated";
    /* SAMPLE: the four people Moonshine leaves out (see People: Ruled out). They are never offered as To review. */
    const RULEDOUT = /^(Steven|Am[ée]lie|Kevin|Rietje)\b/;
    /* the words of the settings (ui/words.js). A person's stage is kept under a fixed KEY (KW.KEY); a screen draws KW.stageOf(key) */
    const KW = APPWORDS;
    /* a sample account's key (network or mailbox) drawn as the label of its messaging channel (ui/words.js APPSERVICE) */
    const SVN = (/** @type {string} */ n) =>
      n === "LinkedIn" ? APPSERVICE.networkHead : n === "Outlook" ? APPSERVICE.emailHead : n;
    const stage = (/** @type {Person} */ p) =>
      p.skipped
        ? "Skipped"
        : !p.kept
          ? "To review"
          : !p.stage || KW.key(p.stage) === KW.KEY.sourced
            ? "Kept"
            : KW.key(p.stage);
    const /** @type {{ [key: string]: string[] }} */ STG = {
        "To review": ["info", "sparkles"],
        Kept: ["ink", "bookmark"],
        Contacted: ["sky", "send"],
        Replied: ["warn", "reply"],
        Interview: ["good", "video"],
        Skipped: ["mute", "minus"]
      };
    const STAGES = ["To review", "Kept", KW.KEY.contacted, KW.KEY.replied, "Interview", "Skipped"];
    const match = (/** @type {Person} */ p) =>
      (p.score ?? 0) >= 90
        ? ["Strong match", "good", "thumbs-up"]
        : (p.score ?? 0) >= 75
          ? ["Good match", "info", "equal"]
          : ["Partial match", "warn", "circle-dashed"];
    /** @param {string | number | string[]} t @param {string} tone @param {string} [icon] */
    const pill = (t, tone, icon) => `<span class="pill t-${tone}">${icon ? ic(icon) : ""}${esc(t)}</span>`;
    const marks = (/** @type {Person} */ p) =>
      `<span class="marks">${D.criteria
        .map(c => {
          const s = ST[ev(p, c.id)];
          return `<span class="mk t-${s[1]}" data-tip="${esc(c.short)}: ${s[0]}">${ic(s[2])}</span>`;
        })
        .join("")}</span>`;
    const ring = (/** @type {Person | Pick<Person, "score">} */ p, s = 34) =>
      `<span class="ring" style="--s:${s}px;--v:${p.score}"><b>${p.score}</b></span>`;
    const first = (/** @type {Person} */ p) => p.short.split(" ")[0];
    const idx = (/** @type {Person} */ p) => P.indexOf(p);

    /* ---------- state ---------- */
    /** @type {AppState} */
    const S = {
      view:
        qs.get("view") ||
        document.body.dataset.view ||
        (location.hash === "#people" ? "people" : location.hash === "#dash" ? "dash" : "home"),
      scope: qs.get("scope") || "team",
      cmd: false,
      help: false,
      state: qs.get("state") || "",
      arg: qs,
      peek: qs.get("peek") != null ? +String(qs.get("peek")) : null,
      cur: A.table === "split" ? 2 : 0,
      checked: new Set(),
      tab: qs.get("tab") || "all",
      q: "",
      filters: [],
      sort: { f: "score", d: -1 },
      group: A.group || null,
      hidden: new Set(),
      tview: qs.get("tview") || A.tview || "table",
      rows: [],
      extraViews: []
    };
    /** @type {{ i: number, a: string } | null} */
    let last = null,
      fresh = true;
    if (!SC[S.view] && !["home", "people", "dash"].includes(S.view)) S.view = "home";
    if (SC[S.view] && !(SC[S.view].states || []).some(x => x[0] === S.state))
      S.state = (SC[S.view].states || [[""]])[0][0];
    const navOn = () => (SC[S.view] && SC[S.view].nav) || S.view;

    /* ---------- fields, filters, views (the starter's table model: views, one search box that builds filters, chips, sort, group, hidden fields) ---------- */
    const FIELDS = [
      { id: "person", label: "Person", ic: "user", min: 236, fr: 1.5 },
      { id: "score", label: "Match", ic: "target", min: 168, fr: 0 },
      { id: "criteria", label: "Criteria", ic: "list-checks", min: 116, fr: 0 },
      { id: "current", label: "Current role", ic: "briefcase", min: 200, fr: 1.4 },
      { id: "why", label: "Why", ic: "sparkles", min: 220, fr: 2 },
      { id: "years", label: "Experience", ic: "clock", min: 112, fr: 0 },
      { id: "city", label: "Location", ic: "map-pin", min: 128, fr: 0 },
      { id: "languages", label: "Languages", ic: "languages", min: 168, fr: 0 },
      { id: "check", label: "To check", ic: "circle-help", min: 190, fr: 1 },
      { id: "stage", label: "Status", ic: "circle-dot", min: 118, fr: 0 }
    ];
    FIELDS.forEach(f => {
      if (!A.fields.includes(f.id)) S.hidden.add(f.id);
    });
    const ford = (/** @type {string} */ id) => {
      const i = A.fields.indexOf(id);
      return i < 0 ? 99 : i;
    };
    const uniq = (/** @type {string[]} */ a) => [...new Set(a)].sort();
    /** @type {{ [id: string]: FieldDef }} */
    const FF = {
      stage: { label: "Status", type: "enum", get: stage, opts: () => STAGES },
      match: {
        label: "Match",
        type: "enum",
        get: p => match(p)[0],
        opts: () => ["Strong match", "Good match", "Partial match"]
      },
      score: { label: "Match score", type: "num", get: p => p.score, opts: () => [90, 80, 70] },
      years: {
        label: "Experience (years)",
        type: "num",
        get: (/** @type {Person} */ p) => p.years_total,
        opts: () => [5, 10, 15]
      },
      city: { label: "Location", type: "enum", get: city, opts: () => uniq(P.map(city)) },
      lang: {
        label: "Language",
        type: "set",
        get: p => p.languages.map(l => l.name),
        opts: () => uniq(P.flatMap(p => p.languages.map(l => l.name)))
      }
    };
    D.criteria.forEach(c => {
      FF[c.id] = {
        label: c.short,
        type: "enum",
        get: p => ST[ev(p, c.id)][0],
        opts: () => ["Met", "Likely", "To check", "Not met"]
      };
    });
    const /** @type {{ [key: string]: string[] }} */ OPS = {
        enum: ["is", "is not"],
        num: ["≥", "≤"],
        set: ["includes", "does not include"]
      };
    const test = (/** @type {Person} */ p, /** @type {Filter} */ f) => {
      const v = FF[f.f].get(p);
      switch (f.op) {
        case "is":
          return v === f.v;
        case "is not":
          return v !== f.v;
        case "≥":
          return Number(v) >= +f.v;
        case "≤":
          return Number(v) <= +f.v;
        case "includes":
          return v != null && typeof v !== "number" && v.includes(String(f.v));
        default:
          return !(v != null && typeof v !== "number" && v.includes(String(f.v)));
      }
    };
    const VIEWS = () => [
      { id: "all", name: "All people", fs: [] },
      { id: "review", name: "To review", fs: [{ f: "stage", op: "is", v: "To review" }] },
      {
        id: "kept",
        name: "In progress",
        fs: [
          { f: "stage", op: "is not", v: "To review" },
          { f: "stage", op: "is not", v: "Skipped" }
        ]
      },
      { id: "strong", name: "Strong matches", fs: [{ f: "score", op: "≥", v: 90 }] },
      ...S.extraViews
    ];
    const text = (/** @type {Person} */ p) =>
      [p.name, p.current, p.headline, city(p), stage(p), ...p.languages.map(l => l.name), ...(p.skills || [])]
        .join(" ")
        .toLowerCase();
    /** @type {{ [id: string]: (p: Person) => string | number }} */
    const SORTV = {
      person: (/** @type {Person} */ p) => p.short,
      score: p => p.score ?? 0,
      criteria: p => D.criteria.filter(c => ev(p, c.id) === "met").length,
      current: p => p.current,
      why: p => p.reason,
      years: (/** @type {Person} */ p) => p.years_total ?? 0,
      city,
      languages: p => p.languages.length,
      check: (/** @type {Person} */ p) => p.to_check.length,
      stage: p => STAGES.indexOf(stage(p))
    };
    function rowsNow() {
      const v = VIEWS().find(x => x.id === S.tab) || VIEWS()[0],
        q = S.q.trim().toLowerCase();
      let r = P.filter(
        p => v.fs.every(f => test(p, f)) && S.filters.every(f => test(p, f)) && (!q || text(p).includes(q))
      );
      const g = SORTV[S.sort.f] || SORTV.score;
      r.sort((a, b) => {
        const x = g(a),
          y = g(b);
        return (x < y ? -1 : x > y ? 1 : (a.rank ?? 0) - (b.rank ?? 0)) * S.sort.d;
      });
      if (S.group) {
        const grp = FF[S.group],
          /** @type {unknown[]} */ order = grp.opts();
        r.sort((a, b) => order.indexOf(grp.get(a)) - order.indexOf(grp.get(b)));
      }
      return r;
    }
    const cols = () => FIELDS.filter(f => !S.hidden.has(f.id)).sort((a, b) => ford(a.id) - ford(b.id));

    /* ---------- navigation ---------- */
    /** @type {NavItem} */
    const DASHITEM = ["dash", "Dashboard", "layout-dashboard", "G D"];
    /** @type {{ g: string, items: NavItem[] }[]} */
    const NAV = FULL
      ? [
          {
            g: "",
            items: [
              ["home", "Home", "house", "G H"],
              ["dash", "Dashboard", "layout-dashboard", "G D"]
            ]
          },
          {
            g: "Sourcing",
            items: [
              ["needs", "Needs", "briefcase", "G N", H.campaigns.length],
              ["people", "People", "users", "G P"],
              ["campaigns", "Campaigns", "radar", "G C", H.campaigns.filter(c => c.state === "running").length]
            ]
          },
          {
            g: "Outreach",
            items: [
              ["outreach", "Outreach", "send", "G O", H.followups_due],
              ["sequences", "Sequences", "workflow"],
              ["inbox", "Inbox", "inbox", "G I", H.inbox_waiting || H.replies_waiting],
              ["pipeline", "Pipeline", "square-kanban", "G L"]
            ]
          },
          {
            g: "Setup",
            items: [
              ["connections", "Connections", "plug", "", "!"],
              ["team", "Team", "users-round"]
            ]
          }
        ]
      : [
          {
            g: "",
            items: [["home", "Home", "house", "G H"], ...(A.dash ? [DASHITEM] : [])]
          },
          {
            g: "Sourcing",
            items: [
              ["needs", "Needs", "briefcase", "", H.campaigns.length],
              ["people", "People", "users", "G P"],
              ["campaigns", "Campaigns", "radar", "", H.campaigns.filter(c => c.state === "running").length]
            ]
          },
          {
            g: "Outreach",
            items: [
              ["sequences", "Sequences", "send"],
              ["inbox", "Conversations", "messages-square", "", H.replies_waiting],
              ["pipeline", "Pipeline", "square-kanban"]
            ]
          },
          { g: "Setup", items: [["connections", "Connections", "plug", "", "!"]] }
        ];
    const okAcc = H.accounts.filter(a => a.state === "connected").length;
    /* The brand comes from the settings through the boot read (ui/words.js: APPBRAND): its logo when the settings name one, else
   the product's mark (drawn by the brand's own file into [data-brand-mark]); the product's name beside it. */
    const BR = () => APPBRAND || { name: "", logo: null };
    /* The product's own name with no logo of the settings: the whole logo, the mark and the word in its own lettering
   ([data-brand-lockup]), and no typed name beside it. Another name: the mark and that name, typed. */
    const ownBrand = () => !BR().logo && BR().name === "Moonshine";
    const logo = () =>
      BR().logo
        ? `<img class="logo" src="${esc(BR().logo)}" alt="${esc(BR().name)}">`
        : ownBrand()
          ? `<span class="lockup" data-brand-lockup role="img" aria-label="${esc(BR().name)}"></span>`
          : `<span class="logo mark" data-brand-mark aria-hidden="true"></span>`;
    const prodName = () => (ownBrand() ? "" : `<span class="prod" data-brand-name>${esc(BR().name)}</span>`);
    const navItem = (/** @type {NavItem} */ [id, label, icon, keys, n]) => {
      if (n === "!") {
        const live =
          (S.view === "connections" && /^(mine|limits|disconnect)$/.test(S.state)) ||
          (/^home/.test(S.view) && S.state === "stopped") ||
          H.accounts.some(a => a.state !== "connected");
        if (!live) n = 0;
      }
      if (/^(home-x|home)$/.test(S.view) && S.state === "firstday") n = 0;
      return navItem0([id, label, icon, keys, n]);
    };
    const navItem0 = (/** @type {NavItem} */ [id, label, icon, keys, n]) =>
      `<a class="ni ${navOn() === id ? "on" : ""}" data-go="${id}" data-tip-r="${esc(label)}">${ic(icon)}<span class="t">${label}</span>${n ? `<span class="cnt ${n === "!" ? "alert" : ""}">${n}</span>` : ""}${keys ? kbd(keys) : ""}</a>`;
    /* Real mode (app/ui/data.js, O01ME): the signed-in person from the server, and "No team yet" when no team is known. data.js rewrites
   the [data-me-*] parts when the team read of CRM answers. Sample mode: the sample person of the data file. */
    const meSub = () => {
      const M = O01ME;
      const R0 = APPWORDS ? APPWORDS.role("recruiter") : "";
      return M
        ? M.team
          ? `${esc(M.role || R0)} · ${esc(M.team)}${/\bteam$/i.test(M.team) ? "" : " team"}`
          : M.role
            ? `${esc(M.role)} · No team yet`
            : "No team yet"
        : `${esc(R0)} · ${A.dash ? esc(T.name) + " team" : "Agency"}`;
    };
    /* The person chip. With a session in the page (the store's start read named a person) it is a button that opens the account menu
   (ui/shell.js, the chip's events); with none (a test opening, the store off) it is plain: no button, no chevrons. */
    const meLive = () => !!(AppStore && !AppStore.off && typeof AppStore.me === "function" && AppStore.me());
    const meIn = () =>
      `<span class="av self" style="--s:28px" data-me-ini>${esc((H.member || "?")[0])}</span><span class="t"><b data-me-name>${esc(H.member)}</b><small data-me-sub title="${meSub()}">${meSub()}</small></span>`;
    const me = () =>
      meLive()
        ? `<button type="button" class="me" data-me-menu aria-haspopup="menu" aria-expanded="false" aria-label="Account of ${esc(H.member)}">${meIn()}${ic("chevrons-up-down")}</button>`
        : `<div class="me plain">${meIn()}</div>`;
    const idb = () => `<span class="idb">${A.id} · ${esc(A.name)}</span>`;
    function navHTML() {
      const o = A.side || {};
      if (A.nav === "top" || A.nav === "dock") {
        const items = NAV.flatMap(g => g.items);
        const links = `<nav class="tlinks">${items.map(navItem).join("")}</nav>`;
        return `<header class="tnav">${logo()}${prodName()}${A.nav === "top" ? links : `<span class="sp"></span>`}<span class="sp"></span>
      <button class="sfield" data-act="cmd">${ic("search")}<span>Search or run a command</span>${kbd("mod K")}</button>
      <button class="ib" data-act="help" data-tip="Shortcuts">${ic("keyboard")}</button><button class="ib dotted" data-act="soon" data-tip="Notifications">${ic("bell")}</button><span class="av self" style="--s:28px">${esc(H.member[0])}</span></header>
      ${A.nav === "dock" ? `<nav class="ndock">${items.map(navItem).join("")}</nav>` : ""}`;
      }
      return `<aside class="side ${A.nav === "rail" ? "rail" : ""}">
    <div class="brand">${A.nav === "rail" ? (ownBrand() ? `<span class="logo mark" data-brand-mark aria-hidden="true"></span>` : `<span class="mark" data-brand-initial>${esc(String(BR().name || "").slice(0, 1))}</span>`) : `${logo()}${prodName()}<button class="ib" data-act="collapse" data-tip="Collapse  [">${ic("panel-left")}</button>`}</div>
    ${o.search === false ? "" : `<button class="sfield" data-act="cmd">${ic("search")}<span>Search or run…</span>${kbd("mod K")}</button>`}
    <nav class="nav">${NAV.map(g => `${g.g ? `<div class="glabel">${g.g}</div>` : ""}${g.items.map(navItem).join("")}`).join("")}
      ${o.needs === false ? "" : `<div class="glabel">Open needs<button class="ib sm" data-act="new" data-tip="New need  C">${ic("plus")}</button></div>${H.campaigns.map(c => `<a class="ni nneed" data-go="people"><span class="dot ${c.state}"></span><span class="t">${esc(c.need)}</span><span class="cnt">${c.found}</span></a>`).join("")}`}
    </nav>
    <div class="sfoot">${o.accounts === false ? "" : `<a class="accm" data-act="soon"><span class="dots">${H.accounts.map(a => `<i class="${a.state === "connected" ? "ok" : "bad"}"></i>`).join("")}</span><span class="t"><b>${okAcc} of ${H.accounts.length} accounts connected</b><small>Recruiter: sign in again</small></span>${ic("chevron-right")}</a>`}${me()}</div>
  </aside>`;
    }
    function topHTML() {
      const home = S.view === "home",
        dash = S.view === "dash";
      const hr = new Date().getHours(),
        greet = hr < 12 ? "Good morning" : hr < 18 ? "Good afternoon" : "Good evening";
      const crumbs = dash
        ? `<b>Dashboard</b><span class="cnote">Team review</span>`
        : home
          ? `<b>Home</b><span class="hello">${greet}, ${esc(H.member)}</span>`
          : `<a data-go="needs">Needs</a>${ic("chevron-right")}<a data-go="need">${esc(DN().client)}</a>${ic("chevron-right")}<b>${esc(DN().title)}</b>`;
      const kept = P.filter(p => stage(p) === "Kept").length;
      const acts = dash
        ? `<span class="chip">${ic("flask-conical")}Sample team data</span><button class="btn" data-act="soon">${ic("share-2")}<span class="lbl">Share</span></button><button class="btn pri" data-act="soon">${ic("presentation")}<span class="lbl">Start the review</span></button>`
        : home
          ? `<span class="sync"><i></i>${APPSERVICE.searchCap} synced 4 min ago</span><button class="btn" data-go="need">${ic("radar")}<span class="lbl">Start a search</span></button><button class="btn pri" data-act="new">${ic("plus")}<span class="lbl">New need</span>${kbd("C")}</button>`
          : `<button class="btn" data-go="calibration">${ic("sliders-horizontal")}<span class="lbl">Calibrate</span></button><button class="btn" data-go="campaigns" data-arg="new=1">${ic("radar")}<span class="lbl">Save as campaign</span></button><button class="btn pri" data-go="outreach">${ic("send")}<span class="lbl">Contact</span><span class="cntb">${kept}</span></button>`;
      const tools =
        A.nav === "top" || A.nav === "dock"
          ? ""
          : `${(A.side || {}).search === false ? `<button class="btn" data-act="cmd">${ic("search")}<span class="lbl">Search</span>${kbd("mod K")}</button>` : ""}<button class="ib" data-act="help" data-tip="Shortcuts  ?">${ic("keyboard")}</button><span class="vsep"></span>`;
      const sc = SC[S.view];
      if (sc)
        return `<div class="crumbs">${ic(sc.icon || "square", "lead")}${sc.crumbs ? sc.crumbs(K, S.state) : `<b>${esc(sc.title || S.view)}</b>`}</div>${sampleTag()}<div class="tacts">${tools}${sc.acts ? sc.acts(K, S.state) : ""}</div>`;
      return `<div class="crumbs">${A.nav === "rail" ? logo() + `<span class="vsep"></span>` : ic(dash ? "layout-dashboard" : home ? "house" : "users", "lead")}${crumbs}</div><div class="tacts">${tools}${acts}</div>`;
    }

    /* ---------- home modules ---------- */
    const nw = () => P.filter(p => !p.kept && !p.skipped);
    const KP = () => {
      const rep = P.find(p => stage(p) === KW.KEY.replied);
      return [
        { k: "new", l: "New people to review", v: nw().length, ic: "user-plus", tone: "ink", note: faces(nw(), 22, 4) },
        {
          k: "rep",
          l: "Replies waiting",
          v: O01INBOX && typeof O01INBOX.waiting === "function" && APP ? O01INBOX.waiting(APP) : H.replies_waiting,
          ic: "reply",
          tone: "blue",
          note: rep ? pill(rep.short, "warn") : ""
        },
        {
          k: "fol",
          l: "Follow-ups due",
          v: H.followups_due,
          ic: "send",
          tone: "sky",
          note: pill("Day 3 of sequence", "mute")
        },
        {
          k: "int",
          l: "Interviews this week",
          v: H.week.interviews_done,
          suf: "of " + H.week.interviews_target,
          ic: "video",
          tone: "soft",
          note: `<span class="steps">${Array.from({ length: H.week.interviews_target }, (_, i) => `<i class="${i < H.week.interviews_done ? "on" : ""}"></i>`).join("")}</span>`
        }
      ].filter(k => !(A.kpiSkip || []).includes(k.k));
    };
    /** @returns {[label: string, n: number][]} */
    const flow = (
      /** @type {Counts & { need: string; client: string; last_run: string; state: string; } | Counts} */ c
    ) => [
      ["Kept", c.kept],
      [KW.stage(2), c.contacted],
      [KW.stage(3), c.replied],
      [KW.short(4), c.interview]
    ];
    const TONES = ["ink", "blue", "soft"];
    /** @returns {TodayItem[]} */
    function todayItems() {
      const by = (/** @type {string} */ s) => P.filter(p => stage(p) === s),
        bad = H.accounts.filter(a => a.state !== "connected");
      return [
        ...by(KW.KEY.replied).map(p => ({
          a: av(p, 30),
          t: `${p.short} replied`,
          s: `${DN().title} · ${DN().client}`,
          p: pill("Reply waiting", "warn"),
          b: "Reply",
          peek: idx(p)
        })),
        ...(nw().length
          ? [
              {
                a: faces(nw(), 24, 3),
                t: `${nw().length} new people to review`,
                s: `Found today at 07:00 · ${DN().client}`,
                p: pill("New", "info"),
                b: "Review",
                tab: "review"
              }
            ]
          : []),
        ...by(KW.KEY.contacted).map(p => ({
          a: av(p, 30),
          t: `Follow-up for ${p.short}`,
          s: "Draft ready · day 3 of the sequence",
          p: pill("Due today", "mute"),
          b: "Approve",
          peek: idx(p)
        })),
        ...by("Interview").map(p => ({
          a: av(p, 30),
          t: `Interview with ${p.short}`,
          s: "This week · 1 of 5 for your target",
          p: pill("Interview", "good"),
          b: "Prepare",
          peek: idx(p)
        })),
        ...bad.map(a => ({
          a: `<span class="tile sm t-bad">${ic("plug")}</span>`,
          t: `${SVN(a.name)} stopped`,
          s: a.detail,
          p: pill("Action needed", "bad"),
          b: "Sign in"
        }))
      ];
    }
    const /** @type {{ [key: string]: string }} */ ACI = {
        LinkedIn: "linkedin",
        "Sales Navigator": "compass",
        "LinkedIn Recruiter": "briefcase",
        Outlook: "mail"
      };
    /* ---------- team: members, owners per need, stage bars (names of members, partners and extra needs are placeholders, see alts.js) ---------- */
    const bav = (/** @type {Member} */ b, s = 24) =>
      `<span class="av bd ${b.me ? "self" : ""}" style="--s:${s}px" data-tip="${esc(b.n)}">${esc(b.i)}</span>`;
    const bfaces = (/** @type {Member[]} */ bs, s = 22) =>
      `<span class="faces">${bs.map(b => bav(b, s)).join("")}</span>`;
    const exc = (/** @type {Counts} */ c) => [
      c.new,
      c.kept - c.contacted,
      c.contacted - c.replied,
      c.replied - c.interview,
      c.interview
    ];
    const SEG = ["s-rev", "s-kept", "s-con", "s-rep", "s-int"],
      SEGL = ["to review", "kept", "contacted", "replied", "interview"];
    const sbar5 = (/** @type {Counts} */ c) =>
      `<span class="stg">${exc(c)
        .map((n, i) => (n ? `<i class="${SEG[i]}" style="flex:${n}" title="${n} ${SEGL[i]}"></i>` : ""))
        .join("")}</span>`;
    const NEEDS = () =>
      !T
        ? []
        : [
            ...H.campaigns.map((c, i) => ({
              ...c,
              own: T.owners[i].map(j => T.members[j]),
              closes: i === 0 ? DN().deadline : "",
              team: T.name,
              mine: T.owners[i].includes(0)
            })),
            ...T.extra.map(c => ({
              ...c,
              own: c.owners.map(j => T.members[j]),
              team: T.name,
              mine: c.owners.includes(0)
            }))
          ];
    const stepsN = (/** @type {number} */ n, of = 5) =>
      `<span class="steps">${Array.from({ length: of }, (_, i) => `<i class="${i < n ? "on" : ""}"></i>`).join("")}</span>`;
    /** @returns {GlItem[]} */
    const GL = () => {
      const by = (/** @type {string} */ s) => P.filter(p => stage(p) === s),
        rp = by(KW.KEY.replied)[0],
        con = by(KW.KEY.contacted),
        itv = by("Interview")[0],
        bad = H.accounts.filter(a => a.state !== "connected")[0],
        n = nw(),
        d = H.week.interviews_done,
        tg = H.week.interviews_target;
      return [
        n.length
          ? {
              k: "new",
              v: n.length,
              l: "to review",
              t: "New people to review",
              s: `${DN().title} · ${DN().client}`,
              i: "user-plus",
              a: faces(n, 22, 3),
              go: `Review ${n.length} new people`,
              attr: `data-go="people" data-tab="review"`
            }
          : null,
        rp
          ? {
              k: "rep",
              v: H.replies_waiting,
              l: "reply waiting",
              t: `${rp.short} replied`,
              s: "The answer waits for you",
              i: "reply",
              a: av(rp, 22),
              go: `Reply to ${rp.short}`,
              attr: `data-peek="${idx(rp)}"`
            }
          : null,
        con.length
          ? {
              k: "fol",
              v: con.length,
              l: "follow-ups due",
              t: "Follow-ups due today",
              s: `Drafts ready for ${names(con)}`,
              i: "send",
              a: faces(con, 22, 3),
              go: `Approve ${con.length} follow-ups`,
              attr: `data-act="soon"`
            }
          : null,
        {
          k: "int",
          v: d,
          suf: `of ${tg}`,
          l: "interviews this week",
          t: "Interviews this week",
          s: itv ? `Next: ${itv.short}` : `${tg - d} to go`,
          i: "video",
          a: stepsN(d, tg),
          go: "Prepare the interview",
          attr: itv ? `data-peek="${idx(itv)}"` : `data-go="dash"`
        },
        bad
          ? {
              k: "acc",
              v: "!",
              l: `${bad.name} stopped`,
              t: `${bad.name} stopped`,
              s: "Sign in again to restart it",
              i: "plug",
              a: "",
              go: "Sign in",
              attr: `data-act="soon"`,
              bad: true
            }
          : null
      ].filter(x => x !== null);
    };
    /** @type {{ [name: string]: (v?: string) => string }} */
    const M = {
      kpis: v =>
        `<div class="kpis ${v || "row"}">${KP()
          .map(
            k =>
              `<a class="kpi card hov" data-go="people" ${k.k === "new" ? `data-tab="review"` : ""}><span class="tile t-${k.tone}">${ic(k.ic)}</span><span class="kl">${k.l}</span><span class="kv"><b class="num">${k.v}</b>${k.suf ? `<small>${k.suf}</small>` : ""}</span><span class="kn">${k.note}</span></a>`
          )
          .join("")}</div>`,
      camp: () =>
        `<div class="camps">${H.campaigns
          .map(
            (c, i) => `<article class="camp card hov" data-go="people" ${c.new ? `data-tab="review"` : ""}>
      <header><span class="tile letter t-${TONES[i % 3]}">${esc(c.client[0])}</span><div class="tt"><b>${esc(c.need)}</b><small>${esc(c.client)}${i === 0 ? " · closes " + esc(DN().deadline) : ""}</small></div>${c.state === "running" ? `<span class="pill t-good"><i class="live"></i>Running</span>` : pill("Paused", "mute")}</header>
      <div class="insets"><div class="inset"><b class="num">${c.found}</b><span>Found</span></div><div class="inset ${c.new ? "hot" : ""}"><b class="num">${c.new}</b><span>New to review</span></div></div>
      <div class="flow">${flow(c)
        .map(([l, n]) => `<span><b class="num">${n}</b>${l}</span>`)
        .join("")}</div>
      <footer><span class="muted">${ic("clock")}${esc(c.last_run[0].toUpperCase() + c.last_run.slice(1))}</span><a class="lnk">${c.new ? `Review ${c.new} new` : "Open"}${ic("arrow-right")}</a></footer></article>`
          )
          .join("")}</div>`,
      camplist: () =>
        `<div class="card fill"><div class="mh"><h3>Campaigns</h3><span class="cntb">${H.campaigns.length}</span><a class="lnk" data-act="soon">All${ic("arrow-right")}</a></div><div class="list">${H.campaigns.map((c, i) => `<a class="li hov" data-go="people"><span class="tile letter sm t-${TONES[i % 3]}">${esc(c.client[0])}</span><span class="t"><b>${esc(c.need)}</b><small>${esc(c.client)} · ${c.found} found · ${c.kept} kept</small></span>${c.new ? pill(c.new + " new", "info") : c.state === "paused" ? pill("Paused", "mute") : `<span class="pill t-good"><i class="live"></i>Running</span>`}</a>`).join("")}</div></div>`,
      camptable: () =>
        `<div class="card fill"><div class="mh"><h3>Campaigns</h3><span class="muted">Every day at 07:00</span><a class="lnk" data-act="soon">All${ic("arrow-right")}</a></div><div class="ctable"><div class="ctr th"><span>Need</span><span>Found</span><span>New</span><span>Kept</span><span>${esc(KW.stage(2))}</span><span>${esc(KW.stage(3))}</span><span>${esc(KW.short(4))}</span><span>State</span></div>${H.campaigns.map((c, i) => `<a class="ctr hov" data-go="people"><span class="cn"><span class="tile letter sm t-${TONES[i % 3]}">${esc(c.client[0])}</span><span class="t"><b>${esc(c.need)}</b><small>${esc(c.client)}</small></span></span><span class="num">${c.found}</span><span class="num ${c.new ? "hotn" : ""}">${c.new}</span><span class="num">${c.kept}</span><span class="num">${c.contacted}</span><span class="num">${c.replied}</span><span class="num">${c.interview}</span><span>${c.state === "running" ? `<span class="pill t-good"><i class="live"></i>Running</span>` : pill("Paused", "mute")}</span></a>`).join("")}</div></div>`,
      today: () => {
        const it = todayItems();
        return `<div class="card fill"><div class="mh"><h3>Needs you today</h3><span class="cntb">${it.length}</span></div><div class="list">${it.map(x => `<div class="li hov" ${x.peek != null ? `data-peek="${x.peek}"` : x.tab ? `data-go="people" data-tab="${x.tab}"` : `data-act="soon"`}>${x.a}<span class="t"><b>${esc(x.t)}</b><small>${esc(x.s)}</small></span>${x.p}<button class="btn sm">${x.b}</button></div>`).join("")}</div></div>`;
      },
      funnel: () => {
        const sum = (/** @type {CountKey} */ k) => H.campaigns.reduce((s, c) => s + c[k], 0),
          /** @type {[string, number][]} */
          rows = [
            ["Found", sum("found")],
            ["Kept", sum("kept")],
            [KW.stage(2), sum("contacted")],
            [KW.stage(3), sum("replied")],
            [KW.short(4), sum("interview")]
          ];
        return `<div class="card fill"><div class="mh"><h3>Pipeline</h3><span class="muted">${H.campaigns.length} campaigns</span></div><div class="funnel">${rows.map(([l, n], i) => `<div class="fr"><span class="fl">${l}</span><span class="fb"><i style="--w:${Math.max(4, (100 * n) / rows[0][1])}%"></i></span><b class="num">${n}</b><span class="fp">${i ? Math.round((100 * n) / rows[i - 1][1]) + "%" : ""}</span></div>`).join("")}</div></div>`;
      },
      accounts: () =>
        `<div class="card fill"><div class="mh"><h3>Connected accounts</h3><span class="muted">${okAcc} of ${H.accounts.length}</span></div><div class="list">${H.accounts.map(a => `<div class="li"><span class="tile sm ${a.state === "connected" ? "t-soft" : "t-bad"}">${ic(ACI[a.name] || "plug")}</span><span class="t"><b>${esc(SVN(a.name))}</b><small>${esc(a.detail)}</small></span>${a.state === "connected" ? `<span class="pill t-good"><i class="live"></i>Connected</span>` : `<button class="btn sm pri" data-act="soon">Sign in again</button>`}</div>`).join("")}</div></div>`,
      prompt: () => {
        const hr = new Date().getHours();
        return `<div class="prompt"><div class="phello">${hr < 12 ? "Good morning" : hr < 18 ? "Good afternoon" : "Good evening"}, ${esc(H.member)}.</div></div>`;
      },
      review: () => {
        const n = nw();
        return `<div class="card fill"><div class="mh"><h3>To review</h3><span class="cntb">${n.length}</span><a class="lnk" data-go="people" data-tab="review">Open the table${ic("arrow-right")}</a></div><div class="list">${n.map(p => `<div class="li hov rv" data-peek="${idx(p)}">${av(p, 34)}<span class="t"><b>${esc(p.short)}</b><small>${esc(p.current)}</small></span>${marks(p)}${ring(p, 30)}<span class="acts"><button class="btn sm pri" data-keep="${idx(p)}">${ic("check")}Keep</button><button class="btn sm" data-skip="${idx(p)}">Skip</button></span></div>`).join("") || `<div class="empty">${ic("check")}Everyone is reviewed.</div>`}</div></div>`;
      },
      hero: () => {
        const n = nw();
        return `<div class="hero"><span class="eyebrow">${ic("sparkles")}This morning's run</span><div class="hv"><b class="num">${n.length}</b><span>new people<br>to review</span></div>${faces(n, 36, 5)}<p>${esc(DN().title)} for ${esc(DN().client)}. The need closes on ${esc(DN().deadline)}.</p><button class="btn light" data-go="people" data-tab="review">Review now${ic("arrow-right")}</button></div>`;
      },
      pipeline: () =>
        `<div class="card fill pipe"><div class="mh"><h3>${esc(DN().title)}</h3><span class="muted">${esc(DN().client)} · closes ${esc(DN().deadline)}</span><a class="lnk" data-go="people">Open${ic("arrow-right")}</a></div><div class="pcols">${STAGES.slice(
          0,
          5
        )
          .map((c, i) => {
            const ps = P.filter(p => stage(p) === c);
            return `<div class="pcol"><div class="ph">${pill(APPWORDS ? APPWORDS.stage(i) : c, STG[c][0])}<span class="cnt">${ps.length}</span></div>${ps.map(p => `<div class="pc hov" data-peek="${idx(p)}">${av(p, 28)}<span class="t"><b>${esc(p.short)}</b><small>${esc(p.current.split(" at ")[1] || city(p))}</small></span><span class="sc num">${p.score}</span></div>`).join("")}</div>`;
          })
          .join("")}</div></div>`,
      stand: v => {
        /** @type {[CountKey, string][]} */
        const RATES = [
          ["found", "Found"],
          ["kept", "Kept"],
          ["contacted", KW.stage(2)],
          ["replied", KW.stage(3)],
          ["interview", KW.short(4)]
        ];
        const ns = NEEDS().filter(n => n.mine),
          full = v === "full",
          tot = (/** @type {CountKey} */ k) => ns.reduce((a, c) => a + c[k], 0);
        return `<div class="card fill ${full ? "sf" : ""}"><div class="mh"><h3>Where we stand</h3><span class="cntb">${ns.length}</span><a class="lnk" data-go="dash">Dashboard${ic("arrow-right")}</a></div>${full ? `<div class="slg in">${SEGL.map((l, i) => `<span><i class="${SEG[i]}"></i>${l[0].toUpperCase() + l.slice(1)}</span>`).join("")}</div>` : ""}<div class="list">${ns
          .map(
            (c, i) =>
              `<a class="li hov st" data-go="people"><span class="tile letter sm t-${TONES[i % 3]}">${esc(c.client[0])}</span><span class="t"><b>${esc(c.need)}</b>${sbar5(c)}<small class="stl">${esc(c.client)} · ${exc(
                c
              )
                .map((n, j) => (n ? `<em>${n}</em> ${SEGL[j]}` : ""))
                .filter(Boolean)
                .join(
                  " · "
                )}</small></span><span class="stR">${bfaces(c.own)}${c.closes ? `<small>closes ${esc(c.closes)}</small>` : ""}</span></a>`
          )
          .join("")}</div>${
          full
            ? `<div class="rates five">${RATES.map(
                ([k, l]) => `<div><b class="num">${tot(k)}</b><small>${l}</small></div>`
              ).join("")}</div>`
            : ""
        }</div>`;
      },
      week: () => {
        const w = T.week,
          mx = Math.max(...w.sent, 1),
          sum = (/** @type {CountKey} */ k) => H.campaigns.reduce((a, c) => a + c[k], 0),
          done = H.week.interviews_done,
          tg = H.week.interviews_target;
        return `<div class="card fill wk"><div class="mh"><h3>My week</h3><a class="lnk" data-go="dash">Dashboard${ic("arrow-right")}</a></div><div class="wkb">
      <div class="wkr"><span class="gauge" style="--v:${(100 * done) / tg}"><b class="num">${done}</b><small>of ${tg}</small></span><div class="t"><b>Interviews held</b><small>${tg - done} to go for the weekly target</small></div></div>
      <div class="bars">${w.days.map((d, i) => `<div class="bar ${i === w.today ? "now" : ""} ${i > w.today ? "later" : ""}"><span class="bt"><i class="b1" style="--h:${(100 * w.sent[i]) / mx}%" title="${w.sent[i]} messages sent"></i><i class="b2" style="--h:${(100 * w.replies[i]) / mx}%" title="${w.replies[i]} replies"></i></span><small>${d}</small></div>`).join("")}</div>
      <div class="lgd"><span><i class="b1"></i>Messages sent</span><span><i class="b2"></i>Replies</span></div>
      <div class="rates"><div><b class="num">${sum("contacted")}</b><small>contacted</small></div><div><b class="num">${Math.round((100 * sum("replied")) / sum("contacted"))}%</b><small>reply rate</small></div><div><b class="num">${Math.round((100 * sum("kept")) / sum("found"))}%</b><small>kept</small></div></div>
    </div></div>`;
      },
      team: () =>
        `<div class="card fill"><div class="mh"><h3>My team</h3><span class="muted">${esc(T.name)} · team lead ${esc(T.partner.n)}</span></div><div class="list">${T.members.map(b => `<a class="li hov" data-go="dash">${bav(b, 28)}<span class="t"><b>${esc(b.n)}${b.me ? " (you)" : ""}</b><small>${(b.ind || []).map(esc).join(" · ")}</small></span>${stepsN(b.int ?? 0)}</a>`).join("")}</div></div>`,
      next: () => {
        const it = todayItems(),
          a = it[0],
          rest = it.slice(1),
          p = a && a.peek != null ? P[a.peek] : null;
        if (!a) return `<div class="card fill"><div class="empty">${ic("check")}Nothing waits for you.</div></div>`;
        return `<div class="card fill nx"><div class="mh"><h3>Next up</h3><span class="muted">1 of ${it.length} today</span></div>
      <div class="nxm" ${p ? `data-peek="${a.peek}"` : `data-act="soon"`}>${p ? av(p, 52) : a.a}<div class="t"><b>${esc(a.t)}</b><small>${esc(a.s)}</small>${p ? `<div class="nxe">${ring(p, 30)}${marks(p)}<span class="muted">${esc(p.reason)}</span></div>` : ""}</div><div class="nxa"><button class="btn pri">${ic("reply")}${a.b}</button><button class="btn" data-act="soon">Later</button></div></div>
      <div class="mh sub"><h3>Then</h3></div><div class="list">${rest.map((x, i) => `<div class="li hov" ${x.peek != null ? `data-peek="${x.peek}"` : x.tab ? `data-go="people" data-tab="${x.tab}"` : `data-act="soon"`}><em class="rn2 num">${i + 2}</em>${x.a}<span class="t"><b>${esc(x.t)}</b><small>${esc(x.s)}</small></span>${x.p}<button class="btn sm">${x.b}</button></div>`).join("")}</div></div>`;
      },
      brief: () => {
        const n = nw(),
          by = (/** @type {string} */ s) => P.filter(p => stage(p) === s),
          con = by(KW.KEY.contacted),
          bad = H.accounts.filter(a => a.state !== "connected"),
          top = n.slice().sort((a, b) => (b.score ?? 0) - (a.score ?? 0))[0];
        const L = [
          n.length
            ? [
                `<b>${n.length} new people</b> came in for ${esc(DN().title)} at 07:00. ${esc(top.short)} is the strongest, at ${top.score}.`,
                `Review ${n.length}`,
                `data-go="people" data-tab="review"`,
                "user-plus"
              ]
            : null,
          ...by(KW.KEY.replied).map(p => [
            `<b>${esc(p.short)} replied.</b> The answer waits for you.`,
            "Reply",
            `data-peek="${idx(p)}"`,
            "reply"
          ]),
          con.length
            ? [
                `<b>${con.length} follow-ups</b> are due today, for ${esc(names(con))}. The drafts are ready.`,
                `Approve ${con.length}`,
                `data-act="soon"`,
                "send"
              ]
            : null,
          ...by("Interview").map(p => [
            `<b>Interview with ${esc(p.short)}</b> this week. It is ${H.week.interviews_done} of ${H.week.interviews_target} for your target.`,
            "Prepare",
            `data-peek="${idx(p)}"`,
            "video"
          ]),
          ...bad.map(a => [
            `<b>${esc(a.name)} stopped.</b> Sign in again to restart it.`,
            "Sign in",
            `data-act="soon"`,
            "plug"
          ])
        ].filter(x => x !== null);
        return `<div class="card fill br"><div class="mh"><span class="tile sm t-blue">${ic("sparkles")}</span><h3>Your brief</h3><span class="muted">Written by ${esc(BR().name)} AI after the 07:00 run</span></div><div class="brl">${L.map(([t, b, attr, i]) => `<div class="brr" ${attr}><span class="tile sm t-soft">${ic(i)}</span><p>${t}</p><button class="btn sm">${b}</button></div>`).join("")}</div></div>`;
      },
      chat: v => {
        const hr = new Date().getHours(),
          g = hr < 12 ? "Good morning" : hr < 18 ? "Good afternoon" : "Good evening",
          G = GL(),
          q = (/** @type {string} */ k) => G.find(x => x.k === k);
        const parts = [
          q("new") && `<a ${q("new")?.attr}>${q("new")?.v} new people</a>`,
          q("rep") && `<a ${q("rep")?.attr}>${q("rep")?.v} reply</a>`,
          q("fol") && `<a ${q("fol")?.attr}>${q("fol")?.v} follow-ups</a>`
        ].filter(Boolean);
        const sub =
          v === "next"
            ? `<p class="hsub">${parts.join(", ").replace(/, (<a [^,]*)$/, " and $1")} wait for you.</p>`
            : `<p class="hsub">Open a need, or open what waits for you.</p>`;
        const under =
          v === "next"
            ? `<div class="st3">${G.filter(x => !x.bad && x.k !== "int")
                .map(
                  x =>
                    `<a class="sc" ${x.attr}>${x.k === "new" ? faces(nw(), 22, 2) : x.a}<span class="t"><b>${esc(x.go)}</b><small>${esc(x.s)}</small></span>${ic("arrow-up-right")}</a>`
                )
                .join("")}</div>`
            : "";
        return `<div class="heroc"><span class="hmark">${ic("sparkles")}</span><h1 class="hhello">${g}, ${esc(H.member)}.</h1>${sub}${under}</div>`;
      },
      glance: v => {
        const G = GL(),
          ns = NEEDS().filter(n => n.mine),
          bad = G.find(x => x.bad),
          dl = `<a class="lnk" data-go="dash">Open the dashboard${kbd("G D")}</a>`,
          bl = bad ? `<a class="gbad" ${bad.attr}>${ic("plug")}${esc(bad.l)}</a>` : "";
        const txt = (/** @type {GlItem} */ x) => esc((x.suf ? x.suf + " " : "") + x.l);
        if (v === "strip")
          return `<div class="gsw"><div class="gs">${G.map(x => `<a class="${x.bad ? "bad" : ""}" ${x.attr}>${x.bad ? ic("plug") : `<b class="num">${x.v}</b>`}${txt(x)}</a>`).join(`<i class="sep"></i>`)}<i class="sep"></i><a data-go="dash">${ic("layout-dashboard")}Dashboard${kbd("G D")}</a></div></div>`;
        if (v === "rail")
          return `<div class="gr"><div class="grh"><span>Needs you today</span><span class="cntb">${G.length}</span></div>${G.map(x => `<a class="gi" ${x.attr}><span class="tile sm ${x.bad ? "t-bad" : "t-soft"}">${ic(x.i)}</span><span class="t"><b>${esc(x.t)}</b><small>${esc(x.s)}</small></span></a>`).join("")}<div class="grh sec"><span>Where we stand</span><span class="cntb">${ns.length}</span></div>${ns.map(c => `<a class="gn" data-go="people"><span class="t"><b>${esc(c.need)}</b><small>${esc(c.client)}</small></span>${sbar5(c)}</a>`).join("")}<span class="sp"></span>${dl}</div>`;
        if (v === "needs")
          return `<div class="gl"><div class="glh"><span>Where we stand</span>${dl}</div><div class="glc">${ns.map(c => `<a class="gc col" data-go="people"><span class="t"><b>${esc(c.need)}</b><small>${esc(c.client)} · ${c.found} found · ${c.replied} replied</small></span>${sbar5(c)}</a>`).join("")}</div></div>`;
        if (v === "foot") return `<div class="gft">${dl}${bl}</div>`;
        return `<div class="gl"><div class="glh"><span>Needs you today</span>${bl}<span class="sp"></span>${dl}</div><div class="glc">${G.filter(
          x => !x.bad
        )
          .map(
            x =>
              `<a class="gc" ${x.attr}><b class="gv num">${x.v}</b><span class="t"><b>${esc(x.t)}</b><small>${esc(x.s)}</small></span>${x.a}</a>`
          )
          .join("")}</div></div>`;
      },
      chips: () =>
        `<div class="gp">${GL()
          .map(
            x =>
              `<a class="${x.bad ? "bad" : ""}" ${x.attr}><i class="dot"></i>${x.bad ? "" : `<b class="num">${x.v}</b>`}${esc((x.suf ? x.suf + " " : "") + x.l)}</a>`
          )
          .join("")}</div>`
    };
    function homeHTML() {
      const L = A.home;
      return `<div class="home" style="grid-template-areas:${L.areas.map(r => `'${r}'`).join(" ")};grid-template-columns:${L.cols};grid-template-rows:${L.rows}">${L.mods
        .map((m, i) => {
          const [n, v] = m.split(":");
          return `<section class="m m-${n} rise" style="grid-area:${n};--i:${i}">${M[n](v)}</section>`;
        })
        .join("")}</div>`;
    }

    /* ---------- dashboard: a separate screen for the team review ---------- */
    function dashHTML() {
      const sc = S.scope,
        all = NEEDS(),
        ns =
          sc === "me"
            ? all.filter(n => n.mine)
            : sc === "all"
              ? [...all, ...T.other.map(o => ({ ...o, mine: false }))]
              : all,
        bd = sc === "me" ? T.members.filter(b => b.me) : T.members;
      const sum = (/** @type {CountKey} */ k) => ns.reduce((a, c) => a + c[k], 0),
        ints = sc === "all" ? T.teams.reduce((a, t) => a + t.int, 0) : bd.reduce((a, b) => a + (b.int ?? 0), 0),
        nb = sc === "all" ? T.teams.reduce((a, t) => a + t.members, 0) : bd.length;
      /** @type {[string, string | number, string, string, string][]} */
      const K = [
        ["Open needs", ns.length, "briefcase", "ink", `${nb} MEMBER${nb > 1 ? "s" : ""}`],
        ["People found", sum("found"), "users", "soft", `${sum("new")} to review`],
        [KW.stage(2), sum("contacted"), "send", "sky", ""],
        [
          KW.stage(3),
          sum("replied"),
          "reply",
          "blue",
          Math.round((100 * sum("replied")) / Math.max(1, sum("contacted"))) + "% reply rate"
        ],
        ["Interviews this week", ints, "video", "soft", "target " + nb * 5]
      ];
      const by = (/** @type {string} */ s) => P.filter(p => stage(p) === s),
        own0 = NEEDS()[0].own;
      /** @param {Person} p @param {string} q @param {string} b @returns {[Person, string, string]} */
      const row = (p, q, b) => [p, q, b];
      /** @type {[Person, string, string][]} */
      const dec = [
        ...by("Interview").map(p => row(p, `Present to ${DN().client}?`, "Present")),
        ...by(KW.KEY.replied).map(p => row(p, "Plan a first call?", "Plan the call")),
        ...by("Kept").map(p => row(p, "Contact this week?", "Contact")),
        ...by(KW.KEY.contacted).map(p => row(p, "No reply yet. Follow up?", "Follow up"))
      ].slice(0, 5);
      const label = sc === "me" ? "My needs" : sc === "all" ? "All teams" : `${T.name} team`;
      return `<div class="dash">
    <div class="dbar" style="grid-area:bar"><span class="tseg">${[
      ["me", "Me"],
      ["team", "My team"],
      ["all", "All teams"]
    ]
      .map(([k, l]) => `<button class="${sc === k ? "on" : ""}" data-scope="${k}">${l}</button>`)
      .join(
        ""
      )}</span><span class="chip">${ic("users")}${sc === "all" ? `${T.teams.length} teams · ${nb} members` : `${esc(T.name)} · team lead ${esc(T.partner.n)} · ${T.members.length} members`}</span><span class="chip">${ic("calendar")}This week</span><span class="slg">${SEGL.map((l, i) => `<span><i class="${SEG[i]}"></i>${l[0].toUpperCase() + l.slice(1)}</span>`).join("")}</span></div>
    <section class="m rise" style="grid-area:kpis;--i:0"><div class="kpis inline">${K.map(([l, v, i, tone, note]) => `<div class="kpi"><span class="tile t-${tone}">${ic(i)}</span><span class="kl">${l}</span><span class="kv"><b class="num">${v}</b></span><span class="kn">${note ? `<span class="muted">${note}</span>` : ""}</span></div>`).join("")}</div></section>
    <section class="m rise" style="grid-area:pipe;--i:1"><div class="card fill"><div class="mh"><h3>Pipeline by need</h3><span class="cntb">${ns.length}</span><span class="muted">${esc(label)}</span></div><div class="ptb"><div class="ptr th"><span>Need</span><span>members</span><span>Pipeline</span><span class="r">New</span><span class="r">${esc(KW.stage(3))}</span><span class="r">${esc(KW.short(4))}</span><span>Closes</span></div>${ns.map((c, i) => `<a class="ptr hov" data-go="people"><span class="cn"><span class="tile letter sm t-${TONES[i % 3]}">${esc(c.client[0])}</span><span class="t"><b>${esc(c.need)}</b><small>${esc(c.client)}${sc === "all" ? " · " + esc(c.team) : ""}</small></span></span><span>${bfaces(c.own)}</span>${sbar5(c)}<span class="num r ${c.new ? "hotn" : ""}">${c.new}</span><span class="num r">${c.replied}</span><span class="num r">${c.interview}</span><span class="muted">${esc(c.closes || "No date")}</span></a>`).join("")}</div></div></section>
    <section class="m rise" style="grid-area:member;--i:2"><div class="card fill"><div class="mh"><h3>By member</h3><span class="cntb">${bd.length}</span><span class="muted">Interviews this week, target 5</span></div><div class="list">${bd.map(b => `<div class="li hov" data-act="soon">${bav(b, 30)}<span class="t"><b>${esc(b.n)}${b.me ? " (you)" : ""}</b><small>${(b.ind || []).map(esc).join(" · ")}</small></span>${b.rev ? pill(b.rev + " to review", "info") : ""}${b.rep ? pill(b.rep + " repl" + (b.rep > 1 ? "ies" : "y"), "warn") : ""}${stepsN(b.int ?? 0)}</div>`).join("")}</div></div></section>
    <section class="m rise" style="grid-area:dec;--i:3"><div class="card fill"><div class="mh"><h3>To decide together</h3><span class="cntb">${dec.length}</span><span class="muted">${esc(DN().title)} · ${esc(DN().client)}</span></div><div class="list">${dec.map(([p, q, b]) => `<div class="li hov" data-peek="${idx(p)}">${av(p, 30)}<span class="t"><b>${esc(p.short)}</b><small>${esc(p.current)}</small></span>${pill(stage(p), STG[stage(p)][0], STG[stage(p)][1])}<span class="dq">${esc(q)}</span>${bfaces(own0)}<span class="acts"><button class="btn sm pri" data-act="soon">${b}</button><button class="btn sm" data-act="soon">Hold</button></span></div>`).join("")}</div></div></section>
    <section class="m rise" style="grid-area:teams;--i:4"><div class="card fill"><div class="mh"><h3>Across teams</h3><span class="muted">One candidate pool for all teams</span></div><div class="list">${T.teams.map((t, i) => `<div class="li hov ${t.mine ? "mine" : ""}" data-scope="all"><span class="tile letter sm t-${TONES[i % 3]}">${esc(t.n[0])}</span><span class="t"><b>${esc(t.n)}${t.mine ? " (yours)" : ""}</b><small>${esc(KW.role("lead"))} ${esc(t.p)} · ${t.members} members · ${t.needs} needs</small></span><span class="fb mini"><i style="--w:${Math.round((100 * t.int) / (t.members * 5))}%"></i></span><span class="tint"><b class="num">${t.int}</b><small>of ${t.members * 5}</small></span></div>`).join("")}</div></div></section>
  </div>`;
    }

    /* ---------- people: need strip, toolbar, table, board, split, record ---------- */
    function cell(
      /** @type {Person} */ p,
      /** @type {{ id: string; label: string; ic: string; min: number; fr: number; }} */ f
    ) {
      const m = match(p),
        s = stage(p);
      switch (f.id) {
        case "person":
          return `${av(p, A.dense ? 24 : 34)}<span class="pn"><b>${esc(p.short)}</b>${A.dense ? "" : `<small>${esc(!S.hidden.has("current") ? city(p) : p.current)}</small>`}</span><a class="li-in" href="${esc(p.linkedin)}" target="_blank" rel="noopener" data-tip="Open in ${APPSERVICE.search}">${ic("linkedin")}</a>${s === "To review" ? `<span class="newdot" data-tip="New"></span>` : ""}`;
        case "score":
          return A.scoreStyle === "bar"
            ? `<span class="sbar"><i style="--w:${p.score}%"></i></span><b class="num">${p.score}</b>`
            : `${ring(p, 30)}${pill(m[0], m[1], m[2])}`;
        case "criteria":
          return marks(p);
        case "current":
          return `<span class="txt">${esc(p.current)}</span>`;
        case "why":
          return `<span class="txt muted">${esc(p.reason)}</span>`;
        case "years":
          return `<span class="num">${p.years_total}</span><small class="muted">years</small>`;
        case "city":
          return `<span class="chip sm">${ic("map-pin")}${esc(city(p))}</span>`;
        case "languages":
          return (
            p.languages
              .slice(0, 2)
              .map(l => `<span class="chip sm">${esc(l.name)}</span>`)
              .join("") + (p.languages.length > 2 ? `<span class="chip sm more">+${p.languages.length - 2}</span>` : "")
          );
        case "check":
          return p.to_check.length
            ? p.to_check
                .slice(0, 1)
                .map(t => `<span class="chip sm warn">${esc(t)}</span>`)
                .join("") + (p.to_check.length > 1 ? `<span class="chip sm more">+${p.to_check.length - 1}</span>` : "")
            : `<span class="muted">Nothing</span>`;
        case "stage":
          return RULEDOUT.test(p.short)
            ? pill("Ruled out", "warn", "eye-off")
            : pill(KW.stageOf(s), STG[s][0], A.dense ? "" : STG[s][1]);
      }
      return "";
    }
    const racts = (/** @type {Person} */ p) => {
      const i = idx(p);
      return `<span class="racts">${stage(p) === "To review" ? `<button class="btn xs pri" data-keep="${i}">${ic("check")}Keep${kbd("Y")}</button><button class="btn xs" data-skip="${i}">Skip${kbd("N")}</button>` : p.skipped ? `<button class="btn xs" data-undo="${i}">${ic("undo-2")}Undo</button>` : ""}<button class="btn xs" data-peek="${i}">Open${kbd("↵")}</button></span>`;
    };
    function tableHTML() {
      const cs = cols(),
        rs = rowsNow();
      S.rows = rs;
      if (S.cur >= rs.length) S.cur = Math.max(0, rs.length - 1);
      const tpl = `40px ${cs.map(c => (c.fr ? `minmax(${c.min}px,${c.fr}fr)` : c.min + "px")).join(" ")} 84px`,
        minw = 124 + cs.reduce((s, c) => s + c.min, 0);
      const all = rs.length && rs.every(p => S.checked.has(idx(p)));
      const head = `<div class="tr th"><span class="c ck"><input type="checkbox" data-all ${all ? "checked" : ""}></span>${cs.map(c => `<span class="c h ${c.id === S.sort.f ? "sorted" : ""}" data-sort="${c.id}"${c.id === "criteria" ? ` data-tip="Left to right: ${esc(D.criteria.map(x => x.short).join(", "))}"` : ""}>${ic(c.ic)}${c.label}${c.id === S.sort.f ? ic(S.sort.d < 0 ? "arrow-down" : "arrow-up", "s") : ""}</span>`).join("")}</div>`;
      const row = (/** @type {Person} */ p, /** @type {number} */ n) => {
        const i = idx(p);
        return `<div class="tr ${n === S.cur ? "cur" : ""} ${S.checked.has(i) ? "sel" : ""} ${p.skipped ? "skipped" : ""}" data-row="${i}" data-n="${n}"><span class="c ck"><input type="checkbox" data-ck="${i}" ${S.checked.has(i) ? "checked" : ""}><em class="rn num">${n + 1}</em></span>${cs.map(c => `<span class="c f-${c.id}">${cell(p, c)}</span>`).join("")}${racts(p)}</div>`;
      };
      let body = "",
        /** @type {string | number | string[] | null} */ gk = null;
      rs.forEach((p, n) => {
        if (S.group) {
          const grp = FF[S.group],
            k = grp.get(p);
          if (k !== gk) {
            gk = k;
            const cnt = rs.filter(x => grp.get(x) === k).length;
            body += `<div class="tg">${ic("chevron-down")}${S.group === "stage" && typeof k === "string" ? pill(KW.stageOf(k), STG[k][0], STG[k][1]) : `<b>${esc(k)}</b>`}<span class="cnt">${cnt}</span></div>`;
          }
        }
        body += row(p, n);
      });
      const avg = rs.length ? Math.round(rs.reduce((s, p) => s + (p.score ?? 0), 0) / rs.length) : 0;
      return `<div class="table" style="--cols:${tpl};--minw:${minw}px">${head}${body || `<div class="empty">${ic("search")}No person matches. Remove a filter or clear the search.</div>`}</div>
    <div class="tfoot"><span><b class="num">${rs.length}</b> of ${P.length} people</span><span>Average match <b class="num">${avg}</b></span><span><b class="num">${rs.filter(p => p.kept).length}</b> kept or further</span><span class="sp"></span><span class="hints">${kbd("J")}${kbd("K")} move<i></i>${kbd("X")} select<i></i>${kbd("Y")} keep<i></i>${kbd("N")} skip<i></i>${kbd("↵")} open<i></i>${kbd("?")} all shortcuts</span></div>`;
    }
    function boardHTML() {
      const rs = rowsNow();
      S.rows = rs;
      return `<div class="board">${STAGES.slice(0, 5)
        .map(c => {
          const ps = rs.filter(p => stage(p) === c);
          return `<div class="bcol"><div class="bh">${pill(KW.stageOf(c), STG[c][0], STG[c][1])}<span class="cnt">${ps.length}</span><span class="sp"></span><button class="ib sm" data-act="soon">${ic("plus")}</button></div>${ps.map(p => `<article class="bcard hov ${rs.indexOf(p) === S.cur ? "cur" : ""}" data-row="${idx(p)}" data-n="${rs.indexOf(p)}"><header>${av(p, 32)}<span class="t"><b>${esc(p.short)}</b><small>${esc(city(p))}</small></span>${ring(p, 30)}</header><p>${esc(p.current)}</p><footer>${marks(p)}<a class="li-in" href="${esc(p.linkedin)}" target="_blank" rel="noopener">${ic("linkedin")}</a></footer></article>`).join("") || `<div class="bempty">No one here yet</div>`}</div>`;
        })
        .join("")}</div>`;
    }
    function splitHTML() {
      const rs = rowsNow();
      S.rows = rs;
      if (S.cur >= rs.length) S.cur = Math.max(0, rs.length - 1);
      return `<div class="split"><div class="slist">${rs.map((p, n) => `<div class="srow ${n === S.cur ? "cur" : ""}" data-n="${n}" data-srow="${idx(p)}">${av(p, 34)}<span class="t"><b>${esc(p.short)}</b><small>${esc(p.current)}</small></span><span class="sr"><b class="num">${p.score}</b>${stage(p) === "To review" ? `<span class="newdot"></span>` : `<small>${esc(KW.stageOf(stage(p)))}</small>`}</span></div>`).join("") || `<div class="empty">No person matches.</div>`}</div><div class="srec">${rs[S.cur] ? recordHTML(rs[S.cur], "split") : ""}</div></div>
    <div class="tfoot"><span><b class="num">${rs.length}</b> of ${P.length} people</span><span class="sp"></span><span class="hints">${kbd("J")}${kbd("K")} next and previous<i></i>${kbd("Y")} keep<i></i>${kbd("N")} skip<i></i>${kbd("Z")} undo<i></i>${kbd("mod J")} ask AI<i></i>${kbd("?")} all shortcuts</span></div>`;
    }
    function recordHTML(/** @type {Person} */ p, /** @type {string | undefined} */ mode) {
      const i = idx(p),
        m = match(p),
        s = stage(p),
        pos = p.positions.slice(0, 3),
        edu = p.education[0];
      return `<div class="rec">
    <header class="rh">${av(p, 48)}<div class="rt"><h2>${esc(p.short)}<a class="li-in" href="${esc(p.linkedin)}" target="_blank" rel="noopener" data-tip="Open in ${APPSERVICE.search}">${ic("linkedin")}</a></h2><p>${esc(p.current)}</p><div class="rmeta"><span>${ic("map-pin")}${esc(city(p))}</span><span>${ic("clock")}${p.years_total} years</span>${pill(KW.stageOf(s), STG[s][0], STG[s][1])}</div></div><div class="rscore">${ring(p, 50)}${pill(m[0], m[1], m[2])}</div>${mode === "peek" ? `<button class="ib" data-act="closepeek" data-tip="Close  Esc">${ic("x")}</button>` : ""}</header>
    <div class="rtabs">${["Match", "Experience", "Conversation", "Notes", "Activity"].map((t, k) => `<button class="${k === 0 ? "on" : ""}" data-act="${k ? "soon" : ""}">${t}</button>`).join("")}</div>
    <div class="rbody">
      <section><h4>Why we matched this person</h4><div class="whys">${D.criteria
        .map(c => {
          const e = p.evaluation.find(x => x.criterion === c.id),
            st = ST[e ? e.status : "not_stated"];
          return `<div class="why"><div class="wh"><b>${esc(c.short)}</b><em class="${c.kind}">${c.kind === "must" ? "Must-have" : "Nice-to-have"}</em><span class="sp"></span>${pill(st[0], st[1], st[2])}</div><p>${esc(e ? e.evidence : "")}</p></div>`;
        })
        .join("")}</div></section>
      ${p.to_check.length ? `<section><h4>Ask in the first message</h4><div class="chipsrow">${p.to_check.map(t => `<span class="chip warn">${ic("circle-help")}${esc(t)}</span>`).join("")}</div></section>` : ""}
      <section><h4>Experience</h4><div class="stats3"><div class="inset"><span>Total experience</span><b>${p.years_total} years</b></div><div class="inset"><span>Current role since</span><b>${pos[0] && pos[0].from ? pos[0].from : "Not stated"}</b></div><div class="inset"><span>Roles on the profile</span><b>${p.positions.length}</b></div></div>${pos.map(x => `<div class="pos"><span class="tile letter sm t-soft">${esc(String(x.company || "?")[0])}</span><div><b>${esc(x.title)}</b><small>${esc(x.company)}${x.from ? ` · ${x.from} to ${x.to}` : ""}</small></div></div>`).join("")}</section>
      ${edu ? `<section><h4>Education</h4><div class="pos"><span class="tile sm t-soft">${ic("graduation-cap")}</span><div><b>${esc(edu.degree || edu.field || "")}</b><small>${esc(edu.school || "")}${edu.to ? " · " + edu.to : ""}</small></div></div></section>` : ""}
    </div>
    <footer class="rf"><span class="hints">${kbd("J")}${kbd("K")} next and previous</span><span class="sp"></span>${s === "To review" ? `<button class="btn" data-skip="${i}">Skip${kbd("N")}</button><button class="btn pri" data-keep="${i}">${ic("check")}Keep${kbd("Y")}</button>` : p.skipped ? `<button class="btn" data-undo="${i}">${ic("undo-2")}Undo skip${kbd("Z")}</button>` : `<button class="btn pri" data-act="soon">${ic("send")}Contact</button>`}</footer></div>`;
    }
    function filtersPanel() {
      const sec = (/** @type {string} */ t, /** @type {string[]} */ fs) =>
        `<div class="fsec"><div class="fst">${t}${ic("chevron-up")}</div>${fs
          .map(
            k =>
              `<div class="fopt"><b>${ic(k === "stage" ? "circle-dot" : k === "city" ? "map-pin" : k === "lang" ? "languages" : "list-checks")}${esc(FF[k].label)}</b><div class="fvals">${FF[
                k
              ]
                .opts()
                .slice(0, 5)
                .map(v => {
                  const on = S.filters.some(f => f.f === k && f.v === v);
                  return `<button class="chip sm ${on ? "on" : ""}" data-qf="${k}|${OPS[FF[k].type][0]}|${esc(v)}">${esc(v)}</button>`;
                })
                .join("")}</div></div>`
          )
          .join("")}</div>`;
      return `<aside class="fpanel"><div class="fph"><b>Filters</b>${S.filters.length ? `<a class="lnk" data-act="clearf">Clear</a>` : ""}</div>${sec("STATUS", ["stage", "match"])}${sec("CRITERIA", ["c1", "c2"])}${sec("PROFILE", ["city", "lang"])}</aside>`;
    }
    function peopleHTML() {
      const vs = VIEWS();
      const cnt = (/** @type {{ fs: Filter[] }} */ v) => P.filter(p => v.fs.every(f => test(p, f))).length;
      const sortL = (FIELDS.find(f => f.id === S.sort.f) || {}).label || "Match";
      return `<div class="people pv-${A.table}">
    <div class="need rise" style="--i:0"><span class="tile letter t-ink">${esc(DN().client[0])}</span><div class="nt"><b>${esc(DN().title)}</b><small>${esc(DN().client)} · ${esc(DN().unit)} · received ${esc(DN().received)}</small></div><div class="crits">${D.criteria.map(c => `<span class="crit" data-tip="${esc(c.label)}"><em class="${c.kind}">${c.kind === "must" ? "Must" : "Nice"}</em>${esc(c.short)}</span>`).join("")}</div><div class="nr">${pill("Closes " + DN().deadline, "warn", "calendar")}${pill(DN().limit, "mute")}</div></div>
    <div class="tbar rise" style="--i:1"><div class="tabs">${vs.map(v => `<button class="tab ${S.tab === v.id ? "on" : ""}" data-tab="${v.id}">${esc(v.name)}<span class="cnt">${cnt(v)}</span></button>`).join("")}<button class="tab" data-ruledtab>${ic("eye-off")}Ruled out<span class="cnt">4</span></button><button class="tab add" data-act="saveview" data-tip="Save the current filters as a view">${ic("plus")}</button></div>
      <div class="tools"><div class="ufield" id="ufield">${ic("search")}<input id="q" placeholder="Search or filter: Kept, Brussels, Français…" value="${esc(S.q)}" autocomplete="off" spellcheck="false">${kbd("/")}<div class="sugg" id="sugg"></div></div>
        <button class="btn sm" data-pop="filter">${ic("list-filter")}<span class="lbl">Filter</span>${S.filters.length ? `<span class="cntb">${S.filters.length}</span>` : ""}${kbd("F")}</button>
        <button class="btn sm" data-pop="sort">${ic("arrow-up-down")}<span class="lbl">${esc(sortL)}</span></button>
        <button class="btn sm" data-pop="group">${ic("layers")}<span class="lbl">${S.group ? esc(FF[S.group].label) : "Group"}</span></button>
        <button class="btn sm" data-pop="fields">${ic("columns-3")}<span class="lbl">Fields</span></button>
        ${
          A.table === "split"
            ? ""
            : `<div class="seg">${[
                ["table", "table-2", "Table"],
                ["board", "square-kanban", "Board"]
              ]
                .map(
                  ([v, i, l]) =>
                    `<button class="${S.tview === v ? "on" : ""}" data-tview="${v}" data-tip="${l}">${ic(i)}</button>`
                )
                .join("")}</div>`
        }</div></div>
    ${S.filters.length ? `<div class="frow">${S.filters.map((f, i) => `${i ? `<em>and</em>` : ""}<span class="fchip">${esc(FF[f.f].label)} <em>${esc(f.op)}</em> <b>${esc(f.v)}</b><button data-rmf="${i}">${ic("x")}</button></span>`).join("")}<a class="lnk" data-act="clearf">Clear all</a><a class="lnk" data-act="saveview">${ic("bookmark")}Save as a view</a></div>` : ""}
    <div class="tzone rise" style="--i:2">${A.filtersPanel && S.tview === "table" ? filtersPanel() : ""}<div class="twrap" id="twrap">${zoneHTML()}</div></div>
    <div class="bulk ${S.checked.size ? "on" : ""}" id="bulk"><b>${S.checked.size} selected</b><span class="vsep"></span><button class="btn xs pri" data-bulk="keep">${ic("check")}Keep</button><button class="btn xs" data-bulk="skip">Skip</button><button class="btn xs" data-act="soon">${ic("send")}Contact</button><button class="ib sm" data-bulk="clear">${ic("x")}</button></div>
  </div>`;
    }
    const zoneHTML = () => (A.table === "split" ? splitHTML() : S.tview === "board" ? boardHTML() : tableHTML());

    /* ---------- names in a sentence ---------- */
    const names = (/** @type {Person[]} */ ps) =>
      ps
        .map(p => p.short)
        .join(", ")
        .replace(/, ([^,]*)$/, " and $1");

    /* ---------- command palette, shortcuts sheet, popovers, toast ---------- */
    /* the side bar's collapse (its button and the key [): the choice is kept for the person (ui/shell.js APPSIDEBAR) */
    const sbCollapse = () => {
      const on = must(document, "#app", HTMLElement).classList.toggle("collapsed");
      if (APPSIDEBAR) APPSIDEBAR.keepCollapsed(on);
    };
    const soon = () => toast(FULL ? "Not drawn yet in this design" : "This screen comes in the next round");
    /** @param {string} g @param {string} l @param {string | null} i @param {string} k @param {() => void} run @param {Person} [p] @returns {CmdRow} */
    const cmd = (g, l, i, k, run, p) => (p ? [g, l, i, k, run, p] : [g, l, i, k, run]);
    /** @returns {CmdRow[]} */
    const CMDS = () => [
      ["Go to", "Home", "house", "G H", () => go("home")],
      ["Go to", "People", "users", "G P", () => go("people")],
      ...(A.dash ? [cmd("Go to", "Dashboard", "layout-dashboard", "G D", () => go("dash"))] : []),
      ...(FULL
        ? NAV.flatMap(g => g.items)
            .filter(i => !["home", "people", "dash"].includes(i[0]))
            .map(i => cmd("Go to", i[1], i[2], i[3] || "", () => go(i[0])))
        : []),
      ["Do", "New need", "plus", "C", () => (FULL ? go("need") : toast("New need: drawn in the next round"))],
      ["Do", "Calibrate the ranking", "sliders-horizontal", "", soon],
      ["Do", "Save this search as a campaign", "radar", "", soon],
      ["Do", "Contact the kept people", "send", "", soon],
      [
        "Table",
        "Show only the people to review",
        "list-filter",
        "",
        () => {
          S.tab = "review";
          go("people");
        }
      ],
      [
        "Table",
        "Group by status",
        "layers",
        "",
        () => {
          S.group = "stage";
          S.tview = "table";
          go("people");
        }
      ],
      [
        "Table",
        "Show the board",
        "square-kanban",
        "",
        () => {
          S.tview = "board";
          go("people");
        }
      ],
      [
        "Table",
        "Show the table",
        "table-2",
        "",
        () => {
          S.tview = "table";
          go("people");
        }
      ],
      ["Help", "Keyboard shortcuts", "keyboard", "?", () => toggleHelp(true)],
      ...P.map(p =>
        cmd(
          "People",
          p.short,
          null,
          "",
          () => {
            go("people");
            openPeek(idx(p));
          },
          p
        )
      )
    ];
    let cmdI = 0,
      /** @type {CmdRow[]} */ cmdL = [];
    function cmdList(/** @type {string} */ q) {
      q = (q || "").toLowerCase();
      cmdL = CMDS()
        .filter(c => !q || (c[1] + " " + c[0] + " " + (c[5] ? c[5].current : "")).toLowerCase().includes(q))
        .slice(0, q ? 12 : 13);
      cmdI = Math.min(cmdI, Math.max(0, cmdL.length - 1));
      let g = "";
      must(document, "#cl", HTMLElement).innerHTML =
        cmdL
          .map(
            (c, i) =>
              `${c[0] !== g ? `<div class="cg">${(g = c[0])}</div>` : ""}<div class="co ${i === cmdI ? "on" : ""}" data-ci="${i}">${c[5] ? av(c[5], 22) : `<span class="tile sm t-soft">${ic(c[2] ?? "")}</span>`}<span>${esc(c[1])}</span>${c[5] ? `<small class="muted">${esc(c[5].current)}</small>` : ""}<span class="sp"></span>${c[3] ? kbd(c[3]) : ""}</div>`
          )
          .join("") || `<div class="empty">Nothing matches.</div>`;
      icons();
    }
    /** @type {[string, string]} */
    const GDASH = ["G D", "Go to Dashboard"];
    /** @type {[string, [string, string][]][]} */
    const SHORT = [
      [
        "Everywhere",
        [
          ["mod K", "Search and commands"],
          ["G H", "Go to Home"],
          ["G P", "Go to People"],
          ...(A.dash ? [GDASH] : []),
          ["C", "New need"],
          ["[", "Collapse the menu"],
          ["?", "This list"],
          ["Esc", "Close what is open"]
        ]
      ],
      [
        "In the table",
        [
          ["J K", "Next and previous person"],
          ["↵", "Open the person"],
          ["Y", "Keep"],
          ["N", "Skip"],
          ["Z", "Undo"],
          ["X", "Select"],
          ["/", "Search or filter"],
          ["F", "Add a filter"]
        ]
      ]
    ];
    const overlays =
      () => `<div class="ov" id="cmd"><div class="cmd"><div class="ci">${ic("search")}<input id="cmdq" placeholder="Search people, or type a command…" autocomplete="off" spellcheck="false">${kbd("Esc")}</div><div class="cl" id="cl"></div><div class="cf"><span>${kbd("↑")}${kbd("↓")} move</span><span>${kbd("↵")} run</span><span class="sp"></span><span>${kbd("mod K")} open anywhere</span></div></div></div>
  <div class="ov" id="help"><div class="sheet"><div class="sh"><b>${ic("keyboard")}Keyboard shortcuts</b><button class="ib" data-act="help">${ic("x")}</button></div><div class="sg">${SHORT.map(([t, l]) => `<div><h5>${t}</h5>${l.map(([k, d]) => `<div class="sr"><span>${d}</span>${kbd(k)}</div>`).join("")}</div>`).join("")}</div></div></div>
  <div class="pop" id="pop"></div><div class="toast" id="toast"></div>`;
    let /** @type {ReturnType<typeof setTimeout> | undefined} */ toastT;
    /** @param {string} t @param {unknown} [undo] */
    function toast(t, undo) {
      const el = must(document, "#toast", HTMLElement);
      el.innerHTML = `<span>${esc(t)}</span>${undo ? `<button data-act="undo">Undo${kbd("Z")}</button>` : ""}`;
      el.classList.add("on");
      clearTimeout(toastT);
      toastT = setTimeout(() => el.classList.remove("on"), 2600);
    }
    function pop(/** @type {Element} */ anchor, /** @type {string} */ html) {
      const el = must(document, "#pop", HTMLElement),
        r = anchor.getBoundingClientRect();
      el.innerHTML = html;
      el.classList.add("on");
      icons();
      const w = el.offsetWidth;
      el.style.top = r.bottom + 6 + "px";
      el.style.left = Math.max(8, Math.min(r.left, innerWidth - w - 8)) + "px";
    }
    /* The upward placement (the account menu of the person chip): ABOVE the anchor, left edges aligned, 6 px between, as wide as the anchor
   with a minimum of 220 px, never outside the window. The width rides on the content's own box, so pop() above is left as it was. */
    /** @param {Element} anchor @param {string} html @param {string} [k] */
    function popUp(anchor, html, k) {
      const el = must(document, "#pop", HTMLElement),
        r = anchor.getBoundingClientRect(),
        W = Math.min(Math.max(220, Math.round(r.width)), innerWidth - 16);
      el.dataset.k = k || "";
      el.innerHTML = `<div class="pop-up" style="width:${W - 14}px">${html}</div>`;
      el.classList.add("on");
      icons();
      popUpAt(anchor);
    }
    /* placed again after its content changed: the bottom edge stays 6 px above the anchor, the menu grows upward */
    function popUpAt(/** @type {Element} */ anchor) {
      const el = must(document, "#pop", HTMLElement),
        r = anchor.getBoundingClientRect(),
        w = el.offsetWidth,
        h = el.offsetHeight;
      el.style.left = Math.max(8, Math.min(r.left, innerWidth - w - 8)) + "px";
      el.style.top = Math.max(8, Math.min(r.top - 6 - h, innerHeight - h - 8)) + "px";
    }
    const closePop = () => must(document, "#pop", HTMLElement).classList.remove("on");
    function popFor(/** @type {string} */ kind, /** @type {Element} */ anchor) {
      if (kind === "sort")
        return pop(
          anchor,
          `<div class="pt">Sort by</div>${cols()
            .map(
              c =>
                `<div class="po" data-sortp="${c.id}">${ic(c.ic)}${c.label}<span class="sp"></span>${c.id === S.sort.f ? ic(S.sort.d < 0 ? "arrow-down" : "arrow-up") : ""}</div>`
            )
            .join("")}`
        );
      if (kind === "group")
        return pop(
          anchor,
          `<div class="pt">Group by</div>${[
            [null, "None"],
            ["stage", "Status"],
            ["match", "Match"],
            ["city", "Location"]
          ]
            .map(
              ([k, l]) =>
                `<div class="po" data-groupp="${k || ""}">${ic(k ? "layers" : "minus")}${l}<span class="sp"></span>${S.group === k ? ic("check") : ""}</div>`
            )
            .join("")}`
        );
      if (kind === "fields")
        return pop(
          anchor,
          `<div class="pt">Fields</div>${FIELDS.map(c => `<label class="po"><input type="checkbox" data-fieldp="${c.id}" ${S.hidden.has(c.id) ? "" : "checked"} ${c.id === "person" ? "disabled" : ""}>${c.label}</label>`).join("")}`
        );
      const fk = Object.keys(FF);
      pop(
        anchor,
        `<div class="pt">Add a filter</div><div class="fb3"><select id="ff">${fk.map(k => `<option value="${k}">${esc(FF[k].label)}</option>`).join("")}</select><select id="fo"></select><select id="fv"></select></div><div class="pfoot"><button class="btn sm" data-act="mustmet">${ic("list-checks")}Both must-haves met</button><span class="sp"></span><button class="btn sm pri" data-act="addf">Add filter${kbd("↵")}</button></div>`
      );
      syncFilterSelects();
    }
    function syncFilterSelects() {
      const k = must(document, "#ff", HTMLSelectElement).value,
        f = FF[k];
      must(document, "#fo", HTMLElement).innerHTML = OPS[f.type].map(o => `<option>${o}</option>`).join("");
      must(document, "#fv", HTMLElement).innerHTML = f
        .opts()
        .map(o => `<option>${esc(o)}</option>`)
        .join("");
    }
    function suggest() {
      const q = S.q.trim().toLowerCase(),
        el = $("#sugg");
      if (!el) return;
      if (!q) {
        el.classList.remove("on");
        return;
      }
      const /** @type {((string | number)[])[]} */ out = [];
      Object.keys(FF).forEach(k => {
        const f = FF[k];
        if (f.type === "num") return;
        f.opts().forEach(v => {
          if (String(v).toLowerCase().includes(q) && out.length < 5) out.push([k, OPS[f.type][0], v]);
        });
      });
      el.innerHTML =
        out
          .map(
            ([k, o, v], i) =>
              `<div class="po ${i ? "" : "first"}" data-qf="${k}|${o}|${esc(v)}">${ic("list-filter")}<span>${esc(FF[k].label)} <em>${o}</em> <b>${esc(v)}</b></span><span class="sp"></span>${i ? "" : kbd("↵")}</div>`
          )
          .join("") + `<div class="po dim">${ic("search")}<span>Text contains “${esc(S.q)}”</span></div>`;
      el.classList.add("on");
      icons();
    }

    /* ---------- draw ---------- */
    const icons = () => window.lucide && window.lucide.createIcons({ attrs: { "stroke-width": 1.75 } });
    /* A window, side panel or menu that is already open stays still on a redraw: only what changed inside fades in. */
    const OPENERS = ".o01ov,.o01sheet,.o01pn,.o01menu,[data-opens]";
    const openSig = (/** @type {Element} */ el) =>
      el.tagName +
      "|" +
      String(el.className)
        .replace(/\s*\bo01-(keep|swap)\b/g, "")
        .trim();
    const openHtml = (/** @type {Element} */ el) => el.outerHTML.replace(/\s*\bo01-(keep|swap)\b/g, "");
    function swapMark(/** @type {Element} */ o, /** @type {Element} */ n, /** @type {number} */ d) {
      if (openHtml(o) === openHtml(n)) return;
      const oc = o.children,
        nc = n.children;
      if (d >= 4 || !nc.length || oc.length !== nc.length) {
        if (d > 0) n.classList.add("o01-swap");
        return;
      }
      for (let i = 0; i < nc.length; i++) swapMark(oc[i], nc[i], d + 1);
    }
    function drawView() {
      document.body.dataset.cur = S.view;
      if (A.hero) document.body.dataset.hero = "1";
      const sc = SC[S.view];
      const v = must(document, "#view", HTMLElement);
      const was = new Map(),
        seen = new Set(),
        wasView = v.dataset.cur + "|" + v.dataset.arg,
        nowView = S.view + "|" + (S.arg ? S.arg.toString() : "");
      if (wasView === nowView) {
        v.querySelectorAll(OPENERS).forEach(el => was.set(openSig(el), el));
        v.querySelectorAll("*").forEach(el => seen.add(openSig(el)));
      }
      v.dataset.cur = S.view;
      v.dataset.arg = S.arg ? S.arg.toString() : "";
      v.className = "view" + (fresh ? " fresh" : "");
      v.innerHTML = sc
        ? `<div class="scr v-${S.view}" data-st="${esc(S.state)}">${sc.html(K, S.state)}</div>`
        : S.view === "people"
          ? peopleHTML()
          : S.view === "dash"
            ? dashHTML()
            : homeHTML();
      must(document, "#top", HTMLElement).innerHTML = topHTML();
      $$(".ni:not(.nneed)").forEach(n => n.classList.toggle("on", n.dataset.go === navOn()));
      /** @type {[Element, Element][]} */
      const kept = [];
      if (was.size)
        v.querySelectorAll(OPENERS).forEach(el => {
          const o = was.get(openSig(el));
          if (o) {
            el.classList.add("o01-keep");
            kept.push([o, el]);
          }
        });
      drawPeek();
      icons();
      if (sc && sc.mount && v.firstElementChild instanceof HTMLElement) sc.mount(v.firstElementChild, K, S.state);
      /* the same screen drawn again: a part that was already there does not play its entry motion a second time */
      if (seen.size && v.getAnimations) {
        try {
          v.getAnimations({ subtree: true }).forEach(a => {
            const eff = a.effect instanceof KeyframeEffect ? a.effect : null,
              el = eff && eff.target,
              t = eff && eff.getComputedTiming && eff.getComputedTiming();
            if (!el || !(a instanceof CSSAnimation) || eff?.pseudoElement || !t || t.iterations === Infinity) return;
            if (seen.has(openSig(el))) el.classList.add("o01-keep");
          });
        } catch (e) {
          /* older browser: the entry motion plays */
        }
      }
      kept.forEach(([o, el]) => {
        if (el.isConnected && !el.querySelector(OPENERS)) swapMark(o, el, 0);
      });
      if (fresh) {
        fresh = false;
        setTimeout(() => v.classList.remove("fresh"), 900);
      }
    }
    function drawZone() {
      const z = $("#twrap");
      if (!z) return drawView();
      z.innerHTML = zoneHTML();
      const b = $("#bulk");
      if (b) {
        b.classList.toggle("on", S.checked.size > 0);
        must(b, "b", HTMLElement).textContent = S.checked.size + " selected";
      }
      icons();
      const c = $(".tr.cur,.srow.cur,.bcard.cur");
      if (c && c.scrollIntoView) c.scrollIntoView({ block: "nearest" });
    }
    function drawPeek() {
      const el = $("#peek");
      if (!el) return;
      const open = (S.peek != null && A.table !== "split") || (S.peek != null && S.view !== "people");
      el.classList.toggle("open", !!open);
      if (open && S.peek != null) {
        el.innerHTML = recordHTML(P[S.peek], "peek");
        icons();
      }
    }
    /** @param {string} v @param {string | null} [tab] @param {string} [arg] @param {boolean} [back] */
    function go(v, tab, arg, back) {
      const moved = S.view !== v,
        builtin = v === "home" || v === "people" || (v === "dash" && A.dash && !RT.dash),
        tail =
          (arg ? "&" + arg : "") +
          (CHROME ? "" : "&chrome=0") +
          (qs.get("nostore") === "1" ? "&nostore=1" : "") +
          (qs.get("nopdl") === "1" ? "&nopdl=1" : "") +
          (/^[a-z0-9-]{1,20}$/.test(qs.get("store") || "")
            ? "&store=" + qs.get("store")
            : ""); /* a test copy of the saved state stays in the address on every move between screens */
      if (!SC[v] && !builtin) {
        if (RT[v]) {
          location.href = ROOT + RT[v] + "?view=" + v + tail;
          return;
        }
        return soon();
      }
      if (tab) {
        S.tab = tab;
        S.cur = 0;
      }
      if (S.view !== v) {
        fresh = true;
        S.peek = null;
        S.state = SC[v] ? (SC[v].states || [[""]])[0][0] : "";
      }
      S.view = v;
      S.arg = new URLSearchParams(arg || "");
      /* a move to another screen adds a step to the browser history, so Back returns to the screen before; the same screen replaces its own step */
      if (!back) history[moved ? "pushState" : "replaceState"](null, "", location.pathname + "?view=" + v + tail);
      closePop();
      drawView();
    }
    /* Back and Forward of the browser: draw the screen the address names, without adding a step */
    window.addEventListener("popstate", () => {
      const q = new URLSearchParams(location.search),
        v = q.get("view");
      if (!v || (!SC[v] && !["home", "people", "dash"].includes(v))) return;
      const st = q.get("state"),
        rest = new URLSearchParams(q);
      ["view", "chrome", "nostore", "nopdl", "store", "state"].forEach(k => rest.delete(k));
      go(v, null, rest.toString(), true);
      if (st && SC[v] && (SC[v].states || []).some(x => x[0] === st)) {
        S.state = st;
        drawView();
      }
    });
    /** @param {boolean} [on] */
    function toggleCmd(on) {
      S.cmd = on == null ? !S.cmd : on;
      must(document, "#cmd", HTMLElement).classList.toggle("open", S.cmd);
      if (S.cmd) {
        cmdI = 0;
        const cq = must(document, "#cmdq", HTMLInputElement);
        cq.value = "";
        cmdList("");
        cq.focus();
      }
    }
    /** @param {boolean} [on] */
    function toggleHelp(on) {
      S.help = on == null ? !S.help : on;
      must(document, "#help", HTMLElement).classList.toggle("open", S.help);
      icons();
    }
    function openPeek(/** @type {number} */ i) {
      S.peek = i;
      if (A.table === "split" && S.view === "people") {
        const n = S.rows.indexOf(P[i]);
        if (n >= 0) S.cur = n;
        drawZone();
      } else drawPeek();
    }
    function redraw() {
      if (S.view === "people") {
        drawZone();
        must(document, "#top", HTMLElement).innerHTML = topHTML();
        $$(".tab").forEach(t => {
          const v = VIEWS().find(x => x.id === t.dataset.tab);
          if (v) must(t, ".cnt", HTMLElement).textContent = String(P.filter(p => v.fs.every(f => test(p, f))).length);
        });
      } else drawView();
      drawPeek();
      icons();
    }
    function keep(/** @type {number} */ i) {
      const p = P[i];
      if (!p || p.kept || p.skipped) return;
      p.kept = true;
      p.stage = KW.KEY.sourced;
      last = { i, a: "keep" };
      toast(`${p.short} kept`, true);
      redraw();
    }
    function skip(/** @type {number} */ i) {
      const p = P[i];
      if (!p || p.kept || p.skipped) return;
      p.skipped = true;
      last = { i, a: "skip" };
      toast(`${p.short} skipped`, true);
      redraw();
    }
    function undo() {
      if (!last) return;
      const p = P[last.i];
      if (last.a === "keep") {
        p.kept = false;
        p.stage = null;
      } else p.skipped = false;
      toast(`Undone for ${p.short}`);
      last = null;
      redraw();
    }
    function move(/** @type {number} */ d) {
      if (S.view !== "people" || !S.rows.length) return;
      S.cur = Math.max(0, Math.min(S.rows.length - 1, S.cur + d));
      if (S.peek != null && A.table !== "split") S.peek = idx(S.rows[S.cur]);
      drawZone();
      drawPeek();
    }
    function addFilter(/** @type {Filter} */ f) {
      if (!S.filters.some(x => x.f === f.f && x.op === f.op && String(x.v) === String(f.v))) S.filters.push(f);
      S.q = "";
      S.cur = 0;
      if (S.view !== "people") return go("people");
      drawView();
    }

    /* ---------- events ---------- */
    document.addEventListener("click", e => {
      const cl = (/** @type {string} */ s) => near(e, s);
      if (cl(".li-in")) return;
      /** @type {HTMLElement | null} */
      let el;
      if ((el = cl("[data-ruledtab]"))) {
        go("people-x");
        S.state = "ruledout";
        return drawView();
      }
      if ((el = cl("[data-setstate]"))) {
        S.state = el.dataset.setstate ?? "";
        history.replaceState(
          null,
          "",
          location.pathname + "?view=" + S.view + "&state=" + S.state + (CHROME ? "" : "&chrome=0")
        );
        return drawView();
      }
      if ((el = cl("[data-keep]"))) {
        e.stopPropagation();
        return keep(Number(el.dataset.keep));
      }
      if ((el = cl("[data-skip]"))) return skip(Number(el.dataset.skip));
      if ((el = cl("[data-undo]"))) {
        last = { i: Number(el.dataset.undo), a: "skip" };
        return undo();
      }
      if ((el = cl("[data-ck]"))) {
        const i = Number(el.dataset.ck);
        S.checked.has(i) ? S.checked.delete(i) : S.checked.add(i);
        return drawZone();
      }
      if (cl("[data-all]")) {
        const all = S.rows.every(p => S.checked.has(idx(p)));
        S.rows.forEach(p => (all ? S.checked.delete(idx(p)) : S.checked.add(idx(p))));
        return drawZone();
      }
      if ((el = cl("[data-bulk]"))) {
        const a = el.dataset.bulk;
        [...S.checked].forEach(i => {
          const p = P[i];
          if (a === "keep" && !p.kept && !p.skipped) {
            p.kept = true;
            p.stage = KW.KEY.sourced;
          }
          if (a === "skip" && !p.kept) p.skipped = true;
        });
        if (a !== "clear") toast(`${S.checked.size} people updated`);
        S.checked.clear();
        return redraw();
      }
      if ((el = cl("[data-qf]"))) {
        const [f, op, v] = (el.dataset.qf ?? "").split("|");
        const at = S.filters.findIndex(x => x.f === f && String(x.v) === v);
        if (at >= 0 && cl(".fpanel")) {
          S.filters.splice(at, 1);
          return drawView();
        }
        return addFilter({ f, op, v: FF[f].type === "num" ? +v : v });
      }
      if ((el = cl("[data-rmf]"))) {
        S.filters.splice(Number(el.dataset.rmf), 1);
        return drawView();
      }
      if ((el = cl("[data-sort]"))) {
        const f = el.dataset.sort ?? "";
        S.sort = { f, d: S.sort.f === f ? -S.sort.d : f === "score" || f === "years" ? -1 : 1 };
        return drawZone();
      }
      if ((el = cl("[data-sortp]"))) {
        const f = el.dataset.sortp ?? "";
        S.sort = { f, d: S.sort.f === f ? -S.sort.d : -1 };
        closePop();
        return drawView();
      }
      if ((el = cl("[data-groupp]"))) {
        S.group = el.dataset.groupp || null;
        closePop();
        return drawView();
      }
      if ((el = cl("[data-fieldp]"))) {
        const f = el.dataset.fieldp ?? "";
        S.hidden.has(f) ? S.hidden.delete(f) : S.hidden.add(f);
        return drawZone();
      }
      if ((el = cl("[data-pop]"))) {
        e.stopPropagation();
        const pp = must(document, "#pop", HTMLElement);
        return pp.classList.contains("on") && pp.dataset.k === el.dataset.pop
          ? closePop()
          : ((pp.dataset.k = el.dataset.pop), popFor(el.dataset.pop ?? "", el));
      }
      if ((el = cl("[data-tview]"))) {
        S.tview = el.dataset.tview ?? "";
        return drawView();
      }
      if ((el = cl("[data-ci]"))) {
        const c = cmdL[Number(el.dataset.ci)];
        toggleCmd(false);
        return c && c[4]();
      }
      if ((el = cl("[data-scope]"))) {
        S.scope = el.dataset.scope ?? "";
        return drawView();
      }
      if ((el = cl("[data-act]"))) {
        const a = el.dataset.act;
        if (a === "cmd") return toggleCmd(true);
        if (a === "help") return toggleHelp();
        if (a === "closepeek") {
          S.peek = null;
          return drawPeek();
        }
        if (a === "collapse") return sbCollapse();
        if (a === "undo") return undo();
        if (a === "new") return FULL ? go("need") : toast("New need: drawn in the next round");
        if (a === "clearf") {
          S.filters = [];
          return drawView();
        }
        if (a === "saveview") {
          const n = S.extraViews.length + 1;
          S.extraViews.push({
            id: "v" + n,
            name: "My view " + n,
            fs: [...(VIEWS().find(v => v.id === S.tab)?.fs ?? []), ...S.filters]
          });
          S.tab = "v" + n;
          S.filters = [];
          toast("View saved for your team");
          return drawView();
        }
        if (a === "addf") {
          const f = must(document, "#ff", HTMLSelectElement).value,
            fv = must(document, "#fv", HTMLSelectElement).value;
          closePop();
          return addFilter({
            f,
            op: must(document, "#fo", HTMLSelectElement).value,
            v: FF[f].type === "num" ? +fv : fv
          });
        }
        if (a === "mustmet") {
          closePop();
          S.filters.push({ f: "c1", op: "is", v: "Met" }, { f: "c2", op: "is", v: "Met" });
          return drawView();
        }
        if (a === "soon") return soon();
        if (!a) return;
      }
      if ((el = cl("[data-tab]")) && !cl("[data-go]") && !cl(".scr")) {
        S.tab = el.dataset.tab ?? "";
        S.cur = 0;
        return drawView();
      }
      if ((el = cl("[data-peek]"))) return openPeek(Number(el.dataset.peek));
      if ((el = cl("[data-srow]"))) {
        S.cur = Number(el.dataset.n);
        return drawZone();
      }
      if ((el = cl("[data-row]"))) {
        S.cur = Number(el.dataset.n);
        if (cl("input")) return;
        drawZone();
        return openPeek(Number(el.dataset.row));
      }
      if ((el = cl("[data-go]"))) return go(el.dataset.go ?? "", el.dataset.tab, el.dataset.arg);
      if (!cl("#pop")) closePop();
      if (hit(e, "#cmd")) toggleCmd(false);
      if (hit(e, "#help")) toggleHelp(false);
    });
    document.addEventListener("change", e => {
      if (hit(e, "#ff")) syncFilterSelects();
    });
    document.addEventListener("input", e => {
      const q = field(e, "#q");
      if (q) {
        S.q = q.value;
        S.cur = 0;
        drawZone();
        suggest();
      }
      const cq = field(e, "#cmdq");
      if (cq) {
        cmdI = 0;
        cmdList(cq.value);
      }
    });
    let seq = "",
      /** @type {ReturnType<typeof setTimeout> | undefined} */ seqT;
    document.addEventListener("keydown", e => {
      const tg = e.target instanceof HTMLElement ? e.target : null,
        typing = /INPUT|TEXTAREA|SELECT/.test(tg?.tagName ?? "") || !!tg?.isContentEditable,
        o01 = String(S.view).startsWith("o01-"),
        mod = e.metaKey || e.ctrlKey,
        k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
      if (mod && k === "k") {
        e.preventDefault();
        return toggleCmd();
      }
      if (k === "Escape") {
        if (S.cmd) return toggleCmd(false);
        if (S.help) return toggleHelp(false);
        if (must(document, "#pop", HTMLElement).classList.contains("on")) return closePop();
        if (typing) return tg?.blur();
        if (S.peek != null) {
          S.peek = null;
          return drawPeek();
        }
        if (S.checked.size) {
          S.checked.clear();
          return drawZone();
        }
        return;
      }
      if (S.cmd) {
        if (k === "ArrowDown" || k === "ArrowUp") {
          e.preventDefault();
          cmdI = Math.max(0, Math.min(cmdL.length - 1, cmdI + (k === "ArrowDown" ? 1 : -1)));
          cmdList(must(document, "#cmdq", HTMLInputElement).value);
          const on = $(".co.on");
          on && on.scrollIntoView({ block: "nearest" });
        }
        if (k === "Enter") {
          const c = cmdL[cmdI];
          toggleCmd(false);
          c && c[4]();
        }
        return;
      }
      if (typing) {
        if (hit(e, "#q") && k === "Enter") {
          const f = $("#sugg .po.first");
          if (f) f.click();
        }
        return;
      }
      if (mod || e.altKey) return;
      if (seq === "g") {
        seq = "";
        /** @type {{ [key: string]: string }} */
        const gm = o01
          ? {
              h: "o01-dash",
              d: "o01-dash",
              p: "o01-people",
              n: "o01-need",
              i: "o01-inbox",
              s: "o01-sequences",
              t: "o01-team"
            }
          : { h: "home", p: "people", d: "dash", n: "needs", c: "campaigns", o: "outreach", i: "inbox", l: "pipeline" };
        if (gm[k]) return go(gm[k]);
        return;
      }
      const sv = SC[S.view];
      if (sv && sv.key && sv.key(k, e, K) === true) return;
      const cur = S.rows[S.cur];
      switch (k) {
        case "g":
          seq = "g";
          clearTimeout(seqT);
          seqT = setTimeout(() => (seq = ""), 900);
          break;
        case "/":
          e.preventDefault();
          if (o01) {
            if (S.view !== "o01-people") go("o01-people");
            break;
          }
          if (S.view !== "people") go("people");
          one(document, "#q")?.focus();
          break;
        case "?":
          toggleHelp();
          break;
        case "c":
          if (o01) {
            go("o01-newneed");
            break;
          }
          FULL ? go("need") : toast("New need: drawn in the next round");
          break;
        case "[":
          sbCollapse();
          break;
        case "j":
        case "ArrowDown":
          e.preventDefault();
          move(1);
          break;
        case "k":
        case "ArrowUp":
          e.preventDefault();
          move(-1);
          break;
        case "Enter":
          if (S.view === "people" && cur) openPeek(idx(cur));
          break;
        case "y":
          if (S.view === "people" && cur) keep(idx(cur));
          break;
        case "n":
          if (o01) {
            go("o01-newneed");
            break;
          }
          if (S.view === "people" && cur) skip(idx(cur));
          break; /* app: N = New need on every screen without its own N */
        case "z":
          undo();
          break;
        case "x":
          if (S.view === "people" && cur) {
            const i = idx(cur);
            S.checked.has(i) ? S.checked.delete(i) : S.checked.add(i);
            drawZone();
          }
          break;
        case "f":
          if (S.view === "people") {
            const b = $('[data-pop="filter"]');
            b && ((must(document, "#pop", HTMLElement).dataset.k = "filter"), popFor("filter", b));
          }
          break;
      }
    });

    /* ---------- the kit handed to each screen (SCREENS[id].html(K, state), .mount(root, K, state)) ---------- */
    const K = (APP = {
      D,
      P,
      H,
      A,
      T,
      S,
      ROOT,
      FULL,
      $,
      $$,
      esc,
      ic,
      kbd,
      av,
      faces,
      pill,
      ring,
      marks,
      city,
      img,
      first,
      idx,
      names,
      stage,
      STG,
      STAGES,
      ST,
      ev,
      match,
      nw,
      NEEDS,
      sbar5,
      stepsN,
      bav,
      bfaces,
      flow,
      toast,
      pop,
      popUp,
      popUpAt,
      closePop,
      go,
      soon,
      icons,
      toggleCmd,
      openPeek,
      recordHTML,
      peopleHTML,
      homeHTML,
      dashHTML,
      arg: n => S.arg.get(n),
      state: () => S.state,
      setState: s => {
        S.state = s;
        drawView();
      },
      redraw: () => drawView()
    });

    /* ---------- boot ---------- */
    document.body.dataset.chrome = CHROME ? "1" : "0";
    const app = must(document, "#app", HTMLElement);
    app.className = `app nav-${A.nav} table-${A.table}`;
    app.innerHTML =
      navHTML() +
      `<div class="main"><div class="top" id="top"></div><div class="view" id="view"></div><div class="peek" id="peek"></div></div>` +
      overlays() +
      idb();
    drawView();
    if (qs.get("cmd") === "1") toggleCmd(true);
    if (qs.get("help") === "1") toggleHelp(true);
    if (qs.get("filter") === "1" && S.view === "people") {
      S.filters = [
        { f: "c1", op: "is", v: "Met" },
        { f: "lang", op: "includes", v: FF.lang.opts()[0] }
      ];
      S.group = "stage";
      drawView();
    }
  })();
}
