/* Moonshine version: People, the full people database of the firm, across every need (view o01-people).
   The table is O01TABLE (screen-table.js), the same table as the page of one need. This file gives it its columns and rows, and adds
   what the need table left to this page: possible duplicates with a merge review, and removed people with restore.
   REAL: the ten people (name, photo, place, years, title, company, languages, skills, profile link), the need "Contract & Claim Manager" with
   each person's score and stage in it, the needs, clients, client teams and members of data.js.
   SAMPLE: who is in which other need and the score and status there, sources, CRM records, last messages, the duplicate records,
   the saved views.
   SAVED (v3-people, 4 Dec): a person added by hand is kept in AppStore "ui.people".added (its own part), and put into K.D.people
   when this file loads. It is no longer written through the whole document "data": store.js writes a whole document from the copy
   the page loaded, so a page holding an older "data" that saved after us wiped the person (check-race, 4 Dec 12:40). "Add to a need" writes
   X.needs[i].added = [{ id: <person id>, s: <step 0 to 5>, sc: <score or null>, at }] (X.save("needs")); the "In needs" lists read it.
   The open person, the panel width, removed people, CRM adds, sequence adds and merge decisions live in AppStore "ui.people",
   by person id. */
/** @import { Table } from "./screen-table.js" */
/** @import { App, CrmLine, Member, Need, NeedAdded, Needs, Person, Position, Screen } from "../../../src/screen-types.ts" */
/** @typedef {{ n: number, s: number, sc: number | null, t: number, at: string, nc?: boolean }} Place Where a person stands in one need: the need's place, the step 0 to 5, the score, the sort key, the day. */
/** @typedef {{ s: HTMLElement, cell: HTMLElement, cs: HTMLElement[], m: HTMLElement, W: number, g: number, w: number[], m1: number, m2: number }} SkRow The skills of one cell, with the widths measured for it. */
/** @typedef {{ s: HTMLElement, cell: HTMLElement, c: HTMLElement, m: HTMLElement | null, p: HTMLElement, W: number, g: number, cw: number, ew: number, tw: number, mw: number, tl: number, cg: number }} NdRow The needs chip of one cell, with the widths measured for it. */
/** @typedef {Person & { _m?: Place, _c?: string, _src?: Person, _k?: string }} Row A row of the table in sample mode: a person, or the person once per need or client when grouped. */
/** @typedef {CrmLine} Line A person as the cells of the copy read them: a line of the CRM copy, or a person of Moonshine in the same shape. */
/** @typedef {Omit<Partial<Line>, "linkedinFrom"> & { linkedinFrom?: string | null, app?: boolean, dnc?: boolean }} LineView What a cell reads of a row: a line of the CRM, or a person of Moonshine in its shape (which holds no country, no availability and no id of the CRM). */
/** @typedef {string | number | Partial<NeedAdded>} Added One person added to a need, in each shape the store holds. */
/** @typedef {{ available?: boolean, reason?: string, stale?: boolean, total: number, tookMs?: number, people: Line[], views?: { [view: string]: number }, facets?: { [kind: string]: { n: number, label?: string, code?: number, kind?: string, name?: string, id?: string, v?: string }[] } }} CopyAnswer What the copy answers to a question. */
/** @typedef {{ T: unknown, Q: Memory, ms(K: App, p: Row): Place[], msAll(K: App, p: Row): Place[], rollNums(): void, log: [number, string, string][], openPerson?(id: string): boolean, panelFor?(K: App, id: string, rec: CopyRecord | null): string, placeFor?(K: App, id: string, rec: CopyRecord | null): number }} PeopleApi What the People page leaves for other screens. */
/** @typedef {{ why: string, by?: string, at: string, left: number }} Removal */
/** @typedef {{ person: string | number | null, w: number | null, removed: { [id: string]: Removal }, crm: string[], seq: string[], dups: { [id: string]: { a: string, keep: { [field: string]: string | undefined }, rec?: string, at: string } }, added?: Person[] }} MyDoc What a person changes on this page, kept by person id. */
/** @typedef {{ [field: string]: string | undefined }} NewPerson The form of a new person. */
/** @typedef {{ last: string, person: number | null, openKey: number | string | null, sheet: string | null, top: number, keep: boolean, quiet: boolean, M: Map<number, Place[]> | null, removed: Map<number, Removal>, crm: Set<number>, seq: Set<number>, add: { ids: number[], to: number, st: number }, dup: { i: number, pick: { [field: string]: string | undefined }, done: Set<number> }, rm: number[], np: NewPerson, saved: string, bdp: { [id: string]: Line }, bdq: { state: string, reason: string }, pnNew?: boolean, shNew?: boolean, pnT?: ReturnType<typeof setTimeout> | 0, phw?: number, sqName?: string }} Memory The memory of this page. */
/** @template P @typedef {{ id: string, g?: string, l: string, ql?: string, fl?: string, qo?: number, cl?: string, w?: number, t?: string, u?: string, quick?: boolean, group?: boolean, opts?: string[], dir?: string[], v(p: P): string | number | string[], gl?(v: string): string, td(p: P): string }} Col A column of the table. */
/** @typedef {{ c: string, v: string | number | string[], op?: string, f?: string }} Filter */
/** @typedef {{ q: string, f: Filter[], view: string, sort: { k: string, d: number }[], saved?: { id: string }[] }} TableState */
/** @typedef {{ removed?: string, view?: string, withinDays?: number, sort?: string, dir?: string, ids?: (string | number)[], exceptIds?: (string | number)[], q?: string, states?: (number | string)[], kind?: string, skills?: (string | number)[], towns?: (string | number)[], owners?: string[], maxYears?: number | null, minYears?: number | null }} Question What the copy is asked. */
/** @typedef {{ read: number, total: number, written: number }} CopyCount */
/** @typedef {{ heartbeatAt?: string, progress?: { objects?: { candidate?: CopyCount, resource?: CopyCount }, speed?: { projectedEnd?: string } } }} CopyRun */
/** @typedef {{ available?: boolean, reason?: string, run?: CopyRun | null, staleRun?: CopyRun | null, syncedAt?: string, lastFailed?: { endedAt: string }, counts?: { candidate?: number, resource?: number, fullPeople?: number, removedPeople?: number } }} CopyStatus The status of the copy of the CRM. */
/** @typedef {NonNullable<Awaited<ReturnType<typeof import("../../../server/app/crm-copy/read/person.mjs").readPerson>>>["person"] & { photo?: string | null }} CopyPerson A person of the copy as the person route gives them: the line and what the full record adds. */
/** @typedef {{ loading?: boolean, fail?: string, id?: string, person?: CopyPerson, history?: { kind?: string, at?: string, by?: { name?: string }, need?: { title?: string, client?: { name: string } }, outcome?: { label?: string }, reason?: string, text?: string, type?: { label?: string } }[], syncedAt?: string }} CopyRecord The answer of the copy for one person. */
/** @typedef {{ ref: string, pair: string, copy?: Line, employer?: string, why?: string[] }} Pair A possible duplicate: a person of Moonshine and a record of the CRM. */
/** @typedef {{ log: [number, string, string][], st: CopyStatus | null, copyAt: string | null, busy: boolean, lines: Map<number, Line>, pages: Map<number, Line[]>, pend: Set<number>, byId: Map<string | null | undefined, Line>, total: number, rmN: number, shown: number, asks: number, ready: boolean, q: Question, stt: TableState, took: number, A: Person[], all: number, views0: { [view: string]: number } | null, sc: { [label: string]: number | undefined | { code: number | undefined, kind: string } }, oid: { [name: string]: string | undefined }, poll: ReturnType<typeof setInterval> | 0, words: string[], cen: string | null, person: CopyRecord | null, bmP: Person[] | null, bmN: number, bm: Map<string | number, Person>, fail: string, bmV?: number, gone?: { total: number, people: Line[] } | null, v0busy?: boolean, raw?: CopyStatus, pollN?: number, caTried?: boolean, sync?: string | null, hlR?: number, hl?: number, chR?: number, chRO?: ResizeObserver, chN?: number, chSeen?: WeakSet<Element>, aw?: number, ownW?: number, ownOver?: number, pph?: number, settleT?: ReturnType<typeof setTimeout>, fitM?: number, fitR?: number, rz?: number, nums?: Map<string, string>, pcF?: string, pcH?: string }} CopyState The state of the list of the copy. */
import { APPBOOT, AppStore } from "./store.js";
import { APPBRAND, APPSERVICE, APPWORDS, plural } from "./words.js";
import { O01CLOCK, O01LOGO, O01MODE } from "./data.js";
import { must, one, qsa } from "./dom.js";
import { O01COPY } from "./copy.js";
import { O01TABLE } from "./screen-table.js";
import { O01REASON } from "./reason.js";
import { O01NEEDPPL } from "./screen-need.js";
import { O01PCOPY, O01PFULL } from "./screen-person.js";
import { O01SEQ } from "./screen-sequences.js";
import { APP } from "../_kit/app.js";
import { AppCrmWrite } from "./crm-write.js";
import { noDetails, shared } from "./shared.js";
import { answerOf } from "./read-ahead.js";

/** @type {PeopleApi} */
export let O01PEOPLE;
/** @type {number} */
export let O01PPDOC;

/** What this file did when the page loaded: main.js calls it once, in the page's order. */
export function start() {
  (function () {
    const reg = (
      /** @type {string} */ id,
      /** @type {Omit<Screen, "states"> & { states?: Screen["states"] }} */ def
    ) => {
      const screens = shared.SCREENS || {};
      shared.SCREENS = screens;
      screens[id] = { states: [["loaded", "Loaded"]], ...def };
    };
    /** @type {Needs | undefined} */
    let XX;
    const data = (/** @type {App} */ K) => {
      if (XX) return XX;
      if (!shared.O01) throw new Error("Missing shared.O01");
      return (XX = shared.O01(K));
    };
    const AW = APPWORDS,
      STEPS = AW.stages; /* the six stage names of the settings (ui/words.js); a step is kept as its number 0 to 5 */
    const SIC = ["search", "bookmark", "send", "reply", "video", "file-check-2"],
      STONE = ["mute", "ink", "sky", "warn", "good", "info"];
    /** @type {{ [source: string]: string[] }} */
    const SRC = {
      LinkedIn: ["linkedin", `Found by ${APPSERVICE.search}`],
      CRM: ["database", "Came from the firm's CRM"],
      Application: ["file-text", "Sent a CV to the firm"]
    };
    const LG = (/** @type {App} */ K, /** @type {Need | undefined} */ n, /** @type {string} */ s) => O01LOGO(K, n, s);
    const real = (/** @type {Row} */ p) => p._src || p;
    const pid = (/** @type {number | string} */ id) => (typeof id === "number" ? id : +String(id).split("-")[0]);
    /** @template T @param {T[]} a */ const uniq = a => [...new Set(a)];
    const hsh = (/** @type {string} */ s) => [...String(s)].reduce((a, ch) => (a * 31 + ch.charCodeAt(0)) >>> 0, 7);
    const faces = (
      /** @type {App} */ K,
      /** @type {Person[]} */ ps,
      /** @type {number} */ sz,
      /** @type {number} */ mx
    ) =>
      K.faces
        ? K.faces(ps, sz, mx)
        : `<span class="faces">${ps
            .slice(0, mx)
            .map(p => K.av(p, sz))
            .join("")}</span>`;

    /* ---------------- the memory of this page ---------------- */
    /** @type {Memory} */
    const Q = {
      last: "",
      person: null,
      openKey: null,
      sheet: null,
      top: 0,
      keep: false,
      quiet: false,
      M: null,
      removed: new Map(),
      crm: new Set(),
      seq: new Set(),
      add: { ids: [], to: 1, st: 1 },
      dup: { i: 0, pick: {}, done: new Set() },
      rm: [],
      np: {},
      saved: "",
      bdp: {},
      bdq: { state: "", reason: "" }
    };
    /* What a person changes here, kept in the database by person id (only the state "loaded" reads and writes it: the drawn states stay as drawn). */
    /** @returns {MyDoc} */ const MY = () =>
      AppStore.get("ui.people", { person: null, w: null, removed: {}, crm: [], seq: [], dups: {} }, 1);
    const byId = (/** @type {App} */ K, /** @type {string | number} */ id) => K.P.findIndex(p => p.id === id);
    /* a phone: a window of 760 px or less */
    const PH = () => !!window.matchMedia && matchMedia("(max-width:760px)").matches;
    /* on a phone the one Filter sheet also leads to Sort (its own button is not shown there) */
    const phoneSort = (/** @type {Element} */ root, /** @type {App} */ K) => {
      if (!PH()) return;
      const f = root.querySelector(".o01nt-bar .o01nt-pw>.o01nt-pop.o01nt-fp:not(.s)>footer");
      if (f && !f.querySelector("[data-pp-phsort]"))
        f.insertAdjacentHTML(
          "beforeend",
          `<button class="btn sm" data-t-menu="sort" data-pp-phsort>${K.ic("arrow-up-down")}Sort</button>`
        );
    };
    function load(/** @type {App} */ K) {
      const my = MY(),
        ok = (/** @type {number} */ i) => i > -1;
      Q.removed = new Map(
        Object.entries(my.removed || {})
          .map(/** @returns {[number, Removal]} */ ([id, r]) => [byId(K, id), r])
          .filter(x => ok(x[0]))
      );
      Q.crm = new Set((my.crm || []).map(id => byId(K, id)).filter(ok));
      Q.seq = new Set((my.seq || []).map(id => byId(K, id)).filter(ok));
      Object.keys(my.dups || {}).forEach(id => {
        const i = byId(K, id);
        if (ok(i)) Q.dup.done.add(i);
      });
      const o = my.person == null ? -1 : byId(K, my.person);
      if (ok(o)) {
        Q.person = o;
        Q.openKey = o;
      }
    }
    function keep(/** @type {App} */ K) {
      if (Q.last !== "loaded") return;
      const my = MY(),
        id = (/** @type {number} */ i) => (K.P[i] || {}).id;
      my.person = Q.person != null && K.P[Q.person] ? K.P[Q.person].id : null;
      my.removed = Object.fromEntries([...Q.removed.entries()].map(([i, r]) => [id(i), r]).filter(x => x[0]));
      my.crm = [...Q.crm].map(id).filter(Boolean);
      my.seq = [...Q.seq].map(id).filter(Boolean);
      const j = JSON.stringify(my);
      if (j === Q.saved) return;
      Q.saved = j;
      AppStore.save("ui.people");
    }
    /** @type {{ P: Person[] | null, n: number, m: Map<Person, number> | null }} */
    let IXC = { P: null, n: -1, m: null };
    const idx = (/** @type {App} */ K, /** @type {Person} */ p) => {
      const P = K.P,
        fresh = () => {
          IXC = { P, n: P.length, m: new Map(P.map((q, i) => [q, i])) };
        };
      if (IXC.P !== P || IXC.n !== P.length) fresh();
      let i = IXC.m?.get(p);
      if (i !== undefined && P[i] === p) return i;
      fresh();
      i = IXC.m?.get(p);
      return i === undefined ? -1 : i;
    }; /* a person moved or not in the list: the map is made again, as the kit would search */
    /** @type {{ key: string | null, live?: boolean, P: Person[], list: Person[], pos: Map<Person, number>, sub?: Person }} */
    let RKC = { key: null, P: [], list: [], pos: new Map() };
    const rankOf = (/** @type {App} */ K) => {
      if (RKC.live && RKC.P === K.P) return RKC; /* checked once per task: inside one draw the list does not change */
      let sum = 0;
      for (const p of K.P) sum += p.score || 0;
      const key = K.P.length + "|" + sum;
      if (RKC.key === key && RKC.P === K.P) {
        live();
        return RKC;
      }
      const list = [...K.P].sort((a, b) => (b.score || 0) - (a.score || 0)),
        sub = K.P.find(x => K.stage(x) === "Interview");
      RKC = { key, P: K.P, list, pos: new Map(list.map((p, i) => [p, i])), sub };
      live();
      return RKC;
    };
    const live = () => {
      RKC.live = true;
      const r = RKC;
      Promise.resolve().then(() => {
        r.live = false;
      });
    };
    const ranked = (/** @type {App} */ K) => rankOf(K).list.slice();
    /* the stage of a person in the need of data.js, read as the need page reads it */
    const stage0 = (/** @type {App} */ K, /** @type {Person} */ p) => {
      const s = K.stage(p),
        sub = rankOf(K).sub;
      return p === sub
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
    /* SAMPLE: who is in which need. Everyone is in the need of data.js with the real score. A contract manager is also in "Bid Manager",
     a safety profile in "HSE Advisor": both are needs of data.js; the score and status there are sample values. */
    function members(/** @type {App} */ K) {
      if (Q.M) return Q.M;
      const X = data(K),
        N = (/** @type {string} */ t) => X.needs.findIndex(n => n.need === t),
        R = ranked(K),
        tm = N("Bid Manager"),
        hse = N("HSE Advisor");
      let k = 0;
      Q.M = new Map(
        K.P.map(p => {
          const i = idx(K, p),
            t = String(((p.positions || [])[0] || {}).title || "").toLowerCase(),
            r = rankOf(K).pos.get(p);
          const m =
            X.real || !X.needs[0]
              ? []
              : [
                  {
                    n: 0,
                    s: stage0(K, p),
                    sc: p.score,
                    t: 20 - (r ?? NaN),
                    at: (r ?? NaN) < 5 ? "Today " + O01CLOCK.todayAt(240) : "1 December"
                  }
                ];
          if (X.real) return [i, m];
          if (hse > -1 && /safety|hse|prevention/.test(t)) m.push({ n: hse, s: 2, sc: 86, t: 8, at: "28 November" });
          else if (tm > -1 && /contract manager/.test(t) && k < 3) {
            m.push({
              n: tm,
              s: k === 0 ? 1 : 0,
              sc: Math.min(94, (p.score ?? 0) + 9 - k * 4),
              t: 6 - k,
              at: "26 November"
            });
            k++;
          }
          return [i, m];
        })
      );
      /* SAVED: the people added to a need on this page (X.needs[i].added). A score is shown only when one is known. */
      /* lane need-people (A3): an added entry is read in each stored shape ({ id, s, sc, at } or a plain id); a person removed from the need by identity (n.gone, O01NEEDPPL.who) is not in it */
      const aid = (/** @type {Added | null | undefined} */ a) => (a && typeof a === "object" ? a.id : a),
        W = O01NEEDPPL,
        outOf = (/** @type {Need} */ n, /** @type {Person} */ p) =>
          !!(W && p && Array.isArray(n.gone) && n.gone.includes(W.who(p) ?? ""));
      X.needs.forEach(n =>
        (n.added || []).forEach((a, j) => {
          const v = aid(a),
            i = v == null ? -1 : K.P.findIndex(p => p && (p.id === v || (W && W.who(p) === v))),
            m = Q.M?.get(i);
          /** @type {Partial<NeedAdded>} */
          const e = a && typeof a === "object" ? a : { id: a };
          if (m && !outOf(n, K.P[i]) && !m.some(x => x.n === n.i))
            m.push({ n: n.i, s: e.s || 0, sc: e.sc == null ? null : e.sc, t: 30 + j, at: e.at || "Today" });
        })
      );
      /* real mode: also the people the need lists (n.people, by identity), as the need page reads them (O01NEEDPPL.of, one answer) */
      if (X.real && W && typeof W.of === "function")
        X.needs.forEach(n => {
          /** @type {Person[]} */
          let ppl = [];
          try {
            ppl = W.of(n).people || [];
          } catch (e) {
            ppl = [];
          }
          ppl.forEach(p => {
            const i = K.P.indexOf(p),
              m = Q.M?.get(i);
            if (!m || m.some(x => x.n === n.i)) return;
            m.push({ n: n.i, s: typeof W.step === "function" ? W.step(n, p) : 0, sc: null, t: 20, at: "Today" });
          });
        });
      return Q.M;
    }
    /* 4 Dec 09:55 (confirm/SPEC.md): a score in a need shows only once the assessment criteria of THAT need are confirmed (X.critOK(need)).
     Before that the entry carries sc: null and nc: true, and every place of the score draws X.noScore(size). */
    /* open-rule: msAll is the past and the present of a person (every need, a closed one too: the panel's history, the contact
     columns); ms is what goes on NOW (the open needs only, X.needOpen of data.js): the tiles, the views, the "Needs" columns, their filters and groups.
     Speed: the places of the open needs are worked out ONCE per draw (OPN, kept until the task ends, as BMC below), never once per cell. */
    const msAll = (/** @type {App} */ K, /** @type {Row} */ p) => {
      const X = data(K);
      return [...(members(K).get(idx(K, real(p))) || [])]
        .sort((a, b) => b.t - a.t)
        .map(m => (X.critOK(X.needs[m.n]) ? m : { ...m, sc: null, nc: true }));
    };
    /** @type {Set<number> | null} */
    let OPN = null;
    const openAt = (/** @type {App} */ K) => {
      if (!OPN) {
        const X = data(K),
          L = X.needs || [];
        OPN = new Set();
        for (let i = 0; i < L.length; i++) if (X.needOpen(L[i])) OPN.add(i);
        Promise.resolve().then(() => {
          OPN = null;
        });
      }
      return OPN;
    };
    const ms = (/** @type {App} */ K, /** @type {Row} */ p) => {
      const o = openAt(K);
      return msAll(K, p).filter(m => o.has(m.n));
    };
    const msShut = (/** @type {App} */ K, /** @type {Row} */ p) => {
      const o = openAt(K);
      return msAll(K, p).filter(m => !o.has(m.n));
    };
    const openList = (/** @type {App} */ K) =>
      data(K)
        .openNeeds()
        .map(x => x.n);
    /* the pill of a closed need, as the Needs page writes it (pill t-ink or t-mute, X.needClosed(n).text) */
    const shutPill = (/** @type {App} */ K, /** @type {Need} */ n) => {
      const c = data(K).needClosed(n);
      return c
        ? `<span class="pill t-${c.tone === "ink" ? "ink" : "mute"}" data-pp-closed>${K.esc(c.text)}</span>`
        : "";
    };
    const scs = (/** @type {Place[]} */ a) => a.map(m => m.sc).filter(v => v != null);
    /* the best score over the needs of a person; null when none is known, nc when the only reason is unconfirmed criteria */
    /* a person's best score is read many times in one draw (each sort compares it): it is kept until the draw ends (the next task) */
    /** @type {Map<Person, { sc: number | null, nc?: boolean }> | null} */
    let BMC = null;
    /** @returns {{ sc: number | null, nc?: boolean }} */
    const bestM = (/** @type {App} */ K, /** @type {Row} */ p) => {
      if (!BMC) {
        BMC = new Map();
        Promise.resolve().then(() => {
          BMC = null;
        });
      }
      const k = p._m ? null : p;
      const hit = k ? BMC.get(k) : undefined;
      if (hit) return hit;
      const a = p._m ? [p._m] : ms(K, p),
        v = scs(a),
        r = v.length ? { sc: Math.max(...v) } : { sc: null, nc: a.some(m => m.nc) };
      if (k) BMC.set(k, r);
      return r;
    };
    /* REAL MODE (REAL-MODE.md, docs/CRM-MAP.md): X.real. CRM values come from p.bo (src "crm"); nothing invented, no write to CRM. */
    const RL = (/** @type {App} */ K) => !!data(K).real;
    const boNum = (/** @type {Person} */ p) => (p && p.bo && p.bo.id ? String(p.bo.id).split(":").pop() : "");
    const boYear = (/** @type {Person} */ p) => {
      const m = String((p && p.bo && p.bo.since) || "").match(/\d{4}/);
      return m ? m[0] : "";
    };
    const longDay = (/** @type {string | null | undefined} */ d) => {
      const t = d ? new Date(d) : null;
      return t && !isNaN(+t) ? t.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" }) : "";
    };
    const dnc = (/** @type {App} */ K, /** @type {Row} */ p) => !data(K).canContact(real(p));
    const DNC = (/** @type {App} */ K) =>
      `<span class="pill t-bad o01pp-dnc" data-tip="Do not contact: ${K.esc(APPBRAND.name)} offers no message, sequence or send for this person">${K.ic("ban")}Do not contact</span>`;
    const NOW = "Writing to the CRM is not on yet";
    const ownFace = (
      /** @type {App} */ K,
      /** @type {{ n: string, real: true } | Member | undefined} */ o,
      /** @type {number} */ sz
    ) => (o && o.real ? "" : K.bfaces(o ? [o] : [], sz));
    const lastOf = (/** @type {App} */ K, /** @type {number} */ s) => (RL(K) ? [LAST[s][0], ""] : LAST[s]);
    const seqOf = (/** @type {App} */ K, /** @type {Row} */ p) => {
      const S = O01SEQ;
      try {
        return S && typeof S.of === "function" ? S.of(real(p).id) || [] : [];
      } catch (e) {
        return [];
      }
    };
    const inB0 = (/** @type {App} */ K, /** @type {Row} */ p) => (rankOf(K).pos.get(real(p)) ?? NaN) % 3 === 1;
    const inB = (/** @type {App} */ K, /** @type {Row} */ p) =>
      RL(K) || COPY
        ? !!real(p).bo?.id
        : inB0(K, p) ||
          Q.crm.has(idx(K, real(p))) ||
          msAll(K, p).some(m => m.s >= 5); /* HISTORY: sent to a client once, in CRM since */
    const srcOf = (/** @type {App} */ K, /** @type {Row} */ p) =>
      RL(K) || COPY
        ? real(p).src === "crm" || real(p).bo?.id
          ? "CRM"
          : real(p).source === "cv" || real(p).src === "cv"
            ? "Application"
            : "LinkedIn"
        : inB0(K, p)
          ? "CRM"
          : rankOf(K).pos.get(real(p)) === 5
            ? "Application"
            : "LinkedIn";
    const furthest = (/** @type {App} */ K, /** @type {Row} */ p) =>
      Math.max(0, ...ms(K, p).map(m => m.s)); /* NOW: the furthest step in an open need */
    const furthestAll = (/** @type {App} */ K, /** @type {Row} */ p) =>
      Math.max(
        0,
        ...msAll(K, p).map(m => m.s)
      ); /* HISTORY: the last message and the sequence of a person stay what happened */
    const best = (/** @type {App} */ K, /** @type {Row} */ p) => bestM(K, p).sc;
    const ownerOf = (/** @type {App} */ K, /** @type {Row} */ p) => {
      if (RL(K)) {
        const o = real(p).bo?.owner;
        return { n: (o && o.name) || "Not stated", real: /** @type {const} */ (true) };
      }
      const n = data(K).needs[0];
      return n && (n.own || []).length
        ? n.own[idx(K, real(p)) % n.own.length]
        : { n: "Not stated", real: /** @type {const} */ (true) };
    };
    const OWN = (/** @type {App} */ K) =>
      RL(K)
        ? uniq(K.P.map(p => ownerOf(K, p).n)).map(n => ({ n, real: /** @type {const} */ (true) }))
        : uniq(data(K).needs.flatMap(n => n.own.map(o => o.n))).flatMap(nm =>
            data(K)
              .needs.flatMap(n => n.own)
              .filter(o => o.n === nm)
              .slice(0, 1)
          );
    const recId = (/** @type {App} */ K, /** @type {Row} */ p) =>
      RL(K) || COPY ? boNum(real(p)) : "BND-" + (24113 + idx(K, real(p)) * 137);
    const LAST = [
      ["No message yet", ""],
      ["No message yet", ""],
      ["Invitation sent", `2 December, ${APPSERVICE.search}`],
      [STEPS[3], `Yesterday, ${APPSERVICE.search}`],
      ["Interview held", "2 December"],
      ["Sent to the client", "3 December"]
    ];
    const stPill = (/** @type {App} */ K, /** @type {number} */ s) =>
      `<span class="pill t-${STONE[s]}">${K.ic(SIC[s])}${STEPS[s]}</span>`;
    const sc = (/** @type {number | null} */ s, /** @type {number} */ sz, /** @type {boolean | undefined} */ nc) =>
      nc && s == null
        ? data(APP).noScore(sz)
        : s == null
          ? `<span class="ring o01pp-nos" style="--s:${sz}px;--v:0" data-tip="Not scored yet for this need"><b>?</b></span>`
          : `<span class="ring" style="--s:${sz}px;--v:${s}"><b>${s}</b></span>`;

    /* ---------------- the columns ---------------- */
    /** @returns {Col<Row>[]} */
    function columns(/** @type {App} */ K) {
      const X = data(K),
        na = `<span class="o01na">Not stated</span>`,
        pos = (/** @type {Person} */ p) => (p.positions || [])[0] || {};
      /** @param {string | null | undefined} v @param {string} [tip] */
      const e = (v, tip) => (v ? `<span class="e" data-tip="${K.esc(tip || v)}">${K.esc(v)}</span>` : na);
      const two = (/** @type {string | undefined} */ x, /** @type {string | undefined} */ y) =>
        x
          ? `<span class="o01st"><b class="e" data-tip="${K.esc(x)}">${K.esc(x)}</b>${y ? `<small class="e">${K.esc(y)}</small>` : ""}</span>`
          : na;
      const chips = (/** @type {string[] | undefined} */ xs, /** @type {number} */ k) =>
        xs && xs.length
          ? xs
              .slice(0, k)
              .map(x => `<span class="o01cp" data-tip="${K.esc(x)}">${K.esc(x)}</span>`)
              .join("") +
            (xs.length > k
              ? `<span class="o01cp m num" data-tip="${K.esc(xs.slice(k).join(", "))}">+${xs.length - k}</span>`
              : "")
          : na;
      const nd = (/** @type {number} */ i) => X.needs[i],
        ON = openList(K); /* NOW: the filter values list the open needs, their clients and teams */
      const clients = uniq(ON.map(n => n.client)),
        teams = uniq(ON.map(n => n.clientTeam));
      const cl = (/** @type {string} */ c) => X.needs.find(n => n.client === c);
      const ndChip = (/** @type {App} */ K, /** @type {Place} */ m) => {
        const n = nd(m.n);
        return `<span class="o01pp-nd" data-tip="${K.esc(`${n.need}, ${n.client} ${n.clientTeam}: ${STEPS[m.s]}, ${m.nc ? "no score until the assessment criteria are confirmed" : m.sc == null ? "not scored yet" : "score " + m.sc}`)}">${LG(K, n, "xs")}<span class="e">${K.esc(n.need)}</span><i class="o01pp-dot t-${STONE[m.s]}">${K.ic(SIC[m.s])}</i>${m.nc ? data(K).noScore(16) : `<b class="num">${m.sc == null ? "?" : m.sc}</b>`}</span>`;
      };
      return [
        /* 4 Dec, fix2-table: with a person open beside the list the column fits whole in the narrower table (its chips shorten with dots) */
        {
          id: "needs",
          g: "Needs",
          l: "Needs",
          cl: "o01pp-c-nd",
          w: Q.person != null ? 320 : 500,
          t: "list",
          quick: true,
          group: true,
          opts: ON.map(n => n.need),
          v: p => (p._m ? [nd(p._m.n).need] : ms(K, p).map(m => nd(m.n).need)),
          gl: v => {
            const n = X.needs.find(x => x.need === v) || X.needs.find(Boolean);
            return `${LG(K, n, "xs")}<b class="o01nt-gl">${K.esc(v)}</b><span class="o01pp-gc">${K.esc(n?.client)} · ${K.esc(n?.clientTeam)}</span>`;
          },
          td: p => {
            const m = ms(K, p),
              mine = p._m ? m.filter(x => x.n === p._m?.n) : m,
              rest = p._m ? m.filter(x => x.n !== p._m?.n) : [];
            return `<span class="o01pp-nds">${mine
              .slice(0, 2)
              .map(x => ndChip(K, x))
              .join(
                ""
              )}${rest.length ? `<span class="o01pp-more" data-tip="Also in ${K.esc(rest.map(x => nd(x.n).need).join(", "))}">+${plural(rest.length, "need")}</span>` : ""}</span>`;
          }
        },
        {
          id: "best",
          g: "Needs",
          l: "Best score",
          w: 92,
          t: "num",
          v: p => {
            const b = bestM(K, p).sc;
            return b == null ? "" : b;
          },
          td: p => {
            const b = bestM(K, p);
            return sc(b.sc, 30, b.nc);
          }
        },
        {
          id: "status",
          g: "Needs",
          l: "Furthest step",
          w: 140,
          t: "enum",
          opts: STEPS,
          quick: true,
          group: true,
          dir: ["Furthest step first", "Earliest step first"],
          v: p => STEPS[p._m ? p._m.s : furthest(K, p)],
          gl: v => stPill(K, STEPS.indexOf(v)),
          td: p => stPill(K, p._m ? p._m.s : furthest(K, p))
        },
        {
          id: "count",
          g: "Needs",
          l: "In needs",
          w: 84,
          t: "num",
          v: p => ms(K, p).length,
          td: p => `<span class="o01pp-cnt num">${ms(K, p).length}</span>`
        },
        {
          id: "client",
          g: "Client",
          l: "Client",
          w: 150,
          t: "list",
          quick: true,
          group: true,
          opts: clients,
          v: p => (p._c ? [p._c] : uniq(ms(K, p).map(m => nd(m.n).client))),
          gl: v => `${LG(K, cl(v) || X.needs.find(Boolean), "xs")}<b class="o01nt-gl">${K.esc(v)}</b>`,
          td: p => {
            const cs = p._c ? [p._c] : uniq(ms(K, p).map(m => nd(m.n).client));
            return `<span class="o01pp-cls">${cs.map(c => `<span class="o01pp-cl" data-tip="${K.esc(c)}">${LG(K, cl(c), "xs")}<span class="e">${K.esc(c)}</span></span>`).join("")}</span>`;
          }
        },
        {
          id: "cteam",
          g: "Client",
          l: "Client team",
          w: 168,
          t: "list",
          opts: teams,
          v: p => uniq(ms(K, p).map(m => nd(m.n).clientTeam)),
          td: p =>
            `<span class="o01pp-cls">${uniq(ms(K, p).map(m => nd(m.n).clientTeam))
              .map(x => `<span class="o01pp-tm e" data-tip="${K.esc(x)}">${K.esc(x)}</span>`)
              .join("")}</span>`
        },
        {
          id: "title",
          g: "Profile",
          l: "Job title",
          w: 180,
          t: "text",
          v: p => pos(p).title || "",
          td: p => e(pos(p).title)
        },
        {
          id: "company",
          g: "Profile",
          l: "Company",
          w: 164,
          t: "enum",
          group: true,
          v: p => String(pos(p).company || "").trim(),
          td: p => {
            const c = String(pos(p).company || "").trim();
            return c
              ? `<button class="o01nt-rel" data-t-pick="company" data-v="${K.esc(c)}" data-tip="Show only the people of ${K.esc(c)}"><i class="o01ct">${K.esc(c[0].toUpperCase())}</i><span class="e">${K.esc(c)}</span></button>`
              : na;
          }
        },
        {
          id: "loc",
          g: "Profile",
          l: "Location",
          w: 150,
          cl: "o01pp-c-loc",
          t: "text",
          v: p => K.city(p),
          td: p => `<span class="o01pp-loc">${K.ic("map-pin")}${e(K.city(p))}</span>`
        },
        {
          id: "exp",
          g: "Profile",
          l: "Experience",
          w: 108,
          cl: "o01pp-c-xp",
          t: "num",
          u: "years",
          v: (/** @type {Person} */ p) => (p.years_total == null ? "" : p.years_total),
          td: (/** @type {Person} */ p) =>
            p.years_total != null ? `<span class="num">${p.years_total} years</span>` : na
        },
        {
          id: "lang",
          g: "Profile",
          l: "Languages",
          w: 190,
          t: "list",
          v: p => (p.languages || []).map(l => l.name),
          td: p =>
            chips(
              (p.languages || []).map(l => l.name),
              2
            )
        },
        {
          id: "skills",
          g: "Profile",
          l: "Skills",
          w: 240,
          cl: "o01pp-c-sk",
          t: "list",
          v: (/** @type {Person} */ p) => p.skills || [],
          td: (/** @type {Person} */ p) => chips(p.skills, 2)
        },
        {
          id: "source",
          g: "Source",
          l: "Source",
          w: 132,
          t: "enum",
          opts: Object.keys(SRC),
          quick: true,
          group: true,
          v: p => srcOf(K, p),
          gl: v =>
            `${K.ic(SRC[v][0])}<b class="o01nt-gl">${v === "LinkedIn" ? (APPSERVICE.searchHead === "People search" ? "People search" : `${APPSERVICE.searchHead} search`) : v}</b>`,
          td: p => {
            const s = srcOf(K, p);
            return `<span class="o01pp-src s-${s.toLowerCase()}" data-tip="${SRC[s][1]}">${K.ic(SRC[s][0])}${s === "LinkedIn" ? (APPSERVICE.searchHead === "People search" ? "People search" : `${APPSERVICE.searchHead} search`) : s}</span>`;
          }
        },
        {
          id: "owner",
          g: "Owner",
          l: "Owner",
          w: 140,
          t: "enum",
          quick: true,
          group: true,
          opts: OWN(K).map(o => o.n),
          v: p => ownerOf(K, p).n,
          gl: v => `${ownFace(K, OWN(K).find(o => o.n === v) || OWN(K)[0], 20)}<b class="o01nt-gl">${K.esc(v)}</b>`,
          td: p =>
            `<span class="o01pp-own">${ownFace(K, ownerOf(K, p), 22)}<span class="e">${K.esc(ownerOf(K, p).n)}</span></span>`
        },
        {
          id: "last",
          g: "Contact",
          l: "Last message",
          w: 170,
          t: "text",
          v: p => LAST[p._m ? p._m.s : furthestAll(K, p)][0],
          td: p => {
            const l = lastOf(K, p._m ? p._m.s : furthestAll(K, p));
            return l[1] ? two(l[0], l[1]) : `<span class="o01na">${l[0]}</span>`;
          }
        },
        {
          id: "seq",
          g: "Contact",
          l: "Sequence",
          w: 196,
          t: "enum",
          group: true,
          opts: ["In a sequence", "Not in a sequence"],
          v: p =>
            RL(K)
              ? seqOf(K, p).length || Q.seq.has(idx(K, real(p)))
                ? "In a sequence"
                : "Not in a sequence"
              : furthestAll(K, p) >= 2 || Q.seq.has(idx(K, real(p)))
                ? "In a sequence"
                : "Not in a sequence",
          td: p => {
            const s = furthestAll(K, p);
            if (dnc(K, p)) return `<span class="o01na" data-tip="Do not contact: no sequence">Not offered</span>`;
            if (RL(K)) {
              const q = seqOf(K, p);
              return q.length
                ? two(q[0].name, "Dry run")
                : `<button class="o01lk" data-pp-seq="${idx(K, real(p))}">${K.ic("plus")}Add to a sequence</button>`;
            }
            return Q.seq.has(idx(K, real(p))) && s < 2
              ? two(`${APPSERVICE.networkHead} first touch`, "Step 1 waits, dry run")
              : s >= 2
                ? two(
                    `${APPSERVICE.networkHead} first touch`,
                    s === 2 ? "Step 1 of 3, sent 2 December" : "Stopped on the reply"
                  )
                : `<button class="o01lk" data-pp-seq="${idx(K, real(p))}">${K.ic("plus")}Add to a sequence</button>`;
          }
        },
        {
          id: "crm",
          g: "CRM",
          l: "CRM record",
          w: 164,
          t: "enum",
          group: true,
          opts: ["In CRM", "Not in the CRM"],
          v: p => (inB(K, p) ? "In CRM" : "Not in the CRM"),
          gl: v =>
            `<b class="o01nt-gl">${v === "In CRM" ? "In the CRM" : K.esc(v)}</b>` /* "In CRM" stays the stored filter value; the group head reads "the CRM" */,
          td: p =>
            RL(K)
              ? inB(K, p)
                ? `<span class="o01pp-bd">${K.ic("database")}<b class="num">${K.esc(recId(K, p))}</b><small>${boYear(real(p)) ? "Since " + boYear(real(p)) : ""}</small></span>`
                : `<span class="o01na" data-tip="${NOW}">Not in the CRM</span>`
              : inB(K, p)
                ? `<span class="o01pp-bd">${K.ic("database")}<b class="num">${recId(K, p)}</b><small>${Q.crm.has(idx(K, real(p))) ? "Today" : "Since " + (2021 + (idx(K, real(p)) % 4))}</small></span>`
                : `<button class="o01lk" data-pp-crm="${idx(K, real(p))}">${K.ic("plus")}Add to the CRM</button>`
        }
      ];
    }

    /* ---------------- copy mode (lane people-copy, journey R47): every person of Moonshine's own copy of CRM is a line of the one table ----------------
     Real mode and sample mode read the copy; copy=0 in the address gives the ten people of Moonshine back (the older tests).
     The table asks for the lines on screen only (spec.remote of screen-table.js). The people of Moonshine who are not in CRM come first. */
    /* REAL: the copy's list whenever the copy holds rows, whatever the live CRM's
     state (the sample CRM connector fills it on a new installation); the app's own people come first in it ("In Moonshine only").
     An empty copy, or one that does not answer: the app's own stored people, by the path of copy=0. Real mode asks when People opens (copyNow) or a person of the copy is opened from another screen (openPerson), never at the load of a page. */
    const copyHolds = (
      /** @type {{ counts?: { candidate?: number, resource?: number }, available?: boolean } | null} */ j
    ) => {
      const c = (j && j.counts) || {};
      return !!j && j.available !== false && (Number(c.candidate) || 0) + (Number(c.resource) || 0) > 0;
    };
    /* the empty People list with no filter set says what is true, with the screen's own way to start a search;
     "No one matches" stays for a search or a filter that leaves no one, "The copy did not answer" for a copy read that failed */
    const EMPTY0 = ["No one here yet", "People appear when a search finds them or the CRM is connected."];
    const plainEmpty = (/** @type {Element} */ root, /** @type {App} */ K) => {
      if (!O01MODE || O01MODE.mode !== "real") return;
      const st = T.state || {};
      if (filtered(st) || (COPY && CP.fail)) return;
      const box = root.querySelector(".o01nt-empty");
      if (!box || box.hasAttribute("data-pp-empty0")) return;
      box.setAttribute("data-pp-empty0", "");
      box.innerHTML = `<span class="tile t-soft">${K.ic("users")}</span><b>${EMPTY0[0]}</b><small>${EMPTY0[1]}</small><button class="btn sm pri" data-go="o01-search">${K.ic("search")}New search</button>`;
    };
    const OC = O01COPY;
    let COPY =
      !!OC &&
      OC.mode !== "real" &&
      !/[?&]copy=0(&|$)/.test(
        location.search
      ); /* real mode: set when People first draws (copyNow), not at every page load */
    /* CRM gives the experience as a band; the cell is 90 px wide (the drawing), so the band is written short: "6 to 10 years" as "6-10 years". The filter, the sort and the export keep CRM's own words. */
    const xpNone = (/** @type {string | undefined} */ l) => /^no experience$/i.test(String(l || "").trim());
    const xpShort = (/** @type {string} */ l) => (xpNone(l) ? "Not stated" : String(l));
    /** @type {string | null} */
    let PEND = null; /* a person another screen asked to open (O01PEOPLE.openPerson); the next draw reads it once */
    /** @type {CopyState} */
    const CP = {
      log: [],
      st: null,
      copyAt: null,
      busy: false,
      lines: new Map(),
      pages: new Map(),
      pend: new Set(),
      byId: new Map(),
      total: 0,
      rmN: 0,
      shown: 0,
      asks: 0,
      ready: false,
      q: {},
      stt: { q: "", f: [], view: "all", sort: [] },
      took: 0,
      A: [],
      all: 0,
      views0: null,
      sc: {},
      oid: {},
      poll: 0,
      words: [],
      cen: null,
      person: null,
      bmP: null,
      bmN: -1,
      bm: new Map(),
      fail: ""
    };
    /* doubles: the server holds the links and the doubtful pairs (routes /copy/doubles/check, /copy/doubles, /copy/doubles/decide); the page sends only ref, name, linkedin, mails, employer */
    /** @type {{ ok: boolean, total: number, pairs: Pair[], links: Map<string, { id: string }>, key: string, busy: boolean, note: string, v: number }} */
    const DB = { ok: false, total: 0, pairs: [], links: new Map(), key: "", busy: false, note: "", v: 0 };
    const dReal = () => COPY && OC.mode === "real";
    const dPost = async (/** @type {string} */ route, /** @type {{ [key: string]: unknown }} */ body) => {
      try {
        const r = await fetch("/api/v3/copy/doubles" + route, {
          method: "POST",
          credentials: "same-origin",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(body)
        });
        let j = null;
        try {
          j = await r.json();
        } catch (e) {
          j = null;
        }
        return { status: r.status, j };
      } catch (e) {
        return { status: 0, j: null };
      }
    };
    const dMails = (/** @type {Partial<Person>} */ p) => {
      const c = p.contact || {};
      return [
        ...new Set(
          [
            c.workEmail,
            ...(c.personalEmails || []),
            c.recommendedPersonalEmail,
            ...(c.emails || []).map(e => e && e.address)
          ].flatMap(x => (typeof x === "string" && x.trim() ? [x.trim()] : []))
        )
      ].slice(0, 10);
    };
    const dRef = (/** @type {Person} */ p) => ({
      ref: String(p.id).slice(0, 80),
      name: String(p.name || "").slice(0, 200),
      linkedin: String(p.linkedin || "").slice(0, 500),
      mails: dMails(p),
      employer: String(((p.positions || [])[0] || {}).company || "").slice(0, 200)
    });
    const dPeople = (/** @type {App} */ K) => K.P.filter(p => p && p.id && !(p.bo && p.bo.id));
    async function dList(/** @type {App} */ K) {
      const refs = dPeople(K)
          .map(p => String(p.id))
          .slice(0, 200),
        r = await dPost("", { offset: 0, limit: 50, refs });
      if (r.j && r.j.available !== false && r.status === 200) {
        DB.ok = true;
        DB.total = r.j.total;
        DB.pairs = r.j.pairs || [];
      }
    }
    async function doublesLoad(/** @type {App} */ K) {
      const ps = dPeople(K),
        key = ps.map(p => p.id).join("|");
      if (DB.busy || key === DB.key) return;
      DB.busy = true;
      DB.key = key;
      try {
        const links = new Map();
        let off = false;
        for (let i = 0; i < ps.length && !off; i += 200) {
          const r = await dPost("/check", { people: ps.slice(i, i + 200).map(dRef) });
          if (!r.j || r.j.available === false || r.status !== 200) {
            off = true;
            break;
          }
          (r.j.results || []).forEach((/** @type {{ ref: string, links?: { id: string }[] }} */ x) => {
            if (x.links && x.links[0]) links.set(x.ref, x.links[0]);
          });
        }
        if (off) {
          DB.ok = false;
          return;
        }
        DB.links = links;
        DB.v++;
        await dList(K);
        T.state._qk = undefined;
        REMOTE.query({ q: T.state.q, f: T.state.f, sort: T.state.sort, view: T.state.view });
        again(K);
      } finally {
        DB.busy = false;
      }
    }
    /* the values of a pair, line by line: [field, label, icon, the Moonshine value, the CRM value]; the e-mail is the reason of a link by mail, the same on both */
    /** @returns {[string, string, string, string, string][]} */
    const dFields = (/** @type {App} */ K, /** @type {Partial<Person>} */ p, /** @type {Pair} */ pr) => {
      /** @type {Partial<Line>} */
      const c = pr.copy || {},
        /** @type {Partial<Position>} */
        pos = (p.positions || [])[0] || {};
      return [
        ["name", "Name", "user", p.name || "", c.name || ""],
        ["title", "Job title", "briefcase", pos.title || p.headline || "", c.title || ""],
        ["company", "Employer", "building-2", pos.company || "", pr.employer || ""],
        ["loc", "Location", "map-pin", K.city(p) || "", c.city || ""]
      ];
    };
    /* a merge keeps the Moonshine person, takes the CRM link and the CRM value of each line picked "b"; the CRM record stays as it is */
    async function dMerge(/** @type {App} */ K, /** @type {Pair} */ pr) {
      const p = K.P.find(x => x && x.id === pr.ref);
      if (!p) return;
      const b = data(K).crm.toPerson(pr.copy || {}),
        pk = Q.dup.pick;
      dFields(K, p, pr).forEach(([f, , , , v]) => {
        if (pk[f] !== "b" || !v) return;
        if (f === "name") {
          const w = v.trim().split(/\s+/);
          Object.assign(p, {
            name: v,
            short: v,
            initials: (w[0][0] + (w.length > 1 ? w[w.length - 1][0] : "")).toUpperCase()
          });
        } else if (f === "title") {
          p.headline = v;
          if (p.positions && p.positions[0]) p.positions[0].title = v;
        } else if (f === "company") {
          if (p.positions && p.positions[0]) p.positions[0].company = v;
          else p.positions = [{ title: p.headline || null, company: v, from: null, to: "now" }];
        } else if (f === "loc") p.location = v;
      });
      p.bo = b.bo;
      data(K).save("data");
      return AppStore.flush(); /* the merge is written before the list is read again */
    }
    async function dDecide(/** @type {App} */ K, /** @type {string} */ decision) {
      const pr = DB.pairs[Math.min(Q.dup.i, DB.pairs.length - 1)];
      if (!pr) return;
      const r = await dPost("/decide", { pair: pr.pair, decision });
      DB.note = r.status === 404 || r.status === 409 ? "The list changed, so it was reloaded." : "";
      if (r.status === 200) {
        if (decision === "same") await dMerge(K, pr);
        DB.key = "";
        K.toast(
          decision === "same"
            ? "Merged: one person now. The CRM stays as it is"
            : `Kept as two people. ${APPBRAND.name} will not ask again`
        );
      }
      Q.dup.pick = {};
      await dList(K);
      Q.dup.i = 0;
      if (DB.key === "") await doublesLoad(K);
      again(K);
    }
    /* the states a person cannot reach by a true event, for the owner's review: sample mode reads copystate=import | noanswer; real mode ignores it */
    if (COPY && OC.mode !== "real") {
      const cs = /[?&]copystate=(import|noanswer)(&|$)/.exec(location.search);
      if (cs && OC.sample) OC.sample.set(cs[1] === "import" ? "importing" : "noanswer");
    }
    /** @type {WeakSet<Row | Line>} */
    const LN = new WeakSet();
    /** @param {Row | Line | null | undefined} p @returns {p is Line} */
    const isL = p => !!p && LN.has(p);
    const PG = 50;
    const fmt = (/** @type {number | string | null} */ n) => (Number(n) || 0).toLocaleString("en-GB");
    const ago = (/** @type {string} */ iso) => {
      const t = iso ? Date.parse(iso) : NaN;
      if (isNaN(t)) return "";
      const m = Math.max(0, Math.round((Date.now() - t) / 60000));
      return m < 1
        ? "just now"
        : m < 60
          ? m + " min ago"
          : m < 1440
            ? Math.round(m / 60) + " h ago"
            : Math.round(m / 1440) + " days ago";
    };
    const dm = (/** @type {string} */ iso) => {
      const t = new Date(iso);
      return isNaN(+t) ? "" : t.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
    };
    const hm = (/** @type {string} */ iso) => {
      const t = new Date(iso);
      return isNaN(+t) ? "" : String(t.getHours()).padStart(2, "0") + ":" + String(t.getMinutes()).padStart(2, "0");
    };
    /* the time of a copy as the tile shows it: the hour today, else the day and the hour */
    const when = (/** @type {string} */ iso) => {
      const t = new Date(iso);
      return isNaN(+t) ? "" : (t.toDateString() === new Date().toDateString() ? "" : dm(iso) + " ") + hm(iso);
    };
    const ini = (/** @type {string | null | undefined} */ nm) =>
      String(nm || "")
        .trim()
        .split(/\s+/)
        .filter(Boolean)
        .map(w => w[0])
        .slice(0, 2)
        .join("")
        .toUpperCase();
    const flat = (/** @type {string | null | undefined} */ s) =>
      String(s == null ? "" : s)
        .normalize("NFD")
        .replace(/[̀-ͯ]/g, "")
        .toLowerCase();
    const bm = (/** @type {App} */ K) => {
      if (CP.bmP !== K.P || CP.bmN !== K.P.length || CP.bmV !== DB.v) {
        CP.bmP = K.P;
        CP.bmN = K.P.length;
        CP.bmV = DB.v;
        CP.bm = new Map();
        K.P.forEach(p => {
          if (p && p.bo && p.bo.id) CP.bm.set(p.bo.id, p);
        });
        DB.links.forEach((l, ref) => {
          const p = K.P.find(x => x && x.id === ref);
          if (p) CP.bm.set(l.id, p);
        });
      }
      return CP.bm;
    };
    const only = (/** @type {App} */ K) =>
      K.P.filter(
        p => p && !(p.bo && p.bo.id) && !DB.links.has(p.id) && !Q.removed.has(idx(K, p))
      ); /* a person with a link is the line of the copy: one record, one line */
    const needIds = (/** @type {App} */ K) => [...bm(K)].filter(([, p]) => ms(K, p).length).map(x => x[0]);
    /* read8 (judge-people-8, line 10): the people in a need, as the view "In a need" counts them: the people of Moonshine only and the lines of the copy
     with an open need. The tile "Furthest step" counts these same people (it counted every person of Moonshine, a person in no need included) */
    const inNeedPeople = (/** @type {App} */ K) =>
      only(K)
        .filter(p => ms(K, p).length)
        .concat([...bm(K)].map(x => x[1]).filter(p => ms(K, p).length));
    const contactedIds = (/** @type {App} */ K) => [...bm(K)].filter(([, p]) => furthest(K, p) >= 2).map(x => x[0]);
    const needPeople = (/** @type {App} */ K, /** @type {(string | number)[]} */ names) =>
      [...bm(K)].filter(([, p]) => ms(K, p).some(m => names.includes(data(K).needs[m.n].need))).map(x => x[0]);
    /** @type {[string, string, number][]} */
    const AV = [
      ["On the bench", "bench", 0],
      ["Free within 30 days", "free60", 30],
      ["Free within 60 days", "free60", 60],
      ["Free within 90 days", "free60", 90]
    ];
    /** @type {{ [key: string]: string }} */
    const SORTS = {
      name: "name",
      state: "state",
      exp: "experience",
      loc: "town",
      owner: "owner",
      avail: "availability",
      upd: "updated"
    };
    /* The view tabs of the copy: the page's general views (All people, In a need, Not contacted) and, after "All people", one tab per
     saved view the CRM connector offers (the boot read's app.crm.views, else GET /api/v3/crm/views; [] when it offers none).
     A connector view with a general view's label is not drawn twice. The ids the copy's question knows (CVK) keep that question;
     any other view reads its people from GET /api/v3/crm/view?id=, page after page (crmView below); a 404 there drops the tab. */
    const GEN = [
      ["all", "All people", "users"],
      ["inneed", "In a need", "layers"],
      ["notcontacted", "Not contacted", "send"]
    ];
    /** @type {{ [id: string]: string[] }} */
    const CVK = {
      consultants: ["consultants", "briefcase"],
      bench: ["bench", "armchair"],
      "free-60": ["free60", "calendar-clock"],
      free60: ["free60", "calendar-clock"]
    };
    const crmViews = () => {
      const b = APPBOOT && APPBOOT.app && APPBOOT.app.crm;
      /** @type {{ id: string, label: string }[] | null} */
      let L = b && Array.isArray(b.views) ? b.views : null;
      if (!L) {
        try {
          const x = answerOf("/api/v3/crm/views");
          L = x.status === 200 ? JSON.parse(x.responseText).views || [] : [];
        } catch (e) {
          L = [];
        }
      }
      const gl = new Set(GEN.map(g => g[1].toLowerCase()));
      return (L || [])
        .filter(
          v => v && typeof v.id === "string" && typeof v.label === "string" && !gl.has(v.label.trim().toLowerCase())
        )
        .map(v => (CVK[v.id] ? [CVK[v.id][0], v.label, CVK[v.id][1]] : ["crm:" + v.id, v.label, "briefcase"]));
    };
    const VIEWS = [GEN[0], ...crmViews(), GEN[1], GEN[2]];
    /* the people of a connector view the copy's question does not know: their ids, read once, page after page; null while reading */
    /** @type {{ ids: { [view: string]: string[] }, busy: { [view: string]: boolean } }} */
    const CV = { ids: {}, busy: {} };
    function crmView(/** @type {App} */ K, /** @type {string} */ vid) {
      const id = vid.slice(4);
      if (CV.ids[vid] || CV.busy[vid]) return CV.ids[vid] || null;
      CV.busy[vid] = true;
      (async () => {
        /** @type {string[]} */
        const out = [];
        /** @type {string | null} */
        let after = null;
        for (let i = 0; i < 50; i++) {
          /** @type {Response} */
          const r = await fetch(
            "/api/v3/crm/view?id=" + encodeURIComponent(id) + (after ? "&after=" + encodeURIComponent(after) : ""),
            { credentials: "same-origin" }
          );
          if (r.status === 404) {
            T.state.saved = T.state.saved.filter((/** @type {{ id: string }} */ v) => v.id !== vid);
            if (T.state.view === vid) T.state.view = "all";
            CV.busy[vid] = false;
            again(K);
            return;
          }
          if (!r.ok) break;
          /** @type {{ people?: { id?: string | number }[], next?: string }} */
          const j = await r.json();
          (j.people || []).forEach(p => p && p.id != null && out.push(String(p.id)));
          after = j.next || null;
          if (!after) break;
        }
        CV.ids[vid] = out;
        CV.busy[vid] = false;
        if (T.state.view === vid) {
          T.state._qk = undefined;
          REMOTE.query({ q: T.state.q, f: T.state.f, sort: T.state.sort, view: T.state.view });
        }
        again(K);
      })().catch(() => {
        CV.ids[vid] = [];
        CV.busy[vid] = false;
        again(K);
      });
      return null;
    }
    /* the bound of an Experience filter in whole years of work, or null while the box is empty */
    const yrs = (/** @type {Filter} */ f) => {
      const n = Math.floor(+[f.v].flat()[0]);
      return [f.v].flat()[0] === "" || !Number.isFinite(n) || n < 0 ? null : Math.min(100, n);
    };
    const yrsOk = (/** @type {Person} */ p, /** @type {Filter} */ f) => {
      const b = yrs(f),
        y = p.years_total;
      return b == null || (typeof y === "number" && (f.op === "lte" ? y <= b : y >= b));
    };
    /* the state of the table (find, filters, view, sort) as the question the copy answers */
    function qOf(/** @type {App} */ K, /** @type {TableState} */ st) {
      const v = st.view;
      /** @type {Question} */
      const q = {
        removed: st.q ? "with" : "without"
      }; /* a person gone from CRM is a grey line only when a find reaches them: one number everywhere */
      if (v === "consultants" || v === "bench" || v === "free60") {
        q.view = v;
        if (v === "free60") q.withinDays = 60;
        if (!(st.sort || []).length) {
          q.sort = "availability";
          q.dir = "asc";
        }
      }
      if (v === "inneed") q.ids = needIds(K).slice(0, 200);
      if (typeof v === "string" && v.startsWith("crm:"))
        q.ids = (crmView(K, v) || []).slice(0, 200); /* a connector view: its people, read from the connector */
      if (v === "notcontacted") {
        q.view = "notcontacted";
        q.exceptIds = contactedIds(K).slice(0, 500);
      }
      if (st.q) q.q = st.q;
      (st.f || []).forEach(f => {
        const xs = [f.v].flat();
        if (f.c === "state") {
          const ys = xs.map(x => CP.sc[x]).filter(x => x != null);
          q.states = ys.map(y => (typeof y === "object" ? y.code : y)).filter(y => y !== undefined);
          const k = ys.find(y => typeof y === "object");
          if (k) q.kind = k.kind;
        } else if (f.c === "skills") q.skills = xs;
        else if (f.c === "loc") q.towns = xs;
        else if (f.c === "owner") q.owners = xs.flatMap(x => CP.oid[x] || []);
        else if (f.c === "avail") {
          const a = AV.find(x => x[0] === xs[0]);
          if (a) {
            q.view = a[1];
            if (a[2]) q.withinDays = a[2];
          }
        } else if (f.c === "exp" && yrs(f) != null) q[f.op === "lte" ? "maxYears" : "minYears"] = yrs(f);
        else if (f.c === "needs") q.ids = needPeople(K, xs).slice(0, 200);
      });
      if (q.ids && !q.ids.length) q.ids = ["none:0"];
      if (q.states && !q.states.length) delete q.states;
      if (q.states && !q.view && !q.kind)
        q.kind = "candidate"; /* candidate and consultant states share numbers: a state is sent with a kind or a view */
      const s = (st.sort || [])[0];
      if (s && SORTS[s.k]) {
        q.sort = SORTS[s.k];
        q.dir = s.d < 0 ? "desc" : "asc";
      }
      return q;
    }
    /* the people of Moonshine who are not in CRM that belong to the open view (the same rule gives the number on the tab) */
    const inV = (/** @type {App} */ K, /** @type {Person} */ p, /** @type {string} */ v) =>
      v === "inneed" ? ms(K, p).length > 0 : v === "notcontacted" ? furthest(K, p) < 2 : true;
    const aList = (/** @type {App} */ K, /** @type {TableState} */ st, /** @type {string[]} */ words) => {
      const fs = st.f || [],
        nf = fs.filter(f => f.c === "needs"),
        xf = fs.filter(f => f.c === "exp");
      if (fs.length !== nf.length + xf.length || !(!st.view || ["all", "notcontacted", "inneed"].includes(st.view)))
        return [];
      const names = nf.flatMap(f => [f.v].flat()),
        X = data(K);
      return sortA(
        K,
        only(K).filter(
          p =>
            inV(K, p, st.view) &&
            (!names.length || ms(K, p).some(m => names.includes(X.needs[m.n].need))) &&
            xf.every(f => yrsOk(p, f)) &&
            words.every(w => hay(p).includes(w))
        ),
        st
      );
    };
    /** @type {{ [key: string]: (K: App, p: Row) => string | number | null | undefined }} */
    const A_KEY = {
      state: (/** @type {App} */ K, p) => furthest(K, p),
      exp: (/** @type {App} */ K, /** @type {Person} */ p) => p.years_total,
      loc: (/** @type {App} */ K, p) => K.city(p),
      owner: (/** @type {App} */ K, p) => ownerOf(K, p).n,
      name: (/** @type {App} */ K, p) => p.name
    };
    function sortA(/** @type {App} */ K, /** @type {Person[]} */ A, /** @type {TableState} */ st) {
      const s = (st.sort || [])[0],
        f = s && A_KEY[s.k];
      if (!f) return A;
      const v = A.map(
        /** @returns {[Person, string | number | null]} */ p => {
          const x = f(K, p);
          return [p, x == null || x === "" || x === "Not stated" ? null : x];
        }
      );
      v.sort((x, y) => {
        const a = x[1],
          b = y[1];
        if (a === null || b === null) return Number(a === null) - Number(b === null);
        return (
          (typeof a === "number" && typeof b === "number" ? a - b : String(a).localeCompare(String(b), "en")) * s.d
        );
      });
      return v.map(x => x[0]);
    }
    const sorted = () => !!(CP.stt && (CP.stt.sort || []).length);
    const GH = { a: { __gh: "a" }, b: { __gh: "b" } };
    const hA = () => (CP.ready && sorted() && CP.A.length ? 1 : 0),
      hB = () => (hA() && CP.total ? 1 : 0),
      off0 = () => hA() + CP.A.length + hB();
    const hay = (/** @type {Person} */ p) =>
      flat([p.name, p.short, ((p.positions || [])[0] || {}).title, (p.skills || []).join(" ")].join(" "));
    const filtered = (/** @type {TableState} */ st) =>
      !!(st.q || (st.f || []).length || (st.view && st.view !== "all"));
    /* a new question: the lines of the older answer stay on screen until the new answer comes (the slot makes an older answer stale) */
    const lg = (/** @type {string} */ ev, /** @type {string} */ x) => {
      CP.log.push([Math.round(performance.now()), ev, x]);
      if (CP.log.length > 120) CP.log.shift();
    }; /* the order of the questions and answers, read by the tests */
    function ask(/** @type {TableState} */ st) {
      const K = APP,
        q = qOf(K, st),
        tk = ++CP.asks,
        words = flat(st.q).split(/\s+/).filter(Boolean);
      CP.fail = "";
      lg("ask", tk + ":" + st.q);
      OC.people({ ...q, offset: 0, limit: PG }, "pp").then((/** @type {CopyAnswer} */ a) => {
        if (tk !== CP.asks || !a || a.stale) {
          lg("drop", tk + ":" + st.q + (a && a.stale ? " stale" : " old"));
          return;
        }
        lg("answer", tk + ":" + st.q + " total " + (a && a.total));
        if (a.available === false) {
          CP.fail = a.reason || "The copy did not answer";
          CP.ready = true;
          CP.total = 0;
          CP.rmN = 0;
          CP.pages = new Map();
          CP.lines = new Map();
          CP.A = [];
          CP.shown++;
          T.fill();
          return;
        }
        CP.q = q;
        CP.stt = st;
        CP.words = words;
        CP.took = a.tookMs || 0;
        CP.total = a.total;
        CP.rmN = 0;
        CP.A = aList(K, st, words);
        CP.pages = new Map([[0, a.people]]);
        CP.lines = new Map();
        CP.pend.clear();
        a.people.forEach((l, j) => {
          LN.add(l);
          CP.lines.set(j, l);
          CP.byId.set(l.id, l);
        });
        CP.ready = true;
        CP.shown++;
        T.fill();
        const pg = document.querySelector(".o01pp-page");
        if (pg) {
          pg.classList.add("o01pp-rise");
          setTimeout(() => pg.classList.remove("o01pp-rise"), 450);
        }
      });
      views0(K);
    }
    function more(/** @type {number} */ p) {
      const tk = CP.shown;
      CP.pend.add(p);
      OC.people({ ...CP.q, offset: p * PG, limit: PG }, "pp" + p).then((/** @type {CopyAnswer} */ r) => {
        CP.pend.delete(p);
        if (tk !== CP.shown || !r || r.stale || r.available === false) return;
        CP.pages.set(p, r.people);
        r.people.forEach((l, j) => {
          LN.add(l);
          CP.lines.set(p * PG + j, l);
          CP.byId.set(l.id, l);
        });
        T.patch();
      });
    }
    function views0(/** @type {App} */ K) {
      if (CP.v0busy) return;
      CP.v0busy = true;
      OC.people({ counts: true, limit: 0, removed: "without", exceptIds: contactedIds(K).slice(0, 500) }, "pp-v").then(
        (/** @type {CopyAnswer} */ r) => {
          CP.v0busy = false;
          if (r && r.views) {
            CP.views0 = r.views;
            T.fill();
          }
        }
      );
    }
    /* a count that changed since the last drawing rolls to its new value: the recipe of rollCounts in screen-need.js (that function is private to the need page) */
    const stillNow = () =>
      document.documentElement.classList.contains("still") ||
      !!(typeof window.matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches);
    const asNum = (/** @type {string} */ t) => (/^[\d,]+$/.test(t) ? +t.replace(/,/g, "") : NaN);
    function rollNums() {
      /** @type {(Element & { __tk?: number, __rt?: string, __to?: string })[]} */
      const els = [
          ...document.querySelectorAll(
            ".o01pp-page [data-t-count], .o01pp-page [data-t-view] em.num, .o01pp-page [data-pp-total], .o01pp-page .o01pp-gauge b"
          )
        ],
        was = CP.nums || new Map(),
        now = new Map();
      els.forEach(el => {
        const k = el.matches("[data-t-count]")
            ? "c"
            : el.matches("[data-pp-total]")
              ? "t"
              : el.matches(".o01pp-gauge b")
                ? "g"
                : "v" + el.closest("[data-t-view]")?.getAttribute("data-t-view"),
          shown = el.textContent,
          to = el.__rt !== undefined && shown === el.__rt && el.__to !== undefined ? el.__to : shown;
        now.set(
          k,
          to
        ); /* a text this function wrote while rolling is not a value: the value is the roll's target (else a redraw in the middle of a roll froze the count on an in-between number) */
        const from = was.get(k);
        if (from === undefined || from === to || stillNow()) {
          if (from !== to || stillNow()) {
            el.__tk = (el.__tk || 0) + 1;
            el.__rt = el.__to = undefined;
            if (el.textContent !== to) el.textContent = to;
          }
          return;
        }
        const a = asNum(from),
          b = asNum(to);
        if (!isNaN(a) && !isNaN(b)) {
          const t0 = performance.now(),
            tk = (el.__tk = (el.__tk || 0) + 1);
          el.__to = to;
          const step = (/** @type {number} */ t) => {
            const x = Math.min(1, (t - t0) / 200),
              e = 1 - Math.pow(1 - x, 3);
            if (!el.isConnected || el.__tk !== tk) return;
            if (x < 1) {
              el.__rt = el.textContent = fmt(Math.round(a + (b - a) * e));
              requestAnimationFrame(step);
            } else {
              el.textContent = to;
              el.__rt = el.__to = undefined;
            }
          };
          requestAnimationFrame(step);
        } else if (el.animate)
          el.animate(
            [
              { transform: "translateY(55%)", opacity: 0.15 },
              { transform: "none", opacity: 1 }
            ],
            { duration: 200, easing: "cubic-bezier(.2,.8,.2,1)" }
          );
      });
      CP.nums = now;
    }
    /* the page fills the window and the list scrolls inside its own box: the tiles, the views and the find box stay where they are */
    const sizePage = (/** @type {Element} */ root) => {
      const pg = one(root, ".o01pp-page");
      if (!pg) return;
      const cs = getComputedStyle(root);
      CP.pph = Math.max(300, root.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom));
      pg.style.setProperty("--pph", CP.pph + "px");
    };
    /* a count that rolls always ends on the number the table holds: 320 ms after the last answer the element is compared with the table's own number and put right (the fix is logged, so a run that needed it is visible) */
    function settle() {
      clearTimeout(CP.settleT);
      CP.settleT = setTimeout(() => {
        /** @type {(Element & { __tk?: number }) | null} */
        const c = document.querySelector(".o01pp-page [data-t-count]");
        if (c && T.state._rl !== undefined && c.textContent !== REMOTE.count()) {
          lg("settle-fix", c.textContent + " -> " + REMOTE.count());
          c.__tk = (c.__tk || 0) + 1;
          c.textContent = REMOTE.count();
          if (CP.nums) CP.nums.set("c", c.textContent);
        }
      }, 320);
    }
    const nOnly = (/** @type {App} */ K) => only(K).length;
    const ir = (/** @type {App} */ K, /** @type {{ all?: number }} */ v) => {
      const n = impN();
      return n === null
        ? 1
        : Math.min(
            1,
            (n - nOnly(K)) / Math.max(1, v.all || 1)
          ); /* during an import every view is counted over the people imported so far */
    };
    const impN = () =>
      CP.st && CP.st.run && !filtered(CP.stt)
        ? allCount(APP)
        : null; /* during an import one count: what is read so far */
    const allCount = (/** @type {App} */ K) => {
      const c = (CP.st && CP.st.counts) || {};
      return (c.candidate || 0) + (c.resource || 0) + nOnly(K);
    };
    const REMOTE = {
      version: () => CP.shown,
      total: () => (CP.ready ? off0() + CP.total : 12),
      line: (/** @type {number} */ i) => {
        const a = hA();
        if (a && i === 0) return GH.a;
        const j = i - a,
          A = CP.A.length;
        if (j < A) return CP.A[j];
        if (hB() && j === A) return GH.b;
        return CP.lines.get(j - A - hB());
      },
      need(/** @type {number} */ a, /** @type {number} */ b) {
        if (!CP.ready) return;
        const A = off0(),
          c1 = Math.min(b - A, CP.total);
        if (c1 <= 0) return;
        for (let p = Math.floor(Math.max(0, a - A) / PG); p <= Math.floor((c1 - 1) / PG); p++)
          if (!CP.pages.has(p) && !CP.pend.has(p)) more(p);
      },
      query: ask,
      /* every line of the view, for a file: the pages not read yet are asked first (at most 100 pages of 50) */
      async every() {
        if (!CP.ready) return [];
        const tk = CP.shown,
          n = Math.min(CP.total, 100 * PG);
        for (let p = 0; p * PG < n; p++) {
          if (CP.pages.has(p)) continue;
          /** @type {CopyAnswer} */
          const r = await OC.people({ ...CP.q, offset: p * PG, limit: PG }, "pp-x" + p);
          if (tk !== CP.shown) break;
          if (!r || r.stale || r.available === false) continue;
          CP.pages.set(p, r.people);
          r.people.forEach((l, j) => {
            LN.add(l);
            CP.lines.set(p * PG + j, l);
            CP.byId.set(l.id, l);
          });
        }
        return [...CP.A, ...Array.from({ length: n }, (_, i) => CP.lines.get(i)).filter(l => !!l)];
      },
      cN: () => (CP.ready ? (impN() ?? CP.A.length + CP.total) : 0),
      count: () => fmt(REMOTE.cN()),
      of: () => (CP.ready && filtered(CP.stt) ? ` of ${fmt(allCount(APP))}` : ""),
      viewCount(/** @type {string} */ id) {
        const K = APP,
          v = CP.views0 || {};
        const n =
          id === "all"
            ? (impN() ?? (v.all || 0) + nOnly(K))
            : id === "inneed"
              ? inNeedPeople(K).length
              : id === "notcontacted"
                ? Math.round((v.notcontacted || 0) * ir(K, v)) + only(K).filter(p => furthest(K, p) < 2).length
                : String(id).startsWith("crm:")
                  ? (CV.ids[id] || []).length
                  : Math.round((v[id] || 0) * ir(K, v));
        return fmt(Math.min(n, id === "all" ? n : (impN() ?? n)));
      },
      gh: (/** @type {{ __gh: string }} */ h) => {
        const K = APP,
          a = h.__gh === "a",
          n = a ? CP.A.length : CP.total;
        return `<div class="o01nt-gh o01pp-gh" data-pp-gh="${h.__gh}" role="row"><span class="o01nt-ghi">${K.ic(a ? "cloud-off" : "database")}<b class="o01nt-gl">${a ? `In ${K.esc(APPBRAND.name)} only` : "In the CRM"}</b><span class="o01nt-gn num">${fmt(n)} ${n === 1 ? "person" : "people"}</span><small class="o01pp-ghs">${a ? "Not in the CRM, sorted apart" : "The CRM copy"}</small></span></div>`;
      },
      emptyTitle: () => (CP.fail ? "The copy did not answer" : filtered(CP.stt) ? "No one matches" : EMPTY0[0]),
      emptyText: () =>
        CP.fail ||
        (CP.stt.q
          ? `Nothing for “${CP.stt.q}” in the CRM copy`
          : filtered(CP.stt)
            ? "The filters leave no one in the CRM copy"
            : EMPTY0[1]),
      foot(/** @type {number} */ first) {
        if (!CP.ready) return "";
        const st = CP.stt,
          n = REMOTE.cN(),
          c = n;
        if (!n) return "";
        if (st.q)
          return `<b>${fmt(c)} found</b><span>in ${CP.took < 10 ? "under 0.01" : (CP.took / 1000).toFixed(2)} s · in names, titles and skills</span>`;
        if ((st.f || []).length)
          return `<b>${fmt(c)} of ${fmt(allCount(APP))}</b><span>· ${st.f.map(f => (f.c === "exp" ? `experience ${f.op === "lte" ? "at most" : "at least"} ${[f.v].flat()[0]} years` : [f.v].flat().join(" or "))).join(", ")}</span>`;
        const a = Math.min(n, Math.floor(first / PG) * PG + 1),
          b = Math.min(n, a + PG - 1);
        return `<b>${fmt(a)} to ${fmt(b)} of ${fmt(c)}</b>${st.view && st.view !== "all" && st.view !== "inneed" && st.view !== "notcontacted" && !(st.sort || []).length ? "<span>· sorted by availability, the soonest free first</span>" : ""}`;
      },
      async facet(/** @type {string} */ id, /** @type {string} */ text, /** @type {TableState} */ st) {
        const K = APP,
          kind = { state: "state", skills: "skill", loc: "town", owner: "owner" }[id];
        if (id === "needs") {
          const X = data(K),
            A = only(K),
            B = [...bm(K)].map(x => x[1]),
            inN = (/** @type {Row} */ p, /** @type {Need} */ n) =>
              ms(K, p).some(
                m => m.n === n.i
              ); /* the people of Moonshine only and the people of the copy, as the view "In a need" counts them */
          const items = openList(K).map(n => ({
            v: n.need,
            /* NOW: the open needs (open-rule) */ n: A.filter(p => inN(p, n)).length + B.filter(p => inN(p, n)).length
          }));
          return { items, note: `The needs of ${APPBRAND.name}` };
        }
        if (id === "avail") {
          const base = { ...qOf(K, { ...st, f: (st.f || []).filter(f => f.c !== "avail") }), limit: 0 };
          const rs = await Promise.all(
            AV.map(a => OC.people({ ...base, view: a[1], withinDays: a[2] || undefined }, "pp-f" + a[0]))
          );
          return {
            items: AV.map((a, i) => ({ v: a[0], n: (rs[i] && rs[i].total) || 0 })),
            note: "Free people of the copy"
          };
        }
        if (!kind) return { items: [], note: "" };
        /** @type {CopyAnswer | null} */
        const r = await OC.people({ ...qOf(K, st), limit: 0, facets: [kind], facetQ: text || undefined }, "pp-f");
        if (!r || r.stale) return { stale: true, items: [] };
        const fx = (r.facets || {})[kind] || [];
        const both =
          kind === "state" ? fx.filter(o => fx.some(x => x !== o && x.code === o.code && x.kind !== o.kind)) : [];
        const items = fx.map(o =>
          kind === "state"
            ? (() => {
                const dup = both.includes(o),
                  v = dup
                    ? o.label + ", " + (o.kind === "resource" || o.kind === "consultant" ? "consultants" : "candidates")
                    : (o.label ?? "");
                CP.sc[String(v)] = o.kind
                  ? { code: o.code, kind: o.kind === "resource" ? "consultant" : o.kind }
                  : o.code;
                return { v, n: o.n };
              })()
            : kind === "owner"
              ? ((CP.oid[String(o.name)] = o.id), { v: o.name ?? "", n: o.n })
              : { v: o.v ?? "", n: o.n }
        );
        return { items, note: "", menuNote: true };
      },
      menuNote: (/** @type {string} */ id, /** @type {{ menuNote?: boolean, note?: string } | null} */ fx) =>
        fx && fx.menuNote ? `Most frequent among these ${fmt(REMOTE.cN())}` : fx ? fx.note : "",
      can: {
        sort: ["state", "exp", "loc", "owner", "avail", "upd"],
        filter: ["state", "skills", "loc", "owner", "needs", "avail", "exp"],
        find: ["skills", "loc"]
      }
    };
    /* the status of the copy: the tile, the banner, the polling while an import runs */
    /* The server calls a heartbeat
     older than 60 s stale and its next tick resumes that run (crm-copy/run.mjs STALE_HEARTBEAT_SECONDS); after three of them the page shows
     the import as paused, not running. CP.raw is the answer as it came; CP.st the same answer with such a run moved to staleRun. */
    const STALE_MS = 180000;
    const really = (/** @type {CopyRun | null | undefined} */ r) => {
      if (!r) return null;
      const hb = Date.parse(r.heartbeatAt || "");
      return !isNaN(hb) && Date.now() - hb > STALE_MS ? null : r;
    };
    function newStatus(/** @type {CopyStatus} */ s0, /** @type {boolean} */ redraw) {
      const was = CP.st && CP.st.run,
        r = really(s0.run),
        s = r === s0.run ? s0 : { ...s0, run: null, staleRun: s0.run };
      CP.raw = s0;
      CP.st = s;
      if (s.syncedAt) CP.copyAt = s.syncedAt;
      /* a running copy is read again every quarter second for its first 4 s (a short copy's end shows at once), every second up to 30 s, then every 5 s */
      if (s0.run && !CP.poll) {
        CP.pollN = 0;
        CP.poll = setInterval(() => {
          if (!document.querySelector(".o01pp-page") || !(CP.raw && CP.raw.run)) {
            clearInterval(CP.poll);
            CP.poll = 0;
            return;
          }
          const n = (CP.pollN = (CP.pollN ?? 0) + 1);
          if (n > 16 && (n > 120 ? n % 20 : n % 4)) return;
          OC.forget();
          refresh();
        }, 250);
      }
      if (was && !s.run) {
        OC.forget();
        T.state._qk = undefined;
        ask(T.state.q !== undefined ? { q: T.state.q, f: T.state.f, sort: T.state.sort, view: T.state.view } : CP.stt);
      }
      if (redraw) again(APP);
    }
    function refresh() {
      if (CP.busy) return;
      CP.busy = true;
      OC.status().then((/** @type {CopyStatus | null} */ s) => {
        CP.busy = false;
        if (s && s.available !== false && s !== CP.raw) newStatus(s, true);
        else if (s && s.available === false && !CP.st) {
          CP.st = s;
          again(APP);
        }
      });
    }
    /* the sample copy hides its date in the no-answer state: it is read once from the synced state, then the no-answer state is put back (sample mode only) */
    function sampleCopyAt() {
      if (CP.caTried || OC.mode === "real" || !OC.sample) return;
      CP.caTried = true;
      OC.sample.set("synced");
      OC.forget();
      OC.status().then((/** @type {CopyStatus | null} */ g) => {
        if (g && g.syncedAt) CP.copyAt = g.syncedAt;
        OC.sample.set("noanswer");
        OC.forget();
        refresh();
      });
    }
    function copySt() {
      const pk = OC.peek("status");
      if (pk) {
        if (CP.raw !== pk) newStatus(pk, false);
        if (failedNow(pk) && !CP.copyAt) sampleCopyAt();
      } else refresh();
      return CP.st;
    }
    const failedNow = (/** @type {CopyStatus | null | undefined} */ s) =>
      !!(s && s.lastFailed && (!s.syncedAt || Date.parse(s.lastFailed.endedAt) > Date.parse(s.syncedAt)));
    function copyTile(/** @type {App} */ K) {
      const s = CP.st,
        run = s && s.run,
        fl = failedNow(s),
        o = run && run.progress && run.progress.objects,
        pc = o
          ? Math.round(
              (100 * ((o.candidate?.read ?? NaN) + (o.resource?.read ?? NaN))) /
                Math.max(1, (o.candidate?.total ?? NaN) + (o.resource?.total ?? NaN))
            )
          : 0;
      const left =
        run && run.progress && run.progress.speed && run.progress.speed.projectedEnd
          ? Math.max(1, Math.round((Date.parse(run.progress.speed.projectedEnd) - Date.now()) / 60000))
          : 0;
      if (run)
        return `<div class="card o01pp-k o01pp-hide" data-pp-copy><span class="o01pp-gauge" style="--v:${pc}"><b class="num">${pc}%</b></span><div class="o01pp-t"><b>Importing</b><small>${left ? left + " min left" : `CRM to ${K.esc(APPBRAND.name)}`}</small></div></div>`;
      if (!s)
        return `<div class="card o01pp-k o01pp-hide" data-pp-copy><span class="tile sm t-soft">${K.ic("database")}</span><div class="o01pp-t"><b>CRM</b><small>Reading the copy</small></div></div>`;
      if (s.available === false)
        return `<div class="card o01pp-k o01pp-hide" data-pp-copy><span class="tile sm t-soft">${K.ic("database")}</span><div class="o01pp-t"><b>CRM</b><small>No import yet</small></div><button class="btn icon sm o01pp-sub" data-pp-sync data-tip="Sync now">${K.ic("refresh-cw")}</button></div>`;
      if (paused(s)) {
        const f = fullN(s);
        return `<div class="card o01pp-k o01pp-hide o01pp-pz" data-pp-copy data-pp-paused><span class="tile sm t-warn">${K.ic("pause")}</span><div class="o01pp-t"><b>Import paused</b>${f ? `<small data-pp-fulln data-tip="${fmt(f[0])} of ${fmt(f[1])} people of the CRM have their full record in ${K.esc(APPBRAND.name)}">${fmt(f[0])} of ${fmt(f[1])} full records</small>` : ""}<button class="btn xs o01pp-res" data-pp-resume>${K.ic("play")}Resume import</button></div></div>`;
      }
      if (fl)
        return `<div class="card o01pp-k o01pp-hide" data-pp-copy><span class="tile sm t-warn">${K.ic("triangle-alert")}</span><div class="o01pp-t"><b>CRM</b><small ${CP.copyAt ? `data-tip="Copy of ${K.esc(dm(CP.copyAt) + " " + hm(CP.copyAt))}"` : ""}>No answer</small></div></div>`;
      return `<div class="card o01pp-k o01pp-hide" data-pp-copy><span class="tile sm t-soft">${K.ic("database")}</span><div class="o01pp-t"><b>CRM</b><small data-tip="Copy made ${K.esc(s.syncedAt ? dm(s.syncedAt) + " " + hm(s.syncedAt) + ", " + ago(s.syncedAt) : "never")}">${CP.sync === "busy" ? "Checking" : CP.sync === "done" ? "Up to date, just now" : s.syncedAt ? "Copied " + when(s.syncedAt) : "Not yet"}</small></div><button class="btn icon sm o01pp-sub o01pp-spin ${CP.sync === "busy" ? "o01pp-spinning" : ""}" data-pp-sync data-tip="Sync now" title="Sync with the CRM now" aria-label="Sync with the CRM now">${K.ic("refresh-cw")}</button></div>`;
    }
    /*
     The second line counts the full records when the answer gives them: the stalled run's own counters, else counts.fullPeople of the copy. */
    const paused = (/** @type {CopyStatus} */ s) =>
      !!s && s.available !== false && !s.run && !s.syncedAt && !failedNow(s);
    const fullN = (/** @type {CopyStatus} */ s) => {
      const o = s.staleRun && s.staleRun.progress && s.staleRun.progress.objects,
        c = s.counts || {};
      if (
        o &&
        o.candidate &&
        o.resource &&
        Number.isFinite(o.candidate.written + o.resource.written) &&
        o.candidate.total + o.resource.total > 0
      )
        return [o.candidate.written + o.resource.written, o.candidate.total + o.resource.total];
      const t = (c.candidate || 0) + (c.resource || 0);
      return typeof c.fullPeople === "number" && Number.isFinite(c.fullPeople) && t > 0
        ? [Math.min(c.fullPeople, t), t]
        : null;
    };
    function banner(/** @type {App} */ K) {
      if (!COPY) return "";
      const s = CP.st;
      if (!s) return "";
      if (s.run) {
        const o = (s.run.progress && s.run.progress.objects) || {},
          rd = (o.candidate?.read ?? NaN) + (o.resource?.read ?? NaN),
          tt = (o.candidate?.total ?? NaN) + (o.resource?.total ?? NaN),
          wr = (o.candidate?.written ?? NaN) + (o.resource?.written ?? NaN),
          pc = Math.round((100 * rd) / Math.max(1, tt));
        const sp = s.run.progress && s.run.progress.speed,
          left =
            sp && sp.projectedEnd ? Math.max(1, Math.round((Date.parse(sp.projectedEnd) - Date.now()) / 60000)) : 0;
        return `<div class="o01pp-bn" data-pp-banner><span class="o01pp-bs">${K.ic("loader")}</span><b>Importing from the CRM</b><span class="o01pp-bb"><i style="width:${pc}%"></i></span><span class="o01pp-bt">${fmt(rd)} of ${fmt(tt)} people from the CRM · full records ${fmt(wr)}${left ? " · about " + left + " min left" : ""}</span><button class="btn xs" data-pp-stop>Stop</button></div>`;
      }
      if (failedNow(s))
        return `<div class="o01pp-bn warn" data-pp-banner>${K.ic("triangle-alert")}<b>The CRM did not answer at ${hm(s.lastFailed?.endedAt ?? "")}.</b><span class="o01pp-bt">${CP.copyAt ? `You see the copy of ${dm(CP.copyAt)} ${hm(CP.copyAt)}.` : "You see the copy of the last import."} ${K.esc(APPBRAND.name)} tries again every hour.</span><button class="btn xs" data-pp-retry>Retry now</button></div>`;
      return "";
    }
    /* the line of a person of Moonshine in the shape the cells read, so a line of CRM and a person of Moonshine share every column */
    /** @returns {LineView} */
    const atl = (/** @type {App} */ K, /** @type {Person} */ p) => {
      const pos = (p.positions || [])[0] || {};
      return {
        name: p.name,
        short: p.short,
        title: pos.title || "",
        city: K.city(p),
        experience: { label: p.years_total != null ? p.years_total + " years" : "" },
        skills: p.skills || [],
        languages: (p.languages || []).map(l => l.name),
        state: null,
        owner: null,
        linkedin: p.linkedin,
        linkedinFrom: p.linkedinFrom,
        app: true,
        dnc: dnc(K, p)
      };
    };
    /** @returns {LineView} */
    const nmOf = (/** @type {App} */ K, /** @type {Row | Line} */ p) => (isL(p) ? p : atl(K, p));
    const kpOf = (/** @type {App} */ K, /** @type {Row | Line} */ p) => (isL(p) ? bm(K).get(p.id) : p);
    /** @param {string | null | undefined} s @param {number} [lim] */
    const mark = (/** @type {App} */ K, s, lim) => {
      const t = String(s == null ? "" : s),
        ws = CP.words;
      if (!ws.length || !t) return K.esc(t);
      const f = flat(t),
        hit = new Array(t.length).fill(0);
      if (f.length !== t.length) return K.esc(t);
      ws.forEach(w => {
        for (let i = f.indexOf(w); i > -1; i = f.indexOf(w, i + 1))
          if (!lim || i + w.length <= lim) for (let j = i; j < i + w.length; j++) hit[j] = 1;
      }); /* lim: a mark never reaches the cut end of a chip */
      let o = "",
        i = 0;
      while (i < t.length) {
        let j = i;
        while (j < t.length && hit[j] === hit[i]) j++;
        const seg = K.esc(t.slice(i, j));
        o += hit[i] ? `<mark class="o01pp-mk">${seg}</mark>` : seg;
        i = j;
      }
      return o;
    };
    const HLOK = !!(window.CSS && CSS.highlights && window.Highlight);
    function paintMarks() {
      if (!HLOK) return;
      cancelAnimationFrame(CP.hlR || 0);
      CP.hlR = requestAnimationFrame(() => {
        const els = CP.words.length ? document.querySelectorAll(".o01pp-page mark.o01pp-mk") : [];
        if (!els.length) {
          if (CP.hl) {
            CSS.highlights.delete("pp-find");
            CP.hl = 0;
          }
          return;
        }
        const h = new Highlight();
        els.forEach(m => {
          const r = new Range();
          r.selectNodeContents(m);
          h.add(r);
        });
        CSS.highlights.set("pp-find", h);
        CP.hl = 1;
      });
    }
    /* A short form ("Camille R.", "Assem") becomes the
     one full name the page knows with the same first name and, when given, the same first letter of the last name: the owners of the lines of
     CRM read so far and of the Owner menu. No such name, or two: the short form stays (nothing invented). */
    const OWNN = new Set();
    const fullOwner = (/** @type {string | undefined} */ nm) => {
      const s = String(nm || "").trim(),
        w = s.split(/\s+/);
      if (!s || (w.length > 1 && !/^\p{L}\.?$/u.test(w[w.length - 1]))) return s;
      CP.byId.forEach(l => {
        if (l && l.owner && l.owner.name) OWNN.add(l.owner.name);
      });
      Object.keys(CP.oid).forEach(x => OWNN.add(x));
      const f = flat(w[0]),
        i = w.length > 1 ? flat(w[w.length - 1][0]) : "",
        hit = [...OWNN].filter(x => {
          const v = String(x).trim().split(/\s+/);
          return v.length > 1 && flat(v[0]) === f && (!i || flat(v[v.length - 1][0]) === i);
        });
      return hit.length === 1 ? hit[0] : s;
    };
    const liTip = (/** @type {{ linkedinFrom?: string | null } | null | undefined} */ p) => {
      const f = p && p.linkedinFrom;
      return (
        `Open in ${APPSERVICE.search}` + (f === "crm" ? " · From the CRM" : f === "file" ? " · From their CV" : "")
      );
    };
    const tone = (/** @type {string} */ l) =>
      /hired|mission/i.test(l)
        ? "good"
        : /not retained|sourced|declined/i.test(l)
          ? "mute"
          : /bench|free/i.test(l)
            ? "info"
            : "info";
    /** @returns {Col<Row | Line>[]} */
    function colsCopy(/** @type {App} */ K) {
      const X = data(K),
        na = `<span class="o01na">Not stated</span>`,
        nd = (/** @type {number} */ i) => X.needs[i],
        cons = ["consultants", "bench", "free60"].includes(T.state.view);
      const nms = (/** @type {Row | Line} */ p) => nmOf(K, p),
        mine = (/** @type {Row | Line} */ p) => {
          const q = kpOf(K, p);
          return q ? ms(K, q) : [];
        };
      /** @param {string | undefined} v @param {string} [tip] */
      const e = (v, tip) => (v ? `<span class="e" data-tip="${K.esc(tip || v)}">${K.esc(v)}</span>` : na);
      const cps = (/** @type {string[] | undefined} */ xs, /** @type {number} */ k) =>
        xs && xs.length
          ? xs
              .slice(0, k)
              .map(x => `<span class="o01cp" data-tip="${K.esc(x)}">${mark(K, x, 9)}</span>`)
              .join("") +
            (xs.length > k
              ? `<span class="o01cp m num" data-tip="${K.esc(xs.slice(k).join(", "))}">+${xs.length - k}</span>`
              : "")
          : na;
      /* lane people-chips: the skills cell holds every skill as a whole chip; fitChips (after the table is laid out) shows as many
       as fit in order and one "+N" for the rest, its tip listing them. Before the first measure the first two show, as before. */
      const skc = (/** @type {string[] | undefined} */ xs) =>
        xs && xs.length
          ? `<span class="o01pp-sks" data-pp-sks>${xs.map((x, i) => `<span class="o01cp"${i < 2 ? "" : " hidden"} data-tip="${K.esc(x)}">${mark(K, x)}</span>`).join("")}<span class="o01cp m num"${xs.length > 2 ? "" : " hidden"} data-tip="${K.esc(xs.slice(2).join(" · "))}">+${Math.max(0, xs.length - 2)}</span></span>`
          : na;
      const stCell = (/** @type {Row | Line} */ p) => {
        const n = nms(p);
        if (isL(p) && p.removedAt) return `<span class="o01pp-gl">Gone since ${K.esc(dm(p.removedAt))}</span>`;
        if (isL(p) ? p.doNotContact : n.dnc)
          return `<span class="pill t-bad o01pp-dnc" data-tip="Do not contact: ${K.esc(APPBRAND.name)} offers no message, sequence or send for this person">${K.ic("ban")}Do not contact</span>`;
        return n.state
          ? `<span class="pill t-${tone(n.state.label)}"><span class="o01pp-pt">${K.esc(n.state.label === "Bench" ? "On the bench" : n.state.label)}</span></span>`
          : !isL(p) && !(p.bo && p.bo.id)
            ? `<span class="o01na o01pp-nobo">Not in the CRM</span>`
            : stPill(K, isL(p) ? 0 : furthest(K, p));
      };
      const avail = (/** @type {Row | Line} */ p) => {
        const a = nms(p).availability;
        if (a == null || a === "") return na;
        return /^\d{4}-\d\d-\d\d/.test(a)
          ? `<span class="o01st"><b class="e">${Date.parse(a) > Date.now() ? "Free on " : "Since "}${K.esc(dm(a))}</b>${nms(p).state && nms(p).state.label === "Bench" ? `<small class="e">No mission yet</small>` : ""}</span>`
          : e(a);
      };
      const own = (/** @type {Row | Line} */ p) => {
        const o = isL(p)
          ? nms(p).owner
          : ownerOf(K, p).n !== "Not stated"
            ? { name: fullOwner(ownerOf(K, p).n) }
            : null;
        return o && o.name
          ? `<span class="o01pp-own"><span class="av o01pp-avb" style="--s:22px">${K.esc(ini(o.name))}</span><span class="e" data-tip="${K.esc(o.name)}" data-pp-own="${K.esc(o.name)}">${K.esc(o.name)}</span></span>`
          : na;
      }; /* the full name on one line, the ellipsis of the CSS beyond the cell; the tip holds the full name */
      const ndChip = (/** @type {Place} */ m) => {
        const n = nd(m.n);
        return `<span class="o01pp-nd" data-pp-t="${K.esc(n.need)}" data-tip="${K.esc(`${n.need}, ${n.client} ${n.clientTeam}: ${STEPS[m.s]}, ${m.nc ? "no score until the assessment criteria are confirmed" : m.sc == null ? "not scored yet" : "score " + m.sc}`)}">${LG(K, n, "xs")}<span class="e">${K.esc(n.need)}</span><i class="o01pp-dot t-${STONE[m.s]}">${K.ic(SIC[m.s])}</i>${m.nc ? data(K).noScore(16) : `<b class="num">${m.sc == null ? "?" : m.sc}</b>`}</span>`;
      };
      const bestOf = (/** @type {Row | Line} */ p) => {
        const q = kpOf(K, p);
        return q ? bestM(K, q) : { sc: null };
      };
      return fitCols([
        {
          id: "state",
          g: "CRM",
          l: cons ? "State" : "CRM state",
          w: 136,
          cl: "o01pp-c-st",
          t: "enum",
          quick: !cons,
          opts: [],
          v: p => (nms(p).state ? nms(p).state.label : "Not in the CRM"),
          td: stCell
        },
        {
          id: "kind",
          g: "CRM",
          l: "Type",
          w: 112,
          v: p => (isL(p) ? p.kind : ""),
          td: p => (isL(p) ? e(p.kind === "consultant" ? "Consultant" : "Candidate") : na)
        },
        {
          id: "bnum",
          g: "CRM",
          l: "CRM record",
          w: 130,
          v: p => (isL(p) ? String(p.id).split(":").pop() : ""),
          td: p =>
            isL(p)
              ? `<span class="o01pp-bd">${K.ic("database")}<b class="num">${K.esc(String(p.id).split(":").pop())}</b></span>`
              : na
        },
        {
          id: "since",
          g: "CRM",
          l: "In the CRM since",
          w: 130,
          v: p => (isL(p) ? p.since || "" : ""),
          td: p => (isL(p) && p.since ? `<span class="num">${K.esc(longDay(p.since))}</span>` : na)
        },
        {
          id: "upd",
          g: "CRM",
          l: "Updated in the CRM",
          w: 140,
          t: "text",
          v: p => (isL(p) ? p.updatedAt || "" : ""),
          td: p => (isL(p) && p.updatedAt ? `<span class="num">${K.esc(longDay(p.updatedAt))}</span>` : na)
        },
        { id: "title", g: "Profile", l: "Job title", w: 180, v: p => nms(p).title || "", td: p => e(nms(p).title) },
        {
          id: "skills",
          g: "Profile",
          l: "Skills",
          fl: "skill",
          w: 210,
          cl: "o01pp-c-sk",
          t: "list",
          quick: true,
          v: p => nms(p).skills || [],
          td: p => skc(nms(p).skills)
        },
        {
          id: "exp",
          g: "Profile",
          l: "Experience",
          w: 108,
          cl: "o01pp-c-xp",
          t: "num",
          v: p => (nms(p).experience || {}).label || "",
          td: p => {
            const x = nms(p).experience;
            return x && x.label && x.code !== -1 && !xpNone(x.label)
              ? `<span class="num e" data-tip="${K.esc(x.label)}, as written in the CRM">${K.esc(xpShort(x.label))}</span>`
              : na;
          }
        },
        {
          id: "loc",
          g: "Profile",
          l: "Location",
          fl: "town",
          w: 118,
          cl: "o01pp-c-loc",
          t: "text",
          quick: true,
          v: p => nms(p).city || "",
          td: p => (nms(p).city ? `<span class="o01pp-loc">${K.ic("map-pin")}${mark(K, nms(p).city)}</span>` : na)
        },
        { id: "country", g: "Profile", l: "Country", w: 110, v: p => nms(p).country || "", td: p => e(nms(p).country) },
        {
          id: "lang",
          g: "Profile",
          l: "Languages",
          w: 190,
          t: "list",
          v: p => nms(p).languages || [],
          td: p => cps(nms(p).languages, 2)
        },
        {
          id: "src",
          g: "Profile",
          l: "Source",
          w: 140,
          t: "enum",
          opts: Object.keys(SRC),
          v: p => (isL(p) ? "CRM" : srcOf(K, p)),
          td: p => {
            const s = isL(p) ? "CRM" : srcOf(K, p);
            return `<span class="o01pp-src s-${s.toLowerCase()}" data-tip="${SRC[s][1]}">${K.ic(SRC[s][0])}${s === "LinkedIn" ? (APPSERVICE.searchHead === "People search" ? "People search" : `${APPSERVICE.searchHead} search`) : s === "CRM" ? "CRM" : s}</span>`;
          }
        },
        {
          id: "owner",
          g: cons ? "Manager" : "Owner",
          l: cons ? "Manager" : "Owner",
          w: CP.ownW || OWN0,
          t: "text",
          quick: true,
          v: p => (nms(p).owner || {}).name || "",
          td: own
        },
        {
          id: "needs",
          g: "Needs",
          l: "In needs",
          ql: "Need",
          w: 206,
          cl: "o01pp-ndcol",
          t: "list",
          quick: !cons,
          v: p => mine(p).map(m => nd(m.n).need),
          td: p => {
            const m = mine(p);
            return m.length
              ? `<span class="o01pp-nds">${m.slice(0, 1).map(ndChip).join("")}${
                  m.length > 1
                    ? `<span class="o01pp-more" data-tip="Also in ${K.esc(
                        m
                          .slice(1)
                          .map(x => nd(x.n).need)
                          .join(", ")
                      )}">+${m.length - 1}</span>`
                    : ""
                }</span>`
              : `<span class="o01na">No need yet</span>`;
          }
        },
        {
          id: "count",
          g: "Needs",
          l: "Number of needs",
          w: 96,
          td: p => `<span class="o01pp-cnt num">${mine(p).length}</span>`,
          v: p => mine(p).length
        },
        {
          id: "best",
          g: "Needs",
          l: "Best score",
          w: 92,
          v: p => {
            const b = bestOf(p).sc;
            return b == null ? "" : b;
          },
          td: p => {
            const b = bestOf(p);
            return mine(p).length ? sc(b.sc, 30, b.nc) : na;
          }
        },
        {
          id: "status",
          g: "Needs",
          l: "Furthest step",
          w: 140,
          v: p => {
            const q = kpOf(K, p);
            return q ? STEPS[furthest(K, q)] : "";
          },
          td: p => {
            const q = kpOf(K, p);
            return q && mine(p).length ? stPill(K, furthest(K, q)) : na;
          }
        },
        {
          id: "avail",
          g: "Mission",
          l: "Availability",
          w: 150,
          t: "text",
          quick: cons,
          qo: -1,
          v: p => String(nms(p).availability == null ? "" : nms(p).availability),
          td: avail
        }
      ]);
    }
    /*
     1. The drawn widths stay while they fit the card's inner width.
     2. Else the room Skills and Owner take beyond BASE comes first from Experience (88: "21 years" and room left), CRM state (124: its widest
        pill, "On the bench") and Location (104), down to those least widths; In needs keeps its 206 px (a need chip with its client's tile, its
        title and a "+N"). Then the columns give room, in this order, down to a least width that keeps them readable: Name (its title ends in
        dots sooner), then In needs, Skills, Location. At 1440 Name alone gives the 18 px (drive-people-copy r5.7). Owner keeps its width.
     3. Still too wide (1280): the drawn widths stay, the columns that fit whole fill the card (the last of them takes the spare room) and the
        next ones start at the card's edge, under the mark "N more columns", reached by scrolling sideways. A column is never shown half. A column
        that misses the card's edge by no more than the room the columns before it can give (FITO first, then FIT, down to their least widths)
        takes that room and shows whole.
     A width the person dragged is never changed. The widths are those of the list with no panel, also while a panel is open: opening a person
     never changes a column (judge 5, line 5); the columns the panel covers run under it with the mark, as before. CP.aw: the inner width of the
     list's box with no panel, measured after each draw with no panel (before the first: the view's width less the page's padding and the card's border). */
    /* Skills is drawn 210 px: a first skill of about 19 letters ("Purchase Management") and its "+N" show whole.
     The Owner column is as wide as the longest owner's name on screen needs (fitOwners measures it), between OWN0 and OWNW.
     OWNW: 155 px of a 24-letter name, the face 22 px, the gap 7 px, the padding 2 x 11 px, 2 px of rounding.
     BASE: the widths Skills and Owner give room from; what they take beyond them comes from FITO first (order 2). */
    /** @type {[string, number][]} */
    const FIT = [
        ["name", 236],
        ["needs", 176],
        ["skills", 178],
        ["loc", 108]
      ],
      OWN0 = 136,
      OWNW = 208,
      /** @type {[string, number][]} */
      FITO = [
        ["exp", 88],
        ["state", 124],
        ["loc", 104]
      ],
      /** @type {[string, number][]} */
      BASE = [
        ["skills", 204],
        ["owner", OWN0]
      ];
    const panelOpen = () => Q.person != null || !!CP.cen;
    /** @param {Col<Row | Line>[]} cols */
    function fitCols(cols) {
      nameCopy.w = 262;
      const scr = document.querySelector("#view .scr"),
        aw = CP.aw || (scr ? scr.clientWidth - 38 : 0);
      if (!aw) return cols;
      const S = T ? T.state : null,
        hide = (S && S.hide) || new Set(),
        wd = (S && S.wd) || {},
        vis = cols.filter(c => !hide.has(c.id)),
        W = new Map(vis.map(c => [c.id, wd[c.id] || c.w || 0]));
      const nw0 = wd.name || 262,
        sum = (/** @type {{ nw: number, W: Map<string, number> }} */ m) =>
          38 + m.nw + [...m.W.values()].reduce((a, x) => a + x, 0),
        out = (/** @type {{ nw: number, W: Map<string, number> }} */ m) => {
          nameCopy.w = m.nw;
          return cols.map(c => (m.W.has(c.id) && m.W.get(c.id) !== c.w && !wd[c.id] ? { ...c, w: m.W.get(c.id) } : c));
        };
      if (sum({ nw: nw0, W }) <= aw) return cols;
      const T2 = new Map(W);
      let nw = nw0,
        over = sum({ nw, W: T2 }) - aw;
      let ox = Math.min(
        over,
        BASE.reduce((a, [id, w0]) => a + (wd[id] || !T2.has(id) ? 0 : Math.max(0, (T2.get(id) ?? 0) - w0)), 0)
      );
      for (const [id, min] of FITO) {
        if (ox <= 0) break;
        if (wd[id] || !T2.has(id)) continue;
        const cut = Math.min(ox, Math.max(0, (T2.get(id) ?? 0) - min));
        T2.set(id, (T2.get(id) ?? 0) - cut);
        over -= cut;
        ox -= cut;
      }
      for (const [id, min] of FIT) {
        if (over <= 0) break;
        if (wd[id]) continue;
        const cur = id === "name" ? nw : T2.get(id);
        if (cur == null) continue;
        const cut = Math.min(over, Math.max(0, cur - min));
        if (id === "name") nw -= cut;
        else T2.set(id, cur - cut);
        over -= cut;
      }
      if (over <= 0) return out({ nw, W: T2 });
      let x = 38 + nw0,
        last = null;
      nw = nw0;
      const placed = new Set(["name"]);
      for (const c of vis) {
        const w = W.get(c.id) ?? 0;
        if (x + w > aw) {
          let need = x + w - aw;
          const cur = (/** @type {string} */ id) => (id === "name" ? nw : (W.get(id) ?? 0)),
            give = [...FITO, ...FIT].filter(([id]) => placed.has(id) && !wd[id]),
            least = new Map();
          give.forEach(([id, min]) => least.set(id, Math.min(min, least.has(id) ? least.get(id) : min)));
          if ([...least].reduce((a, [id, min]) => a + Math.max(0, cur(id) - min), 0) < need) break;
          for (const [id, min] of give) {
            const cut = Math.min(need, Math.max(0, cur(id) - min));
            if (id === "name") nw -= cut;
            else W.set(id, (W.get(id) ?? 0) - cut);
            x -= cut;
            need -= cut;
          }
        }
        x += w;
        last = c.id;
        placed.add(c.id);
      }
      if (last && !wd[last]) W.set(last, (W.get(last) ?? 0) + (aw - x));
      return out({ nw, W });
    }
    /* Skills: as many WHOLE chips as fit in the cell's width, in order, then one quiet "+N" (N = the skills not shown, its tip lists them, " · " between them: a skill may hold a comma). At least
        one chip shows: a first skill wider than the cell alone ends with an ellipsis (its tip holds the full text).
     2. In needs: the chip shows the need's title whole when the chip fits beside its "+N"; else the title is cut by an ellipsis while at least
        10 letters stay visible; else it leaves the chip (tile, state mark and score stay). The chip's tip carries the full title.
     All writes, then all reads, then all writes: two layouts for the whole table, never one per cell. */
    /** the cell of the table that holds an element */
    const bcOf = (/** @type {Element} */ e) => {
      const c = e.closest(".bc");
      return c instanceof HTMLElement ? c : null;
    };
    const ND0 = (/** @type {Element} */ pg) =>
      qsa(pg, ".o01pp-nds").flatMap(s => {
        const cell = bcOf(s);
        return cell ? [{ cell }] : [];
      });
    /* The Owner cell shows the full name on one line: the column is as wide as the longest name on screen needs, at least OWN0 and at most
     OWNW (a name of 24 letters); a longer one ends with the ellipsis of the CSS, its tip holding the full name. A new width is written to the
     table's columns in place (no new draw), then the table's edge is read again. The tip and the column's value (sort, filter) keep the full
     name; nothing stored changes. */
    /* the length of the start of a title that holds its first ten letters or digits; the whole title when it holds ten or fewer */
    const TEN = (/** @type {string} */ t) => {
      let c = 0;
      for (let i = 0; i < t.length; i++) if (/[\p{L}\p{N}]/u.test(t[i]) && ++c === 10) return i + 1;
      return t.length;
    };
    function fitOwners(/** @type {Element[]} */ OW) {
      OW.forEach(e => {
        const f = e.getAttribute("data-pp-own");
        if (e.textContent !== f) e.textContent = f;
      });
      const vis = OW.filter(e => e.getClientRects().length),
        r = document.createRange(),
        sz = (/** @type {Element} */ e) => {
          r.selectNodeContents(e);
          return r.getBoundingClientRect().width;
        };
      const by = vis.map(e => {
        const c = bcOf(e),
          own = e.parentElement;
        if (!c || !own) throw new Error("Missing owner cell");
        const av = one(own, ".av");
        return (
          Math.ceil(
            sz(e) +
              (av ? av.getBoundingClientRect().width + (parseFloat(getComputedStyle(own).columnGap) || 0) : 0) +
              c.clientWidth -
              room(c)
          ) + 1
        );
      }); /* 1 px against the rounding of the text box */
      const ow = Math.min(OWNW, Math.max(OWN0, ...by)),
        S = T && T.state,
        K = APP;
      if (ow !== (CP.ownW || OWN0) && S && !(S.wd || {}).owner && K) {
        CP.ownW = ow;
        const tb = one(document, ".o01pp-page .o01tb.big"),
          hr = tb && tb.querySelector(".o01tr.th:not(.grp)"),
          C = new Map(colsCopy(K).map(c => [c.id, c.w]));
        const ids = hr
          ? [...hr.children].slice(2).map(h => {
              const z = one(h, "[data-t-rz]");
              return z ? (z.dataset.tRz ?? "") : "";
            })
          : [];
        if (!hr || !ids.length || ids.some(id => !C.has(id))) again(K); /* a head the page cannot read: drawn again */
        else {
          tb.style.setProperty(
            "--gt",
            [
              "38px",
              ((S.wd || {}).name || nameCopy.w) + "px",
              ...ids.map(id => ((S.wd || {})[id] || C.get(id)) + "px")
            ].join(" ")
          );
          if (O01TABLE && O01TABLE.edge) O01TABLE.edge(tb.closest(".o01bw"));
        }
      }
      CP.ownOver = OW.filter(e => e.scrollWidth > e.clientWidth).length;
    }
    const room = (/** @type {Element} */ c) => {
      const cs = getComputedStyle(c);
      return c.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
    };
    /* the cells are watched: a cell whose width changes after the draw (the columns fitted again, a column shown or hidden, a width dragged) and the
     page's fonts arriving each measure the chips again, once per frame */
    const fitSoon = () => {
      if (CP.chR !== undefined) cancelAnimationFrame(CP.chR);
      CP.chR = requestAnimationFrame(() => fitChips());
    };
    function fitChips() {
      const pg = document.querySelector(".o01pp-page");
      if (!pg) return;
      if (!CP.chRO && window.ResizeObserver) {
        CP.chRO = new ResizeObserver(fitSoon);
        if (document.fonts && document.fonts.ready) document.fonts.ready.then(fitSoon);
      }
      const OW = qsa(pg, ".o01pp-own .e[data-pp-own]");
      /** @type {SkRow[]} */
      const SK = qsa(pg, "[data-pp-sks]").flatMap(s => {
        const cell = bcOf(s),
          m = one(s, ".o01cp.m");
        return cell && m
          ? [
              {
                s,
                cell,
                cs: [...s.children].flatMap(c => (c instanceof HTMLElement && !c.classList.contains("m") ? [c] : [])),
                m,
                W: 0,
                g: 0,
                w: [],
                m1: 0,
                m2: 0
              }
            ]
          : [];
      });
      if (CP.chRO) {
        if ((CP.chN || 0) > 800) {
          CP.chRO.disconnect();
          CP.chSeen = new WeakSet();
          CP.chN = 0;
        } /* lines gone from the list are let go now and then */
        const seen = CP.chSeen || (CP.chSeen = new WeakSet());
        new Set(
          [
            ...SK,
            ...ND0(pg),
            ...OW.flatMap(e => {
              const cell = bcOf(e);
              return cell ? [{ cell }] : [];
            })
          ].map(x => x.cell)
        ).forEach(c => {
          if (!seen.has(c)) {
            seen.add(c);
            CP.chN = (CP.chN || 0) + 1;
            CP.chRO?.observe(c);
          }
        });
      } /* a cell is watched once: no loop of first notices */
      /** @type {NdRow[]} */
      const ND = qsa(pg, ".o01pp-nds").flatMap(s => {
        const cell = bcOf(s),
          c = one(s, ".o01pp-nd[data-pp-t]");
        return cell && c
          ? [
              {
                s,
                cell,
                c,
                m: one(s, ".o01pp-more"),
                p: document.createElement("span"),
                W: 0,
                g: 0,
                cw: 0,
                ew: 0,
                tw: 0,
                mw: 0,
                tl: 0,
                cg: 0
              }
            ]
          : [];
      });
      SK.forEach(x => {
        x.cs.forEach(c => {
          c.hidden = false;
          c.classList.remove("o01pp-cut1");
          c.style.maxWidth = "";
        });
        x.m.hidden = false;
        x.m.textContent = "+9";
      });
      ND.forEach(x => {
        if (!x.c.querySelector(".e")) {
          const e = document.createElement("span");
          e.className = "e";
          e.textContent = x.c.dataset.ppT ?? null;
          x.c.insertBefore(e, x.c.querySelector(".o01pp-dot"));
        }
        const e = must(x.c, ".e", HTMLElement);
        e.style.maxWidth = "";
        const t = x.c.dataset.ppT || "";
        x.p.className = "e";
        x.p.textContent = (k => (k < t.length ? t.slice(0, k) + "…" : t))(TEN(t));
        x.c.classList.remove("o01pp-ndnt");
        x.p.style.cssText = "position:absolute;visibility:hidden;max-width:none;overflow:visible";
        x.c.appendChild(x.p);
        x.c.classList.add("o01pp-ndw");
      });
      SK.forEach(x => {
        x.W = room(x.cell);
        x.g = parseFloat(getComputedStyle(x.s).columnGap) || 0;
        x.w = x.cs.map(c => c.getBoundingClientRect().width);
        x.m1 = x.m.getBoundingClientRect().width;
      });
      ND.forEach(x => {
        x.W = room(x.cell);
        x.g = parseFloat(getComputedStyle(x.s).columnGap) || 0;
        x.cw = x.c.getBoundingClientRect().width;
        x.ew = must(x.c, ".e", HTMLElement).getBoundingClientRect().width;
        x.tw = x.p.getBoundingClientRect().width;
        x.mw = x.m ? x.m.getBoundingClientRect().width : 0;
        const tl = x.c.querySelector(":scope > .tile, :scope > .o01lgo");
        x.tl = tl ? tl.getBoundingClientRect().width : 0;
        x.cg = parseFloat(getComputedStyle(x.c).columnGap) || 0;
      });
      SK.forEach(x => {
        x.m.textContent = "+99";
      });
      SK.forEach(x => {
        x.m2 = x.m.getBoundingClientRect().width;
      });
      SK.forEach(x => {
        const n = x.w.length,
          mw = (/** @type {number} */ r) => (r < 10 ? x.m1 : x.m2);
        let k = n,
          used = x.w.reduce((a, v) => a + v, 0) + x.g * (n - 1);
        if (used > x.W) {
          k = 0;
          let run = 0;
          for (let i = 0; i < n - 1; i++) {
            run += x.w[i] + (i ? x.g : 0);
            if (run + x.g + mw(n - i - 1) <= x.W) k = i + 1;
            else break;
          }
        }
        if (PH()) k = Math.min(k, 2); /* a phone shows two skills and the count of the others */
        x.cs.forEach((c, i) => {
          c.hidden = i >= Math.max(k, 1);
        });
        if (!k) {
          x.cs[0].classList.add("o01pp-cut1");
          if (n > 1) x.cs[0].style.maxWidth = Math.max(24, Math.floor(x.W - x.g - mw(n - 1))) + "px";
        }
        const sh = Math.max(k, 1);
        x.m.hidden = sh >= n;
        x.m.textContent = "+" + (n - sh);
        x.m.setAttribute(
          "data-tip",
          x.cs
            .slice(sh)
            .map(c => c.getAttribute("data-tip"))
            .join(" · ")
        );
      });
      /* The title shows whole; else cut by an ellipsis while at least 10 letters (TEN counts letters, not characters) and "…" fit (x.tw, drawn in
       the title's own font). Where the title would fall under ten letters, the client's tile leaves that chip (its client stays in the chip's tip)
       and gives its width to the title; the "+N" and the step mark stay; else the title leaves the chip. The chip's tip holds the full title in every case */
      ND.forEach(x => {
        x.p.remove();
        x.c.classList.remove("o01pp-ndw");
        const e = must(x.c, ".e", HTMLElement),
          room0 = x.W - (x.m ? x.g + x.mw : 0) - (x.cw - x.ew);
        const fit = (/** @type {number} */ r) => (x.ew <= r ? "whole" : x.tw <= r ? "cut" : "");
        let room = room0,
          how = fit(room0),
          noTile = false;
        if (!how && x.tl) {
          const r2 = room0 + x.tl + x.cg;
          if (fit(r2)) {
            room = r2;
            how = fit(r2);
            noTile = true;
          }
        }
        x.c.classList.toggle("o01pp-ndnt", noTile);
        if (how === "cut") e.style.maxWidth = Math.floor(room) + "px";
        else if (!how) e.remove();
        x.c.classList.toggle("o01pp-ndt", !how);
      });
      fitOwners(OW);
    }
    function measureFit(/** @type {App} */ K) {
      if (!COPY || panelOpen()) return;
      const bw = document.querySelector(".o01pp-page .o01bw");
      if (!bw || !bw.clientWidth) return;
      const aw = bw.clientWidth;
      if (Math.abs(aw - (CP.aw || 0)) > 1) {
        CP.aw = aw;
        again(K);
      }
    }
    const nameCopy = {
      l: "Name",
      w: 262,
      v: (/** @type {Row | Line} */ p) => String((isL(p) ? p.name : p.short) || ""),
      q: (/** @type {Row | Line} */ p) => String(p.name || ""),
      td: (/** @type {Row | Line} */ p) => {
        const K = APP,
          L = isL(p),
          n = nmOf(K, p);
        return `${L ? (O01PCOPY && O01PCOPY.photo ? O01PCOPY.photo.circle(p.id, p.photo, 30, K.esc(ini(n.name)), "av o01pp-avb", true) : `<span class="av o01pp-avb" style="--s:30px">${K.esc(ini(n.name))}</span>`) : K.av(p, 30)}<span class="t"><b>${mark(K, L ? n.name : n.short)}</b><small>${mark(K, n.title || n.city || "", 30)}</small></span><span class="pf">${n.linkedin ? `<a href="${K.esc(n.linkedin)}" target="_blank" rel="noopener" data-pp-li="${K.esc(n.linkedinFrom || "")}" data-tip="${liTip(n)}">${K.ic("linkedin")}</a>` : ""}${L ? `<i data-tip="In the CRM">${K.ic("database")}</i>` : `<i class="o01pp-ao" data-tip="In ${K.esc(APPBRAND.name)} only: not in the CRM">${K.ic("cloud-off")}</i>`}</span>`;
      }
    };
    const COLH = [
      "avail",
      "kind",
      "bnum",
      "since",
      "upd",
      "title",
      "country",
      "lang",
      "src",
      "count",
      "best",
      "status"
    ];
    const viewsCopy = VIEWS.map(([id, name, ic]) => ({
      id,
      name,
      ic,
      st: {
        f: [],
        sort: [],
        group: null,
        hide: ["consultants", "bench", "free60"].includes(id) ? COLH.filter(x => x !== "avail").concat(["needs"]) : COLH
      }
    }));
    /* a person of the copy joins Moonshine (the same call as "Add to Moonshine" of the older page): needed for a need, a sequence, the full profile */
    function ensureP(/** @type {App} */ K, /** @type {string} */ id) {
      const pr = CP.person && CP.person.person && CP.person.person.id === id ? CP.person.person : null,
        L = pr || CP.byId.get(id);
      if (!L) return null;
      const p = data(K).crm.add(L);
      if (!p) return null;
      const my = MY();
      my.added = (my.added || []).filter(x => x.id !== p.id).concat([JSON.parse(JSON.stringify(p))]);
      saveAdded();
      Q.M = null;
      return p;
    }
    /* the person of Moonshine a line of the copy stands for: the person the line is drawn for (same CRM record, or a double linked by e-mail), else a new entry made from the line */
    const personOf = (/** @type {App} */ K, /** @type {string} */ id) => bm(K).get(id) || ensureP(K, id);
    function openCopy(/** @type {App} */ K, /** @type {string} */ id) {
      if (CP.cen === id) {
        CP.cen = null;
        Q.openKey = null;
        return;
      }
      CP.cen = id;
      Q.openKey = id;
      Q.person = null;
      Q.pnNew = true;
      const L = CP.byId.get(id);
      CP.person = { loading: true, id };
      OC.person(id).then((/** @type {(CopyRecord & { available?: boolean, reason?: string }) | null} */ r) => {
        if (CP.cen !== id) return;
        CP.person = r && r.available !== false ? r : { fail: (r && r.reason) || "The copy did not answer", id };
        again(K);
      });
    }
    const longDate = (/** @type {string | undefined} */ iso) => {
      const t = new Date(iso ?? NaN);
      return isNaN(+t) ? "" : t.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
    };
    function hist(
      /** @type {App} */ K,
      /** @type {NonNullable<CopyRecord["history"]>[number]} */ h,
      /** @type {string} */ key
    ) {
      const by = h.by && h.by.name ? " with " + h.by.name : "",
        dt = longDate(h.at);
      if (h.kind === "proposal")
        return `<li class="o01pp-hi"><b>Proposed</b> to ${K.esc((h.need && h.need.title) || "a need")}${h.need && h.need.client ? ", " + K.esc(h.need.client.name) : ""}<small>${K.esc(dt)}${h.outcome && h.outcome.label ? " · " + K.esc(h.outcome.label.toLowerCase()) : ""}${h.reason ? ": " + K.esc(h.reason) : ""}</small></li>`;
      if (h.kind === "entered") return `<li class="o01pp-hi"><b>Entered the CRM</b><small>${K.esc(dt)}</small></li>`;
      const PC = O01PCOPY,
        tx = h.text ? String(h.text).trim() : "";
      return `<li class="o01pp-hi"><b>${K.esc((h.type && h.type.label) || "Action")}</b>${K.esc(by)}<small>${K.esc(dt)}</small>${tx ? (PC ? PC.clip(K, tx, 3, key) : `<p class="o01pc-tx">${K.esc(tx)}</p>`) : ""}</li>`;
    }
    /* person from the copy (lane person-copy-screen, 6 Dec): under the three tiles, the three newest jobs and the diplomas the copy holds; a block
     fades in once per person (CP.pcF), never again on a redraw */
    /* person-files r1: the Files block after the CRM record lines (screen-person.js draws and fills it: O01PCOPY.files); CRM's CV count is its quiet foot */
    function pfBlock(/** @type {App} */ K, /** @type {string} */ id, /** @type {string} */ cv) {
      const F = O01PCOPY && O01PCOPY.files,
        blk = F ? F.block(id, 3, cv ? `<div class="o01fl-extra">${cv}</div>` : "") : "";
      if (!blk) return cv;
      const c = F?.count(id);
      return `<div class="o01pc-b" data-fl-panel><div class="o01lab">Files<span class="cntb" data-fl-n="${K.esc(id)}" ${c ? "" : "hidden"}>${c || ""}</span></div>${blk}</div>`;
    }
    const phScan = () => {
      if (O01PCOPY && O01PCOPY.photo) O01PCOPY.photo.scan(document.querySelector(".o01pp-page"));
    }; /* person-photos r1: a list line asks its picture once in view */
    function pcBlocks(
      /** @type {App} */ K,
      /** @type {NonNullable<CopyRecord["person"]>} */ P,
      /** @type {string} */ id
    ) {
      const PC = O01PCOPY;
      if (!PC) return "";
      const jobs = PC.newest(P.positions),
        dip = PC.list(P.diplomas),
        fd = CP.pcF === id ? "" : " o01pc-in";
      CP.pcF = id;
      /** @param {string} n @param {string} [tip] */
      const more = (n, tip) =>
        `<button class="lnk o01pc-nm" data-pp-full="${K.esc(id)}"${tip ? ` data-tip="${K.esc(tip)}"` : ""}>${n}${K.ic("arrow-right")}</button>`;
      return (
        (jobs.length
          ? `<div class="o01pc-b${fd}" data-pc-exp><div class="o01lab">Experience<span class="cntb">${jobs.length}</span></div><div class="o01pc-jobs">${jobs
              .slice(0, 3)
              .map(x => PC.job(K, x))
              .join("")}</div>${jobs.length > 3 ? more(`${jobs.length - 3} more`) : ""}</div>`
          : "") +
        (dip.length
          ? `<div class="o01pc-b${fd}" data-pc-edu><div class="o01lab">Education<span class="cntb">${dip.length}</span></div><div class="o01pc-jobs">${dip
              .slice(0, 3)
              .map(d => `<div class="o01pc-job o01pc-dip">${K.ic("graduation-cap")}<b>${K.esc(d)}</b></div>`)
              .join("")}</div>${dip.length > 3 ? more(`+${dip.length - 3}`, dip.slice(3).join(", ")) : ""}</div>`
          : "")
      );
    }
    const spec_key = (/** @type {Row | Line} */ p) => (isL(p) ? p.id : null);
    /** @param {CopyRecord | null} r @returns {r is CopyRecord & { person: CopyPerson }} */
    const loaded = r => !!(r && r.person);
    function panelCopy(/** @type {App} */ K) {
      const id = CP.cen ?? "",
        /** @type {Partial<CopyPerson>} */
        L = CP.byId.get(id) || {},
        R = loaded(CP.person) ? CP.person : null,
        P = R ? R.person : L,
        dn = !!(P.doNotContact || L.doNotContact),
        kp = bm(K).get(id);
      /** @type {string[]} */
      const langs = (R ? (P.languageLevels || []).map(x => x.name) : P.languages) || [];
      const /** @type {string[]} */ sk = P.skills || [],
        st = P.state && P.state.label;
      let place = -1;
      CP.A.forEach((x, i) => {
        if (spec_key(x) === id) place = i;
      });
      if (place < 0)
        for (const [i, x] of CP.lines)
          if (x.id === id) {
            place = CP.A.length + i;
            break;
          }
      return `<aside class="o01pn person o01pp-pn ${Q.pnNew ? "o01pp-slide" : ""}"><i class="o01pp-rz" data-pp-rz data-tip="Drag to resize"></i><header>${O01PCOPY && O01PCOPY.photo ? O01PCOPY.photo.circle(id, (R && R.person.photo) || L.photo || null, 42, K.esc(ini(P.name)), "av o01pp-avb") : `<span class="av o01pp-avb" style="--s:42px">${K.esc(ini(P.name))}</span>`}<div class="tt"><b>${K.esc(P.name || "")}</b><small>${K.esc(P.title || "")}</small></div>${dn ? DNC(K) : ""}${place > -1 ? `<span class="o01nt-pg num" data-tip="Place in the list as it is sorted and filtered">${fmt(place + 1)} of ${fmt(Math.max(place + 1, REMOTE.cN()))}</span>` : ""}</header>
      <div class="o01pt2">${st && !dn ? `<span class="pill t-${tone(st)}">${K.esc(st)}</span>` : ""}${P.city ? `<span class="muted">${K.ic("map-pin")}${K.esc(P.city)}</span>` : ""}${P.linkedin || L.linkedin ? `<a class="o01pp-li" href="${K.esc(P.linkedin || L.linkedin)}" target="_blank" rel="noopener" data-pp-li="${K.esc((P.linkedin ? P.linkedinFrom : L.linkedinFrom) || "")}" data-tip="${liTip(P.linkedin ? P : L)}" aria-label="Open in ${APPSERVICE.search}">${K.ic("linkedin")}</a>` : ""}<span class="sp"></span><button class="btn icon sm" data-pp-nav="-1" data-tip="Previous  K" title="Previous person" aria-label="Previous person">${K.ic("chevron-up")}</button><button class="btn icon sm" data-pp-nav="1" data-tip="Next  J" title="Next person" aria-label="Next person">${K.ic("chevron-down")}</button><button class="btn icon sm" data-pp-full="${K.esc(id)}" data-tip="Expand to the full profile" title="Full profile" aria-label="Full profile">${K.ic("maximize-2")}</button><button class="btn icon sm" data-pp-close data-tip="Close  Esc" title="Close" aria-label="Close">${K.ic("x")}</button></div>${O01PFULL ? O01PFULL.panel(K, { bo: { id }, linkedin: P.linkedin || L.linkedin || null, linkedinFrom: P.linkedin ? P.linkedinFrom : L.linkedinFrom }) : ""}
      <div class="o01pb">
        <div class="o01lab">In needs<span class="cntb">${kp ? ms(K, kp).length : 0}</span></div>
        ${
          kp && msAll(K, kp).length
            ? `<div class="o01pp-pnl">${ms(K, kp)
                .concat(msShut(K, kp))
                .map(x => {
                  const n = data(K).needs[x.n],
                    c = shutPill(K, n);
                  return `<a class="o01pp-pnn${c ? " o01pp-shut" : ""}" data-go="o01-need" data-pp-need="${x.n}">${LG(K, n, "sm")}<span class="t"><b>${K.esc(n.need)}</b><small>${K.esc(n.client)} · ${K.esc(n.clientTeam)}</small></span>${c || stPill(K, x.s)}${sc(x.sc, 30, x.nc)}</a>`;
                })
                .join("")}</div>`
            : ""
        }
        <button class="o01pp-pna" data-pp-addone="${K.esc(id)}">${K.ic("plus")}${kp && ms(K, kp).length ? "Add to another need" : "Add to a need"}</button>
        <div class="o01lab">Profile</div>
        <div class="o01pp-facts"><span>${K.ic("clock")}<b>${K.esc((P.experience && P.experience.code !== -1 && !xpNone(P.experience.label) && P.experience.label) || "Not stated")}</b><small>experience</small></span><span>${K.ic("database")}<b>CRM</b><small>source</small></span><span>${K.ic("user")}<b>${K.esc((P.owner && P.owner.name) || "Not stated")}</b><small>owner</small></span></div>
        ${R ? pcBlocks(K, R.person, id) : ""}
        ${
          langs.length
            ? `<div class="o01pp-cps">${langs
                .slice(0, 4)
                .map(x => `<span class="chip sm">${K.ic("languages")}${K.esc(x)}</span>`)
                .join("")}</div>`
            : ""
        }
        ${
          sk.length
            ? `<div class="o01pp-cps">${sk
                .slice(0, 6)
                .map(x => `<span class="chip sm">${K.esc(x)}</span>`)
                .join("")}${sk.length > 6 ? `<span class="chip sm muted">+${sk.length - 6}</span>` : ""}</div>`
            : ""
        }
        <div class="o01lab">CRM history${R ? `<span class="cntb">${(R.history || []).length}</span>` : ""}</div>
        ${
          R
            ? (R.history || []).length
              ? `<ul class="o01pp-hl${CP.pcH === id ? "" : " o01pc-in"}">${(R.history || [])
                  .slice(0, 12)
                  .map((h, i) => hist(K, h, id + ":h" + i))
                  .join("")}</ul>`
              : `<p class="o01pp-dnote">Nothing in the CRM yet for this person</p>`
            : CP.person && CP.person.fail
              ? `<p class="o01pp-dnote">${K.ic("cloud-off")}${K.esc(CP.person.fail)}</p>`
              : `<p class="o01pp-dnote">${K.ic("loader")}Reading the copy</p>`
        }
        <div class="o01lab">CRM</div>
        <div class="o01pp-rowl"><span class="tile sm t-ink">${K.ic("database")}</span><span class="t"><b>${P.kind === "consultant" ? "Consultant" : "Candidate"} ${K.esc(String(id).split(":").pop())}</b><small>${R && R.syncedAt ? "Synced " + ago(R.syncedAt) : "In the CRM copy"}</small></span></div>
        ${O01PCOPY && O01PCOPY.cv ? O01PCOPY.cv.slot(id, "short") : ""}
        ${pfBlock(K, id, R && +R.person.cvs > 0 ? `<div class="o01pc-cv" data-pc-cv>${K.ic("file-text")}<span>${plural(+R.person.cvs, "CV file")} in the CRM</span></div>` : "")}${R ? ((CP.pcH = id), "") : ""}
      </div>
      <footer><button class="btn" data-pp-addone="${K.esc(id)}">${K.ic("briefcase")}Add to a need</button><span class="sp"></span><button class="btn pri" data-pp-full="${K.esc(id)}">${K.ic("maximize-2")}Full profile</button></footer></aside>`;
    }

    /* ---------------- the table ---------------- */
    /* the list of the copy is asked again once the click has changed who is removed: the people of Moonshine only are drawn from that answer */
    const reask = () => {
      if (COPY)
        setTimeout(() => {
          T.state._qk = undefined;
          REMOTE.query({ q: T.state.q, f: T.state.f, sort: T.state.sort, view: T.state.view });
        }, 0);
    };
    /* "Add to the CRM" on ticked people: the CRM write panel (crm-write.js) shows what it would write for one person, to read and change before
     anything is written; it writes a record and starts no message. The next person's panel opens when the one before is closed. */
    function crmQueue(/** @type {App} */ K, /** @type {Person[]} */ ps) {
      const W = AppCrmWrite;
      if (!W) {
        K.toast(NOW);
        return;
      }
      const left = ps.slice();
      const next = () => {
        const p = left.shift();
        if (!p) return;
        W.open(p);
        const wait = setInterval(() => {
          if (W.isOpen()) return;
          clearInterval(wait);
          next();
        }, 300);
      };
      next();
    }
    const again = (/** @type {App} */ K) => {
      const r = document.querySelector("#view .scr");
      Q.top = r ? r.scrollTop : 0;
      keep(K);
      T.keep();
      Q.keep = true;
      Q.quiet = !(COPY && (Q.pnNew || Q.shNew || CP.sync === "busy" || (T.state && T.state._pn)));
      K.redraw();
    }; /* a redraw plays nothing (the page's quiet class), except the slide of a panel and the fade of a menu */
    /* Group by need or by client: a person in two needs shows in each of the two groups (one row per need), so a group never hides anyone. */
    function rows(/** @type {App} */ K) {
      const ps = ranked(K).filter(p => !Q.removed.has(idx(K, p))),
        g = T.state.group;
      if (g === "needs")
        return ps.flatMap(p =>
          ms(K, p)
            .sort((a, b) => a.n - b.n)
            .map(m => Object.assign(Object.create(p), { _src: p, _m: m, _k: idx(K, p) + "-n" + m.n }))
        );
      if (g === "client") {
        const X = data(K);
        return ps.flatMap(p =>
          uniq(ms(K, p).map(m => X.needs[m.n].client)).map(c =>
            Object.assign(Object.create(p), { _src: p, _c: c, _k: idx(K, p) + "-c" + c })
          )
        );
      }
      return ps;
    }
    const DUPS = (/** @type {App} */ K) => {
      if (RL(K)) return K.P.filter(p => Q.bdp[p.id]);
      const R = ranked(K);
      return [R[1], R[4]].filter(Boolean);
    };
    const dupLeft = (/** @type {App} */ K) =>
      DUPS(K).filter(p => !Q.dup.done.has(idx(K, p)) && !Q.removed.has(idx(K, p)));
    /** @returns {Table<Row | Line>} */
    const mkT = () =>
      O01TABLE({
        oneLabel: true /* labels-two: a group that shows one column has one label, as on the Clients list (screen-table.js head) */,
        id: "people",
        title: "People",
        file: "app-people",
        store: "ui.people" /* the view and filters kept for the person, also in ui.people */,
        cols: COPY ? colsCopy : columns,
        remote: COPY ? REMOTE : undefined,
        afterFill: COPY
          ? () => {
              fitChips();
              rollNums();
              settle();
              paintMarks();
              phScan();
            }
          : undefined,
        afterSlide: COPY
          ? () => {
              fitChips();
              paintMarks();
              phScan();
            }
          : undefined,
        banner: COPY ? banner : undefined,
        rowCls: COPY ? (/** @type {Row | Line} */ p) => (isL(p) && p.removedAt ? "o01pp-gone" : "") : undefined,
        name: COPY
          ? nameCopy
          : {
              l: "Name",
              w: 284,
              v: (/** @type {Row | Line} */ p) => (isL(p) ? "" : String(p.short || "")),
              q: (/** @type {Row | Line} */ p) => (isL(p) ? [] : [p.name, p.short, APP ? APP.city(p) : ""]).join(" "),
              td: (/** @type {Row | Line} */ p, /** @type {number | undefined} */ rank) => {
                if (isL(p)) return ""; /* the lines of the copy are drawn by nameCopy */
                const K = APP,
                  dup = dupLeft(K).includes(real(p));
                return `<em class="o01nt-rk num" data-tip="Rank by best score">${rank}</em>${K.av(p, 30)}<span class="t"><b>${K.esc(p.short)}</b><small>${K.esc(String(((p.positions || [])[0] || {}).title || K.city(p)))}</small></span>${dnc(K, p) ? DNC(K) : ""}<span class="pf">${dup ? `<button class="o01pp-dupi" data-pp-dupof="${idx(K, real(p))}" data-tip="Possible duplicate: review">${K.ic("copy")}</button>` : ""}${p.linkedin ? `<a href="${K.esc(p.linkedin)}" target="_blank" rel="noopener" data-tip="Open in ${APPSERVICE.search}">${K.ic("linkedin")}</a>` : ""}${inB(K, p) ? `<i data-tip="In the CRM">${K.ic("database")}</i>` : ""}</span>`;
              }
            },
        rows,
        key: (/** @type {Row | Line} */ p) => (isL(p) ? p.id : p._k || idx(APP, p)),
        tie: (/** @type {Row} */ a, /** @type {Row} */ b) => {
          const K = APP,
            v = (/** @type {Row} */ p) => {
              const x = bestM(K, p).sc;
              return x == null ? -1 : x;
            };
          return v(b) - v(a);
        },
        sel: () => Q.openKey,
        open: (/** @type {string | number} */ id) => {
          const K = APP;
          if (COPY && typeof id === "string" && id.includes(":")) {
            openCopy(K, id);
            again(K);
            return;
          }
          CP.cen = null;
          if (Q.openKey === id) {
            Q.openKey = null;
            Q.person = null;
          } else {
            Q.openKey = id;
            Q.person = pid(id);
            Q.pnNew = true;
          }
          again(K);
        },
        redraw: () => again(APP),
        views: COPY
          ? viewsCopy
          : [
              {
                id: "all",
                name: "All people",
                ic: "users",
                st: { f: [], sort: [{ k: "best", d: -1 }], group: null, hide: [] }
              },
              {
                id: "multi",
                name: "In two needs or more",
                ic: "layers",
                st: { f: [{ c: "count", op: "gte", v: "2" }], sort: [{ k: "best", d: -1 }], group: null, hide: [] }
              },
              {
                id: "todo",
                name: "Not contacted",
                ic: "send",
                st: {
                  f: [{ c: "status", op: "in", v: [STEPS[0], STEPS[1]] }],
                  sort: [{ k: "best", d: -1 }],
                  group: null,
                  hide: ["last"]
                }
              },
              {
                id: "nocrm",
                name: "Not in the CRM",
                ic: "database",
                st: {
                  f: [{ c: "crm", op: "in", v: ["Not in the CRM"] }],
                  sort: [{ k: "best", d: -1 }],
                  group: null,
                  hide: []
                }
              },
              {
                id: "byneed",
                name: "By need",
                ic: "rows-3",
                st: { f: [], sort: [{ k: "best", d: -1 }], group: "needs", hide: [] }
              }
            ],
        head: (/** @type {App} */ K) => {
          const g = T.state.group;
          if (g !== "needs" && g !== "client") return "";
          const ps = K.P.filter(p => !Q.removed.has(idx(K, p))),
            two = ps.filter(p => ms(K, p).length > 1).length;
          return `<span class="o01pp-gn" data-tip="A person in two ${g === "needs" ? "needs" : "clients"} shows in each group">${K.ic("info")}${plural(ps.length, "person", "people")}, ${two} shown twice</span>`;
        },
        roll: (/** @type {Row[]} */ ps) => {
          const K = APP,
            v = ps.map(p => bestM(K, p).sc).filter(x => x != null),
            avg = v.length ? Math.round(v.reduce((a, x) => a + x, 0) / v.length) : null;
          return `${avg == null ? "" : `<span class="o01nt-ga">Average score<b class="num">${avg}</b></span>`}<span class="o01nt-gf">${faces(K, ps.map(real).slice(0, 4), 20, 4)}</span>`;
        },
        bulk: (/** @type {App} */ K) =>
          COPY
            ? `<button class="btn sm pri" data-pp-bulk="need">${K.ic("briefcase")}Add to a need</button><button class="btn sm" data-pp-bulk="seq">${K.ic("workflow")}Add to a sequence</button><button class="btn sm" data-pp-bulk="crm">${K.ic("database")}Add to the CRM</button><button class="btn sm" data-pp-bulk="rm">${K.ic("trash-2")}Remove</button>`
            : `<button class="btn sm pri" data-pp-bulk="need">${K.ic("briefcase")}Add to a need</button><button class="btn sm" data-pp-bulk="seq">${K.ic("workflow")}Add to a sequence</button>${data(K).real ? `<button class="btn sm" disabled data-tip="${NOW}">${K.ic("database")}Add to the CRM</button>` : `<button class="btn sm" data-pp-bulk="crm">${K.ic("database")}Add to the CRM</button>`}<button class="btn sm" data-pp-bulk="rm">${K.ic("trash-2")}Remove</button>`
      });
    let T = mkT();
    /* The copy's status is asked beside the draw, never before it (no blocking request at a start): People's first draw is the copy's table, from
     the start read alone; an answer that says the copy is empty or does not answer gives the app's own stored people back, drawn again at once.
     An empty copy is asked again each time the People screen opens; once it holds people the table is built again on the copy. */
    /** @type {boolean | null} */
    let HELD = null,
      ASKING = false;
    const onCopy = (/** @type {boolean} */ on) => {
      if (COPY === on) return;
      COPY = on;
      T = mkT();
      if (O01PEOPLE) O01PEOPLE.T = T;
      if (document.querySelector("#view .scr.v-o01-people") && APP) APP.redraw();
    };
    const copyNow = () => {
      if (!OC || OC.mode !== "real" || /[?&]copy=0(&|$)/.test(location.search) || HELD === true) return;
      if (HELD === null && !COPY && !document.querySelector(".o01pp-page")) {
        COPY = true;
        T = mkT();
        if (O01PEOPLE) O01PEOPLE.T = T;
      }
      if (ASKING) return;
      ASKING = true;
      OC.status().then((/** @type {CopyStatus | null} */ s) => {
        ASKING = false;
        HELD = copyHolds(s);
        onCopy(HELD);
      });
    };
    const ticked = (/** @type {App} */ K) =>
      COPY
        ? uniq(
            [...T.state.tick].map(k =>
              typeof k === "string" && k.includes(":") ? (personOf(K, k) || {}).id : (K.P[pid(k)] || {}).id
            )
          )
            .map(id => K.P.find(p => p.id === id))
            .filter(p => !!p)
        : uniq([...T.state.tick].map(pid))
            .map(i => K.P[i])
            .filter(p => !!p);

    /* ---------------- the strip above the table ---------------- */
    function strip(/** @type {App} */ K) {
      const X = data(K),
        ps = K.P.filter(p => !Q.removed.has(idx(K, p))),
        n0 = ps.length,
        cc = (CP.st && CP.st.counts) || {},
        nb = (cc.candidate || 0) + (cc.resource || 0),
        ao = COPY ? only(K) : [];
      const n = COPY ? allCount(K) : n0;
      /** @type {[string, number][]} */
      const src = COPY
          ? [
              ["CRM", nb],
              ["LinkedIn", ao.filter(p => srcOf(K, p) !== "Application").length],
              ["Application", ao.filter(p => srcOf(K, p) === "Application").length]
            ]
          : Object.keys(SRC).map(s => [s, ps.filter(p => srcOf(K, p) === s).length]),
        b = ps.filter(p => inB(K, p)).length;
      const SL = (/** @type {string} */ s) =>
          COPY && s === "Application" ? "CV" : s === "CRM" ? "CRM" : s === "LinkedIn" ? APPSERVICE.searchHead : s,
        nRm = COPY ? (cc.removedPeople || 0) + Q.removed.size : Q.removed.size;
      const nn = X.needs.filter((nd, i) => openAt(K).has(i) && ps.some(p => ms(K, p).some(m => m.n === nd.i))),
        multi = ps.filter(p => ms(K, p).length > 1).length;
      const inN = COPY ? inNeedPeople(K) : ps,
        st = STEPS.map(
          (/** @type {string} */ _, /** @type {number} */ i) => inN.filter(p => furthest(K, p) >= i).length
        ),
        d = DB.ok ? DB.total : dupLeft(K).length,
        r = nRm;
      /** @type {{ [source: string]: string }} */
      const COLS = { LinkedIn: "#0a66c2", CRM: "#374151", Application: "#9dccf1" };
      return `<section class="o01pp-strip">
      <div class="card o01pp-k"><span class="tile sm t-ink">${K.ic("users")}</span><div class="o01pp-t"><b class="num" data-pp-total>${fmt(n)}</b><small>people in ${K.esc(APPBRAND.name)}</small>${COPY ? `<small class="o01pp-src1">${src.map(([s, v]) => `${SL(s)} ${fmt(v)}`).join(" · ")}</small>` : ""}</div></div>
      <div class="card o01pp-k w o01pp-hide ${COPY ? "o01pp-gs" : ""}"><div class="o01pp-kh"><b>Sources</b><small class="num">${fmt(n)} people</small></div><div class="o01pp-bar">${src
        .filter(x => x[1])
        .map(([s, v]) => `<i style="flex:${v};background:${COLS[s]}" data-tip="${SL(s)}: ${fmt(v)}"></i>`)
        .join(
          ""
        )}</div><div class="o01pp-lg">${src.map(([s, v]) => `<span data-tip="${K.esc(SL(s))}: ${fmt(v)}"><i style="background:${COLS[s]}"></i><em style="display:inline-block;max-width:8em;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;vertical-align:bottom;font-style:normal">${SL(s)}</em><b class="num">${fmt(v)}</b></span>`).join("")}</div></div>
      <div class="card o01pp-k w o01pp-hide"><div class="o01pp-kh"><b>Furthest step</b><small>${plural(nn.length, "need")}</small></div><div class="o01pp-steps">${st.map((/** @type {number} */ v, /** @type {number} */ i) => `<span data-tip="${STEPS[i]} or further: ${v}"><b class="num">${v}</b><i style="height:${Math.max(3, Math.round((v / Math.max(1, n0)) * 22))}px" class="${i === 0 ? "a" : ""}"></i>${K.ic(SIC[i])}</span>`).join("")}</div></div>
      ${COPY ? copyTile(K) : `<div class="card o01pp-k o01pp-hide o01pp-gk"><span class="o01pp-gauge" style="--v:${n ? Math.round((100 * b) / n) : 0}"><b class="num">${b}</b></span><div class="o01pp-t"><b>In the CRM</b><small>${n - b} not yet</small></div></div>`}
      <button class="card o01pp-k a ${d ? "warn" : ""}" data-pp-open="dup"><span class="tile sm ${d ? "" : "t-soft"}">${K.ic("copy")}</span><div class="o01pp-t"><b>${d ? plural(d, "duplicate") : "No duplicates"}</b><small>${d ? "Review and merge" : DB.ok ? "Nothing to review" : RL(K) ? (Q.bdq.state === "done" ? "Checked with the CRM" : "Check with the CRM") : "Checked " + O01CLOCK.todayAt(240)}</small></div>${K.ic("chevron-right")}</button>
      <button class="card o01pp-k a" data-pp-open="removed"><span class="tile sm t-soft">${K.ic("trash-2")}</span><div class="o01pp-t"><b>${r ? fmt(r) + " removed" : "Removed"}</b>${(t => `<small data-tip="${t}">${t}</small>`)(r ? (COPY && cc.removedPeople ? "Gone from the CRM" : "Restore them") : "None yet")}</div>${K.ic("chevron-right")}</button>
    </section>`;
    }

    /* ---------------- the person beside the list ---------------- */
    function panel(/** @type {App} */ K, /** @type {Person} */ p) {
      const X = data(K),
        m = ms(K, p),
        ids = (T.state._vis || []).map(pid),
        at = ids.indexOf(idx(K, p)),
        s = furthest(K, p),
        sa = furthestAll(K, p),
        src = srcOf(K, p),
        l = lastOf(K, sa),
        rl = RL(K),
        no = dnc(K, p);
      return `<aside class="o01pn person o01pp-pn ${Q.pnNew ? "o01pp-slide" : ""}"><i class="o01pp-rz" data-pp-rz data-tip="Drag to resize"></i><header>${K.av(p, 42)}<div class="tt"><b>${K.esc(p.short)}</b><small>${K.esc(p.current || "")}</small></div>${no ? DNC(K) : ""}${COPY ? (CP.A.indexOf(p) > -1 ? `<span class="o01nt-pg num" data-tip="Place in the list as it is sorted and filtered">${CP.A.indexOf(p) + 1} of ${fmt(REMOTE.cN())}</span>` : "") : at > -1 ? `<span class="o01nt-pg num" data-tip="Place in the list as it is sorted and filtered">${at + 1} of ${uniq(ids).length}</span>` : ""}${(b => sc(b.sc, 36, b.nc))(bestM(K, p))}</header>
      <div class="o01pt2">${stPill(K, s)}<span class="muted">${K.ic("map-pin")}${K.esc(K.city(p))}</span>${COPY && p.linkedin ? `<a class="o01pp-li" href="${K.esc(p.linkedin)}" target="_blank" rel="noopener" data-pp-li="${K.esc(p.linkedinFrom || "")}" data-tip="${liTip(p)}" aria-label="Open in ${APPSERVICE.search}">${K.ic("linkedin")}</a>` : ""}<span class="sp"></span><button class="btn icon sm" data-pp-nav="-1" data-tip="Previous  K" title="Previous person" aria-label="Previous person">${K.ic("chevron-up")}</button><button class="btn icon sm" data-pp-nav="1" data-tip="Next  J" title="Next person" aria-label="Next person">${K.ic("chevron-down")}</button><button class="btn icon sm" data-go="o01-person" data-arg="p=${idx(K, p)}" data-tip="Expand to the full profile" title="Full profile" aria-label="Full profile">${K.ic("maximize-2")}</button><button class="btn icon sm" data-pp-close data-tip="Close  Esc" title="Close" aria-label="Close">${K.ic("x")}</button></div>${O01PFULL ? O01PFULL.panel(K, p) : ""}
      <div class="o01pb">
        <div class="o01lab">In needs<span class="cntb">${m.length}</span></div>
        <div class="o01pp-pnl">${m
          .concat(msShut(K, p))
          .map(x => {
            const n = X.needs[x.n],
              c = shutPill(K, n);
            return `<a class="o01pp-pnn${c ? " o01pp-shut" : ""}" data-go="o01-need" data-pp-need="${x.n}">${LG(K, n, "sm")}<span class="t"><b>${K.esc(n.need)}</b><small data-tip="Added ${K.esc(x.at)}">${K.esc(n.client)} · ${K.esc(n.clientTeam)}</small></span>${c || stPill(K, x.s)}${sc(x.sc, 30, x.nc)}</a>`;
          })
          .join("")}
          <button class="o01pp-pna" data-pp-addone="${idx(K, p)}">${K.ic("plus")}Add to another need</button></div>
        <div class="o01lab">Profile</div>
        <div class="o01pp-facts">
          <span>${K.ic("clock")}<b>${p.years_total != null ? p.years_total + " years" : "Not stated"}</b><small>experience</small></span>
          <span>${K.ic(SRC[src][0])}<b>${src === "CRM" ? "CRM" : src}</b><small>source</small></span>
          <span>${ownFace(K, ownerOf(K, p), 20)}<b>${K.esc(ownerOf(K, p).n)}</b><small>owner</small></span>
        </div>
        ${
          (p.languages || []).length
            ? `<div class="o01pp-cps">${p.languages
                .slice(0, 4)
                .map(x => `<span class="chip sm">${K.ic("languages")}${K.esc(x.name)}</span>`)
                .join("")}</div>`
            : ""
        }
        ${
          (p.skills || []).length
            ? `<div class="o01pp-cps">${p.skills
                .slice(0, 6)
                .map(x => `<span class="chip sm">${K.esc(x)}</span>`)
                .join(
                  ""
                )}${p.skills.length > 6 ? `<span class="chip sm muted">+${p.skills.length - 6}</span>` : ""}</div>`
            : ""
        }
        <div class="o01lab">Contact</div>
        <div class="o01pp-rowl"><span class="tile sm t-soft">${K.ic(sa >= 3 ? "reply" : sa >= 2 ? "send" : "message-square")}</span><span class="t"><b>${l[0]}</b><small>${l[1] || `${K.esc(APPBRAND.name)} has not written to this person`}</small></span>${no ? "" : (rl ? seqOf(K, p).length || Q.seq.has(idx(K, p)) : sa >= 2 || Q.seq.has(idx(K, p))) ? K.pill("In a sequence", "sky", "workflow") : `<button class="btn xs" data-pp-seq="${idx(K, p)}">${K.ic("plus")}Sequence</button>`}</div>
        <div class="o01lab">CRM</div>
        <div class="o01pp-rowl"><span class="tile sm ${inB(K, p) ? "t-ink" : "t-soft"}">${K.ic("database")}</span>${rl ? `<span class="t"><b>${inB(K, p) ? K.esc(recId(K, p)) : "Not in the CRM"}</b><small>${inB(K, p) ? K.esc([p.bo?.state && p.bo.state.label, longDay(p.bo?.since) ? "in the CRM since " + longDay(p.bo?.since) : ""].filter(Boolean).join(", ")) : NOW}</small></span>${inB(K, p) ? "" : `<button class="btn xs" disabled data-tip="${NOW}">${K.ic("plus")}Add</button>`}` : `<span class="t"><b>${inB(K, p) ? recId(K, p) : "Not in the CRM"}</b><small>${inB(K, p) ? (COPY ? "From the CRM" : Q.crm.has(idx(K, p)) ? "Record created today" : "Record since " + (2021 + (idx(K, p) % 4))) : `This person is only in ${K.esc(APPBRAND.name)}.`}</small></span>${COPY ? "" : inB(K, p) ? `<a class="lnk" data-pp-bopen="${idx(K, p)}">Open in the CRM<span class="o01pp-smp">sample</span></a>` : `<button class="btn xs" data-pp-crm="${idx(K, p)}">${K.ic("plus")}Add</button>`}`}</div>
      </div>
      <footer><button class="btn" data-pp-addone="${idx(K, p)}">${K.ic("briefcase")}Add to a need</button><span class="sp"></span><button class="btn pri" data-go="o01-person" data-arg="p=${idx(K, p)}">${K.ic("maximize-2")}Full profile</button></footer></aside>`;
    }

    /* ---------------- sheets: add to a need, duplicates, removed, remove ---------------- */
    const sheetWrap = (
      /** @type {App} */ K,
      /** @type {string} */ cls,
      /** @type {string} */ head,
      /** @type {string} */ body,
      /** @type {string} */ foot
    ) =>
      `<div class="o01ov o01pp-ov" data-pp-ov><div class="o01sheet o01pp-sh ${cls}"><header>${head}<span class="sp"></span><button class="btn icon sm" data-pp-shut data-tip="Close  Esc">${K.ic("x")}</button></header><div class="o01sb">${body}</div><footer>${foot}</footer></div></div>`;
    function addSheet(/** @type {App} */ K) {
      const X = data(K),
        ps = Q.add.ids.map(i => K.P[i]).filter(Boolean),
        A = Q.add;
      const cnt = (/** @type {Need} */ n) =>
        K.P.filter(p => !Q.removed.has(idx(K, p)) && ms(K, p).some(m => m.n === n.i)).length;
      const already = (/** @type {Need} */ n) => ps.filter(p => ms(K, p).some(m => m.n === n.i)).length;
      const ON =
        openList(
          K
        ); /* PICKER: the open needs only (open-rule); a closed need picked before falls back to the first open one */
      if (!X.needs[A.to] || !X.needOpen(X.needs[A.to])) A.to = ON.length ? ON[0].i : -1;
      const to = X.needs[A.to];
      if (!to)
        return sheetWrap(
          K,
          "w-pp-add",
          `<span class="tile sm t-soft">${K.ic("briefcase")}</span><div class="o01pp-sht"><h2>Add to a need</h2><small>${plural(ps.length, "person", "people")}</small></div>`,
          `<div class="o01pp-none" data-pp-noneed><span class="tile t-soft">${K.ic("briefcase")}</span><b>No need yet</b><small>Create one from a CRM request, then add people to it</small></div>`,
          `<span class="sp"></span><button class="btn" data-pp-shut>Cancel</button><button class="btn pri" data-go="o01-newneed">${K.ic("plus")}New need</button>`
        );
      const go = ps.length - already(to);
      return sheetWrap(
        K,
        "w-pp-add",
        `<span class="tile sm t-ink">${K.ic("briefcase")}</span><div class="o01pp-sht"><h2>Add ${plural(ps.length, "person", "people")} to a need</h2><small>${faces(K, ps, 20, 6)}<span>${ps.map(p => K.esc(K.first(p))).join(", ")}</span></small></div>`,
        `<div class="o01pp-ndg">${ON.map(n => {
          const a = already(n),
            on = n.i === A.to;
          return `<button class="o01pp-ndc ${on ? "on" : ""} ${a === ps.length ? "full" : ""}" data-pp-to="${n.i}" ${a === ps.length ? "disabled" : ""}>
          <span class="o01pp-rd">${on ? K.ic("check") : ""}</span>${LG(K, n, "")}<span class="t"><b>${K.esc(n.need)}</b><small>${K.esc(n.client)} · ${K.esc(n.clientTeam)}</small></span>
          <span class="o01pp-ndn"><b class="num">${cnt(n)}</b><small>in ${K.esc(APPBRAND.name)}</small></span>${a ? `<span class="pill t-${a === ps.length ? "mute" : "warn"}">${a === ps.length ? "All already in it" : a + " already in it"}</span>` : ""}</button>`;
        }).join("")}
        <button class="o01pp-ndc new" data-go="o01-search">${K.ic("plus")}<span class="t"><b>New need</b><small>Start from a sentence or a job description</small></span></button></div>
       <div class="o01pp-addo"><span class="muted">Status in ${K.esc(to.need)}</span><div class="o01seg">${[0, 1].map(i => `<button class="${A.st === i ? "on" : ""}" data-pp-ast="${i}">${K.ic(SIC[i])}${STEPS[i]}</button>`).join("")}</div><span class="sp"></span><span class="o01pp-note">${K.ic("sparkles")}${K.esc(APPBRAND.name)} scores them on the criteria of the need</span></div>`,
        `<span class="muted">${K.ic("info")}They keep their other needs</span><span class="sp"></span><button class="btn" data-pp-shut>Cancel</button><button class="btn pri" data-pp-addok ${go ? "" : "disabled"}>${K.ic("plus")}Add ${go} to ${K.esc(to.need)}</button>`
      );
    }
    /* SAMPLE: the second record of each pair is a CRM record or a CV of the same person, written from the person's earlier role. */
    function dupRec(/** @type {App} */ K, /** @type {Person} */ p, /** @type {number} */ k) {
      const ps = p.positions || [],
        a = ps[0] || {},
        b = ps[1] || a,
        nm = String(p.name || p.short)
          .trim()
          .split(/\s+/),
        last = nm.slice(1).join(" ").toUpperCase(),
        firstN = nm[0] || "";
      /** @type {{ [field: string]: string | undefined }} */
      const A = {
        name: p.short,
        title: a.title || "",
        company: String(a.company || "").trim(),
        loc: K.city(p),
        phone: "Not stated",
        mail: "Not stated",
        src:
          srcOf(K, p) === "CRM"
            ? APPSERVICE.searchHead === "People search"
              ? "People search"
              : `${APPSERVICE.searchHead} search`
            : srcOf(K, p) === "Application"
              ? APPSERVICE.searchHead === "People search"
                ? "People search"
                : `${APPSERVICE.searchHead} search`
              : APPSERVICE.searchHead === "People search"
                ? "People search"
                : `${APPSERVICE.searchHead} search`,
        needs: ms(K, p)
          .map(m => data(K).needs[m.n].need)
          .join(", "),
        at: "Added 1 December"
      };
      /** @type {{ [field: string]: string | undefined }} */
      const B =
        k === 0
          ? {
              name: `${last} ${firstN}`.trim(),
              title: b.title || a.title || "",
              company: String(b.company || a.company || "").trim(),
              loc: K.city(p),
              phone: "+44 7700 900004",
              mail: "Work email on file",
              src: "CRM record " + recId(K, p),
              needs: "None",
              at: "Created 14 March 2021"
            }
          : {
              name: p.short,
              title: b.title || a.title || "",
              company: String(b.company || a.company || "").trim(),
              loc: "Belgium",
              phone: "+44 7700 900004",
              mail: "Private email on file",
              src: "CV sent to the firm",
              needs: "None",
              at: "Received 9 October"
            };
      return {
        A,
        B,
        why:
          k === 0
            ? [
                ["Same name, written last name first", "user"],
                ["Same past company", "building-2"],
                ["Same place", "map-pin"]
              ]
            : [
                ["Same name", "user"],
                ["Same past role", "briefcase"],
                ["Same languages", "languages"]
              ],
        like: k === 0 ? 94 : 81,
        kind: k === 0 ? "CRM" : "CV"
      };
    }
    function dupSheet(/** @type {App} */ K) {
      const L = dupLeft(K);
      if (!L.length)
        return sheetWrap(
          K,
          "w-pp-dup",
          `<span class="tile sm t-soft">${K.ic("copy")}</span><div class="o01pp-sht"><h2>Possible duplicates</h2><small>${K.esc(APPBRAND.name)} checks every new record against the CRM and the CVs</small></div>`,
          `<div class="o01pp-none"><span class="tile t-soft">${K.ic("circle-check")}</span><b>No duplicates left</b><small>The next check runs tomorrow at 07:00</small></div>`,
          `<span class="sp"></span><button class="btn pri" data-pp-shut>Done</button>`
        );
      const i = Math.min(Q.dup.i, L.length - 1),
        p = L[i],
        k = DUPS(K).indexOf(p),
        R = dupRec(K, p, k),
        pk = Q.dup.pick;
      const F = [
        ["name", "Name", "user"],
        ["title", "Job title", "briefcase"],
        ["company", "Company", "building-2"],
        ["loc", "Location", "map-pin"],
        ["phone", "Phone", "phone"],
        ["mail", "Email", "mail"],
        ["src", "Came from", "inbox"],
        ["needs", "Needs", "layers"],
        ["at", "Created", "calendar"]
      ];
      const keepB = (/** @type {string} */ f) => ["phone", "mail"].includes(f);
      const cell = (/** @type {string} */ f, /** @type {string} */ side, /** @type {string | undefined} */ v) => {
        const same = R.A[f] === R.B[f],
          on = same || (pk[f] || (keepB(f) ? "b" : "a")) === side;
        return `<button class="o01pp-dv ${on ? "on" : ""} ${same ? "same" : ""}" ${same || ["needs", "at", "src"].includes(f) ? "disabled" : `data-pp-pick="${f}" data-side="${side}"`}><span class="o01pp-rd">${on && !same ? K.ic("check") : ""}</span><span class="e">${K.esc(v)}</span></button>`;
      };
      return sheetWrap(
        K,
        "w-pp-dup",
        `<span class="tile sm">${K.ic("copy")}</span><div class="o01pp-sht"><h2>Possible duplicate</h2><small>Pair ${i + 1} of ${L.length}. Pick the value to keep on each line</small></div><span class="o01pp-pg"><button class="btn icon sm" data-pp-dnav="-1" ${i ? "" : "disabled"}>${K.ic("chevron-left")}</button><button class="btn icon sm" data-pp-dnav="1" ${i < L.length - 1 ? "" : "disabled"}>${K.ic("chevron-right")}</button></span>`,
        `<div class="o01pp-why"><span class="o01pp-like"><b class="num">${R.like}%</b><small>likely the same person</small></span>${R.why.map(([t, ic]) => `<span class="chip sm">${K.ic(ic)}${t}</span>`).join("")}</div>
       <div class="o01pp-dg"><span></span>
         <div class="o01pp-dh">${K.av(p, 34)}<span class="t"><b>${K.esc(APPBRAND.name)} record</b><small>${K.ic("linkedin")}${APPSERVICE.searchHead} profile, kept</small></span></div>
         <div class="o01pp-dh b"><span class="av o01pp-avb" style="--s:34px">${K.esc(p.initials || "")}</span><span class="t"><b>${R.kind === "CRM" ? "CRM record" : "CV record"}</b><small>${K.ic(R.kind === "CRM" ? "database" : "file-text")}${R.kind === "CRM" ? [recId(K, p), `merged into the ${K.esc(APPBRAND.name)} record`].filter(Boolean).join(", ") : `Attached to the ${K.esc(APPBRAND.name)} record`}</small></span></div>
         ${F.map(([f, l, ic]) => `<span class="o01pp-dl">${K.ic(ic)}${l}</span>${R.A[f] === R.B[f] ? `<div class="o01pp-dv same w2"><span class="o01pp-rd">${K.ic("equal")}</span><span class="e">${K.esc(R.A[f])}</span><em>Same on both</em></div>` : cell(f, "a", R.A[f]) + cell(f, "b", R.B[f])}`).join("")}
       </div>
       <p class="o01pp-dnote">${K.ic("info")}Merging keeps one person, every need, every message and the CRM link. The other record leaves the list.</p>`,
        `<button class="btn" data-pp-notsame>${K.ic("x")}Not the same person</button><span class="sp"></span><button class="btn" data-pp-dnav="1" ${i < L.length - 1 ? "" : "disabled"}>Skip</button><button class="btn pri" data-pp-merge>${K.ic("merge")}Merge into one person</button>`
      );
    }
    function removedSheet(/** @type {App} */ K) {
      const R = [...Q.removed.entries()].map(([i, r]) => ({ p: K.P[i], ...r })).filter(r => r.p);
      return sheetWrap(
        K,
        "w-pp-rm",
        `<span class="tile sm t-soft">${K.ic("trash-2")}</span><div class="o01pp-sht"><h2>Removed people</h2><small>${R.length ? plural(R.length, "person", "people") + `, kept 30 days before ${K.esc(APPBRAND.name)} deletes them` : "No one removed"}</small></div>`,
        R.length
          ? `<div class="o01pp-rml">${R.map(r => `<div class="o01pp-rmr">${K.av(r.p, 34)}<span class="t"><b>${K.esc(r.p.short)}</b><small>${K.esc(r.p.current || "")}</small></span><span class="o01pp-rmw"><b>${K.esc(r.why)}</b><small>By ${K.esc(r.by)}, ${K.esc(r.at)}</small></span><span class="o01pp-left num">${r.left} days left</span><button class="btn sm" data-pp-restore="${idx(K, r.p)}">${K.ic("undo-2")}Restore</button></div>`).join("")}</div>`
          : `<div class="o01pp-none"><span class="tile t-soft">${K.ic("circle-check")}</span><b>No one removed</b><small>A removed person leaves every need and every search, and stays here 30 days</small></div>`,
        `<span class="muted">${K.ic("info")}Removing leaves the CRM as it is</span><span class="sp"></span>${R.length ? `<button class="btn" data-pp-restore="all">${K.ic("undo-2")}Restore all ${R.length}</button>` : ""}<button class="btn pri" data-pp-shut>Done</button>`
      );
    }
    function rmSheet(/** @type {App} */ K) {
      const ps = Q.rm.map(i => K.P[i]).filter(Boolean);
      return sheetWrap(
        K,
        "w-pp-rmq",
        `<span class="tile sm t-bad">${K.ic("trash-2")}</span><div class="o01pp-sht"><h2>Remove ${plural(ps.length, "person", "people")} from ${K.esc(APPBRAND.name)}?</h2><small>They leave every need and every search</small></div>`,
        `<div class="o01nt-rml">${ps.map(p => `<span>${K.av(p, 22)}${K.esc(p.short)}</span>`).join("")}</div><p class="o01pp-dnote">${K.ic("info")}Their messages are kept and the CRM stays as it is. You can restore them for 30 days.</p>`,
        `<span class="sp"></span><button class="btn" data-pp-shut>Cancel</button><button class="btn o01nt-bad" data-pp-rmok>${K.ic("trash-2")}Remove ${ps.length}</button>`
      );
    }
    /* Add a person by hand. The people search's profile, "People search" and "A CV" fill the form with an invented person, labelled "sample":
     those sources are not connected (no outside call). The person joins K.D.people with the keys of the people already there. */
    /** @type {{ [source: string]: NewPerson }} */
    const SAMPLES = {
      linkedin: {
        name: "Lina Verbrugge",
        title: "Contract manager",
        company: "Brabant Rail Works",
        city: "Leuven, Belgium",
        link: ""
      },
      search: {
        name: "Tomas Delvaux",
        title: "Claims engineer",
        company: "Meuse Grid Services",
        city: "Namur, Belgium",
        link: ""
      },
      cv: {
        name: "Ines Marchal",
        title: "Contract administrator",
        company: "Scheldt Civil Works",
        city: "Antwerp, Belgium",
        link: ""
      }
    };
    function newSheet(/** @type {App} */ K) {
      const N = Q.np,
        f = (/** @type {string} */ k, /** @type {string} */ l, /** @type {string} */ ic, /** @type {string} */ ph) =>
          `<label class="o01pp-fl"><span>${l}</span><span class="o01in">${K.ic(ic)}<input data-pp-f="${k}" value="${K.esc(N[k] || "")}" placeholder="${K.esc(ph)}"></span></label>`;
      return sheetWrap(
        K,
        "w-pp-new",
        `<span class="tile sm t-ink">${K.ic("user-plus")}</span><div class="o01pp-sht"><h2>Add a person</h2><small>Type the person, or fill the form from a source</small></div>`,
        `${
          data(K).real
            ? ""
            : `<div class="o01pp-from"><span class="muted">Fill from</span>${[
                ["linkedin", "linkedin", APPSERVICE.searchHead],
                ["search", "search", "People search"],
                ["cv", "file-text", "A CV"]
              ]
                .map(
                  ([k, ic, l]) =>
                    `<button class="btn sm ${N.src === k ? "on" : ""}" data-pp-fill="${k}">${K.ic(ic)}${l}</button>`
                )
                .join(
                  ""
                )}${N.src ? `<span class="o01pp-smp" data-tip="The source is not connected: an invented person fills the form">sample</span>` : ""}</div>`
        }
       <div class="o01pp-form">${f("name", "Full name", "user", "First and last name")}${f("title", "Job title", "briefcase", "Job title")}${f("company", "Company", "building-2", "Company")}${f("city", "Location", "map-pin", "City, country")}${f("link", `${APPSERVICE.searchHead} link`, "linkedin", "Link to the profile")}</div>`,
        `<span class="muted">${K.ic("info")}The person joins People and the need of each "Add to a need"</span><span class="sp"></span><button class="btn" data-pp-shut>Cancel</button><button class="btn pri" data-pp-newok>${K.ic("plus")}Add the person</button>`
      );
    }
    /** @returns {Person | null} */
    function addPerson(/** @type {App} */ K) {
      const N = Q.np,
        nm = String(N.name || "").trim();
      if (!nm) {
        K.toast("Type a name first");
        return null;
      }
      const v = (/** @type {string} */ k) => String(N[k] || "").trim(),
        title = v("title"),
        co = v("company"),
        at = [title, co].filter(Boolean).join(" at ");
      /** @type {Person} */
      const p = {
        ...noDetails(),
        id: "app-" + Date.now().toString(36),
        name: nm,
        short: nm,
        initials: nm
          .split(/\s+/)
          .map(w => w[0] || "")
          .slice(0, 2)
          .join("")
          .toUpperCase(),
        headline: at,
        current: at,
        location: v("city"),
        linkedin: v("link"),
        positions: title || co ? [{ title, company: co }] : [],
        source: N.src ? "sample " + N.src : "manual",
        kept: false,
        stage: "",
        rank: K.P.length + 1
      };
      const X = data(K);
      K.D.people.push(p);
      p.score = X.model.score(p);
      Q.M = null;
      const my = MY();
      my.added = (my.added || []).concat([JSON.parse(JSON.stringify(p))]);
      saveAdded();
      return p;
    }
    /* Add to a sequence: the sequences screen gives O01SEQ.enroll(sequenceId, [personIds]). Every send stays a dry run. */
    function enroll(/** @type {App} */ K, /** @type {number[]} */ ids) {
      const S = O01SEQ;
      if (!S || typeof S.enroll !== "function") {
        K.toast("Sequences not loaded");
        return false;
      }
      const L = typeof S.all === "function" ? S.all() || [] : [],
        sq = L.find((/** @type {{ state?: string }} */ x) => /run/i.test(String(x.state))) || L[0];
      if (!sq) {
        K.toast("Sequences not loaded");
        return false;
      }
      const pids = ids.map(i => K.P[i].id);
      let n = 0;
      try {
        n = S.enroll(sq.id, pids);
      } catch (e) {
        K.toast("Sequences not loaded");
        return false;
      }
      const inIt = (/** @type {string} */ id) =>
        typeof S.of === "function" && (S.of(id) || []).some((/** @type {{ id: string }} */ x) => x.id === sq.id);
      if (!n && !pids.every(inIt)) {
        K.toast("Sequences not loaded");
        return false;
      }
      ids.forEach(i => Q.seq.add(i));
      Q.sqName = sq.name;
      return sq;
    }
    /* ---------------- real mode: duplicates against CRM ---------------- */
    /* Possible duplicates in real mode: each person Moonshine holds that is not from CRM is looked up in CRM by name; a line with the same name is record B. */
    async function checkDups(/** @type {App} */ K) {
      const X = data(K),
        ps = K.P.filter(p => !(p.bo && p.bo.id) && String(p.name || "").trim()).slice(0, 20),
        norm = (/** @type {string | null | undefined} */ v) =>
          String(v || "")
            .trim()
            .toLowerCase()
            .replace(/\s+/g, " ");
      Q.bdq = { state: "wait", reason: "" };
      again(K);
      const rs = await Promise.all(ps.map(p => X.crm.people({ kind: "candidates", q: p.name })));
      const off = rs.find(r => !r || r.available === false);
      if (off) {
        Q.bdq = { state: "off", reason: (off && off.reason) || "" };
        again(K);
        return;
      }
      Q.bdp = {};
      ps.forEach((p, i) => {
        const l = (rs[i]?.people || []).find(x => norm(x.name) === norm(p.name));
        if (l) Q.bdp[p.id] = l;
      });
      Q.bdq = { state: "done", reason: "" };
      again(K);
    }
    function dupSheetReal(/** @type {App} */ K) {
      const head = (/** @type {string} */ sub) =>
          `<span class="tile sm ${dupLeft(K).length ? "" : "t-soft"}">${K.ic("copy")}</span><div class="o01pp-sht"><h2>Possible duplicates</h2><small>${sub}</small></div>`,
        done = `<span class="sp"></span><button class="btn pri" data-pp-shut>Done</button>`;
      if (Q.bdq.state === "wait" || !Q.bdq.state)
        return sheetWrap(
          K,
          "w-pp-dup",
          head(`${K.esc(APPBRAND.name)} looks each person up in the CRM by name`),
          `<div class="o01pp-none"><span class="tile t-soft">${K.ic("loader")}</span><b>Asking the CRM</b></div>`,
          done
        );
      if (Q.bdq.state === "off")
        return sheetWrap(
          K,
          "w-pp-dup",
          head(`${K.esc(APPBRAND.name)} looks each person up in the CRM by name`),
          `<div class="o01pp-none"><span class="tile t-soft">${K.ic("cloud-off")}</span><b>The CRM did not answer</b><small>${K.esc(Q.bdq.reason)}</small><button class="btn sm" data-pp-dretry>${K.ic("rotate-cw")}Try again</button></div>`,
          done
        );
      const L = dupLeft(K);
      if (!L.length)
        return sheetWrap(
          K,
          "w-pp-dup",
          head("Checked with the CRM"),
          `<div class="o01pp-none"><span class="tile t-soft">${K.ic("circle-check")}</span><b>No duplicates in the CRM</b><small>No person of ${K.esc(APPBRAND.name)} has a namesake in the CRM</small></div>`,
          done
        );
      const i = Math.min(Q.dup.i, L.length - 1),
        p = L[i],
        l = Q.bdp[p.id],
        pos = (p.positions || [])[0] || {},
        num = String(l.id || "")
          .split(":")
          .pop();
      /** @type {{ [field: string]: string | undefined }} */
      const A = {
        name: p.name || p.short,
        title: pos.title || "Not stated",
        loc: K.city(p) || "Not stated",
        src: "Found by a search",
        at: `In ${APPBRAND.name}`
      };
      /** @type {{ [field: string]: string | null | undefined }} */
      const B = {
        name: l.name,
        title: l.title || "Not in the CRM",
        loc: [l.city, l.country].filter(Boolean).join(", ") || "Not in the CRM",
        src: "CRM record " + num,
        at: longDay(l.since) ? "In the CRM since " + longDay(l.since) : "Not in the CRM"
      };
      const F = [
        ["name", "Name", "user"],
        ["title", "Job title", "briefcase"],
        ["loc", "Location", "map-pin"],
        ["src", "Came from", "inbox"],
        ["at", "Created", "calendar"]
      ];
      return sheetWrap(
        K,
        "w-pp-dup",
        head(`Pair ${i + 1} of ${L.length}, checked with the CRM`) +
          `<span class="o01pp-pg"><button class="btn icon sm" data-pp-dnav="-1" ${i ? "" : "disabled"}>${K.ic("chevron-left")}</button><button class="btn icon sm" data-pp-dnav="1" ${i < L.length - 1 ? "" : "disabled"}>${K.ic("chevron-right")}</button></span>`,
        `<div class="o01pp-why"><span class="o01pp-like"><b>Same name</b><small>possible match</small></span>${A.loc === B.loc ? `<span class="chip sm">${K.ic("map-pin")}Same place</span>` : ""}${A.title === B.title ? `<span class="chip sm">${K.ic("briefcase")}Same title</span>` : ""}</div>
       <div class="o01pp-dg"><span></span>
         <div class="o01pp-dh">${K.av(p, 34)}<span class="t"><b>${K.esc(APPBRAND.name)} record</b><small>Kept</small></span></div>
         <div class="o01pp-dh b"><span class="av o01pp-avb" style="--s:34px">${K.esc(
           String(l.name || "")
             .split(/\s+/)
             .map(w => w[0] || "")
             .slice(0, 2)
             .join("")
             .toUpperCase()
         )}</span><span class="t"><b>CRM record</b><small>${K.ic("database")}${K.esc(num)}</small></span></div>
         ${F.map(([f, lb, ic]) => `<span class="o01pp-dl">${K.ic(ic)}${lb}</span>${A[f] === B[f] ? `<div class="o01pp-dv same w2"><span class="o01pp-rd">${K.ic("equal")}</span><span class="e">${K.esc(A[f])}</span><em>Same on both</em></div>` : `<div class="o01pp-dv"><span class="e">${K.esc(A[f])}</span></div><div class="o01pp-dv"><span class="e">${K.esc(B[f])}</span></div>`}`).join("")}
       </div>
       <p class="o01pp-dnote">${K.ic("info")}Linking keeps the ${K.esc(APPBRAND.name)} person and shows the CRM record on it. The CRM stays as it is.</p>`,
        `<button class="btn" data-pp-notsame>${K.ic("x")}Not the same person</button><span class="sp"></span><button class="btn" data-pp-dnav="1" ${i < L.length - 1 ? "" : "disabled"}>Skip</button><button class="btn pri" data-pp-merge>${K.ic("link")}Link to the CRM record</button>`
      );
    }
    /* the people gone from CRM are lines of the copy, the same ones the find shows in grey; the Moonshine removals follow */
    function removedSheetCopy(/** @type {App} */ K) {
      const g = CP.gone,
        gp = g && g.people ? g.people : [],
        R = [...Q.removed.entries()].map(([i, r]) => ({ p: K.P[i], ...r })).filter(r => r.p),
        n = (g ? g.total : ((CP.st || {}).counts || {}).removedPeople || 0) + R.length;
      return sheetWrap(
        K,
        "w-pp-rm",
        `<span class="tile sm t-soft">${K.ic("trash-2")}</span><div class="o01pp-sht"><h2>Removed people</h2><small>${n ? plural(n, "person", "people") + `, gone from the CRM or removed in ${K.esc(APPBRAND.name)}` : "No one removed"}</small></div>`,
        n
          ? `<div class="o01pp-rml">${gp.map(p => `<div class="o01pp-rmr"><span class="av o01pp-avb" style="--s:34px">${K.esc(ini(p.name))}</span><span class="t"><b>${K.esc(p.name)}</b><small>${K.esc(p.title || "")}</small></span><span class="o01pp-rmw"><b>Gone from the CRM</b><small>Since ${K.esc(longDay(p.removedAt))}</small></span></div>`).join("")}${R.map(r => `<div class="o01pp-rmr">${K.av(r.p, 34)}<span class="t"><b>${K.esc(r.p.short)}</b><small>${K.esc(r.p.current || "")}</small></span><span class="o01pp-rmw"><b>${K.esc(r.why)}</b><small>By ${K.esc(r.by)}, ${K.esc(r.at)}</small></span><span class="o01pp-left num">${r.left} days left</span><button class="btn sm" data-pp-restore="${idx(K, r.p)}">${K.ic("undo-2")}Restore</button></div>`).join("")}</div>`
          : `<div class="o01pp-none"><span class="tile t-soft">${K.ic("circle-check")}</span><b>No one removed</b><small>A person the CRM no longer lists stays here and in the find, in grey</small></div>`,
        `<span class="muted">${K.ic("info")}Removing leaves the CRM as it is</span><span class="sp"></span>${R.length ? `<button class="btn" data-pp-restore="all">${K.ic("undo-2")}Restore all ${R.length}</button>` : ""}<button class="btn pri" data-pp-shut>Done</button>`
      );
    }
    /* the doubtful pairs of the server: the searched person from the page (by ref), the person of the copy from the pair, the reason in words */
    function dupSheetServer(/** @type {App} */ K) {
      const head = (/** @type {string} */ sub) =>
          `<span class="tile sm ${DB.pairs.length ? "" : "t-soft"}">${K.ic("copy")}</span><div class="o01pp-sht"><h2>Possible duplicate</h2><small>${sub}</small></div>`,
        done = `<span class="sp"></span><button class="btn pri" data-pp-shut>Done</button>`,
        note = DB.note ? `<p class="o01pp-dnote">${K.ic("info")}${K.esc(DB.note)}</p>` : "";
      if (!DB.pairs.length)
        return sheetWrap(
          K,
          "w-pp-dup",
          head(`${K.esc(APPBRAND.name)} checks every searched person against the CRM copy`),
          `${note}<div class="o01pp-none"><span class="tile t-soft">${K.ic("circle-check")}</span><b>No duplicates left</b><small>Searched people that share an address with the CRM are already one person</small></div>`,
          done
        );
      const i = Math.min(Q.dup.i, DB.pairs.length - 1),
        pr = DB.pairs[i],
        /** @type {Partial<Line>} */
        c = pr.copy || {},
        /** @type {Partial<Person>} */
        p = K.P.find(x => x && x.id === pr.ref) || {},
        byHand = p.source === "manual" || (!p.pdl && !/^pdl-/.test(String(p.id || "")) && p.src !== "pdl"),
        w = pr.why || [],
        pk = Q.dup.pick;
      /* how likely: a shared address (a mail, the network's address) is the same person almost surely; a look-alike only maybe */
      const sure = w.includes("mail") || w.includes("linkedin"),
        mail = w.includes("mail") ? dMails(p)[0] || "" : "";
      const why = [
        ...(w.includes("mail") ? [["Same e-mail", "mail"]] : []),
        ...(w.includes("linkedin") ? [[`Same ${APPSERVICE.search} profile`, "linkedin"]] : []),
        ...(w.includes("name") ? [["Same name", "user"]] : []),
        ...(w.includes("employer") ? [["Same employer", "building-2"]] : [])
      ];
      const cell = (/** @type {string} */ f, /** @type {string} */ side, /** @type {string | undefined} */ v) => {
        const on = (pk[f] || "a") === side;
        return `<button class="o01pp-dv ${on ? "on" : ""}" data-pp-pick="${f}" data-side="${side}"><span class="o01pp-rd">${on ? K.ic("check") : ""}</span><span class="e">${K.esc(v || "Not stated")}</span></button>`;
      };
      const line = (/** @type {[string, string, string, string | undefined, string | undefined]} */ [f, l, ic, a, b]) =>
        `<span class="o01pp-dl">${K.ic(ic)}${l}</span>${a === b ? `<div class="o01pp-dv same w2"><span class="o01pp-rd">${K.ic("equal")}</span><span class="e">${K.esc(a || "Not stated")}</span><em>Same on both</em></div>` : cell(f, "a", a) + cell(f, "b", b)}`;
      return sheetWrap(
        K,
        "w-pp-dup",
        head(`Pair ${i + 1} of ${DB.pairs.length}. Pick the value to keep on each line`) +
          `<span class="o01pp-pg"><button class="btn icon sm" data-pp-dnav="-1" ${i ? "" : "disabled"}>${K.ic("chevron-left")}</button><button class="btn icon sm" data-pp-dnav="1" ${i < DB.pairs.length - 1 ? "" : "disabled"}>${K.ic("chevron-right")}</button></span>`,
        `<div class="o01pp-why"><span class="o01pp-like"><b>${sure ? "Very likely" : "Maybe"}</b><small>the same person${sure ? "" : ", no shared address"}</small></span>${why.map(([t, ic]) => `<span class="chip sm">${K.ic(ic)}${t}</span>`).join("")}</div>${note}
       <div class="o01pp-dg"><span></span><div class="o01pp-dh"><span class="av o01pp-avb" style="--s:34px">${K.esc(ini(p.name))}</span><span class="t"><b>${byHand ? `Person of ${K.esc(APPBRAND.name)}` : "Searched person"}</b><small>${K.ic("search")}${byHand ? "Added by hand" : "Found by a search"}</small></span></div><div class="o01pp-dh b"><span class="av o01pp-avb" style="--s:34px">${K.esc(ini(c.name))}</span><span class="t"><b>CRM record</b><small>${K.ic("database")}${K.esc(
         String(c.id || "")
           .split(":")
           .pop()
       )}</small></span></div>
         ${dFields(K, p, pr).map(line).join("")}${mail ? line(["mail", "E-mail", "mail", mail, mail]) : ""}</div>
       <p class="o01pp-dnote">${K.ic("info")}Merging keeps one person in ${K.esc(APPBRAND.name)}, with every need and the CRM link, and the values picked. "Two people" keeps both and ${K.esc(APPBRAND.name)} will not ask again. The CRM stays as it is.</p>`,
        `<button class="btn" data-pp-dtwo>${K.ic("x")}Two people</button><span class="sp"></span><button class="btn" data-pp-dnav="1" ${i < DB.pairs.length - 1 ? "" : "disabled"}>Skip</button><button class="btn pri" data-pp-dsame data-pp-merge>${K.ic("merge")}Merge into one person</button>`
      );
    }
    const sheet = (/** @type {App} */ K) =>
      Q.sheet === "new"
        ? newSheet(K)
        : Q.sheet === "add"
          ? addSheet(K)
          : Q.sheet === "dup"
            ? DB.ok
              ? dupSheetServer(K)
              : RL(K)
                ? dupSheetReal(K)
                : dupSheet(K)
            : Q.sheet === "removed"
              ? COPY
                ? removedSheetCopy(K)
                : removedSheet(K)
              : Q.sheet === "rm"
                ? rmSheet(K)
                : "";

    /* ---------------- the states ---------------- */
    function setState(/** @type {App} */ K, /** @type {string} */ st) {
      const R = ranked(K),
        id = (/** @type {number} */ i) => (R[i] ? idx(K, R[i]) : null);
      Object.assign(Q, {
        person: null,
        openKey: null,
        sheet: null,
        M: null,
        removed: new Map(),
        crm: new Set(),
        seq: new Set(),
        add: { ids: [], to: 1, st: 1 },
        dup: { i: 0, pick: {}, done: new Set() },
        rm: [],
        np: {},
        top: 0,
        keep: false,
        quiet: false
      });
      if (st === "loaded") {
        load(K);
        Q.saved = JSON.stringify(MY());
      }
      const tick = new Set([id(0), id(2), id(3)].filter(x => x != null)),
        cl0 = (data(K).needs.find(n => n.need === "Bid Manager") || data(K).needs.find(Boolean) || {}).client;
      /** @type {{ [state: string]: { [key: string]: unknown } }} */
      const P = {
        filter: {
          f: [{ c: "needs", op: "in", v: ["Bid Manager"] }, ...(cl0 ? [{ c: "client", op: "in", v: [cl0] }] : [])]
        },
        search: { q: "safety" },
        group: { view: "byneed" },
        ticked: { tick },
        "add-need": { tick },
        empty: { f: [{ c: "exp", op: "gte", v: "40" }] }
      };
      if (st === "person") {
        Q.person = id(1);
        Q.openKey = id(1);
      }
      if (st === "add-need") {
        const X = data(K),
          tm = Math.max(
            0,
            X.needs.findIndex(n => n.need === "Bid Manager")
          ),
          free = R.filter(p => !ms(K, p).some(m => m.n === tm))
            .slice(0, 3)
            .map(p => idx(K, p));
        P["add-need"] = { tick: new Set(free) };
        Q.sheet = "add";
        Q.add = { ids: free, to: tm, st: 1 };
      }
      if (st === "duplicates") Q.sheet = "dup";
      if (st === "removed") {
        /** @type {[number | null, Removal][]} */
        const gone = [
          [id(7), { why: "Asked not to be contacted", by: "Camille R.", at: "2 December", left: 28 }],
          [id(9), { why: "Not a fit for any need", by: "Assem", at: "27 November", left: 23 }]
        ];
        Q.removed = new Map(
          gone.filter(
            /** @param {[number | null, Removal]} x @returns {x is [number, Removal]} */
            x => x[0] != null
          )
        );
        Q.sheet = "removed";
      }
      T.set(P[st] || {});
    }

    /*
     The table draws it after the tabs; its wrapper (button and menu) is moved after the wrapper of Columns in the drawn text, so the table
     measures the tabs without it. The table's clicks are read on the card, so the button works where it stands. */
    const spanEnd = (/** @type {string} */ h, /** @type {number} */ i) => {
      const re = /<\/?span\b/g;
      re.lastIndex = i;
      let d = 0,
        m;
      while ((m = re.exec(h))) {
        if (m[0] === "<span") d++;
        else if (!--d) return h.indexOf(">", m.index) + 1;
      }
      return -1;
    };
    function saveRight(/** @type {string} */ h) {
      const a = h.indexOf('<span class="o01nt-pw"><button class="btn sm o01nt-save'),
        e = a < 0 ? -1 : spanEnd(h, a);
      if (e < 0) return h;
      const sv = h.slice(a, e),
        r = h.slice(0, a) + h.slice(e),
        c = r.indexOf('data-t-menu="cols"'),
        cs = c < 0 ? -1 : r.lastIndexOf('<span class="o01nt-pw">', c),
        ce = cs < 0 ? -1 : spanEnd(r, cs);
      return ce < 0 ? h : r.slice(0, ce) + sv.replace('class="o01nt-pw"', 'class="o01nt-pw o01pp-svw"') + r.slice(ce);
    }
    /* Save "ui.people" after reading the stored copy first: a person another People page added meanwhile is kept (union by id). */
    async function saveAdded() {
      const ST = AppStore;
      if (!ST || ST.off) return;
      try {
        const r = await fetch("/api/v3/state"),
          j = await r.json(),
          s = (j.docs || {})["ui.people"] || {},
          my = MY();
        if (s.v === 1 && s.d && Array.isArray(s.d.added))
          s.d.added.forEach((/** @type {Person} */ x) => {
            if (x && x.id && !(my.added || []).some(y => y.id === x.id)) my.added = [...(my.added || []), x];
          });
      } catch (e) {
        /* the stored copy could not be read: save ours */
      }
      Q.saved = "";
      ST.save("ui.people");
    }
    /* At load, before the kit reads DATA: the people added on this page join the people, once each (a page that saved "data" may hold them already). */
    (function inject() {
      const D = shared.DATA;
      if (!D || !Array.isArray(D.people) || !AppStore) return;
      (MY().added || []).forEach(x => {
        if (x && x.id && !D.people.some(y => y.id === x.id)) D.people.push(JSON.parse(JSON.stringify(x)));
      });
    })();
    /* the buttons of the top bar (Import CVs, Add a person) sit outside the view: one listener for the page */
    if (!O01PPDOC) {
      O01PPDOC = 1;
      document.addEventListener(
        "click",
        e => {
          const b = e.target instanceof Element ? e.target.closest("[data-pp-new]") : null;
          if (!(b instanceof HTMLElement) || !document.querySelector(".o01pp-page")) return;
          e.stopPropagation();
          Q.np = b.dataset.ppNew === "cv" ? { ...SAMPLES.cv, src: "cv" } : {};
          Q.sheet = "new";
          again(APP);
        },
        true
      );
    }
    reg("o01-people", {
      title: "People",
      icon: "users",
      nav: "o01-people",
      states: [
        ["loaded", "Every person"],
        ["filter", "One need and one client"],
        ["search", "A search with its filters"],
        ["group", "Grouped by need"],
        ["person", "A person beside the list"],
        ["ticked", "Three people ticked"],
        ["add-need", "Add the ticked to a need"],
        ["duplicates", "Merge two records"],
        ["removed", "Removed people"],
        ["empty", "No one matches"]
      ],
      crumbs: () => `<b>People</b>`,
      /* on a phone "Add a person" is the main action of the top bar; the shell puts the others in its "more actions" sheet */
      acts: (/** @type {App} */ K) =>
        PH()
          ? `<button class="btn pri" data-pp-new="hand">${K.ic("user-plus")}<span class="lbl">Add a person</span></button>${data(K).real ? "" : `<button class="btn" data-pp-new="cv">${K.ic("upload")}<span class="lbl">Import CVs</span></button>`}<button class="btn" data-go="o01-search">${K.ic("plus")}<span class="lbl">New search</span></button>`
          : `${data(K).real ? "" : `<button class="btn" data-pp-new="cv">${K.ic("upload")}<span class="lbl">Import CVs</span></button>`}<button class="btn" data-pp-new="hand">${K.ic("user-plus")}<span class="lbl">Add a person</span></button><button class="btn pri" data-go="o01-search">${K.ic("plus")}<span class="lbl">New search</span></button>`,
      html(/** @type {App} */ K, st0) {
        const st = st0 || "loaded";
        copyNow();
        if (st !== Q.last) {
          Q.last = st;
          setState(K, st);
        }
        if (COPY) copySt();
        if (dReal()) doublesLoad(K);
        if (COPY && PEND) {
          const id = PEND;
          PEND = null;
          if (CP.cen !== id) openCopy(K, id);
        } /* a person another screen asked to open */
        const p = Q.person != null ? K.P[Q.person] : null,
          cpo = COPY && CP.cen ? 1 : 0;
        const w = st === "loaded" && MY().w;
        return `<div class="o01 o01nd o01pp-page ${COPY ? "o01pp-fix" : ""} ${p || cpo ? "open" : ""} ${Q.quiet ? "quiet" : ""} ${["needs", "client"].includes(T.state.group ?? "") ? "o01pp-split" : ""}" style="${COPY && CP.pph ? `--pph:${CP.pph}px;` : ""}${w ? `--ppw:${+w}px` : ""}"><div class="o01col">${strip(K) + saveRight(T.html(K))}</div>${cpo ? panelCopy(K) : p ? panel(K, p) : ""}${sheet(K)}</div>`;
      },
      mount(root, /** @type {App} */ K) {
        if (COPY) sizePage(root);
        T.mount(root, K);
        plainEmpty(root, K);
        phoneSort(root, K);
        if (!Q.phw && typeof window.matchMedia === "function") {
          Q.phw = 1;
          matchMedia("(max-width:760px)").addEventListener("change", () => {
            if (document.querySelector("#view .scr.v-o01-people")) APP.redraw();
          });
        }
        if (COPY) {
          fitChips();
          rollNums();
          settle();
          paintMarks();
          if (!CP.rz) {
            CP.rz = 1;
            window.addEventListener("resize", () => {
              const r = document.querySelector("#view .scr");
              if (r) sizePage(r);
              cancelAnimationFrame(CP.fitR || 0);
              CP.fitR = requestAnimationFrame(() => {
                if (document.querySelector(".o01pp-page")) {
                  measureFit(APP);
                  fitChips();
                }
              });
            });
          }
        }
        if (COPY && !CP.fitM) {
          CP.fitM = 1;
          requestAnimationFrame(() => {
            CP.fitM = 0;
            measureFit(K);
          });
        }
        /* 4 Dec, fix-table: a removed person leaves every need, so the side menu count of the current need drops with them and says the
         same as the tile "people in Moonshine" (the reader saw 10 in the menu beside 8 on the tile) */
        const badge = () => {
          const nb = document.querySelector('.ni.o01sub[data-go="o01-need"] .cnt');
          if (nb) nb.textContent = String(K.P.filter(p => !Q.removed.has(idx(K, p))).length);
        };
        badge();
        setTimeout(badge, 0);
        setTimeout(badge, 250); /* the side menu is drawn once after the first screen: the count follows it */
        if (Q.keep) root.scrollTop = Q.top;
        Q.keep = false;
        Q.quiet = false;
        Q.shNew = false;
        if (Q.pnNew && !Q.pnT)
          Q.pnT = setTimeout(() => {
            Q.pnNew = false;
            Q.pnT = 0;
          }, 320); /* the panel keeps its slide through the redraw that brings the person's history */
        /* 4 Dec, fix2-table: the body of the side panel fades at its foot while more lies below, so no section looks cut by the footer */
        if (COPY) phScan();
        if (COPY && CP.cen && O01PCOPY)
          O01PCOPY.mount(
            root.querySelector("aside.o01pp-pn")
          ); /* person from the copy: "more" only where a text is cut */
        const pb = root.querySelector("aside.o01pp-pn .o01pb");
        if (pb) {
          const more = () => pb.classList.toggle("o01pp-fade", pb.scrollHeight - pb.clientHeight - pb.scrollTop > 2);
          more();
          pb.addEventListener("scroll", more, { passive: true });
          setTimeout(more, 250);
        }
        const ov = root.querySelector("[data-pp-ov]");
        if (ov instanceof HTMLElement && !COPY) {
          ov.style.top = root.scrollTop + "px";
          ov.style.bottom = "auto";
          ov.style.height = root.clientHeight + "px";
        }
        root.addEventListener("click", e => {
          const tg = e.target;
          if (!(tg instanceof Element) || tg.closest(".o01ck,a[href]")) return;
          const cz = tg.closest(
            "[data-pp-sync],[data-pp-stop],[data-pp-retry],[data-pp-resume],[data-pp-full],[data-pp-dretry],[data-pp-dsame],[data-pp-dtwo]"
          );
          if (cz instanceof HTMLElement && !(cz.hasAttribute("data-pp-full") && cz.dataset.arg)) {
            const z = cz.dataset;
            if (z.ppFull) {
              e.stopPropagation();
              const p = personOf(K, z.ppFull);
              if (p) {
                cz.dataset.go = "o01-person";
                cz.dataset.arg = "p=" + idx(K, p);
                cz.click();
              }
              return;
            }
            e.stopPropagation();
            if (cz.hasAttribute("data-pp-dsame") || cz.hasAttribute("data-pp-dtwo"))
              dDecide(K, cz.hasAttribute("data-pp-dsame") ? "same" : "two");
            else if (cz.hasAttribute("data-pp-dretry")) checkDups(K);
            else if (cz.hasAttribute("data-pp-resume")) {
              if (cz instanceof HTMLButtonElement) cz.disabled = true;
              OC.sync.start("manual").then(() => {
                OC.forget();
                refresh();
              });
            } else if (cz.hasAttribute("data-pp-stop"))
              OC.sync.stop().then(() => {
                OC.forget();
                refresh();
              });
            else if (OC.mode === "real")
              OC.sync
                .start("manual")
                .then((/** @type {{ available?: boolean, started?: boolean, reason?: string } | null} */ r) => {
                  if (r && (r.available === false || (r.started === false && r.reason !== "already-running")))
                    K.toast("The copy did not start: " + (r.reason || "no answer"));
                  OC.forget();
                  refresh();
                }); /* a started run shows as the Importing tile, read again every 5 s until it ends; its end gives the tile the new time */
            else if (cz.hasAttribute("data-pp-sync")) {
              if (CP.sync === "busy") return;
              CP.sync = "busy";
              again(K);
              const t0 = Date.now();
              OC.forget();
              OC.status().then((/** @type {CopyStatus | null} */ st) => {
                setTimeout(
                  () => {
                    CP.sync = "done";
                    if (st && st.available !== false) {
                      CP.st = st;
                      if (st.syncedAt) CP.copyAt = st.syncedAt;
                    }
                    again(K);
                    setTimeout(() => {
                      CP.sync = null;
                      again(K);
                    }, 2500);
                  },
                  Math.max(0, 1000 - (Date.now() - t0))
                );
              });
            } /* a click always shows that something happens: the turning sign, Checking, Up to date, just now */ else {
              OC.forget();
              refresh();
            }
            return;
          }
          const nd = tg.closest("[data-pp-need]");
          if (nd instanceof HTMLElement) {
            const X = data(K),
              i = +(nd.dataset.ppNeed ?? NaN);
            if (X.needs[i]) {
              X.ui.open = i;
              X.open = X.needs[i];
              X.save("ui");
            }
            return;
          } /* data-go then opens the need */
          const t = tg.closest(
            "[data-pp-fill],[data-pp-newok],[data-pp-bopen],[data-pp-ov],[data-pp-shut],[data-pp-open],[data-pp-close],[data-pp-nav],[data-pp-bulk],[data-pp-seq],[data-pp-crm],[data-pp-addone],[data-pp-to],[data-pp-ast],[data-pp-addok],[data-pp-pick],[data-pp-dnav],[data-pp-merge],[data-pp-notsame],[data-pp-dupof],[data-pp-restore],[data-pp-rmok]"
          );
          if (!(t instanceof HTMLElement)) return;
          const d = t.dataset;
          if (t.hasAttribute("data-pp-ov")) {
            if (e.target === t) {
              Q.sheet = null;
              again(K);
            }
            return;
          }
          e.stopPropagation();
          if (t.hasAttribute("data-pp-shut")) Q.sheet = null;
          else if (d.ppFill) Q.np = { ...SAMPLES[d.ppFill], src: d.ppFill };
          else if (t.hasAttribute("data-pp-newok")) {
            const p = addPerson(K);
            if (!p) return;
            Q.sheet = null;
            Q.np = {};
            Q.person = idx(K, p);
            Q.openKey = Q.person;
            K.toast(`${p.short} added to People`);
          } else if (d.ppBopen != null)
            K.toast(`Sample: the CRM is not connected. Record ${recId(K, K.P[+d.ppBopen])} would open there`);
          else if (d.ppOpen) {
            Q.sheet = d.ppOpen;
            Q.dup.i = 0;
            if (COPY && d.ppOpen === "removed")
              OC.people({ removed: "only", limit: 50 }, "pp-g").then((/** @type {CopyAnswer | null} */ r) => {
                if (r && r.available !== false) {
                  CP.gone = r;
                  if (Q.sheet === "removed") again(K);
                }
              });
            if (d.ppOpen === "dup" && !DB.ok && RL(K) && Q.bdq.state !== "wait") {
              checkDups(K);
              return;
            }
            Q.shNew = true;
            if (d.ppOpen === "dup" && DB.ok)
              dList(K).then(() => again(K)); /* the list is read again when the sheet opens */
          } else if (t.hasAttribute("data-pp-close")) {
            Q.person = null;
            Q.openKey = null;
            CP.cen = null;
          } else if (d.ppNav && COPY && CP.cen) {
            const ids = T.state._vis || [],
              i = ids.indexOf(CP.cen),
              j = ids[Math.max(0, Math.min(ids.length - 1, i + +d.ppNav))];
            if (j && j !== CP.cen) {
              T.state.foc = j;
              if (typeof j === "string") openCopy(K, j);
              else {
                CP.cen = null;
                Q.openKey = j;
                Q.person = pid(j);
              }
            }
          } else if (d.ppNav) {
            const ids = uniq((T.state._vis || []).map(pid)),
              i = ids.indexOf(Q.person ?? NaN),
              j = ids[Math.max(0, Math.min(ids.length - 1, i + +d.ppNav))];
            Q.person = j;
            Q.openKey = (T.state._vis || []).find((/** @type {string | number} */ x) => pid(x) === j) ?? null;
            T.state.foc = Q.openKey;
          } else if (d.ppBulk) {
            const ps = ticked(K),
              ids = ps.map(p => idx(K, p));
            if (d.ppBulk === "need") {
              const ON = openList(K),
                f = ON.find(
                  n => ps.some(p => !ms(K, p).some(m => m.n === n.i)) && n.i !== 0
                ); /* PICKER: an open need (open-rule) */
              Q.add = { ids, to: f ? f.i : -1, st: 1 };
              if (Q.add.to < 0) Q.add.to = ON.length ? ON[0].i : 0; /* empty-states r4: the first need that shows */
              Q.sheet = "add";
            } else if (d.ppBulk === "seq") {
              const ok = ids.filter(i => data(K).canContact(K.P[i]));
              if (ok.length < ids.length)
                K.toast(`${plural(ids.length - ok.length, "person", "people")} marked Do not contact left out`);
              if (!ok.length) {
                again(K);
                return;
              }
              const go = () => {
                const sq = enroll(K, ok);
                if (sq) {
                  T.state.tick = new Set();
                  K.toast(
                    `Not sent: dry run. ${plural(ids.length, "person", "people")} would start ${sq.name} from your ${APPSERVICE.networkName} at ${O01CLOCK.todayIn(10)}`
                  );
                }
              };
              const RS = O01REASON,
                SQ = O01SEQ,
                L = SQ && typeof SQ.all === "function" ? SQ.all() || [] : [],
                sq = L.find((/** @type {{ state?: string }} */ x) => /run/i.test(String(x.state))) || L[0];
              if (
                RS &&
                RS.askSeq &&
                RS.askSeq(
                  K,
                  data(K),
                  ok.map(i => K.P[i]),
                  sq ? sq.name : "",
                  go,
                  () => again(K)
                )
              )
                return;
              go();
            } else if (d.ppBulk === "crm" && COPY) {
              const nw = ps.filter(p => !inB(K, p)),
                there = ps.length - nw.length;
              if (there) K.toast(`${plural(there, "person", "people")} already in the CRM left out`);
              T.state.tick = new Set();
              crmQueue(K, nw);
            } else if (d.ppBulk === "rm" && COPY) {
              const mine = ps.filter(p => !inB(K, p)),
                there = ps.length - mine.length;
              if (there)
                K.toast(
                  `${plural(there, "person", "people")} of the CRM stay: ${APPBRAND.name} removes no record of the CRM`
                );
              if (!mine.length) {
                again(K);
                return;
              }
              Q.rm = mine.map(p => idx(K, p));
              Q.sheet = "rm";
            } else if (d.ppBulk === "crm") {
              const nw = ps.filter(p => !inB(K, p));
              nw.forEach(p => Q.crm.add(idx(K, p)));
              T.state.tick = new Set();
              K.toast(
                `Sample: ${plural(nw.length, "record")} would be created in the CRM${ps.length - nw.length ? `, ${ps.length - nw.length} already there` : ""}. ${NOW}`
              );
            } else if (d.ppBulk === "rm") {
              Q.rm = ids;
              Q.sheet = "rm";
            }
          } else if (d.ppSeq != null) {
            if (!data(K).canContact(K.P[+d.ppSeq])) {
              K.toast("Do not contact: no sequence for this person");
              return;
            }
            {
              const go = () => {
                const sq = enroll(K, [+(d.ppSeq ?? NaN)]);
                if (sq)
                  K.toast(
                    `Not sent: dry run. In ${sq.name}: would go from your ${APPSERVICE.networkName} at ${O01CLOCK.todayIn(10)}`
                  );
              };
              const RS = O01REASON,
                SQ = O01SEQ,
                L = SQ && typeof SQ.all === "function" ? SQ.all() || [] : [],
                sq =
                  L.find((/** @type {{ state?: string }} */ x) => /run/i.test(String(x.state))) ||
                  L[0]; /* reason-b (R4): as the ticked add */
              if (RS && RS.askSeq && RS.askSeq(K, data(K), [K.P[+d.ppSeq]], sq ? sq.name : "", go, () => again(K)))
                return;
              go();
            }
          } else if (d.ppCrm != null) {
            if (RL(K)) return;
            Q.crm.add(+d.ppCrm);
            K.toast(
              `Sample: ${K.first(K.P[+d.ppCrm])} would be added to the CRM as record ${recId(K, K.P[+d.ppCrm])}. ${NOW}`
            );
          } else if (d.ppAddone != null) {
            let i = +d.ppAddone;
            if (isNaN(i)) {
              const q = personOf(K, d.ppAddone);
              if (!q) return;
              i = idx(K, q);
            }
            const p = K.P[i],
              ON = openList(K),
              f = ON.find(n => !ms(K, p).some(m => m.n === n.i)) || ON[0];
            Q.add = { ids: [i], to: f ? f.i : 0, st: 1 };
            Q.sheet = "add";
          } /* PICKER: an open need (open-rule) */ else if (d.ppTo != null) Q.add.to = +d.ppTo;
          else if (d.ppAst != null) Q.add.st = +d.ppAst;
          else if (t.hasAttribute("data-pp-addok")) {
            const n = data(K).needs[Q.add.to],
              M = members(K);
            let c = 0;
            if (!n) {
              Q.sheet = null;
              again(K);
              return;
            }
            /* reason-b (R3): the need is named: "Why Selected?" first for the people it adds who have no saved "yes" on it; Save stores, then adds; Cancel adds nobody */
            const RS = O01REASON,
              A = { ...Q.add, ids: [...Q.add.ids] },
              ask = RS
                ? RS.noYes(
                    n,
                    A.ids
                      .filter(i => {
                        const m = M.get(i);
                        return m && !m.some(x => x.n === n.i);
                      })
                      .map(i => K.P[i])
                  )
                : [];
            const addNow = () => {
              Q.add = A;
              const at = new Date().toLocaleDateString("en-GB", { day: "numeric", month: "long" });
              n.added = n.added || [];
              /* the members read again here: a person of the CRM copy put into the list since (ensureP) has its entry */
              Q.M = null;
              const MM = members(K);
              Q.add.ids.forEach(i => {
                if (!K.P[i]) return;
                let m = MM.get(i);
                if (!m) MM.set(i, (m = []));
                if (m.some(x => x.n === n.i)) return;
                m.push({ n: n.i, s: Q.add.st, sc: null, t: 30 + c, at });
                (n.added || []).push({ id: K.P[i].id, s: Q.add.st, sc: null, at });
                /* the person's step on that need is kept on the person too (the people document, by the need's key: its id, else its place), as the need page keeps it */
                const pp = K.P[i],
                  nk = String(n.id != null ? n.id : data(K).needs.indexOf(n));
                pp.o01st = pp.o01st && typeof pp.o01st === "object" && !Array.isArray(pp.o01st) ? pp.o01st : {};
                pp.o01st[nk] = Q.add.st;
                c++;
              });
              if (c) {
                data(K).save("needs");
                data(K).save("data");
              }
              Q.sheet = null;
              T.state.tick = new Set();
              K.toast(`${plural(c, "person", "people")} added to ${n.need}. Not scored yet for this need`);
            };
            if (!ask.length) addNow();
            else {
              RS.ask(K, data(K), n, ask, "yes", {
                sub: `${plural(ask.length, "person", "people")}, into the need ${n.need}`
              }).then(res => {
                if (!Array.isArray(res)) return again(K);
                res.forEach(r => RS.save(n, r.person, "yes", r.reason));
                addNow();
                again(K);
              });
              return;
            }
          } else if (d.ppPick) Q.dup.pick[d.ppPick] = d.side;
          else if (d.ppDnav) Q.dup.i = Math.max(0, Q.dup.i + +d.ppDnav);
          else if (t.hasAttribute("data-pp-merge") || t.hasAttribute("data-pp-notsame")) {
            const L = dupLeft(K),
              p = L[Math.min(Q.dup.i, L.length - 1)];
            if (p) {
              Q.dup.done.add(idx(K, p));
              if (t.hasAttribute("data-pp-merge")) {
                if (RL(K)) {
                  const l = Q.bdp[p.id];
                  if (l) {
                    p.bo = data(K).crm.toPerson(l).bo;
                    delete Q.bdp[p.id];
                    data(K).save("data");
                  }
                } else Q.crm.add(idx(K, p));
              }
              if (Q.last === "loaded")
                MY().dups[p.id] = {
                  a: t.hasAttribute("data-pp-merge") ? "merged" : "not the same",
                  keep: { ...Q.dup.pick },
                  rec: recId(K, p),
                  at: new Date().toISOString()
                };
              K.toast(
                t.hasAttribute("data-pp-merge")
                  ? `Merged: ${p.short} is one person now`
                  : `Kept as two people. ${APPBRAND.name} will not ask again`
              );
            }
            Q.dup.pick = {};
            Q.dup.i = Math.min(Q.dup.i, Math.max(0, dupLeft(K).length - 1));
          } else if (d.ppDupof != null) {
            const L = dupLeft(K);
            Q.dup.i = Math.max(0, L.indexOf(K.P[+d.ppDupof]));
            Q.sheet = "dup";
          } else if (d.ppRestore) {
            reask();
            if (d.ppRestore === "all") {
              const n = Q.removed.size;
              Q.removed = new Map();
              K.toast(`${plural(n, "person", "people")} restored`);
            } else {
              Q.removed.delete(+d.ppRestore);
              K.toast(`${K.P[+d.ppRestore].short} restored, back in every need`);
            }
          } else if (t.hasAttribute("data-pp-rmok")) {
            const by = (K.H && K.H.member) || "you";
            Q.rm.forEach(i => Q.removed.set(i, { why: "Removed by you", by, at: "today", left: 30 }));
            reask();
            if (Q.rm.includes(Q.person ?? NaN)) {
              Q.person = null;
              Q.openKey = null;
            }
            K.toast(`${plural(Q.rm.length, "person", "people")} removed. Restore from Removed`);
            Q.rm = [];
            Q.sheet = null;
            T.state.tick = new Set();
          }
          again(K);
        });
        /* the form of "Add a person" keeps what is typed through each redraw; Enter adds */
        root.addEventListener("input", e => {
          const tg = e.target;
          if (tg instanceof HTMLInputElement && tg.dataset.ppF) Q.np[tg.dataset.ppF] = tg.value;
        });
        root.addEventListener("keydown", e => {
          if (e.key === "Enter" && e.target instanceof HTMLElement && e.target.dataset.ppF) {
            const b = root.querySelector("[data-pp-newok]");
            if (b instanceof HTMLElement) b.click();
          }
        });
        /* the width of the person beside the list: drag its left edge; kept in ui.people */
        root.addEventListener("mousedown", e => {
          const h = e.target instanceof Element ? e.target.closest("[data-pp-rz]") : null,
            pg = root.querySelector(".o01pp-page");
          if (!h || !h.parentElement || !(pg instanceof HTMLElement)) return;
          e.preventDefault();
          const x0 = e.clientX,
            w0 = h.parentElement.getBoundingClientRect().width;
          const mv = (/** @type {MouseEvent} */ ev) =>
            pg.style.setProperty("--ppw", Math.max(340, Math.min(640, Math.round(w0 + x0 - ev.clientX))) + "px");
          const up = (/** @type {MouseEvent} */ ev) => {
            document.removeEventListener("mousemove", mv);
            document.removeEventListener("mouseup", up);
            if (Q.last === "loaded") {
              MY().w = Math.max(340, Math.min(640, Math.round(w0 + x0 - ev.clientX)));
              Q.saved = "";
              keep(K);
            }
          };
          document.addEventListener("mousemove", mv);
          document.addEventListener("mouseup", up);
        });
        const nf = root.querySelector("[data-pp-f]");
        if (nf instanceof HTMLInputElement && Q.sheet === "new" && !nf.value) nf.focus();
      },
      esc(/** @type {App} */ K) {
        if (O01PCOPY && O01PCOPY.files && O01PCOPY.files.esc())
          return true; /* person-files r1: an open file viewer closes first */
        if (Q.sheet) {
          Q.sheet = null;
          again(K);
          return true;
        }
        if (T.esc1()) return true;
        if (Q.person != null || CP.cen) {
          Q.person = null;
          Q.openKey = null;
          CP.cen = null;
          again(K);
          return true;
        }
        return T.esc2();
      },
      key(k, e, /** @type {App} */ K) {
        if (Q.sheet) return;
        if ((Q.person != null || CP.cen) && (k === "j" || k === "k")) {
          const b = document.querySelector(`aside.o01pp-pn [data-pp-nav="${k === "j" ? 1 : -1}"]`);
          if (b instanceof HTMLElement) {
            b.click();
            return true;
          }
        }
        return T.key(k, e, K);
      }
    });
    O01PEOPLE = {
      T,
      Q,
      ms,
      msAll,
      rollNums,
      log: CP.log
    }; /* ms(K, person): the OPEN needs a person is in (open-rule); msAll(K, person): every need, a closed one too (a history); the Inbox profile reads ms so both screens agree */
    /* 6 Dec (client page, Candidates tab): another screen opens one person of the copy here; the page comes up with that person's panel beside the list.
     id = the copy's id of the person ("candidate:12", "resource:7"). Answers false when the copy is off or the id is not one of the copy. */
    O01PEOPLE.openPerson = id => {
      if (id && String(id).includes(":")) copyNow();
      if (!COPY || !id || !String(id).includes(":")) return false;
      PEND = String(id);
      APP.go("o01-people");
      return true;
    };
    /* review-fix-c (C6), additive: the same person panel for another screen's list (the client page's Candidates); rec = the copy's answer for id. The People page's own state is put back as it was. */
    O01PEOPLE.panelFor = (/** @type {App} */ K, id, rec) => {
      /** @type {[string | null, CopyRecord | null, string | undefined, string | undefined, boolean | undefined]} */
      const s = [CP.cen, CP.person, CP.pcF, CP.pcH, Q.pnNew];
      CP.cen = id;
      CP.person = rec || { loading: true, id };
      Q.pnNew = false;
      try {
        return panelCopy(K);
      } finally {
        [CP.cen, CP.person, CP.pcF, CP.pcH, Q.pnNew] = s;
      }
    };
    O01PEOPLE.placeFor = (/** @type {App} */ K, id, rec) => {
      const s = CP.person;
      CP.person = rec;
      try {
        const p = personOf(K, id);
        return p ? idx(K, p) : -1;
      } finally {
        CP.person = s;
      }
    }; /* the person's place for the full page (o01-person&p=), as the panel's own "Full profile" */
  })();
}
