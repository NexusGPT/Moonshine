/* Moonshine version: the searches of one need, and one search with its own chat. Then on top there is a specific chat
   for the search itself (then the other side chat is disabled basically)". 3 Dec 21:06: a search has a schedule, "every day, every week,
   every hour, every month ... every 3 months, every 4 months, every 2 weeks, every 3 days", the days and the hour, and the new people are
   highlighted. 4 Dec 00:55: the sources are the people search and the CRM.
   A record opens "first with a side panel then expanded if needed".
   REAL: the two searches of data.js (name, source, schedule, found, new), the ten people, the criteria of the need and the readings.
   SAMPLE: the run history, the chat texts, the new search with no result and its "what to loosen" counts, every date and hour. */
/** @import { App, Criterion, Education, LeftOut, LzChange, Need, NeedAdded, Needs, NotSearchedField, Person, PersonContact, PersonPrivate, Position, RunAnswer, RunAnswerProgress, RunProgress, RunToken, Sched, ScoreRead, Screen, Search, SearchCrit, SearchField, SearchFieldState, SearchLike, SearchMiss, SearchRec, ServicePerson, Widen } from "../../../src/screen-types.ts" */
/** @typedef {{ L: SearchRec[], top: Person[], inB: (p: Person) => boolean, n: number, real: boolean }} Model */
/** @typedef {{ s: number, read: number, tot: number, wait?: boolean }} RunNow */
/** @typedef {{ all: Person[], q: Person[], fail: Set<Person>, busy: Set<Person>, busy2: boolean, fly: number, stop: boolean, out: boolean, end: boolean, pause: boolean, ord: Map<Person, number> | null, fresh: Person[], wait?: boolean }} RdState */
/**
 * The state of the page: what is open, picked and typed. The fields from `last` to `panel` start the page; the others are set
 * by what the person does.
 * @typedef {{
 *   last: string, sel: number | null, person: number | null, sched: number | null, draft: Sched | null, chg: number,
 *   ask: string, more: never[], tick: Set<number>, added: Set<number>, sort: { k: string, d: number },
 *   run: RunNow | null, busy: Set<number>, wdRun: Set<string>, wdMore: boolean, wdSim: { [key: string]: string },
 *   loosen: Set<number>, find: string, sl: number, top: number, keep: boolean, quiet: boolean, panel: string,
 *   init?: number, inner?: (number | null)[] | null, clOpen?: boolean, clAdd?: string | number | null, kwAdd?: number | null,
 *   kwAll?: Set<number>, offAll?: boolean, critPan?: boolean, seg?: string, tg?: Set<string>, colsOpen?: boolean,
 *   fillRings?: boolean, outOpen?: boolean, askAdd?: number | null, askSel?: boolean, full?: boolean, conf?: boolean,
 *   fd?: { src: string, f: { [fieldId: string]: { inc: string[], exc: string[], range?: (number | null)[] | null } } } | null,
 *   ren?: boolean, allc?: boolean, go?: number | null, goAt?: number | null, focusRow?: string | null,
 *   whenMenu?: string | null, aiMenu?: number | null, o01skNm?: boolean, o01skPanel?: boolean,
 *   runGo?: boolean, runTok?: RunToken, rnSeen?: Map<string, unknown>, pvSeq?: number, pvTop?: boolean, pvLast?: string | number | null,
 *   bErr?: string, bAsk?: boolean, bRetry?: number, clFrom?: number | null,
 *   _shown?: number[], _all?: number[], _nIn?: number, _mk?: () => string, _tkt?: ReturnType<typeof setTimeout>
 * }} RState
 */
import { AppStore } from "./store.js";
import { APPBRAND, APPSEARCH, APPSERVICE, APPWORDS } from "./words.js";
import { O01CLOCK, O01LOGO, O01ME, O01MODE, O01SNAME, O01X } from "./data.js";
import { O01DET } from "./screen.js";
import { O01TABLE } from "./screen-table.js";
import { O01REASON } from "./reason.js";
import { O01NEEDPPL } from "./screen-need.js";
import { O01SRC } from "./screen-searches-cols.js";
import { O01PK } from "./place-pick.js";
import { O01SRL } from "./screen-searches-crit.js";
import { O01SRS } from "./screen-searches-score.js";
import { O01SRP } from "./screen-searches-prof.js";
import { O01SO } from "./screen-search-own.js";
import { O01RUNMAX, tellStop } from "./screen-search-read.js";
import { APP } from "../_kit/app.js";
import { shared } from "./shared.js";
import { saidOf } from "./verdicts.js";
import { must, oneOf, qsa } from "./dom.js";

/** @typedef {import("./screen-searches-crit.js").KwState} KwState */
/** @typedef {{ place: string | null, unlisted?: string, why: string }} DfltPlace */
/** @typedef {{ s?: number, search?: string | null, run?: string | null, sx?: number }} AddMeta */
/** @typedef {{ v: string | null, p: Promise<string | null> | null, fail: boolean }} VendorState */
/** @typedef {{ t: string, url?: string, id?: string | number, name?: string }} SimSeed */
/** @typedef {{ seeds: SimSeed[], parts?: { [part: string]: { off?: boolean, inc?: string[] } } }} SimWindow */
/** @typedef {{ criteria: { [part: string]: unknown } }} PeopleBody */
/** @typedef {{ need: Need | null, added: number, had: number, failed?: Person[] }} Added what adding people to a need did */
/** @typedef {{ people: Partial<Person>[], priv?: { [personId: string]: PersonPrivate }, wd?: Widen | null }} RawDoc */

/** The default place of a search, when it names none. @type {(S: SearchRec) => DfltPlace | null} */
export let O01DFLTPLACE;
/** The values of the list-checked fields that are in no list. @type {(crit: SearchCrit[]) => string[]} */
export let O01LISTOUT;
/** A value as the list of its field writes it, or null when the list has not got it. @type {(id: string, v: unknown) => string | null} */
export let O01LISTVAL;
/** The people join the need at a step. @type {(n: Need, qs: Person[], meta?: AddMeta) => { need: Need, added: number, had: number }} */
export let O01NEEDADD;
/** @type {{ apply: (j: RunAnswer) => boolean | void, people: () => Person[], person: (x: ServicePerson) => Person, body: (crit: SearchCrit[], kg: string[][] | null, at?: number, needPlace?: string) => PeopleBody, bodyOf: (S: SearchRec) => PeopleBody, selBody: () => PeopleBody | null }} */
export let O01PDL;
/** The vendor of the people search, asked once a page; `st` is what it knows. @type {{ (): Promise<string | null>, st: VendorState }} */
export let O01PSVEND;
/** The sentence of a new search, read by rules. @type {(X: Needs, text: unknown) => SearchCrit[]} */
export let O01READ;
/** @type {{ run: (j: RunAnswer | null | undefined) => RunProgress, zero: (p: RunProgress | null | undefined) => SearchMiss | null, text: (m: SearchMiss) => string | undefined, notes: (K: App, S: SearchRec) => string, used: (K: App, S: SearchRec) => string, words: (list: NotSearchedField[] | undefined, loose: boolean) => string[], strip: (K: App, X: Needs, S: SearchRec) => string, page: (S: SearchRec, j: RunAnswer | null | undefined, n: number) => boolean }} */
export let O01RUNWHY;
/** @type {{ seeds: (K: App, sim: SimWindow) => { id?: string, address?: string }[], exclude: (S: SearchRec, others: { people?: Person[] }[] | undefined, kept: Person[]) => string[], held: (K: App, S: SearchRec) => string[], filter: (sim: SimWindow) => { countries?: string[], towns?: string[], languages?: string[] } | null, id: (p: Person) => string }} */
export let O01SIM;
/** Opens search `at` on the Searches page and starts its run. @type {(at: number) => void} */
export let O01SRGO;
/** @type {{ on: boolean, open: () => void }} */
export let O01SRHOST;
/** The next run of a need, in the few words of a row. @type {(X: Needs, need: Need) => string} */
export let O01SRNEXT;
/** @type {{ all: () => (string | null)[], shown: () => number[] }} */
export let O01SRT;
/** @type {(K: App) => void} */
export let O01SRTAKE;
/** @type {boolean | undefined} */
export let __o01srCols;
/** @type {boolean | undefined} */
export let __o01srFit;
/** @type {boolean | undefined} */
export let __o01srJudge;
/** @type {boolean | undefined} */
export let __o01srKeys;
/** @type {boolean | undefined} */
export let __o01srOff;

/** What this file did when the page loaded: main.js calls it once, in the page's order. */
export function start() {
  (() => {
    /* a stored search's runs, sound (store.js listOf): a list of [label, count] pairs; any other value is read as no run (round 3) */
    const RUNS = (/** @type {unknown} */ v) =>
      AppStore && typeof AppStore.listOf === "function"
        ? AppStore.listOf(v, "x.searches", Array.isArray)
        : Array.isArray(v)
          ? v.filter(Array.isArray)
          : [];
    const reg = (/** @type {string} */ id, /** @type {Omit<Screen, "states"> & { states?: string[][] }} */ def) => {
      shared.SCREENS = shared.SCREENS || {};
      shared.SCREENS[id] = { states: [["loaded", "Loaded"]], ...def };
    };
    /** @type {Needs | undefined} */
    let XX;
    const data = (/** @type {App} */ K) => {
      if (XX) return XX;
      if (!shared.O01) throw new Error("the needs document is not built yet");
      return (XX = shared.O01(K));
    };
    const AW = APPWORDS,
      STEPS = AW.stages; /* the six stage names of the settings (ui/words.js); a step is kept as its number 0 to 5 */
    const SIC = ["search", "bookmark", "send", "reply", "video", "file-check-2"],
      STONE = ["mute", "ink", "sky", "warn", "good", "info"];
    const EV = {
      met: ["Met", "good", "check"],
      probable: ["Likely", "info", "equal"],
      not_stated: ["To check", "warn", "circle-help"],
      not_met: ["Not met", "bad", "x"]
    };
    const yn = (/** @type {{ status: string }} */ r) =>
        r.status === "not_met" ? "No" : r.status === "not_stated" ? "Unsure" : "Yes",
      pc = (/** @type {number} */ v) => Math.round(v * 100);
    const sub = (/** @type {App} */ K) => K.P.find(p => K.stage(p) === "Interview");
    const pst = (/** @type {App} */ K, /** @type {Person} */ p) => {
      const s = K.stage(p);
      return p === sub(K)
        ? 5
        : s === "Interview"
          ? 4
          : s === AW.KEY.replied
            ? 3
            : s === AW.KEY.contacted
              ? 2
              : s === "Kept"
                ? 1
                : 0;
    };
    const DAY = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"],
      DAYL = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
    const MONTH = [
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
    /* the clock the next runs count from: the time of this machine for a signed-in person, a fixed hour for the sample pages */
    const NOW0 = new Date(2026, 11, 4, 10, 0),
      clockNow = () => (O01MODE && O01MODE.mode === "real" ? new Date() : new Date(NOW0));
    const wd = (/** @type {Date} */ d) => (d.getDay() + 6) % 7;
    /* the first HTML element under `r` that the selector names, or null; all of them */
    const q1 = (/** @type {ParentNode} */ r, /** @type {string} */ sel) => {
      const m = r.querySelector(sel);
      return m instanceof HTMLElement ? m : null;
    };
    const qa = (/** @type {ParentNode} */ r, /** @type {string} */ sel) =>
      [...r.querySelectorAll(sel)].filter(m => m instanceof HTMLElement);
    /* the element of the page an event came from (or one around it) that the selector names, or null */
    const evHit = (/** @type {Event} */ e, /** @type {string} */ sel) => {
      const m = e.target instanceof Element ? e.target.closest(sel) : null;
      return m instanceof HTMLElement ? m : null;
    };

    /* ---------------- the schedule of a search ---------------- */
    /** @type {{ [rep: string]: string[] }} */
    const UNIT = { hour: ["hour", "hours"], day: ["day", "days"], week: ["week", "weeks"], month: ["month", "months"] };
    const ord = (/** @type {number} */ n) =>
      n + (n % 10 === 1 && n !== 11 ? "st" : n % 10 === 2 && n !== 12 ? "nd" : n % 10 === 3 && n !== 13 ? "rd" : "th");
    function schedText(/** @type {Sched} */ f) {
      if (f.rep === "once") return `Once, ${f.date}`;
      const ev = f.n > 1 ? `Every ${f.n} ${UNIT[f.rep][1]}` : `Every ${UNIT[f.rep][0]}`;
      if (f.rep === "hour") return `${ev}, ${f.at} to 18:00`;
      if (f.rep === "day") return `${ev} at ${f.at}`;
      if (f.rep === "week") {
        const d = [...(f.days || [])].sort();
        const wkd = d.join() === "0,1,2,3,4";
        return f.n === 1 && wkd
          ? `Every weekday at ${f.at}`
          : `${ev} on ${d.length === 7 ? "every day" : d.map(i => DAY[i]).join(", ")} at ${f.at}`;
      }
      return `${ev} on the ${ord(Number(f.dom))} at ${f.at}`;
    }
    /* A schedule read from its stored words, for a search stored with words and no schedule: "Every weekday at 07:00", "Once, 2 December",
     "Weekly Monday 09:00", "Every 2 weeks on Mon, Thu at 07:00", "Every day at 07:00", "Every 3 months on the 1st at 12:00". null when the words
     name no time to run at. */
    function readSched(/** @type {unknown} */ text) {
      const t = String(text || "").trim(),
        lo = t.toLowerCase();
      if (!t) return null;
      const hm = /(\d{1,2}):(\d{2})/.exec(t),
        at = hm ? `${hm[1].padStart(2, "0")}:${hm[2]}` : null,
        n = +((/every (\d+)/.exec(lo) || [])[1] || 1);
      if (/^once\b/.test(lo)) {
        const date = t
          .replace(/^once\b[,\s]*/i, "")
          .replace(/(,\s*)?(at\s*)?\d{1,2}:\d{2}.*$/, "")
          .trim();
        return { rep: "once", n: 1, date, at: at || "09:00" };
      }
      if (!at) return null;
      const days = DAYL.map((d, i) =>
        new RegExp(`\\b${d.slice(0, 3).toLowerCase()}`).test(lo.replace(/\bweekdays?\b/g, "")) ? i : -1
      ).filter(i => i >= 0);
      if (/\bhour/.test(lo)) return { rep: "hour", n, at };
      if (/\bweekday/.test(lo)) return { rep: "week", n: 1, days: [0, 1, 2, 3, 4], at };
      if (/every day|\bdaily\b/.test(lo)) return { rep: "day", n: 1, at };
      if (/\bmonth/.test(lo)) {
        const dom = +((/(\d{1,2})(st|nd|rd|th)\b/.exec(lo) || [])[1] || 0);
        return dom ? { rep: "month", n, dom, at } : null;
      }
      if (days.length) return { rep: "week", n, days, at };
      if (/\bdays?\b/.test(lo)) return { rep: "day", n, at };
      return null;
    }
    /* The next runs, counted from the clock. A week or a month count starts at the week or the month of the clock. */
    function nextDates(/** @type {Sched} */ f, k = 3) {
      if (f.rep === "once") return [];
      const NOW = clockNow(),
        out = [],
        [hh, mm] = f.at.split(":").map(Number),
        mon0 = new Date(NOW);
      mon0.setDate(NOW.getDate() - wd(NOW));
      mon0.setHours(0, 0, 0, 0);
      for (let d = 0; d < 800 && out.length < k; d++) {
        const day = new Date(NOW.getFullYear(), NOW.getMonth(), NOW.getDate() + d);
        const hours =
          f.rep === "hour"
            ? Array.from({ length: 24 }, (_, h) => h).filter(h => h >= hh && h <= 18 && (h - hh) % f.n === 0)
            : [hh];
        let ok = true;
        if (f.rep === "day") ok = d % f.n === 0;
        if (f.rep === "week")
          ok =
            (f.days || []).includes(wd(day)) && Math.floor((day.getTime() - mon0.getTime()) / (7 * 864e5)) % f.n === 0;
        if (f.rep === "month")
          ok =
            day.getDate() === f.dom &&
            ((day.getFullYear() - NOW.getFullYear()) * 12 + day.getMonth() - NOW.getMonth()) % f.n === 0;
        if (!ok) continue;
        for (const h of hours) {
          const t = new Date(day);
          t.setHours(h, mm, 0, 0);
          if (t > NOW && out.length < k) out.push(t);
        }
      }
      return out;
    }
    function nextRuns(/** @type {Sched} */ f, k = 3) {
      return f.rep === "once" ? [f.date] : nextDates(f, k).map(whenText);
    }
    function whenText(/** @type {Date} */ t) {
      const NOW = clockNow();
      {
        const dd = Math.round((new Date(t).setHours(0, 0, 0, 0) - new Date(NOW).setHours(0, 0, 0, 0)) / 864e5),
          hm = `${String(t.getHours()).padStart(2, "0")}:${String(t.getMinutes()).padStart(2, "0")}`;
        return dd === 0
          ? `Today ${hm}`
          : dd === 1
            ? `Tomorrow ${hm}`
            : dd < 7
              ? `${DAYL[wd(t)]} ${hm}`
              : `${DAY[wd(t)]} ${t.getDate()} ${MONTH[t.getMonth()].slice(0, 3)}, ${hm}`;
      }
    }
    /* The next run in the few words of a row, the tile and the side bar: "Thu 07:00" within six days, "14 Dec" later; "None" for no next run */
    function shortText(/** @type {Date} */ t) {
      const NOW = clockNow(),
        dd = Math.round((new Date(t).setHours(0, 0, 0, 0) - new Date(NOW).setHours(0, 0, 0, 0)) / 864e5);
      return dd < 7
        ? `${DAY[wd(t)]} ${String(t.getHours()).padStart(2, "0")}:${String(t.getMinutes()).padStart(2, "0")}`
        : `${t.getDate()} ${MONTH[t.getMonth()].slice(0, 3)}`;
    }
    const nextOf = (/** @type {Sched | null | undefined} */ f) => {
      const t = f && f.rep !== "once" ? nextDates(f, 1)[0] : null;
      return t ? shortText(t) : "None";
    };
    /* The schedule of a stored search: its own, else the one its words read as (readSched), else every Monday at 07:00 */
    const schedOf = (/** @type {Search | null | undefined} */ it) =>
      it && it.f && typeof it.f === "object"
        ? it.f
        : readSched(it && it.sched) || { rep: "week", n: 1, days: [0], at: "07:00" };
    /* The next run of the searches of need n (its place in the list of needs; all searches when n is null): the earliest of the searches
     that run again (not paused, archived, a draft or run once), as the rows write it; "None" when none runs again. The Searches tile
     "Next run" and the side bar's line "Next run" of the open need both read it. */
    function nextOfNeed(/** @type {Search[]} */ items, /** @type {number | null} */ n) {
      const ts = (Array.isArray(items) ? items : [])
        .filter(
          it =>
            it &&
            typeof it === "object" &&
            !it.paused &&
            !it.archived &&
            it.draft !== true &&
            (n == null || it.need == null || +it.need === n)
        )
        .map(it => schedOf(it))
        .filter(f => f.rep !== "once")
        .map(f => nextDates(f, 1)[0])
        .filter(Boolean)
        .sort((a, b) => a.getTime() - b.getTime());
      return ts.length ? shortText(ts[0]) : "None";
    }
    O01SRNEXT = (/** @type {Needs} */ X, /** @type {Need} */ need) => {
      const i = X && need && Array.isArray(X.needs) ? X.needs.indexOf(need) : -1;
      return nextOfNeed(X && X.searches, i >= 0 ? i : null);
    };

    /* ---------------- the searches ---------------- */
    /** @type {Model | undefined} */
    let SS;
    function model(/** @type {App} */ K) {
      if (SS && SS.n === data(K).count(data(K).searches)) return SS;
      const X = data(K),
        RL = !!X.real,
        top = RL ? [] : [...K.P].sort((a, b) => (X.scoreOf(b) || 0) - (X.scoreOf(a) || 0)),
        inB = RL ? (/** @type {Person} */ p) => !!(p && p.bo) : (/** @type {Person} */ p) => top.indexOf(p) % 3 === 1,
        li = top.filter(p => !inB(p));
      const crit = X.groups
        .filter(g => g.inc.length || g.exc.length)
        .map(g => ({ id: g.id, l: g.l, ic: g.ic, inc: [...g.inc], exc: [...g.exc] }));
      /* Real mode (REAL-MODE.md): no seed search; a = b = a stand-in that is never shown (the seed searches A, B, E are left out of the list). */
      /** @type {Search} */
      const none = { name: "", src: "", ic: "", sched: "", state: "", found: 0, fresh: 0 };
      const a = RL ? none : X.searches[0],
        b = RL ? none : X.searches[1],
        base = RL ? 0 : 2;
      /* SAMPLE: when each person of the people search was found. The runs add up to the 10 people found. */
      const when = (/** @type {Person | undefined} */ p) => {
        const i = p ? li.indexOf(p) : -1;
        return i > -1 && i < a.fresh ? 0 : i > -1 && i < a.fresh + 2 ? 1 : 2;
      };
      const T0 = "Today " + O01CLOCK.todayAt(240),
        WHEN = [T0, "Yesterday 07:00", "Monday 07:00"];
      /** @type {SearchRec} */
      const A = {
        k: "a",
        name: a.name,
        src: a.src,
        ic: a.ic,
        found: a.found,
        fresh: a.fresh,
        state: a.state,
        last: T0,
        sched0: a.sched,
        f: { rep: "week", n: 1, days: [0, 1, 2, 3, 4], at: "07:00" },
        crit,
        people: top,
        isNew: p => when(p) === 0,
        foundAt: p => WHEN[when(p)],
        runs: [
          ["Monday 07:00, first run", 3, 10],
          ["Tuesday 07:00", 0, 10],
          ["Wednesday 07:00", 0, 10],
          ["Yesterday 07:00", 2, 10],
          [T0, 5, 10]
        ],
        pool: 212
      };
      /** @type {SearchRec} */
      const B = {
        k: "b",
        name: b.name,
        src: b.src,
        ic: b.ic,
        found: b.found,
        fresh: b.fresh,
        state: b.state,
        last: "Tuesday 09:00",
        sched0: b.sched,
        f: { rep: "once", n: 1, date: "1 December", at: "09:00" },
        crit: [
          { id: "src", l: "In CRM", ic: "database", inc: ["Placed by the firm before"], exc: [] },
          { id: "titles", l: "Job titles", ic: "briefcase", inc: ["Contract manager", "Claim manager"], exc: [] },
          { id: "yrs", l: "Last placement", ic: "calendar", inc: ["2019 to 2025"], exc: [] },
          { id: "rules", l: "Rules of contact", ic: "shield", inc: [], exc: ["Contacted in the last 90 days"] }
        ],
        people: top.filter(inB),
        hidden: Math.max(0, b.found - top.filter(inB).length),
        isNew: () => false,
        foundAt: () => "1 December 09:00",
        runs: [["Tuesday 09:00", b.found, b.found]],
        pool: b.found
      };
      /* SAMPLE: a search made a minute ago from the start of a search. It found no one, so it is not saved to the need yet. */
      /** @type {SearchRec} */
      const E = {
        k: "e",
        name: `${APPSERVICE.searchHead}, NEC contracts in Ghent`,
        src: "LinkedIn",
        ic: "search",
        found: 0,
        fresh: 0,
        state: "No result",
        last: "Today " + O01CLOCK.todayAt(62, 1),
        draft: true,
        f: { rep: "week", n: 2, days: [1], at: "09:00" },
        crit: [
          { id: "titles", l: "Job titles", ic: "briefcase", inc: ["Contract manager"], exc: [] },
          { id: "loc", l: "Locations", ic: "map-pin", inc: ["Ghent"], exc: [] },
          { id: "years", l: "Years of experience", ic: "clock", inc: ["12 to 15 years"], exc: [] },
          { id: "skills", l: "Skills", ic: "wrench", inc: ["NEC contracts"], exc: [] },
          { id: "lang", l: "Spoken languages", ic: "languages", inc: ["French", "Dutch", "German"], exc: [] },
          { id: "rules", l: "Rules of contact", ic: "shield", inc: [], exc: ["Works at the client"] }
        ],
        people: [],
        isNew: () => true,
        foundAt: () => "Today " + O01CLOCK.todayAt(62, 1),
        runs: [["Today " + O01CLOCK.todayAt(62, 1), 0, 0]],
        pool: 0,
        near: 26,
        loosen: [
          ["loc", "map-pin", "Locations", "Ghent", "Ghent and 80 km around", 6],
          ["skills", "wrench", "Skills", "NEC contracts, required", "NEC contracts, as an assessment criterion", 9],
          ["years", "clock", "Years of experience", "12 to 15 years", "8 to 15 years", 4],
          ["lang", "languages", "Spoken languages", "French, Dutch and German", "French and Dutch", 3]
        ]
      };
      A.at = 0;
      B.at = 1;
      /* The searches added to the need (New search, Duplicate): every item of X.searches after the first two, a draft (a search being set) aside. */
      /** @type {SearchRec[]} */
      const XS = X.searches
        .slice(base)
        .map((it, j) =>
          it && it.draft === true
            ? null
            : {
                k: "x" + (j + base),
                cls: it.src === "CRM" ? "b" : "a",
                at: j + base,
                name: it.name || "Search",
                src: it.src || "LinkedIn",
                ic:
                  (it.ic === "linkedin" ? "search" : it.ic) ||
                  (it.src === "CRM" ? "database" : it.src === "Moonshine" ? "users" : "search"),
                found: it.found || 0,
                fresh: it.fresh || 0,
                state: it.state || "Scheduled",
                last: it.last || "Not run yet",
                sched0: it.sched,
                f: JSON.parse(JSON.stringify(schedOf(it))),
                said: !it.crit && !it.fields && (it.way === "sentence" || it.way === "file") && !!str(it.text),
                crit:
                  !it.crit && !it.fields && (it.way === "sentence" || it.way === "file") && str(it.text)
                    ? readSentence(X, it.text)
                    : Array.isArray(it.fieldsFound) && !it.crit
                      ? X.groups
                          .filter(g =>
                            (it.fieldsFound || []).some(
                              l =>
                                String(l).toLowerCase() === g.l.toLowerCase() ||
                                g.l.toLowerCase().startsWith(String(l).toLowerCase())
                            )
                          )
                          .filter(g => g.inc.length || g.exc.length)
                          .map(g => ({ id: g.id, l: g.l, ic: g.ic, inc: [...g.inc], exc: [...g.exc] }))
                      : Array.isArray(it.crit)
                        ? it.crit
                            .filter(c => c && c.id && Array.isArray(c.inc))
                            .map(c => ({
                              id: c.id,
                              l: c.l && c.l !== c.id ? c.l : "",
                              ic: c.ic || "list-checks",
                              inc: [...c.inc],
                              exc: [...(c.exc || [])]
                            }))
                        : [],
                people: [],
                mine: true,
                isNew: () => false,
                foundAt: () => it.last || "Not run yet",
                runs: it.runs || [],
                pool: 0
              }
        )
        .filter(x => x !== null);
      const SEEDS = RL ? [] : [A, B];
      [...SEEDS, ...XS].forEach(s => {
        /** @type {Partial<Search>} */
        const it = X.searches[s.at ?? -1] || {};
        if (it.f) s.f = JSON.parse(JSON.stringify(it.f));
        s.hasF =
          !!it.f ||
          (RL &&
            !!readSched(
              it.sched
            )); /* need-found: a schedule set by a person (not the default), or read from its stored words */
        if (it.f && it.sched) s.sched0 = it.sched;
        if (it.name) s.name = it.name;
        s.sentence = it.way === "sentence" && str(it.text) ? str(it.text) : "";
        s.named = !!it.named;
        if (s.sentence && !s.named) s.name = s.sentence;
        s.created = Date.parse(it.at || "") || 0;
        if (it.paused != null) s.paused = !!it.paused;
        if (it.state) s.state = it.state;
        if (it.last) s.last = it.last;
        if (RL && !it.last && s.state === "Done" && s.f.rep === "once" && str(s.f.date))
          s.last = str(s.f.date); /* a search run once and done ran on its date */
        if (it.src) {
          s.src = it.src;
          s.ic = it.ic || s.ic;
        }
        s.archived = !!it.archived;
        if (it.fields) s.crit = critFrom(X, it.fields, s.crit);
        {
          const kg = Array.isArray(it.kg)
            ? it.kg
            : it.fields && it.fields.key && Array.isArray(it.fields.key.groups)
              ? it.fields.key.groups
              : null;
          s.kg = kg
            ? kg
                .filter(Array.isArray)
                .map(g => [...new Set(g.map(str).filter(Boolean))].slice(0, 40))
                .filter(g => g.length)
                .slice(0, 8)
            : null;
          /** @type {Partial<SearchFieldState>} */
          const fk = (it.fields && it.fields.key) || {};
          s.kgl = Array.isArray(it.kgl) ? it.kgl.slice() : Array.isArray(fk.labels) ? fk.labels.slice() : [];
          s.kgf = Array.isArray(it.kgf) ? it.kgf.slice() : [];
          s.kgo = O01SRL.offOf(Array.isArray(it.kgo) ? it.kgo : fk.more);
        }
        s.aiRead = it.aiRead && typeof it.aiRead === "object" ? JSON.parse(JSON.stringify(it.aiRead)) : null;
        s.when = it.when && typeof it.when === "object" ? { ...it.when } : null;
        if (it.count && typeof it.count === "object") s.count = { ...it.count };
        if (it.run && typeof it.run === "object") {
          s.run = { ...it.run };
          s.runId = it.run.id;
          s.runPrev = Array.isArray(it.run.prev)
            ? it.run.prev.filter(x => typeof x === "string").slice(-20)
            : []; /* search-keep K1 */
          s.runLine = it.run.line || "";
          s.runP = {
            taken: Number(it.run.taken) || 0,
            total: it.run.total,
            found: it.run.found,
            max: it.run.max,
            done: it.run.status !== "running",
            status: it.run.status,
            ...(it.run.src
              ? {
                  src: it.run.src,
                  filtered: Number(it.run.filtered) || 0,
                  ns: Array.isArray(it.run.ns) ? it.run.ns : [],
                  lb: lbOf(it.run.lb)
                }
              : {})
          };
        } /* search-all; renidly-run: its vendor and notes */
        s.readAt = Number.isFinite(Number(it.readAt)) ? Number(it.readAt) : 0;
        s.runKey =
          typeof it.runKey === "string" && !(it.run && it.run.id)
            ? it.runKey
            : ""; /* a run asked of the server whose answer the page did not get */
        s.noPlace = it.noPlace === true;
        s.max = Number.isInteger(it.max) ? it.max : null;
        s.kwCut = it.kwCut && typeof it.kwCut === "object" ? { ...it.kwCut } : null; /* changes 2 and 3 */
        s.empGone = typeof it.empGone === "string" ? it.empGone : "";
        s.employer =
          it.employer && it.employer.titles && typeof it.employer.titles.concept === "string"
            ? JSON.parse(JSON.stringify(it.employer))
            : null;
        s.pdlMiss = it.pdlMiss && typeof it.pdlMiss === "object" ? { ...it.pdlMiss } : null;
        if (s.pdlMiss && s.pdlMiss.t === "none" && !(Array.isArray(it.pdlPeople) && it.pdlPeople.length)) {
          s.people = [];
          s.found = 0;
        } /* F7 */ /* F6: current, past or any per job titles and companies */ /* the AI reading of its sentence (screen.js, Run search) */
        if (Array.isArray(it.pdlPeople) && it.pdlPeople.length) {
          const sig = critSig(X);
          /*
           A line keeps the decision made on the full person while the assessment criteria are the same (sig); otherwise it shows no score. */
          s.listCut = it.pdlPeople.length > 60;
          const list = it.pdlPeople.slice(0, 60).map(x => {
            const q = { ...JSON.parse(JSON.stringify(x)), pdl: true, rawKey: it.pdlRawKey || null };
            if (it.pdlRawKey) {
              q.lite = true;
              if (q.sig !== sig) {
                q.score = null;
                q.gate = undefined;
                q.computed = false;
              }
            }
            return q;
          });
          PDL.push(...list);
          s.pdlRawKey = it.pdlRawKey || null;
          if (Array.isArray(it.notSearched)) s.notSearched = it.notSearched.slice();
          if (Array.isArray(it.loose)) s.loose = it.loose.slice();
          if (!it.pdlRawKey && it.pdlRaw && typeof it.pdlRaw === "object") {
            const raw = it.pdlRaw;
            list.forEach(p => {
              if (raw[p.id]) PRIV.set(p.id, raw[p.id]);
            });
            if (ST() && !ST().off) {
              s.pdlRaw = it.pdlRaw;
              s.pdlPeople = list;
              moveOut(X, it, s, list);
            }
          }
          if (it.wd && typeof it.wd === "object") s.wd = JSON.parse(JSON.stringify(it.wd));
          s.wdOK = it.wdOK === true;
          s.vend = typeof it.vend === "string" ? it.vend : null; /* renidly-run: the vendor of the answer */
          decideAll(K, list);
          s.people = list;
          s.found = list.length;
          s.fresh = 0;
          s.pdl = it.pdl || { n: list.length, total: list.length };
          s.pool = s.pdl.total;
          s.isNew = () => false;
          s.foundAt = () => it.last || "Earlier";
        }
        if (s.src === "Moonshine") {
          const ids = it.ids || [],
            P = ids.map(id => K.P.find(p => p.id === id)).filter(p => !!p),
            nw = new Set(it.newIds || []);
          s.people = it.ids ? P : matchApp(K, X, s.crit).slice();
          s.found = s.people.length;
          s.pool = K.P.length;
          s.isNew = p => nw.has(p.id);
          s.foundAt = () => it.last || "Not run yet";
          s.runs = RUNS(it.runs);
        }
        /* a CRM search in real mode: the people it listed, by their CRM id (kept with the people of Moonshine by X.crm.add or as lines) */
        if (RL && s.src === "CRM") {
          s.bq = it.bq != null ? it.bq : null;
          s.bkind = it.bkind || "candidates";
          s.bdays = it.bdays || null;
          s.btotal = it.btotal || 0;
          s.bpage = it.bpage || 0;
          if (O01SO)
            O01SO.load(s, it); /* own-match r1 (M7): the mode, the toggle, the ranks and reasons kept with the item */
          const lines = Array.isArray(it.blines) ? it.blines : [];
          s.people = lines.map(l => K.P.find(p => p && p.bo && p.bo.id === l.id) || X.crm.toPerson(l));
          s.found = s.people.length;
          s.pool = s.btotal || s.found;
          s.isNew = () => false;
          s.foundAt = () => it.last || "Not run yet";
          s.runs = RUNS(it.runs);
        }
        /* a run of the timer (the server's searches job) keeps its people in run.people until this page takes them (takeRuns): they join the
         search's own lines; new are the people its need holds at the first step through that run, as the Need page marks them (O01NEEDPPL.isNew) */
        if (RL && s.run && it.run?.by === "schedule" && s.src !== "CRM" && s.src !== "Moonshine") {
          const rp = (Array.isArray(it.run?.people) ? it.run.people : []).filter(
            x => x && typeof x === "object" && str(x.id)
          );
          if (rp.length) {
            const have = new Set(s.people.filter(p => p && p.pdl).map(svcId)),
              add = rp
                .filter(x => !have.has(str(x.id)))
                .map((x, k) => rnHead(x, keepPriv(x, pdlPerson(x, PDL.length + k))));
            decideAll(K, add);
            PDL.push(...add);
            s.people = [...s.people, ...add];
            s.found = s.people.length;
            s.pool = Math.max(Number(it.run?.total) || 0, s.found);
            s.pdl = { n: s.found, total: s.pool };
            s.takeRun = rp;
          }
          s.isNew = p => {
            const n = needOfS(K, s);
            return (
              !!n &&
              !!O01NEEDPPL &&
              typeof O01NEEDPPL.isNew === "function" &&
              heldIn(K, n, p) &&
              O01NEEDPPL.isNew(n, heldOf(K, p))
            );
          };
          s.foundAt = () => it.last || "Earlier";
          Object.defineProperty(s, "fresh", {
            configurable: true,
            enumerable: true,
            get: () => s.people.filter(p => s.isNew(p)).length,
            set: v => {
              Object.defineProperty(s, "fresh", { value: v, writable: true, configurable: true, enumerable: true });
            }
          });
        }
        /* a people search with no list of its own whose people the page holds as found people: those the first run of a new need put in it (runIn,
         n.added names the run), or with no run those whose record names the search (x.found); they are its people, found is their
         count, new the ones its need holds at the first step, so the tiles and the row count the same people */
        if (
          RL &&
          s.src !== "CRM" &&
          s.src !== "Moonshine" &&
          !(Array.isArray(it.pdlPeople) && it.pdlPeople.length) &&
          (!s.run || it.runIn === true)
        ) {
          const nm0 = str(it.name || s.name),
            own = K.P.filter(p => p?.xf && (s.run ? inRun(X, it.need, s.run.id, p) : nm0 && str(p.search) === nm0));
          if (own.length) {
            s.people = own;
            s.found = own.length;
            s.pool = own.length;
            s.ownFound = true;
            {
              const at = own.map(p => Date.parse(p.foundAt || "")).filter(Number.isFinite);
              if (!it.last && at.length) s.last = stampOf(Math.max(...at));
            } /* its last run: when it found its people */
            s.isNew = p => {
              const n = needOfS(K, s);
              return !!n && heldIn(K, n, p) && O01NEEDPPL.step(n, p) === 0;
            };
            s.foundAt = p => (p && p.foundAt ? stampOf(p.foundAt) : it.last || "Earlier");
            Object.defineProperty(s, "fresh", {
              configurable: true,
              enumerable: true,
              get: () => s.people.filter(p => s.isNew(p)).length,
              set: v => {
                Object.defineProperty(s, "fresh", { value: v, writable: true, configurable: true, enumerable: true });
              }
            });
          }
        }
      });
      const L = RL ? XS : [A, B, E, ...XS];
      L.forEach(s => {
        s.sched = s.sched0 || schedText(s.f);
      });
      if (L.some(s => s && s.takeRun)) setTimeout(() => takeRuns(K), 0);
      return (SS = { L, top, inB, n: X.count(X.searches), real: RL });
    }
    /* The people of a run of the timer, once: put in the search's need at the first step with that run (runToNeed), kept as the search's own
     lines (savePdl), then run is written back without its people. Called by the model, and by the Need page (O01SRTAKE) opened first. */
    const TAKING = new Set();
    function takeRuns(/** @type {App} */ K) {
      const M = model(K);
      M.L.forEach((S, i) => {
        if (!S || !S.takeRun || !S.runId || TAKING.has(S.runId)) return;
        TAKING.add(S.runId);
        runToNeed(K, i, S.takeRun)
          .catch(() => null)
          .then(() => {
            savePdl(K, S);
            const it = data(K).searches[S.at ?? -1];
            if (!it || !it.run || it.run.id !== S.runId) return;
            if (S.people.some(p => p && p.pdl && p.lite))
              return; /* lines whose full people are not loaded: savePdl wrote nothing, so run keeps its people */
            delete S.takeRun;
            S.run = { ...it.run };
            delete S.run.people;
            put(K, S, ["run"]);
            if (document.querySelector("#view .scr.v-o01-searches")) again(K);
            else if (q1(document, "#view .scr.v-o01-need")) K.redraw();
          });
      });
    }
    O01SRTAKE = (/** @type {App} */ K) => {
      if (K && data(K).real) model(K);
    };

    /* ---------------- the fields of a search, and a real search over the people in Moonshine ---------------- */
    const ST = () => AppStore;
    /* The score of a person in the open need, or null while its assessment criteria are not confirmed (data.js). */
    /* A person from People Data Labs: their score in the open need, once the AI has read them (X.model.decide). */
    const sc = (/** @type {App} */ K, /** @type {Person} */ p) =>
      p.pdl ? (p.computed && Number.isFinite(p.score) && data(K).critOK() ? p.score : null) : data(K).scoreOf(p);
    const decideAll = (/** @type {App} */ K, /** @type {Person[]} */ list) =>
      list.forEach(p => {
        if (p.lite) return;
        delete p.scored;
        delete p.reasons;
        p.reason = "";
        try {
          data(K).model.decide(p);
          p.computed = Number.isFinite(p.score);
        } catch (e) {
          p.computed = false;
        }
      });
    const ring = (/** @type {App} */ K, /** @type {Person} */ p, /** @type {number | undefined} */ n) =>
      p.pdl && sc(K, p) != null
        ? `<span class="o01sr-cmp" data-computed data-tip="Read by the AI on the criteria of this need">${K.ring(p, n)}</span>`
        : data(K).ringOf(p, n);
    /* ---- real profiles from People Data Labs, asked by the server (POST /api/v3/people-search) after "Confirm and search" ----
     Kept in memory on the search only (never in data.js, never saved). A person from it has a negative number on this page. */
    /** @type {Person[]} */
    const PDL = [];
    /** @type {Map<string, PersonPrivate>} */
    const PRIV = new Map();
    /*
     people: the full people of the search (what the scoring and the full profile read); priv: by person id, { raw, gender, birthYear,
     birthDate }. The shared document of searches keeps, per search, only the list lines (listLine) and the key of its own document.
     The store loads every document when the page starts (store.js); PRIV is filled from the search's own document when a full profile
     opens (privOf). A search stored before this change (pdlRaw inside the shared document) is read as before and, with the store on,
     moved to its own document once (moveOut). */
    const RAWV = 1;
    const newRawKey = () => "x.people-raw." + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
    const privOf = (/** @type {Person} */ p) => (p && p.id && PRIV.get(p.id)) || null;
    /* A short signature of the assessment criteria and weights: a list line keeps its saved score only while it is unchanged. */
    const critSig = (/** @type {Needs} */ X) => {
      const M2 = X && X.model;
      if (!M2) return "";
      const t = JSON.stringify([
        (M2.crit || []).map(c => [c.id, c.name, c.def, !!c.must]),
        (M2.S && M2.S.w) || {},
        M2.S && M2.S.neutral
      ]);
      let h = 5381;
      for (let i = 0; i < t.length; i++) h = ((h << 5) + h + t.charCodeAt(i)) | 0;
      return (h >>> 0).toString(36) + "." + t.length;
    };
    /* what the list of a search needs of a person when its own document is missing: name, role, company and its site, place, years, languages */
    const listLine = (/** @type {Person} */ p) => {
      const p0 = (p.positions || [])[0] || {},
        edu = O01SRC ? O01SRC.lastEdu(p) : null;
      return {
        id: p.id,
        pdl: true,
        name: p.name,
        short: p.short,
        initials: p.initials,
        headline: p.headline,
        current: p.current,
        location: p.location,
        linkedin: p.linkedin,
        picture: p.picture || null,
        years_total: p.years_total,
        positions: [
          {
            title: p0.title || "",
            company: p0.company || "",
            website: p0.website || "",
            from: p0.from == null ? null : p0.from,
            to: p0.to == null ? null : p0.to
          }
        ],
        languages: (p.languages || []).map(l => ({ name: l && l.name })).filter(l => l.name),
        rawKey: p.rawKey || null,
        open_to_work: p.open_to_work === true ? true : null,
        skills: (p.skills || []).slice(0, 12),
        education: edu ? [edu] : [],
        summary: str(p.summary).slice(0, 400),
        cm: O01SRC && O01SRC.mail(p) ? 1 : 0,
        ct: O01SRC && O01SRC.tel(p) ? 1 : 0,
        score: Number.isFinite(p.score) ? p.score : null,
        gate: p.gate,
        verdicts: p.verdicts,
        computed: !!p.computed,
        sig: SIG0
      };
    };
    let SIG0 = "";
    /*
     The lite people are completed in place (the list and the open panel keep their references), then decided again. */
    /* renidly-info B1: a lite renidly person reads its full record ONCE (POST people-search/person { runId, id }); the person is completed in place
     (the list and the panel keep their reference) and decided again. RNF: id -> "wait" | "fail"; a failure is asked again by "Try again". */
    /** @type {Map<string, string>} */
    const RNF = new Map();
    /** Takes every key off a person, so the same object can be filled again. */
    const wipe = (/** @type {Person} */ p) => {
      Object.keys(p).forEach(k => {
        Reflect.deleteProperty(p, k);
      });
    };
    function fillRn(/** @type {App} */ K, /** @type {Person} */ p, /** @type {ServicePerson} */ x) {
      const id = p.id,
        runId = p.runId,
        verdicts = p.verdicts,
        q = keepPriv(x, pdlPerson(x, 0));
      q.id = id;
      wipe(p);
      Object.assign(p, q, { runId, verdicts });
      decideAll(K, [p]);
    }
    function loadRn(/** @type {App} */ K, /** @type {SearchRec} */ S, /** @type {Person} */ p) {
      if (!p.lite || RNF.has(p.id)) return;
      const runId = p.runId || (S && S.runId);
      if (!runId) {
        RNF.set(p.id, "fail");
        return;
      }
      p.runId = runId;
      RNF.set(p.id, "wait");
      fetch("/api/v3/people-search/person", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ runId, id: svcId(p) })
      })
        .then(r => (r.ok ? r.json() : null))
        .then((/** @type {RunAnswer | null} */ j) => {
          const x = j && Array.isArray(j.people) ? j.people.find(y => y && str(y.id) === svcId(p)) : null;
          if (x && x.lite !== true) {
            fillRn(K, p, x);
            RNF.delete(p.id);
          } else RNF.set(p.id, "fail");
        })
        .catch(() => {
          RNF.set(p.id, "fail");
        })
        .finally(() => {
          if (document.querySelector("#view .scr.v-o01-searches")) again(K);
        });
    }
    if (O01SRP) {
      O01SRP.RN.fill = (/** @type {Person} */ p, /** @type {ServicePerson} */ x) => fillRn(APP, p, x);
      O01SRP.RN.refull = (/** @type {string} */ id) => {
        RNF.delete(id);
        if (document.querySelector("#view .scr.v-o01-searches")) again(APP);
      };
      O01SRP.RN.hooks.push(() => {
        if (document.querySelector("#view .scr.v-o01-searches")) again(APP);
      });
      /* renidly-info B4: the ticked renidly people of the open search, for the bulk bar's "Get full info (N)" (its click: screen-searches-prof.js) */
      O01SRP.RN.ticked = () => {
        const K = APP,
          S = R.sel != null && SS ? SS.L[R.sel] : null;
        return [...R.tick]
          .map(i => per(K, i))
          .filter(p => p && p.vendor === "renidly")
          .map(p => {
            if (!p.runId && S && S.runId) p.runId = S.runId;
            return p;
          });
      };
    }
    /* RD: search -> its reads.
     A person read, or in flight (RNF "wait", the panel's own read too), is never in a new chunk. The rows keep their order while the reads go
     on (st.ord); the new order is applied once at the end. One redraw per answered chunk. */
    /** @type {WeakMap<SearchRec, RdState>} */
    const RD = new WeakMap();
    const RD_CHUNK = 10,
      RD_FLY = 2,
      /** @type {Set<Person>} */
      RDH = new Set(); /* RDH: people read in a round still going: kept in the list until the end */
    const rdLite = (/** @type {SearchRec} */ S, /** @type {Person} */ p) =>
      !!(p && p.lite && p.vendor === "renidly" && (p.runId || (S && S.runId)));
    const rdOpen = (/** @type {App} */ K, /** @type {SearchRec} */ S) =>
      !!document.querySelector("#view .scr.v-o01-searches") && R.sel != null && model(K).L[R.sel] === S;
    /** @param {Set<string>} [ids] */
    function rdStart(/** @type {App} */ K, /** @type {SearchRec} */ S, ids) {
      const all = rowsOf(K, S),
        list = all.filter(p => (!ids || ids.has(p.id)) && rdLite(S, p) && RNF.get(p.id) !== "wait");
      if (!list.length) return;
      const st = {
        all: list,
        q: list.slice(),
        fail: new Set(),
        busy: new Set(),
        busy2: false,
        fly: 0,
        stop: false,
        out: false,
        end: false,
        pause: false,
        ord: new Map(all.map((p, k) => [p, k])),
        fresh: []
      };
      RD.set(S, st);
      rdPump(K, S, st);
      if (rdOpen(K, S)) again(K);
    }
    function rdPump(/** @type {App} */ K, /** @type {SearchRec} */ S, /** @type {RdState} */ st) {
      while (st.fly < RD_FLY && !st.stop && !st.out && st.q.length) {
        if (!rdOpen(K, S)) {
          st.pause = true;
          return;
        }
        /** @type {Person[]} */
        const ch = [];
        /** @type {Person[]} */
        const rest = [];
        /** @type {string | null | undefined} */
        let rid = null;
        while (st.q.length && ch.length < RD_CHUNK) {
          const p = st.q[0];
          st.q.shift();
          if (!rdLite(S, p) || RNF.get(p.id) === "wait") continue;
          const r = p.runId || S.runId;
          if (rid == null) rid = r;
          if (r !== rid) {
            rest.push(p);
            continue;
          }
          p.runId = r;
          ch.push(p);
        }
        st.q.unshift(...rest);
        if (!ch.length) break;
        ch.forEach(p => RNF.set(p.id, "wait"));
        st.fly++;
        fetch("/api/v3/people-search/person", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ runId: rid, ids: ch.map(svcId) })
        })
          .then(async r => {
            /** @type {RunAnswer | null} */
            let j = null;
            try {
              j = await r.json();
            } catch (e) {
              j = null;
            }
            return { code: r.status, j };
          })
          .then(({ code, j }) => {
            const got = new Map(
              (j && Array.isArray(j.people) ? j.people : []).filter(x => x && x.lite !== true).map(x => [str(x.id), x])
            );
            const busy = new Set(code === 409 ? ch.map(svcId) : j && Array.isArray(j.busy) ? j.busy.map(str) : []);
            ch.forEach(p => {
              const x = code === 200 ? got.get(svcId(p)) : null;
              if (x) {
                fillRn(K, p, x);
                RNF.delete(p.id);
                RDH.add(p);
                st.fresh.push(p);
              } else if (busy.has(svcId(p)) && !st.busy2) {
                RNF.delete(p.id);
                st.busy.add(p);
              } /* F6: asked once more after all the others */ else {
                RNF.set(p.id, "fail");
                st.fail.add(p);
              }
            });
            if (
              j &&
              (j.outOfCredits ||
                (code !== 200 &&
                  /no credits left/i.test(
                    str(j.error && (typeof j.error === "string" ? j.error : j.error.message || j.error))
                  )))
            )
              st.out = true;
          }) /* F5: 200 with outOfCredits, or the server's refusal (nothing paid in this call) */
          .catch(() => {
            ch.forEach(p => {
              RNF.set(p.id, "fail");
              st.fail.add(p);
            });
          })
          .finally(() => {
            st.fly--;
            rdNext(K, S, st);
          });
      }
    }
    function rdNext(/** @type {App} */ K, /** @type {SearchRec} */ S, /** @type {RdState} */ st) {
      if (RD.get(S) !== st) return;
      if (!st.q.length && !st.fly && st.busy.size && !st.busy2 && !st.stop && !st.out) {
        st.busy2 = true;
        st.q = [...st.busy];
        st.busy.clear();
      }
      rdPump(K, S, st);
      const fin = !st.fly && (st.stop || st.out || (!st.q.length && !st.busy.size));
      if (fin && !st.end) {
        st.busy.forEach(p => {
          st.fail.add(p);
          RNF.set(p.id, "fail");
        });
        st.busy.clear();
      }
      const tops = fin && !st.end && rdOpen(K, S) ? rdTops() : null;
      if (fin) {
        st.end = true;
        st.all.forEach(p => RDH.delete(p));
      }
      const fresh = st.fresh.splice(0);
      if (rdOpen(K, S)) {
        again(K);
        rdRings(K, fresh);
        if (tops) rdFlip(tops);
      }
    }
    /* the score of a row read just now enters with the list's ring motion (o01srRing); the new order at the end moves each row from its old place */
    const rdRings = (/** @type {App} */ K, /** @type {Person[]} */ ps) => {
      if (still() || !ps.length) return;
      ps.forEach(p => {
        const r = q1(document, `#view [data-sr-person="${pid(K, p)}"] .ring`);
        if (r && r.animate)
          r.animate(
            [
              { opacity: 0, transform: "scale(.6)" },
              { opacity: 1, transform: "none" }
            ],
            { duration: 500, easing: "cubic-bezier(.2,.7,.2,1)" }
          );
      });
    };
    const rdTops = () =>
      new Map(
        [...document.querySelectorAll("#view .o01tb.ppl [data-sr-person]")].map(e => [
          e.getAttribute("data-sr-person"),
          e.getBoundingClientRect().top
        ])
      );
    const rdFlip = (/** @type {Map<string | null, number>} */ tops) => {
      if (still()) return;
      qa(document, "#view .o01tb.ppl [data-sr-person]").forEach(e => {
        const t0 = tops.get(e.getAttribute("data-sr-person"));
        if (t0 == null || !e.animate) return;
        const d = t0 - e.getBoundingClientRect().top;
        if (Math.abs(d) < 1 || Math.abs(d) > 2000) return;
        e.animate([{ transform: `translateY(${d}px)` }, { transform: "none" }], {
          duration: 320,
          easing: "cubic-bezier(.2,.7,.2,1)"
        });
      });
    };
    /* the start: a renidly run that has ended (or a search opened) with short lines and no reads yet on this page; a paused round goes on */
    const rdAuto = (/** @type {App} */ K, /** @type {SearchRec} */ S, /** @type {boolean} */ running) => {
      if (!S || running || (S.runP && S.runP.status === "running" && !S.runP.done) || (noPDL() && !window.__appPdlAsk))
        return;
      const st = RD.get(S);
      if (st) {
        if (st.pause && !st.end) {
          st.pause = false;
          setTimeout(() => rdPump(K, S, st), 0);
        }
        return;
      }
      if (!(S.people || []).some(p => rdLite(S, p) && !RNF.has(p.id))) return;
      RD.set(S, {
        all: [],
        q: [],
        fail: new Set(),
        busy: new Set(),
        busy2: false,
        fly: 0,
        stop: false,
        out: false,
        end: false,
        pause: false,
        ord: null,
        fresh: [],
        wait: true
      });
      setTimeout(() => {
        const s0 = RD.get(S);
        if (s0 && s0.wait) {
          RD.delete(S);
          rdStart(K, S);
        }
      }, 0);
    };
    /** The document of a search's full people (savePdl wrote it): its people, and what is kept apart from them. @returns {doc is RawDoc} */
    const isRawDoc = (/** @type {unknown} */ doc) =>
      !!doc && typeof doc === "object" && "people" in doc && Array.isArray(doc.people);
    function loadFull(/** @type {App} */ K, /** @type {SearchRec} */ S, /** @type {Person} */ p) {
      if (p && p.vendor === "renidly") return loadRn(K, S, p);
      if (!S || !S.pdlRawKey || S.fullState === "wait" || S.fullState === "done" || S.fullState === "fail")
        return; /* a failure is asked again on the next open only */
      const st = ST();
      if (!st || typeof st.load !== "function") {
        S.fullState = "fail";
        return;
      }
      S.fullState = "wait";
      st.load(S.pdlRawKey, RAWV)
        .then(doc => {
          if (!isRawDoc(doc)) {
            S.fullState = "fail";
            return;
          }
          const full = doc.people;
          Object.entries(doc.priv || {}).forEach(([id, v]) => {
            if (v) PRIV.set(id, v);
          });
          /** @type {Person[]} */
          const done = [];
          (S.people || []).forEach(p => {
            if (!p || !p.lite) return;
            const f = full.find(x => x && x.id === p.id);
            if (!f) return;
            const verdicts = p.verdicts; /* what the AI found stays: the same profile is not read twice */
            wipe(p);
            Object.assign(p, JSON.parse(JSON.stringify(f)), { pdl: true, rawKey: S.pdlRawKey, verdicts });
            done.push(p);
          });
          decideAll(K, done);
          S.fullState = (S.people || []).some(p => p && p.lite) ? "fail" : "done";
        })
        .catch(() => {
          S.fullState = "fail";
        })
        .finally(() => {
          if (S.fullState === "fail") S.failPv = R.pvSeq;
        })
        .finally(() => {
          if (document.querySelector("#view .scr.v-o01-searches")) again(K);
        });
    }
    /* writes the search's own document (full people and records) and its list lines in the shared document */
    function savePdl(/** @type {App} */ K, /** @type {SearchRec} */ S) {
      const st = ST(),
        list = (S.people || []).filter(x => x && x.pdl);
      if (!st || typeof st.set !== "function") return;
      if (list.some(p => p.lite)) return; /* the full people are not loaded: the search's own document stays as it is */
      SIG0 = critSig(data(K));
      S.pdlRawKey = S.pdlRawKey || newRawKey();
      list.forEach(p => {
        p.rawKey = S.pdlRawKey;
      });
      st.set(
        S.pdlRawKey,
        {
          people: JSON.parse(JSON.stringify(list)),
          priv: Object.fromEntries(list.map(p => [p.id, privOf(p)]).filter(([, v]) => v)),
          wd: S.wd ? JSON.parse(JSON.stringify(S.wd)) : null
        },
        RAWV
      );
      S.pdlPeople = list.map(listLine);
      S.pdlRaw = null;
      put(K, S, ["pdlPeople", "pdlRawKey", "pdlRaw"]);
    }
    function moveOut(
      /** @type {Needs} */ X,
      /** @type {Partial<Search>} */ it,
      /** @type {SearchRec} */ s,
      /** @type {Person[]} */ list
    ) {
      const st = ST();
      s.pdlRawKey = newRawKey();
      list.forEach(p => {
        p.rawKey = s.pdlRawKey;
      });
      st.set(
        s.pdlRawKey,
        {
          people: JSON.parse(
            JSON.stringify(
              list.map(p => {
                const q = { ...p };
                delete q.rawKey;
                return { ...q, rawKey: s.pdlRawKey };
              })
            )
          ),
          priv: it.pdlRaw
        },
        RAWV
      );
      it.pdlPeople = list.map(listLine);
      it.pdlRawKey = s.pdlRawKey;
      it.pdlRaw = null;
      s.pdlRaw = null;
      X.save("searches");
    }
    /* The sentence of a new search, read by rules (no AI). Only what the sentence says: a place, "N years" as the minimum,
     the languages named, the job title words before "in" or "with", every other part as a skill (when the skills list knows it) or a keyword. */
    function readSentence(/** @type {Needs} */ X, /** @type {unknown} */ text) {
      const LS = window.O01LISTS || {};
      /** @returns {Partial<SearchField> & { id: string, l: string, ic: string }} */
      const G = (/** @type {string} */ id) => X.groups.find(g => g.id === id) || { id, l: id, ic: "list-checks" };
      const t = str(text).replace(/\s+/g, " "),
        lo = t.toLowerCase(),
        wd = (/** @type {string} */ w) =>
          new RegExp("(^|[^\\p{L}])" + w.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "($|[^\\p{L}])", "iu");
      /** @type {{ [id: string]: string[] }} */
      const out = {},
        add = (/** @type {string} */ id, /** @type {unknown} */ raw) => {
          const v = str(raw);
          if (!v) return;
          out[id] = out[id] || [];
          if (!out[id].some(x => x.toLowerCase() === v.toLowerCase())) out[id].push(v);
        };
      let rest = t;
      const cut = (/** @type {RegExp} */ re) => {
        rest = rest.replace(re, " , ");
      };
      /* the place: a name of the location list, else the capitalised word after "in" */
      const places = [
        ...new Set(
          ((LS.loc || {}).values || [])
            .map(x =>
              str(x.v)
                .split(",")[0]
                .replace(/ Area$/, "")
            )
            .filter(x => x.length > 2)
        )
      ].sort((a, b) => b.length - a.length);
      let place = places.find(n => wd(n).test(lo));
      if (!place) {
        const m = t.match(/\bin ([A-Z][\p{L}-]+(?: [A-Z][\p{L}-]+)?)/u);
        if (m) place = m[1];
      }
      if (place) {
        add("loc", t.match(new RegExp(place.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i"))?.[0]);
        cut(new RegExp("\\b(in|around|near|from|at)?\\s*" + place.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "\\b", "i"));
      }
      /* years */
      /* years: a range ("8 to 12 years", "8-12 years", "between 5 and 10 years", "from 5 to 10 years") or a minimum ("5+ years", "at least 5 years", "5 years") */
      const YU = "(?:years?|yrs?|ans|jaar)",
        lead = "(?:\\b(?:with|of|and|avec|met|de)\\s+)?";
      const yr2 = t.match(
        new RegExp(
          lead +
            "(?:\\b(?:between|from)\\s+)?(\\d{1,2})\\s*(?:to|-|–|and|à|a)\\s*(\\d{1,2})\\s*\\+?\\s*" +
            YU +
            "(?:\\s+of experience|\\s+experience)?",
          "i"
        )
      );
      const yr0 = yr2
        ? null
        : t.match(
            new RegExp(
              lead +
                "\\b(?:up to|at most|max(?:imum)?\\.?|no more than)\\s+(\\d{1,2})\\s*" +
                YU +
                "(?:\\s+of experience|\\s+experience)?",
              "i"
            )
          );
      const yr1 =
        yr2 || yr0
          ? null
          : t.match(
              new RegExp(
                lead +
                  "(?:\\b(?:at least|minimum|min\\.?|over|more than)\\s+)?(\\d{1,2})\\s*\\+?\\s*(?:or more\\s+)?" +
                  YU +
                  "(?:\\s+or more)?(?:\\s+of experience|\\s+experience)?",
                "i"
              )
            );
      let yrs = null,
        yrsTo = null;
      const ysaid = (yr2 || yr0 || yr1 || [""])[0]
        .replace(/^\s*(?:with|of|and|avec|met|de)\s+/i, "")
        .trim(); /* the phrase read, for the marks of New search */
      if (yr2) {
        const a = +yr2[1],
          c = +yr2[2];
        yrs = Math.min(a, c);
        yrsTo = Math.max(a, c);
        rest = rest.replace(yr2[0], " , ");
      } else if (yr0) {
        yrs = 0;
        yrsTo = +yr0[1];
        rest = rest.replace(yr0[0], " , ");
      } else if (yr1) {
        yrs = +yr1[1];
        rest = rest.replace(yr1[0], " , ");
      }
      /* languages: the words that say it ("speaks", "speaking", "fluent in") go with the language */
      ((LS.lang || {}).values || [])
        .map(x => str(x.v))
        .filter(Boolean)
        .forEach(n => {
          const short = n.split(" - ")[0];
          if (wd(short).test(lo)) {
            add("lang", short);
            cut(new RegExp("\\b(?:(?:speaks|speaking|speak|fluent in|fluent)\\s+)?" + short + "\\b", "i"));
          }
        });
      /* industries and skills: the patterns of the sentence detector of New search (screen.js, O01DET: field 3 Industry, field 5 Skills). One vocabulary. */
      const DET = Array.isArray(O01DET) ? O01DET : [];
      /** @type {[number, string][]} */
      const DETS = [
        [3, "ind"],
        [5, "skills"]
      ];
      DETS.forEach(([fi, id]) => {
        const d = DET[fi];
        if (!d || !(d[2] instanceof RegExp)) return;
        const re = new RegExp(d[2].source, d[2].flags.includes("g") ? d[2].flags : d[2].flags + "g");
        let m;
        while ((m = re.exec(t))) {
          if (!m[0]) {
            re.lastIndex++;
            continue;
          }
          const v = m[0].trim();
          add(id, v);
          cut(new RegExp("\\b" + v.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "\\b", "i"));
        }
      });
      /* job title: the words before " in " or " with " (or before the first comma) */
      const head = rest.split(",")[0],
        tm = head.match(/^\s*(.+?)\s+(in|with|who|having|for)\b/i),
        title = str(tm ? tm[1] : head).replace(/^(an?|the)\s+/i, "");
      if (title && !/^\d/.test(title)) {
        add("titles", title);
        rest = rest.replace(title, " , ");
      }
      /* every other part: a skill when the skills list or the seed knows it, else a keyword */
      const known = new Set([
        ...((LS.skills || {}).values || []).map(x => str(x.v || x).toLowerCase()),
        ...[...(G("skills").sug || []), ...(G("skills").inc || [])].map(x => x.toLowerCase())
      ]);
      rest
        .split(/,|\band\b|\bor\b|;/i)
        .map(x =>
          str(x)
            .replace(/^(in|with|of|on|at|for|who|has|have|having|experience|skills?)\b\s*/i, "")
            .replace(/^(in|with|of|on|at)\b\s*/i, "")
            .replace(/\s*(experience)$/i, "")
        )
        .filter(x => x.length > 1 && !/^(and|or|with|in|years?)$/i.test(x))
        .forEach(x => add(known.has(x.toLowerCase()) ? "skills" : "key", x));
      const crit = ["titles", "loc", "years", "ind", "lang", "skills", "key"]
        .filter(id => (id === "years" ? yrs != null : out[id]))
        .map(id => {
          const g = G(id);
          return id === "years"
            ? yrsTo != null
              ? {
                  id,
                  l: g.l,
                  ic: g.ic,
                  inc: [yrs === 0 ? `up to ${yrsTo} years` : `${yrs} to ${yrsTo} years`],
                  exc: [],
                  range: [yrs, yrsTo],
                  said: ysaid
                }
              : {
                  id,
                  l: g.l,
                  ic: g.ic,
                  inc: [`${yrs} years or more`],
                  exc: [],
                  range: [yrs, Math.max(Number(yrs), g.max || 30)],
                  said: ysaid
                }
            : { id, l: g.l, ic: g.ic, inc: out[id], exc: [] };
        });
      return crit;
    }
    /* Shared with the New search screen (screen.js), so its chips use this same reading: O01READ(X, text) returns the crit array. */
    O01READ = readSentence;
    /* Part C: a person's place comes from a map of the list (PDL for the people of a paid search, K.P for the others), made again when the
     list changes or a person is not where the map says; the old form searched the list from the start for every call */
    /** @type {WeakMap<Person[], { n: number, m: Map<Person, number> }>} */
    const PXC = new WeakMap();
    const at = (/** @type {Person[]} */ L, /** @type {Person} */ p) => {
      let e = PXC.get(L);
      if (!e || e.n !== L.length) {
        e = { n: L.length, m: new Map(L.map((q, i) => [q, i])) };
        PXC.set(L, e);
      }
      let i = e.m.get(p);
      if (i !== undefined && L[i] === p) return i;
      e = { n: L.length, m: new Map(L.map((q, j) => [q, j])) };
      PXC.set(L, e);
      i = e.m.get(p);
      return i === undefined ? -1 : i;
    };
    const pid = (/** @type {App} */ K, /** @type {Person} */ p) => (p && p.pdl ? -1 - at(PDL, p) : at(K.P, p));
    const per = (/** @type {App} */ K, /** @type {number} */ i) => (i < 0 ? PDL[-1 - i] : K.P[i]);
    const noPDL = () => !!(AppStore && AppStore.off) || new URLSearchParams(location.search).get("nopdl") === "1";
    const str = (/** @type {unknown} */ v) => (v == null ? "" : String(v).trim());
    const yr = (/** @type {unknown} */ v) => {
      const m = str(v).match(/\d{4}/);
      return m ? +m[0] : null;
    };
    /* A place or a language goes to the people search as a value of its own list (lists.js): "Antwerp" is "Antwerp Area, Belgium"; a place
     the picker offers ("Leuven, Flemish Region", place-pick.js nameOf) goes as the picker writes it, whatever the list holds; a value
     neither holds is left out of the search (listOut names it). With no list loaded the value goes as it is. New need's count reads
     this rule too (O01LISTVAL). */
    const LISTED = ["loc", "lang"];
    const listVal = (/** @type {string} */ id, /** @type {unknown} */ v) => {
      const L = window.O01LISTS && window.O01LISTS[id],
        l = str(v).toLowerCase();
      if (!L || !Array.isArray(L.values)) return str(v);
      const pk = id === "loc" && O01PK && O01PK.nameOf ? O01PK.nameOf(v) : null;
      if (pk) return pk;
      const x =
        L.values.find(o => str(o.v).toLowerCase() === l) ||
        L.values.find(o =>
          str(o.v)
            .toLowerCase()
            .startsWith(l + " area,")
        );
      return x
        ? x.v
        : (id === "loc" && O01PK?.townOf?.(v)) || null; /* a town the list has not: the picker's name for it */
    };
    O01LISTVAL = listVal;
    /** Whether the run put the person in the need. @param {Needs} X @param {number | null | undefined} i @param {string | undefined} run @param {{ id: unknown }} p */
    const inRun = (X, i, run, p) =>
      !!X.needs[i ?? -1]?.added?.some(a => !!a && typeof a === "object" && a.run === run && str(a.id) === str(p.id));
    const listIn = (/** @type {string} */ id, /** @type {string[]} */ inc) =>
      LISTED.includes(id)
        ? [
            ...new Set(
              inc.map(v => listVal(id, v)).filter(/** @param {string | null} v @returns {v is string} */ v => !!v)
            )
          ]
        : inc;
    const listOut = (/** @type {SearchCrit[]} */ crit) =>
      (Array.isArray(crit) ? crit : [])
        .filter(c => c && LISTED.includes(c.id))
        .flatMap(c => [...(c.inc || []), ...(c.exc || [])].map(str).filter(v => v && !listVal(c.id, v)));
    O01LISTOUT = listOut;
    /* The ONE decision on the default place, read by the search's list of places and its field (pdlBody, fieldsBody) and by the criteria
     line's "default" chip (screen-searches-crit.js, O01DFLTPLACE): a search that names no place to look in (no location and no
     postal code included, as the recruiter wrote them; a place left out is not one) looks in its need's own place, else the settings'
     search.defaultPlace (APPSEARCH, words.js), else everywhere; none once the recruiter chose "Search everywhere" (D6, noPlace).
     The default goes to the people search as a typed place does, as a value of its own list (listIn: "Lyon" is "Lyon Area, France"); one
     the list does not hold is sent nowhere and named as not used (unlisted), as a typed one is. { place, why } or { place: null,
     unlisted, why } or null. */
    const namesPlace = (/** @type {SearchLike} */ S) =>
      (S.crit || []).some(c => c && (c.id === "loc" || c.id === "zip") && (c.inc || []).some(v => str(v)));
    const dfltPlace = (/** @type {SearchLike} */ S) => {
      if (!S || S.noPlace || namesPlace(S)) return null;
      const n = S.at != null && APP ? needOfS(APP, S) : null,
        np =
          typeof S.needPlace === "string" ? S.needPlace.trim() : n && typeof n.place === "string" ? n.place.trim() : "",
        dp = str(APPSEARCH && APPSEARCH.defaultPlace);
      const raw = np || dp;
      if (!raw) return null;
      const place = listIn("loc", [raw])[0] || null,
        why = np ? "the need's place" : "the default place of this installation";
      return place ? { place, why } : { place: null, unlisted: raw, why };
    };
    O01DFLTPLACE = dfltPlace;
    function pdlBody(/** @type {SearchLike} */ S) {
      const v = (/** @type {string} */ id) => {
        const c = S.crit.find(x => x.id === id);
        return c ? listIn(id, c.inc.map(str).filter(Boolean)) : [];
      };
      const y = S.crit.find(x => x.id === "years"),
        ym = y
          ? y.range && y.range.length
            ? Number(y.range[0])
            : Number((String(y.inc[0] || "").match(/\d+/) || [])[0])
          : NaN;
      const dflt = dfltPlace(S);
      return {
        criteria: {
          titles: v("titles"),
          skills: v("skills"),
          locations: dflt && dflt.place ? [dflt.place] : [...v("loc"), ...v("zip")],
          companies: v("comp"),
          languages: v("lang"),
          industries: v("ind"),
          keywords: v("key"),
          yearsMin: Number.isFinite(ym) && ym > 0 ? ym : null,
          fields: fieldsBody(S)
        }
      }; /* search-all: no size of 5; the run route takes every match */
    }
    /* The rules of contact are not a search field: Moonshine applies them itself. */
    function fieldsBody(/** @type {SearchLike} */ S) {
      const G = (O01X && O01X.groups) || [];
      /** @type {{ [id: string]: { inc: string[], exc: string[], range: (number | null)[] | null, when?: string, groups?: string[][], employer?: { concept: string } } }} */
      const out = {};
      (S.crit || []).forEach(c => {
        if (!c || !c.id || c.id === "rules") return;
        /** @type {Partial<SearchField>} */
        const g = G.find(x => x.id === c.id) || {},
          inc = listIn(c.id, (c.inc || []).map(str).filter(Boolean)),
          exc = listIn(c.id, (c.exc || []).map(str).filter(Boolean));
        /** @type {(number | null)[] | null} */
        let range = null;
        if (Array.isArray(c.range) && c.range.length === 2 && Number.isFinite(Number(c.range[0]))) {
          const hi = Number.isFinite(Number(c.range[1])) && c.range[1] !== null ? Number(c.range[1]) : null;
          range = [Number(c.range[0]), hi != null && g.max != null && hi >= g.max ? null : hi];
        }
        if (inc.length || exc.length || range) out[c.id] = { inc, exc, range };
      });
      {
        const d = dfltPlace(S);
        if (d && d.place)
          out.loc = { inc: [d.place], exc: out.loc ? out.loc.exc : [], range: out.loc ? out.loc.range : null };
      }
      ["titles", "comp"].forEach(id => {
        const w = whenOf(S, id);
        if (out[id] && w !== "current") out[id].when = w;
      }); /* F6: nothing sent for current */
      {
        const kg = O01SRC ? O01SRC.groups(S) : [];
        if (out.key && kg.length) out.key.groups = kg.map(g => g.slice(0, 40)).slice(0, 8);
      }
      if (out.titles && S.employer && S.employer.titles) out.titles.employer = { concept: S.employer.titles.concept };
      return out;
    }
    /* The fields the paid search could not use (the answer's notSearched): one quiet line above the people, at rest too (as the page of
     e8c3666 showed it; part F, F4). Nothing when it named none. */
    /* an answer's notSearched in words: the fields not used (loose false), or those asked only loosely (loose true: approximate) */
    const nsWords = (/** @type {NotSearchedField[] | undefined} */ list, /** @type {boolean} */ loose) =>
      (Array.isArray(list) ? list : [])
        .filter(x => x && (x.approximate === true) === loose)
        .map(x => {
          const l = str(x.label || x.id),
            vs = Array.isArray(x.values) ? x.values.map(str).filter(Boolean) : [];
          return l && vs.length ? `${l} (${vs.join(", ")})` : l;
        })
        .filter(Boolean);
    const notUsed = (/** @type {App} */ K, /** @type {SearchRec} */ S) => {
      const d = S ? dfltPlace(S) : null,
        ns = [
          ...new Set([
            ...(S && Array.isArray(S.notSearched) ? S.notSearched : []),
            ...(S ? listOut(S.crit) : []),
            ...(d && d.unlisted ? [`${d.unlisted} (${d.why})`] : [])
          ])
        ];
      const lo = S && Array.isArray(S.loose) ? S.loose : [];
      return `${ns.length ? `<p class="muted o01sr-fx o01sr-nsu" data-not-searched>Not used by this search: ${K.esc(ns.join(", "))}.</p>` : ""}${lo.length ? `<p class="muted o01sr-fx o01sr-nsu" data-asked-loosely>Asked loosely, not as a filter: ${K.esc(lo.join(", "))}.</p>` : ""}`;
    };
    /** @returns {Person} */
    function pdlPerson(/** @type {ServicePerson} */ x, /** @type {number | string} */ k) {
      const name = str(x.name) || "Name not given",
        ini =
          name
            .split(/\s+/)
            .filter(Boolean)
            .slice(0, 2)
            .map(w => w[0].toUpperCase())
            .join("") || "?";
      const ex = (Array.isArray(x.experience) ? x.experience : []).map(e => ({
        title: str(e && e.title),
        company: str(e && e.company),
        from: yr(e && e.from),
        to: yr(e && e.to),
        description: str(e && e.summary),
        location: str(e && e.location)
      }));
      /** @type {Position} */
      const pos0 = ex[0] || { title: str(x.title), company: str(x.company), from: null, to: null, description: "" };
      if (x.title) pos0.title = str(x.title);
      if (x.company) pos0.company = str(x.company);
      pos0.website = str(x.companyWebsite); /* the host name the server kept, for the company icon */
      const li = str(x.linkedin),
        link = !li ? "" : /^https?:\/\//i.test(li) ? li : /^[\w.-]*linkedin\.com\//i.test(li) ? "https://" + li : "";
      return {
        pdl: true,
        id: "pdl-" + (str(x.id) || k),
        name,
        short: name,
        initials: ini,
        headline: str(x.title),
        current: [str(x.title), str(x.company)].filter(Boolean).join(" at ") || "Role not given",
        location: str(x.location),
        linkedin: link,
        years_total:
          Number.isFinite(Number(x.years)) && x.years !== null && x.years !== "" ? Math.round(Number(x.years)) : null,
        positions: [pos0, ...ex.slice(1)],
        languages: (Array.isArray(x.languages) ? x.languages : []).map(n => ({ name: str(n) })).filter(l => l.name),
        skills: (Array.isArray(x.skills) ? x.skills : []).map(str).filter(Boolean),
        summary: str(x.summary),
        education: Array.isArray(x.education) ? x.education : [],
        evaluation: [],
        to_check: [],
        reason: "",
        score: null,
        ...contactOf(x),
        open_to_work: x.openToWork === true || x.open_to_work === true ? true : null,
        ...(https(x.picture) ? { picture: https(x.picture) } : {}),
        ...(x.fit && typeof x.fit === "object"
          ? { fit: x.fit }
          : {}) /* the search's picture and its own fit (screen-searches-prof.js fit) */,
        /* for the widen actions and Find similar only (kept apart from the fields the rules read) */
        wdp: { industry: str(x.industry) || null, seniority: str(x.seniority) || null },
        ...(x.source === "renidly" && O01SRP && O01SRP.rnContact
          ? { contact: O01SRP.rnContact(x, contactOf(x).contact) }
          : {}) /* renidly-info B5: what a "Get full info" press stored (confidence, asked parts) */,
        ...(x.source === "renidly"
          ? { vendor: "renidly", lite: x.lite === true, headline: str(x.headline) || str(x.title) }
          : {}),
        ...(Array.isArray(x.mismatch) && x.mismatch.length && x.lite !== true
          ? { nomatch: x.mismatch.map(nmWhy).filter(Boolean) }
          : {})
      }; /* search-keep K7: what the full record misses, from the server */
    }
    /* The named contact fields the server gives (people-search.ts). An absent value stays null or []. Gender, birth year, birth date and
     the whole record go to PRIV, never onto the person. */
    const strs = (/** @type {unknown} */ v) => (Array.isArray(v) ? v.map(str).filter(Boolean) : []);
    const https = (/** @type {unknown} */ v) => {
      const u = str(v);
      return /^https:\/\/[^\s"'<>]+$/i.test(u) ? u : "";
    };
    function contactOf(/** @type {ServicePerson} */ x) {
      const pl = x.place && typeof x.place === "object" ? x.place : {};
      /* the contact details kept for this person ("Get contact details", people-run.ts readPeople): drawn at once, nothing asked again */
      const kept =
        x.contactKept && typeof x.contactKept === "object" && str(x.contactKept.askedAt) ? x.contactKept : null;
      return {
        contact: {
          workEmail: str(x.workEmail) || null,
          personalEmails: strs(x.personalEmails),
          recommendedPersonalEmail: str(x.recommendedPersonalEmail) || null,
          emails: [
            ...(Array.isArray(x.emails) ? x.emails : [])
              .filter(e => e && str(e.address))
              .map(e => ({ address: str(e.address), type: str(e.type) || null })),
            ...(kept && str(kept.email) ? [{ address: str(kept.email), type: null }] : [])
          ],
          phones: [...strs(x.phoneNumbers), ...(kept && str(kept.phone) ? [str(kept.phone)] : [])],
          mobilePhone: str(x.mobilePhone) || null,
          ...(kept ? { askedAt: str(kept.askedAt) } : {}),
          profiles: (Array.isArray(x.profiles) ? x.profiles : [])
            .filter(q => q && https(q.url))
            .map(q => ({ network: str(q.network) || null, url: https(q.url) }))
        },
        firstName: str(x.firstName) || null,
        lastName: str(x.lastName) || null,
        interests: strs(x.interests),
        jobLastVerified: str(x.jobLastVerified) || null,
        place: {
          name: str(pl.name) || null,
          locality: str(pl.locality) || null,
          region: str(pl.region) || null,
          country: str(pl.country) || null,
          continent: str(pl.continent) || null,
          geo: str(pl.geo) || null,
          names: strs(pl.names)
        },
        company: {
          website: str(x.companyWebsite) || null,
          linkedin: https(x.companyLinkedin) || null,
          founded: typeof x.companyFounded === "number" && Number.isInteger(x.companyFounded) ? x.companyFounded : null,
          address: str(x.companyAddress) || null
        }
      };
    }
    function keepPriv(/** @type {ServicePerson} */ x, /** @type {Person} */ p) {
      PRIV.set(p.id, {
        raw: x.raw && typeof x.raw === "object" ? x.raw : null,
        gender: str(x.gender) || null,
        birthYear: typeof x.birthYear === "number" && Number.isInteger(x.birthYear) ? x.birthYear : null,
        birthDate: /^\d{4}(-\d{2}){0,2}$/.test(str(x.birthDate)) ? str(x.birthDate) : null
      });
      return p;
    }
    /* Ask the server. Any answer but a 200 with people, or no answer in 8 seconds: the run goes on with the sample people of today. */
    const PDL_MS = 25000; /* F7: the server waits up to 25 s for People Data Labs */
    /* An ask with no answer (none in PDL_MS, or the connection lost), or a 409 or a 5xx, does not mean the run did not run: the server may
     be reading it and paying for its pages. The same press asks again with its click key (the server answers one run a key), or a run
     whose id is known is read by its id until it is written again (at). One deadline, RUN_FOLLOW_MS from the click and from each valid
     answer: when it runs out the request in flight is cut, no ask is left waiting, and RUN_STILL says so with the key kept, so Run now
     asks with it again; only "Start a new search" (data-run-new) makes a new key. A run whose people search asked to wait is asked again
     at its retryAt (RUN_WAIT_MS when it names none). */
    const RUN_POLL_MS = 3000,
      RUN_FOLLOW_MS = 300000,
      RUN_WAIT_MS = 10000;
    const RUN_STILL =
      "No answer from the server yet: this search may still be running. Open it again later to see its people.";
    /* an answer that counts: a list of people, and a run's id and progress when it names progress (a cut or broken body is no answer) */
    /** @returns {j is RunAnswer} */
    const valid = (/** @type {RunAnswer | null | undefined} */ j) =>
      !!j &&
      typeof j === "object" &&
      Array.isArray(j.people) &&
      (!j.progress ||
        (typeof j.runId === "string" && typeof j.progress === "object" && Number.isFinite(Number(j.progress.taken))));
    const waitOf = (/** @type {RunAnswer | null | undefined} */ j) => {
      const t = Date.parse((j && j.retryAt) || "") - Date.now();
      return Number.isFinite(t) ? Math.min(Math.max(t + 250, 1000), 120000) : RUN_WAIT_MS;
    };
    /* the line of a search: stored with its run (pdlMiss), or, for a recruiter's search on a page opened without the paid search, "off" */
    const missOf = (/** @type {SearchRec} */ S) =>
      S &&
      (S.pdlMiss ||
        (S.mine &&
        !S.pdl &&
        S.src !== "Moonshine" &&
        !(SS && SS.real && S.src === "CRM") &&
        noPDL() &&
        !window.__appPdlAsk
          ? { t: "off" }
          : null));
    /* The server marks it outOfCredits (people-run.ts); a line kept before this change is known by the server's sentence. */
    const NOCREDIT =
      APPSERVICE.searchCap +
      ", the paid people database behind this search, has no credits left. Add credits on that account, then run the search again.";
    /* Before a
     run: GET people-search/status (source; no vendor call), asked once a page; after a run: the run's own answer (source "renidly", kept in
     S.runP.src and it.run.src). Not read (a refused route, an older server, a page opened with nopdl=1): "" and the screens stay as they were. */
    /* fix-batch S1: v is null while the vendor is not known; a failed status call (not ok, or no answer) leaves it null, sets fail and
     forgets its promise, so the next caller asks again; the failure is not kept for the life of the page */
    /** @type {VendorState} */
    const PSV = { v: null, p: null, fail: false };
    const psVendor = () => {
      if (PSV.p) return PSV.p;
      if (noPDL() && !window.__appPdlStatusAsk)
        return (PSV.p = Promise.resolve(
          (PSV.v = "")
        )); /* a page opened without the paid search asks nothing (a check that answers the route sets __appPdlStatusAsk) */
      const p = (PSV.p = fetch("/api/v3/people-search/status")
        .then(r => (r.ok ? r.json() : null))
        .catch(() => null)
        .then((/** @type {RunAnswer | null} */ j) => {
          if (!j) {
            if (PSV.p === p) PSV.p = null;
            PSV.fail = true;
            return (PSV.v = null);
          }
          PSV.fail = false;
          return (PSV.v = typeof j.source === "string" ? j.source : "");
        }));
      return p;
    };
    psVendor.st = PSV;
    O01PSVEND = psVendor;
    const rnOf = (/** @type {SearchRec} */ S) => {
      const s = S ? str((S.runP && S.runP.src) || (S.run && S.run.src) || S.vend) : "";
      return s ? s === "renidly" : PSV.v === "renidly";
    };
    const RNFULL = "renidly, the paid people search";
    const NOCREDIT_RN =
      "renidly, the paid people search, has no credits left. Add credits on that account, then run the search again.";
    const isCredit = (/** @type {SearchMiss | null | undefined} */ m) =>
      !!m && (m.t === "credits" || (m.t === "run" && /no credits left/i.test(str(m.msg))));
    const missText = (/** @type {SearchMiss} */ m) =>
      m && m.t === "still"
        ? RUN_STILL
        : isCredit(m)
          ? m.v === "renidly" || (!m.v && PSV.v === "renidly")
            ? NOCREDIT_RN
            : NOCREDIT
          : m.t === "zero"
            ? zeroText(m)
            : m.t === "off"
              ? "This page is opened without the people search."
              : m.t === "run"
                ? m.msg
                : m.t === "none"
                  ? "The people search found nobody with these criteria."
                  : `The people search did not run: ${m.t === "late" ? "no answer after 25 seconds" : m.msg}`;
    /* search-keep K5: a run that kept nobody says why, with its numbers; the list it held stays. "found nobody" only when the
     vendor answered no line. */
    const nf = (/** @type {unknown} */ v) => Number(v || 0).toLocaleString("en-US"),
      pl = (/** @type {unknown} */ v, /** @type {string} */ a, /** @type {string} */ b) =>
        `${nf(v)} ${Number(v) === 1 ? a : b}`;
    const zeroOf = (/** @type {RunProgress | null | undefined} */ p) => {
      if (!p || !p.src || Number(p.taken) > 0) return null;
      return {
        t: "zero",
        lb: lbOf(p.lb),
        read: Number(p.read) || 0,
        /* a run stored before K3 counted no lines: at least those it left out */ excl: Number(p.excluded) || 0,
        filt: Number(p.filtered) || 0,
        fk: Number(p.fk) || 0,
        fl: Number(p.fl) || 0,
        fw: Number(p.fw) || 0,
        bs: !!p.budgetStop,
        calls: Number(p.calls) || 0,
        max: Number(p.max) || 0
      };
    };
    const byRule = (/** @type {SearchMiss} */ m) =>
      [
        m.fk ? `${nf(m.fk)} by your keywords` : "",
        m.fl ? `${nf(m.fl)} by your languages` : "",
        m.fw ? `${nf(m.fw)} by a left-out word` : ""
      ]
        .filter(Boolean)
        .join(", ");
    const budgetText = (/** @type {SearchMiss} */ m) =>
      `${APPBRAND.name} stopped after ${pl(m.calls, "call", "calls")}, before 'Take at most' (${nf(m.max)}): loosen your keywords or languages, or raise 'Take at most' to allow more calls.`;
    const zeroText = (/** @type {SearchMiss} */ m) => {
      let t;
      if (!m.read && !m.excl && !m.filt && !(m.lb || []).length)
        t = "The people search found nobody with these criteria.";
      else if (m.excl && !m.filt)
        t = `No new person: the ${pl(m.excl, "person", "people")} this run read ${m.excl === 1 ? "is" : "are"} already in this search.`;
      else if (!m.excl && !byRule(m) && (m.lb || []).length)
        t = `No new person: the people search left out the people it found for your filters: ${(m.lb || []).map(lbText).join("; ")}.`;
      else if (m.filt && !m.excl)
        t = `No new person: the ${pl(m.filt, "person", "people")} this run read ${m.filt === 1 ? "was" : "were"} left out by ${byRule(m) ? `the filter: ${byRule(m)}` : "your filters"}.`;
      else if (m.filt && m.excl)
        t = `No new person: of the people this run read, ${nf(m.excl)} ${m.excl === 1 ? "is" : "are"} already in this search and ${nf(m.filt)} ${m.filt === 1 ? "was" : "were"} left out by the filter${byRule(m) ? ` (${byRule(m)})` : ""}.`;
      else t = `No new person: the ${pl(m.read, "line", "lines")} this run read held no one new.`;
      return m.bs ? `${t} ${budgetText(m)}` : t;
    };
    /* K5: the sentence of a run that kept nobody stands above the list (the list it held stays under it) */
    const above = (/** @type {SearchRec} */ S) => {
      const m = missOf(S);
      return !!m && (m.t === "zero" || (m.t !== "none" && m.t !== "off" && !!(S.people || []).length));
    };
    const zeroLine = (/** @type {App} */ K, /** @type {SearchRec} */ S) => {
      const m = missOf(S);
      return m && above(S)
        ? `<p class="o01sk-zero" data-pdl-miss="${isCredit(m) ? "credits" : m.t}">${K.ic("info")}<span class="t" title="${K.esc(missText(m))}">${K.esc(missText(m))}</span>${m.t === "zero" && S.runP && S.runP.src ? `<button type="button" class="lnk" data-o01sk-details>Details</button>` : ""}${m.t === "still" ? NEWRUN : ""}</p>`
        : "";
    };
    const missLine = (/** @type {App} */ K, /** @type {SearchRec} */ S) => {
      const m = missOf(S);
      if (!m) return "";
      return `<span class="o01sr-miss" data-pdl-miss="${isCredit(m) ? "credits" : m.t}">${K.ic("circle-alert")}${K.esc(missText(m))}${m.t === "still" ? NEWRUN : ""}</span>`;
    };
    const NEWRUN = `<button type="button" class="lnk" data-run-new>Start a new search</button>`;
    /* more: "Read 100 more"
     asks the same run with a higher max, and its people join the list */
    const RUN_MAX = 100;
    /* need-found (W6): the stored state of a search follows the end of its run. Before, a run wrote its run, people and count but never "state",
     so a search made "Running" (screen-newneed.js, "Now, once") kept reading "Running" after its run ended. done: "Done" (or "Scheduled" for a
     search that repeats), failed: "Failed", stopped: "Stopped". */
    const endState = (/** @type {SearchRec} */ S, /** @type {string | undefined} */ st) => {
      if (!S) return;
      S.state =
        st === "failed"
          ? "Failed"
          : st === "stopped"
            ? "Stopped"
            : S.hasF && S.f && S.f.rep && S.f.rep !== "once"
              ? "Scheduled"
              : "Done";
    };
    /* The run is kept on the search (run.kind "similar"): a page opened again reads the same run.
     available false: the route's own reason in the usual error line, and nothing else runs. */
    const simOf = (/** @type {App} */ K, /** @type {SearchRec} */ S) => {
      const it = itemOf(K, S);
      return it && it.sim && Array.isArray(it.sim.seeds) ? it.sim : null;
    };
    const SIM_MAX = 500,
      SIM_POLL = 1500,
      SIM_COUNTRIES = new Set([
        "belgium",
        "france",
        "netherlands",
        "luxembourg",
        "germany",
        "united kingdom",
        "spain",
        "italy",
        "switzerland",
        "ireland",
        "portugal",
        "poland"
      ]);
    const simHandle = (/** @type {unknown} */ u) =>
      (String(u || "").match(/linkedin\.com\/in\/([^/?#\s]+)/i) || [])[1] || null;
    /* the seeds the route takes: a person as { id } (with the person's own profile address when there is one), as the window sends them
     (screen.js spOut); a pasted address as { address }; a resume cannot start it. The id is the people search's own (svcId: the page's
     "pdl-" mark taken off), as a person read asks it: each connector knows only its own ids */
    const simSeeds = (/** @type {App} */ K, /** @type {SimWindow} */ sim) =>
      sim.seeds
        .map(z =>
          z && z.t === "li" && simHandle(z.url)
            ? { address: z.url }
            : z && z.t === "p"
              ? (p =>
                  p && p.id != null
                    ? { id: svcId(p), ...(simHandle(p.linkedin) ? { address: p.linkedin } : {}) }
                    : null)(K.P.find(p => p && p.id === z.id))
              : null
        )
        .filter(z => !!z)
        .slice(0, 5);
    /* the people the need already holds, by the people search's own ids: its own list, every search under it and this one. The run leaves
     them out, so it pays for none of them again. The route takes SIM_HELD ids; the service takes 1,000, and the connector sends the end
     of the run's list, so the most recently found go last: they are the ones the service leaves out, and the run's own check of who it
     has seen drops any older one that comes back */
    const SIM_HELD = 10000;
    const simExclude = (
      /** @type {SearchRec} */ S,
      /** @type {{ people?: Partial<Person>[] }[] | undefined} */ others,
      /** @type {Person[]} */ kept
    ) => {
      const at = (/** @type {Partial<Person>} */ p) => Date.parse(p.foundAt || "") || 0;
      /** @type {(p: Partial<Person>, j: number) => [number, number, string]} */
      const row = (p, j) => [at(p), j, svcId(p)];
      const ps = [kept, ...(others || []).map(T => T && T.people), S && S.people]
        .flatMap(l => (Array.isArray(l) ? l : []))
        .filter(p => p && p.pdl);
      const ids = ps
        .map(row)
        .sort((a, b) => a[0] - b[0] || a[1] - b[1])
        .map(x => x[2])
        .filter(Boolean);
      return [...new Set(ids)].slice(-SIM_HELD);
    };
    /* the searches of S's need besides S, each with every line it stored (the page shows its first 60), and the need's own list (the found
     people it shows) */
    const simHeld = (/** @type {App} */ K, /** @type {SearchRec} */ S) => {
      const X = data(K),
        n = needOfS(K, S),
        L = n ? model(K).L.filter(T => T && T !== S && needOfS(K, T) === n) : [];
      const lines = (/** @type {SearchRec} */ T) => {
        const it = T && T.at != null ? X.searches[T.at] : null;
        return { people: it && Array.isArray(it.pdlPeople) ? it.pdlPeople : [] };
      };
      return simExclude(S, [...L.flatMap(T => [lines(T), T]), lines(S)], n && O01NEEDPPL ? O01NEEDPPL.of(n).all : []);
    };
    O01SIM = {
      seeds: (/** @type {App} */ K, sim) => simSeeds(K, sim),
      exclude: (/** @type {SearchRec} */ S, others, kept) => simExclude(S, others, kept),
      held: (/** @type {App} */ K, /** @type {SearchRec} */ S) => simHeld(K, S),
      filter: sim => simFilter(sim),
      id: (/** @type {Person} */ p) => svcId(p)
    };
    /* S2: Location and Languages are the route's filter (a country by name, else a town); the four other parts are not taken by the route */
    const simFilter = (/** @type {SimWindow} */ sim) => {
      const P = sim.parts || {},
        on = (/** @type {string} */ k) => (P[k] && !P[k].off ? (P[k].inc || []).map(str).filter(Boolean) : []),
        loc = on("loc"),
        f = {};
      const c = loc.filter(v => SIM_COUNTRIES.has(v.toLowerCase())).map(v => v.toLowerCase()),
        t = loc
          .filter(v => !SIM_COUNTRIES.has(v.toLowerCase()))
          .map(v => v.split(",")[0].trim())
          .filter(Boolean);
      if (c.length) f.countries = c;
      if (t.length) f.towns = t;
      if (on("lang").length) f.languages = on("lang");
      return Object.keys(f).length ? f : null;
    };
    const simNeed = (/** @type {App} */ K, /** @type {SearchRec} */ S) => {
      const it = itemOf(K, S),
        n = needOfS(K, S),
        id = n?.id;
      return typeof id === "string" && /^[A-Za-z0-9][A-Za-z0-9._:-]{0,119}$/.test(id)
        ? id
        : "need-" + (it && it.need != null ? it.need : "none");
    };
    /** @param {string} [st] */
    function simEnd(/** @type {App} */ K, /** @type {number} */ i, /** @type {string | null} */ msg, st) {
      const S = model(K).L[i];
      if (!S) return;
      S.o01skGo = false;
      if (msg) S.pdlMiss = { t: "run", msg };
      else if (S.pdlMiss && S.pdlMiss.t === "run") S.pdlMiss = null;
      if (S.runP) S.runP.done = true;
      endState(S, st || (msg ? "failed" : "done"));
      put(K, S, ["pdlMiss", "state"]);
      if (R.run && R.run.s === i) {
        stopTimer();
        R.run = null;
      }
      if (document.querySelector("#view .scr.v-o01-searches")) again(K);
    }
    function askSim(/** @type {App} */ K, /** @type {number} */ i) {
      const S = model(K).L[i],
        sim = simOf(K, S);
      if (!sim) throw new Error("This search has no settings for a similar search");
      const seeds = simSeeds(K, sim);
      if (!seeds.length)
        return simEnd(
          K,
          i,
          `No profile of this search can start the similar search: it needs a ${APPSERVICE.searchName} address`
        );
      S.o01skGo = true;
      S.o01skStop = false;
      S.runP = { taken: 0, total: null, done: false, status: "running", src: "similar" };
      const flt = simFilter(sim);
      const held = simHeld(K, S);
      const body = {
        need: simNeed(K, S),
        seeds,
        depth: Math.max(1, Math.min(10, Number(sim.depth) || 4)),
        max: Math.max(1, Math.min(SIM_MAX, Number(sim.max) || Number(S.max) || 100)),
        ...(flt ? { filter: flt } : {}),
        ...(held.length ? { exclude: held } : {})
      };
      fetch("/api/v3/similar/run", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body)
      })
        .then(async r => {
          /** @type {RunAnswer | null} */
          let j = null;
          try {
            j = await r.json();
          } catch (e) {
            j = null;
          }
          return { ok: r.ok, st: r.status, j };
        })
        .then(({ ok, st, j }) => {
          if (!ok || !j)
            return simEnd(
              K,
              i,
              `The similar search did not run: ${String((j && j.error && typeof j.error === "object" && j.error.message) || `the server answered ${st}`).replace(/[.\s]+$/, "")}`
            );
          if (j.available === false)
            return simEnd(
              K,
              i,
              `The similar search did not run: ${String(j.reason || "it is not available on this server").replace(/[.\s]+$/, "")}`
            ); /* S5: never the people search */
          S.runId = j.runId;
          simRead(K, i, j.runId, 0);
        })
        .catch(() => simEnd(K, i, "The similar search did not run: the server could not be reached"));
    }
    /* S1, S4: read the run by its id, from place `from`, again while it runs; a run the server no longer knows says so */
    function simRead(
      /** @type {App} */ K,
      /** @type {number} */ i,
      /** @type {string | undefined} */ id,
      /** @type {number} */ from
    ) {
      const S = model(K).L[i];
      if (!S || S.o01skStop) return;
      fetch(`/api/v3/similar/run/${encodeURIComponent(String(id))}?from=${from}&count=1000`)
        .then(r => (r.status === 404 ? { gone: true } : r.ok ? r.json() : null))
        .catch(() => null)
        .then((/** @type {RunAnswer | null} */ j) => {
          if (!j) return simEnd(K, i, "The similar search could not be read: the server did not answer");
          if (j.gone)
            return simEnd(K, i, "This similar search is no longer known on the server: Run now to start it again");
          const ps = Array.isArray(j.people) ? j.people : [],
            kept = Number.isFinite(Number((j.progress || {}).kept))
              ? Number((j.progress || {}).kept)
              : from + ps.length;
          S.runId = id;
          S.runP = {
            taken: kept,
            total: j.status === "running" ? null : Number.isFinite(Number(j.total)) ? Number(j.total) : kept,
            found: null,
            max: Number(S.max) || null,
            done: j.status !== "running",
            status: j.status,
            src: "similar"
          };
          addRunPeople(K, i, ps, false, id);
          if (S.run) S.run.kind = "similar";
          put(K, S, ["run"]);
          if (R.run && R.run.s === i) {
            stopTimer();
            R.run = null;
          }
          if (document.querySelector("#view .scr.v-o01-searches")) again(K);
          if (j.status === "running") return setTimeout(() => simRead(K, i, id, from + ps.length), SIM_POLL);
          if (j.status === "failed")
            return simEnd(
              K,
              i,
              `The similar search stopped: ${String(j.error || "the server gave no reason").replace(/[.\s]+$/, "")}`
            );
          simEnd(K, i, null, "done");
        });
    }
    /**
     * @param {App} K
     * @param {number} i
     * @param {boolean} [more]
     * @param {string} [key]
     */
    function askPDL(K, i, more, key) {
      const M = model(K),
        S = M.L[i];
      if ((noPDL() && !window.__appPdlAsk) || !R.run || R.run.s !== i)
        return; /* __appPdlAsk: a check that answers the route inside the page */
      if (!more && simOf(K, S))
        return askSim(K, i); /* similar-wire S1, S5: a Find similar search runs the similar search only */
      /* a run that did not run (refused, no answer in time, no credits) or found nobody: its click key is spent, so a draw of the page
       never sends it again by itself (the open of a search asks with a kept key only while no answer came); Run now asks afresh */
      const miss = (/** @type {SearchMiss} */ m) => {
        S.pdlMiss = m;
        S.runKey = "";
        if (m.t === "none" || (S.mine && !(S.people || []).length)) {
          S.people = [];
          S.found = 0;
          S.pool = 0;
          if (R.run && R.run.s === i) R.run.tot = 1;
        } else if (R.run && R.run.s === i) {
          stopTimer();
          R.run = null;
        } /* F3: the list stays, so the run's read-out ends now (it would count through every row held) */
        endState(S, m.t === "none" ? "done" : "failed");
        put(K, S, ["pdlMiss", "state", "runKey"]);
        if (document.querySelector("#view .scr.v-o01-searches")) again(K);
      };
      /* Each answer's people join the list (none twice); the run is kept with the search (it.run). */
      const mx = more
        ? Math.min(O01RUNMAX, (Number((S.runP || {}).taken) || S.people.length) + 100)
        : Math.max(
            1,
            Math.min(O01RUNMAX, Number(S.max) || RUN_MAX)
          ); /* renidly-full G4: the limit of screen-search-read.js (the server's RUN_MAX_LIMIT) */
      if (more) {
        S.max = mx;
        put(K, S, ["max"]);
      }
      R.run.wait = true;
      if (!more) {
        S.runP = { taken: 0, total: null, done: false };
        S.lz = null;
      }
      S.runLine = more ? S.runLine : "";
      S.runLost = false;
      /* search-keep K6: one run of a search at a time (a click while it starts or runs starts nothing; the click key makes the server start one) */
      S.o01skGo = true;
      const ckey =
        key ||
        (!more && S.runKey) ||
        "k" +
          Date.now().toString(36) +
          Math.random().toString(36).slice(2, 10); /* a press with no answer yet keeps its key */
      /* the click key is kept with the search before the server is asked: a page opened again before the answer asks with the same key and gets the same run */
      if (!more) {
        S.runKey = ckey;
        put(K, S, ["runKey"]);
      }
      /* K4: a new run clears the earlier reading round's counter; K1: the run before it stays readable after a reload (prev) */
      if (!more) {
        RD.delete(S);
        if (S.runId) S.runPrev = [...new Set([...(S.runPrev || []), S.runId])].slice(-20);
      }
      /* K2: sent as already held: the people THIS search holds (it was every paid-search person of the page, PDL). A full record is never
       paid twice by the server's store (people-run.ts STORE_PREFIX), not by this list; it only keeps the run from taking them again. */
      const exclude = [
        ...new Set(
          (S.people || [])
            .filter(p => p && p.pdl)
            .map(svcId)
            .filter(Boolean)
        )
      ].slice(-1000);
      /* the request in flight, the ask waiting to be made, the deadline */
      /** @type {AbortController | null} */
      let cur = null;
      /** @type {ReturnType<typeof setTimeout> | undefined} */
      let wait;
      /** @type {ReturnType<typeof setTimeout> | undefined} */
      let end;
      /* the id of this run, once an answer named it; stopped before that: the start's answer is still read, for the id to stop */
      let rid = more ? S.runId : undefined;
      let cut = false;
      const live = () => S.o01skTok === tok;
      const later = (
        /** @type {(id: string | null | undefined) => void} */ f,
        /** @type {string | null | undefined} */ id,
        /** @type {number} */ ms
      ) => {
        wait = setTimeout(() => {
          wait = undefined;
          if (live()) f(id);
        }, ms);
      };
      const gone = () => {
        S.o01skGo = false;
        S.runLost = true;
        if (R.run && R.run.s === i) {
          stopTimer();
          R.run = null;
        }
        S.pdlMiss = { t: "still" };
        put(K, S, ["pdlMiss"]);
        if (document.querySelector("#view .scr.v-o01-searches")) again(K);
      };
      /* RUN_FOLLOW_MS more, from the click and from each valid answer; run out while the run goes on: the request in flight is cut, the ask
       waiting is dropped, and nothing more is asked */
      const fresh = () => {
        clearTimeout(end);
        end = setTimeout(() => {
          if (!live() || !S.o01skGo) return;
          S.o01skTok = null;
          clearTimeout(wait);
          if (cur) cur.abort();
          gone();
        }, RUN_FOLLOW_MS);
      };
      const unsure = (/** @type {string | null | undefined} */ runId) =>
        later(runId ? follow : step, runId, RUN_POLL_MS);
      const follow = (/** @type {string | null | undefined} */ runId) => {
        const ac = (cur = new AbortController()),
          to = setTimeout(() => ac.abort(), PDL_MS);
        fetch(
          `/api/v3/people-search/run/${encodeURIComponent(String(runId))}?from=${Number((S.runP || {}).taken) || 0}`,
          {
            signal: ac.signal
          }
        )
          .then(r => (r.ok ? r.json() : null))
          .catch(() => null)
          .then((/** @type {RunAnswer | null} */ j) => {
            clearTimeout(to);
            if (!live()) return;
            if (!valid(j) || !j.progress || (j.status === "running" && j.at === S.runAt))
              return unsure(runId); /* not written again yet */
            fresh();
            answer(j, runId);
          });
      };
      const step = (/** @type {string | null | undefined} */ runId) => {
        const ac = (cur = new AbortController()),
          to = setTimeout(() => ac.abort(), PDL_MS);
        fetch("/api/v3/people-search/run", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(
            runId
              ? { runId }
              : more
                ? { runId: S.runId, max: mx }
                : { criteria: pdlBody(S).criteria, exclude, max: mx, key: ckey }
          ),
          signal: ac.signal
        })
          .then(async r => {
            /** @type {RunAnswer | null} */
            let j = null;
            try {
              j = await r.json();
            } catch (e) {
              j = null;
            }
            return { ok: r.status === 200, st: r.status, j };
          })
          .then(({ ok, st, j }) => {
            clearTimeout(to);
            if (cut && !rid) tellStop(j?.runId);
            if (!live() || (cut && !(ok && valid(j)))) return;
            if (st === 409 || st >= 500 || (ok && !valid(j)))
              return unsure(runId || (more ? S.runId : null)); /* the run may be read at the server */
            if (!ok) {
              S.o01skGo = false;
              R.run && (R.run.wait = false);
              return miss({
                t: "error",
                msg: String(
                  (j && j.error && typeof j.error === "object" && j.error.message) || `the server answered ${st}`
                )
                  .replace(/[.\s]+$/, "")
                  .slice(0, 300)
              });
            }
            fresh();
            if (j) answer(j, runId);
          })
          .catch(() => {
            clearTimeout(to);
            if (!live() || cut) return;
            unsure(runId || (more ? S.runId : null));
          });
      }; /* no answer: a lost connection or none in time */
      const stopped = () => S.o01skStop === true;
      const answer = (/** @type {RunAnswer} */ j0, /** @type {string | null | undefined} */ runId) => {
        const j = j0.progress
          ? { ...j0, progress: j0.progress }
          : {
              ...j0,
              status: "done",
              progress: {
                taken: (j0.people || []).length,
                total: Number.isFinite(Number(j0.total)) ? Number(j0.total) : (j0.people || []).length,
                done: true,
                pages: 1
              }
            }; /* an answer with no progress (one page): the run is done */
        rid = S.runId = j.runId || S.runId;
        S.runKey = "";
        S.runAt = j.at;
        S.runP = { ...j.progress, status: S.o01skStop === true ? "stopped" : j.status, ...rnRun(j) };
        if (j.line) S.runLine = j.line;
        if (j.keywordsCut && typeof j.keywordsCut === "object") {
          S.kwCut = {
            groups: Number(j.keywordsCut.groups) || 0,
            words: Number(j.keywordsCut.words) || 0,
            long: Number(j.keywordsCut.long) || 0
          };
          put(K, S, ["kwCut"]);
        } /* change 2: what the limits left out */
        addRunPeople(
          K,
          i,
          j.people || [],
          false,
          j.runId || runId || S.runId
        ); /* K1: a new run adds to what the search holds; it never replaces it */
        /* one counter while a run is going: the people of each page are listed at once and the run's own line counts; the old
             row-by-row read-out ("N of M read", grey rows, the chat's "Reading N of M profiles") ends with the first page */
        if (R.run && R.run.s === i && !TIMER)
          R.run =
            null; /* the read-out goes on through the rows that arrived (the run line: search, read, score) and ends by itself; F4: only this search's */
        if (document.querySelector("#view .scr.v-o01-searches"))
          again(K); /* the page's people and the run's line, at once */
        if (S.o01skStop === true) {
          S.o01skGo = false;
          S.runP.done = true;
          if (S.run) {
            S.run.status = "stopped";
            S.run.running = false;
          }
          endState(S, "stopped");
          S.readAt = 0;
          put(K, S, ["run", "state", "readAt"]);
          if (R.run && R.run.s === i) {
            stopTimer();
            R.run = null;
          } /* F4: only this search's timer */
          if (document.querySelector("#view .scr.v-o01-searches")) again(K);
          return;
        } /* stopped meanwhile: the page that arrived stays */
        put(K, S, ["run", "runKey"]);
        if (j.error) {
          S.o01skGo = false;
          R.run && (R.run.wait = false);
          return miss(
            j.outOfCredits
              ? { t: "credits", ...(j.source === "renidly" ? { v: "renidly" } : {}) }
              : { t: "run", msg: String(j.error) }
          );
        }
        if (!j.progress.done && j.status === "running" && !stopped())
          return j.waiting ? later(step, j.runId, waitOf(j)) : step(j.runId);
        if (R.run && R.run.s === i) R.run.wait = false;
        S.o01skGo = false;
        {
          const z = zeroOf(S.runP);
          if (z) {
            S.pdlMiss = z;
            endState(S, "done");
            put(K, S, ["pdlMiss", "found", "last", "state"]);
            if (R.run && R.run.s === i) {
              stopTimer();
              R.run = null;
            } /* F4: only this search's timer */
            if (document.querySelector("#view .scr.v-o01-searches")) again(K);
            return;
          }
        } /* K5: nobody new; the list stays */
        if (!S.people.length) return miss({ t: "none" });
        S.pdlMiss = null;
        endState(S, "done");
        put(K, S, ["pdlMiss", "found", "last", "state"]);
        if (R.run && R.run.s === i && !TIMER)
          R.run = null; /* the run is done: its read-out reads the listed rows to the end, then marks the new people */
        if (document.querySelector("#view .scr.v-o01-searches")) again(K);
      };
      /** @type {RunToken} */
      const tok = {};
      R.runTok = tok;
      S.o01skTok = tok;
      S.o01skStop = false;
      R.runGo = true;
      S.o01skCancel = () => {
        cut = true;
        clearTimeout(wait);
        clearTimeout(end);
        if (rid && live()) S.o01skTok = null;
        if (rid && cur) cur.abort();
      }; /* Stop: no ask is made after it */
      fresh();
      step(null);
    }
    /* go on with a run kept on the server (after a reload): the same loop as a first run, from its id */
    function askMore(/** @type {App} */ K, /** @type {number} */ i, /** @type {string | undefined} */ runId) {
      const M = model(K),
        S = M.L[i];
      if (!S) return;
      fetch("/api/v3/people-search/run", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ runId })
      })
        .then(r => (r.ok ? r.json() : null))
        .then((/** @type {RunAnswer | null} */ j) => {
          if (!j) return;
          S.runAt = j.at;
          S.runP = { ...j.progress, status: j.status, ...rnRun(j) };
          addRunPeople(K, i, j.people || [], false, j.runId || runId);
          if (j.status !== "running" || j.progress?.done) endState(S, j.status === "running" ? "done" : j.status);
          put(K, S, ["run", "state"]);
          if (document.querySelector("#view .scr.v-o01-searches")) again(K);
          if (j.progress && !j.progress.done && j.status === "running" && R.runGo !== false)
            return j.waiting
              ? setTimeout(() => {
                  if (R.runGo !== false) askMore(K, i, runId);
                }, waitOf(j))
              : askMore(K, i, runId);
        })
        .catch(() => {});
    }
    /* Stop: the run's next ask is never made (its retry dropped, its answers no longer read, its press's key let go: no draw or reload asks
     it again), the server is told, the people that arrived stay */
    function runStop(/** @type {App} */ K, /** @type {SearchRec} */ S) {
      R.runGo = false;
      S.o01skStop = true;
      if (S.o01skCancel) S.o01skCancel();
      S.runKey = "";
      tellStop(S.runId);
      S.o01skGo = false;
      S.runP = { ...(S.runP || {}), status: "stopped", done: true };
      if (S.run) {
        S.run.status = "stopped";
        S.run.running = false;
      }
      endState(S, "stopped");
      S.readAt = 0;
      put(K, S, ["run", "readAt", "state", "runKey"]);
      stopTimer();
      if (R.run && R.run.s === R.sel) R.run = null;
    }
    /* search-all: one page of a run joins the list of search i (the first page replaces the empty list); none twice; the run is marked running */
    function addRunPeople(
      /** @type {App} */ K,
      /** @type {number} */ i,
      /** @type {ServicePerson[]} */ ps,
      /** @type {boolean} */ first,
      /** @type {string | undefined} */ rid
    ) {
      const M = model(K),
        S = M.L[i];
      if (!S) return;
      const have = new Set(first ? [] : S.people.map(svcId)),
        add = ps
          .filter(x => x && typeof x === "object" && !have.has(str(x.id)))
          .map((x, k) => rnHead(x, keepPriv(x, pdlPerson(x, PDL.length + k))));
      if (typeof rid === "string" && rid)
        add.forEach(p => {
          if (p && p.vendor === "renidly" && !p.runId) p.runId = rid;
        });
      decideAll(K, add);
      PDL.push(...add);
      S.people = first ? add : [...S.people, ...add];
      S.found = S.people.length;
      S.fresh = 0;
      const rp = S.runP;
      if (!rp) throw new Error("The run has no progress yet");
      S.pool = rp.total || S.found;
      S.pdl = { n: S.found, total: rp.total || S.found };
      S.run = {
        id: S.runId,
        status: rp.status,
        taken: rp.taken,
        total: rp.total,
        found: rp.found,
        max: rp.max,
        running: rp.status === "running",
        line: S.runLine || "",
        ...(rp.src ? { src: rp.src, filtered: Number(rp.filtered) || 0, ns: rp.ns || [], lb: rp.lb || [] } : {}),
        ...(S.runPrev && S.runPrev.length ? { prev: S.runPrev.slice() } : {})
      };
      S.isNew = () => false;
      S.foundAt = () => S.last;
      S.last = clock();
      if (R.run && R.run.s === i) R.run.tot = Math.max(1, S.people.length);
      runToNeed(K, i, ps);
    }
    /* renidly-run: what a run answer adds to the run's progress: its source, the rows the connector's checks left out (progress.filtered), by
     check (progress.leftOutBy, lbOf) and the fields not searched with the server's reason, kept small ({ label, reason }). Every connector
     that answers its checks or its fields not searched (people-run.ts), renidly always; none of them: nothing (the screens as before) */
    /** @param {RunAnswer | null | undefined} j @returns {RunProgress} */
    const rnRun = j =>
      j &&
      (Number.isFinite(Number((j.progress || {}).filtered)) ||
        Array.isArray((j.progress || {}).leftOutBy) ||
        Array.isArray(j.notSearched))
        ? {
            src: str(j.source) || "search",
            filtered: Number.isFinite(Number((j.progress || {}).filtered)) ? Number((j.progress || {}).filtered) : 0,
            ...rnCounts(j.progress || {}),
            lb: lbOf((j.progress || {}).leftOutBy),
            ns: (Array.isArray(j.notSearched) ? j.notSearched : [])
              .filter(x => x && str(x.reason))
              .slice(0, 30)
              .map(x => ({
                label:
                  str(x.label || x.id) +
                  (Array.isArray(x.values) && x.values.length
                    ? ` (${x.values.map(str).filter(Boolean).slice(0, 8).join(", ")})`
                    : ""),
                reason: str(x.reason).slice(0, 300),
                ...(x.approximate === true ? { approx: true } : {})
              }))
          }
        : {};
    /* the people each check of the connector left out (progress.leftOutBy: { label, notMet, notShown }), kept small; lbText: in words */
    const lbOf = (/** @type {LeftOut[] | undefined} */ v) =>
      (Array.isArray(v) ? v : [])
        .filter(x => x && str(x.label))
        .slice(0, 30)
        .map(x => ({ label: str(x.label).slice(0, 300), notMet: +x.notMet || 0, notShown: +x.notShown || 0 }));
    const lbText = (/** @type {LeftOut} */ x) =>
      `${x.label} (${nf(x.notMet)} not met${x.notShown ? `, ${nf(x.notShown)} not shown on the profile` : ""})`;
    /* search-keep K3: the counts a renidly run answers (people-run.ts progressOf): lines read, people already in this search, left out by rule, the budget */
    const rnCounts = (/** @type {RunAnswerProgress} */ q) => ({
      read: Number(q.read) || 0,
      excluded: Number(q.excluded) || 0,
      fk: Number((q.filteredBy || {}).keywords) || 0,
      fl: Number((q.filteredBy || {}).languages) || 0,
      fw: Number((q.filteredBy || {}).words) || 0,
      budgetStop: q.budgetStop === true,
      calls: Number(q.calls) || 0,
      budget: Number(q.budget) || 0
    });
    const nmWhy = (/** @type {{ rule?: string, language?: string, words?: string[] } | null | undefined} */ x) =>
      !x
        ? ""
        : x.rule === "languages"
          ? `does not speak ${str(x.language)}`
          : x.rule === "keywords"
            ? `none of: ${(Array.isArray(x.words) ? x.words : []).map(str).filter(Boolean).join(", ")}`
            : "";
    const nm = (/** @type {Person} */ p) => !!(p && Array.isArray(p.nomatch) && p.nomatch.length);
    /* renidly-run A4: a lite row of renidly holds a headline and no title or company: the headline stands where they stood (list line, table
     cell, panel head) until the full record replaces the person */
    const rnHead = (/** @type {ServicePerson} */ x, /** @type {Person} */ p) => {
      if (!p) return p;
      const raw = !!x && x.source === "renidly";
      if (raw && !p.vendor) p.vendor = "renidly"; /* renidly-info's pdlPerson sets it too: the same value */
      if (p.vendor === "renidly" && (p.lite || (raw && x.lite === true))) {
        const h = str(x && x.headline) || str(p.headline);
        if (h) {
          p.headline = h;
          p.current = h;
        }
      }
      return p;
    };
    /* renidly-run A3: renidly gives no total before the end. While reading: "Reading people: N so far" (a bar with no end); once done: "N people
     read" in the same place, then the rows the keywords and languages left out and one line per reason the server gave for a field not searched */
    const runLine = (/** @type {App} */ K, /** @type {SearchRec} */ S) => {
      const p = S && S.runP;
      if (!p || p.done || p.status !== "running") return "";
      if (rnOf(S) && p.total == null)
        return `<span class="o01sr-runl o01sr-rnl" data-run-line><span>Reading people: <b class="num o01sr-rnn" data-rn-n>${Number(p.taken || 0).toLocaleString("en-US")}</b> so far</span><i class="o01sr-runb o01sr-rnb"><u></u></i><button class="btn xs" data-run-stop>${K.ic("square")}Stop</button></span>`;
      const n = (/** @type {unknown} */ v) => Number(v || 0).toLocaleString("en-US"),
        pc = p.total ? Math.min(100, Math.round((Number(p.taken) / p.total) * 100)) : 0;
      return `<span class="o01sr-runl" data-run-line><span>Reading people: ${n(p.taken)}${p.total != null ? ` of ${n(p.total)}` : ""}</span><i class="o01sr-runb"><u style="width:${pc}%"></u></i><button class="btn xs" data-run-stop>${K.ic("square")}Stop</button></span>`;
    };
    /* each new line enters once (o01in through .o01sr-rnin): the class is drawn only in the first 300 ms of a line (a screen drawn twice in a row keeps
     it), so a later redraw of the same line does not play it again */
    const rnIn = (/** @type {string} */ k) => {
      const Z = R.rnSeen || (R.rnSeen = new Map()),
        t = Z.get(k),
        now = Date.now();
      if (t == null) Z.set(k, now);
      return t == null || now - t < 300 ? " o01sr-rnin" : "";
    };
    const rnDone = (/** @type {App} */ K, /** @type {SearchRec} */ S, /** @type {boolean} */ running) => {
      const p = S && S.runP;
      if (running || !p || !p.done || !rnOf(S) || !(p.src || (S.run && S.run.src))) return "";
      const t = Number(p.taken || 0);
      if (!t) return "";
      return `<span class="o01sr-runl o01sr-rnl done${rnIn("d|" + S.at + "|" + t)}" data-run-done><span><b class="num">${t.toLocaleString("en-US")}</b> ${t === 1 ? "person" : "people"} read</span></span>`;
    };
    /* Its lines:
     lines read; new people kept; already in this search; left out by the filter, by rule; the call budget; the words and fields not searched
     with why. The page keeps it in the markup, hidden, so nothing of it stands on the page until it is opened. */
    const rnNotes = (/** @type {App} */ K, /** @type {SearchRec} */ S) => {
      const p = S && S.runP;
      if (!p || !p.src) return "";
      const f = Number(p.filtered) || 0,
        by = new Map(),
        lb = Array.isArray(p.lb) ? p.lb : [];
      (Array.isArray(p.ns) ? p.ns : []).forEach(x => {
        if (!x || !x.reason) return;
        const k = (x.approx ? "~" : "") + x.reason;
        if (!by.has(k)) by.set(k, []);
        by.get(k).push(x.label);
      });
      const byRule = (Number(p.fk) || 0) + (Number(p.fl) || 0) + (Number(p.fw) || 0) === f && f > 0,
        pl = (/** @type {unknown} */ n, /** @type {string} */ a, /** @type {string} */ b2) =>
          `${nf(n)} ${Number(n) === 1 ? a : b2}`;
      /**
       * @param {string} k
       * @param {string} ic
       * @param {string} t
       * @param {string} [cls]
       */
      const L = (k, ic, t, cls) =>
        `<p class="o01sk-pl${cls || ""}" data-o01sk-l="${k}">${K.ic(ic)}<span>${t}</span></p>`;
      const done =
        p.done &&
        Number.isFinite(Number(p.read)) &&
        (Number(p.read) ||
          Number(p.excluded) ||
          Number(p.calls)); /* the counts of K3 are known (a run of before K3 has none) */
      const ls = [
        p.done && Number(p.read) ? L("read", "database", `${pl(p.read, "line", "lines")} read`) : "",
        p.done
          ? L("kept", "circle-check", `${nf(p.taken)} new ${Number(p.taken) === 1 ? "person" : "people"} kept`)
          : "",
        done ? L("held", "users", `${nf(p.excluded)} already in this search`) : "",
        f > 0
          ? `<p class="o01sk-pl o01sr-rnx${rnIn("f|" + S.at + "|" + f)}" data-rn-filtered data-o01sk-l="filtered">${K.ic("filter")}<span>${byRule ? `${nf(f)} left out by the filter (${nf(p.fk)} keywords, ${nf(p.fl)} languages${Number(p.fw) ? `, ${nf(p.fw)} left-out words` : ""})` : lb.length ? `At least ${nf(f)} left out by your filters (a person who missed two counts on both lines below)` : `${nf(f)} left out by your filters`}</span></p>`
          : "",
        ...lb.map(
          x =>
            `<p class="o01sk-pl o01sr-rnx" data-rn-leftout data-o01sk-l="leftout">${K.ic("filter")}<span>${K.esc(lbText(x))}</span></p>`
        ),
        done && p.budgetStop
          ? L(
              "budget",
              "circle-alert",
              `The run stopped on its call budget (${nf(p.calls)} of ${nf(p.budget || p.calls)} calls): loosen the keywords or languages, or raise 'Take at most' to allow more calls.`
            )
          : "",
        ...[...by].map(
          ([rs, ls2]) =>
            `<p class="o01sk-pl o01sr-rnx${rnIn("n|" + S.at + "|" + rs)}" data-rn-ns data-o01sk-l="ns">${K.ic("info")}<span>${rs[0] === "~" ? "Asked loosely" : "Not searched"}: ${K.esc(ls2.filter(Boolean).join(", "))}. Why: ${K.esc(rs.replace(/^~/, ""))}</span></p>`
        )
      ].filter(Boolean);
      return ls.join("");
    };
    /* the run's "why so few, why nobody", for the headless checks (public/app/ui/search-place.test.mjs): run(answer) what a run answer adds to
     the run's progress, zero(progress) a run that kept nobody, text(miss) its sentence, notes(K, S) the lines of Details, strip(K, X, S) its
     counters, words(notSearched, loose) and used(K, S) the lines of one page's answer, page(S, answer, people) what it keeps of its checks */
    O01RUNWHY = {
      run: j => rnRun(j),
      zero: p => zeroOf(p),
      text: m => missText(m),
      notes: (/** @type {App} */ K, /** @type {SearchRec} */ S) => rnNotes(K, S),
      used: (/** @type {App} */ K, /** @type {SearchRec} */ S) => notUsed(K, S),
      words: (list, loose) => nsWords(list, loose),
      strip: (/** @type {App} */ K, /** @type {Needs} */ X, /** @type {SearchRec} */ S) => stripOf(K, X, S, false),
      page: (/** @type {SearchRec} */ S, j, n) => pageWhy(S, j, n)
    };
    /* the panel: the run's lines, the limits' words (change 2's sentence) and the reading's failures; hidden unless opened */
    const panelOf = (/** @type {App} */ K, /** @type {SearchRec} */ S) => {
      const c = S && S.kwCut,
        cut =
          c && (c.groups || c.words || c.long)
            ? `<p class="o01sk-pl" data-kw-cut data-o01sk-l="cut">${K.ic("info")}<span>${cutText(c)}</span></p>`
            : "";
      const body = rnNotes(K, S) + cut;
      if (!body) return "";
      return `<div class="o01sk-panel" data-o01sk-panel data-o01sk-counts role="dialog" aria-label="What this run did"${R.o01skPanel ? "" : " hidden"}>${body}</div>`;
    };
    /* D2: the strip under the bar: small counters (icon, number, short label), "Details", and "Assessment criteria" at its right end */
    const stripOf = (
      /** @type {App} */ K,
      /** @type {Needs} */ X,
      /** @type {SearchRec} */ S,
      /** @type {boolean} */ running
    ) => {
      const p = S && S.runP,
        rn = !!(p && p.src && p.done && !running),
        c = S && S.kwCut,
        cw = c ? (+c.words || 0) + (+c.long || 0) : 0;
      const C = (
          /** @type {string} */ k,
          /** @type {string} */ ic,
          /** @type {string} */ t,
          /** @type {string} */ tip
        ) =>
          `<button type="button" class="o01sk-c" data-o01sk-c="${k}"${R.o01skPanel ? "" : ` data-tip="${K.esc(tip || "What this run did")}"`}>${K.ic(ic)}<span>${t}</span></button>`,
        out = [];
      if (O01SO)
        out.push(
          ...O01SO.strip(K, S)
        ); /* own-match r2 (R1): a CRM search of a need starts its strip with Best matches | Words, Only with a CV, Ranked from */
      if (rn) {
        if (Number(p.read)) out.push(C("read", "database", `${nf(p.read)} read`, "Lines read from the people search"));
        out.push(C("kept", "circle-check", `${nf(p.taken)} kept`, "New people kept by this run"));
        if (Number(p.excluded))
          out.push(C("held", "users", `${nf(p.excluded)} already here`, "Already in this search"));
        if (Number(p.filtered))
          out.push(
            C(
              "filtered",
              "filter",
              `${nf(p.filtered)} filtered`,
              (p.lb || []).length ? "Left out by your filters: Details says by which" : "Left out by your filters"
            )
          );
        if (cw)
          out.push(
            C("words", "search-x", `${nf(cw)} words not searched`, "Left out by the limits of the people search")
          );
      }
      const st = S && RD.get(S);
      if (st && !st.wait && !st.end) {
        const n = st.all.filter(q => !q.lite).length,
          M = st.all.length;
        out.push(
          `<span class="o01sk-c o01sk-rd" data-o01sk-c="reading" data-o01sk-reading data-rd-line>${K.ic("rotate-cw")}<span>Reading profiles <b class="num" data-rd-n>${nf(n)}</b> of <b class="num" data-rd-m>${nf(M)}</b></span><i class="o01sk-rbar"><u style="width:${M ? Math.round((n / M) * 100) : 0}%"></u></i>${st.stop ? "" : `<button class="btn xs" data-rd-stop>${K.ic("square")}Stop</button>`}</span>`
        );
      } else if (st && st.end) {
        const left = st.all.filter(q => q.lite && !st.fail.has(q)).length,
          k = st.fail.size;
        if (st.out)
          out.push(
            `<span class="o01sk-c" data-o01sk-c="nocredit" data-rd-end data-rd-out data-tip="${K.esc(NOCREDIT_RN)}">${K.ic("circle-alert")}<span>No credits left</span></span>`
          );
        else if (st.stop && left)
          out.push(
            `<span class="o01sk-c" data-o01sk-c="short" data-rd-end data-rd-stopped>${K.ic("circle-dashed")}<span>${nf(left)} not read</span><button class="btn xs" data-rd-rest>${K.ic("play")}Read them</button></span>`
          );
        else if (k)
          out.push(
            `<span class="o01sk-c" data-o01sk-c="failed" data-rd-end data-rd-failed>${K.ic("circle-alert")}<span>${nf(k)} could not be read</span><button class="btn xs" data-rd-again>${K.ic("rotate-cw")}Try again</button></span>`
          );
      }
      const link =
        X.critOK() && !running
          ? `<button class="lnk o01sk-crit" data-sr-setcrit data-crit-open-scored>${K.ic("scale")}Assessment criteria</button>`
          : "";
      const panel =
        rn || cw || (c && c.groups)
          ? panelOf(K, S)
          : ""; /* the limits' words have their line in the panel on every vendor */
      if (!out.length && !link) return "";
      return `<div class="o01sk-strip" data-o01sk-strip>${out.join("")}${panel ? `<button type="button" class="lnk o01sk-det" data-o01sk-details>Details</button>` : ""}<span class="sp"></span>${link}${panel}</div>`;
    };

    /* A 200 answer of people-search shown on search i. Also O01PDL.apply(answer) for the headless checks (no call is made by it). */
    /* one page's own checks (filtered, leftOutBy, notSearched) are kept as a run's are, a page with nobody included: it says why. true when
     the answer carried them */
    function pageWhy(
      /** @type {SearchRec} */ S,
      /** @type {RunAnswer | null | undefined} */ j,
      /** @type {number} */ n
    ) {
      const why = j
        ? rnRun({
            source: j.source,
            progress: { filtered: j.filtered, leftOutBy: j.leftOutBy },
            notSearched: j.notSearched
          })
        : {};
      if (!why.src) return false;
      S.runP = { taken: n, total: n, done: true, status: "done", ...why };
      if (!n) S.pdlMiss = zeroOf(S.runP);
      return true;
    }
    function applyPDL(/** @type {App} */ K, /** @type {number} */ i, /** @type {RunAnswer} */ j) {
      const M = model(K),
        S = M.L[i],
        ps =
          j && Array.isArray(j.people)
            ? j.people.filter(x => x && typeof x === "object")
            : []; /* search-all: no cap of 5 */
      if (S && pageWhy(S, j, ps.length) && !ps.length) {
        put(K, S, ["pdlMiss"]);
        if (document.querySelector("#view .scr.v-o01-searches")) again(K);
      }
      if (!S || !ps.length) return false;
      {
        const list = ps.map((x, k) => rnHead(x, keepPriv(x, pdlPerson(x, k))));
        decideAll(K, list);
        PDL.push(...list);
        const tot = Number.isFinite(Number(j.total)) && Number(j.total) >= list.length ? Number(j.total) : list.length;
        Object.assign(S, {
          people: list,
          found: list.length,
          fresh: 0,
          pool: tot,
          last: clock(),
          pdl: { n: list.length, total: tot },
          pdlMiss: null
        });
        put(K, S, ["pdlMiss"]); /* F7: a run with people removes the line */
        S.notSearched = nsWords(j.notSearched, false);
        S.loose = nsWords(j.notSearched, true);
        S.wd = { runs: [], by: {} };
        S.wdOK = j.widenSupported === true;
        S.vend = str(j.source) || null;
        S.pdlRawKey = null;
        savePdl(K, S);
        put(K, S, [
          "pdl",
          "last",
          "notSearched",
          "loose",
          "wd",
          "wdOK",
          "vend"
        ]); /* kept with the search in the state store; nothing goes to data.js */
        S.isNew = () => false;
        S.foundAt = () => S.last;
        stopTimer();
        R.run = null;
        K.toast(
          `${O01SNAME ? O01SNAME(S) : S.name}: ${list.length} real profiles from ${rnOf(S) ? RNFULL : APPSERVICE.search}`
        );
        if (document.querySelector("#view .scr.v-o01-searches")) again(K);
      }
      return true;
    }
    /* body(crit): the people-search body these criteria give (no call; for the checks). "up to N years" has no minimum: yearsMin null. */
    O01PDL = {
      apply: (/** @type {RunAnswer} */ j) => R.sel != null && applyPDL(APP, R.sel, j),
      people: () => PDL.slice(),
      person: x => pdlPerson(x, 0),
      body: (crit, kg, at, needPlace) =>
        pdlBody({
          crit: Array.isArray(crit) ? crit : [],
          kg: Array.isArray(kg) ? kg : null,
          ...(Number.isInteger(at) ? { at } : {}),
          ...(typeof needPlace === "string" ? { needPlace } : {})
        }),
      bodyOf: (/** @type {SearchRec} */ S) => pdlBody(S) /* what a run of search S sends (headless checks) */,
      selBody: () => (R.sel != null && SS && SS.L[R.sel] ? pdlBody(SS.L[R.sel]) : null)
    };

    /*
     One click runs ONE request (people-search with widen and exclude, size 5); nothing runs without a click. The answer joins the one list
     of the search, without doubles (same service id, or same profile link). S.wd = { acts, runs: [{ kind, value, label, found, fresh, at }],
     by: { <person id>: [labels] } } is kept in the search's own document and, small, in its item of the shared document. */
    /** @type {{ [kind: string]: string[] }} */
    const WK = {
      company: ["building-2", "Company", "Companies"],
      school: ["graduation-cap", "School", "Schools"],
      industry: ["factory", "Industry", "Industries"],
      place: ["map-pin", "Place", "Places"],
      title: ["briefcase", "Job title", "Job titles"],
      similar: ["users-round", "Similar", "Similar"]
    };
    const svcId = (/** @type {Partial<Person>} */ p) => str(p && p.id).replace(/^pdl-/, "");
    const liKey = (/** @type {Partial<Person>} */ p) =>
      str(p && p.linkedin)
        .toLowerCase()
        .replace(/^https?:\/\//, "")
        .replace(/^www\./, "")
        .replace(/\/+$/, "");
    const cap = (/** @type {unknown} */ raw) => {
      const v = str(raw);
      return v ? v[0].toUpperCase() + v.slice(1) : "";
    };
    const shortName = (/** @type {Partial<Person>} */ p) => {
      const w = str(p && (p.name || p.short))
        .split(/\s+/)
        .filter(Boolean);
      return w.length > 1 ? `${w[0]} ${w[w.length - 1][0].toUpperCase()}.` : w[0] || "this person";
    };
    /* Guard: until the server knows widen, a click would repeat the first paid search. Every widen control renders only when the
     last people-search answer of the search said widenSupported: true (S.wdOK, kept with the search). */
    const isWd = (/** @type {SearchRec} */ S) =>
      !!(S && S.wdOK === true && S.pdl && (S.people || []).some(p => p && p.pdl));
    const wdOf = (/** @type {SearchRec} */ S) => {
      const W = S.wd && typeof S.wd === "object" ? S.wd : (S.wd = { runs: [], by: {} });
      W.runs = Array.isArray(W.runs) ? W.runs : [];
      W.by = W.by && typeof W.by === "object" ? W.by : {};
      return W;
    };
    const FIRSTL = "First search";
    const labelsOf = (/** @type {SearchRec} */ S, /** @type {Person} */ p) =>
      S.wd && S.wd.by && Array.isArray(S.wd.by[p.id]) && S.wd.by[p.id].length ? S.wd.by[p.id] : [FIRSTL];
    const wkey = (/** @type {string | undefined} */ k, /** @type {unknown} */ v) => k + "|" + low(v);
    /* the actions: companies and schools from the people of the first search; industries, places and titles from the criteria and those people */
    function actsOf(/** @type {App} */ K, /** @type {SearchRec} */ S) {
      const W = wdOf(S);
      if (Array.isArray(W.acts) && W.acts.length)
        return rnOf(S) ? W.acts.filter(a => a.kind === "place" || a.kind === "title") : W.acts;
      const ppl = (S.people || []).filter(p => p && p.pdl && labelsOf(S, p)[0] === FIRSTL),
        cv = (/** @type {string} */ id) => ((S.crit.find(c => c.id === id) || {}).inc || []).map(str);
      /** @type {{ kind: string, value: string }[]} */
      const out = [];
      const seen = new Set(),
        add = (/** @type {string} */ kind, /** @type {unknown} */ raw, /** @type {number} */ max) => {
          const v = cap(raw);
          if (!v || out.filter(a => a.kind === kind).length >= max || seen.has(wkey(kind, v))) return;
          seen.add(wkey(kind, v));
          out.push({ kind, value: v });
        };
      ppl.forEach(p => add("company", ((p.positions || [])[0] || {}).company, 4));
      ppl.forEach(p => (p.education || []).forEach(e => add("school", e && e.school, 3)));
      [...cv("ind"), ...ppl.map(p => p.wdp && p.wdp.industry)].forEach(v => add("industry", v, 2));
      [...cv("loc"), ...ppl.map(p => (p.place && p.place.locality) || "")].forEach(v => add("place", v, 3));
      [...cv("titles"), ...ppl.map(p => ((p.positions || [])[0] || {}).title)].forEach(v => add("title", v, 3));
      if (ppl.length && !ppl.some(p => p.lite)) W.acts = out; /* kept once the full people were read */
      return rnOf(S)
        ? out.filter(a => a.kind === "place" || a.kind === "title")
        : out; /* renidly-run A5: renidly widens by place or title only (the server answers 422 to the others) */
    }
    const profileOf = (/** @type {Person} */ p) => {
      const p0 = (p.positions || [])[0] || {};
      /** @type {Partial<NonNullable<Person["place"]>>} */
      const pl = p.place || {};
      /** @type {Partial<NonNullable<Person["wdp"]>>} */
      const w = p.wdp || {};
      return {
        title: str(p0.title) || null,
        level: str(w.seniority) || null,
        industry: str(w.industry) || null,
        country: str(pl.country) || null,
        region: str(pl.region) || null,
        place: str(pl.locality) || null,
        skills: (p.skills || []).map(str).filter(Boolean).slice(0, 5)
      };
    };
    function widen(
      /** @type {App} */ K,
      /** @type {SearchRec} */ S,
      /** @type {string} */ kind,
      /** @type {string} */ value,
      /** @type {Person | null} */ p
    ) {
      const key = wkey(kind, value);
      if (R.wdRun.has(key) || !isWd(S)) return;
      if (noPDL() && !window.__appPdlFake) {
        K.toast(
          `Widen asks ${rnOf(S) ? RNFULL : APPSERVICE.search}. This page is opened without it, so nothing was asked`
        );
        return;
      }
      const pr = p ? profileOf(p) : null,
        body = {
          ...pdlBody(S),
          widen: {
            kind,
            value,
            ...(pr
              ? {
                  profile: {
                    title: pr.title,
                    level: pr.level,
                    industry: pr.industry,
                    country: pr.country,
                    region: pr.region,
                    skills: pr.skills
                  }
                }
              : {})
          },
          exclude: S.people
            .filter(q => q && q.pdl)
            .map(svcId)
            .filter(Boolean)
        };
      if (kind === "similar") R.wdSim[key] = value;
      R.wdRun.add(key);
      R.wdMore = false;
      again(K);
      /* search-all: a widen or a find-similar takes every match too, through the run route, page by page; the people join once
       the run is done (or stopped by a failing page: what arrived is kept) */
      /** @type {ServicePerson[]} */
      const got = [];
      const end = (/** @type {RunAnswer | null} */ j) => {
        R.wdRun.delete(key);
        if (!j && !got.length)
          K.toast(
            `${kind === "similar" ? "Find similar" : WK[kind][1] + " " + value}: ${rnOf(S) ? RNFULL : APPSERVICE.search} did not answer`
          );
        else
          addWiden(
            K,
            S,
            kind,
            value,
            {
              people: got,
              total: j && j.progress ? j.progress.total : got.length,
              widenSupported: true,
              widen: { kind, value }
            },
            p
          );
        if (document.querySelector("#view .scr.v-o01-searches")) again(K);
      };
      const step = (/** @type {string | null | undefined} */ runId) => {
        const ac = new AbortController(),
          to = setTimeout(() => ac.abort(), PDL_MS);
        fetch("/api/v3/people-search/run", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(
            runId ? { runId } : { criteria: body.criteria, widen: body.widen, exclude: body.exclude }
          ),
          signal: ac.signal
        })
          .then(r => (r.status === 200 ? r.json() : null))
          .catch(() => null)
          .then((/** @type {RunAnswer | null} */ j) => {
            clearTimeout(to);
            if (!j || !Array.isArray(j.people)) return end(null);
            got.push(...j.people);
            if (j.progress && !j.progress.done && j.status === "running") return step(j.runId);
            end(j);
          });
      };
      step(null);
    }
    /**
     * @param {App} K
     * @param {SearchRec} S
     * @param {string} kind
     * @param {string} value
     * @param {{ people: ServicePerson[], total?: number | null, widenSupported?: boolean, widen?: { kind: string, value: string } }} j
     * @param {Person | null} [src]
     */
    function addWiden(K, S, kind, value, j, src) {
      const W = wdOf(S),
        label = kind === "similar" ? "Similar to " + shortName(src || { name: value }) : value,
        ps = j.people.filter(x => x && typeof x === "object"); /* search-all: no cap of 5 */
      /** @type {Person[]} */
      const add = [];
      const same = (/** @type {Partial<Person>} */ a, /** @type {Person} */ q) =>
        (svcId(a) && svcId(a) === svcId(q)) || (liKey(a) && liKey(a) === liKey(q));
      ps.forEach((x, k) => {
        const p = rnHead(x, pdlPerson(x, "w" + W.runs.length + "-" + k)),
          dup = S.people.find(q => q && same(q, p)) || add.find(q => same(q, p));
        if (dup) {
          const l = (W.by[dup.id] = labelsOf(S, dup).slice());
          if (!l.includes(label)) l.push(label);
          return;
        }
        keepPriv(x, p);
        p.rawKey = S.pdlRawKey || null;
        W.by[p.id] = [label];
        add.push(p);
      });
      decideAll(K, add);
      PDL.push(...add);
      S.people = [...S.people, ...add];
      S.found = S.people.length;
      W.runs.push({ kind, value, label, found: ps.length, fresh: add.length, at: clock() });
      S.wdOK = j.widenSupported === true;
      savePdl(K, S);
      put(K, S, ["wd", "found", "wdOK"]);
    }
    const wdTot = (/** @type {SearchRec} */ S) => {
      const W = wdOf(S),
        runs = W.runs,
        n1 = S.people.filter(p => p && p.pdl && labelsOf(S, p)[0] === FIRSTL).length,
        fetched = n1 + runs.reduce((a, r) => a + (+r.found || 0), 0);
      return { n: 1 + runs.length, fetched, twice: Math.max(0, fetched - S.people.filter(p => p && p.pdl).length) };
    };
    function wdTotals(/** @type {App} */ K, /** @type {Model} */ M, /** @type {SearchRec} */ S) {
      const t = wdTot(S),
        run = R.wdRun.size;
      const ns = `<b class="num">${t.n + run}</b> ${t.n + run === 1 ? "search" : "searches"}${run ? `, ${run} running` : ""}`;
      const full = `${t.n + run} ${t.n + run === 1 ? "search" : "searches"}${run ? `, ${run} running` : ""} · ${t.fetched} people fetched${t.twice ? ` · ${t.twice} found twice, shown once` : ""}`;
      return `${M.real ? "" : `<span class="o01sr-smp">sample</span>`}<span data-wd-tot data-fit="full" data-tip="${K.esc(full)}"><span class="o01wd-tf">${ns} · <b class="num">${t.fetched}</b> people fetched${t.twice ? ` · <b class="num">${t.twice}</b> found twice, shown once` : ""}</span><span class="o01wd-ts">${ns} · <b class="num">${t.fetched}</b> fetched${t.twice ? ` · <b class="num">${t.twice}</b> doubles` : ""}</span></span>`;
    }
    const wdChip = (
      /** @type {App} */ K,
      /** @type {SearchRec} */ S,
      /** @type {{ kind: string, value: string, label?: string }} */ a,
      /** @type {Widen} */ W
    ) => {
      const key = wkey(a.kind, a.value),
        r = W.runs.find(x => wkey(x.kind, x.value) === key),
        ic = K.ic(WK[a.kind][0]),
        lab = a.kind === "similar" ? a.label : a.value;
      if (R.wdRun.has(key))
        return `<button class="chip o01wd-w run" data-wd-w="${K.esc(a.value)}" data-kind="${a.kind}" data-tip="Searching ${K.esc(WK[a.kind][1].toLowerCase())} ${K.esc(a.value)}: one search of every match" disabled><i class="o01sr-spin"></i><span>${K.esc(lab)}</span><small>searching</small></button>`;
      if (r)
        return `<span class="chip o01wd-w ${r.fresh ? "done" : "zero"}" data-wd-w="${K.esc(a.value)}" data-kind="${a.kind}" data-wd-done data-tip="${K.esc(r.kind === "similar" ? r.label : WK[r.kind][1] + " " + r.value)}: found ${r.found}, ${r.fresh ? r.fresh + " new in the list" : "already in the list"}">${ic}<span>${K.esc(r.kind === "similar" ? r.label : lab)}</span>${r.fresh ? `<b class="num">+${r.fresh}</b>` : `<b class="num z">0 new</b>`}</span>`;
      return `<button class="chip o01wd-w" data-wd-w="${K.esc(a.value)}" data-kind="${a.kind}" data-tip="${K.esc(WK[a.kind][1])}: ${K.esc(a.value)}. One click runs one search of every match">${ic}<span>${K.esc(lab)}</span></button>`;
    };
    function widenRow(/** @type {App} */ K, /** @type {SearchRec} */ S) {
      const W = wdOf(S),
        acts = actsOf(K, S),
        done = W.runs
          .slice()
          .reverse()
          .map(r => ({ kind: r.kind, value: r.value, label: r.label })),
        runSim = [...R.wdRun]
          .filter(k => k.startsWith("similar|"))
          .map(k => ({
            kind: "similar",
            value: R.wdSim[k] || k.slice(8),
            label: "Similar to " + shortName({ name: R.wdSim[k] || k.slice(8) })
          }));
      const keys = new Set([...done, ...runSim].map(a => wkey(a.kind, a.value))),
        rest = acts.filter(a => !keys.has(wkey(a.kind, a.value)));
      const all = [
        ...runSim,
        ...done.filter(a => !runSim.some(x => wkey(x.kind, x.value) === wkey(a.kind, a.value))),
        ...rest
      ];
      const dd = R.wdMore
        ? `<div class="o01wd-dd" data-wd-dd role="menu">${["company", "school", "industry", "place", "title"]
            .map(k => {
              const xs = rest.filter(a => a.kind === k);
              return xs.length
                ? `<div class="o01wd-kg" data-wd-kg="${k}"><small data-wd-kh>${K.ic(WK[k][0])}${WK[k][2]}</small>${xs.map(a => wdChip(K, S, a, W)).join("")}</div>`
                : "";
            })
            .join("")}</div>`
        : "";
      return `<section class="card o01wd-row" data-wd-row><span class="o01wd-lab">${K.ic("git-branch-plus")}Widen</span><div class="o01wd-cs" data-wd-fit>${all.map(a => wdChip(K, S, a, W)).join("")}</div>
      <span class="o01wd-mw"><button class="chip o01wd-more" data-wd-more data-tip="The other widen searches, in a small list">+<span data-wd-n>0</span> more${K.ic(R.wdMore ? "chevron-up" : "chevron-down")}</button>${dd}</span><span class="o01wd-hint">One click, one search of every match</span></section>`;
    }
    /* the totals read whole: the full sentence, else the short words, else the totals on their own line (full, then short) */
    function fitTot(/** @type {HTMLElement} */ root) {
      const t = q1(root, "[data-wd-tot]");
      if (!t) return;
      const mh = t.closest(".mh,.o01sr-foot"),
        mt = t.closest(".o01sr-meta") || t;
      const over = () => t.scrollWidth > t.clientWidth + 0.5 || mt.scrollWidth > mt.clientWidth + 0.5;
      mh?.classList.remove("o01wd-2l");
      t.dataset.fit = "full";
      if (!over()) return;
      t.dataset.fit = "short";
      if (!over()) return;
      mh?.classList.add("o01wd-2l");
      t.dataset.fit = "full";
      if (!over()) return;
      t.dataset.fit = "short";
    }
    /* the row shows whole chips only; the rest go behind "+N more", whose list then holds only them */
    function fitWiden(/** @type {HTMLElement} */ root) {
      const row = q1(root, "[data-wd-row]");
      if (!row) return;
      const cs = must(row, ".o01wd-cs", HTMLElement),
        chips = qa(cs, ":scope > *");
      chips.forEach(c => {
        c.hidden = false;
      });
      const lim = cs.getBoundingClientRect().right + 0.5;
      /** @type {HTMLElement[]} */
      const hid = [];
      chips.forEach(c => {
        if (c.getBoundingClientRect().right > lim) {
          c.hidden = true;
          hid.push(c);
        }
      });
      const shown = new Set(chips.filter(c => !c.hidden).map(c => wkey(c.dataset.kind, c.dataset.wdW)));
      qa(row, "[data-wd-dd] [data-wd-w]").forEach(c => {
        if (shown.has(wkey(c.dataset.kind, c.dataset.wdW))) c.remove();
      });
      qa(row, "[data-wd-kg]").forEach(g => {
        if (!q1(g, "[data-wd-w]")) g.remove();
      });
      const n = q1(row, "[data-wd-n]");
      if (n)
        n.textContent = String(
          hid.filter(c => !c.hasAttribute("data-wd-done")).length +
            hid.filter(c => c.hasAttribute("data-wd-done")).length
        );
      const more = q1(row, "[data-wd-more]");
      if (more) more.hidden = !hid.length && !R.wdMore;
    }
    const fbLabel = (/** @type {App} */ K, /** @type {SearchRec} */ S, /** @type {Person} */ p) => {
      const l = labelsOf(S, p),
        r = wdOf(S).runs.find(x => x.label === l[0]),
        ic = l[0] === FIRSTL ? "search" : r && WK[r.kind] ? WK[r.kind][0] : "search";
      return `<span class="o01wd-fb" data-wd-fb data-tip="${K.esc("Found by " + l.map(x => (x === FIRSTL ? "the first search: " + (O01SNAME ? O01SNAME(S) : S.name) : x.startsWith("Similar to ") ? x : (WK[wdOf(S).runs.find(y => y.label === x)?.kind ?? ""] || ["", "a widen"])[1].toLowerCase() + " search: " + x)).join(". Found by "))}">${K.ic(ic)}<span>${K.esc(l[0])}</span>${l.length > 1 ? `<em class="num">+${l.length - 1}</em>` : ""}</span>`;
    };
    /* renidly: no Find similar (the server answers 422 to a widen by similar on renidly) */
    const noSim = (/** @type {Person} */ p) => !!p && p.vendor === "renidly";
    const simIcon = (/** @type {App} */ K, /** @type {Person} */ p, /** @type {number} */ i) =>
      noSim(p)
        ? ""
        : `<button class="o01wd-sim" data-wd-sim="${i}" data-tip="Find similar: one search of every person like ${K.esc(p.name || p.short || "")}">${K.ic("users-round")}</button>`;
    function simBox(/** @type {App} */ K, /** @type {Person} */ p, /** @type {number} */ i) {
      if (noSim(p)) return ""; /* renidly: no Find similar */
      const pr = profileOf(p),
        lv = pr.level ? (/level$/i.test(pr.level) ? cap(pr.level) : cap(pr.level) + " level") : "";
      /** @type {[string, string | null][]} */
      const rows = [
        ["briefcase", pr.title],
        ["signal", lv],
        ["factory", cap(pr.industry)],
        ["map-pin", pr.place],
        ...pr.skills.slice(0, 2).map(/** @returns {[string, string]} */ s => ["wrench", s])
      ];
      const vs = rows.filter(/** @returns {x is [string, string]} */ x => !!str(x[1]));
      return `<div class="o01wd-simb" data-wd-simb><div class="h"><b>${K.ic("users-round")}Find similar</b><span class="sp"></span><button class="btn sm" data-wd-simgo="${i}" data-tip="Runs one search of every match. Nothing runs before this click">${K.ic("play")}Find similar</button></div><small>One search of every match, made from this profile:</small><div class="o01wd-sv">${vs.map(([ic, v]) => `<span class="chip sm">${K.ic(ic)}${K.esc(v)}</span>`).join("")}</div></div>`;
    }
    /* A search lists people only after its criteria are confirmed. The sample search with no item (E) counts as confirmed. */
    const itemOf = (/** @type {App} */ K, /** @type {SearchRec} */ S) =>
      S && S.at != null ? data(K).searches[S.at] : null;
    const okOf = (/** @type {App} */ K, /** @type {SearchRec} */ S) => {
      const it = itemOf(K, S);
      return !it || !!data(K).searchOK(it);
    };
    /** @typedef {{ added: string[], hide?: string[], later?: { [key: string]: boolean } }} UiSearches */
    const MY = () => ST().get("ui.searches", /** @returns {UiSearches} */ () => ({ added: [] }), 1);
    /* The fields kept in a search: { <field id>: { inc: [], exc: [], range: [lo, hi] } }. Criteria of the drawing that are no field of the people search (for example "In the CRM") stay. */
    function critFrom(
      /** @type {Needs} */ X,
      /** @type {{ [fieldId: string]: SearchFieldState }} */ fields,
      /** @type {SearchCrit[] | undefined} */ old
    ) {
      const ids = new Set(X.groups.map(g => g.id));
      return [
        ...X.groups
          .filter(g => fields[g.id] && (fields[g.id].inc.length || fields[g.id].exc.length))
          .map(g => ({
            id: g.id,
            l: g.l,
            ic: g.ic,
            inc: [...fields[g.id].inc],
            exc: [...fields[g.id].exc],
            range: fields[g.id].range || null
          })),
        ...(old || []).filter(c => !ids.has(c.id))
      ];
    }
    /* ---- The AI reading of a search sentence (wire-read-search, 5 Dec), kept with the search as it.aiRead by Run search (screen.js):
     { ok: true, added: { <field id>: [values] }, unsure: [{ field, side, value, words }], aside: [{ kind, label, words }] } or { ok: false }.
     An added value is in the fields (searched) and carries the small tag "added". An unsure value is NOT in the fields: a dashed chip, the
     dashed style of the search box, with Keep and Not this in a small menu on a click; nothing opens by itself. set_aside, or the fallback,
     is one quiet line under the bar. ---- */
    /* The search's own pick,
     else the engine's reading, else current. A quiet label in the group opens a menu of three. */
    const WHEN = [
      ["current", "Current"],
      ["past", "Past"],
      ["any", "Current or past"]
    ];
    const whenOf = (/** @type {SearchLike} */ S, /** @type {string} */ id) => {
      const v = (S && S.when && S.when[id]) || (S && S.aiRead && S.aiRead.when && S.aiRead.when[id]) || "current";
      return WHEN.some(w => w[0] === v) ? v : "current";
    };
    const whenLabel = (/** @type {App} */ K, /** @type {SearchRec} */ S, /** @type {string} */ id) => {
      if (id !== "titles" && id !== "comp") return "";
      const v = whenOf(S, id),
        open = R.whenMenu === id;
      return `<span class="o01sr-ww"><button class="o01sr-when${open ? " on" : ""}" data-sr-when="${id}" title="Search the ${id === "titles" ? "job title" : "company"} as current, past, or current or past" aria-expanded="${open}">${(WHEN.find(w => w[0] === v) || WHEN[0])[1].toLowerCase()}${K.ic("chevron-down")}</button>${open ? `<span class="o01sl-mn o01sr-whm" role="menu" data-sr-whenm>${WHEN.map(([k, l]) => `<button class="o01sl-mo${k === v ? " cur" : ""}" role="menuitemradio" aria-checked="${k === v}" data-sr-whenv="${k}"><span class="tk">${k === v ? K.ic("check") : ""}</span><span>${l}</span></button>`).join("")}</span>` : ""}</span>`;
    };
    const AIK = [["protected_trait", "Never used"]];
    const empChip = (
      /** @type {App} */ K,
      /** @type {SearchRec} */ S,
      /** @type {string} */ id,
      /** @type {boolean} */ x
    ) =>
      id !== "titles" || !S || !S.employer || !S.employer.titles
        ? ""
        : `<b data-ai-employer title="${K.esc(S.employer.titles.why || S.employer.titles.label)}">${K.esc(S.employer.titles.label)}<i class="o01sr-ait" data-ai-added>added</i>${x ? `<button class="o01sr-cx2" data-c-delemp data-tip="Remove">${K.ic("x")}</button>` : ""}</b>`;
    /* Shares: how many of 100 profiles state a thin field, after
     its values. Research: the terms the engine would look up, dashed (not searched), the question in the tooltip; no source is drawn
     (the "Looked up" line waits for the internet step). Reasons: one quiet line each under the criteria card, with the info icon. ---- */
    /** @type {{ [id: string]: string }} */
    const SHW = {
      years: "their years",
      field: "a study",
      degree: "a degree",
      lang: "their languages",
      level: "their level"
    };
    const aiShare = (/** @type {App} */ K, /** @type {SearchRec} */ S, /** @type {string} */ id) => {
      const v = S && S.aiRead && S.aiRead.shares ? S.aiRead.shares[id] : null;
      return Number.isFinite(v)
        ? `<span class="o01sr-sh" data-ai-share="${id}">${v} of 100 profiles state ${SHW[id] || "this field"}</span>`
        : "";
    };
    const aiRs = (/** @type {SearchRec} */ S) =>
      S && S.aiRead && Array.isArray(S.aiRead.research) ? S.aiRead.research.filter(r => r && r.term) : [];
    const aiResearch = (/** @type {App} */ K, /** @type {SearchRec} */ S) =>
      aiRs(S)
        .map(
          r =>
            `<span class="o01sr-aiw"><span class="o01sr-aiu o01sr-rs" data-ai-research title="${K.esc(r.question || `${APPBRAND.name} would look this term up`)}">${K.esc(r.term)}</span></span>`
        )
        .join("");
    const aiResearchGroup = (/** @type {App} */ K, /** @type {SearchRec} */ S, /** @type {SearchCrit[]} */ crit) =>
      aiRs(S).length && !crit.some(c => c.id === "titles")
        ? `<span class="o01sr-cg"><em>${K.ic("search")}To look up</em>${aiResearch(K, S)}</span>`
        : "";
    const aiReasons = (/** @type {App} */ K, /** @type {SearchRec} */ S) => {
      const L =
        S && S.aiRead && Array.isArray(S.aiRead.reasons)
          ? S.aiRead.reasons.filter(r => r && r.why && !(S.empGone && r.why === S.empGone))
          : [];
      if (!L.length || S.aiRead?.ok === false) return "";
      return `<div class="o01sr-ql" data-ai-reasons>${L.map(r => `<p class="muted o01sr-fx">${K.ic("info")}<span>${K.esc(r.why)}</span></p>`).join("")}</div>`;
    };
    /* One dashed
     chip per item, each with "Add as criterion": the Criteria screen of the need opens with "Write criteria with AI" filled with the item's
     words from the sentence (nothing is sent before the recruiter clicks there), and a link back to this search. Protected traits never get it. */
    const backArg = (/** @type {SearchRec} */ S, /** @type {string} */ st) =>
      encodeURIComponent(`state=${st}&s=${S.at}`);
    const aiEval = (/** @type {App} */ K, /** @type {SearchRec} */ S, /** @type {string} */ st) => {
      const a = S && S.aiRead;
      if (!a || a.ok === false || S.at == null) return "";
      const L = (Array.isArray(a.aside) ? a.aside : []).filter(
        x => x && (x.kind === "no_field" || x.kind === "soft_trait") && String(x.label || x.words || "").trim()
      );
      if (!L.length) return "";
      return `<section class="card o01sr-ev" data-ai-eval><span class="o01sr-evh" title="Not in the search. ${K.esc(APPBRAND.name)} reads them on each profile once they are criteria of the need">${K.ic("clipboard-check")}<span data-ai-evt>To evaluate, not searched</span><span class="cntb">${L.length}</span></span><div class="o01sr-evl">${L.map(
        x => {
          const w = String(x.words || x.label).trim(),
            l = String(x.label || x.words).trim();
          return `<span class="o01sr-evc"><span class="o01sr-evt" title="${K.esc(w)}">${K.esc(l)}</span><a class="btn xs" data-go="o01-criteria" data-arg="cwq=${encodeURIComponent(w)}&back=${backArg(S, st)}" data-ai-addcrit>${K.ic("plus")}Add as criterion</a></span>`;
        }
      ).join("")}</div></section>`;
    };
    const aiAdded = (/** @type {SearchRec} */ S, /** @type {string} */ id, /** @type {string} */ v) =>
      !!(S && S.aiRead && S.aiRead.added && Array.isArray(S.aiRead.added[id]) && S.aiRead.added[id].includes(v));
    const aiTag = (/** @type {SearchRec} */ S, /** @type {string} */ id, /** @type {string} */ v) =>
      aiAdded(S, id, v)
        ? `<i class="o01sr-ait" data-ai-added data-tip="Added by the AI reading: a close term, searched too">added</i>`
        : "";
    const aiUns = (/** @type {SearchRec} */ S) =>
      S && S.aiRead && Array.isArray(S.aiRead.unsure) ? S.aiRead.unsure : [];
    const aiChips = (/** @type {App} */ K, /** @type {SearchRec} */ S, /** @type {string} */ id) =>
      aiUns(S)
        .map((u, i) => /** @type {const} */ ([u, i]))
        .filter(([u]) => u && u.field === id)
        .map(
          ([u, i]) =>
            `<span class="o01sr-aiw"><button class="o01sr-aiu${R.aiMenu === i ? " on" : ""}" data-ai-u="${i}" ${R.aiMenu === i ? 'aria-expanded="true"' : `data-tip="${K.esc(APPBRAND.name)} is not sure of this reading: not searched until you keep it"`}>${u.side === "exc" ? K.ic("ban") : ""}${K.esc(u.value)}</button>${R.aiMenu === i ? `<span class="o01sl-mn o01sr-aim" data-ai-menu role="menu"><button class="o01sl-mo" data-ai-keep="${i}">${K.ic("check")}<span>Keep</span></button><button class="o01sl-mo" data-ai-not="${i}">${K.ic("x")}<span>Not this</span></button></span>` : ""}</span>`
        )
        .join("");
    /* the fields that hold only unsure values: a group of their own, so the dashed chip still shows */
    const aiOnly = (
      /** @type {App} */ K,
      /** @type {Needs} */ X,
      /** @type {SearchRec} */ S,
      /** @type {SearchCrit[]} */ crit
    ) =>
      [...new Set(aiUns(S).map(u => u && u.field))]
        .filter(id => id && !crit.some(c => c.id === id))
        .map(id => {
          const g = X.groups.find(x => x.id === id) || { l: id, ic: "list-checks" };
          return `<span class="o01sr-cg"><em>${K.ic(g.ic)}${K.esc(g.l)}</em>${aiChips(K, S, id)}${aiShare(K, S, id)}</span>`;
        })
        .join("");
    const aiLine = (/** @type {App} */ K, /** @type {SearchRec} */ S) => {
      const a = S && S.aiRead;
      if (!a) return "";
      if (a.ok === false)
        return `<p class="muted o01sr-fx o01sr-ail" data-ai-line="fallback">The AI reading was not available; the marks of the box were used.</p>`;
      const parts = AIK.map(
        ([k, l]) =>
          /** @type {const} */ ([
            l,
            [
              ...new Set(
                (Array.isArray(a.aside) ? a.aside : [])
                  .filter(x => x && x.kind === k)
                  .map(x => String(x.label || x.words || "").trim())
                  .filter(Boolean)
              )
            ]
          ])
      ).filter(p => p[1].length);
      const n = aiUns(S).length,
        wait = n ? `${n} suggested ${n === 1 ? "value" : "values"}, not searched yet` : "";
      const txt = [wait, ...parts.map(([l, v]) => `${l}: ${K.esc(v.join(", "))}`)].filter(Boolean);
      return txt.length ? `<p class="muted o01sr-fx o01sr-ail" data-ai-line="aside">${txt.join(". ")}</p>` : "";
    };
    function fieldsOf(/** @type {Needs} */ X, /** @type {SearchCrit[]} */ crit) {
      /** @type {{ [fieldId: string]: { inc: string[], exc: string[], range: (number | null)[] | null } }} */
      const o = {};
      crit.forEach(c => {
        if (X.groups.some(g => g.id === c.id)) o[c.id] = { inc: [...c.inc], exc: [...c.exc], range: c.range || null };
      });
      return o;
    }
    /* The fields Moonshine can read on a profile of a person already in Moonshine. The other fields need the people search. */
    const low = (/** @type {unknown} */ s) => String(s == null ? "" : s).toLowerCase();
    const has = (/** @type {unknown} */ s, /** @type {unknown} */ v) =>
      low(s).includes(low(v).replace(/"/g, "").trim());
    const pos = (/** @type {Person} */ p) => p.positions || [];
    const rng = (/** @type {SearchCrit} */ c, /** @type {number | null | undefined} */ v) => {
      const r = c.range || (String(c.inc[0] || "").match(/\d+/g) || []).map(Number);
      return r.length < 2 || (v != null && v >= Number(r[0]) && v <= Number(r[1]));
    };
    /** @type {{ [id: string]: (p: Person, v: string, K: App) => boolean }} */
    const TEST = {
      titles: (/** @type {Person} */ p, v) => pos(p).some(x => has(x.title, v)) || has(p.headline, v),
      loc: (/** @type {Person} */ p, v, /** @type {App} */ K) => has(p.location, v) || has(K.city(p), v),
      zip: (/** @type {Person} */ p, v, /** @type {App} */ K) =>
        has(p.location, v.replace(/^\d+\s*/, "")) || has(K.city(p), v.replace(/^\d+\s*/, "")),
      skills: (/** @type {Person} */ p, v) => (p.skills || []).some(s => has(s, v)) || has(p.summary, v),
      comp: (/** @type {Person} */ p, v) => has((pos(p)[0] || {}).company, v),
      pastco: (/** @type {Person} */ p, v) =>
        pos(p)
          .slice(1)
          .some(x => has(x.company, v)),
      ind: (/** @type {Person} */ p, v) => pos(p).some(x => has(x.industry, v)),
      key: (/** @type {Person} */ p, v) =>
        v
          .split(/\s+OR\s+/i)
          .some(w => has([p.headline, p.summary, ...pos(p).map(x => [x.title, x.description].join(" "))].join(" "), w)),
      lang: (/** @type {Person} */ p, v) => (p.languages || []).some(l => has(l.name, v)),
      school: (/** @type {Person} */ p, v) => (p.education || []).some(x => has(x.school, v)),
      degree: (/** @type {Person} */ p, v) => (p.education || []).some(x => has(x.degree, v)),
      field: (/** @type {Person} */ p, v) => (p.education || []).some(x => has(x.field, v))
    };
    /** @type {{ [id: string]: (p: Person) => number | null }} */
    const RANGE = {
      years: (/** @type {Person} */ p) => p.years_total,
      yrsco: (/** @type {Person} */ p) => ((pos(p)[0] || {}).from ? 2026 - Number(pos(p)[0].from) : null),
      yrspos: (/** @type {Person} */ p) => ((pos(p)[0] || {}).from ? 2026 - Number(pos(p)[0].from) : null),
      grad: (/** @type {Person} */ p) => Math.max(0, ...(p.education || []).map(x => Number(x.to) || 0)) || null
    };
    const readable = (/** @type {SearchCrit} */ c) => !!(TEST[c.id] || RANGE[c.id]);
    function matchApp(/** @type {App} */ K, /** @type {Needs} */ X, /** @type {SearchCrit[]} */ crit) {
      const use = crit.filter(readable);
      return K.P.filter(p =>
        use.every(c => {
          if (RANGE[c.id]) return !c.inc.length || rng(c, RANGE[c.id](p));
          const t = (/** @type {string} */ v) => TEST[c.id](p, v, K);
          return (!c.inc.length || c.inc.some(t)) && !c.exc.some(t);
        })
      ).sort((a, b) => (X.scoreOf(b) || 0) - (X.scoreOf(a) || 0));
    }
    /* Write the changed keys of a search into its item of X.searches. Plain JSON only. */
    function put(/** @type {App} */ K, /** @type {SearchRec} */ S, /** @type {(keyof SearchRec)[]} */ keys) {
      const X = data(K),
        it = itemOf(K, S);
      if (!it) return;
      Object.assign(it, Object.fromEntries(keys.map(k => [k, S[k] == null ? S[k] : JSON.parse(JSON.stringify(S[k]))])));
      X.save("searches");
    }
    /* The AI's reading of a person has one path, data.js: X.judge(people, need) asks for it in the background and keeps it on the person.
     This screen only asks for the people it shows, and redraws the person named by the window event "app:readings". ---- */
    /* ---- a search on CRM in real mode (REAL-MODE.md, N10): after the criteria are confirmed, X.crm.people({ kind, q }) lists at most 50
     people a page; each listed person is read in full in the background (X.crm.person, then X.crm.add: 2 CRM calls each, at most 10 at
     a time) and read by the AI like any profile. "Show more" asks the next page. No write to CRM. ---- */
    /** @type {Set<string | number>} */
    const BREAD = new Set();
    /** @type {{ K: App, S: SearchRec, id: string | number }[]} */
    const BQ = [];
    let BRUN = 0;
    /** @type {ReturnType<typeof setTimeout> | null} */
    let BTIMER = null;
    const crmQ = (/** @type {SearchRec} */ S) => {
      if (S.bq != null) return S.bq;
      const pick = (/** @type {string} */ id) => (S.crit.find(c => c.id === id) || { inc: [] }).inc;
      return [...pick("titles"), ...pick("skills").slice(0, 3)].join(" ").replace(/\s+/g, " ").trim().slice(0, 200);
    };
    /* own-match r1 (W): Best matches of the firm's own database (screen-search-own.js) writes through this screen's put and redraw */
    if (O01SO)
      O01SO.hook({
        put: (/** @type {App} */ K, /** @type {SearchRec} */ S, keys) => put(K, S, keys),
        redraw: (/** @type {App} */ K) => bredraw(K),
        words: (/** @type {App} */ K, /** @type {SearchRec} */ S) => crmRun(K, S, 1),
        clock: () => clock(),
        read: (/** @type {App} */ K, /** @type {SearchRec} */ S) => {
          S.people.forEach(p => {
            if (p && p.bo && p.bo.id && !p.bfull && !BREAD.has(p.bo.id)) {
              BREAD.add(p.bo.id);
              BQ.push({ K, S, id: p.bo.id });
            }
          });
          bpump();
        },
        cur: () => {
          const K = APP,
            M = K && model(K);
          return M && R.sel != null ? M.L[R.sel] : null;
        }
      });
    const bredraw = (/** @type {App} */ K) => {
      clearTimeout(BTIMER ?? undefined);
      BTIMER = setTimeout(() => {
        if (document.querySelector("#view .scr.v-o01-searches")) again(K);
      }, 80);
    };
    async function crmRun(/** @type {App} */ K, /** @type {SearchRec} */ S, /** @type {number} */ page) {
      const X = data(K);
      R.bErr = "";
      R.bAsk = true;
      bredraw(K);
      const a = await X.crm.people({
        kind: S.bkind || "candidates",
        q: S.bq != null ? S.bq : crmQ(S),
        page,
        withinDays: S.bdays || undefined
      });
      R.bAsk = false;
      if (!a || a.available === false || !Array.isArray(a.people)) {
        R.bErr = (a && a.reason) || "The CRM did not answer";
        R.bRetry = page;
        bredraw(K);
        return;
      }
      const had = page > 1 ? S.blines || [] : [],
        seen = new Set(had.map(l => l.id)),
        add = a.people.filter(l => l && l.id && !seen.has(l.id)).slice(0, 50);
      S.blines = [...had, ...add];
      S.btotal = Number.isFinite(Number(a.total)) ? Number(a.total) : S.blines.length;
      S.bpage = page;
      S.last = clock();
      S.people = S.blines.map(l => K.P.find(p => p && p.bo && p.bo.id === l.id) || X.crm.toPerson(l));
      S.found = S.people.length;
      S.pool = S.btotal;
      put(K, S, ["blines", "btotal", "bpage", "bq", "bkind", "last", "found"]);
      S.people.forEach(p => {
        if (p && p.bo && p.bo.id && !p.bfull && !BREAD.has(p.bo.id)) {
          BREAD.add(p.bo.id);
          BQ.push({ K, S, id: p.bo.id });
        }
      });
      bpump();
      bredraw(K);
    }
    function bpump() {
      while (BRUN < 10 && BQ.length) {
        const t = BQ[0];
        BQ.shift();
        const X = data(t.K);
        BRUN++;
        X.crm
          .person(t.id)
          .then(a => {
            if (a && a.person && a.available !== false) {
              const np = X.crm.add(a.person);
              if (np) {
                np.bfull = true;
                t.S.people = t.S.people.map(p => (p && p.bo && p.bo.id === t.id ? np : p));
              }
            } else
              t.S.people.forEach(p => {
                if (p && p.bo && p.bo.id === t.id) p.berr = (a && a.reason) || "The CRM did not answer";
              });
          })
          .catch(() => {})
          .finally(() => {
            BREAD.delete(t.id);
            BRUN--;
            bredraw(t.K);
            bpump();
          });
      }
    }
    const crmBar = (/** @type {App} */ K, /** @type {SearchRec} */ S) =>
      R.bErr
        ? `<div class="o01sr-berr" data-crm-err>${K.ic("circle-alert")}<span>The CRM did not answer: ${K.esc(R.bErr)}</span><button class="btn sm" data-sr-bretry>${K.ic("rotate-cw")}Try again</button></div>`
        : R.bAsk
          ? `<div class="o01sr-berr" data-crm-asking>${K.ic("database")}<span>Asking the CRM</span></div>`
          : S.blines && !S.blines.length
            ? `<div class="o01sr-berr" data-crm-none>${K.ic("search")}<span>No one in the CRM for "${K.esc(S.bq || "")}". Change the words on the criteria, then search again.</span></div>`
            : (S.btotal ?? 0) > (S.blines || []).length
              ? `<div class="o01sr-berr" data-crm-more><span>${(S.blines || []).length} of ${S.btotal} listed</span><button class="btn sm" data-sr-bmore>${K.ic("chevron-down")}Show more</button></div>`
              : "";
    const reading = (/** @type {Person} */ p) => !!(p && p.bo && p.bo.id && BREAD.has(p.bo.id));
    const dnc = (/** @type {App} */ K, /** @type {Person} */ p) => {
      const X = data(K);
      return typeof X.canContact === "function" && X.canContact(p) === false;
    };
    function askJudge(/** @type {App} */ K, /** @type {HTMLElement} */ root) {
      const X = data(K);
      if (!AppStore || AppStore.off || typeof X.judge !== "function" || !X.critOK() || R.sel == null || R.conf || R.run)
        return;
      const S = model(K).L[R.sel];
      if (!S || !okOf(K, S)) return;
      /** @type {Set<Person>} */
      const seen = new Set();
      /** @type {Person[]} */
      const ps = [];
      (R._shown || []).forEach(i => {
        const p = per(K, i);
        if (p && !p.lite && !seen.has(p)) {
          seen.add(p);
          ps.push(p);
        }
      });
      const sel = R.person != null ? per(K, R.person) : null;
      if (sel && !sel.lite && !seen.has(sel)) ps.push(sel);
      if (ps.length) X.judge(ps, X.open);
    }
    /* One source for "new" and "already in the need" after a run: a person of the run is in the need when its stage is Selected or further,
     or when it was added from this screen; every other person of the run is new to the need. */
    /* need-found (W2, W5): in real mode a search's need is its own (the stored search's "need", its place in the list of needs). A person is "in the need"
     when that need holds it by identity (O01NEEDPPL.who: "bo:<CRM id>", else "id:<id>"), whichever search brought it; read again after a reload. */
    const needOfS = (/** @type {App} */ K, /** @type {{ at?: number } | null | undefined} */ S) => {
      const X = data(K),
        it = S && S.at != null ? X.searches[S.at] : null,
        /** @type {number | string | null | undefined} */
        v = it ? it.need : null;
      return v != null && String(v) !== "" && Number.isInteger(+v) ? X.needs[+v] || null : null;
    };
    const whoP = (/** @type {Person} */ p) => (O01NEEDPPL && p ? O01NEEDPPL.who(p) : null);
    /** @type {{ n?: Need, k: string | null, set: Set<string | number | null | undefined> }} */
    let NW = { k: null, set: new Set() };
    const needWho = (/** @type {App} */ K, /** @type {Need | null | undefined} */ n) => {
      if (!n) return NW.set.clear(), NW.set;
      const k = [
        data(K).needs.indexOf(n),
        (n.added || []).length,
        (n.gone || []).length,
        (n.people || []).length,
        K.P.length
      ].join("|");
      if (NW.n === n && NW.k === k) return NW.set;
      /** @type {Set<string | number | null | undefined>} */
      const w = new Set();
      /** @type {Set<string | null | undefined>} */
      const g = new Set((n.gone || []).filter(v => typeof v === "string"));
      (n.added || []).forEach(a => {
        const fs =
          a && typeof a === "object"
            ? [a.who, a.id != null ? "id:" + a.id : null].filter(Boolean)
            : a != null
              ? [/^(bo|id):/.test(String(a)) ? String(a) : "id:" + a]
              : [];
        if (fs.some(v => g.has(v))) return;
        fs.forEach(v => w.add(v));
      });
      (O01NEEDPPL ? O01NEEDPPL.of(n).who : []).forEach(v => v && w.add(v));
      NW = { n, k, set: w };
      return w;
    };
    /* the person of Moonshine for a person of a search: the person of the page with its id, else the sample agency's person whose roster id the
     sample people search answers (one person, never a second record of it); null when the page holds neither */
    const ownOf = (/** @type {App} */ K, /** @type {Person} */ p) => {
      const id = svcId(p);
      return id ? K.P.find(q => q && !q.pdl && (String(q.id) === id || q.roster === id)) || null : null;
    };
    const heldOf = (/** @type {App} */ K, /** @type {Person} */ p) =>
      ownOf(K, p) || (p && p.id != null ? K.P.find(q => q && q.xf && String(q.id) === String(p.id)) : null) || p;
    /* "In the need": the need holds the person (any search brought it) at the step after found or further; a person a run found stands at the first step */
    const inNeedW = (/** @type {App} */ K, /** @type {Person} */ p) => {
      if (!SS || !SS.real || R.sel == null || !p) return false;
      const n = needOfS(K, model(K).L[R.sel]);
      if (!n) return false;
      const w = needWho(K, n),
        q = heldOf(K, p);
      return (w.has(whoP(q)) || (q.id != null && w.has("id:" + q.id))) && (!O01NEEDPPL || O01NEEDPPL.step(n, q) >= 1);
    };
    const inNeed = (/** @type {App} */ K, /** @type {Person} */ p) =>
      pst(K, p) >= 1 || R.added.has(pid(K, p)) || inNeedW(K, p);
    /* need n holds person p (any step), and: p is in the need of search S (held at the step after found or further), for the list of searches */
    const heldIn = (/** @type {App} */ K, /** @type {Need | null | undefined} */ n, /** @type {Person} */ p) => {
      if (!n || !p || !O01NEEDPPL) return false;
      const w = needWho(K, n),
        q = heldOf(K, p);
      return w.has(whoP(q)) || (q.id != null && w.has("id:" + q.id));
    };
    const inNeedOf = (/** @type {App} */ K, /** @type {SearchRec} */ S, /** @type {Person} */ p) => {
      const n = SS && SS.real ? needOfS(K, S) : null;
      return !!n && heldIn(K, n, p) && O01NEEDPPL.step(n, heldOf(K, p)) >= 1;
    };
    /* an ISO time as the rows write a time: "7 December 07:00" */
    const stampOf = (/** @type {string | number} */ v) => {
      const d = new Date(v);
      return isNaN(d.getTime())
        ? String(v || "")
        : `${d.getDate()} ${MONTH[d.getMonth()]} ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
    };
    /* Such a person sits in one folded group at the bottom, greyed, with no rank and a grey ring. */
    const askLine = (/** @type {App} */ K, /** @type {number} */ i) =>
      `<span class="o01sr-ask" data-ask-add>Fails a must-have. Add anyway?<button class="o01lk" data-sr-add-yes="${i}">Add anyway</button><button class="o01lk" data-sr-add-no>Cancel</button></span>`;
    /* The order before the score: 0 every must-have is met, 1 one is to check, 2 one is failed */
    const mustRankOf = (/** @type {App} */ K, /** @type {Person} */ p) => {
      if (p && p.lite && p.vendor === "renidly") return 0;
      if (p && RDH.has(p))
        return 0; /* renidly-full F2: a person read during a round still going stays in its place until the end */
      const X = data(K);
      return X.critOK() ? X.model.mustRank(p) : 0;
    };
    /** @param {App} K @param {Person} p */
    const isOut = (K, p) => mustRankOf(K, p) === 2;
    /* Add to the need: a person of Moonshine still "To review" becomes kept in the need (K.D, saved as "data"), so the need and its pipeline show it.
     A person further on (contacted, replied) keeps the stage. A person from People Data Labs stays on this screen only. */
    const keepInNeed = (/** @type {App} */ K) => {
      let ch = false;
      R.added.forEach(i => {
        const p = i >= 0 ? K.P[i] : null;
        if (p && K.stage(p) === "To review") {
          p.kept = true;
          ch = true;
        }
      });
      if (ch) data(K).save("data");
    };
    const keepAdded0 = (/** @type {App} */ K) => {
      keepInNeed(K);
      const m = MY();
      m.added = [...new Set([...(m.added || []), ...[...R.added].map(i => K.P[i] && K.P[i].id).filter(Boolean)])];
      ST().save("ui.searches");
    };
    /* need-found (W1, W2): real mode, a search with a need. Each person added (places of this page, a found person's place is negative) joins the need's
     "added" by identity, once: { who, id, mode: "real", status: "Kept", s: 1, search, at, by }. A found person first becomes a person of Moonshine
     (X.keepFound: its record in "x.found", once by its id); a CRM person not yet among the people of Moonshine joins them (saved with "data").
     A person the need holds already (through any search) is not added again; one the need had removed comes back. Returns { need, added, had }.
     Sample mode, or a search with no need: today's behaviour (the Searches screen's own list), need null. */
    /* Returns { need, added, had }. */
    /** @returns {(string | number | null | undefined)[]} */
    const goneForms = (/** @type {Person} */ q) => [whoP(q), q && q.id != null ? "id:" + q.id : null].filter(Boolean);
    /* meta.s: the step the people take (default 1, "Add to the need"; a run's people 0, found); meta.run, meta.sx: the run and the place of the search that
     found them (the need page marks them New while that run is the search's last). A person the need holds at a lower step is moved up to meta.s
     (counted as added); never down. */
    function addPeople(
      /** @type {App} */ K,
      /** @type {Need} */ n,
      /** @type {Person[]} */ qs,
      /** @type {AddMeta | undefined} */ meta
    ) {
      meta = meta || {};
      const nAdded = (n.added = Array.isArray(n.added) ? n.added : []);
      let added = 0,
        had = 0,
        ch = false,
        dch = false;
      const at = new Date().toISOString(),
        by = (O01ME && O01ME.name) || null,
        s = meta.s != null ? meta.s : 1,
        X = data(K),
        key = String(n.id != null ? n.id : X.needs.indexOf(n));
      const lift = (
        /** @type {Person} */ q,
        /** @type {string} */ w,
        /** @type {(string | number | null | undefined)[]} */ fs
      ) => {
        const st = O01NEEDPPL ? O01NEEDPPL.step(n, q) : 0;
        if (st >= s) return false;
        const a = nAdded.find(
          a => a && typeof a === "object" && (fs.includes(a.who) || (a.id != null && fs.includes("id:" + a.id)))
        );
        if (a) Object.assign(a, { s, status: "Kept", at, by });
        else nAdded.push({ who: w, id: q.id, mode: "real", status: "Kept", s, search: meta.search || null, at, by });
        if (q.o01st && typeof q.o01st === "object" && q.o01st[key] != null && +q.o01st[key] < s) {
          q.o01st[key] = s;
          dch = true;
        }
        return true;
      };
      qs.forEach(q => {
        const w = whoP(q);
        if (!q || !w) return;
        const fs = goneForms(q);
        let back = false;
        if (Array.isArray(n.gone) && n.gone.some(v => fs.includes(v))) {
          n.gone = n.gone.filter(v => !fs.includes(v));
          ch = back = true;
        }
        NW.k = null;
        const has = nAdded.some(a =>
          a && typeof a === "object"
            ? fs.includes(a.who) || (a.id != null && fs.includes("id:" + a.id))
            : fs.includes(String(a)) || fs.includes("id:" + a)
        );
        if (!has && !needWho(K, n).has(w)) {
          nAdded.push({
            who: w,
            id: q.id,
            mode: "real",
            status: s >= 1 ? "Kept" : "Found",
            s,
            search: meta.search || null,
            ...(meta.run ? { run: meta.run } : {}),
            ...(meta.sx != null ? { sx: meta.sx } : {}),
            at,
            by
          });
          ch = true;
          added++;
        } else if (back) added++;
        else if (lift(q, w, fs)) {
          ch = true;
          added++;
        } else had++;
      });
      NW.k = null;
      if (dch) X.save("data");
      if (ch) X.save("needs");
      return { need: n, added, had };
    }
    /* The people of a run of a search are found people of its need (the first step), written by the run: each page of every run comes here (addRunPeople),
     a run read again after a reload too (a person the need holds already is not added twice). Real mode, a search with a need. */
    function runToNeed(/** @type {App} */ K, /** @type {number} */ i, /** @type {ServicePerson[]} */ ps) {
      const S = model(K).L[i],
        X = data(K),
        n = SS && SS.real && S ? needOfS(K, S) : null;
      if (!n || !ps.length || typeof X.keepFound !== "function") return Promise.resolve();
      const ids = new Set(ps.map(x => x && str(x.id)).filter(Boolean)),
        mine = S.people.filter(p => p && p.pdl && ids.has(svcId(p))),
        rid = S.runId || (S.run && S.run.id) || null;
      return Promise.all(
        mine.map(p => {
          const own = ownOf(K, p);
          if (own) return own;
          /** @type {Partial<PersonPrivate>} */
          const pv = privOf(p) || {};
          return X.keepFound(p, { search: S.name, gender: pv.gender, birthYear: pv.birthYear }).catch(() => null);
        })
      ).then(qs => {
        /** @type {Set<unknown>} */
        const g = new Set((n.gone || []).map(String));
        const kept = qs.filter(
          /** @param {Person | null} q @returns {q is Person} */ q => !!q && !goneForms(q).some(v => g.has(v))
        ); /* a person taken out of the need stays out */
        if (!kept.length) return;
        const r = addPeople(K, n, kept, { search: S.name, s: 0, sx: S.at, run: rid });
        if (r.added && document.querySelector("#view .scr.v-o01-searches")) again(K);
      });
    }
    O01NEEDADD = (n, qs, meta) => addPeople(APP, n, qs, meta);
    /* need-found (W1, W2): real mode, a search with a need. Each person added (places of this page, a found person's place is negative) joins the need through
     addPeople. A CRM person not yet among the people of Moonshine joins them (saved with "data").
     Returns a Promise of { need, added, had, failed }. Sample mode, or a search with no need: today's behaviour, need null. */
    const keepAdded = (/** @type {App} */ K, /** @type {number[]} */ places) => {
      keepAdded0(K);
      const X = data(K),
        S = R.sel != null ? model(K).L[R.sel] : null,
        n = SS && SS.real ? needOfS(K, S) : null;
      if (!n) return Promise.resolve({ need: null, added: 0, had: 0, failed: [] });
      let dataCh = false;
      /** @type {Person[]} */
      const failed = [];
      /** @type {Person[]} */
      const short = [];
      /* renidly-info B2: a lite renidly person is read in full first (POST people-search/person { runId, ids }, at most 50 ids a call); the found
       record keeps the run's id (runId) for the person page's "Get full info"; one whose record could not be read is added with what its line holds */
      const rnAll = places.map(i => per(K, i)).filter(p => p && p.vendor === "renidly");
      rnAll.forEach(p => {
        if (!p.runId && S && S.runId) p.runId = S.runId;
      });
      const lite = rnAll.filter(p => p.lite && p.runId);
      /** @type {[string | undefined, Person[]][]} */
      const calls = [];
      [...new Set(lite.map(p => p.runId))].forEach(rid => {
        const ps = lite.filter(p => p.runId === rid);
        for (let k = 0; k < ps.length; k += 50) calls.push([rid, ps.slice(k, k + 50)]);
      });
      lite.forEach(p =>
        RNF.set(p.id, "wait")
      ); /* the panel's own read waits for this one (no second call for the same person) */
      const read = Promise.all(
        calls.map(([rid, ps]) =>
          fetch("/api/v3/people-search/person", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ runId: rid, ids: ps.map(svcId) })
          })
            .then(r => (r.ok ? r.json() : null))
            .then((/** @type {RunAnswer | null} */ j) => {
              const got = new Map(
                (j && Array.isArray(j.people) ? j.people : [])
                  .filter(x => x && x.lite !== true)
                  .map(x => [str(x.id), x])
              );
              ps.forEach(p => {
                const x = got.get(svcId(p));
                if (x) {
                  fillRn(K, p, x);
                  RNF.delete(p.id);
                } else {
                  RNF.set(p.id, "fail");
                  short.push(p);
                }
              });
            })
            .catch(() => {
              ps.forEach(p => RNF.set(p.id, "fail"));
              short.push(...ps);
            })
        )
      );
      return read
        .then(() =>
          Promise.all(
            places.map(i => {
              const p = per(K, i);
              if (!p) return null;
              if (p.pdl && ownOf(K, p)) return ownOf(K, p);
              if (p.pdl) {
                /** @type {Partial<PersonPrivate>} */
                const pv = privOf(p) || {};
                return X.keepFound(p, { search: S?.name, gender: pv.gender, birthYear: pv.birthYear }).then(q => {
                  if (!q) {
                    failed.push(p);
                    R.added.delete(i);
                  }
                  return q;
                });
              }
              if (p.bo && p.bo.id != null) {
                const boId = p.bo.id;
                let q = K.P.find(x => x && x.bo && x.bo.id === boId) || null;
                if (!q) {
                  K.P.push(p);
                  q = p;
                  dataCh = true;
                }
                return q;
              }
              return p;
            })
          )
        )
        .then(qs => {
          if (dataCh) X.save("data");
          /** @type {Added} */
          const r = addPeople(
            K,
            n,
            qs.filter(/** @param {Person | null} q @returns {q is Person} */ q => !!q),
            {
              search: S?.name
            }
          );
          r.failed = failed;
          const sh = short.filter(p => !failed.includes(p));
          if (sh.length)
            setTimeout(
              () =>
                K.toast(
                  `${sh.map(p => p.short || p.name || "This person").join(", ")}: the full record could not be read, added with what the list holds`
                ),
              2700
            ); /* B2: after the add's own toast */
          return r;
        });
    };
    /* After Save, go() adds them as before (keepAdded, unchanged, a Promise);
     then one choice a person is stored (O01REASON.save), none for a person keepAdded reports as failed. A person already in the need is not asked; a search with no need asks nothing. Cancel or Escape: nothing changes.
     The need of a search: its stored need; in sample mode the two seed searches (no need written) are the sample need's (screen-need.js searchesOf). */
    const needAsk = (/** @type {App} */ K, /** @type {SearchRec | null} */ S) => {
      const n = needOfS(K, S);
      if (n || !S || S.at == null) return n;
      const X = data(K),
        it = X.searches[S.at];
      return !X.real && it && it.need == null ? X.needs.find(x => x && x.i === 0) || null : null;
    };
    const askYes = (
      /** @type {App} */ K,
      /** @type {number[]} */ places,
      /** @type {() => Promise<Added> | void} */ go
    ) => {
      const RS = O01REASON,
        S = R.sel != null ? model(K).L[R.sel] : null,
        n = RS ? needAsk(K, S) : null;
      if (!n) return go();
      const ps = places.map(i => per(K, i)).filter(p => p && !inNeed(K, p)),
        k = ps.length;
      if (!k) return go();
      RS.ask(K, data(K), n, ps, "yes", {
        sub:
          k === 1
            ? "1 person, from the search to the need"
            : k > 50
              ? `${k} people, from the search to the need`
              : `${k} people, one line each`
      }).then(res => {
        if (!res || !Array.isArray(res)) return again(K);
        /* reason-b (R1): a reason only for the people the add really added (keepAdded's `added`, read by identity: the need holds them now and did not before,
           or a removal of them was cleared); none for `failed`, none for `had`. Sample mode or a search with no need of its own (need null): every asked person not failed. */
        const real = !!(SS && SS.real && needOfS(K, S) === n),
          was = real ? new Set(res.map(r => r.person).filter(p => inNeedW(K, p))) : null;
        Promise.resolve(go()).then(ka => {
          const bad = new Set((ka && ka.failed) || []),
            after = real && ka && ka.need;
          const got = (/** @type {Person} */ p) => {
            if (bad.has(p)) return false;
            if (!after) return true;
            NW.k = null;
            return !(was && was.has(p)) && inNeedW(K, p);
          };
          res.forEach(r => {
            if (got(r.person)) RS.save(n, r.person, "yes", r.reason);
          });
          again(K);
        });
      });
    };
    /* the message of an add: "added to the need" only when a need got the person */
    /** @param {string} [tail] */
    const addMsg = (
      /** @type {App} */ K,
      /** @type {Added} */ r,
      /** @type {string | null} */ one,
      /** @type {number} */ k,
      tail
    ) =>
      r.failed && r.failed.length
        ? `${r.failed.map(p => p.short || p.name || "This person").join(", ")} could not be saved. Try again.`
        : !r.need
          ? one
            ? `${one}: ${AW.stage(1)}`
            : `${AW.stage(1)}: ${k} people`
          : !r.added && r.had
            ? one
              ? `${one} is already in the need`
              : `${k} people already in the need`
            : one
              ? `${one} added to the need${tail || ""}`
              : `${r.added} people added to the need${r.had ? `, ${r.had} already in it` : ""}`;
    /* A real run over the people already in Moonshine: the chosen fields filter K.P. The result, the new people and the run are kept in the search. */
    function runApp(/** @type {App} */ K, /** @type {SearchRec} */ S) {
      const X = data(K),
        prev = new Set(S.people.map(p => p.id)),
        hits = matchApp(K, X, S.crit),
        nw = new Set(hits.filter(p => !prev.has(p.id)).map(p => p.id));
      Object.assign(S, {
        people: hits,
        found: hits.length,
        fresh: nw.size,
        last: clock(),
        pool: K.P.length,
        state: S.f.rep === "once" ? "Done" : "Scheduled",
        ids: hits.map(p => p.id),
        newIds: [...nw]
      });
      S.isNew = (/** @type {Person} */ p) => nw.has(p.id);
      S.foundAt = () => S.last;
      S.runs = [...RUNS(S.runs), [S.last, nw.size, hits.length]].slice(-12);
      put(K, S, ["found", "fresh", "last", "runs", "ids", "newIds", "state"]);
      K.toast(
        `${O01SNAME ? O01SNAME(S) : S.name}: ${hits.length} of ${K.P.length} people in ${APPBRAND.name} match, ${nw.size} new`
      );
    }
    const clock = () => {
      const d = new Date();
      return `Today ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
    };
    const SECS = [
      ["main", "Main"],
      ["cand", "Candidate"],
      ["co", "Company"],
      ["edu", "Education"],
      ["spot", "Spotlights"],
      ["act", "Recruiting activity"],
      ["firm", "Rules of the firm"]
    ];
    const valsOf = (/** @type {SearchField} */ g) => [
      ...new Set([...g.inc, ...g.exc, ...(g.sug || []), ...(g.opts || []).map(o => String(o[0]))])
    ];

    /* ---------------- the state of the page ---------------- */
    /** @type {RState} */
    const R = {
      last: "",
      sel: null,
      person: null,
      sched: null,
      draft: null,
      chg: 0,
      ask: "",
      more: [],
      tick: new Set(),
      added: new Set(),
      sort: { k: "score", d: -1 },
      run: null,
      busy: new Set(),
      wdRun: new Set(),
      wdMore: false,
      wdSim: {},
      loosen: new Set(),
      find: "",
      sl: 0,
      top: 0,
      keep: false,
      quiet: false,
      panel: "chat"
    };
    /** @type {ReturnType<typeof setInterval> | null} */
    let TIMER = null;
    const INNER = ["aside.o01sr-pp .o01pb", "[data-sr-fullbox] .o01sr-fb"];
    const again = (/** @type {App} */ K) => {
      const r = q1(document, "#view .scr"),
        w = r && q1(r, ".o01bw");
      R.top = r ? r.scrollTop : 0;
      R.sl = w ? w.scrollLeft : 0;
      R.inner = INNER.map(q => {
        const e = r && q1(r, q);
        return e ? e.scrollTop : null;
      });
      R.keep = true;
      R.quiet = true;
      K.redraw();
    };
    const still = () => document.documentElement.classList.contains("still");
    const near = (/** @type {App} */ K) => (/** @type {Person} */ p) =>
      /brussel|antwerp|anvers|bruxelles/i.test(K.city(p) + " " + (p.location || ""));

    /* The criteria of the open search, with the change of the chat applied or not. */
    function critOf(/** @type {App} */ K, /** @type {SearchRec} */ S) {
      if (S.k !== "a" || R.chg !== 1) return S.crit;
      return S.crit.map(g =>
        g.id === "loc" ? { ...g, inc: ["Brussels", "Antwerp"], add: ["Brussels", "Antwerp"], del: g.inc } : g
      );
    }
    /* A CRM person's availability on their row, and the mark "date passed" when the server says the date is past (overdue); such a person
     comes first in the list (the server's order, kept by the table's sort) */
    const DATE_PASSED_TIP = "Their availability date in the CRM is past. The CRM may not be up to date.";
    const avail = (/** @type {App} */ K, /** @type {Person} */ p) => {
      const b = p && p.bo;
      if (!b || !b.availability) return "";
      const d = String(b.availability).slice(0, 10),
        t = Date.parse(d),
        now = Date.now();
      const l =
        !Number.isFinite(t) || t <= now
          ? "Available now"
          : "Free on " + new Date(t).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
      return `<i class="o01sr-avl ${Number.isFinite(t) && t > now ? "later" : ""}" data-avail="${K.esc(d)}" data-tip="${K.esc("Availability in the CRM: " + d)}">${K.esc(l)}</i>${b.overdue ? `<span class="o01sr-od" data-date-passed data-tip="${DATE_PASSED_TIP}" title="${DATE_PASSED_TIP}">date passed</span>` : ""}`;
    };
    const od = (/** @type {Person} */ p) => !!(p && p.bo && p.bo.overdue);
    function rowsOf(/** @type {App} */ K, /** @type {SearchRec} */ S) {
      let rows = S.people.slice();
      if (S.k === "a" && R.chg === 1) rows = rows.filter(near(K));
      const f =
        {
          score: (/** @type {Person} */ p) => sc(K, p) || 0,
          name: (/** @type {Person} */ p) => String(p.short || "").toLowerCase()
        }[R.sort.k] || (p => sc(K, p) || 0);
      {
        const st = RD.get(S);
        if (st && !st.end && st.ord) {
          const o = st.ord,
            z = o.size;
          return rows.sort((x, y) => (o.has(x) ? (o.get(x) ?? z) : z) - (o.has(y) ? (o.get(y) ?? z) : z));
        }
      } /* renidly-full F2: the order holds while the reads go on */
      {
        const o = O01SO && O01SO.order(K, S);
        if (o) return rows.sort(o);
      } /* own-match r1 (M4): Best matches in rank order */
      return rows.sort(
        (x, y) =>
          (dnc(K, x) ? 1 : 0) - (dnc(K, y) ? 1 : 0) ||
          (nm(x) ? 1 : 0) - (nm(y) ? 1 : 0) /* search-keep K7 */ ||
          mustRankOf(K, x) - mustRankOf(K, y) ||
          (od(y) ? 1 : 0) - (od(x) ? 1 : 0) ||
          (() => {
            const u = f(x),
              v = f(y);
            return (u < v ? -1 : u > v ? 1 : 0) * R.sort.d || (sc(K, y) || 0) - (sc(K, x) || 0);
          })()
      );
    }

    /* ---------------- small parts ---------------- */
    const stPill = (/** @type {App} */ K, /** @type {SearchRec} */ S, /** @type {number} */ i) =>
      R.busy.has(i) || (R.run && R.sel === i)
        ? `<span class="pill t-info o01sr-runp"><i class="o01sr-spin"></i>Running</span>`
        : S.paused
          ? K.pill("Paused", "mute", "pause")
          : S.state === "No result"
            ? K.pill("No result", "warn", "circle-alert")
            : S.state === "Done"
              ? K.pill("Done", "mute", "circle-check")
              : S.state === "Running"
                ? `<span class="pill t-good"><i class="live"></i>Running</span>`
                : `<span class="pill t-good"><i class="live"></i>Scheduled</span>`; /* "Running": a search kept running (not paused), as stored */
    const dots = (/** @type {App} */ K, /** @type {Sched} */ f) =>
      `<span class="o01sr-wk" data-tip="${f.rep === "week" ? "Days of the week it runs" : "It runs " + (f.rep === "once" ? "once" : "every " + UNIT[f.rep][0])}">${DAY.map((d, i) => `<i class="${f.rep === "week" ? (f.days?.includes(i) ? "on" : "") : f.rep === "day" || f.rep === "hour" ? "on" : ""}">${d[0]}</i>`).join("")}</span>`;
    const spark = (/** @type {App} */ K, /** @type {SearchRec} */ S) => {
      const R = RUNS(S.runs),
        m = Math.max(1, ...R.map(r => r[1]));
      return `<span class="o01sr-sp">${R.map(r => `<i style="--h:${Math.max(0.08, r[1] / m)}" class="${r[1] ? "" : "z"}" data-tip="${K.esc(r[0])}: ${r[1]} new"></i>`).join("")}</span>`;
    };

    /* ---------------- the list of searches ---------------- */
    /* ---- the list in real mode (REAL-MODE.md): the searches the store holds, no seed, no invented figure; a calm empty state ---- */
    function listReal(/** @type {App} */ K, /** @type {Needs} */ X, /** @type {Model} */ M) {
      const n = X.open,
        LS = M.L.map(/** @returns {[SearchRec, number]} */ (S, i) => [S, i]).filter(([S]) => !S.archived),
        ppl = new Set();
      LS.forEach(([S]) => S.people.forEach(p => ppl.add(p)));
      const all = [...ppl],
        nb = all.filter(p => p && p.bo).length,
        inN = all.filter(p => inNeed(K, p) || LS.some(([S]) => S.people.includes(p) && inNeedOf(K, S, p))).length,
        narc = M.L.filter(S => S.archived).length;
      const nx = (ts => (ts.length ? shortText(ts[0]) : "None"))(
        LS.map(([S]) => S)
          .filter(S => !S.paused && !S.draft && S.f.rep !== "once")
          .map(S => nextDates(S.f, 1)[0])
          .filter(Boolean)
          .sort((a, b) => a.getTime() - b.getTime())
      ); /* the earliest, as nextOfNeed */
      const nwT = new Set();
      LS.forEach(([S]) =>
        S.people.forEach(p => {
          try {
            if (p && S.isNew && S.isNew(p)) nwT.add(p);
          } catch (e) {
            /* not told: not new */
          }
        })
      ); /* new today: the people a search marks new (the blue dot of a search), each once */
      /** @type {[string, string | number, string, string][]} */
      const kp = [
        ["People found", all.length, "users", `${nb} also in the CRM`],
        ["New today", nwT.size, "sparkles", "Marked with a blue dot"],
        ["Put in the need", inN, "bookmark", `of ${all.length} found`],
        ["Next run", nx, "clock", "Every search of this need"]
      ];
      const row = (
        /** @type {SearchRec} */ S,
        /** @type {number} */ i
      ) => `<div class="o01sr-row ${S.paused ? "off" : ""}" data-sr-open="${i}" style="--i:${i}">
        <span class="tile t-soft o01sr-src ${S.cls || S.k}">${K.ic(S.ic)}</span>
        <span class="o01sr-nm"><span class="o01sr-nmr"><b title="${K.esc(O01SNAME ? O01SNAME(S) : S.name)}">${K.esc(O01SNAME ? O01SNAME(S) : S.name)}</b>${latestOf(M) === S ? `<i class="o01sr-ait o01sr-latest" data-sr-latest>latest</i>` : ""}</span><small>${S.sentence && !S.named ? "From a sentence · " : ""}${S.crit
          .slice(0, 4)
          .map(g => K.esc(g.inc.concat(g.exc.map(x => "not " + x.toLowerCase())).join(", ")))
          .join(" · ")}</small></span>
        <span class="o01sr-sc"><b data-tip="${K.esc(S.sched)}">${K.esc(S.sched)}</b>${dots(K, S.f)}</span>
        <span class="o01sr-lr"><b>${K.esc(S.last)}</b><small>${S.paused ? "Paused by you" : S.f.rep === "once" ? "No next run" : "Next " + K.esc(nextOf(S.f))}</small></span>
        <span class="o01sr-fd"><b class="num">${S.found}</b><small>found</small>${spark(K, S)}</span>
        <span class="o01sr-nw">${S.fresh ? `<span class="pill t-info"><i class="o01new"></i>${S.fresh} new</span>` : `<span class="o01na">None new</span>`}</span>
        <span class="o01sr-stc">${stPill(K, S, i)}</span>
        <span class="o01sr-ac"><button class="btn icon sm" data-sr-runnow="${i}" data-tip="Run now" ${R.busy.has(i) ? "disabled" : ""}>${K.ic("play")}</button>${S.f.rep === "once" ? `<button class="btn icon sm" disabled data-tip="A search run once has nothing to pause">${K.ic("pause")}</button>` : `<button class="btn icon sm" data-sr-pause="${i}" data-tip="${S.paused ? "Resume" : "Pause"}">${K.ic(S.paused ? "rotate-cw" : "pause")}</button>`}<button class="btn icon sm" data-sr-sched="${i}" data-tip="Edit the schedule">${K.ic("calendar-clock")}</button><span class="o01sr-go">${K.ic("chevron-right")}</span></span></div>`;
      const head = n
        ? `${O01LOGO(K, n, "lg")}<div class="tt"><h1>Searches</h1><small>${K.esc(n.need || "Need")}${n.client ? " · " + K.esc(n.client) : ""}${n.clientTeam ? " · " + K.esc(n.clientTeam) : ""}</small></div>`
        : `<div class="tt"><h1>Searches</h1><small>No need open</small></div>`;
      return `<div class="o01 o01sr ${R.quiet ? "o01sr-q" : ""}" data-real>
      <header class="o01nh">${head}<span class="sp"></span><span class="o01sr-leg"><span>${K.ic("search")}${APPSERVICE.searchHead}</span><span>${K.ic("database")}CRM</span></span></header>
      <section class="o01k">${kp.map(([l, v, icn, s2], i) => `<div class="card o01kp o01sr-kp ${typeof v === "string" ? "tx2" : ""} ${l === "Next run" ? "o01sr-nr" : ""}" style="--i:${i}"><span class="tile sm t-soft">${K.ic(icn)}</span><span class="tx"><small>${l}</small><b class="num">${v}</b></span><span class="rt"><em data-tip="${s2}">${s2}</em></span></div>`).join("")}</section>
      <section class="card o01sr-lst"><div class="mh"><h3 data-sr-lsttitle>${lstTitle(X, M)}</h3><span class="cntb">${LS.length}</span><span class="sp"></span>${narc ? `<a class="lnk" data-sr-unarch>${K.ic("archive-restore")}Restore ${narc} archived</a>` : ""}</div>
        ${
          LS.length
            ? `<div class="o01sr-hd"><span></span><span>Search</span><span>Schedule</span><span>Last run</span><span>People</span><span>New</span><span>State</span><span></span></div>${byNew(
                LS
              )
                .map(([S, i]) => row(S, i))
                .join("")}`
            : `<div class="o01sr-empty" data-empty>${K.ic("search")}<span><b>${n ? "No search yet." : "No need yet."}</b><small>${n ? `Start one from New search: a sentence, the ${APPSERVICE.searchName} fields or CRM.` : "Create a need from a CRM request, then start a search."}</small></span></div>`
        }
        ${others(K, X, M)}${n ? `<a class="o01sr-addr" data-go="o01-search">${K.ic("plus")}<span><b>New search</b><small>A sentence, a job description, Boolean or the full ${APPSERVICE.searchName} fields</small></span><span class="sp"></span>${K.ic("search")}${K.ic("database")}</a>` : `<a class="o01sr-addr" data-go="o01-newneed">${K.ic("plus")}<span><b>New need</b><small>From a CRM request</small></span></a>`}</section>
      ${R.sched != null && M.L[R.sched] ? schedSheet(K, M.L[R.sched]) : ""}</div>`;
    }
    /* part G (G2): the list holds every search the store keeps (drive-empty-view L2 lists them all), so its title says what it holds: "Searches
     of this need" while each belongs to the open need (the rule of state=confirm: a search with no need belongs to the first need), else
     "Searches of every need"; one quiet line counts those of other needs */
    const ofNeed = (/** @type {Needs} */ X, /** @type {SearchRec} */ S) => {
      if (!X.open || S.at == null) return true;
      const it = X.searches[S.at] || {},
        nd = X.openPlace();
      return it.need == null ? nd === 0 : it.need === nd;
    };
    const lstTitle = (/** @type {Needs} */ X, /** @type {Model} */ M) =>
      M.L.some(S => !S.archived && !S.draft && S.at != null && !ofNeed(X, S))
        ? "Searches of every need"
        : "Searches of this need";
    const others = (/** @type {App} */ K, /** @type {Needs} */ X, /** @type {Model} */ M) => {
      const k = M.L.filter(S => !S.archived && !S.draft && S.at != null && !ofNeed(X, S)).length;
      return k
        ? `<p class="muted o01sr-oth" data-sr-others>${K.ic("info")}${k} ${k === 1 ? "search belongs" : "searches belong"} to other needs: each is named in this list.</p>`
        : "";
    };
    /* part H (H3): the criteria line, opened or closed, grows or shrinks from its last height in 180 ms (height and opacity), with no jump at the end */
    function critAnim(/** @type {HTMLElement} */ root) {
      const from = R.clFrom;
      R.clFrom = null;
      const l = q1(root, "[data-crit-line]");
      if (
        from == null ||
        !l ||
        document.documentElement.classList.contains("still") ||
        matchMedia("(prefers-reduced-motion: reduce)").matches
      )
        return;
      const to = l.getBoundingClientRect().height;
      if (Math.abs(to - from) < 2) return;
      const ease = "cubic-bezier(.2,.7,.2,1)";
      l.animate(
        [
          { height: from + "px", overflow: "hidden" },
          { height: to + "px", overflow: "hidden" }
        ],
        { duration: 180, easing: ease }
      );
      const rows = q1(l, ".o01sr-crl-rows, .o01sr-crl-gs");
      if (rows) rows.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 180, easing: ease });
    }
    /* part H (H11): "Lines a to b of N": the lines of the table seen in the window (the drawn foot), counted on each scroll */
    function linesSeen() {
      const el = q1(document, "#view .o01sr-res [data-sr-lines]"),
        sc = q1(document, "#view .scr");
      if (!el || !sc) return;
      const rs = qsa(document, "#view .o01sr-res .o01tb.ppl [data-sr-person]").filter(r => !r.hidden && r.offsetHeight),
        w = SW.w,
        all = w && w.list ? w.list.filter(it => it.k && it.k[0] === "r").length : rs.length;
      if (!rs.length) return;
      const t = Math.max(sc.getBoundingClientRect().top, 0),
        b = Math.min(sc.getBoundingClientRect().bottom, innerHeight),
        seen = rs.filter(r => {
          const x = r.getBoundingClientRect();
          return x.bottom > t + 1 && x.top < b - 1;
        });
      if (!seen.length) return;
      const ix = (/** @type {HTMLElement} */ r) =>
          (w && w.list ? w.list.findIndex(it => it.k === "r" + r.dataset.srPerson) : rs.indexOf(r)) + 1,
        a = Math.min(...seen.map(ix)),
        z = Math.max(...seen.map(ix)),
        n = Math.max(all, rs.length);
      if (a > 0) el.textContent = `Lines ${a} to ${z} of ${n}`;
    }
    /* part H (H1): the table's own mark "N more columns" (screen-table.js) would float over a cell; on this page it is hidden (lane-searches.css)
     and its count is told in the People card's head line, beside Columns. It follows the mark each time the table sets it. */
    function colsOut(/** @type {HTMLElement} */ root) {
      const card = q1(root, ".o01sr-res"),
        mc = card && q1(card, ".o01nt-mc"),
        out = card && q1(card, "[data-sr-colsout]");
      if (card && O01SO) O01SO.findFit(card); /* own-match r4 (R6b): no room: Find a person folds to its icon */
      if (!out) return;
      const put = () => {
        const t = mc && !mc.hidden ? (mc.textContent || "").trim() : "";
        out.hidden = !t;
        out.textContent = t
          ? t.replace(/^(\d+) more columns?$/, (m, n) => n + (n === "1" ? " column" : " columns") + " out of view")
          : "";
      };
      put();
      if (mc && !mc.__o01sr) {
        mc.__o01sr = true;
        new MutationObserver(put).observe(mc, {
          attributes: true,
          attributeFilter: ["hidden"],
          childList: true,
          subtree: true,
          characterData: true
        });
      }
      if (!mc && !card.__o01sr) {
        card.__o01sr = true;
        const ob = new MutationObserver(() => {
          if (q1(card, ":scope > .o01nt-mc")) {
            ob.disconnect();
            colsOut(root);
          }
        });
        ob.observe(card, { childList: true });
      }
    } /* the mark is added by the table after the first frame */
    /* F5: the list newest first by creation time; rows with none (the sample ones) keep their order after the dated ones */
    const byNew = (/** @type {[SearchRec, number][]} */ LS) =>
      [...LS].sort((a, b) => (b[0].created || 0) - (a[0].created || 0) || a[1] - b[1]);
    const latestOf = (/** @type {Model} */ M) => {
      const d = M.L.filter(S => !S.archived && S.created).sort((a, b) => (b.created || 0) - (a.created || 0))[0];
      return d && Date.now() - (d.created || 0) < 864e5 ? d : null;
    };
    function list(/** @type {App} */ K, /** @type {Needs} */ X, /** @type {Model} */ M) {
      if (M.real) return listReal(K, X, M);
      const L = M.L.slice(0, 2),
        n = X.open,
        nw = M.top.filter(L[0].isNew),
        sel = M.top.filter(p => pst(K, p) >= 1).length;
      const LS = M.L.map(/** @returns {[SearchRec, number]} */ (S, i) => [S, i]).filter(
          ([S]) => !S.draft && S.at != null && !S.archived
        ),
        narc = M.L.filter(S => S.archived).length;
      const nx = nextOf(L[0].f);
      /** @type {[string, string | number, string, string][]} */
      const kp = [
        ["People found", M.top.length, "users", `${L[1].people.length} also in the CRM`],
        ["New today", nw.length, "sparkles", "Marked with a blue dot"],
        ["Put in the need", sel, "bookmark", `of ${M.top.length} found`],
        ["Next run", L[0].paused ? "Paused" : nx, "clock", K.esc(L[0].name)]
      ];
      const row = (
        /** @type {SearchRec} */ S,
        /** @type {number} */ i
      ) => `<div class="o01sr-row ${S.paused ? "off" : ""}" data-sr-open="${i}" style="--i:${i}">
        <span class="tile t-soft o01sr-src ${S.cls || S.k}">${K.ic(S.ic)}</span>
        <span class="o01sr-nm"><span class="o01sr-nmr"><b title="${K.esc(O01SNAME ? O01SNAME(S) : S.name)}">${K.esc(O01SNAME ? O01SNAME(S) : S.name)}</b>${latestOf(M) === S ? `<i class="o01sr-ait o01sr-latest" data-sr-latest>latest</i>` : ""}</span><small>${S.sentence && !S.named ? "From a sentence · " : ""}${S.crit
          .slice(0, 4)
          .map(g => K.esc(g.inc.concat(g.exc.map(x => "not " + x.toLowerCase())).join(", ")))
          .join(" · ")}</small></span>
        <span class="o01sr-sc"><b data-tip="${K.esc(S.sched)}">${K.esc(S.sched)}</b>${dots(K, S.f)}</span>
        <span class="o01sr-lr"><b>${K.esc(S.last)}</b><small>${S.paused ? "Paused by you" : S.f.rep === "once" ? "No next run" : "Next " + K.esc(nextOf(S.f))}</small></span>
        <span class="o01sr-fd"><b class="num">${S.found}</b><small>found</small>${spark(K, S)}</span>
        <span class="o01sr-nw">${S.fresh ? `<span class="pill t-info"><i class="o01new"></i>${S.fresh} new</span>` : `<span class="o01na">None new</span>`}</span>
        <span class="o01sr-stc">${stPill(K, S, i)}</span>
        <span class="o01sr-ac"><button class="btn icon sm" data-sr-runnow="${i}" data-tip="Run now" ${R.busy.has(i) ? "disabled" : ""}>${K.ic("play")}</button>${S.f.rep === "once" ? `<button class="btn icon sm" disabled data-tip="A search run once has nothing to pause">${K.ic("pause")}</button>` : `<button class="btn icon sm" data-sr-pause="${i}" data-tip="${S.paused ? "Resume" : "Pause"}">${K.ic(S.paused ? "rotate-cw" : "pause")}</button>`}<button class="btn icon sm" data-sr-sched="${i}" data-tip="Edit the schedule">${K.ic("calendar-clock")}</button><span class="o01sr-go">${K.ic("chevron-right")}</span></span></div>`;
      /** @type {[SearchRec, (string | number)[]][]} */
      const runs = [
        ...RUNS(L[0].runs).map(/** @returns {[SearchRec, (string | number)[]]} */ r => [L[0], r]),
        ...RUNS(L[1].runs).map(/** @returns {[SearchRec, (string | number)[]]} */ r => [L[1], r])
      ]
        .reverse()
        .slice(0, 6);
      /** @type {(string | number)[]} */
      const ord2 = [
        "Today " + O01CLOCK.todayAt(240),
        "Yesterday 07:00",
        "Wednesday 07:00",
        "Tuesday 09:00",
        "Tuesday 07:00",
        "Monday 07:00, first run"
      ];
      runs.sort((x, y) => ord2.indexOf(x[1][0]) - ord2.indexOf(y[1][0]));
      return `<div class="o01 o01sr ${R.quiet ? "o01sr-q" : ""}">
      <header class="o01nh">${O01LOGO(K, n, "lg")}<div class="tt"><h1>Searches</h1><small>${K.esc(n.need)} · ${K.esc(n.client)} · ${K.esc(n.clientTeam)}</small></div><span class="sp"></span>
        <span class="o01sr-leg"><span>${K.ic("search")}${APPSERVICE.searchHead}</span><span>${K.ic("database")}CRM</span><span class="muted">Earlier searches always count</span></span></header>
      <section class="o01k">${kp.map(([l, v, icn, s2], i) => `<div class="card o01kp o01sr-kp ${typeof v === "string" ? "tx2" : ""} ${l === "Next run" ? "o01sr-nr" : ""}" style="--i:${i}"><span class="tile sm t-soft">${K.ic(icn)}</span><span class="tx"><small>${l}</small><b class="num">${v}</b></span><span class="rt"><em data-tip="${s2}">${s2}</em></span></div>`).join("")}</section>
      <section class="card o01sr-lst"><div class="mh"><h3 data-sr-lsttitle>${lstTitle(X, M)}</h3><span class="cntb">${LS.length}</span><span class="sp"></span>${narc ? `<a class="lnk" data-sr-unarch>${K.ic("archive-restore")}Restore ${narc} archived</a>` : `<span class="muted">${K.ic("info")}A search with a schedule runs by itself and marks the new people</span>`}</div>
        <div class="o01sr-hd"><span></span><span>Search</span><span>Schedule</span><span>Last run</span><span>People</span><span>New</span><span>State</span><span></span></div>
        ${byNew(LS)
          .map(([S, i]) => row(S, i))
          .join("")}
        ${others(K, X, M)}<a class="o01sr-addr" data-go="o01-search">${K.ic("plus")}<span><b>New search</b><small>A sentence, a job description, Boolean or the full ${APPSERVICE.searchName} fields</small></span><span class="sp"></span>${K.ic("search")}${K.ic("database")}</a></section>
      <div class="o01sr-two">
        <section class="card o01sr-runs"><div class="mh"><h3>Last runs</h3><span class="sp"></span><span class="muted">Both searches</span></div>
          ${runs.map(([S, r]) => `<div class="li" data-sr-open="${M.L.indexOf(S)}"><span class="o01sr-rd ${r[1] ? "" : "z"}">${K.ic(r[1] ? "circle-check" : "circle-minus")}</span><span class="t"><b>${K.esc(r[0])}</b><small>${K.ic(S.ic)}${K.esc(O01SNAME ? O01SNAME(S) : S.name)}</small></span><span class="o01sr-rb"><i style="width:${Math.round((Number(r[1]) / 5) * 100)}%"></i></span><b class="num o01sr-rn ${r[1] ? "" : "z"}">${r[1] ? "+" + r[1] : "0"}</b></div>`).join("")}</section>
        <section class="card o01sr-new"><div class="mh"><h3>New today</h3><span class="cntb">${nw.length}</span><span class="sp"></span><a class="lnk" data-sr-open="0">Open the search${K.ic("arrow-right")}</a></div>${X.critLine()}
          ${nw.map(p => `<div class="li" data-sr-pick="${pid(K, p)}">${K.av(p, 30)}<span class="t"><b>${K.esc(p.short)}<i class="o01new"></i></b><small>${K.esc(p.current)}</small></span><span class="o01sr-lc">${K.ic("map-pin")}${K.esc(K.city(p))}</span>${ring(K, p, 30)}</div>`).join("")}</section></div>
      ${R.sched != null ? schedSheet(K, M.L[R.sched]) : ""}</div>`;
    }

    /* ---------------- the schedule sheet ---------------- */
    function schedSheet(/** @type {App} */ K, /** @type {SearchRec} */ S) {
      const f = R.draft;
      if (!f) return "";
      const reps = [
        ["once", "Once"],
        ["hour", "Hourly"],
        ["day", "Daily"],
        ["week", "Weekly"],
        ["month", "Monthly"]
      ];
      /** @type {[string, Partial<Sched>][]} */
      const pre = [
        ["Every day", { rep: "day", n: 1 }],
        ["Every 3 days", { rep: "day", n: 3 }],
        ["Every weekday", { rep: "week", n: 1, days: [0, 1, 2, 3, 4] }],
        ["Every 2 weeks", { rep: "week", n: 2 }],
        ["Every month", { rep: "month", n: 1 }],
        ["Every 3 months", { rep: "month", n: 3 }],
        ["Every 4 months", { rep: "month", n: 4 }]
      ];
      const isPre = (/** @type {Partial<Sched>} */ p) =>
        f.rep === p.rep && f.n === p.n && (!p.days || (f.days || []).join() === p.days.join());
      const nx = nextRuns(f, 3);
      const line = (/** @type {string} */ l, /** @type {string} */ body) =>
        `<div class="o01sr-sr"><span>${l}</span><div>${body}</div></div>`;
      return `<div class="o01ov" data-sr-shut><div class="o01sheet o01sr-sh" data-sr-in>
      <header><span class="tile sm t-soft">${K.ic("calendar-clock")}</span><h2>Schedule</h2><span class="muted o01sr-shn" data-tip="${K.esc(O01SNAME ? O01SNAME(S) : S.name)}">${K.ic(S.ic)}${K.esc(O01SNAME ? O01SNAME(S) : S.name)}</span><span class="sp"></span><button class="btn icon sm" data-sr-shut data-tip="Close  Esc">${K.ic("x")}</button></header>
      <div class="o01sb">
        ${line("Repeats", `<div class="o01seg">${reps.map(([id, l]) => `<button class="${f.rep === id ? "on" : ""}" data-sr-rep="${id}">${l}</button>`).join("")}</div>`)}
        ${
          f.rep === "once"
            ? line(
                "On",
                `<div class="o01sr-chs">${["Today", "Monday 7 December", "Friday 11 December"].map(d => `<button class="chip ${f.date === d ? "on" : ""}" data-sr-date="${d}">${d}</button>`).join("")}</div>`
              )
            : line(
                "Every",
                `<span class="o01sr-step"><button data-sr-n="-1" ${f.n <= 1 ? "disabled" : ""} data-tip="Fewer">${K.ic("minus")}</button><b class="num">${f.n}</b><button data-sr-n="1" data-tip="More">${K.ic("plus")}</button></span><span class="o01sr-u">${UNIT[f.rep][f.n > 1 ? 1 : 0]}</span>
            <span class="sp"></span><div class="o01sr-chs pre">${pre.map(([l, p], i) => `<button class="chip ${isPre(p) ? "on" : ""}" data-sr-pre="${i}">${l}</button>`).join("")}</div>`
              )
        }
        ${f.rep === "week" ? line("On", `<div class="o01sr-days">${DAY.map((d, i) => `<button class="${f.days?.includes(i) ? "on" : ""}" data-sr-day="${i}">${d}</button>`).join("")}</div>`) : ""}
        ${f.rep === "month" ? line("On the", `<div class="o01sr-chs">${[1, 5, 15, 28].map(d => `<button class="chip ${f.dom === d ? "on" : ""}" data-sr-dom="${d}">${ord(d)}</button>`).join("")}</div>`) : ""}
        ${line(f.rep === "hour" ? "From" : "At", `<div class="o01sr-chs">${["06:00", "07:00", "08:00", "12:00", "18:00"].map(t => `<button class="chip ${f.at === t ? "on" : ""}" data-sr-at="${t}">${K.ic("clock")}${t}</button>`).join("")}</div>`)}
        <div class="o01sr-nx"><div class="h"><b data-tip="${K.esc(schedText(f))}">${K.esc(schedText(f))}</b><small>Next runs</small></div><div class="r">${nx.length ? nx.map((t, i) => `<span style="--i:${i}">${K.ic("calendar")}${K.esc(t)}</span>`).join("") : `<span class="o01na">Pick at least one day</span>`}</div>
          <p>${K.ic("sparkles")}Each run reads the new profiles only. The new people get a blue dot here and on the need, and a line in your Inbox.</p></div></div>
      <footer><span class="muted">${K.ic("rotate-ccw")}Now: ${K.esc(S.sched)}</span><span class="sp"></span><button class="btn" data-sr-shut>Cancel</button><button class="btn pri" data-sr-save ${nx.length ? "" : "disabled"}>${K.ic("check")}Save the schedule</button></footer></div></div>`;
    }

    /* ---------------- the people-search fields of a search (X.groups), kept in the search ---------------- */
    function fieldSheet(/** @type {App} */ K, /** @type {Needs} */ X, /** @type {SearchRec} */ S) {
      const D = R.fd;
      if (!D) return "";
      const crit = critFrom(X, D.f, []),
        hits = matchApp(K, X, crit).length,
        nsel = crit.length;
      const chip = (/** @type {SearchField} */ g, /** @type {string} */ v) => {
        const c = D.f[g.id] || { inc: [], exc: [] },
          st = c.inc.includes(v) ? "on" : c.exc.includes(v) ? "x" : "";
        return `<button class="chip o01sr-fv ${st}" data-sr-fv="${K.esc(g.id)}" data-v="${K.esc(v)}" data-tip="${st === "on" ? "Included. Click to leave it out" : st === "x" ? "Left out. Click to clear" : "Click to include"}">${st === "x" ? K.ic("ban") : st === "on" ? K.ic("check") : ""}${K.esc(v)}</button>`;
      };
      const field = (/** @type {SearchField} */ g) => {
        const c = D.f[g.id] || { inc: [], exc: [] },
          n = c.inc.length + c.exc.length;
        const vals = [
          ...new Set([
            ...c.inc,
            ...c.exc,
            ...(g.kind === "range"
              ? (g.presets || []).map(r => `${r[0]} to ${r[1]}${g.unit ? " " + g.unit : ""}`)
              : g.kind === "toggles"
                ? (g.opts || []).map(o => String(o[0]))
                : valsOf(g))
          ])
        ];
        return `<div class="o01sr-ff ${n ? "set" : ""}"><div class="o01sr-ffh">${K.ic(g.ic)}<b>${K.esc(g.l)}</b>${n ? `<span class="cntb">${n}</span>` : ""}${readable(g) ? "" : `<span class="o01sr-li" data-tip="Read on ${APPSERVICE.search} only">${K.ic("search")}</span>`}</div>
        <div class="o01sr-ffv">${vals.map(v => chip(g, v)).join("")}${g.kind === "range" || g.kind === "options" || g.kind === "toggles" ? "" : `<input class="o01sr-fin" data-sr-fadd="${K.esc(g.id)}" placeholder="Add a value">`}</div></div>`;
      };
      return `<div class="o01ov" data-sr-fshut><div class="o01sheet o01sr-sh o01sr-fsh" data-sr-in>
      <header><span class="tile sm t-soft">${K.ic("list-checks")}</span><h2>Search fields</h2><span class="muted o01sr-shn" data-tip="${K.esc(O01SNAME ? O01SNAME(S) : S.name)}">${K.ic(S.ic)}${K.esc(O01SNAME ? O01SNAME(S) : S.name)}</span><span class="sp"></span><button class="btn icon sm" data-sr-fshut data-tip="Close  Esc">${K.ic("x")}</button></header>
      <div class="o01sb"><div class="o01sr-sr"><span>Source</span><div><div class="o01seg">${[
        ["LinkedIn", APPSERVICE.searchHead],
        ["CRM", "CRM"],
        ["Moonshine", `People in ${K.esc(APPBRAND.name)}`]
      ]
        .map(([id, l]) => `<button class="${D.src === id ? "on" : ""}" data-sr-fsrc="${id}">${l}</button>`)
        .join("")}</div></div></div>
        ${SECS.map(([sec, l]) => {
          const gs = X.groups.filter(g => g.sec === sec);
          return gs.length ? `<div class="o01lab">${l}</div>${gs.map(field).join("")}` : "";
        }).join("")}</div>
      <footer><span class="muted" data-sr-fhits>${K.ic("users")}${hits} of ${K.P.length} people in ${K.esc(APPBRAND.name)} match ${nsel} field${nsel === 1 ? "" : "s"}</span><span class="sp"></span><button class="btn" data-sr-fshut>Cancel</button><button class="btn pri" data-sr-fsave>${K.ic("check")}Save the fields</button></footer></div></div>`;
    }

    /* ---------------- one search ---------------- */
    /*
     The find field, tick-all, the arrows and the judge work on the list of people shown (R._shown), never on the drawn rows. */
    const SWMIN = 150,
      SWOVER = 800;
    /** @type {{ HT: Map<string, number>, est: number, wy: number, wvh: number, w: { list: SwRow[], off: Float64Array, i0: number, i1: number, all?: number } | null, sc: HTMLElement | null, on: (() => void) | null, lt?: ReturnType<typeof setTimeout> }} */
    const SW = { HT: new Map(), est: 61, wy: 0, wvh: 0, w: null, sc: null, on: null };
    /** @typedef {{ k: string, h?: number, f: () => string }} SwRow */
    function swHtml(/** @type {SwRow[]} */ list) {
      const n = list.length,
        off = new Float64Array(n + 1);
      for (let i = 0; i < n; i++) off[i + 1] = off[i] + (SW.HT.get(list[i].k) || list[i].h || SW.est);
      if (n <= SWMIN) {
        SW.w = { list, off, i0: 0, i1: n, all: 1 };
        return list.map(it => it.f()).join("");
      }
      const y0 = Math.max(0, SW.wy),
        y1 = y0 + (SW.wvh || innerHeight || 900);
      let i0 = 0;
      while (i0 < n && off[i0 + 1] < y0 - SWOVER) i0++;
      let i1 = i0;
      while (i1 < n && off[i1] < y1 + SWOVER) i1++;
      SW.w = { list, off, i0, i1 };
      const sp = (/** @type {string} */ w, /** @type {number} */ h) =>
        `<div class="o01nt-sp" data-sr-sp="${w}" style="height:${Math.round(h)}px;flex:none" aria-hidden="true"></div>`;
      return (
        sp("t", off[i0]) +
        list
          .slice(i0, i1)
          .map(it => it.f())
          .join("") +
        sp("b", off[n] - off[i1])
      );
    }
    function swMeasure(/** @type {HTMLElement} */ b) {
      let plain = 0;
      qa(b, ":scope > [data-sr-person], :scope > [data-out-group]").forEach(e => {
        const h = e.offsetHeight;
        if (!h) return;
        const k = e.dataset.srPerson != null ? "r" + e.dataset.srPerson : "og";
        if (k === "og" || /o01sr-out|\bon\b/.test(e.className)) SW.HT.set(k, h);
        else {
          SW.HT.delete(k);
          if (!plain) plain = h;
        }
      });
      if (plain) SW.est = plain;
    }
    /** @param {boolean} [force] */
    function swSlide(force) {
      const b = q1(document, "#view [data-sr-body]"),
        w = SW.w;
      if (!b || !w) return;
      const sp = q1(b, '[data-sr-sp="t"]'),
        sc = q1(document, "#view .scr");
      swMeasure(b);
      if (!sp || !sc || w.all) return;
      const y0 = sc.getBoundingClientRect().top - sp.getBoundingClientRect().top,
        h = sc.clientHeight;
      SW.wy = y0;
      SW.wvh = h;
      if (
        !force &&
        w.off[w.i0] <= Math.max(0, y0 - SWOVER / 3) &&
        (w.i1 >= w.list.length || w.off[w.i1] >= y0 + h + SWOVER / 3)
      )
        return;
      const top0 = sc.getBoundingClientRect().top,
        an = qsa(b, ":scope > [data-sr-person]").find(r => r.getBoundingClientRect().bottom > top0),
        ay = an && an.getBoundingClientRect().top,
        aid = an && an.dataset.srPerson;
      b.innerHTML = swHtml(w.list);
      swMeasure(b);
      const K = APP;
      if (K && K.icons) K.icons();
      const a2 = aid != null && q1(b, `:scope > [data-sr-person="${aid}"]`);
      if (a2) {
        const d = a2.getBoundingClientRect().top - (ay ?? 0);
        if (Math.abs(d) >= 1) sc.scrollTop += d;
      } /* the row seen at the top stays in place */
      const bw = b.closest(".o01bw");
      if (bw && O01TABLE?.edge) O01TABLE.edge(bw);
    }
    /* the arrows: a person not drawn yet is scrolled to first */
    function swReveal(/** @type {number} */ i) {
      const w = SW.w,
        sc = q1(document, "#view .scr");
      if (!w || w.all || !sc) return;
      const j = w.list.findIndex(it => it.k === "r" + i);
      if (j < 0) return; /* drawn or not: brought into view */
      const sp = q1(document, '#view [data-sr-sp="t"]');
      if (!sp) return;
      const y0 = sc.getBoundingClientRect().top - sp.getBoundingClientRect().top;
      const dy =
        w.off[j] < y0
          ? w.off[j] - y0 - 8
          : w.off[j + 1] > y0 + sc.clientHeight
            ? w.off[j + 1] - (y0 + sc.clientHeight) + 8
            : 0;
      if (dy) sc.scrollTop += dy;
      swSlide(true);
    }
    /* for the journeys: the people of the table shown, drawn or not (a window draws only some of them) */
    O01SRT = {
      all: () =>
        (R._all || []).map(i => {
          const p = per(APP, i);
          return p ? p.name : null;
        }),
      shown: () => (R._shown || []).slice()
    };
    const QS = new WeakMap(); /* the text the find field reads, per person, kept while the four fields are the same */
    const qOf = (/** @type {App} */ K, /** @type {Person} */ p) => {
      const c = K.city(p),
        e = QS.get(p);
      if (e && e.n === p.name && e.s === p.short && e.c === p.current && e.y === c) return e.q;
      const q = [p.name, p.short, p.current, c].join(" ").toLowerCase();
      QS.set(p, { n: p.name, s: p.short, c: p.current, y: c, q });
      return q;
    };
    /* Education hides at 1340 px
     and less, Skills and Education while a panel is docked beside the list; "Columns" hides or shows any of them (kept in ui.searches). */
    const COLW = 1340;
    const colsOf = (
      /** @type {App} */ K,
      /** @type {Needs} */ X,
      /** @type {Model} */ M,
      /** @type {SearchRec} */ S,
      /** @type {boolean} */ dock
    ) => {
      const hid = new Set((MY().hide || []).filter(x => typeof x === "string")),
        narrow = innerWidth <= COLW || dock;
      const h = {
        avail: (/** @type {Person} */ p) => avail(K, p),
        score: (/** @type {Person} */ p) =>
          isOut(K, p)
            ? `<span class="o01sr-outring" data-out-ring data-tip="Out of the list: fails a must-have">${ring(K, p, 32)}</span>`
            : sc(K, p) == null && !X.critOK()
              ? O01SRS.ring(K, 32)
              : ring(K, p, 32)
      };
      return [...(O01SO ? O01SO.cols(K, S) : []), ...O01SRC.cols(K, S, h)]
        .filter(
          c => !hid.has(c.id) && !(narrow && c.id === "edu") && !(dock && (c.id === "skills" || c.id === "lang"))
        ) /* part H (H1): a docked panel leaves out Languages, Skills, Education, as drawn */
        .map(c => (dock && c.id === "role" ? { ...c, w: "minmax(150px,1fr)" } : c));
    };
    const COLN = [
      ["status", "Availability"],
      ["score", "Score"],
      ["role", "Current role"],
      ["words", "Search words found"],
      ["lang", "Languages"],
      ["skills", "Skills"],
      ["edu", "Education"],
      ["contact", "Contact"]
    ];
    const colsMenu = () => {
      const hid = new Set(MY().hide || []);
      return `<span class="o01sr-cm" data-cols-menu role="menu">${COLN.map(([id, l]) => `<label class="o01sr-cmi"><input type="checkbox" data-sr-colt="${id}" ${hid.has(id) ? "" : "checked"}><span>${l}</span></label>`).join("")}<small>Education hides in a small window; Skills and Education while a panel is open.</small></span>`;
    };
    function table(
      /** @type {App} */ K,
      /** @type {Needs} */ X,
      /** @type {Model} */ M,
      /** @type {SearchRec} */ S,
      /** @type {Person[]} */ rows,
      /** @type {Person | null | undefined} */ sel,
      /** @type {number} */ skel,
      /** @type {boolean} */ dock
    ) {
      const wd = isWd(S),
        all = colsOf(K, X, M, S, dock),
        gt = ["38px", dock ? "minmax(180px,1.2fr)" : "minmax(200px,1.25fr)", ...all.map(c => c.w)].join(" ");
      const arrow = (/** @type {string} */ k) => (R.sort.k === k ? K.ic(R.sort.d < 0 ? "arrow-down" : "arrow-up") : "");
      const sorth = (/** @type {string} */ k, /** @type {string} */ inner) =>
        `<button class="o01sh ${R.sort.k === k ? "on" : ""}" data-sr-sort="${k}" data-tip="Sort the table by this column">${inner}${arrow(k)}</button>`;
      const sim = !!simOf(K, S);
      const row = (/** @type {Person} */ p) => {
        const i = pid(K, p),
          tk = R.tick.has(i),
          q = qOf(K, p),
          out = isOut(K, p);
        return `<div class="o01tr ${sel === p ? "on" : ""} ${tk ? "tk" : ""} ${out ? "o01sr-out" : ""}" data-sr-person="${i}" tabindex="0" data-q="${K.esc(q)}" ${out ? "data-out" : ""} ${(R.find && !q.includes(R.find)) || (out && !R.outOpen) ? "hidden" : ""}><span class="bc bs0"><label class="o01ck"><input type="checkbox" data-sr-tick="${i}" ${tk ? "checked" : ""}></label></span>
        <span class="bc bs1 who">${K.av(p, 34)}<span class="t"><b class="nm"><span class="e">${K.esc(p.short || p.name || "Name not stated")}</span>${p.linkedin ? `<a class="o01sr-li" href="${K.esc(p.linkedin)}" target="_blank" rel="noopener" data-tip="Open in ${APPSERVICE.search}">${K.ic("search")}</a>` : ""}${M.inB(p) ? `<i class="o01sr-bo" data-tip="Also in the CRM">${K.ic("database")}</i>` : ""}${S.isNew(p) ? `<i class="o01new" data-tip="New since the last run"></i>` : ""}${dnc(K, p) ? `<span class="pill t-bad o01sr-dnc" data-dnc>Do not contact</span>` : ""}${reading(p) ? `<span class="pill t-mute o01sr-rdg" data-reading>reading</span>` : ""}</b><small><span class="e">${wd && p.pdl ? fbLabel(K, S, p) + " · " : ""}${sim ? simPlace(K, p) : K.esc(K.city(p))}${p.years_total != null && !(wd && p.pdl) ? ` · ${p.years_total} years` : ""}</span></small></span><span class="pf">${wd && p.pdl ? simIcon(K, p, i) : ""}</span></span>
        ${all.map(c => `<span class="bc ${c.cl || ""} c-${c.id}">${c.td(p)}</span>`).join("")}</div>`;
      };
      const sk = Array.from(
        { length: skel || 0 },
        (_, j) =>
          `<div class="o01tr o01sr-sk" style="--j:${j}"><span class="bc bs0"></span><span class="bc bs1 who"><i class="o01sr-skc"></i><span class="t"><i class="o01sr-skl"></i><i class="o01sr-skl s"></i></span></span>${all.map((c, k) => `<span class="bc"><i class="o01sr-skl" style="width:${40 + ((j * 17 + k * 23) % 45)}%"></i></span>`).join("")}</div>`
      ).join("");
      return `<div class="o01bw o01sr-bw" data-cols="${all.map(c => c.id).join(" ")}"><div class="o01tb ppl big o01sr-tb" style="--gt:${gt}">
        <div class="o01tr th"><span class="bc bs0"><label class="o01ck" data-tip="Tick every person"><input type="checkbox" data-sr-tickall ${rows.length && rows.every(p => R.tick.has(pid(K, p))) ? "checked" : ""}></label></span><span class="bc bs1">${sorth("name", "Person")}</span>${all.map(c => `<span class="bc ${c.cl || ""} c-${c.id}" data-col="${c.id}">${c.sort ? sorth(c.sort, K.esc(c.l)) : K.esc(c.l)}</span>`).join("")}</div>
        <div class="o01sr-body" data-sr-body style="display:contents">${(R._mk = () => {
          const hit = (/** @type {Person} */ p) => !R.find || qOf(K, p).includes(R.find),
            inL = rows.filter(p => !isOut(K, p) && hit(p)),
            o = rows.filter(p => isOut(K, p)),
            oV = R.outOpen ? o.filter(hit) : [];
          R._shown = [...inL, ...oV].map(p => pid(K, p));
          R._nIn = inL.length;
          R._all = rows.map(p => pid(K, p));
          /* a short list is drawn whole, as before: the rows the find field or the folded group hide stay in the page, hidden */
          if (rows.length < SWMIN) {
            SW.w = null;
            const a = rows.filter(p => !isOut(K, p));
            return a.map(row).join("") + (o.length ? og(o) : "") + o.map(row).join("");
          }
          return swHtml([
            ...inL.map(p => ({ k: "r" + pid(K, p), f: () => row(p) })),
            ...(o.length ? [{ k: "og", h: 44, f: () => og(o) }] : []),
            ...oV.map(p => ({ k: "r" + pid(K, p), f: () => row(p) }))
          ]);
        })()}</div>${sk}</div></div>`;
      function og(/** @type {Person[]} */ o) {
        return o.length
          ? `<div class="o01tr o01sr-og ${R.outOpen ? "on" : ""}" data-out-group role="button" tabindex="0"><span class="bc o01sr-ogc">${K.ic(R.outOpen ? "chevron-down" : "chevron-right")}Out of the list: ${o.length} ${o.length === 1 ? "person fails" : "people fail"} a must-have<small>${R.outOpen ? "Fold" : "Show them"}</small></span></div>`
          : "";
      }
    }

    /* The same for a person of Moonshine and
     a person from People Data Labs. A second click on the control or Escape returns to the panel beside the list. */
    /* The match part: each must-have with its mark and a word, each nice-to-have with its value, weight and points (the value counted
     with how sure the reading is, times the weight: data.js model.pts), then the sum of the points that makes the score. */
    function matchParts(
      /** @type {App} */ K,
      /** @type {Needs} */ X,
      /** @type {Person} */ p,
      /** @type {number | null} */ v
    ) {
      /* The numbers of the Score table of Criteria, from the same functions (X.model.read, pts, score). One row per criterion; the sum
       line holds the match number, shown once with the ring. */
      const MD = X.model,
        W = MD.scored.reduce((a, c) => a + (MD.S.w[c.id] || 0), 0);
      let sum = 0;
      const word = (/** @type {ScoreRead} */ r) => `<span class="o01sr-mw" data-mark>${saidOf(r)}</span>`;
      const link = (/** @type {Criterion} */ c) =>
        `<a class="lnk o01sr-hl" data-go="o01-criteria" data-arg="crit=${K.esc(encodeURIComponent(c.id))}&p=${K.esc(encodeURIComponent(p.id))}">How this is computed</a>`;
      const rows = MD.crit
        .map(c => {
          const r = MD.read(p, c);
          if (c.must) {
            const out = r.status === "not_met";
            return `<div class="o01sr-cr" data-crit-row="${K.esc(c.id)}"><div class="h"><b>${K.esc(c.name)}</b><span class="sp"></span>${word(r)}</div>
          <div class="o01sr-pr num"><span data-kind>Must-have</span><span data-w>gate, no weight</span><span data-v>${yn(r)}</span><b>${out ? "out of the list" : "stays in the list"}</b></div>
          <p>${K.esc(r.ev)}</p>${link(c)}</div>`;
          }
          const w = MD.S.w[c.id] || 0,
            pt = MD.pts(p, c);
          sum += pt;
          return `<div class="o01sr-cr" data-crit-row="${K.esc(c.id)}"><div class="h"><b>${K.esc(c.name)}</b><span class="sp"></span>${word(r)}</div>
        <div class="o01sr-pr num"><span data-kind>Nice-to-have</span><span data-w>${w}% weight</span><span data-v>counts as ${MD.counts(p, c)}</span><b data-pts>+${pt.toFixed(1)} points</b></div>
        <p>${K.esc(r.ev)}</p>${link(c)}</div>`;
        })
        .join("");
      const calc = W ? Math.round((sum * 100) / W) : 0;
      const sumLine = `<div class="o01sr-sum" data-sum><span>Sum of the points <b class="num">${sum.toFixed(1)}</b> of ${W}${W === 100 ? "" : `, × 100 ÷ ${W}`}</span><span>Match <b class="num" data-match>${v}</b> out of 100</span></div>${calc !== v ? `<p class="muted o01sr-gl">A must-have fails, so the match is ${v}.</p>` : ""}
      <p class="muted o01sr-fx">Met counts as 10, likely as 7, not stated as ${MD.S.neutral}, not met as 0. Points = weight × that number ÷ 10.</p>`;
      return `${rows}${sumLine}`;
    }

    /* The Contact block of a person found by People Data Labs: work email, personal emails, phone numbers, other profile links; each only
     when the record holds it, and no block when it holds none. */
    function contactRows(
      /** @type {App} */ K,
      /** @type {{ linkedin: string, contact?: PersonContact }} */ p,
      /** @type {boolean} */ liOnly
    ) {
      const c = p.contact || {},
        E = K.esc;
      const mails = [
        ...new Set(
          [
            c.workEmail,
            ...(c.personalEmails || []),
            c.recommendedPersonalEmail,
            ...(c.emails || []).map(e => e.address)
          ]
            .map(str)
            .filter(Boolean)
        )
      ];
      const kind = (/** @type {string} */ a) =>
        a === str(c.workEmail)
          ? "Work"
          : (c.personalEmails || []).includes(a) || a === str(c.recommendedPersonalEmail)
            ? a === str(c.recommendedPersonalEmail)
              ? "Personal, recommended"
              : "Personal"
            : ((c.emails || []).find(e => e.address === a) || {}).type || "Email";
      const phones = [...new Set([c.mobilePhone, ...(c.phones || [])].map(str).filter(Boolean))];
      /* the side panel keeps one link: the address of the people search; the full profile keeps every profile link */
      const li0 = /^https:\/\/([\w-]+\.)?linkedin\.com\//i,
        links0 = (c.profiles || []).filter(q => q && /^https:\/\//i.test(q.url || ""));
      const links = !liOnly
        ? links0
        : [
            ...links0.filter(q => li0.test(q.url)),
            ...(!links0.some(q => li0.test(q.url)) && li0.test(str(p.linkedin))
              ? [{ network: "linkedin", url: str(p.linkedin) }]
              : [])
          ].slice(0, 1);
      const row = (/** @type {string} */ ic, /** @type {string} */ label, /** @type {string} */ html) =>
        `<div class="o01sr-fr"><small>${K.ic(ic)}${E(label)}</small><b>${html}</b></div>`;
      return [
        ...mails.map(a => row("mail", kind(a), `<a href="mailto:${E(a)}">${E(a)}</a>`)),
        ...phones.map(t =>
          row(
            "phone",
            t === str(c.mobilePhone) ? "Mobile" : "Phone",
            `<a href="tel:${E(t.replace(/[^\d+]/g, ""))}">${E(t)}</a>`
          )
        ),
        ...links.map(q =>
          row(
            "link",
            q.network
              ? q.network.toLowerCase() === "linkedin"
                ? APPSERVICE.searchHead
                : q.network[0].toUpperCase() + q.network.slice(1)
              : "Profile",
            `<a href="${E(q.url)}" target="_blank" rel="noopener">${E(q.url.replace(/^https:\/\//i, ""))}</a>`
          )
        )
      ];
    }
    const spanOf = (/** @type {unknown} */ a, /** @type {unknown} */ b) =>
      [str(a), str(b) || (a ? "now" : "")].filter(Boolean).join(" to ");
    function profOf(/** @type {Person} */ p) {
      const ps = Array.isArray(p.positions) ? p.positions.filter(x => x && (x.title || x.company)) : [],
        ed = Array.isArray(p.education) ? p.education.filter(x => x && (x.school || x.degree)) : [];
      /** @type {(string | { name?: string, v?: string })[]} */
      const skills = Array.isArray(p.skills) ? p.skills : [];
      const sk = skills.map(x => str(typeof x === "string" ? x : x && (x.name || x.v))).filter(Boolean);
      const lg = (Array.isArray(p.languages) ? p.languages : [])
        .map(l => (typeof l === "string" ? { name: l } : l))
        .filter(l => l && str(l.name));
      return { ps, ed, sk, lg, about: str(p.summary) };
    }
    const expRow = (/** @type {App} */ K, /** @type {Position} */ x, /** @type {boolean} */ desc) =>
      `<div class="o01sr-fr"><b>${K.esc(x.title || "Role not stated")}</b><small>${K.esc([x.company, spanOf(x.from, x.to), x.location].filter(Boolean).join(" · "))}</small>${desc && str(x.description) ? `<p class="o01sr-ft">${K.esc(x.description)}</p>` : ""}</div>`;
    const eduRow = (/** @type {App} */ K, /** @type {Education} */ x) =>
      `<div class="o01sr-fr"><b>${K.esc(x.school || "School not stated")}</b><small>${K.esc([x.degree, x.field, spanOf(x.from, x.to)].filter(Boolean).join(" · "))}</small></div>`;
    const langChip = (/** @type {App} */ K, /** @type {{ name: string, level?: string }} */ l) =>
      `<span class="chip sm">${K.esc(l.name)}${l.level ? `<small>${K.esc(String(l.level).toLowerCase().replace(/_/g, " "))}</small>` : ""}</span>`;
    /* most recent first: an open end (now) before an end year, then the later end, then the later start; the order given stays for a tie */
    /** @template {{ to?: unknown, from?: unknown }} T @param {T[]} L @returns {T[]} */
    const recent = L =>
      L.map(/** @returns {[T, number]} */ (x, k) => [x, k])
        .sort(([a, i], [b, j]) => {
          const ea = a.to == null || a.to === "" ? 1e4 : yr(a.to) || 0,
            eb = b.to == null || b.to === "" ? 1e4 : yr(b.to) || 0;
          return eb - ea || (yr(b.from) || 0) - (yr(a.from) || 0) || i - j;
        })
        .map(([x]) => x);
    /* The blocks of the side panel under "Found by": About, Experience, Education, Skills, Languages, Contact; a block with nothing shows nothing. */
    function panelBlocks(/** @type {App} */ K, /** @type {SearchRec} */ S, /** @type {Person} */ p) {
      const f = profOf(p),
        lite = !!(p && p.lite),
        E = K.esc;
      const ps = recent(
        f.ps.filter(x => str(x.company) || x.from || x.to || str(x.description) || str(x.title) !== str(p.headline))
      ).slice(0, 3);
      const ed = recent(f.ed).slice(0, 2),
        sk = f.sk,
        lg = f.lg;
      const sec = (
        /** @type {string} */ id,
        /** @type {string} */ l,
        /** @type {string} */ ic,
        /** @type {string} */ body
      ) => `<section class="o01sr-ps" data-psec="${id}"><div class="o01lab">${K.ic(ic)}${l}</div>${body}</section>`;
      const out = [
        f.about
          ? sec(
              "about",
              "About",
              "user",
              `<p class="o01sr-ft o01sr-pab">${E(f.about)}</p>${f.about.length > 180 ? `<a class="lnk o01sr-pmo" data-sr-full>more</a>` : ""}`
            )
          : "",
        ps.length ? sec("exp", "Experience", "briefcase", ps.map(x => expRow(K, x, false)).join("")) : "",
        ed.length ? sec("edu", "Education", "graduation-cap", ed.map(x => eduRow(K, x)).join("")) : "",
        sk.length
          ? sec(
              "skills",
              "Skills",
              "wrench",
              `<div class="o01sr-fc">${sk
                .slice(0, 12)
                .map(x => `<span class="chip sm">${E(x)}</span>`)
                .join(
                  ""
                )}${sk.length > 12 ? `<span class="chip sm o01sr-pmr" data-tip="${E(sk.slice(12).join(", "))}">+${sk.length - 12}</span>` : ""}</div>`
            )
          : "",
        lg.length
          ? sec("lang", "Languages", "languages", `<div class="o01sr-fc">${lg.map(l => langChip(K, l)).join("")}</div>`)
          : "",
        p.vendor === "renidly"
          ? sec(
              "contact",
              "Contact",
              "contact",
              O01SRP.block(K, p) + contactRows(K, { linkedin: p.linkedin, contact: { profiles: [] } }, true).join("")
            ) /* renidly-info B3 */
          : p.pdl && O01SRP && O01SRP.canAsk(p, S.runId)
            ? sec(
                "contact",
                "Contact",
                "contact",
                O01SRP.ctBox(K, p, S.runId)
              ) /* "Get contact details" (screen-searches-prof.js ctBox) */
            : p.pdl
              ? (r => (r.length ? sec("contact", "Contact", "contact", r.join("")) : ""))(contactRows(K, p, true))
              : ""
      ].filter(Boolean);
      const fst =
        p && p.vendor === "renidly"
          ? RNF.get(p.id) || "wait"
          : S.fullState; /* renidly-info B1: the person's own read */
      if (fst === "fail" && p.vendor === "renidly")
        return `<p class="muted o01sr-fx" data-full-state="fail">The full record of this person could not be loaded. Shown: what the list holds.<button class="btn sm o01rn-rf" data-rn-refull="${E(p.id)}">${K.ic("rotate-cw")}Try again</button></p>${out.join("")}`;
      const wait =
        lite && fst !== "fail"
          ? `<p class="muted o01sr-fx" data-full-state="wait">Loading the full record of this person.</p>`
          : lite
            ? `<p class="muted o01sr-fx" data-full-state="fail">The full record of this person could not be loaded. Shown: what the list holds.</p>`
            : "";
      return `${wait}${out.length ? `${out.join("")}<a class="lnk o01sr-pfl" data-sr-full>${K.ic("maximize-2")}Full profile</a>` : lite ? "" : `<p class="muted o01sr-pno" data-pempty>The search gave no more than this for this person.</p>`}`;
    }
    function fullProfile(
      /** @type {App} */ K,
      /** @type {Needs} */ X,
      /** @type {SearchRec} */ S,
      /** @type {Person} */ p
    ) {
      if (p && p.vendor === "renidly" && !p.runId && S && S.runId) p.runId = S.runId;
      if (p && p.lite) loadFull(K, S, p);
      const v = sc(K, p),
        i = pid(K, p);
      return O01SRP.full(K, X, S, p, {
        fs: p && p.vendor === "renidly" ? RNF.get(p.id) || "wait" : null,
        prof: profOf,
        recent,
        span: spanOf,
        priv: privOf,
        i,
        inNeed: inNeed(K, p),
        avail: q => avail(K, q),
        scored: v != null,
        ring: (q, n) => ring(K, q, n),
        parts: q => matchParts(K, X, q, v)
      });
    }
    function personPanel(
      /** @type {App} */ K,
      /** @type {Needs} */ X,
      /** @type {Model} */ M,
      /** @type {SearchRec} */ S,
      /** @type {Person} */ p,
      /** @type {Person[]} */ rows
    ) {
      const s = pst(K, p),
        MD = X.model,
        i = pid(K, p);
      /* a new person in the panel: its blocks fade in once (not on a quiet redraw of the same person) and the body starts at its top;
       a record that could not load is asked again for a new person only (U4: one ask per open) */
      const fresh = R.pvLast !== p.id;
      if (fresh) {
        R.pvLast = p.id;
        R.pvSeq = (R.pvSeq || 0) + 1;
        R.pvTop = true;
        if (S.fullState === "fail") S.fullState = null;
      }
      if (p.vendor === "renidly" && !p.runId && S.runId) p.runId = S.runId;
      if (p.lite) loadFull(K, S, p);
      const sfit = O01SRP.fit(K, p);
      return `<aside class="o01pn person o01sr-pp"><header>${K.av(p, 40)}<div class="tt"><b>${K.esc(p.short || p.name || "Name not stated")}${dnc(K, p) ? ` <span class="pill t-bad o01sr-dnc" data-dnc>Do not contact</span>` : ""}</b><small>${K.esc(p.current)}</small></div>${sc(K, p) == null && !X.critOK() ? O01SRS.ring(K, 34) : ring(K, p, 34)}</header>
      <div class="o01pt2">${s >= 1 ? `<span class="pill t-${STONE[s]}">${K.ic(SIC[s])}${STEPS[s]}</span>` : inNeed(K, p) ? `<span class="pill t-ink">${K.ic("bookmark")}${K.esc(AW.stage(1))}</span>` : `<span class="pill t-info">${K.ic("search")}In this search</span>`}<span class="muted">${K.ic("map-pin")}${K.esc(K.city(p))}</span><span class="sp"></span><button class="btn icon sm" data-sr-nav="-1" data-tip="Previous  K">${K.ic("chevron-up")}</button><button class="btn icon sm" data-sr-nav="1" data-tip="Next  J">${K.ic("chevron-down")}</button><button class="btn icon sm" data-sr-full data-tip="Expand to the full profile">${K.ic("maximize-2")}</button><button class="btn icon sm" data-sr-close data-tip="Back to the list  Esc">${K.ic("x")}</button></div>
      <div class="o01pb">${sc(K, p) == null || !p.reason ? "" : `<p class="o01why">${K.ic("sparkles")}<span>${K.esc(p.reason)}</span></p>`}
        <div class="o01sr-fnd">${K.ic(S.ic)}<span>Found by <b>${K.esc(O01SNAME ? O01SNAME(S) : S.name)}</b>, ${K.esc(S.foundAt(p))}</span>${S.isNew(p) ? `<span class="pill t-info">New</span>` : ""}</div>
        ${sfit ? `<div class="o01lab">Search fit</div>${sfit}` : ""}
        ${isWd(S) && p.pdl && S.at != null ? simBox(K, p, i) : ""}
        ${sc(K, p) == null ? "" : `<div class="o01lab">Assessment criteria</div>`}
        ${(sc(K, p) == null ? [] : MD.crit)
          .map(c => {
            const r = MD.read(p, c),
              v = EV[r.status] || EV.not_stated;
            return `<div class="o01cr" data-reading><div class="h"><span class="o01mk t-${v[1]}">${K.ic(v[2])}</span><b data-tip="${K.esc(c.name)}">${K.esc(c.name)}</b><span class="sp"></span><span class="o01pts num">${c.must ? yn(r) : r.v + "/10"}</span><span class="o01sure">${saidOf(r)}</span>${c.must ? "" : `<span class="o01pp num" data-tip="Points in the score of 100, at a weight of ${MD.S.w[c.id]}%">+${MD.pts(p, c).toFixed(1)}</span>`}</div><p>${K.esc(r.ev)}</p></div>`;
          })
          .join("")}
        <div class="o01sr-pv ${fresh ? "o01sr-pvin" : ""}" data-pv="${K.esc(p.id)}">${panelBlocks(K, S, p)}</div></div>
      <footer><button class="btn" data-sr-skip="${i}">${K.ic("minus")}Skip${K.kbd("X")}</button><span class="sp"></span>${s >= 1 || inNeed(K, p) ? `<span class="muted o01sr-inn">${K.ic("check")}In the need</span>` : R.askAdd === i ? askLine(K, i) : `<button class="btn pri" data-sr-add="${i}">${K.ic("bookmark")}Add to the need${K.kbd("S")}</button>`}</footer></aside>`;
    }

    /* search-all: before the click, what the run will take, from the smallest request the vendor allows (POST people-search/count, size 1; it
     costs one credit when anything matches). Asked once per set of criteria, on a page with the paid search (or a check's hook). */
    function countLine(/** @type {App} */ K, /** @type {SearchRec} */ S) {
      const sig = JSON.stringify(pdlBody(S).criteria),
        c = S.count && S.count.sig === sig ? S.count : null,
        n = (/** @type {unknown} */ v) => Number(v || 0).toLocaleString("en-US");
      /* renidly-run A2: renidly has no count (the count route answers { total: null, unknown: true }): no count call, one line of what a run
       reads and costs: one credit a call of up to 50 people */
      /* fix-batch S1b, S1c: the vendor is asked whenever the line is drawn and the vendor is not known yet; until it answers no number of credits is shown */
      if (PSV.v == null && !PSV.p) {
        const q = psVendor();
        if (PSV.v == null)
          q.then(v => {
            if (v != null && document.querySelector("#view .scr.v-o01-searches")) again(K);
          });
      } /* a page without the paid search knows at once: no second draw */
      if (PSV.v === "renidly") {
        const N = Math.max(1, Math.min(O01RUNMAX, Number(S.max) || RUN_MAX)),
          C = Math.ceil(N / 50); /* G4 */
        return `<span class="o01sr-cn" data-c-count2 data-c-rn>Read up to ${n(N)} people (about ${n(C)} ${C === 1 ? "credit" : "credits"} for the search and ${n(N)} for their full records)</span>`;
      } /* renidly-full F3: both costs */
      if (PSV.v == null)
        return `<span class="o01sr-cn" data-c-count2 data-c-wait>The cost shows when the people search answers</span>`;
      if (!c && (!noPDL() || window.__appPdlCountAsk) && S.countAsked !== sig) {
        S.countAsked = sig;
        psVendor()
          .then(v =>
            v === "renidly"
              ? (document.querySelector("#view .scr.v-o01-searches") && again(K), null)
              : fetch("/api/v3/people-search/count", {
                  method: "POST",
                  headers: { "content-type": "application/json" },
                  body: JSON.stringify({ criteria: pdlBody(S).criteria })
                }).then(r => (r.ok ? r.json() : null))
          )
          .then((/** @type {RunAnswer | null} */ j) => {
            if (!j || j.unknown || j.total == null || !Number.isFinite(+j.total)) return;
            S.count = { sig, total: +j.total, line: j.line || "" };
            put(K, S, ["count"]);
            if (document.querySelector("#view .scr.v-o01-searches")) again(K);
          })
          .catch(() => {});
      }
      if (!c) return "";
      return `<span class="o01sr-cn" data-c-count2>${c.total ? (c.total > 100 ? `${n(c.total)} people match. A run takes the first 100: 100 credits.` : `${n(c.total)} people match. A run takes all of them: ${n(c.total)} credits.`) : "Nobody matches these criteria."}${c.line ? `<small data-run-place>${K.esc(c.line)}</small>` : ""}</span>`;
    }
    function confirmView(
      /** @type {App} */ K,
      /** @type {Needs} */ X,
      /** @type {Model} */ M,
      /** @type {SearchRec} */ S
    ) {
      const MD = X.model,
        ok = X.critOK(),
        app = S.src === "Moonshine",
        n = app ? matchApp(K, X, S.crit).length : S.k === "e" ? S.near || 0 : Math.max(S.found, S.people.length);
      const head = `<section class="card o01sr-sh1"><span class="tile o01sr-src lg ${S.cls || S.k}">${K.ic(S.ic)}</span><div class="tt"><h1 title="${K.esc(O01SNAME ? O01SNAME(S) : S.name)}">${K.esc(O01SNAME ? O01SNAME(S) : S.name)}</h1>
        <small>${S.sentence && !S.named ? `<span data-sr-from>From a sentence</span>` : ""}<span>${K.ic(S.ic)}${K.esc(String(S.src).replace(/\bCrm\b/g, "CRM"))}</span><span>${K.ic("calendar-clock")}${K.esc(S.sched)}</span></small></div><span class="sp"></span>
      ${
        M.real && S.src === "CRM"
          ? `<span class="o01sr-bq" data-c-crm>${O01SO ? O01SO.sw(K, S) : ""}<span class="o01seg">${[
              ["candidates", "Candidates"],
              ["bench", "On the bench"]
            ]
              .map(
                ([k, l]) =>
                  `<button class="${(S.bkind || "candidates") === k ? "on" : ""}" data-c-kind="${k}">${l}</button>`
              )
              .join(
                ""
              )}</span>${O01SO && O01SO.best(K, S) ? "" : `<label class="o01in">${K.ic("search")}<input data-c-q maxlength="200" value="${K.esc(crmQ(S))}" aria-label="The words sent to the CRM"></label><small class="muted">Words sent to the CRM</small>`}</span>`
          : S.mine && !app
            ? countLine(K, S)
            : `<span class="o01sr-cn" data-c-count>${app || M.real ? "" : `<span class="o01sr-smp">sample</span>`}<b class="num">${n}</b> ${app ? `of ${K.P.length} people in ${K.esc(APPBRAND.name)} match` : "people match"}</span>`
      }
      <button class="btn pri" data-c-run>${K.ic("play")}Confirm and search</button></section>`;
      const cg2 = (/** @type {SearchCrit} */ g) =>
        `<span class="o01sr-cg"><em>${K.ic(g.ic)}${K.esc(g.l)}</em>${whenLabel(K, S, g.id)}${g.inc.map(v => `<b>${K.esc(v)}${aiTag(S, g.id, v)}<button class="o01sr-cx2" data-c-del="${K.esc(g.id)}" data-v="${K.esc(v)}" data-tip="Remove">${K.ic("x")}</button></b>`).join("")}${g.exc.map(v => `<b class="x" data-tip="Left out">${K.ic("ban")}${K.esc(v)}<button class="o01sr-cx2" data-c-del="${K.esc(g.id)}" data-v="${K.esc(v)}" data-tip="Remove">${K.ic("x")}</button></b>`).join("")}${empChip(K, S, g.id, true)}${aiChips(K, S, g.id)}${g.id === "titles" ? aiResearch(K, S) : ""}${aiShare(K, S, g.id)}</span>`;
      const cbar = `<section class="card o01sr-cb o01sr-cf" data-c-crit><span class="o01sr-cbl">${K.ic("list-checks")}Search criteria<span class="cntb">${S.crit.length}</span></span><div class="o01sr-cgs">${S.crit.map(cg2).join("")}${aiOnly(K, X, S, S.crit)}${aiResearchGroup(K, S, S.crit)}${
        S.said
          ? ["titles", "loc", "years", "ind", "lang", "skills", "key"]
              .filter(id => !S.crit.some(c => c.id === id))
              .map(id => {
                const g = X.groups.find(x => x.id === id) || { l: id, ic: "list-checks" };
                return `<span class="o01sr-cg o01sr-ns" data-notsaid="${id}"><em>${K.ic(g.ic)}${K.esc(g.l)}</em><b class="o01na">not said</b></span>`;
              })
              .join("")
          : ""
      }${!S.crit.length && !S.said ? `<span class="o01na">No search criterion yet</span>` : ""}</div><span class="o01sr-cba"><a class="lnk" data-go="o01-search" data-arg="state=manual">Change all fields</a></span></section>`;
      const toCrit = S.at != null ? `back=${backArg(S, "confirm")}` : "";
      const w = MD.S.w,
        side = `<aside class="card o01sr-ac2" data-c-assess><div class="mh"><h3>Assessment criteria of the need</h3><span class="cntb">${MD.crit.length}</span><span class="sp"></span><a class="btn xs" data-go="o01-criteria" data-arg="${toCrit}" data-c-addcrit>${K.ic("plus")}Add</a><a class="o01sl-cr-ed" data-go="o01-criteria" data-arg="${toCrit}" data-tip="Edit criteria" aria-label="Edit criteria" data-c-editcrit>${K.ic("pencil")}</a></div>
      ${MD.musts.length ? `<div class="o01lab">Must have</div><div class="o01sr-acl">${MD.musts.map(c => `<a class="chip sm" data-go="o01-criteria" data-arg="${toCrit}" data-c-crit-link>${K.ic("check")}${K.esc(c.name)}</a>`).join("")}</div>` : ""}
      <div class="o01lab">Scored</div><div class="o01sr-acw">${MD.scored.map(c => `<a class="o01sr-acr" data-go="o01-criteria" data-arg="${toCrit}" data-c-crit-link><span>${K.esc(c.name)}</span><i><u style="width:${Math.round(w[c.id] || 0)}%"></u></i><b class="num">${Math.round(w[c.id] || 0)}%</b></a>`).join("")}</div>
      <div class="o01sr-aco">${ok ? `<span class="muted">${K.ic("circle-check")}Confirmed on ${K.esc(X.okDate(ok))}</span>` : X.critLine()}</div></aside>`;
      return `<div class="o01 o01sr o01sr-one o01sr-conf"><div class="o01sr-main">${head}${cbar}${aiEval(K, S, "confirm")}${aiReasons(K, S)}${aiLine(K, S)}</div><div class="o01sr-side">${side}</div></div>`;
    }
    /* search-all: a search whose run is kept on the server (it.run) reads its people back after a reload, 1,000 at a time (GET run/:id?from=N
     &count=1000), and a run still marked running goes on while the page is open. Only on a page with the paid search, or with the check hook. */
    function loadRun(/** @type {App} */ K, /** @type {number} */ i) {
      const M = model(K),
        S = M.L[i];
      if (!S || !S.run || !S.run.id || S.runLoad || (noPDL() && !window.__appPdlAsk)) return;
      S.runLoad = true;
      if (S.run.kind === "similar") {
        S.o01skGo = S.run.status === "running";
        return simRead(K, i, S.run.id, 0);
      } /* similar-wire S4: the same run, by its id; never a second */
      /** @param {number} from @returns {Promise<void>} */
      const page = from =>
        fetch(`/api/v3/people-search/run/${encodeURIComponent(String(S.run?.id))}?from=${from}&count=1000`)
          .then(r => (r.ok ? r.json() : null))
          .then((/** @type {RunAnswer | null} */ j) => {
            if (!j || !Array.isArray(j.people)) return;
            S.runId = j.runId;
            S.runAt = j.at;
            S.runP = { ...j.progress, status: j.status, ...rnRun(j) };
            if (j.line) S.runLine = j.line;
            addRunPeople(
              K,
              i,
              j.people,
              from === 0 && !S.people.length,
              j.runId
            ); /* R3a: the saved lines stay; the run's people not listed join them */
            if (document.querySelector("#view .scr.v-o01-searches")) again(K);
            if (j.people.length && from + j.people.length < (j.progress?.taken || 0))
              return page(from + j.people.length);
            if (j.status !== "running") {
              const z = zeroOf(S.runP);
              if (z && (!S.pdlMiss || S.pdlMiss.t === "none" || S.pdlMiss.t === "zero")) {
                S.pdlMiss = z;
                if (document.querySelector("#view .scr.v-o01-searches")) again(K);
              }
            } /* K5 after a reload */
            earlier(K, i, j.runId, !(Number((j.progress || {}).taken) > 0));
            if (j.status === "running" && R.runGo !== false && !(R.run && R.run.s === i)) askMore(K, i, j.runId);
          })
          .catch(() => {});
      page(0);
    }
    /* Their ids: the ones this page kept (run.prev) and, when the latest run kept nobody, the ones the server finds
     for it (GET people-search/runs/:id: the same caller, criteria and widen, started before it; a search saved before this change has no run.prev). Each
     earlier run is read back by GET run/:id (stored documents, no vendor call); a person already listed is not added twice. */
    function earlier(
      /** @type {App} */ K,
      /** @type {number} */ i,
      /** @type {string | null | undefined} */ runId,
      /** @type {boolean} */ ask
    ) {
      /* ask: the server is asked only when the latest run kept nobody (the case of K10); otherwise run.prev alone */
      const M = model(K),
        S = M.L[i];
      if (!S || !runId) return;
      const read = (/** @type {string[]} */ ids) =>
        [...new Set(ids)]
          .filter(x => typeof x === "string" && x && x !== runId)
          .slice(-20)
          .forEach(
            /* R3b: the newest 20 */ x =>
              fetch(`/api/v3/people-search/run/${encodeURIComponent(x)}?from=0&count=1000`)
                .then(r => (r.ok ? r.json() : null))
                .then(q => {
                  if (!q || !Array.isArray(q.people) || !q.people.length) return;
                  addRunPeople(K, i, q.people, false, q.runId || x);
                  if (document.querySelector("#view .scr.v-o01-searches")) again(K);
                })
                .catch(() => {})
          );
      const mine = (S.runPrev || []).slice();
      if (!ask) return read(mine);
      fetch(`/api/v3/people-search/runs/${encodeURIComponent(runId)}`)
        .then(r => (r.ok ? r.json() : null))
        .catch(() => null)
        .then((/** @type {{ runs?: unknown[] } | null} */ e) => {
          const found =
            e && Array.isArray(e.runs) ? e.runs.filter(/** @returns {x is string} */ x => typeof x === "string") : [];
          if (found.length) {
            const old = found.slice().reverse();
            S.runPrev = [...(S.runPrev || []).filter(x => !old.includes(x)), ...old].slice(-20);
            if (S.run) {
              S.run.prev = S.runPrev.slice();
              put(K, S, ["run"]);
            }
          }
          read(S.runPrev?.length ? S.runPrev : [...mine, ...found.slice().reverse()]);
        });
    }
    /* J30.5: a Find similar search says what it is: its seeds by name, its depth, its cap, and the step its run is at (the First search) */
    const simFact = (/** @type {App} */ K, /** @type {SearchRec} */ S) => {
      const sim = simOf(K, S);
      if (!sim) return "";
      const names = sim.seeds
        .map(z =>
          z && z.t === "p"
            ? (K.P.find(p => p && p.id === z.id) || {}).name || z.name || ""
            : z && z.t === "li"
              ? "a profile address"
              : (z && z.name) || ""
        )
        .filter(Boolean);
      const st = S.o01skGo
        ? "running"
        : S.run && S.run.kind === "similar"
          ? S.run.status === "failed"
            ? "stopped"
            : "done"
          : "not run yet";
      return `<span data-sr-sim>Similar search from ${K.esc(names.join(", ") || "no profile")}, depth ${Number(sim.depth) || 4}, at most ${fmtN(Number(sim.max) || Number(S.max) || 100)} people</span><i class="o01sr-dt">·</i><span data-sr-simstep>First search ${st}</span>`;
    };
    const fmtN = (/** @type {number} */ n) => Number(n).toLocaleString("en-GB");
    /* a person of a similar search: the whole place and the languages, the two things each level of its run checks */
    const simPlace = (/** @type {App} */ K, /** @type {Person} */ p) => {
      const L = (p.languages || []).map(l => str(l && typeof l === "object" ? l.name : l)).filter(Boolean);
      return K.esc([str(p.location) || "Place not stated", L.length ? L.join(", ") : ""].filter(Boolean).join(" · "));
    };
    function one(/** @type {App} */ K, /** @type {Needs} */ X, /** @type {Model} */ M, /** @type {string} */ st) {
      if (R.sel == null) return ""; /* the caller opens a search first */
      {
        const S0 = R.sel != null ? M.L[R.sel] : null;
        if (S0 && S0.runLost) {
          /* no answer came on this page: asked again when pressed or opened again, never by a draw */
        } else if (
          S0 &&
          S0.run &&
          S0.run.id &&
          (!S0.people.length || S0.listCut) &&
          !S0.o01skGo &&
          !(R.run && R.run.s === R.sel)
        )
          loadRun(K, R.sel);
        else if (
          S0 &&
          S0.runKey &&
          !(S0.run && S0.run.id) &&
          !S0.people.length &&
          !S0.o01skGo &&
          !(R.run && R.run.s === R.sel) &&
          okOf(K, S0)
        ) {
          startRun(K, R.sel, 0);
          askPDL(K, R.sel, false, S0.runKey);
        } else if (S0 && S0.readAt) readOn(K, R.sel);
      }
      if (R.conf || !okOf(K, M.L[R.sel])) return confirmView(K, X, M, M.L[R.sel]);
      const S = M.L[R.sel],
        all0 = rowsOf(K, S),
        sel = R.person != null ? per(K, R.person) : null,
        run = R.run,
        running = !!(run && run.s === R.sel);
      const crit = critOf(K, S),
        nt = all0.filter(p => R.tick.has(pid(K, p))).length,
        R0 = R.seg === "out" ? { ...R, seg: "all" } : R,
        FL = O01SRC.filters(all0, R0, { inNeed: p => inNeed(K, p) }),
        nNm = all0.filter(nm).length,
        nOut = all0.filter(p => isOut(K, p)).length,
        rows = (r0 => (R.seg === "out" ? r0.filter(p => isOut(K, p)) : r0))(
          R.o01skNm && nNm ? FL.rows.filter(nm) : FL.rows
        ); /* K7: the chip shows the people who do not match */
      const wdOn = !running && isWd(S) && S.at != null,
        shown = running ? rows.slice(0, run.read) : rows,
        skel = running ? Math.max(0, run.tot - run.read) : wdOn && R.wdRun.size ? 5 : 0;
      const dot = `<i class="o01sr-dt">·</i>`,
        facts = [
          S.sentence && !S.named ? `<span data-sr-from>From a sentence</span>` : "",
          simFact(K, S),
          `<span>${K.esc(String(S.src).replace(/\bCrm\b/g, "CRM"))}</span>`,
          `<span>${K.esc(S.sched)}</span>`,
          `<span data-lastrun>${/^not run/i.test(S.last || "") || !S.last ? "Not run yet" : "Last run " + K.esc(S.last.replace(/^(Today|Yesterday)\b/, w => w.toLowerCase()))}</span>`,
          S.f.rep !== "once" && !S.paused && !S.draft ? `<span>Next run ${K.esc(nextOf(S.f))}</span>` : ""
        ]
          .filter(Boolean)
          .join(dot);
      const head = `<section class="card o01sr-sh1 o01sr-hd2">${K.arg && K.arg("from") === "need" ? `<button type="button" class="btn o01nsx-back" data-nsx-back aria-label="Back to the need" data-tip="Back to the need's Searches tab">${K.ic("minimize-2")}<span>Back to the need</span></button>` : ""}<span class="tile o01sr-src o01sr-glass" data-sr-headtile data-tip="${K.esc(String(S.src).replace(/\bCrm\b/g, "CRM"))}">${K.ic("search")}</span><div class="tt">${R.ren ? `<input class="o01sr-ren" data-sr-name ${(O01SNAME ? O01SNAME(S) : S.name) === S.name ? `value="${K.esc(S.name)}"` : `value="" placeholder="${K.esc(O01SNAME ? O01SNAME(S) : S.name)}"`} maxlength="80" aria-label="Name of the search">` : `<h1 title="${K.esc(O01SNAME ? O01SNAME(S) : S.name)}">${K.esc(O01SNAME ? O01SNAME(S) : S.name)}</h1>`}
        <small class="o01sr-facts">${facts}</small></div>
      <span class="sp"></span>${stPill(K, S, R.sel)}
      ${S.at != null ? `<button class="btn icon" data-sr-ren data-tip="Rename">${K.ic("pencil")}</button><button class="btn icon" data-sr-dup data-tip="Duplicate">${K.ic("copy")}</button><button class="btn icon" data-sr-arch data-tip="Archive">${K.ic("archive")}</button>` : ""}
      ${S.draft ? `<button class="btn" disabled data-tip="Save to the need: possible once it finds people">${K.ic("bookmark")}<span class="lbl">Save to the need</span></button>` : `<button class="btn" data-sr-sched="${R.sel}">${K.ic("calendar-clock")}<span class="lbl">Schedule</span></button>${S.f.rep === "once" ? "" : `<button class="btn icon" data-sr-pause="${R.sel}" data-tip="${S.paused ? "Resume" : "Pause"}">${K.ic(S.paused ? "rotate-cw" : "pause")}</button>`}`}
      ${running ? `<button class="btn" data-sr-stop>${K.ic("square")}Stop</button>` : S.o01skGo ? `<button class="btn" data-run-stop data-o01sk-going>${K.ic("square")}Stop</button>` : `<button class="btn pri" data-sr-runnow="${R.sel}">${K.ic("play")}Run now</button>`}</section>`;
      /* the criteria: one line at rest, rows in place when opened; the notes of the old block only when opened */
      const S2 = crit === S.crit ? S : { ...S, crit },
        nSug = aiUns(S).length;
      const sugRow = nSug
        ? `<div class="o01sr-cr2" data-cl-row="sug"><span class="lab">${K.ic("users")}${K.esc([...new Set(aiUns(S).map(u => (X.groups.find(x => x.id === u.field) || { l: u.field }).l))].join(", "))}</span><span class="vals">${aiUns(
            S
          )
            .map((u, i) => {
              const g = X.groups.find(x => x.id === u.field) || { l: u.field };
              return `<span class="o01sr-v sug" data-ai-sug="${i}"><button class="o01sr-v-k" data-ai-keep="${i}" data-tip="Keep it: searched from the next run">${u.side === "exc" ? K.ic("ban") : K.ic("plus")}${K.esc(g.l)}: ${K.esc(u.value)}</button><button class="o01sr-v-x" data-ai-not="${i}" aria-label="Not this" data-tip="Not this">${K.ic("x")}</button></span>`;
            })
            .join(
              ""
            )}${[...new Set(aiUns(S).map(u => u.field))].map(id => aiShare(K, S, id)).join("")}<span class="muted o01sr-sgn" data-tip="Not searched until you keep one">Suggested for ${K.esc((aiUns(S)[0] || {}).words || "this search")}: click one to use it</span></span></div>`
        : ""; /* part D: a thin field waiting as a suggestion keeps its share text */
      const cbar = R.clOpen
        ? O01SRL.rows(K, X, S2, {
            R,
            tag: (/** @type {string} */ id, v) => aiTag(S, id, v),
            share: (/** @type {string} */ id) => aiShare(K, S, id),
            when: (/** @type {string} */ id) => whenLabel(K, S, id),
            extra: (/** @type {string} */ id) => (id === "titles" ? empChip(K, S, id, true) + aiResearch(K, S) : ""),
            sug: sugRow,
            notes: `${aiEval(K, S, "one")}${aiReasons(K, S)}${aiLine(K, S)}`
          })
        : O01SRL.line(K, X, S2, { nSug });
      const notScored = !X.critOK() && rows.length > 0,
        later = !!(MY().later || {})[S.at != null ? "s" + S.at : S.k];
      const dock = !!sel || !!R.critPan;
      let body;
      if (S.k === "e" && !S.people.length) {
        const tot = (S.loosen || []).filter((_, i) => R.loosen.has(i)).reduce((a, l) => a + l[5], 0),
          mx = Math.max(...(S.loosen || []).map(l => l[5]));
        body = `<section class="card o01sr-em"><div class="o01sr-emh"><span class="o01sr-emi">${K.ic("search-x")}</span><div><h2>No one matches these ${S.crit.length} search criteria</h2><small>Last run ${K.esc(S.last.toLowerCase())} in ${APPSERVICE.search} · ${S.near} people pass 5 of the 6</small></div></div>
        <div class="o01sr-lh"><b>What to loosen</b><small>People each change brings back, counted in ${APPSERVICE.search} without running the search</small></div>
        ${(S.loosen || []).map((l, i) => `<label class="o01sr-lo ${R.loosen.has(i) ? "on" : ""}" style="--i:${i}"><input type="checkbox" data-sr-lo="${i}" ${R.loosen.has(i) ? "checked" : ""}><span class="o01sr-lof">${K.ic(l[1])}${K.esc(l[2])}</span><span class="o01sr-lov"><s>${K.esc(l[3])}</s>${K.ic("arrow-right")}<b>${K.esc(l[4])}</b></span><span class="o01sr-lob"><i style="width:${Math.round((l[5] / mx) * 100)}%"></i></span><b class="num o01sr-lon">+${l[5]}</b></label>`).join("")}
        <div class="o01sr-emf"><span class="muted">${K.ic("info")}Too few people: turn a narrow search criterion into an assessment criterion</span><span class="sp"></span><span class="o01sr-tot">About <b class="num" data-sr-tot>${tot}</b> people</span><button class="btn pri" data-sr-loosego ${R.loosen.size ? "" : "disabled"}>${K.ic("play")}Loosen ${R.loosen.size} and run</button></div></section>`;
      } else if (lzEmpty(S, running)) {
        body = lzBlock(K, X, S);
      } else {
        rdAuto(K, S, running); /* renidly-full F1 */
        const nw = rows.filter(S.isNew).length,
          nIn = all0.filter(p => !isOut(K, p)).length;
        const meta = `${S.runLine && !runLine(K, S) ? `<span class="o01sr-place" data-run-place>${K.ic("info")}${K.esc(S.runLine)}</span>` : ""}${wdOn ? wdTotals(K, M, S) : running ? "" : `${missOf(S) ? `${S.mine || missOf(S)?.t === "none" || missOf(S)?.t === "zero" ? "" : `<span class="o01sr-smp">sample</span>`}${above(S) ? "" : missLine(K, S)}` : S.pdl ? `<span class="o01sr-pdl" data-pdl data-tip="${rnOf(S) ? "Live profiles, read by the server from " + RNFULL : `Live profiles, read by the server from ${APPSERVICE.search}`}">${K.ic("database")}${S.pdl.n} real profiles from the paid people search</span>` : S.src === "Moonshine" ? `<span>${K.ic("users")}${rows.length} of ${K.P.length} people in ${K.esc(APPBRAND.name)} match</span>` : M.real && S.src === "CRM" ? (X.crm.available ? `<span data-crm-state>${K.ic("database")}CRM, ${S.btotal || 0} found${S.bq ? ` for "${K.esc(S.bq)}"` : ""}</span>` : `<span data-crm-state>${K.ic("database")}The CRM did not answer${X.crm.reason ? ": " + K.esc(X.crm.reason) : ""}</span>`) : M.real ? `<span>Needs a connected ${S.src === "CRM" ? "CRM" : APPSERVICE.searchName} account</span>` : `<span class="o01sr-smp">sample</span><span>Needs a connected ${S.src === "CRM" ? "CRM" : APPSERVICE.searchName} account</span>`}${missOf(S) ? "" : `<span>${all0.length} of ${Math.max(S.pool || 0, all0.length)} evaluated</span>`}${nw ? `<span class="o01sr-nd"><i class="o01new"></i>${nw} new</span>` : ""}${S.hidden ? `<span data-tip="Contacted in the last 90 days">${K.ic("shield")}${S.hidden} left out by the rules of contact</span>` : ""}`}`;
        body = `<section class="card o01ptw big o01sr-res"><div class="mh"><h3>People</h3>${running ? `<span class="cntb o01sr-rdc"><b data-sr-count>${run.read}</b> of ${run.tot} read</span>` : `<span class="cntb" data-sr-count>${rows.filter(p => !isOut(K, p)).length}</span>`}
          ${running ? `<span class="o01sr-prog" data-tip="Reading the new profiles"><i style="width:${Math.round((run.read / run.tot) * 100)}%"></i></span>` : `<span class="o01sr-fl2" data-sr-filters>${nmChip(K, outTab(K, O01SRC.bar(K, R0, FL.n), nOut), nNm)}</span>`}${runLine(K, S)}
          ${R.chg === 1 && S.k === "a" ? `<span class="chip sm o01sr-chc">${K.ic("sparkles")}Changed by the chat<button data-sr-undo data-tip="Undo">${K.ic("undo-2")}</button></span>` : ""}<span class="sp"></span>
          ${
            nt
              ? `<span class="o01selb"><b class="num">${nt}</b>selected${R.askSel ? `<span class="o01sr-ask" data-ask-add>Some of them fail a must-have. Add anyway?<button class="btn sm pri" data-sr-addsel-yes>Add anyway</button><button class="btn sm" data-sr-add-no>Cancel</button></span>` : `<button class="btn sm pri" data-sr-addsel>${K.ic("bookmark")}Add to the need</button>`}${[...R.tick].some(i => dnc(K, per(K, i))) ? `<button class="btn sm" disabled data-tip="A person marked Do not contact is never put in a sequence">${K.ic("workflow")}Add to a sequence</button>` : `<button class="btn sm" data-sr-seq>${K.ic("workflow")}Add to a sequence</button>`}${(n =>
                  n ? `<button class="btn sm" data-rn-bulk>${K.ic("mail")}Get full info (${n})</button>` : "")(
                  [...R.tick].filter(i => {
                    const q = per(K, i);
                    return q && q.vendor === "renidly";
                  }).length
                )}<button class="btn icon sm" data-sr-untick data-tip="Clear the selection">${K.ic("x")}</button></span>`
              : `<label class="o01in o01pf">${K.ic("search")}<input data-sr-find placeholder="Find a person" value="${K.esc(R.find)}"></label><span class="o01sr-cmw"><span class="muted o01sr-cout" data-sr-colsout hidden></span><button class="btn sm" data-sr-cols aria-expanded="${!!R.colsOpen}">${K.ic("columns-3")}Columns</button>${R.colsOpen ? colsMenu() : ""}</span><button class="btn sm" data-sr-export>${K.ic("download")}Export</button>`
          }</div>
        ${M.real && S.src === "CRM" ? (O01SO && O01SO.best(K, S) ? O01SO.bar(K, S) : crmBar(K, S)) : ""}${stripOf(K, X, S, running)}${notScored && !later && !running && !R.critPan ? O01SRS.bar(K, nIn) : ""}${running ? `<div class="o01sr-steps"><span class="ok">${K.ic("circle-check")}<b>Search ${K.esc(String(S.src).replace(/\bCrm\b/g, "CRM"))}</b><small>${rows.length} ${rows.length === 1 ? "person" : "people"} found</small></span><i></i><span class="on"><i class="o01sr-spin"></i><b>Read the new profiles</b><small>${run.read} of ${run.tot}</small></span><i></i><span>${K.ic("circle-dashed")}<b>Score on ${X.model.crit.length} criteria</b><small>Then mark the new people</small></span></div>` : ""}
        ${notUsed(K, S)}${zeroLine(K, S)}${table(K, X, M, S, shown, sel, skel, dock)}
        <div class="o01sr-foot"><span class="o01sr-meta">${meta}</span><span class="sp"></span>${moreLine(K, S, running)}<span class="muted" data-sr-lines>${rows.length === all0.length ? `Lines 1 to ${all0.length} of ${all0.length}` : `Lines 1 to ${rows.length} of ${all0.length}`}</span></div></section>`;
      }
      if (!sel) R.pvLast = null; /* the panel shut: the next person opened fades in and starts at the top */
      const side = sel
        ? personPanel(K, X, M, S, sel, rows) + (R.full ? fullProfile(K, X, S, sel) : "")
        : R.critPan
          ? O01SRS.panel(K, X, S, nIn0(K, S))
          : "";
      return `<div class="o01 o01sr o01sr-one o01sr-v2 ${R.quiet ? "o01sr-q" : ""} ${R.fillRings ? "o01sr-fill" : ""}">${head}${cbar}${wdOn && body.includes("o01sr-res") ? widenRow(K, S) : ""}
      <div class="o01sr-split ${side ? "dock" : ""}"><div class="o01sr-main">${body}</div>${side ? `<div class="o01sr-side ${R.critPan && !sel ? "o01sr-cps" : ""}">${side}</div>` : ""}</div></div>${R.fd ? fieldSheet(K, X, S) : ""}`;
    }
    /* search-keep K7: "N not matching" right after "In the need" (the end of the All, New, In the need group); a click shows them alone, again shows all */
    const outTab = (/** @type {App} */ K, /** @type {string} */ bar, /** @type {number} */ n) => {
      const k = bar.indexOf("</span>"),
        b2 = `<button class="${R.seg === "out" ? "on" : ""}" data-sr-seg="out" aria-pressed="${R.seg === "out"}">Out <small class="num">${n}</small></button>`;
      return k < 0 ? bar + b2 : bar.slice(0, k) + b2 + bar.slice(k);
    };
    const nmChip = (/** @type {App} */ K, /** @type {string} */ bar, /** @type {number} */ n) => {
      if (!n) return bar;
      const c = `<button class="o01sk-nm ${R.o01skNm ? "on" : ""}" data-o01sk-nm aria-pressed="${!!R.o01skNm}" data-tip="Their full record misses a required keyword group or language: kept, ranked last">${K.ic("circle-alert")}${nf(n)} not matching</button>`;
      const k = bar.indexOf("</span>");
      return k < 0 ? bar + c : bar.slice(0, k + 7) + c + bar.slice(k + 7);
    };
    /* change 3: "100 of 3,995 people read" and "Read 100 more" when the search found more than the run took */
    const moreLine = (/** @type {App} */ K, /** @type {SearchRec} */ S, /** @type {boolean} */ running) => {
      const p = S.runP || {},
        f = Number(p.found),
        t = Number(p.taken);
      if (
        p.found == null ||
        !Number.isFinite(f) ||
        /* search-keep: a found unknown (renidly) is no "0 of 0" */ !Number.isFinite(t) ||
        !p.done ||
        running
      )
        return "";
      const n = (/** @type {number} */ v) => v.toLocaleString("en-US");
      return `<span class="o01sr-rm" data-run-read>${n(t)} of ${n(f)} people read</span>${f > t && t < O01RUNMAX && S.runId ? /* G4 */ `<button class="btn sm" data-sr-more>${K.ic("plus")}Read ${Math.min(100, f - t, 1000 - t)} more</button>` : ""}`;
    };
    /* change 2: what the limits of the people search left out of the keywords */
    const cutText = (/** @type {{ groups: number, words: number, long: number }} */ c) => {
      const pl = (/** @type {number} */ n, /** @type {string} */ a, /** @type {string} */ b) =>
        `${n} ${n === 1 ? a : b}`;
      return `Left out by the limits of the people search (8 groups, 40 words a group, 60 characters a word): ${[c.groups ? pl(c.groups, "group", "groups") : "", c.words ? pl(c.words, "word", "words") : "", c.long ? pl(c.long, "word too long", "words too long") : ""].filter(Boolean).join(", ")}.`;
    };
    const nIn0 = (/** @type {App} */ K, /** @type {SearchRec} */ S) => rowsOf(K, S).filter(p => !isOut(K, p)).length;

    /* the panel docked beside the list ends at the bottom of the window, wherever the list starts (it sits under the head and the criteria) */
    function fitSide() {
      const sd = q1(document, "#view .o01sr-v2 .o01sr-side"),
        sc = q1(document, "#view .scr");
      if (!sd || !sc) return;
      const top = Math.max(sd.getBoundingClientRect().top, sc.getBoundingClientRect().top);
      sd.style.setProperty("--sh", Math.max(300, Math.round(innerHeight - top - 16)) + "px");
    }
    /* the criteria line at rest shows whole chips only; the others are counted on Edit ("Edit, 2 more") */
    function fitLine(/** @type {HTMLElement} */ root) {
      const gs = q1(root, ".o01sr-crl-gs");
      if (!gs) return;
      const ch = qa(gs, ":scope > *");
      ch.forEach(c => {
        c.hidden = false;
      });
      const lim = gs.getBoundingClientRect().right + 0.5,
        hid = ch.filter(c => c.getBoundingClientRect().right > lim);
      hid.forEach(c => {
        c.hidden = true;
      });
      const e = q1(root, ".o01sr-crl:not(.open) .o01sr-crl-e");
      if (e) e.textContent = hid.length ? `Edit, ${hid.length} more` : "Edit";
    }
    /* ---------------- what to loosen, for a search whose run found nobody ----------------
     The changes come from the search's own criteria: a place widened to its country, a required skill made an assessment criterion,
     the minimum years lowered, a language left out, a job title, keyword, industry or company left out. Each is counted alone by the
     people search's count (POST people-search/count: a number only, nothing spent). The 4 that bring most are shown; the one that
     brings most is ticked, then the one that brings most beside it; the total is the count of the search with the ticked changes. */
    /** @type {{ [id: string]: string }} */
    const LZ_SAY = {
      titles: "Any job title",
      key: "No keyword",
      ind: "Any industry",
      comp: "Any company",
      lang: "Any language"
    };
    function lzChanges(/** @type {Needs} */ X, /** @type {SearchRec} */ S) {
      /** @type {LzChange[]} */
      const out = [];
      /** @returns {Partial<SearchField> & { l: string, ic: string }} */
      const G = (/** @type {string} */ id) => X.groups.find(g => g.id === id) || { l: id, ic: "list-checks" };
      const txt = (/** @type {unknown[]} */ a) => a.map(str).filter(Boolean).join(", ");
      S.crit.forEach(c => {
        if (!c || !c.id || c.id === "rules" || !(c.inc || []).length) return;
        const g = G(c.id),
          base = { id: c.id, ic: g.ic, l: g.l, from: txt(c.inc) };
        if (c.id === "loc") {
          const to = [...new Set(c.inc.map(v => str(String(v).split(",").pop())).filter(Boolean))];
          if (to.join("|").toLowerCase() !== c.inc.map(str).join("|").toLowerCase())
            out.push({ ...base, to: txt(to), inc: to });
        } else if (c.id === "skills")
          out.push({
            ...base,
            from: base.from + ", required",
            to: base.from + ", as an assessment criterion",
            inc: null
          });
        else if (c.id === "years") {
          const lo =
            Array.isArray(c.range) && Number.isFinite(Number(c.range[0]))
              ? Number(c.range[0])
              : Number((String(c.inc[0]).match(/\d+/) || [])[0]);
          if (!(lo > 0)) return;
          const n = Math.max(0, Math.floor((lo * 2) / 3)),
            hi = Array.isArray(c.range) && c.range[1] != null ? +c.range[1] : null;
          out.push({
            ...base,
            to: hi != null && hi < (g.max || 30) ? `${n} to ${hi} years` : `${n} years or more`,
            inc: [hi != null && hi < (g.max || 30) ? `${n} to ${hi} years` : `${n} years or more`],
            range: [n, hi]
          });
        } else if (c.id === "lang" && c.inc.length > 1)
          out.push({ ...base, to: txt(c.inc.slice(0, -1)), inc: c.inc.slice(0, -1) });
        else if (LZ_SAY[c.id]) out.push({ ...base, to: LZ_SAY[c.id], inc: null });
      });
      return out;
    }
    /** @param {SearchCrit[]} crit @param {LzChange[]} chs @returns {SearchCrit[]} */
    const lzApply = (crit, chs) =>
      chs.reduce((cr, ch) => {
        const inc = ch.inc;
        return inc == null
          ? cr.filter(c => c.id !== ch.id)
          : cr.map(c => (c.id === ch.id ? { ...c, inc: [...inc], ...(ch.range ? { range: [...ch.range] } : {}) } : c));
      }, crit);
    /* the free count of the search with these changes: a number, or null when the people search gives none */
    const lzCount = (/** @type {SearchRec} */ S, /** @type {LzChange[]} */ chs) =>
      fetch("/api/v3/people-search/count", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ criteria: pdlBody({ ...S, crit: lzApply(S.crit, chs) }).criteria })
      })
        .then(r => (r.ok ? r.json() : null))
        .then((/** @type {RunAnswer | null} */ j) =>
          j && Number.isFinite(Number(j.total)) && j.total !== null ? Number(j.total) : null
        )
        .catch(() => null);
    const lzEmpty = (/** @type {SearchRec} */ S, /** @type {boolean} */ running) =>
      S && S.k !== "e" && S.mine && !running && !(S.people || []).length && !!S.pdlMiss && S.pdlMiss.t === "none";
    const lzRedraw = (/** @type {App} */ K) => {
      if (document.querySelector("#view .scr.v-o01-searches")) again(K);
    };
    function lzStart(/** @type {App} */ K, /** @type {Needs} */ X, /** @type {SearchRec} */ S) {
      const all = lzChanges(X, S);
      /** @type {NonNullable<SearchRec["lz"]>} */
      const z = { list: [], tick: new Set(), tot: null, busy: true };
      S.lz = z;
      if (!all.length) {
        z.busy = false;
        return z;
      }
      Promise.all(all.map(ch => lzCount(S, [ch]))).then(async ns => {
        if (S.lz !== z) return;
        z.list = all
          .map((ch, k) => ({ ...ch, n: ns[k] }))
          .map(/** @returns {[LzChange, number]} */ (ch, k) => [ch, k])
          .sort((a, b) => (b[0].n || 0) - (a[0].n || 0) || a[1] - b[1])
          .slice(0, 4)
          .map(x => x[0]);
        if (z.list.length) z.tick.add(0);
        if (z.list.length > 1) {
          const two = await Promise.all(z.list.map((ch, k) => (k ? lzCount(S, [z.list[0], ch]) : Promise.resolve(-1))));
          if (S.lz !== z) return;
          let b = 1;
          two.forEach((n, k) => {
            if (k && (n || 0) > (two[b] || 0)) b = k;
          });
          z.tick.add(b);
          z.tot = two[b];
        } else z.tot = z.list.length ? (z.list[0].n ?? null) : null;
        z.busy = false;
        lzRedraw(K);
      });
      return z;
    }
    function lzTotal(/** @type {App} */ K, /** @type {SearchRec} */ S) {
      const z = S.lz;
      if (!z) return;
      const chs = z.list.filter((_, k) => z.tick.has(k));
      z.tot = null;
      z.busy = true;
      lzRedraw(K);
      lzCount(S, chs).then(n => {
        if (S.lz !== z) return;
        z.tot = n;
        z.busy = false;
        lzRedraw(K);
      });
    }
    function lzBlock(/** @type {App} */ K, /** @type {Needs} */ X, /** @type {SearchRec} */ S) {
      const z = S.lz || lzStart(K, X, S),
        mx = Math.max(1, ...z.list.map(l => l.n || 0)),
        nt = z.tick.size;
      return `<section class="card o01sr-em" data-sr-lzs><div class="o01sr-emh"><span class="o01sr-emi">${K.ic("search-x")}</span><div><h2>No one matches these ${S.crit.length} search criteria</h2><small>Last run ${K.esc(String(S.last || "").toLowerCase())} in ${APPSERVICE.search}</small></div></div>
        <div class="o01sr-lh"><b>What to loosen</b><small>People each change brings back, counted in ${APPSERVICE.search} without running the search</small></div>
        ${z.busy && !z.list.length ? `<p class="muted">Counting the people each change brings back</p>` : !z.list.length ? `<p class="muted">No search criterion to loosen: change the criteria of the search</p>` : ""}
        ${z.list.map((l, i) => `<label class="o01sr-lo ${z.tick.has(i) ? "on" : ""}" style="--i:${i}"><input type="checkbox" data-sr-lz="${i}" ${z.tick.has(i) ? "checked" : ""}><span class="o01sr-lof">${K.ic(l.ic)}${K.esc(l.l)}</span><span class="o01sr-lov"><s>${K.esc(l.from)}</s>${K.ic("arrow-right")}<b>${K.esc(l.to)}</b></span><span class="o01sr-lob"><i style="width:${Math.round(((l.n || 0) / mx) * 100)}%"></i></span><b class="num o01sr-lon">${l.n == null ? "?" : "+" + l.n}</b></label>`).join("")}
        ${z.list.length ? `<div class="o01sr-emf"><span class="muted">${K.ic("info")}Too few people: turn a narrow search criterion into an assessment criterion</span><span class="sp"></span><span class="o01sr-tot">About <b class="num" data-sr-tot>${z.tot == null ? "?" : z.tot}</b> people</span><button class="btn pri" data-sr-loosego ${nt && !z.busy ? "" : "disabled"}>${K.ic("play")}Loosen ${nt} and run</button></div>` : ""}</section>`;
    }
    /* "Loosen n and run": the ticked changes go into the search's criteria, are kept with it (loosened), and the search runs */
    function lzGo(/** @type {App} */ K, /** @type {Needs} */ X, /** @type {number} */ i) {
      const S = model(K).L[i],
        z = S && S.lz;
      if (!z || z.busy || !z.tick.size) return;
      const chs = z.list.filter((_, k) => z.tick.has(k));
      S.crit = lzApply(S.crit, chs);
      S.fields = fieldsOf(X, S.crit);
      S.loosened = [
        ...(S.loosened || []),
        ...chs.map(ch => ({ id: ch.id, from: ch.from, to: ch.to, n: ch.n, at: new Date().toISOString() }))
      ].slice(-20);
      S.lz = null;
      S.pdlMiss = null;
      put(K, S, ["fields", "loosened", "pdlMiss"]);
      R.person = null;
      startRun(K, i, 0);
      askPDL(K, i);
      K.toast(`Running with ${chs.length} change${chs.length > 1 ? "s" : ""}`);
    }
    /* ---------------- the run of a search ---------------- */
    const READ_MS = 650;
    function stopTimer() {
      if (TIMER) {
        clearInterval(TIMER);
        TIMER = null;
      }
    }
    /** @param {number} [read] */
    function startRun(/** @type {App} */ K, /** @type {number} */ i, read) {
      const M = model(K),
        S = M.L[i];
      stopTimer();
      R.run = { s: i, read: read || 0, tot: S.k === "e" ? 7 : Math.max(1, S.people.length) };
      if (S.k === "e") {
        S.people = M.top.slice(0, R.run.tot);
        S.found = R.run.tot;
        S.state = "Scheduled";
        S.isNew = () => true;
        S.pool = 26;
        S.last = clock();
        S.draft = false;
        S.crit = S.crit
          .map(g => (g.id === "loc" && R.loosen.has(0) ? { ...g, inc: ["Ghent and 80 km around"] } : g))
          .filter(g => !(g.id === "skills" && R.loosen.has(1)));
      }
      if (still()) return;
      /* the read-out's start is kept with the search: a page opened again while it goes on takes it up at its place (readOn) */
      S.readAt = Date.now() - (read || 0) * READ_MS;
      put(K, S, ["readAt"]);
      TIMER = setInterval(() => {
        if (!R.run || (K.state() === "loaded" && R.sel == null)) {
          stopTimer();
          return;
        }
        if (R.run.wait && R.run.read >= R.run.tot - 1)
          return; /* waiting for People Data Labs: the last line stays a skeleton */
        R.run.read++;
        if (R.run.read >= R.run.tot) {
          stopTimer();
          const T = M.L[R.run.s],
            first = !T.found || T.k === "e",
            nT = T.people.length;
          R.run = null;
          T.last = clock();
          T.found = nT;
          T.readAt = 0;
          put(K, T, ["last", "found", "readAt"]);
          const nIn = T.people.filter(p => inNeed(K, p)).length;
          T.fresh = nT - nIn;
          put(K, T, ["fresh"]);
          K.toast(
            `Run done: ${nT} ${nT === 1 ? "person" : "people"} read, ${nT - nIn} new, ${nIn} already in the need`
          );
        }
        if (document.querySelector("#view .scr.v-o01-searches")) again(K);
      }, READ_MS);
    }
    /* a read-out that was going when the page was opened again: it goes on from the row it had reached, then ends by itself */
    function readOn(/** @type {App} */ K, /** @type {number} */ i) {
      const S = model(K).L[i];
      if (!S || !S.readAt || S.o01skGo || (R.run && R.run.s === i) || !S.people.length) return;
      const n = Math.floor((Date.now() - S.readAt) / READ_MS);
      if (n < S.people.length) startRun(K, i, Math.max(0, n));
      else {
        S.readAt = 0;
        put(K, S, ["readAt"]);
      }
    }

    reg("o01-searches", {
      title: "Searches",
      icon: "search",
      nav: "o01-searches",
      states: [
        ["loaded", "The searches of the need"],
        ["schedule", "The schedule of a search"],
        ["one", "One search with its chat"],
        ["chat", "The chat changed the search"],
        ["person", "A person beside the list"],
        ["running", "A run in progress"],
        ["empty", "No result, what to loosen"],
        ["confirm", "The criteria of a new search"]
      ],
      crumbs: (/** @type {App} */ K) => {
        const n = data(K).open,
          M = model(K),
          S = R.sel != null ? M.L[R.sel] : null;
        return `<a data-go="o01-needs">Needs</a>${K.ic("chevron-right")}${n ? `<a data-go="o01-need">${K.esc(n.need || "Need")}</a>${K.ic("chevron-right")}` : ""}${!S ? `<b>Searches</b>` : `<a data-sr-back>Searches</a>${K.ic("chevron-right")}<b class="o01sr-crn" title="${K.esc(O01SNAME ? O01SNAME(S) : S.name)}">${K.esc(O01SNAME ? O01SNAME(S) : S.name)}</b>`}`;
      },
      acts: (/** @type {App} */ K) =>
        `<button class="btn pri" data-go="o01-search">${K.ic("plus")}<span class="lbl">New search</span></button>`,
      html(/** @type {App} */ K, st) {
        const X = data(K),
          M = model(K);
        if (!R.init) {
          R.init = 1;
          (MY().added || []).forEach(id => {
            const i = K.P.findIndex(p => p.id === id);
            if (i > -1) R.added.add(i);
          });
        }
        if (st !== R.last) {
          R.last = st;
          stopTimer();
          Object.assign(R, {
            clOpen: false,
            clAdd: null,
            kwAdd: null,
            kwAll: new Set(),
            offAll: false,
            critPan: false,
            seg: "all",
            tg: new Set(),
            colsOpen: false,
            fillRings: false,
            wdMore: false,
            outOpen: false,
            askAdd: null,
            askSel: false,
            full: false,
            conf: false,
            fd: null,
            ren: false,
            allc: false,
            sel: null,
            person: null,
            sched: null,
            draft: null,
            chg: 0,
            ask: "",
            more: [],
            tick: new Set(),
            find: "",
            run: null,
            sl: 0,
            top: 0,
            keep: false,
            quiet: false,
            sort: { k: "score", d: -1 }
          });
          if (st === "schedule" && M.L[0]) {
            R.sched = 0;
            R.draft = { ...M.L[0].f, n: 2, days: [0, 3], dom: 1 };
          }
          if (["one", "chat", "person", "running"].includes(st)) R.sel = 0;
          if (st === "chat") R.chg = 1;
          if (st === "person" && M.top[1]) R.person = pid(K, M.top[1]);
          if (st === "running" && M.L[0] && okOf(K, M.L[0])) startRun(K, 0, 6);
          if (st === "empty") {
            R.sel = 2;
            R.loosen = new Set([0, 1]);
          }
          if (st === "confirm") {
            const nd = X.openPlace(),
              mine = M.L.filter(
                S =>
                  S.at != null &&
                  !S.archived &&
                  (X.searches[S.at].need == null ? nd === 0 : X.searches[S.at].need === nd)
              );
            const S = mine.filter(S => !okOf(K, S)).pop() || mine.pop() || M.L[0];
            R.sel = M.L.indexOf(S);
            R.conf = true;
          }
          {
            const sq = new URLSearchParams(location.search).get("s"),
              j = sq != null && /^\d+$/.test(sq) ? M.L.findIndex(S => S.at === +sq && !S.archived) : -1;
            if (j > -1 && ["one", "chat", "person", "confirm"].includes(st)) {
              R.sel = j;
              R.person = st === "person" ? R.person : null;
            } else if (j > -1 && st === "loaded" && /^(one|confirm)$/.test((K.arg && K.arg("state")) || "")) {
              /* part D: a link that names a search (the Criteria screen's "Back to the search": state=one&s=N) opens on the list state of the kit; it opens that search */
              R.sel = j;
              R.person = null;
              R.conf = K.arg("state") === "confirm";
            }
          }
          if (R.goAt != null && st === "one") {
            const j = M.L.findIndex(S => S.at === R.goAt && !S.archived);
            R.goAt = null;
            if (j > -1) R.go = j;
          }
          if (R.go != null) {
            R.sel = R.go;
            R.go = null;
            R.conf = false;
            const S = M.L[R.sel];
            if (S.src === "Moonshine") runApp(K, S);
            else if (M.real && S.src === "CRM") O01SO && O01SO.best(K, S) ? O01SO.run(K, S) : crmRun(K, S, 1);
            else if (!(S.o01skGo || (R.run && R.run.s === R.sel))) {
              startRun(K, R.sel, 0);
              askPDL(K, R.sel);
            }
          }
          if (R.sel != null && !okOf(K, M.L[R.sel])) {
            stopTimer();
            R.run = null;
            R.person = null;
          }
        }
        if (R.sel != null && !M.L[R.sel]) {
          R.sel = null;
          R.conf = false;
          R.person = null;
        } /* real mode, first day: no search to open */
        if (R.sched != null && !M.L[R.sched]) R.sched = null;
        return R.sel == null ? list(K, X, M) : one(K, X, M, st) + (R.sched != null ? schedSheet(K, M.L[R.sched]) : "");
      },
      mount(/** @type {HTMLElement} */ root, /** @type {App} */ K) {
        const M = model(K),
          X = data(K);
        {
          const sc = q1(root, ".scr") || q1(document, "#view .scr");
          if (sc && SW.sc !== sc) {
            if (SW.sc && SW.on) SW.sc.removeEventListener("scroll", SW.on);
            SW.sc = sc;
            let raf = 0;
            SW.on = () => {
              if (!raf)
                raf = requestAnimationFrame(() => {
                  raf = 0;
                  swSlide();
                  fitSide();
                });
              clearTimeout(SW.lt);
              SW.lt = setTimeout(linesSeen, 150);
            }; /* part H (H11): the foot's lines are counted once the scroll rests, never inside a frame */
            sc.addEventListener("scroll", SW.on, { passive: true });
          }
          requestAnimationFrame(() => swSlide());
        } /* the window drawn by the page already sits at the kept scroll: it moves only when it does not cover the screen */
        /* The address names the search shown and its state (state=one or confirm, s=<place in X.searches>), so a reload shows the same
         results and creates nothing. The flags of the address (chrome, nostore, nopdl, store) are kept. */
        /* need-search (N6): drawn inside a need's Searches tab (O01SRHOST.on), the address is the need's own and is not rewritten here;
         opened full screen from a need (from=need), the address keeps it, so "Back to the need" is still there after a reload */
        if (!(O01SRHOST && O01SRHOST.on)) {
          const q = new URLSearchParams(location.search),
            S = R.sel != null ? M.L[R.sel] : null,
            keep = ["chrome", "nostore", "nopdl", "store", "from"]
              .filter(k => q.has(k))
              .map(k => "&" + k + "=" + encodeURIComponent(String(q.get(k))))
              .join("");
          const want =
            S && S.at != null
              ? `?view=o01-searches&state=${R.conf || !okOf(K, S) ? "confirm" : "one"}&s=${S.at}${keep}`
              : R.sel == null && q.has("s")
                ? `?view=o01-searches&state=${K.state() === "confirm" ? "loaded" : K.state()}${keep}`
                : null;
          if (want && want !== location.search) history.replaceState(null, "", location.pathname + want);
        }
        /* a new reading from data.js: when the person is in the search shown, save a person of the paid search with it and redraw quietly
         (open panel and full profile keep their scroll; several readings in a row give one redraw) */
        if (!__o01srJudge) {
          __o01srJudge = true;
          /** @type {ReturnType<typeof setTimeout> | undefined} */
          let tid;
          addEventListener("app:readings", e => {
            if (!document.querySelector("#view .scr.v-o01-searches")) return;
            /** @type {{ id?: string } | null} */
            const detail = e instanceof CustomEvent ? e.detail : null;
            const id = detail && detail.id,
              S = R.sel != null ? model(K).L[R.sel] : null;
            if (!S) return;
            const p = S.people.find(x => x && x.id === id);
            if (!p) return;
            if (p.pdl) decideAll(K, [p]);
            if (p.pdl && S.at != null) savePdl(K, S);
            clearTimeout(tid);
            tid = setTimeout(() => {
              if (document.querySelector("#view .scr.v-o01-searches")) again(K);
            }, 60);
          });
        }
        if (!__o01srOff) {
          __o01srOff = true;
          /* the crumb "Searches" and a line of the side menu that opens Searches (the open need's "Next run") show the list */
          document.addEventListener("click", e => {
            const b = evHit(e, "[data-sr-back], .side [data-go='o01-searches'], nav [data-go='o01-searches']");
            if (!b || !document.querySelector("#view .scr.v-o01-searches")) return;
            stopTimer();
            R.run = null;
            R.conf = false;
            R.sel = null;
            R.person = null;
            R.chg = 0;
            return K.redraw();
          });
        }
        const bw = q1(root, ".o01bw");
        if (bw) {
          bw.scrollLeft = R.sl;
          const sc = () => bw.classList.toggle("o01scd", bw.scrollLeft > 2);
          sc();
          bw.addEventListener("scroll", sc, { passive: true });
        }
        if (R.keep) {
          root.scrollTop = R.top;
          (R.inner || []).forEach((t, k) => {
            const e = t == null ? null : q1(root, INNER[k]);
            if (e && t != null) e.scrollTop = t;
          });
        }
        if (R.pvTop) {
          R.pvTop = false;
          const pb = q1(root, "aside.o01sr-pp .o01pb");
          if (pb) pb.scrollTop = 0;
        }
        R.keep = false;
        R.quiet = false;
        R.inner = null;
        /* The criteria strip at rest: each value chip is whole. A chip that does not fit on the line hides, and the group says how many more ("+2"); "All 8" opens them. */
        fitWiden(root);
        fitTot(root);
        fitLine(root);
        fitSide();
        O01SRC.fit(root);
        colsOut(root);
        linesSeen();
        critAnim(root);
        /* part H (H5): Enter on a focused row or contact mark docks the profile (nothing is sent); when the panel shuts, the focus goes back to the row */
        if (!__o01srKeys) {
          __o01srKeys = true;
          document.addEventListener("keydown", e => {
            if (e.key !== "Enter" || !document.querySelector("#view .scr.v-o01-searches")) return;
            const a = document.activeElement,
              row = a instanceof HTMLElement ? a.closest(".o01sr-res [data-sr-person]") : null;
            if (!(a instanceof HTMLElement) || !(row instanceof HTMLElement) || (a !== row && !a.matches(".o01sr-ci")))
              return;
            e.preventDefault();
            R.focusRow = row.dataset.srPerson;
            const tt = q1(row, ".who .t");
            if (tt) tt.click();
          });
        }
        if (R.focusRow != null && R.person == null) {
          const r0 = q1(root, `.o01sr-res [data-sr-person="${R.focusRow}"]`);
          R.focusRow = null;
          if (r0) r0.focus({ preventScroll: true });
        }
        root.addEventListener("click", e => {
          const t = evHit(e, "[data-wd-w],[data-wd-more],[data-wd-sim],[data-wd-simgo]"),
            S = R.sel != null ? M.L[R.sel] : null;
          if (!t) {
            if (R.wdMore && !evHit(e, "[data-wd-dd]")) {
              R.wdMore = false;
              again(K);
            }
            return;
          }
          if (!S) return;
          e.preventDefault();
          if (t.hasAttribute("data-wd-more")) {
            R.wdMore = !R.wdMore;
            return again(K);
          }
          if (t.hasAttribute("data-wd-sim") || t.hasAttribute("data-wd-simgo")) {
            const p = per(K, Number(t.dataset.wdSim != null ? t.dataset.wdSim : t.dataset.wdSimgo));
            if (p) widen(K, S, "similar", p.name || p.short || "", p);
            return;
          }
          if (t instanceof HTMLButtonElement && !t.disabled && t.dataset.kind && WK[t.dataset.kind])
            widen(K, S, t.dataset.kind, t.dataset.wdW ?? "", null);
        });
        askJudge(K, root);
        if (document.fonts && document.fonts.status !== "loaded")
          document.fonts.ready.then(() => {
            fitWiden(root);
            fitTot(root);
            fitLine(root);
          });
        if (!__o01srCols) {
          __o01srCols = true;
          let wide = innerWidth > COLW;
          addEventListener("resize", () => {
            const w = innerWidth > COLW;
            if (w !== wide) {
              wide = w;
              if (document.querySelector("#view .scr.v-o01-searches") && R.sel != null) again(K);
            }
          });
        }
        if (!__o01srFit) {
          __o01srFit = true;
          addEventListener("resize", () => {
            const r = q1(document, "#view .scr.v-o01-searches");
            if (r) {
              fitWiden(r);
              fitTot(r);
              fitLine(r);
              fitSide();
              O01SRC.fit(r);
            }
          });
        }
        const nm = oneOf(root, "[data-sr-name]", HTMLInputElement);
        if (nm) {
          const done = (/** @type {boolean} */ ok) => {
            if (!R.ren) return;
            R.ren = false;
            if (R.sel == null) return;
            const S = M.L[R.sel],
              v = nm.value.trim();
            if (ok && v && v !== S.name) {
              S.name = v;
              S.named = true;
              put(K, S, ["name", "named"]);
              K.toast(`Renamed: ${v}`);
            }
            again(K);
          };
          nm.addEventListener("keydown", e => {
            e.stopPropagation();
            if (e.key === "Enter") {
              e.preventDefault();
              done(true);
            } else if (e.key === "Escape") done(false);
          });
          nm.addEventListener("blur", () => done(true));
        }
        qa(root, "[data-sr-fadd]").forEach(inp => {
          if (!(inp instanceof HTMLInputElement)) return;
          inp.addEventListener("keydown", e => {
            e.stopPropagation();
            if (e.key !== "Enter") return;
            e.preventDefault();
            const v = inp.value.trim(),
              c = R.fd && R.fd.f[inp.dataset.srFadd ?? ""];
            if (!v || !c) return;
            if (!c.inc.includes(v)) c.inc.push(v);
            again(K);
          });
        });
        const SN = () => (R.sel != null ? M.L[R.sel] : null);
        const saveCrit = (/** @type {SearchRec} */ S) => {
          S.crit = S.crit.filter(x => x.inc.length || x.exc.length || x.range);
          S.fields = fieldsOf(X, S.crit);
          const kg = O01SRC.groups(S);
          if (S.fields.key && kg.length) {
            S.fields.key.groups = kg;
            S.fields.key.labels = (S.kgl || []).slice(0, kg.length);
          }
          if (S.fields.key && (S.kgo || []).length) S.fields.key.more = S.kgo;
          put(K, S, ["fields", "kg", "kgl", "kgf", "kgo"]);
        };
        const slot = (/** @type {SearchRec} */ S, /** @type {string} */ id) => {
          let c = S.crit.find(x => x.id === id);
          if (!c) {
            const g = X.groups.find(x => x.id === id) || { id, l: id, ic: "list-checks" };
            c = { id: g.id, l: g.l, ic: g.ic, inc: [], exc: [], range: null };
            S.crit.push(c);
          }
          return c;
        };
        const applyK = (/** @type {SearchRec} */ S, /** @type {KwState} */ st) => {
          O01SRL.norm(st);
          S.kg = st.kg;
          S.kgl = st.kgl;
          S.kgf = st.kgf;
          S.kgo = st.kgo;
          const c = slot(S, "key");
          c.inc = [...new Set(S.kg.flat())];
          saveCrit(S);
        };
        const setKg = (/** @type {SearchRec} */ S, /** @type {string[][]} */ kg) => {
          const st = O01SRL.kst(S);
          st.kg = kg;
          applyK(S, st);
        };
        const focusIn = (/** @type {string} */ q) =>
          setTimeout(() => {
            const f = q1(document, q);
            if (f) f.focus();
          });
        root.addEventListener("click", e => {
          const S = SN();
          if (!S) return;
          const t = evHit(
            e,
            "[data-cl-tog],[data-cl-del],[data-cl-add],[data-kw-del],[data-kw-add],[data-kw-newg],[data-kw-more],[data-kw-offer],[data-kw-gdel],[data-kw-offall],[data-sr-setcrit],[data-sr-later],[data-sr-more],[data-sr-critx],[data-sr-critok],[data-sr-seg],[data-sr-tg],[data-sr-cols],[data-sr-copy],[data-sr-skall]"
          );
          if (!t) {
            if (R.colsOpen && !evHit(e, "[data-cols-menu]")) {
              R.colsOpen = false;
              again(K);
            }
            return;
          }
          e.preventDefault();
          e.stopPropagation();
          const d = t.dataset;
          if (t.hasAttribute("data-cl-tog")) {
            {
              const l0 = q1(document, "#view [data-crit-line]");
              R.clFrom = l0 ? l0.getBoundingClientRect().height : null;
            }
            R.clOpen = !R.clOpen;
            R.clAdd = null;
            R.kwAdd = null;
            again(K);
            if (R.clOpen && t.hasAttribute("data-cl-key")) {
              const k = q1(document, '#view [data-crit-open] [data-cl-row="key"]');
              if (k) k.scrollIntoView({ block: "nearest" });
            }
            return;
          } /* part C2: "N to narrow" opens on the Keywords row */
          if (d.clDel != null) {
            const c = S.crit.find(x => x.id === d.clDel);
            if (!c) return;
            c.inc = c.inc.filter(x => x !== d.v);
            c.exc = c.exc.filter(x => x !== d.v);
            if (!c.inc.length) c.range = null;
            if (c.id === "key") {
              S.kg = null;
            }
            saveCrit(S);
            return again(K);
          }
          if (d.clAdd != null) {
            R.clAdd = d.clAdd;
            R.kwAdd = null;
            again(K);
            return focusIn("[data-cl-in]");
          }
          if (d.kwDel != null) {
            const kg = O01SRC.groups(S).map(g => g.slice()),
              i = +d.kwDel;
            if (kg[i]) kg[i] = kg[i].filter(w => w !== d.v);
            setKg(S, kg);
            return again(K);
          }
          if (d.kwAdd != null) {
            R.kwAdd = +d.kwAdd;
            R.clAdd = null;
            again(K);
            return focusIn("[data-kw-in]");
          }
          if (t.hasAttribute("data-kw-newg")) {
            R.kwAdd = O01SRC.groups(S).length;
            R.clAdd = null;
            again(K);
            return focusIn("[data-kw-in]");
          }
          if (d.kwMore != null) {
            R.kwAll?.add(+d.kwMore);
            return again(K);
          }
          if (d.kwOffer != null) {
            applyK(S, O01SRL.offer(O01SRL.kst(S), +d.kwOffer));
            return again(K);
          }
          if (d.kwGdel != null) {
            applyK(S, O01SRL.gdel(O01SRL.kst(S), +d.kwGdel));
            return again(K);
          }
          if (t.hasAttribute("data-kw-offall")) {
            R.offAll = true;
            return again(K);
          }
          if (t.hasAttribute("data-sr-setcrit")) {
            R.full = false;
            R.person = null;
            R.critPan = true;
            O01SRS.open(X, S, () => {
              if (document.querySelector("#view .scr.v-o01-searches")) again(K);
            });
            return again(K);
          }
          if (t.hasAttribute("data-sr-later")) {
            const m = MY();
            m.later = m.later && typeof m.later === "object" ? m.later : {};
            m.later[S.at != null ? "s" + S.at : S.k] = true;
            ST().save("ui.searches");
            K.toast("The score can wait. Set the criteria from a dashed ring when you want");
            return again(K);
          }
          if (t.hasAttribute("data-sr-more")) {
            const i = R.sel;
            if (i == null) return;
            R.person = null;
            startRun(K, i, S.people.length);
            askPDL(K, i, true);
            return again(K);
          }
          if (t.hasAttribute("data-sr-critx")) {
            R.critPan = false;
            return again(K);
          }
          if (t.hasAttribute("data-sr-critok")) {
            const n = O01SRS.confirm(X);
            if (!n) return;
            const ps = (S.people || []).filter(p => p && p.pdl && !p.lite);
            decideAll(K, ps);
            if (ps.length && S.at != null) savePdl(K, S);
            R.critPan = false;
            R.fillRings = true;
            K.toast(`${nIn0(K, S)} people to read on ${X.model.crit.length} assessment criteria`);
            again(K);
            R.fillRings = false;
            return;
          }
          if (d.srSeg) {
            R.seg = d.srSeg;
            return again(K);
          }
          if (d.srTg) {
            R.tg = new Set(R.tg);
            if (!R.tg.delete(d.srTg)) R.tg.add(d.srTg);
            return again(K);
          }
          if (t.hasAttribute("data-sr-cols")) {
            R.colsOpen = !R.colsOpen;
            return again(K);
          }
          if (d.srCopy != null) {
            const v = d.srCopy;
            Promise.resolve()
              .then(() => navigator.clipboard.writeText(v))
              .then(
                () => K.toast(`Copied: ${v}`),
                () => K.toast(`Copy it by hand: ${v}`)
              );
            return;
          }
          if (t.hasAttribute("data-sr-skall")) {
            t.replaceWith(
              ...(t.dataset.tip || "")
                .split(", ")
                .filter(Boolean)
                .map(x => {
                  const c = document.createElement("span");
                  c.className = "chip sm";
                  c.textContent = x;
                  return c;
                })
            );
          }
        });
        root.addEventListener("keydown", e => {
          const t = e.target instanceof HTMLInputElement ? e.target : null;
          if (!t || !t.matches("[data-cl-in],[data-kw-in]")) return;
          e.stopPropagation();
          const S = SN();
          if (!S) return;
          if (e.key === "Escape") {
            e.preventDefault();
            R.clAdd = null;
            R.kwAdd = null;
            return again(K);
          }
          if (e.key !== "Enter") return;
          e.preventDefault();
          const vs = O01PK.valuesOf(t); /* place-pick seam: a picked place (place-pick.js) is one value */
          if (!vs.length) {
            R.clAdd = null;
            R.kwAdd = null;
            return again(K);
          }
          if (t.dataset.kwIn != null) {
            const kg = O01SRC.groups(S).map(g => g.slice()),
              i = +t.dataset.kwIn;
            kg[i] = [...(kg[i] || []), ...vs];
            setKg(S, kg);
            R.kwAdd = i;
            again(K);
            return focusIn("[data-kw-in]");
          }
          const c = slot(S, t.dataset.clIn ?? "");
          vs.forEach(v => {
            if (!c.inc.some(x => x.toLowerCase() === v.toLowerCase())) c.inc.push(v);
          });
          saveCrit(S);
          R.clAdd = t.dataset.clIn;
          again(K);
          return focusIn("[data-cl-in]");
        });
        root.addEventListener("change", e => {
          const t = e.target instanceof HTMLInputElement ? e.target : null;
          if (!t || !t.matches("[data-sr-colt]")) return;
          const m = MY(),
            h = new Set(m.hide || []);
          if (t.checked) h.delete(t.dataset.srColt ?? "");
          else h.add(t.dataset.srColt ?? "");
          m.hide = [...h];
          ST().save("ui.searches");
          R.colsOpen = true;
          again(K);
        });
        /* the unsure values of the AI reading: a click on the dashed chip opens its small menu; Keep puts the value in the search (searched from
         the next run; nothing runs by itself); Not this removes it. Both are kept with the search. A click elsewhere closes the menu. */
        root.addEventListener("click", e => {
          const S = R.sel != null ? M.L[R.sel] : null;
          if (!S || R.sel == null) return;
          /* renidly-full F7, F4: Stop ends the reads (the chunks in flight are kept); Try again and the rest start a new round with those people */
          if (evHit(e, "[data-rd-stop]")) {
            e.preventDefault();
            e.stopPropagation();
            const st = RD.get(S);
            if (st && !st.end) {
              st.stop = true;
              st.q = [];
              if (!st.fly) rdNext(K, S, st);
            }
            return again(K);
          }
          if (evHit(e, "[data-rd-again],[data-rd-rest]")) {
            e.preventDefault();
            e.stopPropagation();
            const st = RD.get(S),
              again1 = !!evHit(e, "[data-rd-again]");
            const ids = again1 && st ? new Set([...st.fail].map(p => p.id)) : undefined;
            if (ids)
              ids.forEach(id => {
                if (RNF.get(id) === "fail") RNF.delete(id);
              });
            if (!again1)
              (S.people || []).forEach(p => {
                if (rdLite(S, p) && RNF.get(p.id) === "fail") RNF.delete(p.id);
              });
            RD.delete(S);
            rdStart(K, S, ids);
            return again(K);
          }
          if (evHit(e, "[data-o01sk-nm]")) {
            e.preventDefault();
            e.stopPropagation();
            R.o01skNm = !R.o01skNm;
            return again(K);
          } /* K7 */
          if (evHit(e, "[data-o01sk-c],[data-o01sk-details]") && !evHit(e, "button.btn")) {
            e.preventDefault();
            e.stopPropagation();
            R.o01skPanel = !R.o01skPanel;
            return again(K);
          }
          if (R.o01skPanel && !evHit(e, "[data-o01sk-panel]")) {
            R.o01skPanel = false;
            again(K);
          } /* D3: a click outside closes it */
          if (evHit(e, "[data-o01sk-noplace]")) {
            e.preventDefault();
            e.stopPropagation();
            S.noPlace = true;
            put(K, S, ["noPlace"]);
            return again(K);
          } /* D6: no place, by choice, kept with the search */
          if (evHit(e, "[data-run-stop]")) {
            e.preventDefault();
            e.stopPropagation();
            if (e.detail > 1) return; /* the second click of a double click on Run now, which Stop has replaced */
            runStop(K, S);
            return again(K);
          }
          if (evHit(e, "[data-run-new]")) {
            e.preventDefault();
            e.stopPropagation();
            if (S.o01skGo) return;
            S.runKey = "";
            S.pdlMiss = null;
            put(K, S, ["runKey", "pdlMiss"]);
            startRun(K, R.sel, 0);
            askPDL(K, R.sel);
            return again(K);
          } /* a new run: a new click key, only by this press */ /* search-all: Stop: the people that arrived are all listed; the read-out ends and is not taken up again (readOn) */
          if (evHit(e, "[data-c-delemp]")) {
            e.preventDefault();
            e.stopPropagation();
            S.empGone = (S.employer && S.employer.titles && S.employer.titles.why) || "";
            S.employer = null;
            put(K, S, ["employer", "empGone"]);
            return again(K);
          }
          const wn = evHit(e, "[data-sr-when],[data-sr-whenv]");
          if (wn) {
            e.preventDefault();
            e.stopPropagation();
            R.aiMenu = null;
            if (wn.dataset.srWhen) {
              R.whenMenu = R.whenMenu === wn.dataset.srWhen ? null : wn.dataset.srWhen;
              return again(K);
            }
            const id = R.whenMenu;
            R.whenMenu = null;
            if (id) {
              S.when = { ...(S.when || {}), [id]: wn.dataset.srWhenv ?? "" };
              put(K, S, ["when"]);
            }
            return again(K);
          }
          const u = evHit(e, "[data-ai-u],[data-ai-keep],[data-ai-not]");
          if (!u) {
            if (
              (R.aiMenu != null && !evHit(e, "[data-ai-menu]")) ||
              (R.whenMenu != null && !evHit(e, "[data-sr-whenm]"))
            ) {
              R.aiMenu = null;
              R.whenMenu = null;
              again(K);
            }
            return;
          }
          e.preventDefault();
          e.stopPropagation();
          const d = u.dataset,
            L = aiUns(S);
          if (d.aiU != null) {
            R.aiMenu = R.aiMenu === +d.aiU ? null : +d.aiU;
            return again(K);
          }
          const i = Number(d.aiKeep != null ? d.aiKeep : d.aiNot),
            x = L[i];
          R.aiMenu = null;
          if (!x) return again(K);
          L.splice(i, 1);
          /** @type {(keyof SearchRec)[]} */
          const keys = ["aiRead"];
          if (d.aiKeep != null) {
            let c = S.crit.find(y => y.id === x.field);
            if (!c) {
              const g = X.groups.find(y => y.id === x.field) || X.groups.find(y => y.id === "key");
              if (!g) return again(K);
              c = { id: g.id, l: g.l, ic: g.ic, inc: [], exc: [], range: null };
              S.crit.push(c);
            }
            const side = x.side === "exc" ? "exc" : "inc";
            if (!c[side].includes(x.value)) c[side].push(x.value);
            S.fields = fieldsOf(X, S.crit);
            keys.push("fields");
          }
          put(K, S, keys);
          return again(K);
        });
        root.addEventListener("click", e => {
          if (evHit(e, ".o01ck,a[href]")) return;
          const t = evHit(
            e,
            "[data-sr-open],[data-sr-pick],[data-sr-runnow],[data-sr-pause],[data-sr-sched],[data-sr-shut],[data-sr-in],[data-sr-rep],[data-sr-n],[data-sr-pre],[data-sr-day],[data-sr-dom],[data-sr-at],[data-sr-date],[data-sr-save],[data-sr-sort],[data-sr-person],[data-sr-close],[data-sr-nav],[data-sr-add],[data-sr-addsel],[data-sr-untick],[data-sr-undo],[data-sr-allc],[data-sr-stop],[data-sr-loosego],[data-sr-skip],[data-sr-ren],[data-sr-dup],[data-sr-arch],[data-sr-unarch],[data-sr-fields],[data-sr-fshut],[data-sr-fsrc],[data-sr-fv],[data-sr-fsave],[data-sr-seq],[data-sr-export],[data-c-run],[data-c-kind],[data-sr-bmore],[data-sr-bretry],[data-c-del],[data-sr-full],[data-sr-add-yes],[data-sr-add-no],[data-out-group],[data-sr-addsel-yes]"
          );
          if (!t) return;
          const d = t.dataset;
          if (t.hasAttribute("data-sr-in") && !evHit(e, "button")) return;
          if (t.hasAttribute("data-sr-shut")) {
            if (e.target !== t && !evHit(e, "button[data-sr-shut]")) return;
            R.sched = null;
            return again(K);
          }
          if (t.hasAttribute("data-sr-fshut")) {
            if (e.target !== t && !evHit(e, "button[data-sr-fshut]")) return;
            R.fd = null;
            return again(K);
          }
          if (t.hasAttribute("data-sr-full")) {
            R.full = !R.full && R.person != null;
            {
              const S0 = R.sel != null ? M.L[R.sel] : null;
              if (R.full && S0 && S0.fullState === "fail" && S0.failPv !== R.pvSeq) S0.fullState = null;
            }
            return again(K);
          }
          if (d.cKind) {
            const S = M.L[R.sel ?? -1];
            S.bkind = d.cKind;
            const qi = oneOf(root, "[data-c-q]", HTMLInputElement);
            S.bq = qi ? qi.value.slice(0, 200) : S.bq;
            put(K, S, ["bkind", "bq"]);
            return again(K);
          }
          if (t.hasAttribute("data-sr-bmore")) {
            const S = M.L[R.sel ?? -1];
            crmRun(K, S, (S.bpage || 1) + 1);
            return;
          }
          if (t.hasAttribute("data-sr-bretry")) {
            const S = M.L[R.sel ?? -1];
            crmRun(K, S, R.bRetry || 1);
            return;
          }
          if (t.hasAttribute("data-c-run") && M.real) {
            const S = M.L[R.sel ?? -1],
              qi = oneOf(root, "[data-c-q]", HTMLInputElement);
            if (S && qi) {
              S.bq = qi.value.replace(/\s+/g, " ").trim().slice(0, 200);
              put(K, S, ["bq", "bkind"]);
            }
          }
          if (t.hasAttribute("data-c-run")) {
            const i = R.sel,
              S = M.L[i ?? -1],
              it = itemOf(K, S);
            if (it) X.confirmSearch(it);
            R.conf = false;
            R.go = i;
            K.toast(`${O01SNAME ? O01SNAME(S) : S.name}: criteria confirmed, searching`);
            if (K.state() === "one") {
              R.last = "";
            }
            return K.setState("one");
          }
          if (d.cDel != null) {
            const S = M.L[R.sel ?? -1],
              c = S.crit.find(x => x.id === d.cDel);
            if (!c) return;
            c.inc = c.inc.filter(x => x !== d.v);
            c.exc = c.exc.filter(x => x !== d.v);
            S.crit = S.crit.filter(x => x.inc.length || x.exc.length);
            S.fields = fieldsOf(X, S.crit);
            put(K, S, ["fields"]);
            return again(K);
          }
          if (t.hasAttribute("data-sr-fields")) {
            const S = M.L[R.sel ?? -1];
            /** @type {NonNullable<RState["fd"]>["f"]} */
            const f = {};
            X.groups.forEach(g => {
              const c = S.crit.find(x => x.id === g.id);
              f[g.id] = {
                inc: c ? [...c.inc] : [],
                exc: c ? [...c.exc] : [],
                range: c && c.range ? [...c.range] : null
              };
            });
            R.fd = { src: S.src, f };
            return again(K);
          }
          if (d.srFsrc) {
            if (R.fd) R.fd.src = d.srFsrc;
            return again(K);
          }
          if (d.srFv) {
            const g = X.groups.find(x => x.id === d.srFv),
              c = R.fd && R.fd.f[d.srFv],
              v = d.v ?? "";
            if (!g || !c) return;
            const one = g.kind === "range" || g.one;
            if (c.inc.includes(v)) {
              c.inc = c.inc.filter(x => x !== v);
              if (g.kind !== "range" && g.kind !== "options" && g.kind !== "toggles") c.exc.push(v);
            } else if (c.exc.includes(v)) c.exc = c.exc.filter(x => x !== v);
            else {
              c.inc = one ? [v] : [...c.inc, v];
            }
            c.range = g.kind === "range" && c.inc.length ? (c.inc[0].match(/\d+/g) || []).map(Number) : null;
            return again(K);
          }
          if (t.hasAttribute("data-sr-fsave")) {
            const S = M.L[R.sel ?? -1];
            if (!R.fd) return;
            S.crit = critFrom(X, R.fd.f, S.crit);
            S.fields = fieldsOf(X, S.crit);
            S.src = R.fd.src;
            S.ic = S.src === "CRM" ? "database" : S.src === "Moonshine" ? "users" : "search";
            S.cls = S.src === "CRM" ? "b" : "a";
            put(K, S, ["fields", "src", "ic"]);
            R.fd = null;
            K.toast(
              `${O01SNAME ? O01SNAME(S) : S.name}: ${S.crit.length} search criteria saved${S.src === "Moonshine" ? `. Run it to read the people in ${APPBRAND.name}` : ""}`
            );
            return again(K);
          }
          if (t.hasAttribute("data-sr-ren")) {
            R.ren = true;
            again(K);
            const inp = oneOf(document, "[data-sr-name]", HTMLInputElement);
            if (inp) {
              inp.focus();
              inp.select();
            }
            return;
          }
          if (t.hasAttribute("data-sr-dup")) {
            const S = M.L[R.sel ?? -1],
              it = X.searches[S.at ?? -1];
            if (!it) return;
            const cp = {
              ...JSON.parse(JSON.stringify(it)),
              name: S.name + " (copy)",
              src: S.src,
              ic: S.ic,
              sched: S.sched,
              f: JSON.parse(JSON.stringify(S.f)),
              fields: fieldsOf(X, S.crit),
              found: S.src === "Moonshine" ? 0 : S.found,
              fresh: 0,
              state: "Scheduled",
              last: "Not run yet",
              archived: false,
              ids: undefined,
              newIds: undefined,
              runs: []
            };
            X.searches.push(cp);
            X.save("searches");
            SS = undefined;
            R.sel = X.searches.length - 1 + 1;
            K.toast(`Duplicated: ${cp.name}`);
            return K.redraw();
          }
          if (t.hasAttribute("data-sr-arch")) {
            const S = M.L[R.sel ?? -1];
            S.archived = true;
            put(K, S, ["archived"]);
            stopTimer();
            R.run = null;
            R.sel = null;
            R.person = null;
            K.toast(`${O01SNAME ? O01SNAME(S) : S.name}: archived. Restore it from the list`);
            return K.redraw();
          }
          if (t.hasAttribute("data-sr-unarch")) {
            let k = 0;
            M.L.forEach(S => {
              if (S.archived) {
                S.archived = false;
                put(K, S, ["archived"]);
                k++;
              }
            });
            K.toast(`${k} search${k > 1 ? "es" : ""} restored`);
            return again(K);
          }
          if (t.hasAttribute("data-sr-seq")) {
            K.toast(`Sample: ${R.tick.size} people would go into a sequence. Open Sequences to pick one`);
            return;
          }
          if (t.hasAttribute("data-sr-export")) {
            const S = M.L[R.sel ?? -1],
              rs = rowsOf(K, S),
              q = (/** @type {unknown} */ v) => `"${String(v == null ? "" : v).replace(/"/g, '""')}"`;
            const csv = [
              ["Name", "Job title", "Company", "City", "Score", "Found"],
              ...rs.map(p => [
                p.short,
                (pos(p)[0] || {}).title,
                (pos(p)[0] || {}).company,
                K.city(p),
                sc(K, p) == null ? "" : sc(K, p),
                S.foundAt(p)
              ])
            ]
              .map(r => r.map(q).join(","))
              .join("\n");
            const a = document.createElement("a");
            a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
            a.download = (S.name.replace(/[^a-z0-9]+/gi, "-") || "search") + ".csv";
            document.body.appendChild(a);
            a.click();
            a.remove();
            K.toast(`${rs.length} people exported to a CSV file`);
            return;
          }
          if (d.srOpen != null && !evHit(e, "button")) {
            R.sel = +d.srOpen;
            R.person = null;
            R.find = "";
            R.tick = new Set();
            return K.redraw();
          }
          if (d.srPick != null) {
            if (R.sel == null) R.sel = 0;
            R.person = +d.srPick;
            return K.redraw();
          }
          if (d.srRunnow != null) {
            const i = +d.srRunnow,
              S = M.L[i];
            if (S && (S.o01skGo || (R.run && R.run.s === i)))
              return; /* search-keep K6: this search is starting or running: one click, one run */
            if (!okOf(K, S)) {
              stopTimer();
              R.run = null;
              R.sel = i;
              R.person = null;
              return K.redraw();
            }
            if (M.real && S.src === "CRM") {
              R.sel = i;
              R.conf = false;
              R.person = null;
              O01SO && O01SO.best(K, S) ? O01SO.run(K, S) : crmRun(K, S, 1);
              return K.redraw();
            }
            if (S.src === "Moonshine") {
              runApp(K, S);
              return again(K);
            }
            if (R.sel == null && !still()) {
              R.sel = i;
              R.find = "";
              R.tick = new Set();
            } /* Run now on a row of the list opens the search on its run: the run line and the rows filling */
            if (R.sel == null) {
              R.busy.add(i);
              K.toast(`${O01SNAME ? O01SNAME(S) : S.name}: running now`);
              if (!still())
                setTimeout(() => {
                  R.busy.delete(i);
                  S.last = clock();
                  put(K, S, ["last"]);
                  if (document.querySelector("#view .scr.v-o01-searches")) again(K);
                  K.toast(`${O01SNAME ? O01SNAME(S) : S.name}: run done, 0 new people`);
                }, 2400);
              return again(K);
            }
            R.person = null;
            startRun(K, i, 0);
            askPDL(K, i);
            return again(K);
          }
          if (d.srPause != null) {
            const S = M.L[+d.srPause];
            S.paused = !S.paused;
            put(K, S, ["paused"]);
            if (AppStore && typeof AppStore.flush === "function")
              AppStore.flush(); /* a pause is kept at once, not after the store's pause between saves */
            K.toast(
              `${O01SNAME ? O01SNAME(S) : S.name}: ${S.paused ? "paused. It runs again when you resume it" : "resumed, next run " + nextOf(S.f)}`
            );
            return again(K);
          }
          if (d.srSched != null) {
            const S = M.L[+d.srSched];
            R.sched = +d.srSched;
            R.draft = { ...S.f, days: [...(S.f.days || [0])], dom: S.f.dom || 1 };
            return again(K);
          }
          if (d.srRep) {
            const f = R.draft;
            if (!f) return;
            f.rep = d.srRep;
            if (f.rep === "once") f.date = f.date || "Monday 7 December";
            if (f.rep === "week" && !f.days?.length) f.days = [0];
            f.dom = f.dom || 1;
            return again(K);
          }
          if (d.srN) {
            if (!R.draft) return;
            R.draft.n = Math.max(1, Math.min(12, R.draft.n + +d.srN));
            return again(K);
          }
          if (d.srPre != null) {
            const P = [
              { rep: "day", n: 1 },
              { rep: "day", n: 3 },
              { rep: "week", n: 1, days: [0, 1, 2, 3, 4] },
              { rep: "week", n: 2 },
              { rep: "month", n: 1 },
              { rep: "month", n: 3 },
              { rep: "month", n: 4 }
            ][+d.srPre];
            if (!R.draft) return;
            Object.assign(R.draft, P, P.days ? { days: [...P.days] } : {});
            if (R.draft.rep === "week" && !R.draft.days?.length) R.draft.days = [0];
            return again(K);
          }
          if (d.srDay != null) {
            const f = R.draft,
              i = +d.srDay;
            if (!f) return;
            const days = f.days || [];
            f.days = days.includes(i) ? days.filter(x => x !== i) : [...days, i].sort();
            return again(K);
          }
          if (d.srDom) {
            if (!R.draft) return;
            R.draft.dom = +d.srDom;
            return again(K);
          }
          if (d.srAt) {
            if (!R.draft) return;
            R.draft.at = d.srAt;
            return again(K);
          }
          if (d.srDate) {
            if (!R.draft) return;
            R.draft.date = d.srDate;
            return again(K);
          }
          if (t.hasAttribute("data-sr-save")) {
            const S = M.L[R.sched ?? -1];
            if (!R.draft) return;
            S.f = { ...R.draft, days: [...(R.draft.days || [])] };
            S.sched = schedText(S.f);
            if (S.f.rep !== "once" && S.state === "Done") S.state = "Scheduled";
            put(K, S, ["f", "sched", "state"]);
            if (AppStore && typeof AppStore.flush === "function")
              AppStore.flush(); /* a saved schedule is kept at once */
            K.toast(`${O01SNAME ? O01SNAME(S) : S.name}: ${S.sched.charAt(0).toLowerCase() + S.sched.slice(1)}`);
            R.sched = null;
            return again(K);
          }
          if (d.srSort) {
            R.sort = { k: d.srSort, d: R.sort.k === d.srSort ? -R.sort.d : d.srSort === "name" ? 1 : -1 };
            return again(K);
          }
          if (d.srAddYes != null) {
            e.stopPropagation();
            const i = +d.srAddYes;
            return askYes(K, [i], () => {
              R.askAdd = null;
              R.added.add(i);
              const pr = keepAdded(K, [i]);
              pr.then(ka => {
                K.toast(
                  M.real
                    ? addMsg(K, ka, per(K, i).short, 1, ", though a must-have fails")
                    : `${per(K, i).short} added to the need, though a must-have fails`
                );
                again(K);
              });
              again(K);
              return pr;
            });
          }
          if (t.hasAttribute("data-sr-add-no")) {
            e.stopPropagation();
            R.askAdd = null;
            R.askSel = false;
            return again(K);
          }
          if (t.hasAttribute("data-out-group")) {
            R.outOpen = !R.outOpen;
            return again(K);
          }
          if (t.hasAttribute("data-sr-addsel-yes")) {
            return askYes(K, [...R.tick], () => {
              R.askSel = false;
              const k = R.tick.size,
                tk = [...R.tick];
              R.tick.forEach(i => R.added.add(i));
              R.tick = new Set();
              const pr = keepAdded(K, tk);
              pr.then(ka => {
                K.toast(M.real ? addMsg(K, ka, null, k) : `${k} people added to the need`);
                again(K);
              });
              again(K);
              return pr;
            });
          }
          if (d.srAdd != null && isOut(K, per(K, +d.srAdd)) && R.askAdd !== +d.srAdd) {
            e.stopPropagation();
            R.askAdd = +d.srAdd;
            return again(K);
          }
          if (d.srAdd != null) {
            e.stopPropagation();
            const ia = +d.srAdd;
            return askYes(K, [ia], () => {
              R.added.add(ia);
              const pr = keepAdded(K, [ia]);
              pr.then(ka => {
                K.toast(M.real ? addMsg(K, ka, per(K, ia).short, 1) : `${per(K, ia).short} added to the need`);
                again(K);
              });
              again(K);
              return pr;
            });
          }
          if (
            t.hasAttribute("data-sr-addsel") &&
            [...R.tick].some(i => per(K, i) && isOut(K, per(K, i))) &&
            !R.askSel
          ) {
            R.askSel = true;
            return again(K);
          }
          if (t.hasAttribute("data-sr-addsel")) {
            return askYes(K, [...R.tick], () => {
              const k = R.tick.size,
                tk = [...R.tick];
              R.tick.forEach(i => R.added.add(i));
              R.tick = new Set();
              const pr = keepAdded(K, tk);
              pr.then(ka => {
                K.toast(M.real ? addMsg(K, ka, null, k) : `${k} people added to the need`);
                again(K);
              });
              again(K);
              return pr;
            });
          }
          if (t.hasAttribute("data-sr-untick")) {
            R.tick = new Set();
            return again(K);
          }
          if (t.hasAttribute("data-sr-undo")) {
            R.chg = 2;
            K.toast("Undone: the search is back to Belgium");
            return again(K);
          }
          if (t.hasAttribute("data-sr-allc")) {
            R.allc = !R.allc;
            return again(K);
          }
          if (t.hasAttribute("data-sr-stop")) {
            if (e.detail > 1) return; /* the second click of a double click on Run now */
            const S = R.run && M.L[R.run.s];
            if (S && S.o01skGo) runStop(K, S);
            stopTimer();
            R.run = null;
            if (S && S.readAt) {
              S.readAt = 0;
              put(K, S, ["readAt"]);
            }
            K.toast("Run stopped. The people read so far stay");
            return again(K);
          }
          if (t.hasAttribute("data-sr-loosego") && R.sel != null && M.L[R.sel] && M.L[R.sel].lz) {
            lzGo(K, X, R.sel);
            return again(K);
          }
          if (t.hasAttribute("data-sr-loosego")) {
            if (!R.loosen.size || R.sel == null) return;
            startRun(K, R.sel, 0);
            K.toast(`Running with ${R.loosen.size} change${R.loosen.size > 1 ? "s" : ""}`);
            return again(K);
          }
          if (d.srSkip != null) {
            K.toast(`${per(K, +d.srSkip).short} skipped in this search`);
            const ids = R._shown || [],
              cur = R.person,
              i = cur == null ? -1 : ids.indexOf(cur);
            R.person = ids[i + 1] != null ? ids[i + 1] : null;
            return again(K);
          }
          if (t.hasAttribute("data-sr-close")) {
            R.full = false;
            R.person = null;
            return again(K);
          }
          if (d.srNav) {
            const ids = R._shown || [],
              cur = R.person,
              i = cur == null ? -1 : ids.indexOf(cur);
            R.person = ids[Math.max(0, Math.min(ids.length - 1, i + +d.srNav))];
            swReveal(R.person);
            return again(K);
          }
          if (d.srPerson != null) {
            if (evHit(e, "button,[data-act]")) return;
            R.person = R.person === +d.srPerson ? null : +d.srPerson;
            return again(K);
          }
        });
        root.addEventListener("change", e => {
          const t = e.target instanceof HTMLInputElement ? e.target : null;
          if (!t) return;
          if (t.matches("[data-sr-tick]")) {
            const i = Number(t.dataset.srTick);
            if (!R.tick.delete(i)) R.tick.add(i);
            /* Part C: the tick shows at once on the row and in the count; the page's own redraw (the bar of the ticked people) follows after that frame */
            const row = t.closest("[data-sr-person]");
            if (row) row.classList.toggle("tk", R.tick.has(i));
            const c = q1(root, ".o01selb b");
            if (c) c.textContent = String(R.tick.size);
            clearTimeout(R._tkt);
            R._tkt = setTimeout(() => requestAnimationFrame(() => setTimeout(() => again(K), 0)), 0);
          } else if (t.matches("[data-sr-tickall]")) {
            R.tick = new Set(t.checked ? R._shown || [] : []);
            again(K);
          } else if (t.matches("[data-sr-lo]")) {
            const i = Number(t.dataset.srLo);
            if (!R.loosen.delete(i)) R.loosen.add(i);
            again(K);
          } else if (t.matches("[data-sr-lz]")) {
            const S = model(K).L[R.sel ?? -1],
              z = S && S.lz;
            if (!z) return;
            const i = Number(t.dataset.srLz);
            if (!z.tick.delete(i)) z.tick.add(i);
            lzTotal(K, S);
          }
        });
        root.addEventListener("input", e => {
          const t = e.target instanceof HTMLInputElement ? e.target : null;
          if (!t || !t.matches("[data-sr-find]")) return;
          R.find = t.value.trim().toLowerCase();
          SW.wy = 0;
          const b = q1(root, "[data-sr-body]");
          if (b && R._mk) {
            b.innerHTML = R._mk();
            swMeasure(b);
            K.icons && K.icons();
            const bw = b.closest(".o01bw");
            if (bw && O01TABLE?.edge) O01TABLE.edge(bw);
          }
          const c = q1(root, "[data-sr-count]");
          if (c && !R.run) c.textContent = String(R._nIn != null ? R._nIn : 0);
        });
      },
      esc(/** @type {App} */ K) {
        if (R.colsOpen) {
          R.colsOpen = false;
          again(K);
          return true;
        }
        if (R.o01skPanel) {
          R.o01skPanel = false;
          again(K);
          return true;
        }
        if (R.wdMore) {
          R.wdMore = false;
          again(K);
          return true;
        }
        if (R.clAdd != null || R.kwAdd != null) {
          R.clAdd = null;
          R.kwAdd = null;
          again(K);
          return true;
        }
        if (R.full) {
          R.full = false;
          again(K);
          return true;
        }
        if (R.fd) {
          R.fd = null;
          again(K);
          return true;
        }
        if (R.sched != null) {
          R.sched = null;
          again(K);
          return true;
        }
        if (R.person != null) {
          R.person = null;
          again(K);
          return true;
        }
        if (R.critPan) {
          R.critPan = false;
          again(K);
          return true;
        }
        if (R.clOpen) {
          R.clOpen = false;
          again(K);
          return true;
        }
        if (R.sel != null) {
          stopTimer();
          R.run = null;
          R.conf = false;
          R.sel = null;
          R.chg = 0;
          K.redraw();
          return true;
        }
      },
      key(k, e, /** @type {App} */ K) {
        if (R.person != null && (k === "j" || k === "k")) {
          const b = q1(document, `aside.o01sr-pp [data-sr-nav="${k === "j" ? 1 : -1}"]`);
          if (b) {
            if (e && e.preventDefault) e.preventDefault();
            b.click();
            return true;
          }
        }
        if (R.person != null && k === "s") {
          const b = q1(document, "aside.o01sr-pp footer [data-sr-add]");
          if (b) {
            if (e && e.preventDefault) e.preventDefault();
            b.click();
            return true;
          }
        }
        if (R.person != null && k === "x") {
          const b = q1(document, "aside.o01sr-pp [data-sr-skip]");
          if (b) {
            if (e && e.preventDefault) e.preventDefault();
            b.click();
            return true;
          }
        }
      }
    });
    /* New search (screen.js), after "Run the search": open this search and run it at once (its place in X.searches) */
    O01SRGO = at => {
      R.goAt = at;
    };
    /* need-search (N9): the page of one search drawn by this file inside a need's Searches tab (screen-need-search.js). on: true while the host draws
     and mounts it (the address stays the need's); open(): the next drawing in state "one" picks the search the address names (s=) and its run (O01SRGO) */
    O01SRHOST = {
      on: false,
      open() {
        R.last = "";
      }
    };
  })();
}
