/* Moonshine version: the list of needs and one need.
   REAL: need 0, its four criteria, its ten people, their evidence lines. SAMPLE: weights, scores per criterion, confidence, sources, the other needs. */
/** @import { App, BoRef, Criterion, EvaluationStatus, Member, Need, Needs, Person, PersonMark, Screen, Search, SearchField } from "../../../src/screen-types.ts" */
/** @typedef {{ tab: string; scope: number; q: string; view: string }} NeedsUi the tab, scope, search and view of the list of needs */
/** @typedef {{
 *   tab: string; tabAuto: boolean; step: number | null; open: boolean; person: number | null; last: string; top: number; keep: boolean;
 *   toTable: boolean; quiet: boolean; stat: {}; own: { [place: number]: string }; mem: { [key: string]: PersonMark | undefined };
 *   doc?: { key: string; el: import("./need-doc.js").NedHost; real: boolean; wsig: string } | null;
 *   rq: { st: string; list: CopyLine[]; q: string; shown: CopyLine[]; why?: string; total?: number };
 *   rs?: { i: number; kind: string; reason: ReasonValue | null } | null;
 *   rsLine?: ReasonLine | null;
 *   scroll: { [tab: string]: number };
 *   cnt: { [needKey: string]: (string | null)[] };
 *   viewer?: boolean; vnotes?: boolean; nf?: string; hideSkipped?: boolean; filled?: string | null; tabNeed?: string; pnAt?: number | null;
 *   unf?: ReturnType<typeof setTimeout>; ncEl?: Element | null; seqm?: number | null;
 *   skipUndo?: { ids: number[]; at: number } | null; moved?: { ids: Set<number>; at: number; un: boolean } | null;
 *   uip?: { fold: boolean; cal: { [needKey: string]: boolean } };
 *   undo?: { v: Partial<Need>; had: string[] } | null;
 * }} NeedPage the state of the page of one need */
/** @typedef {{ good: string[]; weak: string[]; new: string[]; text: string }} ReasonValue why a person was kept or skipped (reason.js) */
/** @typedef {{ person: Person; reason: ReasonValue }} ReasonChoice one answer of the reason pop-up */
/** @import { AskResult } from "./reason.js" */
/** @typedef {import("./reason.js").LineApi} ReasonLine a reason line mounted in the panel */
/** @typedef {{ id?: string | number | null; t: string; c: string; team?: string; d: string; ad?: string; place?: string | null; rd?: string; on?: boolean; si?: number }} CopyLine one request of the CRM copy as the list shows it, or a sample request of the data file */
/** @typedef {{ id?: string; title?: string; client?: { name?: string } | null; team?: string; received?: string; answerDue?: string; place?: string }} CopyRequest one request as the CRM copy sends it */
/** @typedef {{ open?: boolean; limit?: number; offset?: number; sort?: string; dir?: string; q?: string; exclude?: (string | number | null | undefined)[] }} CopyBody what a question to the CRM copy sends */
import { field, hit, must, near, one, oneOf, qsa } from "./dom.js";
import { AppStore } from "./store.js";
import { APPBRAND, APPSERVICE, APPWORDS } from "./words.js";
import { O01CLOCK, O01LOGO, O01ME, O01NEEDSHUT, O01SNAME, O01X } from "./data.js";
import { O01FLOW } from "./flow.js";
import { O01CW, O01SEARCHFOR } from "./screen.js";
import { O01TABLE } from "./screen-table.js";
import { O01NEEDDOC } from "./need-doc.js";
import { O01REASON } from "./reason.js";
import { O01SRGO, O01SRTAKE } from "./screen-searches.js";
import { O01NSX } from "./screen-need-search.js";
import { O01TEAM } from "./screen-team.js";
import { O01FIG } from "./screen-dash.js";
import { O01NNREQTEXT } from "./screen-newneed.js";
import { APP } from "../_kit/app.js";
import { O01SIDEBAR } from "./shell.js";
import { shared } from "./shared.js";
import { saidOf } from "./verdicts.js";

/** @typedef {{ key: string | null; n: Need | undefined; list: Person[]; skipped: Person[]; pos: Map<Person, number>; lp: Map<Person, number>; out: boolean | null }} RankSet the people of the open need in the order the table shows */
/** @typedef {{ c: string; op: string; v: string | number | (string | number)[] }} TableFilter */
/** @typedef {{ f: TableFilter[]; sort: { f: string; d: number }[]; group: string | null; hide: string[]; q: string }} TableSnap what the people table shows */
/** @typedef {{ id: string; by: string; at: string; patch: Partial<TableSnap>; before: TableSnap }} TableStep one change of the table that Undo can take back */
/** @typedef {{
 *   get(): TableSnap & { by: string }; set(patch?: Partial<TableSnap> | null, by?: string): string; undo(id?: string): boolean; keep(id?: string): boolean;
 *   by(): string; steps(): { id: string; by: string; at: string; patch: Partial<TableSnap> }[]; rows(): number[];
 *   cols(): { id: string; l: string; t: string; opts?: (string | number)[] | null; must?: boolean }[];
 * }} NeedTable the table of the need page, read and changed in place for the assistant */
/** @typedef {{ id: string; label: string; short: string }} NeedOutcome */
/** @typedef {{ n: Need; state: string; closed: Need["closed"]; had: boolean }} NeedUndo what Undo puts back on a need closed or reopened */
/** @typedef {{
 *   key(n: Need): string; navigationKey(n: Need): string; count(n?: Partial<Need>): number; review(n?: Need): number; days(s: string | null | undefined): number | null;
 *   running(n: Need): boolean; open(k: number | string): boolean;
 * }} NeedPageApi what other screens ask of the need page */
/** @typedef {{ menu(anchor: Element, n: Need): void; ask(ns: Need[]): void; reopen(ns: Need[]): void; outcomes: NeedOutcome[] }} NeedClose */
/** @typedef {{ places: number[]; who: (string | null)[]; all: Person[]; people: Person[]; count: number; review: number; saved?: boolean }} NeedPeople the people of one need now */
/** @typedef {{ who(p: Person): string | null; of(n: Need): NeedPeople; step(n: Need, p: Person): number; isNew(n: Need, p: Person): boolean }} NeedPeopleApi */
/** @typedef {{ of(n: Need): Search[]; people(n: Need, s: Search): number }} NeedSearches */
/** @typedef {{ keys: { [field: string]: string | number | boolean | Member[]; own: Member[]; team: string }; blank(X: Needs): Need }} NeedTemplate */
/** @typedef {{ contact?: { name?: string | null; role?: string | null; department?: string | null } | null; place?: string | null; reference?: string | null; startDate?: string | null; start?: string | null; endDate?: string | null; end?: string | null; answerDue?: string | null; expertise?: string | null; team?: string | null; text?: string | null; textFrom?: string | null }} BqIn one request as the CRM copy answers it */
/** @typedef {{ name?: string | null; role?: string | null; department?: string | null }} ClContact a contact of the CRM request */
/** @typedef {{ contact?: ClContact | null; place?: string | null; reference?: string | null; start?: string | null; end?: string | null; due?: string | null; expertise?: string | null; team?: string | null; job?: string | null }} BqView the CRM's values of a need */
/** @typedef {{ need?: string | number | null }} NeedItem a search, task, inbox entry or sequence: it names its need by place */
/** @typedef {NeedItem[] | { c?: { [id: string]: NeedItem }; list?: NeedItem[] } | null | undefined} ItemDoc a document of items that name a need (x.searches, x.tasks, x.inbox, x.sequences) */

/** @type {NeedPageApi} */
export let O01NEED;
/** @type {NeedClose} */
export let O01NEEDCLOSE;
/** @type {(n: Need) => boolean} */
export let O01NEEDCRIT;
/** @type {{ id: number; done: string; at: number }} */
export let O01NEEDLAST;
/** @type {WeakSet<Need>} */
export let O01NEEDMADE;
/** @type {(k: number | string) => boolean} */
export let O01NEEDOPEN;
/** @type {NeedPeopleApi} */
export let O01NEEDPPL;
/** @type {NeedSearches} */
export let O01NEEDSRCH;
/** @type {NeedTable} */
export let O01NEEDTABLE;
/** @type {NeedTemplate} */
export let O01NEEDTPL;

/** What this file did when the page loaded: main.js calls it once, in the page's order. */
export function start() {
  (() => {
    /* The running signal of a search, set by the helper search-all in the search's own document: ONE function, set its names here.
     The search item of X.searches carries it.run = { id, status, taken, total, running, line }; running is true while status is "running".
     Returns { taken, total, done:false } for a search reading people now, or null (older shapes: it.progress, or state "Running", still read).
     stopRun asks the run route to stop, as the Searches screen does. Large numbers show with thousands separators. */
    const runOf = (/** @type {Search | null | undefined} */ s) => {
      if (!s) return null;
      const r = s.run && typeof s.run === "object" ? s.run : null,
        g = r || (s.progress && typeof s.progress === "object" ? s.progress : null);
      if (r && r.running)
        return { taken: r.taken != null ? +r.taken : null, total: r.total != null ? +r.total : null, done: false };
      if (!r && g && !g.done)
        return { taken: Number(g.taken) || 0, total: g.total != null ? +g.total : null, done: false };
      return !r && /running/i.test(s.state || "") && !REAL() ? { taken: null, total: null, done: false } : null;
    }; /* need-found (W7): in real mode a stored "Running" with no run was never run: not running */
    /* need-found (W6): the TRUE state of a search, read from its run when it has one (nothing stored is rewritten at a load):
     { t: Done | Failed | Stopped | Running | Scheduled | Not run yet | <stored state>, tone, ic, tip, prog: "n of N" }. found: the run's count. */
    const stOfS = (/** @type {Search} */ s) => {
      const r = s && s.run && typeof s.run === "object" ? s.run : null,
        n = (/** @type {number | string | null | undefined} */ v) => (Number(v) || 0).toLocaleString("en-US");
      if (r) {
        const st = String(r.status || "").toLowerCase();
        if (r.running || st === "running")
          return {
            t: "Running",
            tone: "info",
            ic: "loader",
            prog: r.total != null ? `${n(r.taken)} of ${n(r.total)}` : `${n(r.taken)} read`
          };
        if (st === "failed" || st === "error") {
          const m =
            s.pdlMiss &&
            (s.pdlMiss.msg ||
              (s.pdlMiss.t === "credits"
                ? s.pdlMiss.v === "renidly" || r.src === "renidly"
                  ? `${APPSERVICE.searchHead}, the paid people search, has no credits left`
                  : `${APPSERVICE.searchCap} has no credits left`
                : ""));
          return {
            t: "Failed",
            tone: "bad",
            ic: "circle-alert",
            tip: String(m || r.error || r.line || "The run did not end well; the server gave no reason")
          };
        }
        if (st === "stopped" || s.stop)
          return { t: "Stopped", tone: "mute", ic: "square" }; /* stopped by hand, or with its need filled */
        return { t: "Done", tone: "mute", ic: "circle-check" };
      }
      if (/running/i.test(s.state || "")) return { t: "Not run yet", tone: "warn", ic: "circle-dashed", none: true };
      if (/scheduled/i.test(s.state || "")) return { t: "Scheduled", tone: "good", ic: "clock" };
      return {
        t: s.state || "Not run yet",
        tone: "mute",
        ic: /done/i.test(s.state || "") ? "circle-check" : "circle-dashed",
        none: !s.state
      };
    };
    const foundOfS = (/** @type {Search} */ s) => {
      const r = s && s.run && typeof s.run === "object" ? s.run : null;
      if (r && r.taken != null && r.taken !== "" && Number.isFinite(+r.taken)) return +r.taken;
      if (r && typeof r.total === "number" && Number.isFinite(r.total)) return r.total;
      const K = APP;
      return K && s ? peopleOfSearch(K, data(K), s) : 0;
    };
    const stopRun = (/** @type {Search | null | undefined} */ s) => {
      if (!s) return;
      const id = (s.run && s.run.id) || s.runId;
      if (id)
        fetch("/api/v3/people-search/run/stop", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ runId: id })
        }).catch(() => {});
      s.stop = true;
      if (/running/i.test(s.state || "")) s.state = "Stopped";
      if (s.run) {
        s.run.status = "stopped";
        s.run.running = false;
      }
      if (O01X) O01X.save("searches");
    };
    const fmt = (/** @type {number | string | null | undefined} */ v) =>
      v == null || v === "" || isNaN(+v) ? String(v == null ? "" : v) : (+v).toLocaleString("en-US");
    const reg = (/** @type {string} */ id, /** @type {Omit<Screen, "states"> & { states?: string[][] }} */ def) => {
      const screens = shared.SCREENS || {};
      shared.SCREENS = screens;
      screens[id] = { states: [["loaded", "Loaded"]], ...def };
    };
    /* open-rule: this page WRITES the closed state (closeNeeds, reopenNeeds); every READ of it asks the data layer through its
     doorway (data.js O01NEEDSHUT.shut), like every other screen. */
    const SHUT = (/** @type {Need} */ n) => !!O01NEEDSHUT && O01NEEDSHUT.shut(n);
    /** @type {Needs | undefined} */
    let XX;
    const data = (/** @type {App} */ K) => {
      if (XX) return XX;
      if (!shared.O01) throw new Error("Missing shared.O01");
      return (XX = shared.O01(K));
    };
    /* 4 Dec 18:00, real mode (REAL-MODE.md, places N2, N3, C10, P16, P17): X.real is true when the firm's copy reads CRM. Then no invented
     value shows: the needs and people are the store's, "In the CRM" reads p.bo.since, nothing writes to CRM, no "sample" mark. */
    const REAL = () => !!(O01X && O01X.real);
    const BO = (/** @type {Need} */ n) =>
      n
        ? n.bo && typeof n.bo === "object"
          ? n.bo
          : n.crmId
            ? { id: n.crmId, reference: n.reference || null, start: n.start || null, startText: n.startText || null }
            : null
        : null;
    const MONS = [
      "January",
      "February",
      "March",
      "April",
      "May",
      "June",
      "July",
      "August",
      "September",
      "October",
      "November",
      "December"
    ];
    const dayOf = (/** @type {string | null | undefined} */ v) => {
      const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(v || ""));
      return m ? `${+m[3]} ${MONS[+m[2] - 1]} ${m[1]}` : "";
    };
    const startOf = (/** @type {BoRef | null | undefined} */ b) =>
      b ? (b.start ? dayOf(b.start) || String(b.start) : b.startText || "Not stated") : "";
    const sinceOf = (/** @type {Person} */ p) => {
      const y = /^(\d{4})/.exec(String((p && p.bo && p.bo.since) || ""));
      return y ? y[1] : "";
    };
    const noContact = (/** @type {Person} */ p) =>
      !!(O01X && typeof O01X.canContact === "function" && O01X.canContact(p) === false);
    const DNC = (/** @type {App} */ K) =>
      `<span class="pill t-bad o01dnc" data-tip="Marked Do not contact in the CRM: no message, no sequence">${K.ic("ban")}Do not contact</span>`;
    const NOWRITE = "Writing to the CRM is not on yet";
    /* Keep document keys unchanged. Navigation can distinguish same-title needs by uid. */
    const NKEY = (/** @type {Need} */ n) => (n ? String(n.id != null ? n.id : `${n.client}|${n.need}`) : "");
    const LS = "app.openNeed",
      STOREOFF = !AppStore || AppStore.off;
    const lsGet = () => {
      try {
        return localStorage.getItem(LS) || "";
      } catch (e) {
        return "";
      }
    };
    const lsSet = (/** @type {string} */ v) => {
      try {
        localStorage.setItem(LS, v);
      } catch (e) {
        /* no local storage: the shared key still holds it */
      }
    };
    function keepOpen(/** @type {Needs} */ X) {
      if (STOREOFF || !X || !X.open) return;
      const k = navigationKey(X.open);
      if (X.ui.openKey !== k) {
        X.ui.openKey = k;
        X.save("ui");
      }
      if (lsGet() !== k) lsSet(k);
    }
    function backOpen(/** @type {Needs} */ X) {
      if (STOREOFF || !X || X.__openBack) return X;
      X.__openBack = true;
      const want = lsGet() || X.ui.openKey;
      const i = want ? findNeed(X.needs, want, X.ui.open) : -1;
      if (i > -1 && X.open !== X.needs[i]) {
        X.open = X.needs[i];
        X.ui.open = i;
      }
      return X;
    }
    /* any screen of this tab may change the open need (Home, People, a profile): the one open when the page goes is the one kept */
    if (!STOREOFF) {
      const bye = () => keepOpen(O01X);
      addEventListener("pagehide", bye);
      document.addEventListener("visibilitychange", () => {
        if (document.visibilityState === "hidden") bye();
      });
    }
    /* 4 Dec 13:10: the menu's "Current need" (drawn once by shell.js) follows the open need after every click and key, without a reload */
    const menuNeed = () => {
      const X = O01X,
        el = document.querySelector(".side .o01cur");
      if (!X || !X.open || !el) return;
      const t = el.querySelector(".t"),
        l = el.querySelector(".tile"),
        nm = String(X.open.need || ""),
        c = String(X.open.client || "?")[0];
      if (t && t.textContent !== nm) t.textContent = nm;
      if (l && l.textContent !== c) l.textContent = c;
      const pc = document.querySelector('.side .o01sub[data-go="o01-need"] .cnt'),
        v = String(peopleCount(X.open));
      if (pc && pc.textContent !== v) pc.textContent = v;
    };
    ["click", "keyup"].forEach(ev => document.addEventListener(ev, () => setTimeout(menuNeed, 0)));
    if (shared.O01 && !shared.O01.__reopen) {
      const o01 = shared.O01;
      shared.O01 = Object.assign((/** @type {App} */ K) => backOpen(o01(K)), { __reopen: true });
    }
    /* need-close r1 (C1, C8): a closed need's label is its outcome and day ("Filled by us · 7 Dec" in ink, the three others muted), closedPill below */
    const status = (/** @type {App} */ K, /** @type {Need} */ n) =>
      n.state === "filled"
        ? K.pill("Filled", "ink", "party-popper")
        : SHUT(n)
          ? closedPill(K, n)
          : n.state === "paused"
            ? K.pill("Paused", "mute", "pause")
            : O01NEED && typeof O01NEED.running === "function" && O01NEED.running(n)
              ? `<span class="pill t-good"><i class="live"></i>Searching</span>`
              : K.pill("Open", "good", "briefcase");
    /* the six stage names of the settings (ui/words.js); a person's step is kept as its number 0 to 5 */
    const W = APPWORDS,
      /** @type {string[]} */
      STEPS = W.stages;
    const SIC = ["search", "bookmark", "send", "reply", "video", "file-check-2"],
      STONE = ["mute", "ink", "sky", "warn", "good", "info"];
    /* the figures of a need: a count that is absent or not a number reads 0 (never "undefined", "null" or "NaN" on a page) */
    /* Another need, made from a request and with no criteria made, shows the empty state of the criteria. Real mode: the model is the need's. */
    const critOwn = (/** @type {Need} */ n) =>
      REAL() ||
      !n ||
      n.i === 0 ||
      !!n.critMade ||
      (Number(n.found) || 0) > 0 ||
      (Array.isArray(n.people) && n.people.length > 0);
    const critOkN = (/** @type {Needs} */ X) => critOwn(X.open) && X.critOK();
    O01NEEDCRIT = (/** @type {Need} */ n) => critOwn(n);
    /* lane need-people (A4): in real mode a card shows the figures of the need's people now (O01FIG.needCounts, the Dashboard's, built on O01NEEDPPL), never a stored n.found */
    const counts = (/** @type {Need} */ n) => {
      if (REAL() && O01FIG && typeof O01FIG.needCounts === "function" && APP) {
        try {
          const c = O01FIG.needCounts(APP, n);
          if (Array.isArray(c) && c.length === 6) return c.map(v => (Number.isFinite(Number(v)) ? Number(v) : 0));
        } catch (e) {
          /* the stored figures below */
        }
      }
      return [n.found, n.kept, n.contacted, n.replied, n.interview, n.submitted].map(v =>
        Number.isFinite(Number(v)) ? Number(v) : 0
      );
    };
    const sub = (/** @type {App} */ K) => K.P.find(p => K.stage(p) === "Interview");
    const pst = (/** @type {App} */ K, /** @type {Person} */ p) => {
      const s = K.stage(p);
      return p === sub(K)
        ? 5
        : s === "Interview"
          ? 4
          : s === W.KEY.replied
            ? 3
            : s === W.KEY.contacted
              ? 2
              : s === "Kept"
                ? 1
                : 0;
    };
    /* one icon per answer of a must-have (tester, 4 Dec 10:12) */
    const YN = { Yes: ["good", "check"], Unsure: ["warn", "circle-help"], No: ["bad", "x"] };
    /* the sequences a person can be added to from a row. SAMPLE names */
    const SEQS = [
      `${APPSERVICE.networkHead} first touch`,
      `${APPSERVICE.networkHead} and email, three touches`,
      "Follow-up after a reply"
    ];
    const EV = {
      met: ["Met", "good", "check"],
      probable: ["Likely", "info", "equal"],
      not_stated: ["To check", "warn", "circle-help"],
      not_met: ["Not met", "bad", "x"]
    };
    const yn = (/** @type {{ status: EvaluationStatus }} */ r) =>
        r.status === "not_met" ? "No" : r.status === "not_stated" ? "Unsure" : "Yes",
      pc = (/** @type {number} */ v) => Math.round(v * 100);
    /* 4 Dec 13:45 (v3-agent: "a sure yes on both must-haves"): a must-have reads at five levels, so a met reading and a likely one differ.
     Yes = met, Likely = probable, Unsure = met or probable read with less than 50% sure, No = not met, Not stated = the profile says nothing */
    /** @type {{ [level: string]: [string, string] }} */
    /** @type {{ [level: string]: [string, string] }} */
    const LV = {
        "Yes": ["good", "check"],
        "Likely": ["info", "equal"],
        "Unsure": ["warn", "circle-help"],
        "No": ["bad", "x"],
        "Not stated": ["mute", "minus"]
      },
      LVS = Object.keys(LV);
    const lvl = (/** @type {{ status: EvaluationStatus; sure: number }} */ r) =>
      r.status === "not_met"
        ? "No"
        : r.status === "not_stated"
          ? "Not stated"
          : r.sure < 0.5
            ? "Unsure"
            : r.status === "met"
              ? "Yes"
              : "Likely";
    const F = O01FLOW,
      SHORT = STEPS.map((_, /** @type {number} */ i) => W.short(i));
    const mini = (/** @type {Need} */ n, /** @type {number[]} */ c) =>
      `<div class="o01mf"><div class="o01mfl">${STEPS.map((s, /** @type {number} */ i) => `<span data-tip="${s}"><small>${SHORT[i]}</small><b class="num ${c[i] ? "" : "z"}">${c[i]}</b></span>`).join("")}</div>${F.svg([{ col: n.state === "paused" || SHUT(n) ? "#aab2bd" : "#0078d7", v: c }], { h: 40, min: 5, pad: 0.09, solid: true, cls: "mini", align: "left" })}</div>`;
    /** @type {{ [month: string]: number }} */
    const MON = {
      January: 0,
      February: 1,
      March: 2,
      April: 3,
      May: 4,
      June: 5,
      July: 6,
      August: 7,
      September: 8,
      October: 9,
      November: 10,
      December: 11
    };
    const daysLeft = (/** @type {string | null | undefined} */ s) => {
      const m = /^(\d+) (\w+)/.exec(s || ""),
        mi = m ? MON[String(m[2])] : undefined;
      if (!m || mi == null) return null;
      return Math.round(
        (new Date(mi < 6 ? 2027 : 2026, mi, +String(m[1])).getTime() - new Date(2026, 11, 4).getTime()) / 864e5
      );
    };

    /* ---------------- the list of needs ---------------- */
    /*
     And then, have a high-level view of like statistics".
     One card: client, team, need, the funnel of its people, its searches, its members and its closing date. */
    /** @type {{ view: string; sel: number | null; last: string; u?: NeedsUi }} */
    const N = { view: "cards", sel: null, last: "" };
    /* on a phone (a window of 760 px or less, phone.css) the list shows cards whatever view is kept; the list is drawn again when the width crosses that line */
    /** @type {{ matches: boolean; addEventListener?: MediaQueryList["addEventListener"] }} */
    const PHONE = window.matchMedia ? window.matchMedia("(max-width:760px)") : { matches: false };
    if (PHONE.addEventListener)
      PHONE.addEventListener("change", () => {
        if (APP && document.querySelector("#view .o01nl")) APP.redraw();
      });
    /* need-close r1: the ticked lines of the needs table (places in X.needs), the open menu of three dots, the open popup, the last undo */
    /** @type {{ tick: Set<number>; menu: { el: HTMLElement; anchor: Element; n: Need } | null; pop: { el: HTMLElement; ns: Need[]; back: Element | null } | null; undo: NeedUndo[] | null; tt: ReturnType<typeof setTimeout> | number }} */
    const NX = { tick: new Set(), menu: null, pop: null, undo: null, tt: 0 };
    /* 4 Dec, v3-need: the tab, the scope, the search and the view of the list are kept in AppStore "ui.needs" */
    const NOFF = !AppStore || AppStore.off;
    const NU = () =>
      NOFF
        ? (N.u = N.u || { tab: "open", scope: 1, q: "", view: "cards" })
        : AppStore.get("ui.needs", { tab: "open", scope: 1, q: "", view: "cards" }, 1);
    const nsave = () => {
      if (!NOFF) AppStore.save("ui.needs");
    };
    const ix = (/** @type {Need} */ n) => (XX ? XX.needs.indexOf(n) : n.i);
    const shown = (/** @type {Needs} */ X, /** @type {NeedsUi} */ u) =>
      X.needs
        .filter(n => (u.tab === "closed") === SHUT(n))
        .filter(n => u.scope !== 0 || n.mine)
        .filter(
          n => !u.q || [n.need, n.client, n.clientTeam, n.team].join(" ").toLowerCase().includes(u.q.toLowerCase())
        );
    /* ONE template of a new need, for every place that makes a need (the wizard of New need and "Create the need" of the Needs list): every key the needs of the store have, or,
     on a store that holds no need yet (the first day), the keys of the data file; every count 0, every text empty. */
    const NEED_KEYS = {
      client: "",
      clientTeam: "",
      closes: "",
      col: "",
      contacted: 0,
      domain: "",
      found: 0,
      g: 0,
      i: 0,
      interview: 0,
      kept: 0,
      last_run: "",
      mine: true,
      need: "",
      new: 0,
      own: [],
      replied: 0,
      state: "",
      submitted: 0,
      team: "",
      tone: "",
      week: 0
    };
    O01NEEDTPL = {
      keys: NEED_KEYS,
      blank(/** @type {Needs} */ X) {
        const tpl = Object.assign({}, NEED_KEYS, (X && X.needs && X.needs.find(Boolean)) || {}),
          /** @type {Need & { [key: string]: unknown }} */
          n = Object.assign({}, NEED_KEYS);
        Object.entries(tpl).forEach(([k, v]) => {
          n[k] = typeof v === "number" ? 0 : typeof v === "boolean" ? false : Array.isArray(v) ? [] : "";
        });
        delete n.id;
        const ST = AppStore;
        if (ST && ST.NID) n[ST.NID] = ST.uid();
        return n;
      }
    }; /* run-chips (fourth read): every new need gets its uid here, the one template of both creation sites (createFromCopy below, screen-newneed.js create) */
    function openNeed(/** @type {App} */ K, /** @type {number} */ i) {
      const X = data(K);
      if (!X.needs[i]) return;
      X.ui.open = i;
      X.open = X.needs[i];
      X.save("ui");
      keepOpen(X);
    }
    const LG = (
      /** @type {App} */ K,
      /** @type {Pick<Need, "client" | "domain" | "tone">} */ n,
      /** @type {string} */ s
    ) => O01LOGO(K, n, s);
    /* need-close r1 (C2, C8): the three dots of a need (shown on hover and on keyboard focus) and, on a closed need, "Reopen" beside its label */
    /** @param {string} [cls] */
    const dots = (/** @type {App} */ K, /** @type {Need} */ n, cls) =>
      `<button type="button" class="btn icon sm o01nx-dots ${cls || ""}" data-nx-dots="${ix(n)}" aria-haspopup="menu" aria-expanded="false" aria-label="Actions on ${K.esc(n.need)}" data-tip="Actions">${K.ic("ellipsis")}</button>`;
    const reopenBtn = (/** @type {App} */ K, /** @type {Need} */ n) =>
      `<button type="button" class="btn sm o01nx-reopen" data-nx-reopen="${ix(n)}" data-tip="Back to the open needs">${K.ic("rotate-ccw")}Reopen</button>`;
    const chead = (/** @type {App} */ K, /** @type {Need} */ n) =>
      `<header>${LG(K, n, "lg")}<div class="tt"><b>${K.esc(n.need)}</b><small><em>${K.esc(n.client)}</em>${n.clientTeam ? `<i></i>${K.esc(n.clientTeam)}` : ""}</small></div>${status(K, n)}${SHUT(n) ? reopenBtn(K, n) : ""}${dots(K, n)}</header>`;
    const due = (/** @type {App} */ K, /** @type {Need} */ n) => {
      if (SHUT(n))
        return `<span class="o01due o01nx-due">${K.ic("calendar")}${n.closes ? K.esc(n.closes) : "No closing date"}</span>`; /* need-close r1 (C8): a closed need has no days left */
      const d = n.closes ? daysLeft(n.closes) : null,
        b = BO(n);
      const bo = b
        ? `<span class="o01due o01bref" data-tip="The CRM request of this need">${K.ic("database")}${b.reference ? `Ref ${K.esc(b.reference)} · ` : ""}Start ${K.esc(startOf(b))}</span>`
        : "";
      return `${bo}<span class="o01due ${d != null && d <= 10 ? "warn" : ""}">${K.ic("calendar")}${!n.closes ? "No closing date" : d == null ? `Closes ${K.esc(n.closes)}` : `${K.esc(n.closes)} · ${d} days left`}</span>`;
    };
    const fresh = (/** @type {App} */ K, /** @type {Need} */ n) =>
      n.new
        ? `<a class="lnk" data-go="o01-need" data-s-onew="${ix(n)}">Review ${n.new} new${K.ic("arrow-right")}</a>`
        : `<span class="muted">Nothing new</span>`;
    const meIni = (/** @type {string | null | undefined} */ nm) =>
      String(nm || "")
        .split(/\s+/)
        .filter(Boolean)
        .map(w => w[0])
        .join("")
        .slice(0, 2)
        .toUpperCase();
    /**
     * @overload
     * @param {Member} b
     * @returns {Member}
     */
    /**
     * @overload
     * @param {Member | null | undefined} b
     * @returns {Member | null | undefined}
     */
    /** @param {Member | null | undefined} b */
    const asMe = b => {
      if (!b) return b;
      const T = O01TEAM,
        m = T && typeof T.me === "function" ? T.me() : null,
        K = APP;
      const mine = b.me || (m && K && K.T && K.T.members[m.idx] === b);
      return mine && m && m.n ? { ...b, n: m.n, i: meIni(m.n) } : b;
    };
    const faces = (/** @type {App} */ K, /** @type {Member[] | null | undefined} */ bs, /** @type {number} */ s) =>
      K.bfaces(
        (bs || []).map(b => asMe(b)),
        s
      );
    /* Sample mode: the first need is the one of the sample CRM request. */
    const fromCrm = (/** @type {Need} */ n) => !!(n && (n.boId || (!REAL() && n.i === 0)));
    const srcTag = (/** @type {App} */ K, /** @type {Need} */ n) =>
      fromCrm(n)
        ? `<span class="chip sm o01nsrc" data-s-src="crm">${K.ic("database")}Synced from the CRM</span>`
        : `<span class="chip sm o01nsrc" data-s-src="app">${K.ic("pen-line")}Made in ${K.esc(APPBRAND.name)}</span>`;
    const cfoot = (/** @type {App} */ K, /** @type {Need} */ n) =>
      `<footer>${faces(K, n.own, 24)}${n.team ? `<span class="o01tm">${K.esc(n.team)} team</span>` : ""}${srcTag(K, n)}<span class="sp"></span>${due(K, n)}</footer>`;
    const srcs = (/** @type {App} */ K, /** @type {Need} */ n) => {
      if (REAL()) {
        const X = data(K),
          k = searchesOf(X, n).length; /* r12: a search with no need counts on no need */
        return `<span data-tip="Searches of this need">${K.ic("search")}${k ? `${k} search${k > 1 ? "es" : ""}` : "No search yet"}</span>`;
      }
      const ns = n.i === 0 ? 2 : 1;
      return `<span data-tip="Sources of its searches">${K.ic("search")}${ns > 1 ? K.ic("database") : ""}${ns} search${ns > 1 ? "es" : ""}</span>`;
    };
    function stats(/** @type {App} */ K, /** @type {Need} */ n, /** @type {number[]} */ c) {
      if (SHUT(n))
        return `${mini(n, c)}<div class="o01nm">${srcs(K, n)}<span class="run o01nx-stop" data-nx-stopped>${K.ic("clock")}${K.esc(["Searches stopped", dayShort((n.closed || {}).day)].filter(Boolean).join(" "))}</span><span class="sp"></span></div>`; /* need-close r1 (C8) */
      return `${mini(n, c)}<div class="o01nm">${srcs(K, n)}${n.last_run ? `<span class="run">${K.ic(n.state === "paused" ? "pause" : "clock")}${n.state === "paused" ? "Paused, last run" : "Last run"} ${K.esc(n.last_run)}</span>` : ""}<span class="sp"></span>${fresh(K, n)}</div>`;
    }
    const card = (/** @type {App} */ K, /** @type {Need} */ n, /** @type {number} */ j) =>
      `<article class="card hov o01nc v-a ${N.sel === ix(n) ? "on" : ""} ${SHUT(n) ? "o01nx-closed" : ""}" data-s-need="${ix(n)}" style="--i:${j}">${chead(K, n)}${stats(K, n, counts(n))}${cfoot(K, n)}</article>`;
    const cards = (/** @type {App} */ K, /** @type {Need[]} */ ns) =>
      `<div class="o01ng v-a">${ns.map((x, j) => card(K, x, j)).join("")}</div>`;
    /* need-close r1 (C3): a tick box on each line of the Open tab, the three dots at the end of each line, and with lines ticked the bar over the table */
    const bulkBar = (/** @type {App} */ K, /** @type {Needs} */ X) => {
      const ns = [...NX.tick].map(i => X.needs[i]).filter(n => n && !SHUT(n)),
        k = ns.length,
        w = k === 1 ? "need" : "needs";
      return `<div class="o01nx-bulk" data-nx-bulk role="toolbar" aria-label="Ticked needs" ${k ? "" : "hidden"}><b data-nx-bn>${k} ${w} ticked</b><span class="o01nx-bnames">${K.esc(ns.map(n => n.need).join(", "))}</span><span class="sp"></span><button type="button" class="btn sm" data-nx-bpause>${K.ic("pause")}Pause the searches</button><button type="button" class="btn sm w" data-nx-bclose>${K.ic("circle-check")}Close ${k} ${w}…</button><button type="button" class="btn icon sm" data-nx-bx aria-label="Clear the ticks" data-tip="Clear the ticks  Esc">${K.ic("x")}</button></div>`;
    };
    const table = (
      /** @type {App} */ K,
      /** @type {Need[]} */ ns,
      /** @type {boolean} */ closedTab
    ) => `${closedTab ? "" : bulkBar(K, data(K))}<div class="card o01tbw"><div class="o01tb needs o01nx-tb ${closedTab ? "o01nx-tbc" : ""}"><div class="o01tr th"><span class="o01nx-tkc"></span><span>Need</span><span>Team of the client</span><span>members</span>${STEPS.map(s => `<span class="r">${s}</span>`).join("")}<span>Closes</span><span>Status</span><span></span></div>
    ${ns
      .map(
        n =>
          `<a class="o01tr ${N.sel === ix(n) ? "on" : ""} ${NX.tick.has(ix(n)) && !closedTab ? "o01nx-sel" : ""}" data-s-need="${ix(n)}"><span class="o01nx-tkc">${closedTab ? "" : `<input type="checkbox" class="o01nx-tk" data-nx-tick="${ix(n)}" aria-label="Tick ${K.esc(n.need)}" ${NX.tick.has(ix(n)) ? "checked" : ""}>`}</span><span class="who">${LG(K, n, "sm")}<span class="t"><b>${K.esc(n.need)}</b><small>${K.esc(n.client)}</small></span></span><span class="e">${K.esc(n.clientTeam)}</span><span>${faces(K, n.own, 22)}</span>${counts(
            n
          )
            .map(v => `<span class="r num">${v}</span>`)
            .join(
              ""
            )}<span class="e">${K.esc(n.closes || "No date")}</span><span>${status(K, n)}</span><span class="o01nx-dc">${dots(K, n)}</span></a>`
      )
      .join("")}</div></div>`;
    /* Sample mode: the sample requests of data.js. ---- */
    const CPY = "/api/v3/copy",
      NOTEAM = /^no team stated$/i;
    /* one line of the copy as the page lists it */
    const copyLine = (/** @type {CopyRequest | null | undefined} */ l) => {
      l = l || {};
      return {
        id: l.id || null,
        t: l.title || "",
        c: (l.client && l.client.name) || "",
        team: l.team && !NOTEAM.test(l.team) ? String(l.team) : "",
        d: dayOf(l.received),
        ad: dayOf(l.answerDue),
        place: l.place || null
      };
    };
    const copyEmpty = "The CRM copy is empty. Run the first import from the clients page.";
    /** @param {CopyBody} [body] */
    async function copyAsk(/** @type {string} */ method, /** @type {string} */ route, body) {
      try {
        const r = await fetch(
          CPY + route,
          method === "GET"
            ? { method, credentials: "same-origin" }
            : {
                method,
                credentials: "same-origin",
                headers: { "content-type": "application/json" },
                body: JSON.stringify(body || {})
              }
        );
        let j = null;
        try {
          j = await r.json();
        } catch (e) {
          j = null;
        }
        if (!r.ok)
          return {
            available: false,
            reason: (j && (j.reason || (j.error && j.error.message))) || "The copy did not answer (" + r.status + ")"
          };
        return j && typeof j === "object" ? j : { available: false, reason: "The copy gave no answer" };
      } catch (e) {
        return { available: false, reason: "The copy could not be reached" };
      }
    }
    const heldIds = (/** @type {Needs} */ X) =>
      [...new Set(X.needs.map(n => n.boId).filter(b => typeof b === "string" && /^opportunity:\d+$/.test(b)))].slice(
        0,
        500
      );
    /** @type {{ st: string; list: CopyLine[]; total: number; show: number; why: string; q: string; sig: string; tok: number; busy: boolean }} */
    const BG = { st: "idle", list: [], total: 0, show: 20, why: "", q: "", sig: "", tok: 0, busy: false };
    async function bgLoad(/** @type {App} */ K, /** @type {Needs} */ X, /** @type {boolean} */ more) {
      const q = String(NU().q || "").trim(),
        held = heldIds(X),
        sig = held.join(","),
        tok = ++BG.tok,
        offset = more ? BG.list.length : 0;
      BG.sig = sig;
      BG.busy = true;
      if (!more) {
        BG.q = q;
        if (!BG.list.length) BG.st = "wait";
      }
      const again0 = () => {
        if (document.querySelector("#view .o01nl")) K.redraw();
      };
      if (more || BG.st === "wait") again0();
      /** @type {CopyBody} */
      const body = { open: true, limit: 20, offset };
      if (q) body.q = q;
      if (held.length) body.exclude = held;
      const r = await copyAsk("POST", "/requests", body);
      if (tok !== BG.tok) return; /* a later question was asked: this answer is dropped */
      BG.busy = false;
      if (!r || r.available === false || !Array.isArray(r.requests)) {
        BG.why = (r && r.reason) || "";
        BG.st = r && r.empty === true ? "empty" : BG.list.length && more ? "ok" : "off";
        if (BG.why && BG.st !== "empty") console.info("[app needs] copy: " + BG.why);
        return again0();
      }
      const rows = r.requests.map(copyLine);
      BG.list = more ? BG.list.concat(rows) : rows;
      BG.total = Number(r.total) || BG.list.length;
      BG.q = q;
      BG.st = "ok";
      again0();
    }
    const bgRows = (/** @type {Needs} */ X, /** @type {NeedsUi} */ u) => {
      const q = String(u.q || "")
          .trim()
          .toLowerCase(),
        held = new Set(X.needs.map(n => n.boId).filter(Boolean));
      if (REAL()) {
        const all = BG.list.filter(r => !held.has(r.id));
        return BG.q === String(u.q || "").trim()
          ? all
          : all.filter(r => !q || [r.t, r.c, r.team].join(" ").toLowerCase().includes(q));
      }
      return (X.crm || [])
        .map((b, si) => ({ ...b, si }))
        .filter(b => !b.on)
        .filter(r => !q || [r.t, r.c].join(" ").toLowerCase().includes(q));
    };
    function bgroup(/** @type {App} */ K, /** @type {Needs} */ X, /** @type {NeedsUi} */ u) {
      if (REAL() && !BG.busy && (BG.st === "idle" || (BG.st === "ok" && BG.sig !== heldIds(X).join(","))))
        setTimeout(() => bgLoad(K, X, false), 0);
      const rows = bgRows(X, u),
        real = REAL(),
        shown = real ? rows : rows.slice(0, BG.show),
        cur = BG.q === String(u.q || "").trim();
      const count = real ? (cur ? BG.total : rows.length) : rows.length,
        more = real ? Math.max(0, BG.total - BG.list.length) : Math.max(0, count - shown.length);
      const line = (/** @type {CopyLine} */ r, /** @type {number} */ i) =>
        `<div class="li o01bgr" data-s-bgrow="${i}">${LG(K, { client: r.c || "?", domain: "", tone: "soft" }, "sm")}<span class="t"><b>${K.esc(r.t || "Untitled request")}</b><small>${K.esc([r.c || "No client in the CRM", r.team, String(r.d || "").replace(/^Received /, ""), r.ad ? "answer by " + r.ad : ""].filter(Boolean).join(" · "))}</small></span><span class="chip sm o01nsrc" data-s-src="incrm">${K.ic("database")}In CRM</span><button class="btn sm" data-s-bgnew="${i}">${K.ic("plus")}Create the need</button></div>`;
      const body =
        real && BG.st === "empty"
          ? `<p class="o01bgl" data-s-bgoff>${K.ic("database")}<span>${copyEmpty}</span></p>`
          : real && BG.st === "off"
            ? `<p class="o01bgl" data-s-bgoff>${K.ic("cloud-off")}<span>The CRM copy did not answer.</span><button class="btn xs" data-s-bgtry>${K.ic("rotate-ccw")}Try again</button></p>`
            : real && (BG.st === "wait" || BG.st === "idle")
              ? `<p class="o01bgl">${K.ic("loader")}<span>Reading the open requests of the copy</span></p>`
              : !rows.length
                ? `<p class="o01bgl">${K.ic(u.q ? "search-x" : "inbox")}<span>${u.q ? "No open request in the CRM matches" : "Every open request of the CRM is a need already"}</span></p>`
                : `<div class="o01pl">${shown.map(line).join("")}</div>${more > 0 || BG.busy ? `<button class="btn sm o01bgm" data-s-bgmore ${BG.busy ? "disabled" : ""}>${K.ic(BG.busy ? "loader" : "chevrons-down")}Show more<span class="muted num">${shown.length} of ${shown.length + more}</span></button>` : ""}`;
      return `<section class="card o01bg" data-s-bg><div class="mh"><h3>From CRM</h3>${real && (BG.st === "off" || BG.st === "empty") ? "" : `<span class="cntb" data-s-bgcount>${count}</span>`}</div>${body}</section>`;
    }
    /* "Create the need" on a line of the copy: the need is made from the copy's one-request read (client, team, place, text); no live CRM call */
    O01NEEDMADE = O01NEEDMADE || new WeakSet();
    async function createFromCopy(/** @type {App} */ K, /** @type {Needs} */ X, /** @type {CopyLine} */ r) {
      const d = await copyAsk("GET", "/request?id=" + encodeURIComponent(String(r.id))),
        q = d && d.available !== false && d.request ? d.request : null;
      /** @type {Partial<Need>} */
      const tpl = X.needs.find(Boolean) || {},
        n = O01NEEDTPL.blank(X);
      const cl = (q && q.client && q.client.name) || r.c || "No client",
        c = X.needs.find(x => x.client === cl),
        tm = q ? copyLine(q).team : r.team,
        i = X.needs.length;
      Object.assign(n, {
        need: (q && q.title) || r.t || "New need",
        client: cl,
        clientTeam: tm || "",
        state: "running",
        started: true,
        mine: true,
        i,
        boId: r.id,
        own: JSON.parse(JSON.stringify((tpl.own || []).filter((/** @type {Member} */ o) => o && o.me).slice(0, 1))),
        team: tpl.team || "",
        g: c ? c.g : Math.max(-1, ...X.needs.filter(Boolean).map(x => x.g || 0)) + 1,
        domain: c ? c.domain || "" : "",
        tone: c ? c.tone || "soft" : "soft",
        col: c ? c.col : "#aab2bd"
      });
      const place = (q && q.place) || r.place;
      if (place && typeof place === "string") n.place = place;
      if (q && q.text) n.jobText = String(q.text);
      if (q) n.bq = bqSnap(q);
      O01NEEDMADE.add(n);
      X.needs.push(n);
      X.ui.open = i;
      X.open = n;
      X.save("needs");
      X.save("ui");
      K.go("o01-need");
    }
    /* a nice icon and a button to start from existing need in CRM"). No need in any tab: no tabs, no search field, no view switch; the
     three-card picture with the black tile, one sentence, three ways to start, and the 3 newest open requests of the copy of CRM (one POST
     /api/v3/copy/requests, limit 3, newest received first). The box is not drawn while the copy is read, when it holds no open request, or
     when its route fails. Every way opens New need: on its list of CRM requests, on its job description step, empty, or with one request picked. */
    /** @type {{ st: string; list: CopyLine[]; total: number }} */
    const RQ = { st: "idle", list: [], total: 0 };
    const rqDay = (/** @type {string | null | undefined} */ v) => {
      const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(v || ""));
      return m ? `${+m[3]} ${MONS[+m[2] - 1]}${+m[1] === new Date().getFullYear() ? "" : " " + m[1]}` : "";
    };
    async function rqLoad(/** @type {App} */ K) {
      RQ.st = "wait";
      const r = await copyAsk("POST", "/requests", { open: true, limit: 3, offset: 0, sort: "received", dir: "desc" });
      const ok = r && r.available !== false && Array.isArray(r.requests) && r.requests.length;
      Object.assign(
        RQ,
        ok
          ? {
              st: "ok",
              list: r.requests
                .slice(0, 3)
                .map((/** @type {CopyRequest} */ l) => ({ ...copyLine(l), rd: rqDay(l.received) })),
              total: Number(r.total) || r.requests.length
            }
          : { st: "none", list: [], total: 0 }
      );
      const box =
        ok &&
        document.querySelector(
          "#view [data-e29-needs] .e29-box"
        ); /* the box joins the drawn screen in place, with its own rise; nothing else is drawn again */
      if (box && !box.querySelector("[data-e29-rq]")) {
        box.insertAdjacentHTML("beforeend", rqBox(K));
        K.icons();
      }
    } /* late-card: the box as drawn, no e29-in (the text-field class of lane-empty.css squeezed it on one line); it rises by its own --i */
    const rqBox = (/** @type {App} */ K) =>
      RQ.st !== "ok"
        ? ""
        : `<div class="e29-list" data-e29-rq style="--i:5"><div class="hd">${K.ic("database")}From CRM <span class="cntb" data-e29-rqn>${fmt(RQ.total)}</span><span class="sp"></span><button class="lnk" data-e29-all>See all</button></div>` +
          RQ.list
            .map(
              (r, i) =>
                `<div class="e29-ln" data-e29-row="${i}"><span class="e29-lg">${K.esc((String(r.c || r.t || "?").trim()[0] || "?").toUpperCase())}</span><span class="e29-2"><b>${K.esc(r.t || "Untitled request")}</b><span>${K.esc([r.c || "No client in the CRM", r.rd ? "received " + r.rd : ""].filter(Boolean).join(" · "))}</span></span><button class="btn sm" data-e29-start="${i}">Start${K.ic("arrow-right")}</button></div>`
            )
            .join("") +
          `</div>`;
    const noNeeds = (/** @type {App} */ K) => {
      if (REAL() && RQ.st === "idle") setTimeout(() => rqLoad(K), 0);
      return `<div class="o01 o01nl e29" data-e29-needs><div class="e29-box"><div class="e29-art" style="--i:0"><i></i><i></i><i></i><span class="tile">${K.ic("briefcase")}</span></div>
      <h2 style="--i:1">No need yet</h2><p style="--i:2">A need is a role a client asks you to fill. ${K.esc(APPBRAND.name)} finds the people for it, scores them and follows your messages.</p>
      <div class="e29-acts" style="--i:3"><button class="btn pri" data-e29-crm>${K.ic("database")}Start from a CRM request</button><button class="btn" data-e29-jd>${K.ic("file-text")}From a job description</button><button class="lnk" data-e29-blank>Start empty</button></div>${rqBox(K)}</div></div>`;
    };
    function e29Click(/** @type {MouseEvent} */ e, /** @type {App} */ K) {
      const t = near(e, "[data-e29-blank],[data-e29-start]");
      if (!t) return false;
      if (t.hasAttribute("data-e29-start")) {
        const r = RQ.list[Number(t.dataset.e29Start)];
        if (!r) return true;
        shared.O01NNPICK = {
          id: r.id == null ? undefined : String(r.id),
          t: r.t,
          c: r.c,
          d: r.d ? "Received " + r.d : "",
          place: r.place ?? undefined
        };
        K.go("o01-newneed");
      } else {
        shared.O01NNPICK = null;
        K.go("o01-newneed");
      }
      return true;
    }
    /*
     A tab with no need to show, while needs exist, draws one card in the place of the old grey line: why it is empty, with the real counts of
     the page, and the next step as buttons. The cases: a search that matches nothing; the Closed tab with no closed need; open needs only in
     another scope; every need of the scope closed. The card rises once when it comes (a new case), not again at each redraw of the same case. */
    const nempty = (/** @type {App} */ K, /** @type {Needs} */ X, /** @type {NeedsUi} */ u) => {
      const all = X.needs.filter(Boolean),
        q = String(u.q || ""),
        inSc = (/** @type {Need} */ n) => u.scope !== 0 || n.mine;
      const box = (
        /** @type {string} */ key,
        /** @type {string} */ ic,
        /** @type {string} */ t,
        /** @type {string} */ s,
        /** @type {string} */ bs
      ) => {
        /** @type {HTMLElement | null} */
        const old = document.querySelector("#view [data-s-nempty]"),
          rise = !old || old.dataset.sNempty !== key;
        return `<section class="card o01ne${rise ? " o01ne-in" : ""}" data-s-nempty="${key}"><span class="tile t-soft">${K.ic(ic)}</span><b>${t}</b><p>${s}</p><div class="o01ne-b">${bs}</div></section>`;
      };
      const NEW = `<button class="btn" data-go="o01-newneed">${K.ic("plus")}New need</button>`,
        ALL = (/** @type {number} */ c) =>
          `<button class="btn${c ? " pri" : ""}" data-s-scope="2">${K.ic("users")}Show all teams</button>`;
      if (q)
        return box(
          u.tab + "-q",
          "search-x",
          "No need matches",
          `No ${u.tab === "closed" ? "closed" : "open"} need of this scope matches “${K.esc(q)}”.`,
          `<button class="btn pri" data-s-neclear>${K.ic("x")}Clear the search</button>`
        );
      if (u.tab === "closed")
        return box(
          "closed",
          "archive",
          "No closed need",
          "A closed need comes here, with its people and its searches.",
          `<button class="btn pri" data-s-tab="open">${K.ic("briefcase")}See the open needs</button>`
        );
      const open = all.filter(n => !SHUT(n)).length,
        cl = all.filter(n => SHUT(n) && inSc(n)).length;
      if (open)
        return box(
          "other",
          "briefcase",
          "No open need here",
          `${open === 1 ? "1 open need is" : `${fmt(open)} open needs are`} in ${u.scope === 1 ? "other teams" : "All teams"}.`,
          ALL(1) + NEW
        );
      const tail = bgRows(X, u).length ? "start a need from a CRM request below." : "create a need.";
      if (!cl)
        return box(
          "none",
          "briefcase",
          "No open need",
          `No need in this scope. ${tail[0].toUpperCase() + tail.slice(1)}`,
          NEW.replace('class="btn"', 'class="btn pri"') + ALL(0)
        );
      return box(
        "closed-all",
        "briefcase",
        "No open need",
        cl === 1
          ? `Your need is closed. Reopen it, or ${tail}`
          : `Your ${fmt(cl)} needs are closed. Reopen one, or ${tail}`,
        NEW.replace('class="btn"', 'class="btn pri"') +
          `<button class="btn" data-s-tab="closed">${K.ic("archive")}${cl === 1 ? "See the closed need" : `See the ${fmt(cl)} closed needs`}</button>`
      );
    };
    reg("o01-needs", {
      title: "Needs",
      icon: "briefcase",
      nav: "o01-needs",
      states: [
        ["loaded", "Cards"],
        ["table", "Table"],
        ["panel", "A need beside the list"]
      ],
      acts: (/** @type {App} */ K) =>
        `<button class="btn pri" data-go="o01-newneed">${K.ic("plus")}<span class="lbl">New need</span>${K.kbd("N")}</button>`,
      html(/** @type {App} */ K, /** @type {string} */ st) {
        const X = data(K),
          u = NU(),
          ns = shown(X, u);
        if (!X.count(X.needs)) return noNeeds(K); /* empty-states r1: no need in any tab */
        if (st !== N.last) {
          N.last = st;
          N.view = st === "table" ? "table" : st === "loaded" && !NOFF ? u.view || "cards" : "cards";
          N.sel = null;
        }
        const sel = N.sel != null ? X.needs[N.sel] : null,
          nc = X.needs.filter((/** @type {Need} */ n) => SHUT(n)).length;
        return `<div class="o01 o01nl"><div class="o01tl"><div class="tabs"><button class="tab ${u.tab !== "closed" ? "on" : ""}" data-s-tab="open">Open<span class="cnt">${X.count(X.needs) - nc}</span></button><button class="tab ${u.tab === "closed" ? "on" : ""}" data-s-tab="closed">Closed<span class="cnt">${nc}</span></button></div>
          <div class="o01seg">${["Mine", "My team", "All teams"].map((l, i) => `<button class="${i === u.scope ? "on" : ""}" data-s-scope="${i}">${l}</button>`).join("")}</div><span class="sp"></span>
          <label class="o01in q">${K.ic("search")}<input placeholder="Client, team or title" data-s-nq value="${K.esc(u.q || "")}"></label>
          <div class="o01seg">${[
            ["cards", "layout-grid", "Cards"],
            ["table", "table-2", "Table"]
          ]
            .map(
              ([id, i, l]) => `<button class="${N.view === id ? "on" : ""}" data-s-view="${id}">${K.ic(i)}${l}</button>`
            )
            .join("")}</div></div>
        <div class="o01split ${sel ? "open" : ""}"><div class="o01lw">${!X.count(X.needs) ? `<div class="o01nt-empty" data-s-noneed><span class="tile t-soft">${K.ic("briefcase")}</span><b>No need yet</b><small>Create a need from a CRM request</small><button class="btn sm pri" data-go="o01-newneed">${K.ic("plus")}Create a need from a CRM request</button></div>` : !ns.length ? nempty(K, X, u) : N.view === "table" && !PHONE.matches ? table(K, ns, u.tab === "closed") : cards(K, ns)}${u.tab === "closed" ? "" : bgroup(K, X, u)}</div></div></div>`;
      },
      mount(/** @type {HTMLElement} */ root, /** @type {App} */ K) {
        /** @type {HTMLInputElement | null} */
        const qi = root.querySelector("[data-s-nq]");
        if (qi)
          qi.addEventListener("input", () => {
            const u = NU(),
              was = u.q;
            u.q = qi.value.trim();
            nsave();
            const at = qi.selectionStart;
            K.redraw();
            if (REAL() && u.q !== was) bgLoad(K, data(K), false);
            /** @type {HTMLInputElement | null} */
            const q2 = document.querySelector("#view [data-s-nq]");
            if (q2) {
              q2.focus();
              q2.setSelectionRange(at, at);
            }
          });
        root.addEventListener("click", e => {
          if (e29Click(e, K)) return; /* empty-states r1: the ways to start of the empty screen */
          if (nxListClick(e, K, root))
            return; /* need-close r1: the three dots, the tick boxes, the bar of the ticked and Reopen */
          if (near(e, "[data-s-neclear]")) {
            const u = NU();
            u.q = "";
            nsave();
            K.redraw();
            if (REAL()) bgLoad(K, data(K), false);
            /** @type {HTMLInputElement | null} */
            const q2 = document.querySelector("#view [data-s-nq]");
            if (q2) q2.focus();
            return;
          } /* needs-empty r1: Clear the search keeps the scope */
          const go = near(e, '[data-go="o01-need"]');
          if (go && go.dataset.sOnew != null) openNeed(K, +go.dataset.sOnew);
          else if (go && N.sel != null) openNeed(K, N.sel);
          const bg = near(e, "[data-s-bgnew],[data-s-bgmore],[data-s-bgtry]");
          if (bg) {
            const X = data(K);
            if (bg.dataset.sBgnew != null) {
              const r = bgRows(X, NU())[+bg.dataset.sBgnew];
              if (!r) return;
              if (REAL()) return createFromCopy(K, X, r);
              shared.O01NNPICK = { sample: r.si };
              return K.go("o01-newneed");
            }
            if (bg.hasAttribute("data-s-bgmore")) {
              if (REAL()) return BG.busy ? undefined : bgLoad(K, X, true);
              BG.show += 20;
              return K.redraw();
            }
            if (bg.hasAttribute("data-s-bgtry")) return bgLoad(K, X, false);
          }
          const ss = near(e, "[data-s-tab],[data-s-scope],[data-s-nst]");
          if (ss) {
            const u = NU(),
              d = ss.dataset,
              X = data(K);
            if (d.sTab) {
              u.tab = d.sTab;
              N.sel = null;
              NX.tick.clear();
              nsave();
            } else if (d.sScope != null) {
              u.scope = +d.sScope;
              nsave();
            } else if (d.sNst && N.sel != null) {
              const n = X.needs[N.sel];
              n.state = d.sNst;
              X.save("needs");
              K.toast(
                d.sNst === "closed"
                  ? "Need closed. It is under Closed."
                  : d.sNst === "paused"
                    ? "Need paused: its searches stop"
                    : "Need open: its searches run again"
              );
              if (d.sNst === "closed" || u.tab === "closed") N.sel = null;
            }
            return K.redraw();
          }
          const t = near(e, "[data-s-view],[data-s-need],[data-s-close]");
          if (!t || near(e, "[data-go]")) return;
          if (t.dataset.sView) {
            N.view = t.dataset.sView;
            const u = NU();
            u.view = N.view;
            nsave();
            return K.redraw();
          }
          if (t.dataset.sNeed) {
            openNeed(K, +t.dataset.sNeed);
            N.sel = null;
            return K.go("o01-need");
          }
          N.sel = null;
          K.redraw();
        });
      },
      esc() {
        return false;
      },
      key(/** @type {string} */ k, /** @type {KeyboardEvent} */ e, /** @type {App} */ K) {
        if (k === "n") {
          K.go("o01-newneed");
          return true;
        }
      } /* N = New need */
    });

    /* ---------------- one need ---------------- */
    /** @type {NeedPage} */
    const Q = {
      tab: "",
      tabAuto: false,
      step: null,
      open: false,
      person: null,
      last: "",
      top: 0,
      keep: false,
      toTable: false,
      quiet: false,
      stat: {},
      own: {},
      mem: {},
      rq: { st: "idle", list: [], q: "", shown: [] },
      scroll: {},
      cnt: {}
    };
    /* One redraw that keeps the place: the scroll of the page and the sideways scroll of the table. */
    /* 4 Dec 12:05: the ticked people of a need survive a reload. Kept in AppStore "ui.table" under "need.ticks", per need; off with nostore=1 */
    const TK = () => {
      if (OFF) return null;
      /** @type {{ "need.ticks"?: { [needKey: string]: (string | number)[] } }} */
      const seed = {};
      const db = AppStore.get("ui.table", seed, 1);
      return (db["need.ticks"] = db["need.ticks"] && typeof db["need.ticks"] === "object" ? db["need.ticks"] : {});
    };
    /* lane need-people (H1): in real mode a tick is stored by identity ("bo:<CRM id>" or "id:<id>") and found again wherever the person stands; a stored place ticks nobody
     in real mode (sample mode: places, as before). The page keeps its ticks as places of the moment (the table's own keys). */
    const tickSave = (/** @type {App} */ K) => {
      const m = TK();
      if (!m) return;
      const k = nkey(K),
        pl = [...T.state.tick].sort((a, b) => Number(a) - Number(b)),
        v = REAL()
          ? (m[k] || []).filter(x => !isWho(x)).concat(pl.map(i => whoOf(K.P[Number(i)])).filter(w => w !== null))
          : pl; /* real mode: an old entry by place stays stored as it is (read in sample mode only) */
      if (JSON.stringify(m[k] || []) === JSON.stringify(v)) return;
      if (v.length) m[k] = v;
      else delete m[k];
      AppStore.save("ui.table");
    };
    const tickLoad = (/** @type {App} */ K) => {
      const m = TK();
      if (!m || !Array.isArray(m[nkey(K)])) return;
      const L = m[nkey(K)],
        R = REAL(),
        /** @type {Set<string | number | null>} */
        ws = new Set(L.filter(isWho)),
        out = new Set();
      if (ws.size)
        K.P.forEach((p, i) => {
          if (p && ws.has(whoOf(p))) out.add(i);
        });
      if (!R)
        L.filter(isPlace).forEach((/** @type {string | number} */ i) => {
          if (K.P[+i]) out.add(+i);
        });
      T.state.tick = out;
    };
    const again = (/** @type {App} */ K) => {
      const r = document.querySelector("#view .scr");
      Q.top = r ? r.scrollTop : 0;
      T.keep();
      tickSave(K);
      Q.keep = true;
      Q.quiet = true;
      K.redraw();
    };
    /* One sentence, then "Add as a criterion": the writer of screen.js (O01CW) shows it for review in a small panel under the input; it
     scores nobody until the confirm click. Then the line goes and the AI reads the people. */
    const CWN = () => (O01CW || { CW: { need: { st: "edit", text: "", props: [] } } }).CW.need;
    const noCrit = (/** @type {App} */ K, /** @type {Needs} */ X) => {
      if (critOkN(X) || !O01CW) return "";
      const S = CWN();
      return `<div class="o01sl-nc" data-s-nocrit><span class="o01sl-ncm">${K.ic("circle-alert")}No assessment criteria</span><span>People are listed but not scored.</span>
      <label class="o01sl-nci">${K.ic("list-checks")}<input data-s-ncq autocomplete="off" spellcheck="false" placeholder="Describe who fits this need, in one sentence" value="${K.esc(S.text)}"></label>
      <button class="btn pri sm" data-s-ncgo>Add as a criterion</button>
      ${S.st === "proposed" ? `<div class="o01sl-ncp" data-s-ncpop>${O01CW.review(K, X, "need")}</div>` : ""}</div>`;
    };
    function dropdown(/** @type {App} */ K, /** @type {Needs} */ X) {
      const crits = critOwn(X.open) ? X.model.crit : [],
        set = REAL() && !searchesOf(X, X.open).length ? [] : X.groups.filter(g => g.inc.length || g.exc.length),
        next = REAL() ? (X.count(X.searches) ? "as scheduled" : "none yet") : "Monday 07:00";
      const head = `<button class="o01ddh" data-s-open>${K.ic("list-checks")}<b>Criteria and schedule</b><span class="chip sm">${set.length} search criteria</span><span class="chip sm">${critOkN(X) ? `${X.model.crit.length} assessment criteria` : "No assessment criteria"}</span><span class="chip sm">${X.count(X.searches)} searches</span><span class="chip sm">${K.ic("clock")}Next run ${next}</span><span class="sp"></span>${K.ic(Q.open ? "chevron-up" : "chevron-down")}</button>`;
      if (!Q.open) return `<section class="card o01dd">${head}</section>`;
      return `<section class="card o01dd open">${head}<div class="o01dg">
      <div><div class="o01dh"><b>Search criteria</b><small>They decide who comes back</small><a class="lnk" data-go="o01-search" data-arg="state=manual&from=need">Edit</a></div>
        ${set.map(g => `<div class="o01sc"><span>${K.ic(g.ic)}${g.l}</span><div>${g.inc.map(v => `<span class="chip sm">${K.esc(v)}</span>`).join("")}${g.exc.map(v => `<span class="chip sm x">${K.ic("ban")}${K.esc(v)}</span>`).join("")}</div></div>`).join("")}</div>
      <div><div class="o01dh"><b>Assessment criteria</b><small>They rank and explain</small><a class="lnk" data-go="o01-criteria">Calibrate</a></div>
        ${crits.length ? "" : `<p class="o01ac-none muted" data-s-noac>${K.ic("list-plus")}<span>No assessment criterion yet.</span><a class="lnk" data-go="o01-criteria">Add criteria</a></p>`}
        ${crits.map(c => `<div class="o01ac"><span class="pill t-${c.must ? "ink" : c.type === "Intrinsic" ? "info" : "mute"}">${c.must ? "Must-have" : c.type === "Intrinsic" ? "Intrinsic" : "Scored"}</span><b data-tip="${K.esc(c.def)}">${K.esc(c.name)}</b>${c.must ? `<em class="m">yes or no</em>` : `<i><u style="width:${X.model.S.w[c.id] * 2}%"></u></i><em class="num">${X.model.S.w[c.id]}%</em>`}</div>`).join("")}
        <div class="o01neu"><span>An unsure answer counts as</span><div class="o01seg">${[
          ["Strict", 0],
          ["Cautious", 3],
          ["Middle", 5]
        ]
          .map(
            ([l, v]) => `<button class="${X.model.S.neutral === v ? "on" : ""}" data-s-neu="${v}">${l} ${v}</button>`
          )
          .join("")}</div></div></div>
      <div><div class="o01dh"><b>Schedule and runs</b><small>Each search runs by itself</small><a class="lnk" data-go="o01-search">New search</a></div>
        ${X.searches
          .filter(s => s && s.draft !== true)
          .map(
            s =>
              `<div class="o01run"><span class="tile sm t-soft">${K.ic(s.ic)}</span><div class="t"><b>${K.esc(SN(s))}</b><small>${K.esc(s.sched)}</small></div><div class="n"><b class="num">${s.found}</b><small>found</small></div>${s.fresh ? K.pill(s.fresh + " new", "info") : K.pill(s.state, "mute")}</div>`
          )
          .join("")}
        <div class="o01runs">${(REAL()
          ? []
          : [
              [RUN0, 5, "good"],
              ["Yesterday 07:00", 2, "good"],
              ["Tuesday 07:00", 0, "mute"],
              ["Monday 07:00", 3, "good"]
            ]
        )
          .map(
            ([d, v, t]) =>
              `<span>${K.ic(v ? "circle-check" : "circle-minus")}${d}<b class="num">${v ? "+" + v : "0"}</b></span>`
          )
          .join("")}</div></div></div></section>`;
    }
    function personPanel(/** @type {App} */ K, /** @type {Person} */ p) {
      const s = stp(K, p),
        sk = skipOf(K, p),
        M = data(K).model,
        ok = data(K).scoreOf(p) != null,
        ids = T.state._vis || [],
        at = ids.indexOf(K.idx(p));
      return `<aside class="o01pn person"><header>${K.av(p, 40)}<div class="tt"><b>${K.esc(p.short)}</b><small>${K.esc(p.current)}</small></div>${at > -1 ? `<span class="o01nt-pg num" data-tip="Place in the table as it is sorted and filtered">${at + 1} of ${ids.length}</span>` : ""}${data(K).ringOf(p, 34)}</header>
      <div class="o01pt2${movedCls(K, p, !sk) ? " o01pf-sw" : ""}">${sk ? `<span class="pill t-mute" data-s-pskip>${K.ic("minus")}Skipped</span>` : `<span class="pill t-${STONE[s]}">${K.ic(SIC[s])}${STEPS[s]}</span>`}${noContact(p) ? DNC(K) : ""}<span class="muted">${K.ic("map-pin")}${K.esc(K.city(p))}</span><span class="sp"></span><button class="btn icon sm" data-s-nav="-1" data-tip="Previous  K">${K.ic("chevron-up")}</button><button class="btn icon sm" data-s-nav="1" data-tip="Next  J">${K.ic("chevron-down")}</button><button class="btn icon sm" data-go="o01-profile" data-arg="p=${K.idx(p)}" data-tip="Expand to the full profile">${K.ic("maximize-2")}</button><button class="btn icon sm" data-s-close data-tip="Close  Esc">${K.ic("x")}</button></div>
      <div class="o01pb">${ok && p.reason ? `<p class="o01why">${K.ic("sparkles")}<span>${K.esc(p.reason)}</span></p>` : ""}
        <div class="o01lab">Assessment criteria</div>
        ${
          !ok
            ? M.crit
                .map(
                  c =>
                    `<div class="o01cr"><div class="h"><b data-tip="${K.esc(c.name)}">${K.esc(c.name)}</b></div></div>`
                )
                .join("")
            : M.crit
                .map(c => {
                  const r = M.read(p, c),
                    v = EV[r.status] || EV.not_stated;
                  return `<div class="o01cr" data-s-crow="${c.id}" data-s-g="${v[1] === "good" || v[1] === "info" ? 1 : 0}"><div class="h"><span class="o01mk t-${v[1]}">${K.ic(v[2])}</span><b data-tip="${K.esc(c.name)}">${K.esc(c.name)}</b><span class="sp"></span><span class="o01pts num">${c.must ? lvl(r) : r.v + "/10"}</span><span class="o01sure num" data-tip="How sure ${K.esc(APPBRAND.name)} is of this reading">${saidOf(r)}</span>${c.must ? "" : `<span class="o01pp num" data-tip="Points in the score of 100, at a weight of ${M.S.w[c.id]}%">+${M.pts(p, c).toFixed(1)}</span>`}</div><p>${K.esc(r.ev)}</p></div>`;
                })
                .join("")
        }
        ${
          (p.to_check || []).length
            ? `<div class="o01lab">To check with the person</div><div class="o01sg">${p.to_check
                .slice(0, 3)
                .map(t => `<span class="chip">${K.ic("circle-help")}${K.esc(t)}</span>`)
                .join("")}</div>`
            : ""
        }</div>
      ${sk ? `${sk.reason ? `<p class="o01skr-p${movedCls(K, p, false) ? " o01pf-sw" : ""}" data-s-skr-p><b>Skipped:</b> ${K.esc(sk.reason)}</p>` : ""}<footer class="${movedCls(K, p, false) ? "o01pf-sw" : ""}"><button class="btn" data-s-unskip="${K.idx(p)}">${K.ic("undo-2")}Undo skip</button></footer>` : Q.rs && Q.rs.i === K.idx(p) ? `<footer class="o01rs-pf" data-s-rspanel><div data-s-rsline></div><button class="lnk" data-s-rsundo>Undo</button><button class="btn pri sm" data-s-rssave disabled>Save<span class="kbds"><kbd>↵</kbd></span></button></footer>` : `<footer class="${movedCls(K, p, true) ? "o01pf-sw" : ""}"><button class="btn" data-s-skip="${K.idx(p)}">${K.ic("minus")}Skip${K.kbd("X")}</button><span class="sp"></span><button class="btn" data-s-seq="${K.idx(p)}" ${s >= 2 || pget(K, p, "o01seq") || noContact(p) ? "disabled" : ""} ${noContact(p) ? `data-tip="Marked Do not contact in the CRM"` : ""}>${K.ic("workflow")}Add to a sequence</button><button class="btn pri" data-s-psel="${K.idx(p)}">${K.ic("bookmark")}Select${K.kbd("S")}</button></footer>`}</aside>`;
    }
    /* 4 Dec about 03:00: "Keep as drawn, make sure we can make it AS THOROUGH and COMPOSABLE as the
     app starter table with all the information and the categories and ranking and export and search and all".
     The table itself is O01TABLE (screen-table.js); this page gives it its columns. The funnel stays above.
     REAL: name, photo, place, years, title, company, school, languages, skills and the readings of the criteria.
     SAMPLE: status, sequence, CRM, owner, source, dates, last activity, the saved views. */
    const RUN0 = "Today " + O01CLOCK.todayAt(250);
    const YEAR = 2026,
      LAST = [
        `${STEPS[0]} today`,
        `${STEPS[1]} today`,
        "Invitation sent 2 December",
        `${STEPS[3]} yesterday`,
        "Interview on 2 December",
        "Sent to the client 3 December"
      ];
    const pstOf = pst;
    /* 4 Dec, v3-need: what a person changes is kept on the person in K.D, per need (key: n.id, else the place of the need in X.needs),
     and saved with X.save("data"). With ?nostore=1 (drawings, click tests) it stays in the page, as before. */
    const OFF = !AppStore || AppStore.off;
    const nkey = (/** @type {App} */ K) => {
      const X = data(K),
        n = X.open,
        i = X.needs.indexOf(n);
      return String(n && n.id != null ? n.id : i < 0 ? 0 : i);
    };
    const pget = (
      /** @type {App} */ K,
      /** @type {Person} */ p,
      /** @type {"o01st" | "o01skip" | "o01seq" | "o01bd"} */ f
    ) => (OFF ? Q.mem[f + ":" + K.idx(p)] : p[f] && typeof p[f] === "object" ? p[f][nkey(K)] : undefined);
    const pput = (
      /** @type {App} */ K,
      /** @type {number[]} */ ids,
      /** @type {"o01st" | "o01skip" | "o01seq" | "o01bd"} */ f,
      /** @type {PersonMark} */ v
    ) => {
      ids.forEach((/** @type {number} */ i) => {
        /** @type {{ [mark in typeof f]?: { [needKey: string]: PersonMark } } | undefined} */
        const p = K.P[i];
        if (!p) return;
        if (OFF) Q.mem[f + ":" + i] = v;
        else (p[f] = p[f] && typeof p[f] === "object" && !Array.isArray(p[f]) ? p[f] : {})[nkey(K)] = v;
      });
      if (!OFF) data(K).save("data");
    };
    /* REAL: the last event the app stored for person p on need n (its add, its skip), with its date; a dash when none is stored.
     Never a sentence of the built-in sample (LAST). */
    const atDay = (/** @type {string | number | null | undefined} */ v) => {
      const d = typeof v === "number" || /^\d{4}-\d{2}-\d{2}/.test(String(v || "")) ? new Date(v ?? 0) : null;
      return d && !isNaN(d.getTime()) ? `${d.getDate()} ${MONS[d.getMonth()]} ${d.getFullYear()}` : "";
    };
    const lastOf = (/** @type {App} */ K, /** @type {Need} */ n, /** @type {Person} */ p) => {
      const /** @type {[number, string][]} */ ev = [],
        a = addedOf(n, p),
        s = skipOf(K, p);
      if (a && typeof a === "object" && atDay(a.at)) ev.push([new Date(a.at ?? 0).getTime(), "Added " + atDay(a.at)]);
      if (s && atDay(s.at)) ev.push([new Date(s.at ?? 0).getTime(), "Skipped " + atDay(s.at)]);
      return ev.length ? ev.sort((x, y) => y[0] - x[0])[0][1] : "—";
    };
    const stp = (/** @type {App} */ K, /** @type {Person} */ p) =>
      stepN(
        K,
        data(K).open,
        p,
        nkey(K)
      ); /* lane need-people (L2): the saved step, else the status stored with the add (a.s), else the stage */
    /* the last step set on a person (the client accepts them) fills the open need: its state "filled" with the day, and each of its searches
     stopped (a run going is stopped on the server, a schedule no longer runs); Reopen on the banner makes it run again */
    const fillNeed = (/** @type {App} */ K) => {
      const X = data(K),
        n = X.open;
      if (!n || n.state === "filled" || SHUT(n)) return;
      n.state = "filled";
      n.filledAt = new Date().toISOString();
      searchesOf(X, n).forEach(s => {
        if (runOf(s)) return stopRun(s);
        s.stop = true;
        if (/running|scheduled/i.test(s.state || "")) s.state = "Stopped";
      });
      X.save("searches");
      X.save("needs");
    };
    const setStat = (/** @type {App} */ K, /** @type {number[]} */ ids, /** @type {number} */ s) => {
      pput(K, ids, "o01st", s);
      if (s === STEPS.length - 1 && ids.length && !OFF) fillNeed(K);
    };
    /* Kept per person and per need (o01skip), like the status. */
    const skipOf = (/** @type {App} */ K, /** @type {Person} */ p) => {
      const s = pget(K, p, "o01skip");
      return s && typeof s === "object" ? s : null;
    };
    const reasonText = (/** @type {App} */ K, /** @type {string | Partial<ReasonValue> | null | undefined} */ r) => {
      if (!r) return "";
      if (typeof r === "string") return r.trim();
      const M = data(K).model,
        nm = (/** @type {string} */ id) => {
          const c = M.crit.find(x => x.id === id);
          return c ? c.name : "";
        };
      const t = String(r.text || "").trim();
      if (t) return t;
      const w = (r.weak || []).map(nm).filter(Boolean),
        g = (r.good || []).map(nm).filter(Boolean),
        n = (r.new || []).filter(Boolean);
      return [
        w.length ? "Weak on " + w.join(", ") : "",
        g.length ? "Good on " + g.join(", ") : "",
        n.length ? "Wants " + n.join(", ") : ""
      ]
        .filter(Boolean)
        .join(". ");
    };
    /* The Web Animations API is not stopped by the page's quiet redraw (.o01nd.quiet *), and
     nothing travels under the reduced motion setting or html.still. */
    const still9 = () =>
      document.documentElement.classList.contains("still") ||
      !!(typeof window.matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches);
    function flipRows() {
      if (still9()) return;
      const old = new Map();
      qsa(document, ".o01tb.ppl [data-t-row]").forEach(r => old.set(r.dataset.tRow, r.offsetTop));
      if (!old.size) return;
      const ease = getComputedStyle(document.documentElement).getPropertyValue("--ease").trim() || "ease";
      let n = 0;
      const play = () => {
        let moved = 0;
        qsa(document, ".o01tb.ppl [data-t-row]").forEach(r => {
          const y0 = old.get(r.dataset.tRow);
          if (y0 == null) return;
          const dy = y0 - r.offsetTop;
          if (Math.abs(dy) < 1) return;
          moved++;
          r.animate([{ transform: `translateY(${dy}px)` }, { transform: "none" }], { duration: 180, easing: ease });
        });
        if (!moved && ++n < 4) requestAnimationFrame(play);
      };
      requestAnimationFrame(play);
    }
    /** @param {boolean} [quiet] */
    function skipPeople(
      /** @type {App} */ K,
      /** @type {{ i: number; reason?: string | Partial<ReasonValue> | null }[]} */ list,
      quiet
    ) {
      /* list: [{ i, reason }] */
      flipRows();
      const at = Date.now();
      list.forEach(x => pput(K, [x.i], "o01skip", { reason: reasonText(K, x.reason), at }));
      Q.skipUndo = { ids: list.map(x => x.i), at };
      Q.moved = { ids: new Set(list.map(x => +x.i)), at, un: false };
      if (!quiet)
        skipToast(
          K,
          list.length === 1
            ? "Skipped. The person stays in this need, status Skipped"
            : `${list.length} people skipped. They stay in this need, status Skipped`
        );
    }
    /* judge-need-4 L3: the skipped line goes to the foot of the table, where the app's message (bottom of the window) covered its reason. The message
     of a skip is shown at the top of the page instead (class o01tst-up, lane-need.css), until it goes away */
    function skipToast(/** @type {App} */ K, /** @type {string} */ msg) {
      K.toast(msg, true);
      const t = document.getElementById("toast");
      if (!t) return;
      t.classList.add("o01tst-up");
      const mo = new MutationObserver(() => {
        if (t.classList.contains("on")) return;
        mo.disconnect();
        setTimeout(() => {
          if (!t.classList.contains("on")) t.classList.remove("o01tst-up");
        }, 320);
      }); /* it fades out where it was */
      mo.observe(t, { attributes: true, attributeFilter: ["class"] });
    }
    function unskip(/** @type {App} */ K, /** @type {number[]} */ ids) {
      flipRows();
      pput(K, ids, "o01skip", null);
      Q.moved = { ids: new Set(ids.map(Number)), at: Date.now(), un: true };
    }
    /* The motion stops under the reduced motion setting (screen.css). */
    const movedCls = (/** @type {App} */ K, /** @type {Person} */ p, /** @type {boolean} */ un) => {
      const m = Q.moved;
      return m && !!m.un === !!un && Date.now() - m.at < 900 && m.ids.has(K.idx(p))
        ? un
          ? " o01unsk"
          : " o01skin"
        : "";
    };
    document.addEventListener(
      "click",
      e => {
        const b = near(e, '#toast [data-act="undo"]'),
          u = Q.skipUndo;
        if (!b || !u || Date.now() - u.at > 6000) return;
        e.stopImmediatePropagation();
        e.preventDefault();
        const K = APP;
        Q.skipUndo = null;
        unskip(K, u.ids);
        K.toast("Skip undone");
        again(K);
      },
      true
    );
    /* the people of the open need: a need with a list of people (K.idx) shows those; a new need with nothing found shows no one */
    /* 4 Dec 13:55 (v3-dash finding, decision A): a sample need other than the first has no people list of its own. Its page shows its saved
     figures (the same source as its card, Team, the Dashboard and O01FIG) and no person of another need. */
    const savedOnly = (/** @type {Need} */ n) =>
      !REAL() && !!n && !Array.isArray(n.people) && n.i !== 0 && (n.found || 0) > 0;
    /* The faults H1, H2, M1, M2, L2: the people of a need are kept by IDENTITY, never by their place in K.P (in real mode that list
     is the firm's database: it grows and changes order with every import). One identity per person in the whole app, the Inbox's (screen-inbox.js whoOf):
     "bo:" + the CRM id, else "id:" + the person's id. What a need stores:
       n.people  identities (new) or places (old shape)   n.gone  identities (written in real mode) or places (written in sample mode, old shape)
       n.added   [{ id, s, sc, at }] (People, the person page) or a plain id: the person whose id (or identity) it names, once, with its status s
     A place applies in SAMPLE mode only (the sample's list never changes); in real mode a stored place is read as nothing: nobody is shown, hidden
     or ticked by a guess. Nothing here writes: a load reads the stored need as it is.
     O01NEEDPPL.of(n) is the ONE answer to "who are the people of this need now": the need page (table, counts, side bar, to review, the per-search
     count), the Dashboard, Home and Team (O01FIG.needCounts, screen-dash.js) and the Needs list cards read it. */
    const whoOf = (/** @type {Person} */ p) =>
      !p
        ? null
        : p.bo && p.bo.id != null && p.bo.id !== ""
          ? "bo:" + p.bo.id
          : p.id != null && p.id !== ""
            ? "id:" + p.id
            : null;
    const isWho = (/** @type {string | number} */ v) => typeof v === "string" && /^(bo|id):./.test(v);
    const isPlace = (/** @type {string | number} */ v) =>
      (typeof v === "number" && Number.isInteger(v) && v >= 0) || (typeof v === "string" && /^\d+$/.test(v));
    const keyN = (/** @type {Need} */ n) => {
      const X = O01X,
        i = X && X.needs ? X.needs.indexOf(n) : -1;
      return String(n && n.id != null ? n.id : i < 0 ? 0 : i);
    };
    /* the added entry of person p on need n (any stored shape), or null */
    const addedOf = (/** @type {Need} */ n, /** @type {Person} */ p) => {
      const ad = n && Array.isArray(n.added) ? n.added : null;
      if (!ad || !ad.length || !p) return null;
      const w = whoOf(p),
        id = p.id != null ? String(p.id) : null;
      for (const a of ad) {
        const v = a && typeof a === "object" ? a.who || a.id : a; /* need-found: an entry by identity ({ who }) too */
        if (v == null || v === "") continue;
        if ((isWho(v) && v === w) || (id != null && String(v) === id)) return a;
      }
      return null;
    };
    /* the members of need n now: places in K.P (K.P order), each person once, the removed ones out. null when n is the sample's first need with no list (all of K.P) */
    const members = (/** @type {App} */ K, /** @type {Need} */ n) => {
      if (!n || !K || !K.P) return [];
      const R = REAL(),
        L = Array.isArray(n.people) ? n.people : !R && n.i === 0 ? null : [];
      const pl = new Set(),
        ws = new Set(),
        ids = new Set();
      if (L)
        L.forEach((/** @type {string | number} */ v) => {
          if (isWho(v)) ws.add(v);
          else if (!R && isPlace(v)) pl.add(+v);
        });
      (Array.isArray(n.added) ? n.added : []).forEach(a => {
        const v = a && typeof a === "object" ? a.who || a.id : a;
        if (v == null || v === "") return;
        if (isWho(v)) ws.add(v);
        else ids.add(String(v));
      });
      const g = Array.isArray(n.gone) ? n.gone : [],
        /** @type {Set<string | number | null>} */
        gw = new Set(g.filter(isWho)),
        gp = new Set(R ? [] : g.filter(isPlace).map(Number)),
        /** @type {number[]} */
        out = [];
      K.P.forEach((p, i) => {
        if (!p) return;
        const w = whoOf(p);
        if (!(L === null || pl.has(i) || ws.has(w) || (p.id != null && ids.has(String(p.id))))) return;
        if (gw.has(w) || (p.id != null && gw.has("id:" + p.id)) || gp.has(i)) return;
        out.push(i);
      });
      return out;
    };
    /* the step of person p on need n: the step saved on the person for that need (o01st), else the status stored with the add (a.s), else the stage */
    /** @param {string} [key] */
    const stepN = (/** @type {App} */ K, /** @type {Need} */ n, /** @type {Person} */ p, key) => {
      if (!p) return 0;
      const o =
        OFF && n === data(K).open
          ? Q.mem["o01st:" + K.idx(p)]
          : p.o01st && typeof p.o01st === "object"
            ? p.o01st[key == null ? keyN(n) : key]
            : undefined;
      if (o != null && !isNaN(+o)) return Math.max(0, Math.min(5, +o));
      const a = addedOf(n, p);
      if (a && typeof a === "object" && a.s != null && !isNaN(+a.s)) return Math.max(0, Math.min(5, +a.s));
      return pstOf(K, p);
    };
    /* New: a person still at the first step whom the last run of a search of need n found (its add carries that run), or a found person whose
     record names a search of this need with no run and no list of its own, as the Searches screen counts it (screen-searches.js ownFound) */
    const newIn = (/** @type {App} */ K, /** @type {Need} */ n, /** @type {Person} */ p) => {
      const a = addedOf(n, p);
      if (!a || typeof a !== "object" || stepN(K, n, p) !== 0) return false;
      const X = data(K),
        L = X.searches || [];
      if (a.run) {
        const it = a.sx != null && Number.isInteger(+a.sx) ? L[+a.sx] : null;
        return !!(it && it.run && it.run.id === a.run);
      }
      const nm = p && p.xf ? String(p.search || "").trim() : "",
        k = X.needs ? X.needs.indexOf(n) : -1;
      return (
        !!nm &&
        k >= 0 &&
        L.some(
          it =>
            it &&
            Number(it.need) === k &&
            !it.run &&
            !(Array.isArray(it.pdlPeople) && it.pdlPeople.length) &&
            it.src !== "CRM" &&
            it.src !== "Moonshine" &&
            String(it.name || "").trim() === nm
        )
      );
    };
    const skipN = (/** @type {App} */ K, /** @type {Need} */ n, /** @type {Person} */ p, /** @type {string} */ key) => {
      const s =
        OFF && n === data(K).open
          ? Q.mem["o01skip:" + K.idx(p)]
          : p.o01skip && typeof p.o01skip === "object"
            ? p.o01skip[key == null ? keyN(n) : key]
            : undefined;
      return !!(s && typeof s === "object");
    };
    /* ONE function: the people of need n now. { places, who, all (members, skipped ones too), people (not skipped: the People tab's list), count, review } */
    const needPeople = (/** @type {App} */ K, /** @type {Need} */ n) => {
      K = K || APP;
      const none = { places: [], who: [], all: [], people: [], count: 0, review: 0 };
      if (!n || !K || !K.P) return none;
      if (savedOnly(n))
        return {
          ...none,
          count: Number(n.found) || 0,
          review: Math.max(0, (Number(n.found) || 0) - (Number(n.kept) || 0)),
          saved: true
        };
      const X = data(K),
        k = keyN(n),
        m = members(K, n),
        all = m.map(i => K.P[i]),
        people = n === X.open ? ranked(K) : all.filter(p => !skipN(K, n, p, k));
      return {
        places: people.map((/** @type {Person} */ p) => K.idx(p)),
        who: people.map(whoOf),
        all,
        people,
        count: people.length,
        review: people.filter((/** @type {Person} */ p) => stepN(K, n, p, k) === 0).length
      };
    };
    O01NEEDPPL = {
      who: whoOf,
      of: (/** @type {Need} */ n) => needPeople(APP, n),
      step: (/** @type {Need} */ n, /** @type {Person} */ p) => {
        const K = APP;
        return K ? stepN(K, n, p) : 0;
      },
      isNew: (/** @type {Need} */ n, /** @type {Person} */ p) => {
        const K = APP;
        return !!K && newIn(K, n, p);
      }
    };
    const mine = (/** @type {App} */ K) => {
      const n = data(K).open || {},
        m = members(K, n);
      return m.map(i => K.P[i]);
    };
    /* 4 Dec 14:10: the people figure of a need, the first figure of its funnel: its people on the page, or its saved figure for a sample
     need with no people of its own. The left menu (shell.js line 14) shows it under the open need. */
    const peopleCount = (/** @type {Need} */ n) => needPeople(APP, n).count;
    const reviewCount = (/** @type {Need} */ n) => needPeople(APP, n).review;
    /* 4 Dec 14:10, for other screens (v3-dash): open a need by its key and go to its page.
     O01NEED.key(n) -> the key of a need (n.id, else "client|title"); O01NEED.open(key or place) -> true when opened;
     O01NEED.count(n) -> the people figure above */
    O01NEED = {
      key: (/** @type {Need} */ n) => NKEY(n),
      navigationKey,
      count: (/** @type {Need} */ n) => peopleCount(n || (O01X || {}).open),
      /* 6 Dec, for the side bar: the people of a need at Sourced (the filter "To review" opens), and the days left to a closing date by this page's own reckoning */
      review: (/** @type {Need} */ n) => reviewCount(n || (O01X || {}).open),
      days: s => daysLeft(s),
      /* yes-reason (Y8): true while a search of the need is running (this page's own rule: runOf of its searches) */
      running: (/** @type {Need} */ n) => {
        const K = APP;
        if (!K || !n) return false;
        try {
          return searchesOf(data(K), n).some(s => !!runOf(s));
        } catch (e) {
          return false;
        }
      },
      open(k) {
        const K = APP;
        if (!K) return false;
        const X = data(K),
          i = typeof k === "number" ? k : findNeed(X.needs, String(k));
        if (!X.needs[i]) return false;
        X.ui.open = i;
        X.open = X.needs[i];
        X.ui.openKey = navigationKey(X.open);
        X.save("ui");
        keepOpen(X);
        K.go("o01-need");
        setTimeout(menuNeed, 0);
        return true;
      }
    };
    document.addEventListener(
      "click",
      e => {
        const b = near(e, '[data-go="o01-criteria"]');
        if (!b || b.closest("#view .scr")) return;
        const K = APP;
        if (!K || !document.querySelector("#view .scr.v-o01-need")) return;
        const X = data(K),
          n = X.open;
        if (n && n.state !== "filled" && !SHUT(n) && critOkN(X) && peopleCount(n) > 0) shared.O01CRGO = Date.now();
      },
      true
    );
    /* 4 Dec 14:15, asked by v3-dash: the short name of the same opener, by place or by key */
    O01NEEDOPEN = k => O01NEED.open(k);
    /*
     The three dots of a need (Needs cards, Needs table, side bar) open one menu: Open the need, Pause (Resume) the searches, Close the need…; on a closed
     need: Open the need, Reopen. "Close the need…", "Close need" (the need page) and "Close N needs…" (the bar of the ticked) open one popup that asks
     how it ended. On confirm each need is stored closed: n.state = "closed" and n.closed = { outcome, label, note, day, at, by, was } (was: the state
     it had, which Undo restores). Nothing is sent to CRM: the need document is saved as for any change (X.save("needs")). */
    const OUTS = [
      ["us", "Filled by us", "Filled by us", "ink"],
      ["other", "Filled by someone else", "Lost", "mute"],
      ["cancelled", "Cancelled by the client", "Cancelled", "mute"],
      ["priority", "No longer a priority", "Closed", "mute"]
    ];
    const dayShort = (/** @type {string | null | undefined} */ v) => {
      const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(v || ""));
      return m ? `${+m[3]} ${MONS[+m[2] - 1].slice(0, 3)}` : "";
    };
    const todayIso = () => {
      const d = new Date();
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    };
    const closedPill = (/** @type {App} */ K, /** @type {Need} */ n) => {
      const c = n.closed || {},
        o = OUTS.find(x => x[0] === c.outcome) || OUTS[3],
        d = dayShort(c.day);
      return `<span class="pill t-${o[3]} o01nx-pill" data-nx-out="${o[0]}">${K.esc(o[2] + (d ? " · " + d : ""))}</span>`;
    };
    const meName = () => {
      const T = O01TEAM,
        m = T && typeof T.me === "function" ? T.me() : null,
        M0 = O01ME || {};
      return String((REAL() ? M0.name : m && m.n) || (m && m.n) || M0.name || "Signed-in person").trim();
    };
    const onNeedPage = () => !!document.querySelector("#view .scr.v-o01-need");
    const redrawAll = (/** @type {App} */ K) => {
      if (onNeedPage()) again(K);
      else K.redraw();
      if (O01SIDEBAR && O01SIDEBAR.sync) O01SIDEBAR.sync();
    };
    /* the list's exit: each card, table line and side bar line of the needs fades and lifts away, then the lists are drawn again (no motion when still) */
    function leave(/** @type {App} */ K, /** @type {Need[]} */ ns, /** @type {() => void} */ done) {
      const X = data(K),
        /** @type {HTMLElement[]} */
        els = [];
      ns.forEach((/** @type {Need} */ n) => {
        const i = X.needs.indexOf(n);
        if (!onNeedPage()) qsa(document, `#view [data-s-need="${i}"]`).forEach(el => els.push(el));
        const sl = one(document, `.side .o01cl-n[data-sb-n="${CSS.escape(navigationKey(n))}"]`);
        if (sl) {
          els.push(sl);
          const nx = sl.nextElementSibling;
          if (nx instanceof HTMLElement && nx.classList.contains("o01cl-i")) els.push(nx);
        }
      });
      if (still() || !els.length || !els[0].animate) return done();
      els.forEach(el => {
        el.style.pointerEvents = "none";
        el.animate(
          [
            { opacity: 1, transform: "none" },
            { opacity: 0, transform: "translateY(-6px) scale(.97)" }
          ],
          { duration: 200, easing: EASE, fill: "forwards" }
        );
      });
      setTimeout(done, 210);
    }
    /** @param {NeedUndo[] | null} [undo] */
    function toastUndo(/** @type {App} */ K, /** @type {string} */ msg, undo) {
      const el = document.getElementById("toast");
      if (!el) return K.toast(msg);
      NX.undo = undo || null;
      el.innerHTML = `<span>${K.esc(msg)}</span>${undo ? `<button type="button" data-nx-undo>Undo</button>` : ""}`;
      el.classList.add("on");
      clearTimeout(NX.tt);
      NX.tt = setTimeout(() => el.classList.remove("on"), 6000);
    }
    function closeNeeds(
      /** @type {App} */ K,
      /** @type {Need[]} */ ns,
      /** @type {string} */ outcome,
      /** @type {string | null | undefined} */ note
    ) {
      const X = data(K),
        o = OUTS.find(x => x[0] === outcome);
      if (!o || !ns.length) return;
      const undo = ns.map((/** @type {Need} */ n) => ({
          n,
          state: n.state,
          closed: n.closed,
          had: Object.hasOwn(n, "closed")
        })),
        day = todayIso(),
        at = new Date().toISOString(),
        by = meName();
      leave(K, ns, () => {
        ns.forEach((/** @type {Need} */ n) => {
          searchesOf(X, n).filter(runOf).forEach(stopRun);
          n.closed = {
            outcome: o[0],
            label: o[1],
            note: String(note || "").trim(),
            day,
            at,
            by,
            was: n.state || "running"
          };
          n.state = "closed";
          NX.tick.delete(X.needs.indexOf(n));
        });
        X.save("needs");
        redrawAll(K);
        toastUndo(
          K,
          ns.length === 1 ? "Need closed. It is under Closed." : `${ns.length} needs closed. They are under Closed.`,
          undo
        );
      });
    }
    function reopenNeeds(/** @type {App} */ K, /** @type {Need[]} */ ns) {
      const X = data(K);
      if (!ns.length) return;
      const undo = ns.map((/** @type {Need} */ n) => ({
        n,
        state: n.state,
        closed: n.closed,
        had: Object.hasOwn(n, "closed")
      }));
      ns.forEach((/** @type {Need} */ n) => {
        const w =
          n.closed && typeof n.closed.was === "string" && n.closed.was && n.closed.was !== "closed"
            ? n.closed.was
            : "running";
        n.state = w;
        delete n.closed;
      });
      X.save("needs");
      redrawAll(K);
      toastUndo(
        K,
        ns.length === 1 ? "Need reopened. It is under Open." : `${ns.length} needs reopened. They are under Open.`,
        undo
      );
    }
    function undoLast(/** @type {App} */ K) {
      const u = NX.undo;
      if (!u) return;
      NX.undo = null;
      const X = data(K);
      u.forEach(x => {
        x.n.state = x.state;
        if (x.had) x.n.closed = x.closed;
        else delete x.n.closed;
      });
      X.save("needs");
      redrawAll(K);
      const el = document.getElementById("toast");
      if (el) el.classList.remove("on");
      K.toast("Undone");
    }
    function setPause(/** @type {App} */ K, /** @type {Need[]} */ ns, /** @type {boolean} */ on) {
      const X = data(K);
      ns.forEach((/** @type {Need} */ n) => {
        if (!SHUT(n)) n.state = on ? "paused" : "running";
      });
      X.save("needs");
      redrawAll(K);
      K.toast(
        on
          ? ns.length === 1
            ? "Need paused: its searches stop"
            : `${ns.length} needs paused: their searches stop`
          : "Need open: its searches run again"
      );
    }
    /* store.js calls this rule (AppStore.rule) when a save of the
     needs ("x.needs") meets a newer stored version, before its three-way merge. It decides two fields of each need, state and closed, together:
     - this page closed or reopened the need itself (its open state or its close record differs from what it read): its state and record win whole;
     - else, the stored need is closed: the stored state and record win, whatever this page changed in its state; when this page had changed the
       state (a pause, a resume), the person is told in the toast "<need> was closed by <who> at <time>. Your change was not kept.";
     - else (the stored need is open): today's merge, which already takes the other tab's reopen when this page did not change the state.
     Every other field of a need, and every other need, keeps today's merge. A need is matched by its id, else by its title and client. Read through the
     data layer only (X.needOpen). Once the merged list is in place, a need whose open state changed is drawn again at once (Needs, its page, side bar). */
    const twin = (/** @type {Need} */ a, /** @type {Need} */ b) => {
      const F = AppStore && AppStore.NID;
      if (!a || !b || typeof a !== "object" || typeof b !== "object") return false;
      if (F && a[F] != null && b[F] != null)
        return a[F] === b[F]; /* run-chips (fourth read): two needs with uids are the same need only by uid */
      return a.id != null || b.id != null ? a.id === b.id : a.need === b.need && a.client === b.client;
    };
    const hhmm = (/** @type {string | number | null | undefined} */ v) => {
      const d = new Date(v || "");
      return isNaN(d.getTime())
        ? ""
        : `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
    };
    function closeRule(/** @type {Need[]} */ base, /** @type {Need[]} */ mine, /** @type {Need[]} */ theirs) {
      const X = O01X;
      if (!X || !X.needOpen || !Array.isArray(mine) || !Array.isArray(theirs)) return null;
      const sig = (/** @type {Need} */ n) => (X.needOpen(n) ? "open" : JSON.stringify(n.closed || null)),
        /** @type {{ need: string; by: string; at: string }[]} */
        lost = [];
      let moved = false;
      const find = (/** @type {Need[] | null | undefined} */ L, /** @type {Need} */ n, /** @type {number} */ i) =>
        !Array.isArray(L) ? undefined : twin(L[i], n) ? L[i] : L.find(x => twin(x, n));
      mine.forEach((m, i) => {
        const t = find(theirs, m, i),
          b = find(base, m, i);
        if (!t || (sig(m) === sig(t) && m.state === t.state)) return;
        if (b && sig(m) !== sig(b)) {
          b.state = t.state;
          if (t.closed === undefined) delete b.closed;
          else b.closed = JSON.parse(JSON.stringify(t.closed));
          return;
        } /* its own close or reopen */
        if (X.needOpen(m) !== X.needOpen(t)) moved = true;
        if (X.needOpen(t)) {
          if (!b) {
            m.state = t.state;
            delete m.closed;
          }
          return;
        } /* the other tab's reopen: today's merge takes it; with no copy read, it is taken here */
        if (!b || m.state !== b.state)
          lost.push({ need: m.need, by: (t.closed && t.closed.by) || "someone", at: hhmm(t.closed && t.closed.at) });
        m.state = t.state;
        m.closed = JSON.parse(JSON.stringify(t.closed || {}));
        moved = true;
      });
      if (!moved && !lost.length) return null;
      return () => {
        const K = APP;
        if (!K) return;
        redrawAll(K);
        if (lost.length) {
          const l = lost[0];
          toastUndo(
            K,
            `${l.need} was closed by ${l.by}${l.at ? " at " + l.at : ""}. Your change was not kept.${lost.length > 1 ? ` (${lost.length - 1} more need${lost.length > 2 ? "s" : ""} too.)` : ""}`,
            null
          );
        }
      };
    }
    /* Everything that names a need by its place follows it, before the merged list is saved:
     the need's own i, the `need` of each search, task, inbox item and sequence (an integer place), x.ui.open (found again by x.ui.openKey, the stable
     key), the keys of ui.needpage.cal that are a place. The page then draws again from the merged documents, says so in one quiet line, and never
     keeps showing a need that is not stored (no open need left: the Needs page). */
    /* The stored list keeps its order and loses nothing; this page's changes land on the stored
     need with the same uid; its new needs go at the end; a need the store no longer holds is dropped and this page's pointers to it name no need.
     The one-time ids (data.js gives each stored need without a uid one at load, X.uidNew): when that save meets another page's ids for the same
     old list, this page throws its own away and takes the stored ones (the list is never reordered, so place i of the old list is place i there). */
    function placesRule(/** @type {Need[]} */ base, /** @type {Need[]} */ mine, /** @type {Need[]} */ theirs) {
      const after0 = closeRule(base, mine, theirs),
        ST = AppStore,
        X = O01X;
      if (!Array.isArray(mine) || !Array.isArray(theirs) || !ST || typeof ST.keepById !== "function") return after0;
      if (!Array.isArray(base)) base = [];
      const F = ST.NID,
        idOf = (/** @type {Need} */ n) => (n && typeof n === "object" && n[F] != null ? n[F] : null),
        have = new Set(theirs.map(idOf).filter(v => v != null)),
        fresh = typeof ST.fresh === "function" ? ST.fresh() : X && X.uidNew instanceof Set ? X.uidNew : new Set();
      mine.forEach((m, i) => {
        const k = idOf(m);
        if (k == null || !fresh.has(k) || have.has(k) || !base[i] || idOf(base[i]) != null)
          return; /* only a need this page READ without a uid */
        /*
         When it already has a uid (another new page gave it first), this page takes that uid; else it gets this page's uid (the only field added). */
        /** @type {Set<string | null>} */
        const mineIds = new Set(mine.map(idOf).filter(v => v != null)),
          like = (/** @type {Need} */ x) =>
            x &&
            typeof x === "object" &&
            (idOf(x) == null || !mineIds.has(idOf(x)) || idOf(x) === k) &&
            !x.__claimed &&
            (JSON.stringify(Object.assign({}, x, { [F]: undefined })) ===
              JSON.stringify(Object.assign({}, base[i], { [F]: undefined })) ||
              (x.client === base[i].client && x.need === base[i].need));
        const t0 = theirs[i],
          c = like(t0) ? [t0] : theirs.filter(like),
          t = c.length === 1 ? c[0] : null;
        fresh.delete(k);
        if (!t) {
          base[i][F] = k;
          return;
        }
        Object.defineProperty(t, "__claimed", { value: true, enumerable: false, configurable: true });
        const tk = idOf(t);
        if (tk != null) {
          m[F] = tk;
          base[i][F] = tk;
        } else {
          base[i][F] = k;
          t[F] = k;
        }
      });
      const len = mine.length,
        { merged, map, added } = ST.keepById(base, mine, theirs, idOf);
      mine.splice(0, mine.length, ...merged);
      base.splice(0, base.length, ...JSON.parse(JSON.stringify(theirs)));
      return () => {
        if (after0) after0();
        placesAfter(map, len, added);
      };
    }
    /* the items that name a need: a list (x.searches, x.tasks), the entries of x.inbox ({ c: { <conversation id>: { need, ... } } }, screen-inbox.js) and
     the sequences of x.sequences ({ list: [{ need, ... }] }, screen-sequences.js) */
    const itemsOf = (/** @type {string} */ key, /** @type {ItemDoc} */ D) =>
      Array.isArray(D)
        ? D
        : D && typeof D === "object"
          ? key === "x.inbox" && D.c && typeof D.c === "object"
            ? Object.values(D.c)
            : key === "x.sequences" && Array.isArray(D.list)
              ? D.list
              : []
          : [];
    /** @type {Map<string, number>} */
    const FOREIGN =
      new Map(); /* JSON of an item -> how many copies of it in this page's document came from the store (an item equal to one of the page's own: only the extra copies are foreign; equal copies are interchangeable) */
    function pointerRule(/** @type {string} */ key) {
      return (/** @type {ItemDoc} */ base, /** @type {ItemDoc} */ mine) => {
        const ownN = new Map();
        itemsOf(key, mine).forEach(x => {
          const j = JSON.stringify(x);
          ownN.set(j, (ownN.get(j) || 0) + 1);
        });
        return () => {
          const ST = AppStore;
          if (!ST) return;
          const cnt = new Map();
          itemsOf(key, ST.get(key)).forEach(x => {
            const j = JSON.stringify(x);
            cnt.set(j, (cnt.get(j) || 0) + 1);
          });
          cnt.forEach((c, j) => {
            const f = c - (ownN.get(j) || 0);
            if (f > 0) FOREIGN.set(j, Math.max(FOREIGN.get(j) || 0, f));
          });
        };
      };
    }
    placesRule.ids = true; /* store.js put(): every need leaves with a uid (fourth read) */
    placesRule.emptyBase = true;
    function navigationKey(/** @type {Need} */ n) {
      return n?.uid ? "uid:" + n.uid : NKEY(n);
    }
    /**
     * @param {Need[]} list
     * @param {string} key
     * @param {number | null} [previous]
     */
    function findNeed(list, key, previous) {
      const exact = list.findIndex((/** @type {Need} */ n) => n && navigationKey(n) === key);
      if (exact !== -1) return exact;
      // Older selections used client and title. Prefer the saved position if it still matches.
      if (previous != null && list[previous] && NKEY(list[previous]) === key) return Number(previous);
      return list.findIndex((/** @type {Need} */ n) => n && NKEY(n) === key);
    }
    const placeOf = (/** @type {string | number | null | undefined} */ v) =>
      typeof v === "number" && Number.isInteger(v) && v >= 0
        ? v
        : typeof v === "string" && /^\d+$/.test(v)
          ? +v
          : null; /* a place written as a number or as a string like "3" */
    function placesAfter(
      /** @type {Map<number, number | null>} */ map,
      /** @type {number} */ len,
      /** @type {Set<number>} */ added
    ) {
      const K = APP,
        X = K ? data(K) : O01X,
        ST = AppStore;
      if (!X || !ST) return;
      const raw = ST.get("x.needs"),
        list = Array.isArray(raw) ? raw : [];
      const moved = [...map].some(([i, j]) => i !== j) || list.length !== len;
      if (!moved) return;
      /* only this page's own new needs carry a new place: no stored need is renumbered */
      map.forEach((/** @type {number | null} */ j, /** @type {number} */ i) => {
        const n = j == null ? null : list[j];
        if (added.has(i) && n && typeof n === "object" && Number.isInteger(n.i) && n.i !== j) n.i = j;
      });
      /* the items that name a need: a list (x.searches, x.tasks), the entries of x.inbox ({ c: { <conversation id>: { need, ... } } }, screen-inbox.js) and
       the sequences of x.sequences ({ list: [{ need, ... }] }, screen-sequences.js); only a document this page has read (one it never read is left as stored) */
      ["x.searches", "x.tasks", "x.inbox", "x.sequences"].forEach(key => {
        if (!ST.keys().includes(key)) return;
        const L = itemsOf(key, ST.get(key));
        if (!L.length) return;
        let ch = false;
        const skip = new Map(FOREIGN);
        L.forEach(s => {
          if (!s || typeof s !== "object") return;
          const js = JSON.stringify(s);
          if ((skip.get(js) || 0) > 0) {
            skip.set(js, (skip.get(js) || 0) - 1);
            return;
          }
          const at = placeOf(s.need);
          if (at == null || !map.has(at))
            return; /* not a place, or a place of the stored list this page never read: it does not move */
          const j = map.get(at);
          if (j !== at || typeof s.need !== "number") {
            s.need = j;
            ch = true;
          }
        });
        if (ch) ST.save(key);
      });
      {
        const P =
          UIP(); /* read from the store when no screen of this page read it yet (a stale key would stay stored) */
        if (P && P.cal && typeof P.cal === "object") {
          /** @type {{ [needKey: string]: boolean }} */
          const c = {};
          let ch = false;
          Object.keys(P.cal).forEach(k => {
            const at = /^\d+$/.test(k) ? +k : null;
            if (at == null || !map.has(at)) {
              c[k] = P.cal[k];
              return;
            }
            ch = true;
            if (map.get(at) != null) c[String(map.get(at))] = P.cal[k]; /* a vanished need's key is removed */
          });
          if (ch) {
            P.cal = c;
            ST.save("ui.needpage");
          }
        }
      }
      const oldOpen = +X.ui.open,
        byKey = X.ui.openKey ? findNeed(list, X.ui.openKey, map.get(oldOpen)) : -1,
        j = byKey > -1 ? byKey : (map.get(oldOpen) ?? -1),
        n = j > -1 ? X.needs[j] : null;
      if (n) {
        X.ui.open = j;
        X.ui.openKey = navigationKey(n);
        X.open = n;
      } else {
        const f = X.needs.findIndex(Boolean);
        X.ui.open = f < 0 ? 0 : f;
        X.open = X.needs[f]; /* no need at all: none is open */
        X.ui.openKey = X.open ? navigationKey(X.open) : "";
      }
      X.save("ui");
      if (!K) return;
      setTimeout(() => {
        if (onNeedPage() && !n) K.go("o01-needs");
        else redrawAll(K);
        K.toast("The list of needs changed elsewhere. This page now shows what is stored.");
      });
    }
    if (AppStore && typeof AppStore.rule === "function") AppStore.rule("x.needs", placesRule);
    if (AppStore && typeof AppStore.rule === "function")
      ["x.searches", "x.tasks", "x.inbox", "x.sequences"].forEach(k => AppStore.rule(k, pointerRule(k)));
    /* the menu of three dots: the app's own menu (o01nt-pop o01nt-menu, lane-need.css), placed under its button; Escape, a click outside or a scroll closes it */
    /** @param {boolean} [back] */
    function closeMenu(back) {
      const m = NX.menu;
      if (!m) return;
      NX.menu = null;
      m.el.remove();
      m.anchor.setAttribute("aria-expanded", "false");
      m.anchor.classList.remove("on");
      if (back && m.anchor.isConnected && (m.anchor instanceof HTMLElement || m.anchor instanceof SVGElement))
        m.anchor.focus();
    }
    /* the menu stays under its button while the page scrolls; it closes when the button leaves the window */
    function placeMenu() {
      const m = NX.menu;
      if (!m) return;
      const el = m.el,
        anchor = m.anchor,
        r = anchor.getBoundingClientRect(),
        w = el.offsetWidth,
        h = el.offsetHeight,
        side = !!anchor.closest(".side");
      if (!anchor.isConnected || r.bottom < 0 || r.top > innerHeight) return closeMenu(false);
      let left = side ? r.left - 8 : r.right - w,
        top = r.bottom + 6;
      if (top + h > innerHeight - 8) top = Math.max(8, r.top - h - 6);
      el.style.left = Math.round(Math.max(8, Math.min(innerWidth - w - 8, left))) + "px";
      el.style.top = Math.round(top) + "px";
    }
    function openMenu(/** @type {App} */ K, /** @type {Element} */ anchor, /** @type {Need} */ n) {
      const was = NX.menu && NX.menu.anchor === anchor;
      closeMenu();
      if (was) return;
      const closed = SHUT(n),
        paused = n.state === "paused",
        el = document.createElement("div");
      const it = (/** @type {string} */ k, /** @type {string} */ ic, /** @type {string} */ t) =>
        `<button type="button" role="menuitem" data-nx-do="${k}">${K.ic(ic)}<span>${t}</span></button>`;
      el.className = "o01nt-pop o01nt-menu o01nx-menu";
      el.setAttribute("role", "menu");
      el.setAttribute("aria-label", "Actions on " + String(n.need || "the need"));
      el.dataset.nxMenu = "";
      el.innerHTML = closed
        ? it("open", "external-link", "Open the need") + it("reopen", "rotate-ccw", "Reopen")
        : it("open", "external-link", "Open the need") +
          it(
            paused ? "resume" : "pause",
            paused ? "play" : "pause",
            paused ? "Resume the searches" : "Pause the searches"
          ) +
          `<hr>` +
          it("close", "circle-check", "Close the need…");
      document.body.appendChild(el);
      K.icons();
      NX.menu = { el, anchor, n };
      anchor.setAttribute("aria-expanded", "true");
      anchor.classList.add("on");
      placeMenu();
      el.addEventListener("click", e => {
        const b = near(e, "[data-nx-do]");
        if (!b) return;
        e.stopPropagation();
        const k = b.dataset.nxDo;
        closeMenu(false);
        if (k === "open") return O01NEED.open(navigationKey(n));
        if (k === "pause" || k === "resume") return setPause(K, [n], k === "pause");
        if (k === "close") return askClose(K, [n], anchor);
        if (k === "reopen") return reopenNeeds(K, [n]);
      });
      const first = el.querySelector("button");
      if (first) first.focus({ preventScroll: true });
    }
    /* the popup (the app's standard popup: .o01ov is lifted to the top layer by shell.js, its backdrop darkens and blurs the whole window) */
    function closePop() {
      const p = NX.pop;
      if (!p) return;
      NX.pop = null;
      const el = p.el;
      el.classList.add("o01nx-out");
      setTimeout(() => el.remove(), still() ? 0 : 120);
      if (p.back && p.back.isConnected && (p.back instanceof HTMLElement || p.back instanceof SVGElement))
        p.back.focus({ preventScroll: true });
    }
    /** @param {Element | null} [back] */
    function askClose(/** @type {App} */ K, /** @type {Need[]} */ ns, back) {
      closeMenu();
      closePop();
      ns = ns.filter((/** @type {Need} */ n) => n && !SHUT(n));
      if (!ns.length) return;
      const one = ns.length === 1,
        title = one ? `Close ${ns[0].need}?` : `Close ${ns.length} needs?`,
        w = document.createElement("div");
      w.className = "o01ov o01nx-ov";
      w.dataset.nxPop = "";
      w.innerHTML = `<div class="o01sheet o01nx-pop" role="dialog" aria-modal="true" aria-labelledby="o01nx-t"><header><h2 id="o01nx-t">${K.esc(title)}</h2><span class="sp"></span><button type="button" class="btn icon sm" data-nx-x aria-label="Cancel" data-tip="Cancel  Esc">${K.ic("x")}</button></header>
      <div class="o01nx-bd"><div role="radiogroup" aria-labelledby="o01nx-q"><span class="o01nx-lab" id="o01nx-q">How did it end?</span><div class="o01nx-rows">${OUTS.map(o => `<label class="o01nx-r"><input type="radio" name="o01nx-out" value="${o[0]}" data-nx-out><i class="o01nx-rd" aria-hidden="true"></i><span>${o[1]}</span></label>`).join("")}</div></div>
      <label class="o01nx-f"><span class="o01nx-lab">Note, if you want</span><textarea data-nx-note rows="2" placeholder="For example: the client hired through another firm."></textarea></label></div>
      <footer><small>${K.ic("database")}The CRM is not changed.</small><button type="button" class="btn" data-nx-x>Cancel</button><button type="button" class="btn pri" data-nx-ok disabled>${one ? "Close the need" : `Close ${ns.length} needs`}</button></footer></div>`;
      document.body.appendChild(w);
      K.icons();
      NX.pop = { el: w, ns, back: back || document.activeElement };
      const ok = must(w, "[data-nx-ok]", HTMLButtonElement),
        pick = () => w.querySelector("[data-nx-out]:checked");
      w.addEventListener("change", () => {
        ok.disabled = !pick();
        w.querySelectorAll(".o01nx-r").forEach(l => l.classList.toggle("on", !!l.querySelector("input:checked")));
      });
      w.addEventListener("click", e => {
        if (e.target === w || near(e, "[data-nx-x]")) {
          e.stopPropagation();
          return closePop();
        }
        if (near(e, "[data-nx-ok]")) {
          e.stopPropagation();
          confirmPop(K);
        }
      });
      setTimeout(() => {
        /** @type {HTMLElement | null} */
        const r = w.querySelector("[data-nx-out]");
        if (r && NX.pop && NX.pop.el === w) r.focus({ preventScroll: true });
      }, 30);
    }
    function confirmPop(/** @type {App} */ K) {
      const p = NX.pop;
      if (!p) return;
      /** @type {HTMLInputElement | null} */
      const c = p.el.querySelector("[data-nx-out]:checked");
      if (!c) return;
      const noteEl = p.el.querySelector("[data-nx-note]");
      const note = (noteEl instanceof HTMLTextAreaElement ? noteEl.value : "") || "";
      p.back = null;
      closePop();
      closeNeeds(K, p.ns, c.value, note);
    }
    /* keys: the popup and the menu answer before the page and the kit (this file loads before them); Enter confirms when the button is on */
    document.addEventListener(
      "keydown",
      e => {
        const K = APP;
        if (!K) return;
        if (NX.pop) {
          e.stopImmediatePropagation();
          const el = NX.pop.el;
          if (e.key === "Escape") {
            e.preventDefault();
            return closePop();
          }
          if (e.key === "Enter" && !e.shiftKey) {
            e.preventDefault();
            if (!must(el, "[data-nx-ok]", HTMLButtonElement).disabled) confirmPop(K);
            return;
          }
          if (e.key === "Tab") {
            const r0 = el.querySelector("[data-nx-out]:checked") || el.querySelector("[data-nx-out]"),
              f = [...qsa(el, "[data-nx-x],[data-nx-out],textarea,[data-nx-ok]:not([disabled])")].filter(
                x => !x.matches("[data-nx-out]") || x === r0
              ),
              i = f.findIndex(x => x === document.activeElement);
            if (i < 0 || (!e.shiftKey && i === f.length - 1) || (e.shiftKey && i === 0)) {
              e.preventDefault();
              f[e.shiftKey ? (i <= 0 ? f.length - 1 : i - 1) : i < 0 || i === f.length - 1 ? 0 : i + 1].focus();
            }
          }
          return;
        }
        if (NX.menu) {
          const bs = [...NX.menu.el.querySelectorAll("button")],
            i = bs.findIndex(x => x === document.activeElement);
          if (e.key === "Escape") {
            e.stopImmediatePropagation();
            e.preventDefault();
            return closeMenu(true);
          }
          if (e.key === "ArrowDown" || e.key === "ArrowUp") {
            e.stopImmediatePropagation();
            e.preventDefault();
            const j = (i + (e.key === "ArrowDown" ? 1 : -1) + bs.length) % bs.length;
            return bs[j].focus();
          }
          if (e.key === "Tab") return closeMenu(false);
          if (i > -1) e.stopImmediatePropagation(); /* a letter in the menu is not a shortcut of the page */
          return;
        }
        if (
          e.key === "Escape" &&
          NX.tick.size &&
          !(e.target instanceof Element && /TEXTAREA|SELECT/.test(e.target.tagName)) &&
          !(e.target instanceof Element && e.target.tagName === "INPUT" && !hit(e, "[data-nx-tick]"))
        ) {
          /** @type {HTMLElement | null} */
          const v = document.querySelector("#view .scr.v-o01-needs");
          if (v) {
            e.stopImmediatePropagation();
            e.preventDefault();
            NX.tick.clear();
            paintBulk(v, K);
            qsa(v, "[data-nx-tick]").forEach(c => {
              if (c instanceof HTMLInputElement) c.checked = false;
            });
          }
        }
      },
      true
    );
    document.addEventListener(
      "pointerdown",
      e => {
        if (NX.menu && !near(e, "[data-nx-menu]") && !(near(e, "[data-nx-dots],[data-sb-dots]") === NX.menu.anchor))
          closeMenu(false);
      },
      true
    );
    addEventListener(
      "scroll",
      e => {
        if (NX.menu && !(e.target && near(e, "[data-nx-menu]"))) placeMenu();
      },
      true
    );
    addEventListener("resize", () => closeMenu(false));
    document.addEventListener(
      "click",
      e => {
        const b = near(e, "[data-nx-undo]");
        if (!b) return;
        e.stopPropagation();
        const K = APP;
        if (K) undoLast(K);
      },
      true
    );
    /* the clicks of the Needs list: the three dots, the tick boxes, the bar of the ticked and Reopen; true when the click was one of them */
    function paintBulk(/** @type {HTMLElement} */ root, /** @type {App} */ K) {
      const X = data(K),
        /** @type {HTMLElement | null} */
        old = root.querySelector("[data-nx-bulk]");
      if (!old) return;
      const t = document.createElement("template");
      t.innerHTML = bulkBar(K, X);
      const nw = t.content.firstElementChild;
      if (!(nw instanceof HTMLElement)) return;
      const was = !old.hidden;
      old.replaceWith(nw);
      K.icons();
      if (!nw.hidden && !was && !still() && nw.animate)
        nw.animate(
          [
            { opacity: 0, transform: "translateY(-4px)" },
            { opacity: 1, transform: "none" }
          ],
          { duration: 160, easing: EASE }
        );
      qsa(root, ".o01nx-tb [data-s-need]").forEach(a =>
        a.classList.toggle("o01nx-sel", NX.tick.has(Number(a.dataset.sNeed)))
      );
    }
    function nxListClick(/** @type {MouseEvent} */ e, /** @type {App} */ K, /** @type {HTMLElement} */ root) {
      if (e.__nx) return true; /* the list may hold this listener more than once after redraws: one click acts once */
      const X = data(K),
        t = near(
          e,
          "[data-nx-dots],[data-nx-tick],[data-nx-reopen],[data-nx-bpause],[data-nx-bclose],[data-nx-bx],.o01nx-tkc"
        );
      if (!t) return false;
      e.__nx = true;
      if (t.matches(".o01nx-tkc")) {
        if (!t.querySelector("[data-nx-tick]")) return false;
        if (e.target === t) must(t, "[data-nx-tick]", HTMLElement).click();
        e.stopPropagation();
        return true;
      }
      if (t.dataset.nxTick != null) {
        e.stopPropagation();
        const i = +t.dataset.nxTick;
        if (t instanceof HTMLInputElement && t.checked) NX.tick.add(i);
        else NX.tick.delete(i);
        paintBulk(root, K);
        return true;
      }
      e.preventDefault();
      e.stopPropagation();
      if (t.dataset.nxDots != null) {
        const n = X.needs[+t.dataset.nxDots];
        if (n) openMenu(K, t, n);
        return true;
      }
      if (t.dataset.nxReopen != null) {
        const n = X.needs[+t.dataset.nxReopen];
        if (n) reopenNeeds(K, [n]);
        return true;
      }
      const ns = [...NX.tick].map(i => X.needs[i]).filter(n => n && !SHUT(n));
      if (t.hasAttribute("data-nx-bpause")) {
        NX.tick.clear();
        setPause(K, ns, true);
        return true;
      }
      if (t.hasAttribute("data-nx-bclose")) {
        askClose(K, ns, t);
        return true;
      }
      if (t.hasAttribute("data-nx-bx")) {
        NX.tick.clear();
        paintBulk(root, K);
        qsa(root, "[data-nx-tick]").forEach(c => {
          if (c instanceof HTMLInputElement) c.checked = false;
        });
        return true;
      }
      return true;
    }
    /* for the side bar (shell.js): the same menu on a need's line */
    O01NEEDCLOSE = {
      menu: (anchor, /** @type {Need} */ n) => {
        const K = APP;
        if (K && anchor && n) openMenu(K, anchor, n);
      },
      ask: ns => {
        const K = APP;
        if (K) askClose(K, ns);
      },
      reopen: ns => {
        const K = APP;
        if (K) reopenNeeds(K, ns);
      },
      outcomes: OUTS.map(o => ({ id: o[0], label: o[1], short: o[2] }))
    };
    /* On the need table the row shows the
     label beside the score, is greyed, ranks and sorts by score after every person who passes; the funnel counts are unchanged. */
    const GATE_WORD = "Fails a must-have";
    /* 0 every must-have is met, 1 one is to check, 2 one is failed: the order of the people before their score */
    const mustRankOf = (/** @type {App} */ K, /** @type {Person} */ p) =>
      K && p && data(K).scoreOf(p) != null ? data(K).model.mustRank(p) : 0;
    const failsGate = (/** @type {App} */ K, /** @type {Person} */ p) => mustRankOf(K, p) === 2;
    /** The must-haves with this status, by name. @param {App} K @param {Person} p @param {string} status */
    const mustsOf = (K, p, status) => {
      const { musts, read } = data(K).model;
      return musts
        .filter(c => read(p, c).status === status)
        .map(c => c.name)
        .join(", ");
    };
    /* data.js sends "app:readings" { id } when a judged answer is saved on a person: redraw that person's line only (score, criterion
     cells, the class of a person who fails a must-have) and the panel of that person, keeping scroll, sort and any open menu.
     When the new score moves the person in the current order, the table is redrawn quietly (scroll and sort kept). */
    function lineOf(/** @type {App} */ K, /** @type {Person} */ p) {
      const id = K.idx(p),
        row = document.querySelector(`#view .v-o01-need .o01tb.ppl [data-t-row="${id}"]`);
      if (!row) return "none";
      const S = T.state,
        C = S._C || [],
        vis = C.filter(c => !S.hide.has(c.id));
      vis.forEach((c, /** @type {number} */ j) => {
        const cell = row.children[2 + j];
        if (cell) {
          const h = c.td ? c.td(p) : "";
          if (cell.innerHTML !== h) cell.innerHTML = h;
        }
      });
      row.classList.toggle("o01out", failsGate(K, p));
      const pan = Q.person === id && document.querySelector("#view aside.o01pn.person");
      if (pan) {
        const t = document.createElement("div");
        t.innerHTML = personPanel(K, p);
        const nb = t.querySelector(".o01pb"),
          ob = pan.querySelector(".o01pb"),
          nr = t.querySelector("header .ring,header [data-noscore]"),
          or = pan.querySelector("header .ring,header [data-noscore]");
        if (nb && ob) {
          const top = ob.scrollTop;
          ob.innerHTML = nb.innerHTML;
          ob.scrollTop = top;
        }
        if (nr && or) or.replaceWith(nr);
      }
      K.icons && K.icons();
      return "line";
    }
    window.addEventListener("app:readings", e => {
      const K = APP,
        d = (e instanceof CustomEvent && e.detail) || {};
      if (!K || !document.querySelector("#view .v-o01-need")) return;
      const p = K.P.find(q => q.id === d.id) || (typeof d.id === "number" ? K.P[d.id] : null);
      if (!p || !ranked(K).includes(p)) return;
      const t0 = Date.now(),
        done = lineOf(K, p);
      O01NEEDLAST = { id: K.idx(p), done, at: t0 };
      if (done === "line") {
        T.html(K);
        const fresh = (T.shown ? T.shown() : T.state._vis || []).join(","),
          cur = qsa(document, "#view .o01tb.ppl [data-t-row]")
            .map(r => r.dataset.tRow)
            .join(",");
        if (fresh !== cur) {
          O01NEEDLAST.done = "reorder";
          again(K);
        }
      }
    });
    /* Part C Step 0: the people of the need are ranked once per state of the list, never once per row. The ranking is kept
     with a key: the need, the number of people and of removed people, the confirmation, and the sum of the scores (a score change, a
     weight change or a new reading changes the order, and the key with it). RK.pos gives a person's place, RK.lp the place among the
     people not in CRM (the sample's "every third person is in CRM"), so a row never searches the list. */
    /** @type {RankSet} */
    let RK = { key: null, n: undefined, list: [], skipped: [], pos: new Map(), lp: new Map(), out: false };
    const rankOf = (/** @type {App} */ K) => {
      const X = data(K),
        n = X.open || {},
        g = n.gone || [],
        ok = critOkN(X);
      let sum = 0;
      for (const p of K.P) sum += p.score || 0;
      /* lane need-people: the members are read by identity (members, above: the removed ones are already out); the key holds who they are (a sum over their places), so a new order of K.P ranks again */
      const mm = mine(K);
      let hs = 0;
      mm.forEach((p, j) => {
        hs = (hs + (K.idx(p) + 1) * (j + 7)) % 2147483647;
      });
      const skN = mm.reduce((a, p) => a + (skipOf(K, p) ? 1 : 0), 0),
        key = [
          X.needs.indexOf(n),
          K.P.length,
          (n.people || []).length,
          (n.added || []).length,
          g.length,
          ok ? 1 : 0,
          sum,
          skN,
          mm.length,
          hs
        ].join("|");
      if (RK.key === key && RK.n === n) return RK;
      const sk = mm.filter(p => skipOf(K, p)),
        r = mm.filter(p => !skipOf(K, p));
      const fg = new Map();
      if (ok) {
        r.forEach(p => fg.set(p, mustRankOf(K, p)));
        r.sort((a, b) => fg.get(a) - fg.get(b) || (b.score ?? 0) - (a.score ?? 0));
      }
      const pos = new Map(r.map((p, i) => [p, i])),
        lp = new Map();
      r.filter((p, i) => i % 3 !== 1).forEach((p, i) => lp.set(p, i));
      RK = { key, n, list: r, skipped: sk, pos, lp, out: ok && r.some(p => fg.get(p)) };
      return RK;
    };
    const ranked = (/** @type {App} */ K) =>
      rankOf(
        K
      ).list.slice(); /* 4 Dec confirm: no score, the order of the list */ /* 4 Dec confirm: no score, the order of the list */
    /* lane need-people (H2): a removal is stored by identity in real mode ("bo:<CRM id>" or "id:<id>"); sample mode keeps its places (its list never changes). Old entries stay as they are. */
    const drop = (/** @type {App} */ K, /** @type {number[]} */ ids) => {
      if (OFF) {
        ids.forEach(i => T.state.gone.add(i));
        return;
      }
      const n = data(K).open,
        add = REAL() ? ids.map(i => whoOf(K.P[+i])).filter(w => w !== null) : ids;
      n.gone = [...new Set([...(n.gone || []), ...add])];
      data(K).save("needs");
    };
    const ownerOf = (/** @type {App} */ K, /** @type {Need} */ n, /** @type {Person} */ p) => {
      const os = n.own || [],
        nm = Q.own[K.idx(p)];
      return (nm && os.find(o => o.n === nm)) || os[K.idx(p) % (os.length || 1)];
    };
    function columns(/** @type {App} */ K) {
      const X = data(K),
        n = X.open,
        M = X.model,
        top = ranked(K),
        RKc = rankOf(K),
        inB = (/** @type {Person} */ p) => (REAL() ? !!(p.bo && p.bo.id) : (RKc.pos.get(p) || 0) % 3 === 1),
        pos = (/** @type {Person} */ p) => (p.positions || [])[0] || {},
        fresh = (/** @type {Person} */ p) => {
          if (REAL()) return false;
          const i = RKc.lp.get(p) ?? -1;
          return i > -1 && i < (n.new || 5);
        };
      const na = `<span class="o01na">Not stated</span>`;
      /** @param {string} [tip] */
      const e = (/** @type {string | null | undefined} */ v, tip) =>
        v ? `<span class="e" data-tip="${K.esc(tip || v)}">${K.esc(v)}</span>` : na;
      const two = (/** @type {string | null | undefined} */ x, /** @type {string} */ y) =>
        x
          ? `<span class="o01st"><b class="e" data-tip="${K.esc(x)}">${K.esc(x)}</b>${y ? `<small class="e">${K.esc(y)}</small>` : ""}</span>`
          : na;
      const chips = (/** @type {string[] | null | undefined} */ xs, /** @type {number} */ k) =>
        xs && xs.length
          ? xs
              .slice(0, k)
              .map(x => `<span class="o01cp" data-tip="${K.esc(x)}">${K.esc(x)}</span>`)
              .join("") +
            (xs.length > k
              ? `<span class="o01cp m num" data-tip="${K.esc(xs.slice(k).join(", "))}">+${xs.length - k}</span>`
              : "")
          : na;
      const stPill = (/** @type {number} */ s) => `<span class="pill t-${STONE[s]}">${K.ic(SIC[s])}${STEPS[s]}</span>`;
      /* a person's two strongest criteria (the most points: reading times weight; a must-have fills a place left), marked on their cells for the phone's card */
      const tops = new Map(),
        top2 = (/** @type {Person} */ p) => {
          if (!tops.has(p)) {
            const ids = M.crit
              .filter(c => !c.must)
              .map(c => ({ id: c.id, v: +M.read(p, c).v || 0, w: +M.S.w[c.id] || 0 }))
              .sort((x, y) => y.v * y.w - x.v * x.w || y.v - x.v)
              .slice(0, 2)
              .map(x => x.id);
            M.crit.forEach(c => {
              if (c.must && ids.length < 2) ids.push(c.id);
            });
            tops.set(p, ids);
          }
          return tops.get(p);
        };
      const ph = (/** @type {Person} */ p, /** @type {Criterion} */ cr) =>
        ` data-ph="${K.esc(cr.name)}"${top2(p).includes(cr.id) ? " data-ph-top" : ""}`;
      const crit = M.crit.map(cr => ({
        id: "c-" + cr.id,
        g: "Match",
        l: cr.name,
        w: cr.must ? 116 : 108,
        cl: "cr",
        t: cr.must ? "enum" : "num",
        opts: cr.must ? LVS : undefined,
        group: !!cr.must,
        must: !!cr.must,
        gl: cr.must
          ? (/** @type {string} */ lv) =>
              `<span class="pill t-${(LV[lv] || LV["Not stated"])[0]} o01lv">${K.ic((LV[lv] || LV["Not stated"])[1])}${K.esc(lv)}</span>`
          : undefined,
        v: (/** @type {Person} */ p) => {
          if (X.scoreOf(p) == null) return null;
          const r = M.read(p, cr);
          return cr.must ? lvl(r) : r.v;
        },
        th: `<span class="e" data-tip="${K.esc(cr.name + ": " + cr.def)}">${K.esc(cr.name)}</span><small class="num">${cr.must ? "must" : M.S.w[cr.id] + "%"}</small>`,
        td: (/** @type {Person} */ p) => {
          if (X.scoreOf(p) == null) return "";
          const r = M.read(p, cr),
            v = EV[r.status] || EV.not_stated,
            tip = K.esc(`${cr.name}: ${cr.must ? lvl(r) : r.v + "/10"}, ${saidOf(r)}`);
          const a = lvl(r),
            y = LV[a];
          return cr.must
            ? `<span class="pill t-${y[0]} o01lv"${ph(p, cr)} data-tip="${K.esc(`${a}, ${saidOf(r)}`)}">${K.ic(y[1])}${a}</span>`
            : `<span class="o01cv"${ph(p, cr)} data-tip="${tip}"><b class="num">${r.v}<small>/10</small></b><i><u class="t-${v[1]}" style="width:${pc(r.sure)}%"></u></i></span>`;
        }
      }));
      const srcOf = (/** @type {Person} */ p) => srcOfP(K, X, p);
      return [
        {
          id: "status",
          g: "Pipeline",
          l: "Status",
          w: 138,
          t: "enum",
          opts: [...STEPS, "Skipped"],
          dir: ["Furthest step first", "Earliest step first"],
          group: true,
          quick: true,
          v: (/** @type {Person} */ p) => (skipOf(K, p) ? "Skipped" : STEPS[stp(K, p)]),
          gl: (/** @type {string} */ v) =>
            v === "Skipped" ? `<span class="pill t-mute">${K.ic("minus")}Skipped</span>` : stPill(STEPS.indexOf(v)),
          td: (/** @type {Person} */ p) => {
            const sk = skipOf(K, p);
            if (sk)
              return `<span class="o01skc"><button class="pill t-mute o01stt" data-t-menu="st:${K.idx(p)}" data-tip="Change the status">${K.ic("minus")}Skipped${K.ic("chevron-down")}</button>${sk.reason ? `<small class="o01skr" data-s-skr data-tip="${K.esc(sk.reason)}">${K.esc(sk.reason)}</small>` : ""}<a class="lnk o01sku" data-s-unskip="${K.idx(p)}" role="button" tabindex="0">Undo</a></span>`;
            const s = stp(K, p);
            return `<button class="pill t-${STONE[s]} o01stt" data-t-menu="st:${K.idx(p)}" data-tip="Change the status">${K.ic(SIC[s])}${STEPS[s]}${K.ic("chevron-down")}</button>`;
          }
        },
        {
          id: "title",
          g: "Profile",
          l: "Job title",
          w: 176,
          t: "text",
          v: (/** @type {Person} */ p) => pos(p).title || "",
          td: (/** @type {Person} */ p) => e(pos(p).title).replace('<span class="e"', '<span class="e" data-ph-role')
        },
        {
          id: "company",
          g: "Profile",
          l: "Company",
          w: 164,
          t: "enum",
          group: true,
          v: (/** @type {Person} */ p) => String(pos(p).company || "").trim(),
          td: (/** @type {Person} */ p) => {
            const c = String(pos(p).company || "").trim();
            return c
              ? `<button class="o01nt-rel" data-t-pick="company" data-v="${K.esc(c)}" data-tip="Show only the people of ${K.esc(c)}${pos(p).industry ? ", " + K.esc(pos(p).industry) : ""}"><i class="o01ct">${K.esc(c[0].toUpperCase())}</i><span class="e">${K.esc(c)}</span></button>`
              : na;
          }
        },
        {
          id: "score",
          g: "Match",
          l: "Score",
          w: rankOf(K).out ? 196 : 70,
          t: "num",
          v: (/** @type {Person} */ p) => X.scoreOf(p),
          td: (/** @type {Person} */ p) =>
            `${X.ringOf(p, 30)}${failsGate(K, p) ? `<span class="pill t-bad o01gate" data-tip="Out of the list: fails a must-have (${K.esc(mustsOf(K, p, "not_met"))})">${GATE_WORD}</span>` : mustRankOf(K, p) === 1 ? `<span class="pill t-warn o01gate" data-tip="The profile does not say: ${K.esc(mustsOf(K, p, "not_stated"))}">Must-have to check</span>` : ""}`
        },
        ...crit,
        {
          id: "exp",
          g: "Background",
          l: "Experience",
          w: 124,
          t: "num",
          u: "years",
          v: (/** @type {Person} */ p) => (p.years_total == null ? "" : p.years_total),
          td: (/** @type {Person} */ p) => {
            const t = pos(p).from ? (REAL() ? new Date().getFullYear() : YEAR) - Number(pos(p).from) : null;
            return two(
              p.years_total != null ? p.years_total + " years" : "",
              t == null ? "" : t < 1 ? "new in this role" : t + " in this role"
            );
          }
        },
        {
          id: "edu",
          g: "Background",
          l: "Education",
          w: 200,
          t: "text",
          v: (/** @type {Person} */ p) => {
            const x = (p.education || [])[0] || {};
            return [x.school, x.degree, x.field].filter(Boolean).join(", ");
          },
          td: (/** @type {Person} */ p) => {
            const x = (p.education || [])[0] || {};
            return two(x.school, [x.degree, x.field].filter(Boolean).join(", "));
          }
        },
        {
          id: "lang",
          g: "Background",
          l: "Languages",
          w: 190,
          t: "list",
          v: (/** @type {Person} */ p) => (p.languages || []).map(l => l.name),
          td: (/** @type {Person} */ p) =>
            chips(
              (p.languages || []).map(l => l.name),
              2
            )
        },
        {
          id: "skills",
          g: "Background",
          l: "Skills",
          w: 250,
          t: "list",
          v: (/** @type {Person} */ p) => p.skills || [],
          td: (/** @type {Person} */ p) => chips(p.skills, 2)
        },
        {
          id: "seq",
          g: "Follow-up",
          l: "Sequence",
          w: 196,
          t: "enum",
          group: true,
          opts: ["In a sequence", "Not in a sequence"],
          v: (/** @type {Person} */ p) =>
            stp(K, p) >= 2 || pget(K, p, "o01seq") ? "In a sequence" : "Not in a sequence",
          td: (/** @type {Person} */ p) => {
            const s = stp(K, p);
            if (noContact(p))
              return `<span class="o01na" data-tip="Marked Do not contact in the CRM">No sequence</span>`;
            if (REAL()) {
              const q = pget(K, p, "o01seq");
              return q
                ? two(typeof q === "string" ? q : SEQS[0], "Added, waits for step 1")
                : `<button class="o01lk ${Q.seqm === K.idx(p) ? "on" : ""}" data-s-seqm="${K.idx(p)}">${K.ic("plus")}Add to a sequence${K.ic("chevron-down")}</button>`;
            }
            return s >= 2
              ? two(
                  `${APPSERVICE.networkHead} first touch`,
                  s === 2 ? "Step 1 of 3, sent 2 December" : "Stopped on the reply"
                )
              : pget(K, p, "o01seq")
                ? two(
                    typeof pget(K, p, "o01seq") === "string" ? String(pget(K, p, "o01seq")) : SEQS[0],
                    "Added, waits for step 1"
                  )
                : `<button class="o01lk ${Q.seqm === K.idx(p) ? "on" : ""}" data-s-seqm="${K.idx(p)}">${K.ic("plus")}Add to a sequence${K.ic("chevron-down")}</button>`;
          }
        },
        {
          id: "crm",
          g: "Follow-up",
          l: "In CRM",
          w: 150,
          t: "enum",
          group: true,
          opts: ["In CRM", "Not in the CRM"],
          v: (/** @type {Person} */ p) =>
            REAL()
              ? sinceOf(p) || (p.bo && p.bo.id)
                ? "In CRM"
                : "Not in the CRM"
              : inB(p) || stp(K, p) >= 5 || pget(K, p, "o01bd")
                ? "In CRM"
                : "Not in the CRM",
          td: (/** @type {Person} */ p) =>
            REAL()
              ? p.bo && p.bo.id
                ? `<span class="o01ib">${K.ic("database")}${sinceOf(p) ? `Since ${sinceOf(p)}` : "In CRM"}</span>`
                : `<span class="o01ib o01na">Not in the CRM</span><button class="o01lk" disabled data-tip="${NOWRITE}">${K.ic("plus")}Add to the CRM</button>`
              : inB(p)
                ? `<span class="o01ib">${K.ic("database")}Since ${2021 + (K.idx(p) % 4)}</span>`
                : stp(K, p) >= 5
                  ? `<span class="o01ib">${K.ic("database")}Added 3 December</span>`
                  : pget(K, p, "o01bd")
                    ? `<span class="o01ib" data-tip="The CRM is not reached from here yet: the record is a sample">${K.ic("database")}Added 4 December<small class="o01smp">sample</small></span>`
                    : `<button class="o01lk" data-s-bd="${K.idx(p)}">${K.ic("plus")}Add to the CRM</button>`
        },
        {
          id: "owner",
          g: "Follow-up",
          l: "Owner",
          w: 84,
          t: "enum",
          group: true,
          quick: true,
          opts: (n.own || []).map(o => asMe(o).n),
          v: (/** @type {Person} */ p) =>
            REAL()
              ? (p.bo && p.bo.owner && p.bo.owner.name) || "No owner"
              : (asMe(ownerOf(K, n, p)) || {}).n || "No owner",
          gl: (/** @type {string} */ v) => {
            const o = (n.own || []).find(o => o && asMe(o).n === v) || (v === "No owner" ? null : (n.own || [])[0]);
            return `${o ? faces(K, [o], 20) : ""}<b class="o01nt-gl">${K.esc(v)}</b>`;
          },
          td: (/** @type {Person} */ p) => {
            if (REAL()) {
              const nm = p.bo && p.bo.owner && p.bo.owner.name;
              return nm
                ? faces(
                    K,
                    [
                      {
                        n: nm,
                        i: String(nm)
                          .split(/\s+/)
                          .map(w => w[0])
                          .join("")
                          .slice(0, 2)
                          .toUpperCase()
                      }
                    ],
                    24
                  )
                : `<span class="o01na">Not stated</span>`;
            }
            const o = ownerOf(K, n, p);
            return o ? faces(K, [o], 24) : "";
          }
        },
        {
          id: "source",
          g: "Follow-up",
          l: "Source",
          w: 216,
          t: "enum",
          group: true,
          quick: true,
          opts: [...X.searches].map(s => SN(s)),
          v: (/** @type {Person} */ p) => SN(srcOf(p)),
          gl: (/** @type {string} */ v) => {
            const s = X.searches.find(x => SN(x) === v) ||
              X.searches[0] || { ic: v === "CRM" ? "database" : "circle-help" };
            return `${K.ic(s.ic)}<b class="o01nt-gl">${K.esc(v)}</b>`;
          },
          td: (/** @type {Person} */ p) => {
            const s = srcOf(p);
            return `${K.ic(s.ic)}${e(SN(s))}`;
          }
        },
        {
          id: "added",
          g: "Follow-up",
          l: "Added",
          w: 130,
          t: "enum",
          group: true,
          opts: [RUN0, "Yesterday 07:00", "1 December"],
          v: (/** @type {Person} */ p) =>
            REAL() ? dayOf(p.added) || "Not stated" : inB(p) ? "1 December" : fresh(p) ? RUN0 : "Yesterday 07:00",
          td: (/** @type {Person} */ p) =>
            REAL()
              ? `<span class="e">${K.esc(dayOf(p.added) || "Not stated")}</span>`
              : `<span class="e">${inB(p) ? "1 December" : fresh(p) ? RUN0 : "Yesterday 07:00"}</span>`
        },
        {
          id: "last",
          g: "Follow-up",
          l: "Last activity",
          w: 200,
          t: "text",
          v: (/** @type {Person} */ p) => (REAL() ? lastOf(K, n, p) : LAST[stp(K, p)]),
          td: (/** @type {Person} */ p) => `<span class="e">${K.esc(REAL() ? lastOf(K, n, p) : LAST[stp(K, p)])}</span>`
        }
      ];
    }
    const T = O01TABLE({
      id: "need",
      title: "People",
      file: "people-contract-and-claim-manager",
      cols: columns,
      /* the New mark's own spaces are not drawn (a flex pill) but keep "New" a word of the row's text */
      name: {
        l: "Name",
        g: "Person",
        w: 236,
        v: (/** @type {Person} */ p) => String(p.short || ""),
        q: (/** @type {Person} */ p) => [p.name, p.short, APP ? APP.city(p) : ""].join(" "),
        td: (/** @type {Person} */ p, /** @type {number | undefined} */ rank) => {
          const K = APP,
            RKc = rankOf(K),
            R = REAL(),
            inB = R ? !!(p.bo && p.bo.id) : (RKc.pos.get(p) || 0) % 3 === 1,
            fi = RKc.lp.get(p) ?? -1,
            fresh = R ? newIn(K, data(K).open, p) : fi > -1 && fi < ((data(K).open || {}).new || 5);
          return `<em class="o01nt-rk num" data-tip="Rank by score">${rank}</em>${K.av(p, 30)}<span class="t"><b>${K.esc(p.short)}${fresh ? (R ? `<span class="pill t-info o01nt-nw" data-tip="New since the last run"> <i class="o01new"></i>New </span>` : `<i class="o01new" data-tip="New since the last run"></i>`) : ""}</b><small>${K.esc(K.city(p))}${p.years_total != null ? ` · ${p.years_total} years` : ""}</small></span><span class="pf">${p.linkedin ? `<a href="${K.esc(p.linkedin)}" target="_blank" rel="noopener" data-tip="Open in ${APPSERVICE.search}">${K.ic("search")}</a>` : ""}${inB ? `<i data-tip="Also in the CRM">${K.ic("database")}</i>` : ""}</span>${noContact(p) ? DNC(K) : ""}`;
        }
      },
      rows: (/** @type {App} */ K) =>
        rankOf(K)
          .list.filter((/** @type {Person} */ p) => Q.step == null || stp(K, p) >= Q.step)
          .concat(Q.step == null ? rankOf(K).skipped : []),
      hidden: (/** @type {Person} */ p, f) =>
        !!Q.hideSkipped &&
        !!skipOf(APP, p) &&
        !f.some(x => x.c === "status" && x.op === "in" && [x.v].flat().includes("Skipped")),
      key: (/** @type {Person} */ p) => APP.idx(p),
      tie: (/** @type {Person} */ a, /** @type {Person} */ b) => {
        const K = APP,
          X = data(K);
        if (!critOkN(X)) return 0;
        const g = mustRankOf(K, a) - mustRankOf(K, b);
        return g || (b.score ?? 0) - (a.score ?? 0);
      },
      /* 4 Dec 14:47, lead: a person who fails a must-have comes after every person who passes in any sort by score, and in the rank */
      always: (/** @type {Person} */ p) => !!skipOf(APP, p),
      last: { col: "score", is: (/** @type {Person} */ p) => (skipOf(APP, p) ? 3 : mustRankOf(APP, p)) },
      rowCls: (/** @type {Person} */ p) => {
        const K = APP;
        return skipOf(K, p)
          ? "o01skp" + movedCls(K, p, false)
          : (failsGate(K, p) ? "o01out" : "") + movedCls(K, p, true);
      },
      sel: () => Q.person,
      open: (/** @type {number} */ id) => {
        Q.person = Q.person === id ? null : id;
        again(APP);
      },
      redraw: () => again(APP),
      editable: ["status"],
      /* a bulk step never moves a person backward: a person already further keeps the step (tester, 4 Dec 10:12) */
      edit: (/** @type {number[]} */ ids, /** @type {string} */ col, /** @type {string} */ v, how) => {
        if (col !== "status") return;
        const K = APP,
          to = STEPS.indexOf(v);
        if (v === "Skipped") {
          skipPeople(
            K,
            ids.map(i => ({ i: +i })),
            true
          );
          return;
        }
        const wasSk = ids.filter(i => K.P[i] && skipOf(K, K.P[i]));
        if (wasSk.length) {
          unskip(K, wasSk);
          if (how !== "bulk") return setStat(K, ids, to);
        }
        if (how !== "bulk") return setStat(K, ids, to);
        const mv = ids.filter(i => K.P[i] && stp(K, K.P[i]) < to),
          far = ids.length - mv.length;
        setStat(K, mv, to);
        return `${mv.length} ${mv.length === 1 ? "person" : "people"} moved to ${v}${far ? `, ${far} already further` : ""}`;
      },
      keepTicks: true,
      beforeEdit: (/** @type {{ ids: number[]; field: string; value: string }} */ { ids, field, value }) =>
        reasonBefore(ids, field, value),
      remove: OFF ? undefined : (/** @type {number[]} */ ids) => drop(APP, ids),
      person: r => r,
      views: [
        {
          id: "all",
          name: "All people",
          ic: "users",
          st: { f: [], sort: [{ k: "score", d: -1 }], group: null, hide: [] }
        },
        {
          id: "best",
          name: "Best matches",
          ic: "trophy",
          st: { f: [{ c: "score", op: "gte", v: "70" }], sort: [{ k: "score", d: -1 }], group: null, hide: [] }
        },
        {
          id: "todo",
          name: "To contact",
          ic: "send",
          st: {
            f: [{ c: "status", op: "in", v: [STEPS[0], STEPS[1]] }],
            sort: [{ k: "score", d: -1 }],
            group: null,
            hide: ["seq", "last"]
          }
        },
        {
          id: "flow",
          name: "By status",
          ic: "rows-3",
          st: { f: [], sort: [{ k: "score", d: -1 }], group: "status", hide: [] }
        }
      ],
      head: (/** @type {App} */ K) => {
        const sk = rankOf(K).skipped.length,
          all = rankOf(K).list.length + sk;
        return `${sk ? `<span class="o01skh" data-s-skh>${all} ${all === 1 ? "person" : "people"}, ${sk} skipped<button class="lnk" data-s-hideskip aria-pressed="${!!Q.hideSkipped}">${Q.hideSkipped ? "Show them" : "Hide them"}</button></span>` : ""}${Q.step != null ? `<span class="chip sm o01stp" data-s-step="${Q.step}" data-tip="Clear this filter" role="button" tabindex="0">${K.ic(SIC[Q.step])}${STEPS[Q.step]} or further<button data-s-step="${Q.step}" data-tip="Clear this filter" aria-label="Clear this filter">${K.ic("x")}</button></span>` : ""}`;
      },
      roll: (/** @type {Person[]} */ ps) => {
        const K = APP,
          ok = critOkN(data(K)),
          avg = ok
            ? Math.round(
                ps.reduce((/** @type {number} */ a, /** @type {Person} */ p) => a + (p.score ?? 0), 0) / ps.length
              )
            : null;
        return `${ok ? `<span class="o01nt-ga">Average score<b class="num">${avg}</b></span>` : ""}<span class="o01nt-gf">${K.faces ? K.faces(ps.slice(0, 4), 20, 4) : ""}</span>`;
      },
      bulk: (/** @type {App} */ K) =>
        `<button class="btn sm pri" data-t-bedit="status" data-v="${K.esc(STEPS[1])}" data-s-keep>${K.ic("bookmark")}Mark as selected</button><button class="btn sm" data-s-bskip>${K.ic("minus")}Skip</button><button class="btn sm" data-s-bseq>${K.ic("workflow")}Add to a sequence</button><button class="btn sm" data-s-bbd ${REAL() ? `disabled data-tip="${NOWRITE}"` : ""}>${K.ic("database")}Add to the CRM</button>`
    });
    /* a reason with each Select and each Skip (reason.js, O01REASON): the pop-up for the table, the line in the side panel. Nothing is applied before a reason is saved. */
    /* spec.beforeEdit: asked by the table before a status edit; a promise that resolves to false (Cancel) cancels it, the table applies the edit otherwise */
    function reasonBefore(/** @type {number[]} */ ids, /** @type {string} */ field, /** @type {string} */ v) {
      const RS = O01REASON;
      if (!RS || field !== "status" || STEPS.indexOf(v) !== 1) return true;
      const K = APP,
        X = data(K),
        n = X.open,
        mv = ids.map(i => +i).filter(i => K.P[i] && stp(K, K.P[i]) < 1);
      if (!mv.length) return true;
      return RS.ask(
        K,
        X,
        n,
        mv.map((/** @type {number} */ i) => K.P[i]),
        "yes"
      ).then((/** @type {AskResult} */ res) => {
        if (!Array.isArray(res)) return false;
        res.forEach(r => RS.save(n, r.person, "yes", r.reason));
        return true;
      });
    }
    function reasonSkip(/** @type {App} */ K, /** @type {number[]} */ ids) {
      const RS = O01REASON,
        X = data(K),
        n = X.open;
      if (!RS || !ids.length) return false;
      RS.ask(
        K,
        X,
        n,
        ids.map((/** @type {number} */ i) => K.P[i]),
        "no"
      ).then((/** @type {AskResult} */ res) => {
        if (Array.isArray(res)) {
          res.forEach(r => RS.save(n, r.person, "no", r.reason));
          skipPeople(
            K,
            res.map(r => ({ i: K.idx(r.person), reason: r.reason }))
          );
          ids.forEach((/** @type {number} */ i) => T.state.tick.delete(i));
        }
        again(K);
      });
      return false;
    }
    function reasonPanel(/** @type {HTMLElement} */ root, /** @type {App} */ K) {
      const r = Q.rs,
        host = one(root, "[data-s-rsline]"),
        RS = O01REASON;
      if (!r || !host || !RS) return;
      const pan = must(root, "aside.o01pn.person", HTMLElement),
        save = must(root, "[data-s-rssave]", HTMLButtonElement),
        X = data(K),
        n = X.open,
        p = K.P[r.i];
      const mark = (/** @type {ReasonValue} */ rs) => {
        qsa(pan, ".o01cr[data-s-crow]").forEach(row => {
          const id = row.dataset.sCrow ?? "",
            g = rs.good.includes(id),
            w = rs.weak.includes(id);
          row.classList.toggle("o01rs-pick", g || w);
          const y = row.querySelector(".o01rs-yr");
          if (g || w) {
            if (!y)
              row.insertAdjacentHTML(
                "beforeend",
                `<span class="o01rs-yr ${w ? "w" : ""}">${K.ic(w ? "thumbs-down" : "thumbs-up")}Your reason</span>`
              );
            else y.className = "o01rs-yr " + (w ? "w" : "");
            K.icons();
          } else if (y) y.remove();
        });
      };
      const L = RS.line(host, {
        K,
        X,
        need: n,
        person: p,
        kind: r.kind,
        up: true,
        onChange: (/** @type {ReasonValue} */ rs) => {
          r.reason = rs;
          save.disabled = !RS.valid(rs);
          mark(rs);
        },
        onSave: () => doSave(K)
      });
      if (r.reason) L.set(r.reason);
      Q.rsLine = L;
      L.focus();
      pan.addEventListener("click", e => {
        const row = near(e, ".o01cr[data-s-crow]");
        if (!row || near(e, "[data-s-rspanel]")) return;
        const id = row.dataset.sCrow ?? "",
          cur = L.get(),
          g = row.dataset.sG === "1";
        [cur.good, cur.weak].forEach(a => {
          const k = a.indexOf(id);
          if (k > -1) a.splice(k, 1);
        });
        (g ? cur.good : cur.weak).push(id);
        L.set(cur);
        L.focus();
      });
      save.addEventListener("click", () => doSave(K));
    }
    function doSave(/** @type {App} */ K) {
      const r = Q.rs,
        RS = O01REASON,
        L = Q.rsLine;
      if (!r || !RS || !L || !RS.valid(L.get())) return;
      const p = K.P[r.i],
        n = data(K).open,
        ids = (T.state._vis || []).map(Number),
        at = ids.indexOf(r.i);
      RS.save(n, p, r.kind, L.get());
      if (r.kind === "yes") setStat(K, [r.i], 1);
      else {
        skipPeople(K, [{ i: r.i, reason: L.get() }], true);
        T.state.tick.delete(r.i);
      }
      const nx = ids[at + 1] != null ? ids[at + 1] : ids[at - 1] != null ? ids[at - 1] : null;
      Q.rs = null;
      Q.person = nx;
      T.state.foc = nx;
      if (r.kind === "yes") K.toast(`Moved to ${STEPS[1]}, with your reason`, false);
      else skipToast(K, "Skipped, with your reason. The person stays in this need, status Skipped");
      again(K);
    }
    /* People with a "yes" reason go in with no question. Cancel adds nobody. */
    function seqAsk(
      /** @type {App} */ K,
      /** @type {number[]} */ ids,
      /** @type {string} */ nm,
      /** @type {(ids: number[]) => void} */ go
    ) {
      const RS = O01REASON,
        X = data(K),
        n = X.open;
      if (!RS || !n || !ids.length) return go(ids);
      /** @type {Map<string, string>} */
      const last = new Map();
      RS.choices(n).forEach(c =>
        last.set(String(c.person), c.kind)
      ); /* oldest first: the newest choice of a person is kept */
      const ask = ids.filter((/** @type {number} */ i) => {
        const p = K.P[i];
        return p && last.get(String(p.id != null ? p.id : K.idx(p))) !== "yes";
      });
      if (!ask.length) return go(ids);
      RS.ask(
        K,
        X,
        n,
        ask.map((/** @type {number} */ i) => K.P[i]),
        "yes",
        { sub: `${ask.length} ${ask.length === 1 ? "person" : "people"}, into the sequence ${nm}` }
      ).then((/** @type {AskResult} */ res) => {
        if (!Array.isArray(res)) return again(K);
        res.forEach(r => RS.save(n, r.person, "yes", r.reason));
        const lo = ask.filter((/** @type {number} */ i) => K.P[i] && stp(K, K.P[i]) < 1);
        if (lo.length) setStat(K, lo, 1);
        go(ids);
        again(K);
      });
    }
    /* the actions on people outside the table menus: a cell, the bar of the ticked, the person beside the table */
    function personAct(/** @type {App} */ K, /** @type {DOMStringMap} */ d) {
      /* the table's keys of this page are the places of its people: numbers */
      const tick = () =>
        [...T.state.tick].map(Number); /* the ticked people stay ticked after a bulk action (tester, 4 Dec 10:12) */
      if (d.sSeqm != null) {
        Q.seqm = Q.seqm === +d.sSeqm ? null : +d.sSeqm;
        return true;
      }
      if (d.sSeqpick != null && Q.seqm != null && noContact(K.P[Q.seqm])) {
        Q.seqm = null;
        return true;
      }
      if (d.sSeqpick != null) {
        const i = Q.seqm,
          nm = SEQS[+d.sSeqpick];
        Q.seqm = null;
        if (i == null) return true;
        seqAsk(K, [i], nm, (/** @type {number[]} */ ids) => {
          pput(K, ids, "o01seq", nm);
          K.toast(`Added to the sequence ${nm}. Nothing is sent: dry run`);
        });
        return true;
      }
      if (d.sSeq != null && noContact(K.P[+d.sSeq])) return false;
      if (d.sSeq != null) {
        seqAsk(K, [+d.sSeq], SEQS[0], (/** @type {number[]} */ ids) => {
          pput(K, ids, "o01seq", true);
          K.toast(`Added to the sequence ${APPSERVICE.networkHead} first touch. Nothing is sent: dry run`);
        });
        return true;
      }
      if ((d.sBd != null || d.sBbd != null) && REAL()) {
        K.toast(NOWRITE);
        return false;
      }
      if (d.sBd != null) {
        pput(K, [+d.sBd], "o01bd", true);
        K.toast("Marked as added to the CRM: sample, the CRM is not reached from here");
        return true;
      }
      if (d.sBseq != null) {
        const all = tick(),
          ids = all.filter(i => !noContact(K.P[i])),
          skip = all.length - ids.length;
        if (skip) K.toast(`${skip} marked Do not contact: not added`);
        seqAsk(K, ids, SEQS[0], (/** @type {number[]} */ ids) => {
          pput(K, ids, "o01seq", true);
          K.toast(
            `${ids.length} people added to the sequence ${APPSERVICE.networkHead} first touch. Nothing is sent: dry run`
          );
        });
        return true;
      }
      if (d.sBbd != null) {
        const ids = tick();
        pput(K, ids, "o01bd", true);
        K.toast(`${ids.length} people marked as added to the CRM: sample`);
        return true;
      }
      if (d.sPsel != null && O01REASON) {
        Q.rs = { i: +d.sPsel, kind: "yes", reason: null };
        return true;
      }
      if (d.sSkip != null && O01REASON) {
        Q.rs = { i: +d.sSkip, kind: "no", reason: null };
        return true;
      }
      if (d.sRsundo != null) {
        Q.rs = null;
        return true;
      }
      if (d.sBskip != null) return reasonSkip(K, tick());
      if (d.sPsel != null) {
        setStat(K, [+d.sPsel], 1);
        K.toast(`Moved to ${STEPS[1]}`);
        return true;
      }
      if (d.sSkip != null) {
        const i = +d.sSkip,
          ids = (T.state._vis || []).map(Number),
          at = ids.indexOf(i);
        skipPeople(K, [{ i }]);
        T.state.tick.delete(i);
        Q.person = ids[at + 1] != null ? ids[at + 1] : ids[at - 1] != null ? ids[at - 1] : null;
        return true;
      }
      return false;
    }
    /* 4 Dec 13:20, for the assistant's Keep and Undo (v3-agent): the real table of the need page, read and changed in place.
     O01NEEDTABLE.get()                 -> { f, sort, group, hide, q, by }   a copy of what the table shows now
     O01NEEDTABLE.set(patch, by)        patch: any of f, sort, group, hide, q; by: "app" (default) or "person". Returns the step id.
     O01NEEDTABLE.undo(id)              puts the table back as it was before that step (the last step when no id); true when done
     O01NEEDTABLE.keep(id)              Keep: the step stays, it leaves the undo list; true when done
     O01NEEDTABLE.by()                  "app" while the table shows a step of Moonshine not yet kept or undone, else "person"
     O01NEEDTABLE.steps()               [{ id, by, at, patch }] the steps that can still be undone, oldest first
     O01NEEDTABLE.rows()                the ids (K.idx) of the rows on screen, in their order
     O01NEEDTABLE.cols()                [{ id, l, t, opts }] the columns a filter or a sort can use ("name" too)
     A filter is { c: column id, op, v }; op by type: text and list has, not, empty, full; enum in, out (v an array); num gte, lte, eq.
     A change the person makes in the table is theirs: it does not enter the undo list. Saved like any change of the table (ui.table). */
    /** @type {TableStep[]} */
    const HSTEPS = [];
    /** @returns {TableSnap} */
    const hsnap = () => {
      const S = T.state;
      return {
        f: JSON.parse(JSON.stringify(S.f)),
        sort: JSON.parse(JSON.stringify(S.sort)),
        group: S.group,
        hide: [...S.hide],
        q: S.q
      };
    };
    /** @param {Partial<TableSnap>} st */
    const happly = st => {
      const S = T.state;
      if (st.f) S.f = JSON.parse(JSON.stringify(st.f));
      if (st.sort) S.sort = JSON.parse(JSON.stringify(st.sort));
      if ("group" in st) S.group = st.group || null;
      if (st.hide) S.hide = new Set(st.hide);
      if ("q" in st) S.q = st.q || "";
      S.coll = new Set();
    };
    const hdraw = () => {
      T.persist();
      const K = APP;
      if (K && document.querySelector("#view .v-o01-need")) again(K);
    };
    O01NEEDTABLE = {
      get: () => ({ ...hsnap(), by: HSTEPS.length ? "app" : "person" }),
      set(patch, by) {
        const p = patch || {},
          id = "a" + Date.now().toString(36) + HSTEPS.length,
          who = by === "person" ? "person" : "app";
        if (who === "app")
          HSTEPS.push({
            id,
            by: who,
            at: new Date().toISOString(),
            patch: JSON.parse(JSON.stringify(p)),
            before: hsnap()
          });
        happly(p);
        hdraw();
        return id;
      },
      undo(id) {
        const i = id ? HSTEPS.findIndex(x => x.id === id) : HSTEPS.length - 1;
        if (i < 0) return false;
        const st = HSTEPS[i];
        HSTEPS.splice(i);
        happly(st.before);
        hdraw();
        return true;
      },
      keep(id) {
        const i = id ? HSTEPS.findIndex(x => x.id === id) : HSTEPS.length - 1;
        if (i < 0) return false;
        HSTEPS.splice(i, 1);
        return true;
      },
      by: () => (HSTEPS.length ? "app" : "person"),
      steps: () => HSTEPS.map(({ id, by, at, patch }) => ({ id, by, at, patch })),
      rows: () => [...(T.state._vis || [])].map(Number),
      cols: () => {
        const C = T.state._C || [];
        return [
          { id: "name", l: "Name", t: "text" },
          ...C.flatMap(c => (c.t ? [{ id: c.id, l: c.l, t: c.t, opts: c.opts || null, must: !!c.must }] : []))
        ];
      }
    };
    /** @returns {{ [state: string]: Partial<import("./screen-table.js").TableState<Person>> }} */
    const TSTATE = (/** @type {App} */ K) => {
      const top = ranked(K),
        id = (/** @type {number} */ i) => K.idx(top[i]);
      return {
        wide: { sl: 1e6 },
        cols: { menu: "cols" },
        ticked: { tick: new Set([id(0), id(2), id(3)]) },
        group: { group: "status" },
        sort2: {
          sort: [
            { k: "status", d: -1 },
            { k: "score", d: -1 }
          ],
          menu: "sort"
        },
        filter: {
          f: [
            { c: "status", op: "in", v: [STEPS[0], STEPS[1]] },
            { c: "exp", op: "gte", v: "12" }
          ],
          menu: "filter"
        },
        views: { view: "best" },
        export: { menu: "export" },
        search: { q: "contract" },
        empty: { f: [{ c: "exp", op: "gte", v: "40" }] },
        edit: { tick: new Set([id(0), id(2), id(3)]), menu: "edit" },
        save: { f: [{ c: "status", op: "in", v: [STEPS[3], STEPS[4], STEPS[5]] }], menu: "save", name: "Warm people" },
        status: { menu: "st:" + id(1) }
      };
    };
    /* The funnel stays on top (it folds to one line); under it four tabs, Brief, People,
     Searches, Notes, all drawn once: a tab switch only moves a class, so the table of People is never rebuilt. The address keeps the tab (?tab=),
     the keys 1 to 4 switch it, F folds the funnel (on the People tab F stays the table's filter). The document of the Brief tab is the one of
     O01NEEDDOC (need-doc.js, a frozen contract: mount, unmount, addNote, notes, count); its element is kept alive across redraws. ---------------- */
    const EASE = "cubic-bezier(.2,.8,.2,1)";
    const TABS = [
      ["brief", "file-text", "Brief"],
      ["people", "users", "People"],
      ["searches", "search", "Searches"],
      ["notes", "notebook-pen", "Notes"]
    ];
    const SS = "app.needpage",
      ssGet = () => {
        try {
          return JSON.parse(sessionStorage.getItem(SS) || "null");
        } catch (e) {
          return null;
        }
      };
    const UIP = () =>
      OFF
        ? (Q.uip = Q.uip || Object.assign({ fold: false, cal: {} }, ssGet() || {}))
        : AppStore.get("ui.needpage", { fold: false, cal: {} }, 1);
    const uipSave = () => {
      if (!OFF) AppStore.save("ui.needpage");
      else {
        try {
          sessionStorage.setItem(SS, JSON.stringify(Q.uip || {}));
        } catch (e) {
          /* no session storage: kept for the page only */
        }
      }
    };
    const still = () =>
      document.documentElement.classList.contains("still") ||
      !!(typeof window.matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches);
    const rise = (/** @type {Element | null} */ el, /** @type {number} */ y, /** @type {number} */ ms) => {
      if (!el || still() || !el.animate) return;
      el.animate(
        [
          { opacity: 0, transform: `translateY(${y == null ? 6 : y}px)` },
          { opacity: 1, transform: "none" }
        ],
        { duration: ms || 160, easing: EASE }
      );
    };
    const DOC = () => O01NEEDDOC || null;
    const docId = (/** @type {Need} */ n) => DOC()?.documentId?.(n) ?? NKEY(n);
    const noteCount = (/** @type {Need} */ n) => {
      const D = DOC();
      try {
        return D && D.count ? +D.count(docId(n)) || 0 : 0;
      } catch (e) {
        return 0;
      }
    };
    const noteList = (/** @type {Need} */ n) => {
      const D = DOC();
      try {
        return D && D.notes ? D.notes(docId(n)) || [] : [];
      } catch (e) {
        return [];
      }
    };
    /* A search with no need belongs to no need page"): the searches of a need are those
     saved for it (s.need, its place in the list of needs). A search with no need is on no need page; in sample mode the two seed searches (no need
     written) are the sample need's, as on a fresh page. */
    /* the searches of a need: a draft (a search being set, written as soon as a seed is added) is not one of them yet */
    const searchesOf = (/** @type {Needs} */ X, /** @type {Need} */ n) => {
      const i = n ? X.needs.indexOf(n) : -1;
      return i < 0
        ? []
        : X.searches.filter(s => s && s.draft !== true && (s.need == null ? !REAL() && n.i === 0 : s.need === i));
    };
    /* a run of one of the need's searches found people who are not written into the need yet (the first run of a new need): they are on their way */
    const peopleComing = (/** @type {Needs} */ X, /** @type {Need} */ n) =>
      searchesOf(X, n).some(s => s.runId && +s.found > 0 && !s.runIn && String(s.runKey || "").startsWith("nn-"));
    /* A search line counts the people of the need's own list, the list the People tab, the six counters and the side bar count:
     a stored figure of the search (s.found, s.fresh) is never shown as people, so a search whose people are not in this mode's list says 0 people. */
    const srcOfP = (/** @type {App} */ K, /** @type {Needs} */ X, /** @type {Person} */ p) =>
      REAL()
        ? p.src === "crm" || p.bo
          ? { name: "CRM", ic: "database" }
          : X.searches.find(s => s && p.search && s.name === p.search) || { name: "Not stated", ic: "circle-help" }
        : X.searches[(rankOf(K).pos.get(p) || 0) % 3 === 1 ? 1 : 0];
    /**
     * @overload
     * @param {Search | { name: string; ic: string }} s
     * @returns {string}
     */
    /**
     * @overload
     * @param {null | undefined} s
     * @returns {null | undefined}
     */
    /** @param {Search | { name: string; ic: string } | null | undefined} s */
    function SN(s) {
      return O01SNAME ? O01SNAME(s) : s && s.name;
    } /* the name a stored search shows (data.js O01SNAME) */
    const srcIs = (/** @type {string} */ nm, /** @type {Search} */ s) =>
      nm === s.name || (nm === "CRM" && s.name === "CRM");
    const peopleOfSearch = (/** @type {App} */ K, /** @type {Needs} */ X, /** @type {Search} */ s) =>
      s ? ranked(K).filter((/** @type {Person} */ p) => srcIs(srcOfP(K, X, p).name, s)).length : 0;
    /* r12: the same count for a need that is not open (its list of people, the sample's every-third-person-in-CRM in list order), and the two for
     New search's list "Searches of this need" (screen.js): O01NEEDSRCH.of(n), .people(n, s) */
    /* lane need-people (M2): the people of a need that is not open come from the one function (by identity, the added ones and removals read), the same list as its People tab */
    const peopleOfSearchN = (
      /** @type {App} */ K,
      /** @type {Needs} */ X,
      /** @type {Need} */ n,
      /** @type {Search} */ s
    ) => {
      if (!s || !n) return 0;
      if (n === X.open) return peopleOfSearch(K, X, s);
      const NP = needPeople(K, n);
      const L = REAL() ? NP.people : NP.all;
      return REAL()
        ? L.filter((/** @type {Person} */ p) => srcIs(srcOfP(K, X, p).name, s)).length
        : L.filter((/** @type {Person} */ p, /** @type {number} */ j) => X.searches[j % 3 === 1 ? 1 : 0] === s).length;
    };
    O01NEEDSRCH = {
      of: (/** @type {Need} */ n) => {
        const K = APP;
        return K ? searchesOf(data(K), n) : [];
      },
      people: (/** @type {Need} */ n, /** @type {Search} */ s) => {
        const K = APP;
        return K ? peopleOfSearchN(K, data(K), n, s) : 0;
      }
    };
    const isEmpty = (/** @type {App} */ K, /** @type {Needs} */ X, /** @type {Need} */ n) =>
      !n.started &&
      !n.boId &&
      !n.jobText &&
      !peopleCount(n) &&
      !((n.found ?? 0) > 0) &&
      !searchesOf(X, n).length &&
      (!n.need || /^(Untitled need|New need)$/i.test(n.need));
    const isDraft = (/** @type {App} */ K, /** @type {Needs} */ X, /** @type {Need} */ n) =>
      !SHUT(n) &&
      n.state !== "filled" &&
      !peopleCount(n) &&
      !((n.found ?? 0) > 0) &&
      !searchesOf(X, n).length; /* no person and no search yet */
    const ini = (/** @type {string | null | undefined} */ s) =>
      String(s || "")
        .split(/\s+/)
        .filter(Boolean)
        .map(w => w[0])
        .join("")
        .slice(0, 2)
        .toUpperCase();
    const pad2 = (/** @type {number | string} */ v) => String(v).padStart(2, "0");
    const dayTxt = (/** @type {string | undefined} */ v) => {
      const t = v ? new Date(v) : null;
      if (!t || isNaN(t.getTime())) return String(v || "");
      if (/^\d{4}-\d{2}-\d{2}$/.test(String(v)))
        return `${t.getDate()} ${MONS[t.getMonth()]}${t.getFullYear() === new Date().getFullYear() ? "" : " " + t.getFullYear()}`;
      const now = new Date(),
        d0 = (/** @type {Date} */ x) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime(),
        diff = Math.round((d0(now) - d0(t)) / 864e5),
        hm = `${pad2(t.getHours())}:${pad2(t.getMinutes())}`;
      return diff === 0
        ? `Today ${hm}`
        : diff === 1
          ? `Yesterday ${hm}`
          : `${t.getDate()} ${MONS[t.getMonth()]}${t.getFullYear() === now.getFullYear() ? "" : " " + t.getFullYear()} ${hm}`;
    };
    const noteHTML = (
      /** @type {App} */ K,
      /** @type {import("./need-doc.js").DocNote & { when?: string; author?: string; date?: string; body?: string }} */ o,
      /** @type {Need} */ n
    ) => {
      const D = DOC();
      if (D && D.noteHTML && n) {
        try {
          const h = D.noteHTML(docId(n), o);
          if (h) return h.replace('class="ned-note"', 'class="ned-note" data-s-note');
        } catch (e) {
          /* the page's own line below */
        }
      }
      const by = o.by || o.who || o.author || "",
        at = o.at || o.when || o.date || "",
        tx = o.text || o.body || "",
        tag = o.tag || "";
      return `<div class="o01nt-note" data-s-note><span class="o01nt-av ${tag === "Client" ? "cl" : ""}">${K.esc(ini(by))}</span><div><div class="who"><b>${K.esc(by || "Someone")}</b>${tag ? `<span class="pill t-info">${K.esc(tag)}</span>` : ""}<small>${K.esc(dayTxt(at || o.when))}</small></div><p>${K.esc(tx)}</p></div></div>`;
    };
    const noNotes = () =>
      `<div class="o01nt-none sm" data-s-nonote><small>No note yet. A note is signed with your name.</small></div>`;
    /** @param {string} [btn] */
    const none = (
      /** @type {App} */ K,
      /** @type {string} */ ic,
      /** @type {string} */ t,
      /** @type {string} */ x,
      btn
    ) => `<div class="o01nt-none"><span class="o">${K.ic(ic)}</span><b>${t}</b><small>${x}</small>${btn || ""}</div>`;
    /* The card reads what the copy of CRM holds for the need's request (GET copy/request, ONE read per need, kept on the
     need as n.bq so a reload asks nothing), says "Not in CRM" when the copy holds nothing, and every line a person owns is edited in place. A typed value is
     kept in Moonshine only (n.edits, nothing is written to CRM) and wins on this need; it carries the mark "edited" whose tip gives CRM's value; emptying it brings
     CRM's value back. The contact is { name, role, department } only: never an email, a phone, a date of birth, a civility or a picture. Reference is read only and shows only on a need from a request. */
    /** @type {{ [field: string]: [icon: string, label: string, date?: number] }} */
    /** @type {{ [key: string]: [string, string, number?] }} */
    const CL = {
      contact: ["user", "Contact"],
      place: ["map-pin", "Place"],
      reference: ["hash", "Reference"],
      start: ["calendar", "Start", 1],
      end: ["calendar-check", "End", 1],
      due: ["calendar-clock", "Answer due", 1],
      closes: ["calendar-x", "Closes", 1],
      expertise: ["graduation-cap", "Expertise"],
      team: ["users", "Team"]
    };
    /** @type {{ [id: string]: string }} */
    const CLQ =
      {}; /* the copy reads of this page, per request id: "wait", "ok", "fail" (one read per request per page) */
    /** @type {{ k: string | null }} */
    /** @type {{ k: string | null }} */
    const CLN = { k: null }; /* the value clicked while another field was open: it opens once that one is saved */
    const clStr = (/** @type {unknown} */ v) => (typeof v === "string" && v.trim() ? v.trim() : null),
      clDay = (/** @type {unknown} */ v) =>
        /^\d{4}-\d{2}-\d{2}/.test(String(v || "")) ? String(v).slice(0, 10) : null;
    /* No CRM value, no "edited" mark. clsIso: that text as a date (the field's value); clsTxt: a date as that text. */
    const clsYear = (/** @type {number} */ mo) =>
      mo < 6 ? 2027 : 2026; /* the year daysLeft gives a day without one */
    const clsIso = (/** @type {string} */ s) => {
      const m = /^(\d{1,2}) (\w+)(?: (\d{4}))?/.exec(String(s || ""));
      return m && MON[m[2]] != null ? `${m[3] || clsYear(MON[m[2]])}-${pad2(MON[m[2]] + 1)}-${pad2(+m[1])}` : clDay(s);
    };
    const clsTxt = (/** @type {string | null} */ iso) => {
      const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || "");
      if (!m) return "";
      const mo = +m[2] - 1,
        d = `${+m[3]} ${MONS[mo]}`;
      return +m[1] === clsYear(mo) ? d : `${d} ${m[1]}`;
    };
    /** @param {BqIn} q */
    const bqSnap = q => {
      q = q || {};
      const c = q.contact && typeof q.contact === "object" && clStr(q.contact.name) ? q.contact : null;
      return {
        contact: c ? { name: clStr(c.name), role: clStr(c.role), department: clStr(c.department) } : null,
        place: clStr(q.place),
        reference: clStr(q.reference),
        start: clDay(q.startDate || q.start),
        end: clDay(q.endDate || q.end),
        due: clDay(q.answerDue),
        expertise: clStr(q.expertise) && String(q.expertise).trim() !== "-1" ? clStr(q.expertise) : null,
        /* job-blocks: CRM sends -1 for "none" in a list field; the copy keeps it as the text "-1" (crm-copy/common.mjs text) */ team:
          clStr(q.team) && !NOTEAM.test(String(q.team)) ? clStr(q.team) : null,
        job: clStr(q.text) ? (q.textFrom === "criteria" || q.textFrom === "description" ? q.textFrom : null) : "none"
      };
    }; /* r12: the Brief's Job says where its text comes from, or that CRM holds none */
    /* CRM's values of the need: the copy's answer kept on the need; sample mode: the sample need's invented lines (or the place its sample request brought) */
    /** @returns {BqView | null} */
    const bqOf = (/** @type {Need} */ n) =>
      n.bq && typeof n.bq === "object"
        ? n.bq
        : !REAL() && fromCrm(n)
          ? n.i === 0
            ? { contact: { name: "Project director" }, place: "Antwerp · 4 days on site" }
            : { place: clStr(n.place) }
          : null;
    const clWait = (/** @type {Need} */ n) =>
      REAL() &&
      fromCrm(n) &&
      !bqOf(n) &&
      CLQ[String(n.boId)] !== "fail" &&
      /^opportunity:\d+$/.test(String(n.boId || ""));
    /* the value a person typed: n.edits[k]; a contact typed in the New client window before this round (n.contact, a text) counts as typed too */
    const edOf = (/** @type {Need} */ n, /** @type {string} */ k) =>
      n.edits && typeof n.edits === "object" && Object.hasOwn(n.edits, k)
        ? clStr(n.edits[k])
        : k === "contact"
          ? clStr(n.contact)
          : null;
    const clCrm = (/** @type {Need} */ n, /** @type {string} */ k) => {
      const q = bqOf(n);
      if (!q)
        return k === "place" && fromCrm(n)
          ? clStr(n.place)
          : k === "reference"
            ? (BO(n) || {}).reference || null
            : k === "team" && fromCrm(n)
              ? clStr(n.clientTeam)
              : null;
      return k === "team"
        ? q.team || null
        : k === "expertise" && String(q[k] || "").trim() === "-1"
          ? null
          : Object.entries(q).find(([f]) => f === k)?.[1] || null;
    }; /* job-blocks: an answer kept on the need before the -1 fix still holds "-1" */
    const clText = (/** @type {string} */ k, /** @type {string | ClContact | null | undefined} */ v) =>
      v == null
        ? ""
        : CL[k][2]
          ? dayOf(String(v)) || String(v)
          : k === "contact" && typeof v === "object"
            ? v.name || ""
            : String(v);
    /**
     * @param {Need} n
     * @param {string} k
     * @returns {{ v: string | ClContact | null | undefined; none?: string; ed?: boolean; tip?: string; wait?: boolean }}
     */
    function clVal(/** @type {Need} */ n, /** @type {string} */ k) {
      if (k === "closes") {
        const c = clStr(n.closes);
        return { v: c ? clsIso(c) || c : null, none: "Not set" };
      } /* r12: the need's own date */
      const fb = fromCrm(n),
        e = k === "reference" ? null : edOf(n, k),
        b = clCrm(n, k),
        bt = clText(k, b);
      if (e) return { v: e, ed: fb, tip: fb ? (bt ? `In CRM: ${bt}` : "The CRM holds no value") : "" };
      const v = fb
        ? k === "team"
          ? clStr(n.clientTeam) || b
          : b
        : k === "team"
          ? clStr(n.clientTeam)
          : k === "place"
            ? clStr(n.place)
            : null; /* the need's team: picked with its client, else CRM's */
      return {
        v,
        none: fb ? (clWait(n) ? "" : CLQ[String(n.boId)] === "fail" ? "Not read" : "Not in the CRM") : "Not set",
        wait: fb && !v && clWait(n)
      };
    }
    /* job-blocks: CRM's place is stored by the copy as its place key, a lower-case path with no spaces ("world" + region + country). When its
     end is the name of a country (the browser's own list, Intl.DisplayNames), the country shows and the key goes in the tip; any other value shows as stored. */
    /** @type {Map<string, string> | null} */
    let PLC = null;
    const plCountries = () => {
      if (PLC) return PLC;
      PLC = new Map();
      try {
        const dn = new Intl.DisplayNames(["en"], { type: "region" }),
          A = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
        for (const x of A)
          for (const y of A) {
            const c = x + y,
              nm = dn.of(c);
            if (nm && nm !== c) PLC.set(nm.toLowerCase().replace(/[^a-z]/g, ""), nm);
          }
      } catch (e) {
        /* no list: values show as stored */
      }
      return PLC;
    };
    const plLabel = (/** @type {string | null | undefined} */ v) => {
      const s = String(v || "");
      if (!/^world[a-z]+$/.test(s)) return null;
      /** @type {[string, string] | null} */
      let best = null;
      plCountries().forEach((nm, key) => {
        if (key.length > 3 && s.endsWith(key) && (!best || key.length > best[0].length)) best = [key, nm];
      });
      return best ? best[1] : null;
    };
    function clRow(/** @type {App} */ K, /** @type {Need} */ n, /** @type {string} */ k) {
      const [ic, label, date] = CL[k],
        r = clVal(n, k),
        edit = k !== "reference",
        raw = clText(k, r.v),
        pl = k === "place" ? plLabel(raw) : null,
        txt = pl || raw,
        sub =
          k === "contact" && r.v && typeof r.v === "object"
            ? [r.v.role, r.v.department].filter(Boolean).join(" · ")
            : "";
      const body = txt
        ? sub
          ? `<span class="o01nc-two"><span class="o01nc-t">${K.esc(txt)}</span><small class="o01nc-sub">${K.esc(sub)}</small></span>`
          : `<span class="o01nc-t"${k === "place" ? ` title="${K.esc(pl ? txt + " (stored as " + raw + ")" : txt)}"` : ""}>${K.esc(txt)}</span>`
        : r.wait /* judge-need-4 M3: the Place stays on one line, cut with an ellipsis; its full text in the title (a data-tip is clipped by the cut box) */
          ? `<span class="o01nt-sk o01nc-sk"></span>`
          : `<span class="o01nc-t" ${r.none === "Not read" ? `data-tip="The CRM copy did not answer. ${K.esc(APPBRAND.name)} reads it again when the page is opened next."` : ""}>${r.none}</span>`;
      return `<div class="o01nt-pr${sub ? " o01nc-2l" : ""}" data-s-cl="${k}">${K.ic(ic)}<span class="k">${label}</span><span class="v${txt ? "" : " none"}${edit ? " o01nc-ev" : ""}"${edit ? ` data-s-ced="${k}" tabindex="0" role="button" aria-label="Edit ${label.toLowerCase()}"` : ""}${date && r.v ? ` data-day="${K.esc(String(r.v))}"` : ""}>${body}${r.ed ? `<span class="pill t-mute o01nc-edm" data-tip="${K.esc(r.tip)}">edited</span>` : ""}${edit ? `<span class="o01nc-pen">${K.ic("pencil")}</span>` : ""}</span></div>`;
    }
    /* A field the CRM holds no value for is not a line of its own. After the card's last line, ONE quiet line per reason ("Not in the CRM",
     "Not read") names those fields in the card's order: "Not in the CRM: Reference, Start, End". A "Not set" field keeps its own line (filling it is
     the way out), a field still loading keeps its waiting line, a typed value is a filled field. Each label of an editable field opens the same
     editor: a click (or Enter) gives that field its own line again (CLX.k) and opens its editor there; Escape or saving folds it back while empty. */
    /** @type {{ k: string | null }} */
    const CLX = {
      k: null
    }; /* the empty field opened from the folded line: it has its own line while its editor is open */
    const CLNR = () => `The CRM copy did not answer. ${APPBRAND.name} reads it again when the page is opened next.`;
    /** @type {{ [reason: string]: number }} */
    const CLF = {
      "Not in the CRM": 1,
      "Not read": 1
    }; /* the reasons that fold: words a person cannot change by filling a field */
    const clFold = (/** @type {Need} */ n, /** @type {string} */ k) => {
      if (CLX.k === k) return null;
      const r = clVal(n, k);
      return !clText(k, r.v) && !r.wait && CLF[r.none ?? ""] ? r.none : null;
    };
    const clProps = (/** @type {App} */ K, /** @type {Needs} */ X, /** @type {Need} */ n) => {
      const own = (n.own || [])
        .map(asMe)
        .map(o => o && o.n)
        .filter(Boolean)
        .join(", ");
      const ks = Object.keys(CL).filter(k => k !== "reference" || fromCrm(n)),
        /** @type {Map<string, string[]>} */
        fold = new Map();
      ks.forEach(k => {
        const why = clFold(n, k);
        if (why) fold.set(why, (fold.get(why) || []).concat(k));
      });
      const empty = new Set([...fold.values()].flat());
      const folded = [...fold]
        .map(
          ([why, list]) =>
            `<div class="o01nc-fold" data-s-fold="${K.esc(why)}"><span class="o01nc-fw"${why === "Not read" ? ` data-tip="${K.esc(CLNR())}"` : ""}>${why}:</span> ${list
              .map(k => {
                const label = CL[k][1];
                return k === "reference"
                  ? `<span class="o01nc-fk0" data-s-fk="${k}">${label}</span>`
                  : `<span class="o01nc-fk" data-s-fk="${k}" data-s-ced="${k}" tabindex="0" role="button" aria-label="Edit ${label.toLowerCase()}">${label}</span>`;
              })
              .join(", ")}</div>`
        )
        .join("");
      return `<div class="o01nt-props">${ks
        .filter(k => !empty.has(k))
        .map(k => clRow(K, n, k))
        .join(
          ""
        )}${own ? `<div class="o01nt-pr" data-s-cl="owner">${K.ic("user-round")}<span class="k">Owner</span><span class="v">${K.esc(own)}</span></div>` : ""}<div class="o01nt-pr" data-s-cl="crm">${K.ic("database")}<span class="k">CRM</span><span class="v">${clTag(K, n)}</span></div>${folded}</div>`;
    };
    /* On this card the tag never repeats the line's label "CRM": a short word beside it, the full sentence in its tip and its accessible name.
     The other pages keep srcTag's long tag. */
    const clTag = (/** @type {App} */ K, /** @type {Need} */ n) => {
      const fb = fromCrm(n),
        full = fb ? "Synced from the CRM" : `Made in ${K.esc(APPBRAND.name)}`;
      return `<span class="chip sm o01nsrc" data-s-src="${fb ? "crm" : "app"}" data-tip="${full}" role="img" aria-label="${full}">${K.ic(fb ? "database" : "pen-line")}${fb ? "Synced" : `${K.esc(APPBRAND.name)} only`}</span>`;
    };
    function clientCard(/** @type {App} */ K, /** @type {Needs} */ X, /** @type {Need} */ n) {
      CLX.k = null; /* a new drawing of the page starts folded */
      if (clWait(n) && !CLQ[String(n.boId)])
        setTimeout(() => clRead(K, X, n), 0); /* the one read of the copy, once the card is on the page */
      if (!n.client || n.client === "No client")
        return `<section class="card o01nt-cd" data-s-client><div class="o01nt-ch">${K.ic("building-2")}<b>Client and team</b><span class="sp"></span><button class="btn xs" data-s-newclient>${K.ic("plus")}New client</button></div>
      <label class="o01nt-fld">${K.ic("search")}<input data-s-cfind autocomplete="off" spellcheck="false" placeholder="Find a client"></label><div class="o01nt-cres" data-s-cres></div><div class="o01nt-none sm"><small>No client yet. Pick one, or create it here.</small></div></section>`;
      return `<section class="card o01nt-cd" data-s-client><div class="o01nt-clh">${LG(K, n, "")}<span class="t"><b class="o01cl2-lnk" data-go="o01-client" data-arg="client=${K.esc(encodeURIComponent(n.client))}" data-tip="Open the page of the client">${K.esc(n.client)}</b><small>Client</small></span><button class="btn xs" data-s-newclient>${K.ic("plus")}New client</button></div>
      ${clProps(K, X, n)}</section>`;
    }
    /* the lines of the card drawn again in place (both cards: Brief and Notes), the changed line fading in; nothing else of the page moves */
    /** @param {string | null} [k] */
    function clPaint(/** @type {App} */ K, /** @type {Needs} */ X, /** @type {Need} */ n, k) {
      document.querySelectorAll("#view [data-s-client] .o01nt-props").forEach(el => {
        const t = document.createElement("template");
        t.innerHTML = clProps(K, X, n);
        const nw = t.content.firstElementChild;
        if (nw) el.replaceWith(nw);
      });
      K.icons();
      if (still()) return;
      document
        .querySelectorAll(k ? `#view [data-s-client] [data-s-cl="${k}"] .v` : "#view [data-s-client] .o01nt-props .v")
        .forEach(v => v.animate && v.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 160, easing: EASE }));
    }
    /* ONE read of the copy for a need that holds its request's id and no CRM values yet (a need made before this round, or made on another screen) */
    function clRead(/** @type {App} */ K, /** @type {Needs} */ X, /** @type {Need} */ n) {
      if (
        !REAL() ||
        !n ||
        bqOf(n) ||
        !fromCrm(n) ||
        !/^opportunity:\d+$/.test(String(n.boId || "")) ||
        CLQ[String(n.boId)]
      )
        return;
      const id = String(n.boId);
      CLQ[id] = "wait";
      copyAsk("GET", "/request?id=" + encodeURIComponent(id)).then(res => {
        const q = res && res.available !== false && res.request;
        const gone =
          !q &&
          res &&
          /does not hold/i.test(
            String(res.reason || "")
          ); /* the copy holds no such request (removed in CRM): CRM holds nothing for it */
        CLQ[id] = q || gone ? "ok" : "fail";
        if ((q || gone) && n.boId === id) {
          n.bq = bqSnap(q || {});
          X.save("needs");
          const D = DOC();
          if (n.bq.job && X.open === n && D && D.refresh && Q.doc) D.refresh(Q.doc.el);
        } /* r12: the Job's line about CRM */
        if (X.open === n) clPaint(K, X, n);
      });
    }
    /* a value typed on the card: kept on the need (n.edits) and in the field the other screens read (team: clientTeam, place, contact); empty or equal to CRM's: CRM's again */
    function clSave(
      /** @type {App} */ K,
      /** @type {Needs} */ X,
      /** @type {Need} */ n,
      /** @type {string} */ k,
      /** @type {string | null | undefined} */ raw
    ) {
      if (k === "closes") {
        const c = clStr(String(raw == null ? "" : raw));
        if (c && !clDay(c)) return false;
        n.closes = c ? clsTxt(clDay(c)) : "";
        X.save("needs");
        return true;
      } /* r12: on the need itself, never in n.edits */
      let v = clStr(String(raw == null ? "" : raw));
      if (CL[k][2] && v && !clDay(v)) return false;
      const b = clCrm(n, k),
        bt = b && typeof b === "object" ? b.name : b;
      if (v && bt && v === bt) v = null;
      n.edits = n.edits && typeof n.edits === "object" ? n.edits : {};
      if (v) n.edits[k] = v;
      else delete n.edits[k];
      if (k === "contact") {
        if (v) n.contact = v;
        else delete n.contact;
      }
      if (k === "team") n.clientTeam = v || clStr(bt) || "";
      if (k === "place") {
        if (v || bt) n.place = v || bt;
        else delete n.place;
      }
      if (!Object.keys(n.edits).length) delete n.edits;
      X.save("needs");
      return true;
    }
    /* the head of the page names the need's team after the client ("Client · Team · Ref ..."): a team edited on the card changes it there in place */
    function clHeadTeam(/** @type {string | null} */ was, /** @type {string | null} */ now) {
      const a = document.querySelector("#view .o01nh .tt small > a"),
        tn = a && a.nextSibling;
      if (!a || was === now) return;
      const rest = tn && tn.nodeType === 3 ? tn.textContent || "" : "",
        tail = was && rest.startsWith(" · " + was) ? rest.slice(was.length + 3) : rest,
        txt = (now ? " · " + now : "") + tail;
      if (tn && tn.nodeType === 3) tn.textContent = txt;
      else a.after(document.createTextNode(txt));
    }
    /* r12: the head of the page ends on " · closes <day>" (not on a filled need): a closing date saved on the card changes it there in place */
    function clHeadCloses(/** @type {Need} */ n, /** @type {string | null} */ was, /** @type {string | null} */ now) {
      const s = document.querySelector("#view .o01nh .tt small");
      if (!s || was === now || n.state === "filled") return;
      const t = [...s.childNodes].filter(x => x.nodeType === 3).pop(),
        old = was ? " · closes " + was : "",
        nw = now ? " · closes " + now : "";
      if (old && t && (t.textContent || "").endsWith(old))
        t.textContent = (t.textContent || "").slice(0, -old.length) + nw;
      else if (!old && nw) s.append(document.createTextNode(nw));
      else return;
      if (!still() && s.animate) s.animate([{ opacity: 0.35 }, { opacity: 1 }], { duration: 180, easing: EASE });
    }
    /* edit in place: a click (or Enter) on a value opens the app's inline field over it, at the value's own size; Enter or leaving saves, Escape cancels */
    function clOpen(/** @type {App} */ K, /** @type {Needs} */ X, /** @type {Need} */ n, /** @type {HTMLElement} */ v) {
      if (v.hasAttribute("data-s-fk")) {
        const fk = v.dataset.sCed;
        if (!fk || !CL[fk])
          return; /* a label of the folded line: the field gets its own line, its editor opens there */
        CLX.k = fk;
        clPaint(K, X, n, fk);
        /** @type {HTMLElement | null} */
        const o = document.querySelector(
          `#view [data-tp="${Q.tab}"] [data-s-client] [data-s-cl="${fk}"] .v[data-s-ced="${fk}"]`
        );
        if (!o) {
          CLX.k = null;
          clPaint(K, X, n);
          return;
        }
        return clOpen(K, X, n, o);
      }
      const k = v.dataset.sCed,
        row = v.closest(".o01nt-pr");
      if (!k || !CL[k] || !row || v.querySelector("input")) return;
      const date = !!CL[k][2],
        r = clVal(n, k),
        cur = date ? (r.v ? clDay(r.v) || "" : "") : clText(k, r.v);
      v.style.height = v.getBoundingClientRect().height + "px";
      row.classList.add("o01nc-on");
      v.innerHTML = `<label class="o01in o01nc-in">${date ? "" : K.ic("pencil")}<input ${date ? `type="date"` : `type="text"`} autocomplete="off" spellcheck="false" value="${K.esc(cur)}" aria-label="${K.esc(CL[k][1])}" placeholder="${K.esc(clText(k, clCrm(n, k)) || CL[k][1])}"></label>`;
      K.icons();
      const i = must(v, "input", HTMLInputElement),
        team0 = clStr(n.clientTeam),
        cls0 = clStr(n.closes);
      let done = false;
      const end = (/** @type {boolean} */ save) => {
        if (done) return;
        done = true;
        const ok = save ? clSave(K, X, n, k, i.value) : false;
        if (save && !ok && i.value && date) {
          done = false;
          i.focus();
          return;
        }
        if (ok && k === "team") clHeadTeam(team0, clStr(n.clientTeam));
        if (ok && k === "closes") clHeadCloses(n, cls0, clStr(n.closes));
        if (CLX.k === k) CLX.k = null; /* an opened empty field folds back when it is still empty */
        clPaint(K, X, n, save ? k : null);
        const nx = CLN.k;
        CLN.k = null; /* a click on another value while this one was open: that one opens now */
        if (nx && nx !== k) {
          /** @type {HTMLElement | null} */
          const o = document.querySelector(`#view [data-tp="${Q.tab}"] [data-s-client] [data-s-ced="${nx}"]`);
          if (o) return clOpen(K, X, n, o);
        }
        /** @type {HTMLElement | null} */
        const back = document.querySelector(`#view [data-tp="${Q.tab}"] [data-s-client] [data-s-ced="${k}"]`);
        if (back && !save) back.focus({ preventScroll: true });
      };
      i.addEventListener("keydown", (/** @type {KeyboardEvent} */ e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          e.stopPropagation();
          end(true);
        } else if (e.key === "Escape") {
          e.preventDefault();
          e.stopPropagation();
          end(false);
        } else e.stopPropagation();
      });
      i.addEventListener("blur", () => end(true));
      i.focus();
      if (!date) {
        const L = i.value.length;
        i.setSelectionRange(L, L);
      }
    }
    /* the card's handlers, set once for the page (the card is drawn on the Brief and the Notes tabs): they act on the open need of the need page only */
    const clHere = (/** @type {HTMLElement} */ el) => {
      const K = APP,
        X = K && data(K);
      return el && el.closest("#view .v-o01-need [data-s-client]") && X && X.open ? { K, X, n: X.open } : null;
    };
    document.addEventListener(
      "pointerdown",
      e => {
        const v = near(e, "[data-s-client] [data-s-ced]");
        CLN.k =
          v && !v.querySelector("input") && document.querySelector("#view [data-s-client] .o01nc-in")
            ? (v.dataset.sCed ?? null)
            : null;
      },
      true
    );
    document.addEventListener("click", e => {
      const v = near(e, "[data-s-client] [data-s-ced]"),
        c = v && !near(e, "input,.o01nc-edm") && clHere(v);
      if (!c) return;
      e.__o6 = true;
      clOpen(c.K, c.X, c.n, v);
    });
    document.addEventListener(
      "keydown",
      e => {
        if (e.key !== "Enter" && e.key !== " ") return;
        const v = e.target instanceof HTMLElement && e.target.matches("[data-s-client] [data-s-ced]") ? e.target : null,
          c = v && clHere(v);
        if (!c) return;
        e.preventDefault();
        e.stopPropagation();
        clOpen(c.K, c.X, c.n, v);
      },
      true
    );
    function bestCard(
      /** @type {App} */ K,
      /** @type {Needs} */ X,
      /** @type {Need} */ n,
      /** @type {Person[]} */ top,
      /** @type {boolean} */ running
    ) {
      const rows = top.slice(0, 3);
      const body = running
        ? `<div class="o01nt-bml">${[70, 55, 62].map(w => `<div class="o01nt-bmr sk"><span class="o01nt-sk r"></span><span class="t"><span class="o01nt-sk" style="width:${w}%"></span><span class="o01nt-sk s" style="width:${w - 22}%"></span></span><span class="o01nt-sk r o01nt-skr"></span></div>`).join("")}</div>`
        : rows.length
          ? `<div class="o01nt-bml">${rows.map((/** @type {Person} */ p, /** @type {number} */ j) => `<div class="o01nt-bmr" data-s-bmrow="${K.idx(p)}" style="--i:${j}"><span class="rk num">${j + 1}</span>${K.av(p, 28)}<span class="t"><b>${K.esc(p.short)}</b><small>${K.esc(STEPS[stp(K, p)])} · ${K.esc(p.current || "")}</small></span>${X.ringOf(p, 30)}</div>`).join("")}</div>`
          : n.started || n.boId || n.jobText
            ? none(
                K,
                "users",
                "No one yet",
                "Run a first search to find people for this need.",
                `<button class="btn sm" data-s-tab="searches">${K.ic("search")}Set up a search</button>`
              )
            : none(K, "users", "No one yet", "People appear here after the first search of this need.");
      return `<section class="card o01nt-cd" data-s-best><div class="o01nt-ch">${K.ic("trophy")}<b>Best matches</b>${running ? `<span class="cnt">reading</span>` : rows.length ? `<span class="cnt">${rows.length} of ${fmt(top.length)}</span>` : ""}<span class="sp"></span>${rows.length && !running ? `<button class="btn xs" data-s-openall>Open all${K.ic("arrow-up-right")}</button>` : ""}</div>${body}</section>`;
    }
    /* the lines above the document: the search running, the first results, the filled need, the need filled from a CRM request */
    function banners(/** @type {App} */ K, /** @type {Needs} */ X, /** @type {Need} */ n, /** @type {Person[]} */ top) {
      const nk = String(X.needs.indexOf(n)),
        run = searchesOf(X, n).filter(s => runOf(s)),
        none0 = SHUT(n) || n.state === "filled";
      const miss = top.filter((/** @type {Person} */ p) => !failsGate(K, p)).length,
        first =
          !none0 &&
          top.length > 0 &&
          critOkN(X) &&
          top.every((/** @type {Person} */ p) => stp(K, p) < 2) &&
          !UIP().cal[nk];
      return `${
        n.state === "filled"
          ? `<section class="card o01nt-ban" data-s-done>${K.ic("party-popper")}<span><b>Filled.</b> ${(() => {
              const w = top.find((/** @type {Person} */ p) => stp(K, p) === 5);
              return w
                ? `The client accepted ${K.esc(w.short)}${n.filledAt ? " on " + K.esc(dayTxt(String(n.filledAt).slice(0, 10))) : ""}. `
                : "";
            })()}The searches of this need are stopped.</span><span class="sp"></span><button class="btn sm" data-s-reopen>Reopen</button><button class="btn sm" data-s-similar>${K.ic("plus")}New need</button></section>`
          : ""
      }
      ${
        run.length
          ? `<section class="card o01nt-ban run" data-s-running><span class="o01nt-spin"></span>${(() => {
              const r = runOf(run[0]);
              return r && r.total
                ? `<span><b>Reading people: ${fmt(r.taken)} of ${fmt(r.total)}</b> The decision model scores each one as it arrives.</span><span class="sp"></span><button class="btn xs" data-s-stop>${K.ic("square")}Stop</button>`
                : `<span><b>Searching ${K.esc([...new Set(run.map(s => s.src).filter(Boolean))].join(" and ") || `${APPSERVICE.searchHead} and CRM`)}.</b> ${fmt(top.length)} ${top.length === 1 ? "person" : "people"} read so far. The decision model scores each one as it arrives.</span><span class="sp"></span><button class="btn xs" data-s-stop>${K.ic("square")}Stop</button>`;
            })()}<div class="o01nt-prog"><i></i></div></section>`
          : ""
      }
      ${first ? `<section class="card o01nt-ban" data-s-first>${K.ic("sparkles")}<span><b>${top.length === 1 ? "1 person found." : fmt(top.length) + " people found."}</b> ${miss === 1 ? "1 of them meets" : fmt(miss) + " of them meet"} every must have. Calibrate by reviewing one person at a time.</span><span class="sp"></span><button class="btn sm" data-s-review>Review the ${fmt(top.length)}</button><button class="btn sm pri" data-s-cal>${K.ic("sliders-horizontal")}Calibrate</button></section>` : ""}
      ${Q.filled === nk && !(DOC() && DOC().refresh) ? `<section class="card o01nt-auto" data-s-filled>${K.ic("sparkles")}<span>Filled from the CRM request.</span><a data-s-undo>Undo</a></section>` : ""}`;
    }
    const rqRows = (/** @type {Needs} */ X, /** @type {Need} */ n) => {
      const held = new Set(X.needs.map(x => x.boId).filter(Boolean)),
        q = String(Q.rq.q || "").toLowerCase();
      return (
        REAL()
          ? (Q.rq.list || []).filter(r => !held.has(r.id))
          : (X.crm || []).filter(
              b =>
                !b.on &&
                !(
                  n &&
                  n.boId &&
                  (b.id ||
                    "sample-" +
                      String(b.t || "")
                        .toLowerCase()
                        .replace(/\W+/g, "-")) === n.boId
                )
            )
      ) /* takeover-a: never the request this need uses (its boId, as useRequest writes it) */
        .filter(r => !q || [r.t, r.c].join(" ").toLowerCase().includes(q));
    };
    function rqHTML(/** @type {App} */ K, /** @type {Needs} */ X, /** @type {Need} */ n) {
      if (REAL() && Q.rq.st === "wait")
        return [0, 1, 2]
          .map(
            () =>
              `<div class="o01nt-rq sk"><span class="o01nt-sk r"></span><span class="t"><span class="o01nt-sk" style="width:46%"></span><span class="o01nt-sk s" style="width:30%"></span></span></div>`
          )
          .join("");
      if (REAL() && Q.rq.st === "off")
        return `<p class="o01nt-rqm">${K.ic("cloud-off")}<span>${K.esc(Q.rq.why || "The CRM did not answer.")}</span></p>`;
      const all = rqRows(X, n);
      Q.rq.shown = all.slice(0, 3);
      if (!all.length)
        return `<p class="o01nt-rqm">${K.ic("database")}<span>${Q.rq.q ? "No open request matches." : "No open request in the CRM."}</span></p>`;
      return (
        Q.rq.shown
          .map(
            (r, /** @type {number} */ i) =>
              `<div class="o01nt-rq" data-s-rq style="--i:${i}">${LG(K, { client: r.c || "?", domain: "", tone: "soft" }, "sm")}<span class="t"><b>${K.esc(r.t || "Untitled request")}</b><small>${K.esc([r.c || "No client in the CRM", String(r.d || "").replace(/^Received /, "")].filter(Boolean).join(" · "))}</small></span><span class="pill t-mute">In CRM</span><button class="btn xs" data-s-use="${i}">Use</button></div>`
          )
          .join("") +
        `<div class="o01nt-act"><button class="btn xs" data-go="o01-needs">See all ${fmt(Math.max(reqN(X), all.length))}${K.ic("arrow-up-right")}</button></div>`
      );
    }
    const reqN = (/** @type {Needs} */ X) =>
      REAL()
        ? Q.rq.total || (Q.rq.list || []).length
        : (X.crm || []).filter(b => !b.on)
            .length; /* the count of CRM's open requests: the route's total in real mode */
    const startText = (/** @type {Needs} */ X) => {
      const k = reqN(X);
      return `${k ? fmt(k) + " open request" + (k === 1 ? "" : "s") + ". " : ""}The client, the title${REAL() ? " and the text" : ""} come with ${k === 1 ? "it" : "them"}.`;
    };
    function startCard(/** @type {App} */ K, /** @type {Needs} */ X, /** @type {Need} */ n) {
      return `<section class="card o01nt-dc" data-s-empty><div class="o01nt-dh">${K.ic("file-text")}<b>Job</b></div><p class="o01nt-ph">Start this need in one of three ways.</p>
      <div class="o01nt-starts">${[
        ["crm", "database", "From a CRM request", startText(X)],
        [
          "paste",
          "clipboard-paste",
          "Paste a job description",
          `${K.esc(APPBRAND.name)} reads it and drafts the criteria.`
        ],
        ["write", "pencil", "Write it yourself", "Start with a title and a few lines."]
      ]
        .map(
          ([id, i, t, s]) =>
            `<button class="o01nt-start ${id === "crm" ? "on" : ""}" data-s-start="${id}">${K.ic(i)}<b>${t}</b><small>${s}</small></button>`
        )
        .join("")}</div>
      <label class="o01nt-fld wide">${K.ic("search")}<input data-s-rqf autocomplete="off" spellcheck="false" placeholder="Find a CRM request by title or client" value="${K.esc(Q.rq.q || "")}"></label>
      <div class="o01nt-rqs" data-s-rqbox>${rqHTML(K, X, n)}</div>
      <div class="o01nt-dh two">${K.ic("list-checks")}<b>Criteria</b><span class="sp"></span><span class="o01nt-lab">none yet</span></div><p class="o01nt-ph">${K.esc(APPBRAND.name)} drafts the criteria from the job text. You can also add them by hand.</p>
      <div class="o01nt-act"><button class="btn sm" data-go="o01-criteria">${K.ic("plus")}Add a criterion</button></div></section>`;
    }
    const docSlot = (/** @type {App} */ K, /** @type {Needs} */ X, /** @type {Need} */ n) => {
      const D = DOC();
      if (!D || !D.mount)
        return `<section class="card o01nt-dc" data-s-nodoc><div class="o01nt-dh">${K.ic("file-text")}<b>Job</b></div><p class="o01nt-ph">The document of this need opens here.</p></section>`;
      return `<div class="o01nt-docel" data-s-docmount></div>`;
    };
    function briefAnswers(/** @type {App} */ K, /** @type {Need} */ n) {
      if (!Array.isArray(n.briefAnswers) || !n.briefAnswers.length) return "";
      return `<section class="card o01nt-cd">
      <div class="o01nt-ch">${K.ic("list-checks")}<b>Hiring team answers</b></div>
      <div class="o01nt-props">${n.briefAnswers.map(q => `<div class="o01nt-call"><span><b>${K.esc(q.text)}</b><br>${K.esc(q.answer)}</span></div>`).join("")}</div></section>`;
    }
    function briefHTML(
      /** @type {App} */ K,
      /** @type {Needs} */ X,
      /** @type {Need} */ n,
      /** @type {Person[]} */ top
    ) {
      const empty = isEmpty(K, X, n),
        run = searchesOf(X, n).some(s => runOf(s));
      return `${banners(K, X, n, top)}<div class="o01nt-bg ${Q.viewer ? "viewer" : ""}"><div class="o01nt-main">${empty ? startCard(K, X, n) : docSlot(K, X, n)}</div><div class="o01nt-rail">${briefAnswers(K, n)}${Array.isArray(n.callQuestions) && n.callQuestions.length ? `<section class="card o01nt-cd"><div class="o01nt-ch">${K.ic("phone")}<b>Ask on the first call</b></div><div class="o01nt-props">${n.callQuestions.map(q => `<div class="o01nt-call">${K.ic("message-circle")}<span>${K.esc(q)}</span></div>`).join("")}</div></section>` : ""}${clientCard(K, X, n)}${bestCard(K, X, n, top, run)}</div></div>`;
    }
    /* the sentence of a search: "A [titles] in [place] with [years] who speaks [languages] ...": a linking word before each group, a chip only where the group has a value, an excluded value in a dashed chip after "not" */
    /** @type {{ [field: string]: [string, number, string?] }} */
    const SENT = {
      titles: ["A", 0],
      loc: ["in", 1],
      years: ["with", 2],
      lang: ["who speaks", 3],
      skills: ["who knows", 4],
      comp: ["at", 5],
      ind: ["who has worked in", 6],
      key: ["and mentions", 7],
      rules: ["and rules of contact", 8, "leaving out"]
    };
    function sentenceHTML(/** @type {App} */ K, /** @type {SearchField[]} */ g) {
      const o = [...g].sort((a, b) => (SENT[a.id] || [0, 99])[1] - (SENT[b.id] || [0, 99])[1]),
        chip = (/** @type {SearchField} */ x, /** @type {string} */ c = "") =>
          `<span class="o01nt-mk${c || ""}">${K.ic(c ? "ban" : x.ic)}${andList((c ? x.exc : x.inc).map(K.esc))}</span>`,
        andList = (/** @type {string[]} */ xs) =>
          xs.length < 2 ? xs.join("") : xs.slice(0, -1).join(", ") + " and " + xs[xs.length - 1];
      /* one clause per group; commas between the clauses and "and" before the last (as drawn); every exclusion reads "leaving out" */
      const cl = o.map((x, i) => {
        const w = (SENT[x.id] || ["and " + String(x.l || "").toLowerCase()])[0],
          lead = i === 0 ? (x.id === "titles" ? "A" : w.charAt(0).toUpperCase() + w.slice(1)) : w.replace(/^and /, "");
        return x.inc.length
          ? `<span class="o01nt-lw">${K.esc(lead)}</span> ${chip(x)}${x.exc.length ? ` <span class="o01nt-lw">leaving out</span> ${chip(x, " dash")}` : ""}`
          : `<span class="o01nt-lw">${i === 0 ? "Leaving out" : "leaving out"}</span> ${chip(x, " dash")}`;
      });
      return cl.length < 2
        ? cl.join("")
        : cl.slice(0, -1).join(", ") + ` <span class="o01nt-lw">and</span> ` + cl[cl.length - 1];
    }
    /*
     What is typed is this need's draft (O01SEARCHFOR, screen.js: one draft per need, kept after a reload, never the general New search's);
     Run search runs it for this need through New search's own confirm step; with no sentence it runs the search written in chips; with neither it is off. */
    const SXPH = "Write who you look for, in one sentence, or start from one of the four ways.",
      SXOFF = "Write who you look for first";
    const SF = () => O01SEARCHFOR || null;
    /* The key the Searches tab gives New search (its draft, its host) names this need only: NKEY is "client|title" for a need with no id, so a shared one
     gets the need's uid (else its place) added, and the search is kept on the open need. Nothing stored is rewritten. */
    const SKEY = (/** @type {Need} */ n) => {
      const k = NKEY(n),
        X = O01X,
        L = X && Array.isArray(X.needs) ? X.needs : [];
      if (!n || L.filter((/** @type {Need} */ m) => m && NKEY(m) === k).length < 2) return k;
      return k + "#" + (n.uid != null ? n.uid : L.indexOf(n));
    };
    const sxDraft = (/** @type {Need} */ n) => {
      const f = SF();
      return f ? f.draft(SKEY(n)) : "";
    };
    const sxChips = (/** @type {App} */ K, /** @type {Needs} */ X, /** @type {Need} */ n) => {
      const g = X.groupsOf(n).filter(x => x.inc.length || x.exc.length);
      return g.length ? g : null;
    }; /* r12: this need's own search criteria (data.js X.groupsOf), never another need's */
    const sxRun = (/** @type {App} */ K, /** @type {Needs} */ X, /** @type {Need} */ n, /** @type {string} */ text) => {
      const f = SF();
      if (!f) return;
      const t = String(text || "").trim();
      if (!t && !sxChips(K, X, n)) return;
      if (NSX() && NSX().run(t)) return;
      f.run(SKEY(n), t);
    }; /* need-search (N1): read in the card, no page change */
    const NSX = () => O01NSX || null;
    const sxState = (/** @type {HTMLElement | null} */ b, /** @type {boolean} */ on) => {
      if (!b) return;
      b.setAttribute("aria-disabled", String(!on));
      if (on) b.removeAttribute("data-tip");
      else b.dataset.tip = SXOFF;
    }; /* aria-disabled, not disabled: a disabled button gets no pointer, so its tip would not sit by it */
    function searchesHTML(/** @type {App} */ K, /** @type {Needs} */ X, /** @type {Need} */ n) {
      /* need-search (N2, N3): a search open in the tab (the address names it, s=) is drawn by its own screen inside the tab (screen-need-search.js) */
      {
        const H = NSX(),
          o = H ? H.openOf(X, searchesOf(X, n)) : null;
        if (o) return H.openHTML(K, o, searchesOf(X, n).length);
      }
      const ss = searchesOf(X, n),
        g = sxChips(K, X, n),
        mk = g ? sentenceHTML(K, g) : "",
        dr = sxDraft(n),
        on = !!(dr.trim() || g),
        RK0 = rankOf(K);
      const ways = [
        ["users", "Find similar", "similar"],
        ["file-text", "Job description", "jd"],
        ["code", "Boolean", "boolean"],
        ["mouse-pointer-click", "Select manually", "manual"]
      ];
      const line = (/** @type {Search} */ s, /** @type {number} */ j) => {
        const k = peopleOfSearch(K, X, s),
          nw = REAL()
            ? 0
            : ranked(K).filter(
                (/** @type {Person} */ p) =>
                  srcOfP(K, X, p).name === s.name && RK0.lp.has(p) && (RK0.lp.get(p) ?? 0) < (n.new || 5)
              ).length;
        if (REAL()) {
          const st = stOfS(s),
            f =
              s.run && typeof s.run === "object"
                ? foundOfS(s)
                : k; /* need-found (W6, W7): what its run found, the need's people it brought, its true state.*/
          return `<div class="o01nt-slr o01nt-slk" data-s-sline="${j}" data-s-sstate="${K.esc(st.t)}" role="button" tabindex="0" data-tip="Open the ${k === 1 ? "person" : "people"} of this search"><span class="tile sm t-soft">${K.ic(s.ic || "search")}</span><span class="tx"><b>${K.esc(SN(s))}</b> · ${K.esc(s.sched || "")}</span><small class="num" data-s-sfound>${st.none ? "" : `${fmt(f)} found · ${fmt(k)} in the need`}</small>${st.prog ? `<small class="num o01nt-sprog">${K.esc(st.prog)}</small>` : ""}<span class="pill t-${st.tone} o01nt-sst" ${st.tip ? `data-tip="${K.esc(st.tip)}"` : ""}>${K.ic(st.ic)}${K.esc(st.t)}</span>${st.none && /running/i.test(s.state || "") ? `<button class="btn xs pri" data-s-runnow="${j}">${K.ic("play")}Run now</button>` : ""}</div>`;
        }
        return `<div class="o01nt-slr o01nt-slk" data-s-sline="${j}" role="button" tabindex="0" data-tip="Open the ${k === 1 ? "person" : "people"} of this search"><span class="tile sm t-soft">${K.ic(s.ic || "search")}</span><span class="tx"><b>${K.esc(SN(s))}</b> · ${K.esc(s.sched || "")}</span><small class="num">${fmt(k)} ${k === 1 ? "person" : "people"}</small>${nw ? K.pill(fmt(nw) + " new", "info") : K.pill(s.state || "Scheduled", "mute")}</div>`;
      };
      /** @param {string} [x] */
      const sxh = x =>
          `<div class="o01nt-sxh"><span class="o01nt-lab">Who do you look for</span><span class="sp"></span><small>${REAL() ? `${APPSERVICE.searchHead} and CRM` : `${APPSERVICE.searchHead} and CRM · about 240 people`}</small>${x || ""}</div>`,
        H = NSX();
      /* need-search (N1): step 1, the sentence read in this card by New search's own code; the list stays under it */
      if (H && H.s1On(SKEY(n)))
        return `${H.s1HTML(K, sxh)}<section class="card o01nt-sl">${ss.length ? ss.map(line).join("") : none(K, "search", "No search yet", "Write who you look for above, or start from one of the four ways.")}</section>${H.wayHTML(K)}`;
      return `<section class="card o01nt-sx" data-s-run>${sxh()}
      ${mk ? `<div class="o01nt-sxi ${dr.trim() ? "o01nt-sxo" : ""}" data-s-sxchips>${mk}</div>` : ""}<label class="o01nt-sxq ${mk ? "under" : ""}"><span class="o01q o01nt-sxm"><span class="o01hl" data-s-sxhl aria-hidden="true">${K.esc(dr)}</span><textarea data-s-sq rows="2" spellcheck="false" autocomplete="off" aria-label="Who do you look for" placeholder="${SXPH}">${K.esc(dr)}</textarea></span></label>
      <div class="o01nt-sxf"><span class="o01nt-seg" role="group" aria-label="How to run it"><button class="on" aria-pressed="true">Search</button><button disabled aria-pressed="false" data-tip="Agents come in a later version">Agent</button></span><span class="chip sm">${K.ic("clock")}${REAL() ? (ss.length ? "As scheduled" : "No schedule yet") : "Every Monday 07:00"}</span><span class="sp"></span>${ways.map(([i, t, s]) => `<button class="btn xs" data-s-way="${s}" ${NSX() ? `data-nsx-way="${s}"` : `data-go="o01-search" data-arg="state=${s}&from=need-searches"`}>${K.ic(i)}${t}</button>`).join("")}<button class="btn sm pri" data-s-runsearch style="position:relative" aria-disabled="${!on}" ${on ? "" : `data-tip="${SXOFF}"`}>${K.ic("search")}Run search${K.kbd("mod ↵")}</button></div></section>
      <section class="card o01nt-sl">${ss.length ? ss.map(line).join("") : none(K, "search", "No search yet", "Write who you look for above, or start from one of the four ways.")}</section>${H ? H.wayHTML(K) : ""}`;
    }
    /* the live parts of the Searches tab: the field keeps this need's draft as it is typed, Run search and Cmd or Ctrl with Enter run it, a search line opens its people */
    function mountSearches(
      /** @type {HTMLElement} */ root,
      /** @type {App} */ K,
      /** @type {Needs} */ X,
      /** @type {Need} */ n
    ) {
      /* need-search (N9): the hosted screens are mounted by their own code; the tab is drawn again in place (no page change) */
      if (NSX())
        NSX().mount({
          K,
          X,
          n,
          key: SKEY(n),
          list: () => searchesOf(X, n),
          panel: () => root.querySelector('[data-tp="searches"]'),
          repaint: anim => paintSearches(root, K, X, n, anim),
          fold: (/** @type {boolean} */ v) => foldView(root, v)
        });
      const card = one(root, '[data-tp="searches"] [data-s-run]'),
        cq = (/** @type {string} */ q) =>
          card ? one(card, q) : null; /* need-search: at step 1 the list is wired with no typing card */
      const /** @type {HTMLTextAreaElement | null} */ ta = card
          ? oneOf(card, "[data-s-sq]", HTMLTextAreaElement)
          : null,
        rb = cq("[data-s-runsearch]"),
        chips = cq("[data-s-sxchips]"),
        f0 = SF();
      if (f0 && f0.box && ta)
        f0.box(
          K,
          ta,
          cq("[data-s-sxhl]")
        ); /* r12: what is typed is marked as in the New search box (screen.js, one reading) */
      if (ta)
        ta.addEventListener("input", () => {
          const v = ta.value,
            f = SF();
          if (f) f.setDraft(SKEY(n), v);
          sxState(rb, !!(v.trim() || sxChips(K, X, n)));
          if (chips) chips.classList.toggle("o01nt-sxo", !!v.trim());
        });
      if (ta)
        ta.addEventListener("keydown", e => {
          if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
            e.preventDefault();
            e.stopPropagation();
            sxRun(K, X, n, ta.value);
          }
        });
      if (rb)
        rb.addEventListener("click", e => {
          e.preventDefault();
          e.stopPropagation();
          if (rb.getAttribute("aria-disabled") === "true") {
            if (ta) ta.focus();
            return;
          }
          sxRun(K, X, n, ta ? ta.value : "");
        });
      const /** @type {HTMLElement | null} */ list = root.querySelector('[data-tp="searches"] .o01nt-sl'),
        open = (/** @type {HTMLElement} */ el) => {
          const s = searchesOf(X, n)[Number(el.dataset.sSline)];
          if (!s) return;
          if (NSX())
            return NSX().open(X.searches.indexOf(s)); /* need-search (N3): the line opens that search in the tab */
          Object.assign(Q, { tab: "people", step: null, person: null, top: 0 });
          T.state.f = [{ c: "source", op: "in", v: [SN(s)] }];
          T.state.q = "";
          setUrlTab("people");
          again(K);
        };
      /* need-found (W7): "Run now" on a search that was never run opens it on the Searches screen and starts its run there (O01SRGO, the path of
       New search: the screen's own run). Clicking it is the person's go: the search's criteria are confirmed with it, as "Confirm and search" does. */
      const runNow = (/** @type {HTMLElement} */ b) => {
        const s = searchesOf(X, n)[Number(b.dataset.sRunnow)],
          at = s ? X.searches.indexOf(s) : -1;
        if (at < 0) return;
        if (!X.searchOK(s)) X.confirmSearch(s, n);
        if (O01SRGO) O01SRGO(at);
        if (NSX()) return NSX().open(at);
        K.go("o01-searches", null, "s=" + at);
        K.setState("one");
      }; /* need-search (N3): opened and run in the tab */
      if (list) {
        list.addEventListener("click", e => {
          const rb = near(e, "[data-s-runnow]");
          if (rb) {
            e.stopPropagation();
            return runNow(rb);
          }
          const el = near(e, "[data-s-sline]");
          if (el) {
            e.stopPropagation();
            open(el);
          }
        });
        list.addEventListener("keydown", e => {
          const el = near(e, "[data-s-sline]");
          if (el && (e.key === "Enter" || e.key === " ")) {
            e.preventDefault();
            open(el);
          }
        });
      }
    }
    function notesHTML(/** @type {App} */ K, /** @type {Needs} */ X, /** @type {Need} */ n) {
      const D = DOC(),
        list = noteList(n);
      const card = D
        ? `<section class="card o01nt-cd o01nt-nc" data-s-notes><div class="o01nt-ch">${K.ic("notebook-pen")}<b>Notes</b><span class="cnt" data-s-ncount>${list.length}</span><span class="sp"></span><span class="o01nt-seg" role="group" aria-label="Which notes"><button class="${Q.nf === "client" ? "" : "on"}" data-s-nf="all">All</button><button class="${Q.nf === "client" ? "on" : ""}" data-s-nf="client">Client</button></span></div>
      <div class="o01nt-comp" data-s-comp><div class="o01nt-compi">${K.ic("pencil")}<textarea data-s-notein rows="1" placeholder="Write a note" aria-label="Write a note"></textarea><kbd class="kbd" data-tip="Add a note from anywhere on the page">⇧N</kbd></div><div class="o01nt-compf"><button class="chip sm" data-s-notecl aria-pressed="false">${K.ic("building-2")}Client</button><span class="sp"></span><button class="btn sm pri" data-s-noteadd disabled>Add note</button></div></div>
      <div data-s-nlist class="${D ? "ned ned-nlt" : ""}">${
        list
          .filter(o => Q.nf !== "client" || o.tag === "Client")
          .map(o => noteHTML(K, o, n))
          .join("") || noNotes()
      }</div><div class="o01nt-cf">${K.ic("mic")}<span>${REAL() ? "Meeting recorder: no meeting linked to this need" : "Meeting recorder: 1 meeting linked to this need"}</span><span class="sp"></span><button class="btn xs" disabled data-tip="The meeting recorder is connected next week">${K.ic("refresh-cw")}Sync</button></div></section>`
        : `<section class="card o01nt-dc" data-s-nodoc><div class="o01nt-dh">${K.ic("notebook-pen")}<b>Notes</b></div><p class="o01nt-ph">The notes of this need open here.</p></section>`;
      return `<div class="o01nt-bg notes">${card}<div class="o01nt-rail">${clientCard(K, X, n)}</div><div class="o01nt-vslot" data-s-vslot></div></div>`;
    }
    const tabsBar = (/** @type {App} */ K, /** @type {Needs} */ X, /** @type {Need} */ n, /** @type {string} */ tab) =>
      `<nav class="o01nt-tabs" role="tablist">${TABS.map(([id, ic, l]) => `<button role="tab" data-s-tab="${id}" class="${tab === id ? "on" : ""}" aria-selected="${tab === id}">${K.ic(ic)}${l}${id === "brief" ? "" : `<span class="n" data-s-tn="${id}">${fmt(id === "people" ? peopleCount(n) : id === "searches" ? searchesOf(X, n).length : noteCount(n))}</span>`}</button>`).join("")}<span class="o01nt-saved" data-s-saved></span><i class="o01nt-ul"></i></nav>`;
    const clientPop = (
      /** @type {App} */ K
    ) => `<div class="o01ov" data-s-clpop><div class="o01sheet o01nt-clw" role="dialog" aria-label="New client"><header><span class="tile sm t-soft">${K.ic("building-2")}</span><h2>New client</h2><span class="sp"></span><button class="btn icon sm" data-s-clx aria-label="Close" data-tip="Close  Esc">${K.ic("x")}</button></header>
    <div class="o01nt-clb"><label><span>Client name</span><input data-s-ncl-name autocomplete="off" spellcheck="false"></label><label><span>Team of the client</span><input data-s-ncl-team autocomplete="off" spellcheck="false" placeholder="Team or department"></label><label><span>Contact person</span><input data-s-ncl-contact autocomplete="off" spellcheck="false" placeholder="Name or role"></label><label><span>Place</span><input data-s-ncl-place autocomplete="off" spellcheck="false" placeholder="City"></label><p class="o01nt-note2" data-s-nclbo hidden>${K.ic("database")}A client with this name exists in the CRM. ${K.esc(APPBRAND.name)} links the two.</p></div>
    <footer><small class="o01nt-fsm">Saved in ${K.esc(APPBRAND.name)} only</small><span class="sp"></span><button class="btn sm" data-s-clx>Cancel</button><button class="btn sm pri" data-s-ncl-ok disabled>Create the client</button></footer></div></div>`;
    /* ---- the live parts of the page, wired once per drawing of the screen (mount) ---- */
    const setUrlTab = (/** @type {string} */ t) => {
      try {
        const u = new URL(location.href);
        if (u.searchParams.get("tab") === t) return;
        u.searchParams.set("tab", t);
        history.replaceState(history.state, "", u);
      } catch (e) {
        /* no address change */
      }
    };
    /** @param {boolean} [instant] */
    function placeUl(/** @type {HTMLElement} */ root, instant) {
      const nav = root.querySelector(".o01nt-tabs"),
        /** @type {HTMLElement | null} */
        ul = nav && nav.querySelector(".o01nt-ul"),
        /** @type {HTMLElement | null} */
        on = nav && nav.querySelector("[data-s-tab].on");
      if (!ul || !on) return;
      const go = () => {
        ul.style.transform = `translateX(${on.offsetLeft + 8}px) scaleX(${Math.max(1, on.offsetWidth - 16) / 100})`;
      };
      if (instant) {
        ul.style.transition = "none";
        go();
        ul.getBoundingClientRect();
        ul.style.transition = "";
      } else go();
    }
    function setTab(/** @type {HTMLElement} */ root, /** @type {string} */ t, /** @type {App} */ K) {
      if (t === Q.tab || !TABS.some(x => x[0] === t)) return false;
      const sc = document.querySelector("#view .scr"),
        old = root.querySelector(`[data-tp="${Q.tab}"]`),
        nw = root.querySelector(`[data-tp="${t}"]`);
      if (!nw) return false;
      Q.scroll[Q.tab] = sc ? sc.scrollTop : 0;
      Q.tab = t;
      Q.tabAuto = false;
      foldView(
        root,
        t === "searches" && NSX() && NSX().fold()
      ); /* the funnel folds for a search open in the Searches tab only; another tab shows the form the person keeps */
      qsa(root, "[data-s-tab]").forEach(b => {
        if (!b.closest(".o01nt-tabs")) return;
        const on = b.dataset.sTab === t;
        b.classList.toggle("on", on);
        b.setAttribute("aria-selected", String(on));
      });
      if (Q.doc && Q.doc.el)
        Q.doc.el.style.display =
          t === "brief"
            ? ""
            : "none"; /* off the Brief tab the document is not displayed: its own Shift+N then leaves the key to the page */
      if (old) old.classList.remove("on");
      nw.classList.add("on");
      placeUl(root);
      rise(nw, 6, 160);
      if (sc) sc.scrollTop = Q.scroll[t] || 0;
      setUrlTab(t);
      return true;
    }
    /* need-search: the Searches tab drawn again in place (step 1, a search opened or closed): the new content rises in with one short move */
    function paintSearches(
      /** @type {HTMLElement} */ root,
      /** @type {App} */ K,
      /** @type {Needs} */ X,
      /** @type {Need} */ n,
      /** @type {boolean | undefined} */ anim
    ) {
      const p = root.querySelector('[data-tp="searches"]');
      if (!p) return;
      const html = searchesHTML(K, X, n);
      p.innerHTML = html;
      K.icons();
      mountSearches(root, K, X, n);
      if (anim) rise(p.firstElementChild, 6, 160);
      const tn = root.querySelector('.o01nt-tabs [data-s-tn="searches"]'),
        c = fmt(searchesOf(X, n).length);
      if (tn && tn.textContent !== c) tn.textContent = c;
    } /* a search made in the tab counts at once */
    /* need-search (N2, N7): the funnel folds to its one line while a search is open in the tab, with its own motion; back on the list, the form the person had */
    function foldView(/** @type {HTMLElement} */ root, /** @type {boolean} */ v) {
      const f = root.querySelector(".o01flow.need");
      if (!f) return;
      const on = !!v || !!UIP().fold;
      if (f.classList.contains("fold") === on) return;
      f.classList.toggle("fold", on);
      const b = f.querySelector("[data-s-fold]");
      if (b) b.setAttribute("aria-pressed", String(on));
      if (!on && !still()) {
        f.classList.add("unf");
        clearTimeout(Q.unf);
        Q.unf = setTimeout(() => f.classList.remove("unf"), 340);
      }
    }
    function setFold(/** @type {HTMLElement} */ root, /** @type {boolean} */ v) {
      const f = root.querySelector(".o01flow.need");
      if (!f) return;
      const u = UIP();
      u.fold = !!v;
      uipSave();
      f.classList.toggle("fold", !!v);
      const b = f.querySelector("[data-s-fold]");
      if (b) b.setAttribute("aria-pressed", String(!!v));
      if (!v && !still()) {
        f.classList.add("unf");
        clearTimeout(Q.unf);
        Q.unf = setTimeout(() => f.classList.remove("unf"), 340);
      }
    }
    /* a count that changed since the last drawing rolls to its new value; the bands change thickness */
    function rollCounts(/** @type {HTMLElement} */ root, /** @type {string} */ nk) {
      const now = [...root.querySelectorAll(".o01flow.need .o01fc .v b")].map(b => b.textContent),
        was = Q.cnt[nk];
      Q.cnt[nk] = now;
      if (!was || still()) return;
      now.forEach((v, i) => {
        if (was[i] !== v) {
          const b = root.querySelectorAll(".o01flow.need .o01fc .v b")[i];
          if (b && b.animate)
            b.animate(
              [
                { transform: "translateY(55%)", opacity: 0.15 },
                { transform: "none", opacity: 1 }
              ],
              { duration: 200, easing: EASE }
            );
        }
      });
      if (now.some((v, i) => was[i] !== v))
        root
          .querySelectorAll(".o01flow.need .o01fsvg path")
          .forEach(
            (/** @type {Element} */ p) =>
              p.animate &&
              p.animate([{ transform: "scaleY(.82)" }, { transform: "none" }], { duration: 300, easing: EASE })
          );
    }
    /** @param {HTMLElement} [root] */
    const closeClientPop = root => {
      const p = document.querySelector("[data-s-clpop]");
      if (p) p.remove();
    };
    function openClientPop(/** @type {App} */ K, /** @type {HTMLElement} */ root) {
      closeClientPop();
      const host = root.querySelector(".o01nd") || root;
      host.insertAdjacentHTML("beforeend", clientPop(K));
      K.icons();
      const pop = must(host, "[data-s-clpop]", HTMLElement);
      const nm = must(pop, "[data-s-ncl-name]", HTMLInputElement);
      const ok = must(pop, "[data-s-ncl-ok]", HTMLButtonElement);
      pop.addEventListener("input", e => {
        if (e.target === nm) {
          ok.disabled = !nm.value.trim();
          const v = nm.value.trim().toLowerCase(),
            X = data(K),
            known = new Set(
              [...X.needs.map(x => x.client), ...(REAL() ? Q.rq.list || [] : X.crm || []).map(r => r.c)]
                .filter(Boolean)
                .map(c => String(c).toLowerCase())
            ),
            bo = must(pop, "[data-s-nclbo]", HTMLElement);
          bo.hidden = !(v.length >= 3 && known.has(v));
        }
      });
      pop.addEventListener("keydown", e => {
        if (e.key === "Escape") {
          e.stopPropagation();
          closeClientPop();
        }
        if (e.key === "Enter" && hit(e, "input") && !ok.disabled) ok.click();
      });
      pop.addEventListener("click", e => {
        if (e.target === pop || near(e, "[data-s-clx]")) closeClientPop();
      });
      setTimeout(() => nm.focus(), 30);
      return pop;
    }
    /* the open requests offered by "Use" on an empty need: read from the copy of CRM (the requests that are a need already left out), never from CRM live */
    function loadRequests(/** @type {App} */ K, /** @type {Needs} */ X, /** @type {Need} */ n) {
      if (!REAL() || Q.rq.st !== "idle") return;
      Q.rq.st = "wait";
      const held = heldIds(X),
        /** @type {CopyBody} */
        body = { open: true, limit: 20 };
      if (held.length) body.exclude = held;
      copyAsk("POST", "/requests", body)
        .then(r => {
          if (!r || r.available === false || !Array.isArray(r.requests)) {
            Q.rq.st = "off";
            Q.rq.why = r && r.empty === true ? copyEmpty : "The CRM copy did not answer.";
          } else {
            Q.rq.list = r.requests.map(copyLine);
            Q.rq.total = Number(r.total) || Q.rq.list.length;
            Q.rq.st = "ok";
          }
        })
        .then(() => {
          const box = document.querySelector("[data-s-rqbox]");
          if (box) {
            box.innerHTML = rqHTML(K, X, n);
            K.icons();
          }
          const sb = document.querySelector('[data-s-start="crm"] small');
          if (sb) sb.textContent = startText(X);
        });
    }
    /* review-fix-a N1 (judge-need-5 line 2): with the need's document mounted, "From a CRM request" fires "start" with the Job card's slot;
     the page draws there the open requests with Use (rqHTML, as its own empty state does); after Use the line "Filled from the CRM request"
     with Undo sits in the Job card, with the other requests under it (Use on another one fills from that one) */
    const fillNote = (/** @type {App} */ K) =>
      `<div class="ned-fill" data-s-filled>${K.ic("sparkles")}<span>Filled from the CRM request.</span><a data-s-undo role="button" tabindex="0">Undo</a></div>`;
    const rqPart = (/** @type {App} */ K, /** @type {Needs} */ X, /** @type {Need} */ n, /** @type {boolean} */ more) =>
      `<div class="o01rf-rq" data-s-rqslot>${more ? `<small class="o01rf-more">Or use another request</small>` : `<label class="o01nt-fld wide">${K.ic("search")}<input data-s-rqf autocomplete="off" spellcheck="false" placeholder="Find a CRM request by title or client" value="${K.esc(Q.rq.q || "")}"></label>`}<div class="o01nt-rqs" data-s-rqbox>${rqHTML(K, X, n)}</div></div>`;
    /* the slot under the three starts: the document names it in its event, but its slot element is not in the page (the document's el$ keeps only
     the first element of the starts and the slot, need-doc.js line 628): the page then makes its own, right after the starts, in the Job card */
    function slotOf(/** @type {import("./need-doc.js").Detail | undefined} */ det) {
      if (det && det.slot && det.slot.isConnected) return det.slot;
      const root = Q.doc && Q.doc.el,
        st = root && root.querySelector(".ned-starts");
      if (!st) return null;
      /** @type {HTMLElement | null} */
      let sl = st.parentElement ? one(st.parentElement, ":scope > [data-rf-slot]") : null;
      if (!sl) {
        sl = document.createElement("div");
        sl.className = "ned-slot";
        sl.dataset.rfSlot = "";
        st.after(sl);
      }
      return sl;
    }
    function useRequest(
      /** @type {App} */ K,
      /** @type {Needs} */ X,
      /** @type {Need} */ n,
      /** @type {CopyLine} */ r
    ) {
      const c = X.needs.find(x => x !== n && x.client && x.client === r.c);
      Q.undo = {
        v: {
          need: n.need,
          client: n.client,
          clientTeam: n.clientTeam,
          boId: n.boId,
          place: n.place,
          jobText: n.jobText,
          started: n.started,
          domain: n.domain,
          tone: n.tone,
          col: n.col,
          bq: n.bq,
          edits: n.edits,
          contact: n.contact
        },
        had: Object.keys(n)
      };
      delete n.bq;
      delete n.edits;
      Object.assign(n, { need: r.t || "New need", client: r.c || "No client", started: true });
      n.boId =
        r.id ||
        "sample-" +
          String(r.t || "")
            .toLowerCase()
            .replace(/\W+/g, "-");
      if (r.place && typeof r.place === "string") n.place = r.place;
      if (r.team && !n.clientTeam) n.clientTeam = r.team;
      if (c)
        Object.assign(n, {
          domain: c.domain || "",
          tone: c.tone || "soft",
          col: c.col || n.col,
          clientTeam: n.clientTeam || c.clientTeam || ""
        });
      if (!REAL()) {
        const i = (X.crm || []).indexOf(r),
          t = i >= 0 && O01NNREQTEXT ? String(O01NNREQTEXT(K, i) || "") : "";
        if (t) n.jobText = t;
        else delete n.jobText;
      } /* the sample requests bring their text */
      X.save("needs");
      Q.filled = String(X.needs.indexOf(n));
      if (REAL() && r.id) CLQ[r.id] = "wait";
      if (REAL() && r.id)
        copyAsk("GET", "/request?id=" + encodeURIComponent(r.id)).then(res => {
          const q = res && res.available !== false && res.request;
          CLQ[String(r.id)] = q ? "ok" : "fail";
          if (!q) return K.redraw();
          if (n.boId === r.id) n.bq = bqSnap(q);
          const t = q.text;
          if (r.team) n.clientTeam = n.clientTeam || r.team;
          if (q.place && typeof q.place === "string") n.place = n.place || q.place;
          if (t) n.jobText = String(t);
          X.save("needs");
          const D = DOC();
          if (D && D.refresh && Q.doc) D.refresh(Q.doc.el);
          K.redraw();
        });
      K.redraw();
    }
    function undoUse(/** @type {App} */ K, /** @type {Needs} */ X, /** @type {Need} */ n) {
      const u = Q.undo;
      if (!u) return;
      Object.assign(n, u.v);
      for (const k of Object.keys(u.v).filter(k => !u.had.includes(k))) Reflect.deleteProperty(n, k);
      Q.filled = null;
      Q.undo = null;
      X.save("needs");
      K.redraw();
    }
    function mount6a(
      /** @type {HTMLElement} */ root,
      /** @type {App} */ K,
      /** @type {Needs} */ X,
      /** @type {Need} */ n
    ) {
      const nk = String(X.needs.indexOf(n)),
        /** @returns {import("./need-doc.js").Ctx} */
        ctxDoc = () => ({
          K,
          X,
          need: n,
          readOnly: SHUT(n),
          noCriteria: () => !critOwn(n),
          jobNote: () => (Q.filled === nk ? fillNote(K) + rqPart(K, X, n, true) : ""),
          onChange(/** @type {string} */ kind, /** @type {import("./need-doc.js").Detail | undefined} */ det) {
            if (kind === "start") {
              const sl = slotOf(det);
              if (sl) {
                sl.innerHTML = det?.way === "crm" ? rqPart(K, X, n, false) : "";
                K.icons();
                const f = one(sl, "[data-s-rqf]");
                if (f) f.focus();
              }
              return;
            } /* N1 */
            if (kind === "criteria" && !n.critMade && !REAL()) {
              n.critMade = true;
              X.save("needs");
            }
            const bg = document.querySelector("#view .o01nt-bg:not(.notes)");
            const nb = document.querySelector("#view .o01nt-bg.notes");
            if (kind === "viewer-open") {
              if (Q.vnotes) {
                if (nb) nb.classList.add("nviewer");
              } else {
                Q.viewer = true;
                if (bg) bg.classList.add("viewer");
              }
            } else if (kind === "viewer-close") {
              Q.viewer = false;
              Q.vnotes = false;
              if (bg) bg.classList.remove("viewer");
              if (nb) nb.classList.remove("nviewer");
            } else refreshCounts(n);
            if (kind === "saving" || kind === "saved" || kind === "edit") savedMark();
            if (kind === "notes") refreshNotes(K, n);
            if (kind === "notes-all") setTab(must(document, "#view .scr", HTMLElement), "notes", K);
          }
        });
      const savedMark = () => {
        const D = DOC(),
          e = document.querySelector("[data-s-saved]");
        if (!e) return;
        let v = "";
        try {
          v = D && D.state ? D.state(docId(n)) : "";
        } catch (x) {
          v = "";
        }
        const t = v === "saving" ? "Saving" : v === "saved" ? "Saved" : "";
        if (e.textContent !== t) e.textContent = t;
      };
      const refreshCounts = (/** @type {Need} */ nn) => {
        const v = document.querySelector("#view .o01nt-tabs");
        if (!v) return;
        const set = (/** @type {string} */ id, /** @type {string} */ t) => {
          const e = v.querySelector(`[data-s-tn="${id}"]`);
          if (e && e.textContent !== String(t)) e.textContent = t;
        };
        set("people", fmt(peopleCount(nn)));
        set("searches", fmt(searchesOf(X, nn).length));
        set("notes", fmt(noteCount(nn)));
      };
      const refreshNotes = (/** @type {App} */ KK, /** @type {Need} */ nn) => {
        const l = document.querySelector("[data-s-nlist]"),
          c = document.querySelector("[data-s-ncount]");
        if (!l) return;
        const list = noteList(nn);
        l.innerHTML =
          list
            .filter(o => Q.nf !== "client" || o.tag === "Client")
            .map(o => noteHTML(KK, o, nn))
            .join("") || noNotes();
        if (c) c.textContent = String(list.length);
        KK.icons();
      };
      /* the document: one element per need, moved into the new column on a redraw; unmounted when the need changes */
      const dm = root.querySelector("[data-s-docmount]"),
        D = DOC();
      const dk = nk + "|" + docId(n) + "|" + (n.boId || "");
      if (Q.doc && Q.doc.key !== dk) {
        try {
          D && D.unmount && D.unmount(Q.doc.el);
        } catch (e) {
          /* the document is gone with its need */
        }
        Q.doc = null;
        Q.viewer = false;
      }
      /* the weights and criteria of the need as the document drew them: changed on another screen (the calibration of the Criteria page), the
       kept document draws its criteria part again when it comes back */
      const wSig = () => {
        const m = critOwn(n) ? X.model : null;
        return m && m.S ? JSON.stringify([(m.crit || []).map(c => c.id), m.S.w]) : "";
      };
      if (dm && D && D.mount) {
        if (Q.doc && Q.doc.el) {
          dm.append(Q.doc.el);
          const s = wSig(),
            I = Q.doc.el.__ned;
          if (s !== Q.doc.wsig && I && I.redrawCrit && !Q.doc.el.contains(document.activeElement)) I.redrawCrit();
          Q.doc.wsig = s;
        } else {
          const el = document.createElement("div");
          el.className = "o01nt-docin";
          dm.append(el);
          try {
            D.mount(el, ctxDoc());
          } catch (e) {
            el.innerHTML = `<section class="card o01nt-dc"><p class="o01nt-ph">The document of this need did not open.</p></section>`;
          }
          Q.doc = { key: dk, el, real: !!D.refresh, wsig: wSig() };
        }
      }
      if (Q.doc && Q.doc.el)
        qsa(Q.doc.el, "[data-ned-cal]").forEach(cb => {
          if (n.state === "filled" || SHUT(n)) {
            if (cb.classList.contains("pri")) {
              cb.classList.remove("pri");
              cb.dataset.nedPri = "1";
            }
          } else if (cb.dataset.nedPri) {
            cb.classList.add("pri");
            delete cb.dataset.nedPri;
          }
        });
      root.querySelectorAll(".o01flow.need .o01fc .v b, .o01flow.need .o01fleg b").forEach(b => {
        if (/^\d{4,}$/.test(b.textContent)) b.textContent = fmt(b.textContent);
      });
      if (Q.doc && Q.doc.el) Q.doc.el.style.display = Q.tab === "brief" ? "" : "none";
      root
        .querySelectorAll(".o01flow.need .o01fc")
        .forEach((a, /** @type {number} */ i) =>
          a.classList.toggle("o01nt-aft", Q.step != null && i > Q.step)
        ); /* the filter is "this step or further": the steps after it are tinted */
      savedMark();
      rollCounts(root, nk);
      placeUl(root, true);
      setUrlTab(Q.tab);
      const sc = document.querySelector("#view .scr");
      if (sc && Q.scroll[Q.tab] && !Q.keep && !Q.toTable) sc.scrollTop = Q.scroll[Q.tab];
      loadRequests(K, X, n);
      const send = () => {
        /** @type {HTMLTextAreaElement | null} */
        const ta = root.querySelector("[data-s-notein]"),
          v = ta ? ta.value.trim() : "";
        if (!v || !D || !D.addNote) return;
        const cl = root.querySelector("[data-s-notecl]"),
          tag = cl && cl.getAttribute("aria-pressed") === "true" ? "Client" : "";
        D.addNote(docId(n), v, tag);
        if (ta) ta.value = "";
        if (ta) ta.style.height = "";
        must(root, "[data-s-noteadd]", HTMLButtonElement).disabled = true;
        if (cl) cl.setAttribute("aria-pressed", "false");
        refreshNotes(K, n);
        refreshCounts(n);
        rise(root.querySelector("[data-s-note]"), 8, 180);
      };
      root.addEventListener("input", e => {
        const noteIn = field(e, "[data-s-notein]");
        if (noteIn) {
          must(root, "[data-s-noteadd]", HTMLButtonElement).disabled = !noteIn.value.trim();
          noteIn.style.height = "auto";
          noteIn.style.height = Math.min(160, noteIn.scrollHeight) + "px";
        }
        const rqIn = field(e, "[data-s-rqf]");
        if (rqIn) {
          Q.rq.q = rqIn.value;
          const box = root.querySelector("[data-s-rqbox]");
          if (box) {
            box.innerHTML = rqHTML(K, X, n);
            K.icons();
          }
        }
        const cFind = field(e, "[data-s-cfind]");
        if (cFind) {
          const q = cFind.value.trim().toLowerCase(),
            cs = [...new Set(X.needs.map(x => x.client).filter(c => c && c !== "No client"))]
              .filter(c => !q || c.toLowerCase().includes(q))
              .slice(0, 4),
            res = root.querySelector("[data-s-cres]");
          if (res)
            res.innerHTML = q
              ? cs.length
                ? cs
                    .map(
                      c =>
                        `<button class="o01nt-cp" data-s-cpick="${K.esc(c)}">${K.ic("building-2")}${K.esc(c)}</button>`
                    )
                    .join("")
                : `<small class="o01nt-cp none">No client of this name yet. Create it with New client.</small>`
              : "";
          K.icons();
        }
      });
      root.addEventListener("keydown", e => {
        if (e.key === "Enter" && e.target instanceof HTMLElement && e.target.matches("[data-ned-nrec]")) {
          e.preventDefault();
          e.target.click();
          return;
        }
        if (hit(e, "[data-s-notein]") && e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
          e.preventDefault();
          send();
        }
      });
      root.addEventListener("click", e => {
        const t = near(
          e,
          "[data-s-tab],[data-s-fold],[data-s-start],[data-s-use],[data-s-undo],[data-s-newclient],[data-s-openall],[data-s-bmrow],[data-s-first] button,[data-s-done] button,[data-s-noteadd],[data-s-notecl],[data-s-cpick],[data-s-ncl-ok],[data-s-stop],[data-s-nf],[data-ned-nck],[data-ned-nrec]"
        );
        if (!t) return;
        const d = t.dataset;
        if (t.matches("[data-s-tab]")) {
          e.__o6 = true;
          e.preventDefault();
          setTab(root, String(d.sTab), K);
          return;
        }
        if (t.matches("[data-s-fold]")) {
          e.__o6 = true;
          return setFold(root, !must(root, ".o01flow.need", HTMLElement).classList.contains("fold"));
        }
        if (d.sStart) {
          e.__o6 = true;
          if (d.sStart === "crm") {
            /** @type {HTMLElement | null} */
            const f = root.querySelector("[data-s-rqf]");
            if (f) f.focus();
            return;
          }
          n.started = true;
          X.save("needs");
          return K.redraw();
        }
        if (d.sUse != null) {
          e.__o6 = true;
          const r = (Q.rq.shown || [])[+d.sUse];
          if (r) useRequest(K, X, n, r);
          return;
        }
        if (t.matches("[data-s-undo]")) {
          e.__o6 = true;
          return undoUse(K, X, n);
        }
        if (t.matches("[data-s-newclient]")) {
          e.__o6 = true;
          return openClientPop(K, root);
        }
        if (d.sCpick != null) {
          e.__o6 = true;
          const c = X.needs.find(x => x.client === d.sCpick);
          Object.assign(n, {
            client: d.sCpick,
            domain: c ? c.domain || "" : "",
            tone: c ? c.tone || "soft" : "soft",
            col: c ? c.col || n.col : n.col,
            clientTeam: n.clientTeam || (c && c.clientTeam) || ""
          });
          X.save("needs");
          return K.redraw();
        }
        if (t.matches("[data-s-openall]")) {
          e.__o6 = true;
          return setTab(root, "people", K);
        }
        if (d.sBmrow != null) {
          e.__o6 = true;
          Q.person = +d.sBmrow;
          Q.tab = "people";
          Q.top = 0;
          return again(K);
        }
        if (t.matches("[data-s-first] button")) {
          e.__o6 = true;
          if (t.hasAttribute("data-s-review")) return setTab(root, "people", K);
          const u = UIP();
          u.cal[nk] = 1;
          uipSave();
          return K.go("o01-criteria");
        }
        if (t.matches("[data-s-done] button")) {
          e.__o6 = true;
          if (t.hasAttribute("data-s-reopen")) {
            n.state = "running";
            X.save("needs");
            return K.redraw();
          }
          return K.go("o01-newneed");
        }
        if (t.matches("[data-ned-nck]")) {
          e.__o6 = true;
          const /** @type {HTMLElement | null} */ row = t.closest("[data-nid]"),
            /** @type {HTMLElement | null} */
            td = t.closest(".ned-td"),
            r = D && row && td ? D.tickNote(docId(n), row.dataset.nid ?? "", Number(td.dataset.nt)) : null;
          if (r != null) {
            t.classList.toggle("on", r);
            t.setAttribute("aria-checked", String(r));
            td?.classList.toggle("done", r);
          }
          return;
        }
        if (t.matches("[data-ned-nrec]")) {
          e.__o6 = true;
          /** @type {HTMLElement | null} */
          const row = t.closest("[data-nid]");
          const slot = t.closest("[data-tp=notes]") && one(root, "[data-s-vslot]");
          if (row && slot && D && D.openRecording) {
            Q.vnotes = true;
            D.openRecording(docId(n), row.dataset.nid ?? "", slot);
          }
          return;
        }
        if (d.sNf) {
          e.__o6 = true;
          Q.nf = d.sNf;
          t.parentElement?.querySelectorAll("button").forEach(b => b.classList.toggle("on", b === t));
          return refreshNotes(K, n);
        }
        if (t.matches("[data-s-stop]")) {
          e.__o6 = true;
          stopRun(searchesOf(X, n).find(runOf));
          return K.redraw();
        }
        if (t.matches("[data-s-noteadd]")) {
          e.__o6 = true;
          return send();
        }
        if (t.matches("[data-s-notecl]")) {
          e.__o6 = true;
          return t.setAttribute("aria-pressed", String(t.getAttribute("aria-pressed") !== "true"));
        }
        if (t.matches("[data-s-ncl-ok]")) {
          e.__o6 = true;
          const p = t.closest("[data-s-clpop]"),
            v = (/** @type {string} */ s) => ((p && oneOf(p, s, HTMLInputElement)?.value) || "").trim();
          Object.assign(n, { client: v("[data-s-ncl-name]"), clientTeam: v("[data-s-ncl-team]") });
          if (v("[data-s-ncl-contact]")) clSave(K, X, n, "contact", v("[data-s-ncl-contact]"));
          if (v("[data-s-ncl-place]")) clSave(K, X, n, "place", v("[data-s-ncl-place]"));
          X.save("needs");
          closeClientPop();
          K.redraw();
        }
      });
    }
    /* the head's own actions (pause or resume the searches, close or reopen the need) named again in the top bar, never shown on a wide screen
     (lane-need.css): on a phone the shell lists them in its "more actions" sheet; a click there clicks the head's own button */
    const headActs = (/** @type {App} */ K) => {
      const n = data(K).open;
      if (!n) return "";
      const p = n.state === "paused",
        one = (/** @type {string} */ sel, /** @type {string} */ ic, /** @type {string} */ l) =>
          `<button type="button" class="btn o01nd-ha" data-nd-ha="${sel}" aria-label="${l}">${K.ic(ic)}</button>`;
      return SHUT(n)
        ? one("[data-nx-reopen]", "rotate-ccw", "Reopen")
        : one("[data-s-nst]", p ? "play" : "pause", p ? "Resume the searches" : "Pause the searches") +
            one("[data-nx-close]", "circle-check", "Close need");
    };
    document.addEventListener("click", e => {
      const b = near(e, "[data-nd-ha]");
      if (!b) return;
      /** @type {HTMLElement | null} */
      const h = document.querySelector("#view .o01nh " + b.dataset.ndHa);
      if (h) h.click();
    });
    reg("o01-need", {
      title: "Need",
      icon: "briefcase",
      nav: "o01-need",
      states: [
        ["loaded", "People of the need"],
        ["wide", "The table moved to the right"],
        ["cols", "The columns menu"],
        ["ticked", "Three people ticked"],
        ["edit", "Set the status of the ticked"],
        ["status", "Change one status"],
        ["group", "Grouped by status"],
        ["sort2", "Sorted on two levels"],
        ["filter", "Two filters"],
        ["search", "Search with its filters"],
        ["empty", "No one matches"],
        ["views", "A saved view"],
        ["save", "Save a view"],
        ["export", "Export"],
        ["open", "Criteria and schedule open"],
        ["step", "A funnel step picked"],
        ["person", "A person beside the table"]
      ],
      crumbs: (/** @type {App} */ K) => {
        const n = data(K).open;
        if (!n) return `<a data-go="o01-needs">Needs</a>`;
        return `<a data-go="o01-needs">Needs</a>${K.ic("chevron-right")}${n.client && n.client !== "No client" ? `<a data-go="o01-client" data-arg="client=${K.esc(encodeURIComponent(n.client))}" data-tip="Open the page of the client">${K.esc(n.client)}</a>${K.ic("chevron-right")}` : ""}<b>${K.esc(n.need)}</b>`;
      },
      acts: (/** @type {App} */ K) =>
        `<button class="btn" data-go="o01-criteria">${K.ic("sliders-horizontal")}<span class="lbl">Calibrate</span></button><button class="btn pri" data-go="o01-search">${K.ic("plus")}<span class="lbl">New search</span></button>${headActs(K)}`,
      html(/** @type {App} */ K, /** @type {string} */ st) {
        if (NSX() && document.querySelector("#view .scr.v-o01-need")) NSX().keepTop();
        else if (NSX())
          NSX().enter(); /* need-search: a full drawing while a search is open in the tab keeps the scroll; a visit from another screen opens no start window */
        const X = data(K),
          n = X.open;
        if (O01SRTAKE)
          O01SRTAKE(K); /* the people of a run of the timer join their need before the first visit to Searches */
        /* real mode, first day: no open need. A calm empty state with the one next action (REAL-MODE.md rule 3) */
        if (!n)
          return `<div class="o01 o01nd"><div class="o01col"><section class="card o01ptw big" data-s-noneed><div class="o01nt-empty"><span class="tile t-soft">${K.ic("briefcase")}</span><b>No need yet</b><small>Create a need from a CRM request</small><button class="btn sm pri" data-go="o01-newneed">${K.ic("plus")}Create a need from a CRM request</button></div></section></div></div>`;
        const top = ranked(K),
          P = top;
        keepOpen(X);
        if (Q.rs && Q.rs.i !== Q.person) Q.rs = null;
        {
          const nk = String(X.needs.indexOf(n)),
            ut = new URLSearchParams(location.search).get("tab");
          Q.scroll = Q.scroll || {};
          Q.cnt = Q.cnt || {};
          Q.rq = Q.rq || { st: "idle", list: [], q: "", shown: [] };
          const filled = peopleCount(n) > 0 || peopleComing(X, n);
          if (Q.tabNeed !== nk) {
            Q.tabNeed = nk;
            /* a need with people, or with people on their way from a run, opens on its ranked table; an empty need on its Brief, the ways to start.
             A tab the page picks (not the address's, not a click) follows the need until the person picks one: tabAuto */
            Q.tabAuto = !TABS.some(x => x[0] === ut);
            Q.tab = !Q.tabAuto ? (ut ?? "") : filled ? "people" : "brief";
            Q.scroll = {};
            Q.filled = null;
            Q.undo = null;
            Q.viewer = false;
            Q.rq = { st: "idle", list: [], q: "", shown: [] };
          } else if (!TABS.some(x => x[0] === Q.tab)) Q.tab = "brief";
          else if (Q.tabAuto && Q.tab === "brief" && filled) Q.tab = "people"; /* people came after it */
        }
        if (!(Q.ncEl && Q.ncEl.isConnected) && O01CW)
          Object.assign(CWN(), { st: "edit", props: [], reason: "" }); /* a new visit: nothing open by itself */
        if (st !== Q.last) {
          Q.last = st;
          Q.open = st === "open";
          Q.step = st === "step" ? 2 : null;
          Q.person = st === "person" ? K.idx(top[1]) : null;
          Object.assign(Q, {
            stat: {},
            own: {},
            mem: {},
            seqm: null,
            top: 0,
            keep: false,
            quiet: false,
            toTable: !["loaded", "open", "step", "person"].includes(st)
          });
          if (["open", "step", "person"].includes(st) || !["loaded"].includes(st)) Q.tab = "people";
          T.set(TSTATE(K)[st] || {});
          if (!TSTATE(K)[st]) tickLoad(K);
        }
        /* 6 Dec (side bar, "To review"): the address parameter filter=review opens the People tab on the people at Sourced; read once, then removed from the address */
        {
          const u = new URL(location.href);
          if (u.searchParams.get("filter") === "review") {
            u.searchParams.delete("filter");
            try {
              history.replaceState(history.state, "", u);
            } catch (e) {
              /* no address change */
            }
            Object.assign(Q, { tab: "people", step: null, person: null, top: 0 });
            T.state.f = [{ c: "status", op: "in", v: [STEPS[0]] }];
            T.state.q = "";
          }
        }
        const RKf = rankOf(K),
          crm = (/** @type {Person} */ p) => (RKf.pos.get(p) || 0) % 3 === 1,
          cnt = (/** @type {(p: Person) => boolean} */ f) =>
            STEPS.map(
              (_, /** @type {number} */ i) => P.filter((/** @type {Person} */ p) => f(p) && stp(K, p) >= i).length
            ),
          cL = cnt((/** @type {Person} */ p) => !crm(p)),
          cB = cnt(crm);
        const so = savedOnly(n),
          c = so
            ? counts(n).map(v => +v || 0)
            : STEPS.map((_, /** @type {number} */ i) => P.filter((/** @type {Person} */ p) => stp(K, p) >= i).length),
          sel = Q.person != null ? K.P[Q.person] : null;
        /* need-found (W8): real mode, Sourced = what the need's searches found (each search's last run count), the people search = that sum, CRM = the need's people
         from CRM; Selected and the next keep the one function's figures. With no run that found someone, the figures stay those of the list. */
        const SR = REAL() && !so ? searchesOf(X, n).filter(s => s && s.run && typeof s.run === "object") : [],
          fsum = SR.reduce((a, s) => a + foundOfS(s), 0),
          fby = SR.filter(s => foundOfS(s) > 0).length;
        if (REAL() && !so) {
          cB[0] = P.filter((/** @type {Person} */ p) => p && p.bo && p.bo.id != null).length;
          cB.forEach((v, /** @type {number} */ i) => {
            if (i) cB[i] = P.filter((/** @type {Person} */ p) => p && p.bo && p.bo.id != null && stp(K, p) >= i).length;
          });
          for (let i = 0; i < cL.length; i++) cL[i] = c[i] - cB[i];
          if (fsum > 0) {
            c[0] = fsum;
            cL[0] = fsum;
          }
        }
        const srcTip =
          fsum > 0 ? ` data-tip="found by ${fby} ${fby === 1 ? "search" : "searches"}" data-s-sourced="${fsum}"` : "";
        return `<div class="o01 o01nd ${sel ? "open" : ""} ${Q.quiet ? "quiet" : ""}"><div class="o01col"><header class="o01nh">${!n.client || n.client === "No client" ? `<span class="tile letter t-ink">?</span>` : LG(K, n, "lg")}<div class="tt"><h1>${K.esc(n.need)}</h1><small>${n.client && n.client !== "No client" ? `<a class="o01cl2-lnk" data-go="o01-client" data-arg="client=${K.esc(encodeURIComponent(n.client))}" data-tip="Open the page of the client">${K.esc(n.client)}</a>` : K.esc(n.client || "No client")}${n.clientTeam ? ` · ${K.esc(n.clientTeam)}` : ""}${BO(n) ? ` · ${BO(n)?.reference ? `Ref ${K.esc(BO(n)?.reference)} · ` : ""}Start ${K.esc(startOf(BO(n)))}` : ""}${n.state === "filled" ? (n.filledAt ? ` · filled on ${K.esc(dayTxt(String(n.filledAt).slice(0, 10)))}` : "") : n.closes ? ` · closes ${K.esc(n.closes)}` : ""}</small></div><span class="sp"></span>${faces(K, n.own || [], 26)}${isDraft(K, X, n) ? K.pill("Draft", "mute") : status(K, n)}${SHUT(n) ? reopenBtn(K, n) : `<button class="btn icon sm" data-s-nst="${n.state === "paused" ? "running" : "paused"}" data-tip="${n.state === "paused" ? "Resume the searches" : "Pause the searches"}" aria-label="${n.state === "paused" ? "Resume the searches" : "Pause the searches"}">${K.ic(n.state === "paused" ? "play" : "pause")}</button><button type="button" class="btn o01nx-cbtn" data-nx-close="${ix(n)}">${K.ic("circle-check")}Close need</button>`}</header>
        <section class="card o01flow need ${UIP().fold || (Q.tab === "searches" && NSX() && NSX().fold()) ? "fold" : ""}"><button class="o01nt-fold" data-s-fold aria-pressed="${!!UIP().fold}" aria-label="Fold or unfold the funnel" data-tip="Fold the funnel  F">${K.ic("chevron-up")}</button>${
          so
            ? `${F.svg([{ col: "#0078d7", v: c }], { h: 130, glow: true })}<div class="o01fleg"><span data-tip="The saved figures of this need, the same as its card"><i style="background:var(--chart)"></i>All sources<b class="num">${c[0]}</b></span><small class="o01smp">sample</small></div>`
            : `${F.svg(
                [
                  { col: "#0078d7", v: cL },
                  { col: "#374151", v: cB }
                ],
                { h: 130, glow: true }
              )}<div class="o01fleg"><span><i style="background:var(--chart)"></i>${APPSERVICE.searchHead}<b class="num">${cL[0]}</b></span><span><i style="background:#374151"></i>CRM<b class="num">${cB[0]}</b></span></div>`
        }<div class="o01fcs">${STEPS.map((l, /** @type {number} */ i) => F.col(K, l, SIC[i], c[i], i ? c[i - 1] : 0, `data-s-step="${i}"${i ? "" : srcTip}`, Q.step === i)).join("")}</div></section>
        ${tabsBar(K, X, n, Q.tab)}<div class="o01nt-tps"><div class="o01nt-tp ${Q.tab === "brief" ? "on" : ""}" data-tp="brief" role="tabpanel">${briefHTML(K, X, n, top)}</div><div class="o01nt-tp ${Q.tab === "people" ? "on" : ""}" data-tp="people" role="tabpanel">${dropdown(K, X)}
        ${noCrit(K, X)}${so ? `<section class="card o01ptw big" data-s-nopeople><div class="o01nt-empty"><span class="tile t-soft">${K.ic("users")}</span><b>${c[0] === 1 ? "1 person was" : `${c[0]} people were`} sourced for this need. Their profiles are not part of the sample data.</b><button class="btn sm pri" data-go="o01-search">${K.ic("search")}Run a search</button></div></section>` : !top.length && !searchesOf(X, n).length ? `<section class="card o01nt-cd">${none(K, "users", "No one yet", "People appear here after the first search of this need.", `<button class="btn sm pri" data-s-tab="searches">${K.ic("search")}Set up a search</button>`)}</section>` : REAL() && !top.length && fsum > 0 && !members(K, n).length ? `<section class="card o01nt-cd" data-s-foundline>${none(K, "users", `${fmt(fsum)} ${fsum === 1 ? "person" : "people"} found by ${fby} ${fby === 1 ? "search" : "searches"}.`, "Open a search to review them.", (s => (s ? `<button class="btn sm pri" data-s-opensrch="${X.searches.indexOf(s)}">${K.ic("search")}Open ${K.esc(s.name)}</button>` : ""))(SR.filter(s => foundOfS(s) > 0).sort((a, b) => (Date.parse(b.at || "") || 0) - (Date.parse(a.at || "") || 0))[0]))}</section>` : T.html(K)}</div><div class="o01nt-tp ${Q.tab === "searches" ? "on" : ""}" data-tp="searches" role="tabpanel">${searchesHTML(K, X, n)}</div><div class="o01nt-tp ${Q.tab === "notes" ? "on" : ""}" data-tp="notes" role="tabpanel">${notesHTML(K, X, n)}</div></div></div>
        ${sel ? personPanel(K, sel) : ""}${Q.seqm != null ? `<div class="o01nt-pop o01nt-menu" data-s-seqpop style="position:fixed;z-index:60"><small class="h">Add to a sequence</small>${SEQS.map((nm, j) => `<button data-s-seqpick="${j}">${K.ic("workflow")}<span>${K.esc(nm)}</span></button>`).join("")}</div>` : ""}</div>`;
      },
      mount(/** @type {HTMLElement} */ root, /** @type {App} */ K) {
        const card = root.querySelector(".o01ptw");
        Q.ncEl = root.querySelector(".o01nd");
        T.mount(root, K);
        reasonPanel(root, K);
        if (data(K).open && root.querySelector(".o01nt-tabs")) {
          mount6a(root, K, data(K), data(K).open);
          mountSearches(root, K, data(K), data(K).open);
          if (NSX()) NSX().putTop();
        }
        {
          /** @type {HTMLElement | null} */
          const ob = root.querySelector("[data-s-opensrch]");
          if (ob)
            ob.addEventListener("click", e => {
              e.stopPropagation();
              K.go("o01-searches", null, "state=one&s=" + ob.dataset.sOpensrch);
            });
        } /* need-found (W8): the newest search that found people (the address form Part D reads) */
        {
          const pn = root.querySelector(".o01nd>aside.o01pn.person");
          if (pn && Q.pnAt == null) pn.classList.add("o01nd-pin");
          Q.pnAt = pn ? Q.person : null;
        }
        {
          const nc = one(root, "[data-s-nocrit]"),
            X = data(K),
            S = CWN();
          const place = () => {
            const pop = one(root, "[data-s-ncpop]"),
              inp = root.querySelector(".o01sl-nci"),
              line = root.querySelector("[data-s-nocrit]");
            if (!pop || !inp || !line) return;
            const a = line.getBoundingClientRect(),
              b = inp.getBoundingClientRect();
            pop.style.left = Math.round(b.left - a.left) + "px";
          };
          const paint = () => {
            const old = root.querySelector("[data-s-nocrit]");
            if (!old || !root.isConnected) return;
            const t = document.createElement("template");
            t.innerHTML = noCrit(K, X);
            const nw = t.content.firstElementChild;
            if (!nw) return again(K);
            old.replaceWith(nw);
            K.icons();
            place();
          };
          place();
          if (nc) {
            nc.addEventListener("input", e => {
              const ncIn = field(e, "[data-s-ncq]");
              if (ncIn) S.text = ncIn.value;
            });
            nc.addEventListener("keydown", e => {
              const ncKey = field(e, "[data-s-ncq]");
              if (ncKey && e.key === "Enter") {
                e.preventDefault();
                O01CW.propose("need", ncKey.value, paint);
              }
              if (e.key === "Escape" && S.st !== "edit") {
                e.stopPropagation();
                S.st = "edit";
                S.props = [];
                paint();
              }
            });
          }
          root.addEventListener(
            "click",
            e => {
              const t = near(e, "[data-s-ncgo],[data-s-cwok],[data-s-cwx]");
              if (!t || !t.closest("[data-s-nocrit]")) return;
              e.preventDefault();
              e.stopPropagation();
              if (t.hasAttribute("data-s-ncgo")) {
                const q = oneOf(root, "[data-s-ncq]", HTMLInputElement);
                return O01CW.propose("need", q ? q.value : S.text, paint);
              }
              if (t.dataset.sCwx === "need") {
                S.st = "edit";
                S.props = [];
                return paint();
              }
              if (t.dataset.sCwok === "need") {
                const n = O01CW.confirm(X, "need");
                if (n)
                  K.toast(
                    `${n} assessment ${n === 1 ? "criterion is" : "criteria are"} confirmed. The AI now reads the people of this need.`
                  );
                return again(K);
              }
            },
            true
          );
        }
        if (Q.toTable && card)
          root.scrollTop += card.getBoundingClientRect().top - root.getBoundingClientRect().top - 12;
        else if (Q.keep) root.scrollTop = Q.top;
        Q.toTable = false;
        Q.keep = false;
        Q.quiet = false;
        {
          /** @type {HTMLElement | null} */
          const pop = root.querySelector("[data-s-seqpop]"),
            an = Q.seqm != null && root.querySelector(`[data-s-seqm="${Q.seqm}"]`);
          if (pop && an) {
            const a = an.getBoundingClientRect();
            pop.style.top = a.bottom + 6 + "px";
            pop.style.left = Math.max(8, Math.min(innerWidth - 280, a.left)) + "px";
          } else if (pop) pop.remove();
        }
        root.addEventListener("click", e => {
          if (near(e, ".o01ck,a[href]") || e.__o6) return;
          {
            const nx = near(
              e,
              "[data-nx-close],[data-nx-reopen]"
            ); /* need-close r1 (C5): "Close need" asks the outcome; "Reopen" brings the need back at once */
            if (nx && nx.closest(".o01nh") && !e.__nx) {
              e.__nx = true;
              e.stopPropagation();
              const X = data(K),
                n = X.needs[Number(nx.dataset.nxClose ?? nx.dataset.nxReopen)];
              if (!n) return;
              if (nx.dataset.nxClose != null) askClose(K, [n], nx);
              else reopenNeeds(K, [n]);
              return;
            }
          }
          const ns = near(e, "[data-s-nst]");
          if (ns) {
            const X = data(K),
              v = ns.dataset.sNst ?? "";
            X.open.state = v;
            X.save("needs");
            K.toast(
              v === "closed"
                ? "Need closed. It is under Closed."
                : v === "paused"
                  ? "Need paused: its searches stop"
                  : "Need open: its searches run again"
            );
            return again(K);
          }
          if (Q.seqm != null && !near(e, "[data-s-seqpop],[data-s-seqm]")) {
            Q.seqm = null;
            again(K);
            return;
          }
          const a = near(
            e,
            "[data-s-seqm],[data-s-seqpick],[data-s-seq],[data-s-bd],[data-s-bseq],[data-s-bbd],[data-s-skip],[data-s-psel],[data-s-rsundo],[data-s-bskip]"
          );
          if (a) {
            e.stopPropagation();
            if (personAct(K, a.dataset)) again(K);
            return;
          }
          const t = near(
            e,
            "[data-s-step],[data-s-open],[data-s-close],[data-s-nav],[data-s-neu],[data-s-hideskip],[data-s-unskip]"
          );
          if (!t) return;
          const d = t.dataset;
          if (d.sNeu != null) {
            const X = data(K),
              M = X.model;
            M.S.neutral = +d.sNeu;
            M.apply();
            X.save("model");
            if (!OFF) X.save("data");
          } else if (d.sStep != null) {
            e.stopPropagation();
            Q.step = Q.step === +d.sStep ? null : +d.sStep;
            Q.person = null;
            Q.scroll.people = 0;
            Q.top = 0;
            Q.tab = "people";
            setUrlTab("people");
          } else if (t.hasAttribute("data-s-open")) Q.open = !Q.open;
          else if (t.hasAttribute("data-s-hideskip")) {
            e.stopPropagation();
            Q.hideSkipped = !Q.hideSkipped;
          } else if (d.sUnskip != null) {
            e.stopPropagation();
            unskip(K, [+d.sUnskip]);
            K.toast("Skip undone");
          } else if (d.sNav) {
            const ids = qsa(root, ".o01tb.ppl [data-t-row]").map(x => Number(x.dataset.tRow)),
              i = ids.findIndex(x => x === Q.person);
            Q.person = ids[Math.max(0, Math.min(ids.length - 1, i + +d.sNav))];
            T.state.foc = Q.person;
          } else Q.person = null;
          again(K);
        });
      },
      esc(/** @type {App} */ K) {
        if (Q.rs) {
          Q.rs = null;
          again(K);
          return true;
        }
        if (document.querySelector("[data-s-clpop]")) {
          closeClientPop();
          return true;
        }
        if (Q.tab === "searches" && NSX() && NSX().esc(K))
          return true; /* need-search: a hosted screen's Escape, a start window, step 1 */
        if (T.esc1()) return true;
        if (Q.person != null) {
          Q.person = null;
          again(K);
          return true;
        }
        return T.esc2();
      },
      key(/** @type {string} */ k, /** @type {KeyboardEvent} */ e, /** @type {App} */ K) {
        /** @type {HTMLElement | null} */
        const r6 = document.querySelector("#view .o01nd");
        if (r6 && k === "n" && e.shiftKey) {
          if (Q.tab === "brief" && Q.doc && Q.doc.real) return true;
          setTab(r6, "notes", K);
          /** @type {HTMLElement | null} */
          const ta = r6.querySelector("[data-s-notein]");
          if (ta) {
            e.preventDefault();
            ta.focus();
          }
          return true;
        }
        if (r6 && /^[1-4]$/.test(k) && !e.shiftKey) {
          setTab(r6, TABS[+k - 1][0], K);
          return true;
        }
        if (r6 && k === "f" && Q.tab !== "people" && r6.querySelector(".o01flow.need")) {
          setFold(r6, !must(r6, ".o01flow.need", HTMLElement).classList.contains("fold"));
          return true;
        }
        if (Q.person != null && (k === "s" || k === "x")) {
          /** @type {HTMLElement | null} */
          const b = document.querySelector(`aside.o01pn.person [data-s-${k === "s" ? "psel" : "skip"}]`);
          if (b) {
            e.preventDefault();
            b.click();
            return true;
          }
        }
        if (Q.person != null && (k === "j" || k === "k")) {
          /** @type {HTMLElement | null} */
          const b = document.querySelector(`aside.o01pn [data-s-nav="${k === "j" ? 1 : -1}"]`);
          if (b) {
            b.click();
            return true;
          }
        }
        return T.key(k, e, K);
      }
    });
  })();
}
