/* Moonshine version: the dashboard of the team's pipeline, for a team lead (view o01-dash). Home is the dashboard of one person; this one is the team. His bar for a dashboard: white and clean, one screen of tiles, no big text.
   A click on a funnel step or a tile opens a panel BESIDE the tiles (the tiles get narrower), with a button that expands it to the whole area.
   Edit: every tile shows a small bar (move, size, remove); the library opens beside the tiles, the same way as a panel.
   REAL: the five needs of data.js and their counts (Last 30 days = the counts of data.js), the team and the owners of each need,
   the ten people of the first need, the weekly selections of data.js.
   SAMPLE: the counts of each need for this week, the week before, the selected people and the replies waiting per member,
   the closed needs, the CRM share of the needs other than the first, the dates of the replies. */
/** @import { App, Member, Need, Needs, Person, Screen } from "../../../src/screen-types.ts" */
/** @typedef {{ k: string, a: string | number }} Panel the panel beside the tiles: what it lists (k) and which one (a) */
/** @typedef {{ id: string, sz: string }} Tile a tile of the layout and its size */
/** @typedef {{ tiles: Tile[], per: string, split: string, team: string, client: string, member: number }} Mine what one person chose */
/** @typedef {{ by: { [user: string]: Mine } }} Doc */
/** @typedef {{ id: string, t: string, ic: string, d: string, sz: string[] }} LibTile a tile of the library */
/** @typedef {Extract<NonNullable<Need["added"]>[number], object>} Added */
/** @typedef {{ version: number, needCounts(K: App, n: Need): number[], replied(K: App, needs: Need[]): number, memberCounts(K: App, b: Member): number[], interviews(K: App, needs?: Need[]): number }} Fig the counts the other screens read */
import { AppStore } from "./store.js";
import { APPSERVICE, APPWORDS, plural } from "./words.js";
import { O01LOGO, O01ME, O01NEEDSHUT, O01X } from "./data.js";
import { O01FLOW } from "./flow.js";
import { O01NEED, O01NEEDPPL } from "./screen-need.js";
import { O01INBOX } from "./screen-inbox.js";
import { O01TEAM } from "./screen-team.js";
import { shared } from "./shared.js";
import { near, one, oneOf, must, qsa } from "./dom.js";

/** @type {Fig} */
export let O01FIG;
/** @type {boolean | undefined} */
export let __o01dsR;

/** What this file did when the page loaded: main.js calls it once, in the page's order. */
export function start() {
  (function () {
    const reg = (/** @type {string} */ id, /** @type {Omit<Screen, "states"> & { states?: string[][] }} */ def) => {
      shared.SCREENS = shared.SCREENS || {};
      shared.SCREENS[id] = { states: [["loaded", "Loaded"]], ...def };
    };
    const PHONE = window.matchMedia("(max-width:760px)");
    /* a top bar action of the phone (data-ds-px) clicks the header's button of the same name */
    document.addEventListener("click", e => {
      const b = near(e, ".top [data-ds-px]");
      if (!b) return;
      const t = one(document, `#view .o01ds-hd [data-s-${b.dataset.dsPx}]`);
      if (t) t.click();
    });
    /** @type {Needs | undefined} */
    let XX;
    const data = (/** @type {App} */ K) => {
      if (XX) return XX;
      if (!shared.O01) throw new Error("the needs document is not built yet");
      return (XX = shared.O01(K));
    };
    /* closed-everywhere r1 (K4) and open-rule: the Dashboard, Home and the client page ask the doorway of the data layer
     (data.js O01NEEDSHUT); no rule, outcome word or day format is kept here. */
    const SHUT = O01NEEDSHUT;
    const F = O01FLOW;
    /* the six stage names of the settings (ui/words.js) and their short forms; a person's step is kept as its number 0 to 5 */
    const AW = APPWORDS,
      /** @type {string[]} */
      STEPS = AW.stages,
      SHORT = STEPS.map((_, i) => AW.short(i));
    const SIC = ["search", "bookmark", "send", "reply", "video", "file-check-2"],
      STONE = ["mute", "ink", "sky", "warn", "good", "info"];
    /** @type {string[]} */
    const SCOL = [
      "#dfe5ec",
      "color-mix(in srgb, var(--chart) 25%, #fff)",
      "color-mix(in srgb, var(--chart) 50%, #fff)",
      "color-mix(in srgb, var(--chart) 75%, #fff)",
      "var(--chart)",
      "#141414"
    ];
    /** @type {("found" | "kept" | "contacted" | "replied" | "interview" | "submitted")[]} */
    const KEYS = ["found", "kept", "contacted", "replied", "interview", "submitted"];
    /* SAMPLE: this week per need (the first figure is the "week" of data.js), and the team's week before. */
    /** @type {{ [need: string]: number[] }} */
    const WEEK = {
      "Contract & Claim Manager": [2, 2, 2, 1, 1, 1],
      "Bid Manager": [4, 2, 2, 1, 0, 0],
      "Loyalty Program Manager": [5, 2, 2, 1, 0, 0],
      "Validation Engineer": [6, 1, 1, 0, 0, 0],
      "HSE Advisor": [2, 2, 1, 0, 0, 0]
    };
    const LAST = [14, 7, 6, 2, 1];
    /* SAMPLE per member, in the order of the team: people selected in the period, replies that wait for an answer. Interviews held: the team file. */
    const SEL = { d30: [9, 8, 4, 2, 6], week: [3, 2, 1, 1, 2] },
      WAIT = [1, 0, 1, 1, 0],
      WAITN = ["Contract & Claim Manager", "", "Loyalty Program Manager", "Validation Engineer", ""],
      WAITD = ["Yesterday", "", "2 December", "3 December", ""];
    /** @type {[string, string][]} */
    const PER = [
      ["week", "This week"],
      ["d30", "Last 30 days"],
      ["q", "This quarter"]
    ];
    /* v3: the figures are computed when the page draws. The first need counts its people in K.P by their status (a status moved on the
     page of the need moves the figures); every other need counts the saved figures of X.needs. What has no source yet carries the label "sample". */
    /** @type {App | null} */
    let KK = null;
    /* Real mode (REAL-MODE.md): X.real is true when the server reads the firm's CRM. Then no drawn figure and no "sample" mark is shown. */
    const RL = () => !!(O01X && O01X.real);
    const SMP = (/** @type {string} */ tip = "No source in the product yet: drawn figure") =>
      RL() ? "" : `<span class="o01ds-smp" data-tip="${tip}">sample</span>`;
    const upd = () => {
      const d = new Date();
      return String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0");
    };
    let UPD = upd();
    /* the layout and the filters a person chose: one document "ui.dash", one entry per signed-in person */
    const ST = AppStore,
      who = () => {
        const m = ST && ST.me && ST.me();
        return m && m.userId ? "u" + String(m.userId) : "anon";
      };
    /** @returns {Doc} */
    const doc = () => ST.get("ui.dash", { by: {} }, 1);
    /** @returns {Mine} */
    const mine = () => {
      const d = doc();
      d.by = d.by || {};
      return (
        d.by[who()] ||
        (d.by[who()] = {
          tiles: DEF.map(([id, sz]) => ({ id, sz })),
          per: "d30",
          split: "client",
          team: "",
          client: "",
          member: -1
        })
      );
    };
    const persist = () => {
      const m = mine();
      m.tiles = D.tiles.map(t => ({ id: t.id, sz: t.sz }));
      m.per = D.per;
      m.split = D.split;
      m.team = KK ? KK.T.name : m.team;
      m.client = D.client;
      m.member = D.member;
      ST.save("ui.dash");
    };

    /* the people of the first need and where each one stands (the same rule as the page of the need) */
    const sub = (/** @type {App} */ K) => K.P.find(p => K.stage(p) === "Interview");
    /* 4 Dec, P10: the page of the need saves a moved status on the person, p.o01st[<key of the need>] (key: n.id, else its place in X.needs),
     in the saved document "data". The dashboard reads that saved step first, so a status moved on the need page moves the figures. */
    const nk0 = () => {
      const X = O01X,
        n =
          X &&
          (X.needs.find((/** @type {Need} */ x) => x.i === 0) ||
            X.needs.find(
              Boolean
            )); /* empty-states r3: the first need that shows when place 0 holds a hidden sample need */
      const i = X && n ? X.needs.indexOf(n) : 0;
      return String(n && n.id != null ? n.id : i < 0 ? 0 : i);
    };
    const saved = (/** @type {Person} */ p) => {
      const o = p && p.o01st;
      if (!o || typeof o !== "object") return null;
      const v = o[nk0()];
      return v == null || isNaN(+v) ? null : Math.max(0, Math.min(5, +v));
    };
    const pst0 = (/** @type {App} */ K, /** @type {Person} */ p) => {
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
    const pst = (/** @type {App} */ K, /** @type {Person} */ p) => {
      const v = saved(p);
      return v != null ? v : pst0(K, p);
    };
    /* the key under which the Need page saves a status for need n (n.id, else its place in X.needs), and the step saved under it */
    const keyOf = (/** @type {Need} */ n) => {
      const X = O01X,
        i = X ? X.needs.indexOf(n) : -1;
      return String(n && n.id != null ? n.id : i < 0 ? 0 : i);
    };
    const savedK = (/** @type {Person} */ p, /** @type {string} */ k) => {
      const o = p && p.o01st;
      if (!o || typeof o !== "object") return null;
      const v = o[k];
      return v == null || isNaN(+v) ? null : Math.max(0, Math.min(5, +v));
    };
    /* real mode: the people of a need are its list n.people (places in K.P); each one's step is the step saved for that need, else its stage */
    const stg = (/** @type {App} */ K, /** @type {Person} */ p) => {
      const s = K.stage(p);
      return s === "Interview" ? 4 : s === AW.KEY.replied ? 3 : s === AW.KEY.contacted ? 2 : s === "Kept" ? 1 : 0;
    };
    /* lane need-people (M1): the people of a need and their steps come from the need page's one function (O01NEEDPPL, screen-need.js: by identity, the added
     people and the removals read, skipped people out), so the Dashboard, Home and Team say what the need's People tab lists */
    const NPPL = () => (O01NEEDPPL && typeof O01NEEDPPL.of === "function" ? O01NEEDPPL : null);
    const stepOf = (/** @type {App} */ K, /** @type {Need} */ n, /** @type {Person} */ p) => {
      const N = NPPL();
      if (N) return N.step(n, p);
      const v = savedK(p, keyOf(n));
      return v != null ? v : stg(K, p);
    };
    /** @returns {Person[]} */
    const peopleOf = (/** @type {App} */ K, /** @type {Need} */ n) => {
      const N = NPPL();
      if (N && n) return N.of(n).people.slice();
      return Array.isArray(n.people) && K && K.P ? K.P.filter(p => (n.people || []).includes(K.idx(p))) : [];
    };
    /* this week: the need's added people whose add falls in the last 7 days, step by step; with no dated add, the need's own figure of
     the week (people selected this week) at the step Selected */
    /** @param {NonNullable<Need["added"]>[number]} a @returns {a is Added} */
    const isAdded = a => !!a && typeof a === "object";
    const weekCnt = (/** @type {Need} */ n) => {
      const wk = Date.now() - 7 * 864e5,
        ad = Array.isArray(n.added) ? n.added.filter(isAdded) : [],
        dated = ad.filter(a => !isNaN(Date.parse(String(a.at))));
      if (!dated.length) {
        const w = Number(n.week) || 0;
        return [w, w, 0, 0, 0, 0];
      }
      const inW = dated.filter(a => Date.parse(String(a.at)) >= wk);
      return STEPS.map((_, i) => inW.filter(a => (Number(a.s) || 0) >= i).length);
    };
    const realCnt = (/** @type {Need} */ n, /** @type {string} */ per) => {
      if (per === "week") return weekCnt(n);
      const K1 = KK;
      if ((NPPL() || Array.isArray(n.people)) && K1) {
        const ppl = peopleOf(K1, n);
        return STEPS.map((_, i) => ppl.filter(p => stepOf(K1, n, p) >= i).length);
      }
      return KEYS.map(k => Number(n[k]) || 0);
    };

    /* ---- state of the screen ---- */
    /** @type {{ [size: string]: [number, number, string] }} */
    const SZ = {
      s: [4, 1, "Small"],
      w: [8, 1, "Wide"],
      m: [4, 2, "Tall"],
      l: [8, 2, "Large"],
      x: [12, 2, "Full width"]
    };
    /*
     With it in the library, the library offers 6 Add buttons on the standard layout (journeys/v3/drive-dash.mjs expected 5). false hides the tile. */
    const NEEDS_TILE = true;
    /** @type {LibTile[]} */
    const LIB = [
      { id: "funnel", t: "Team funnel", ic: "filter", d: "People of every need, step by step", sz: ["l", "x"] },
      {
        id: "states",
        t: "Needs by state",
        ic: "briefcase",
        d: "Open needs: searching, paused, closing",
        sz: ["s", "m"]
      },
      {
        id: "replies",
        t: "Replies waiting",
        ic: "reply",
        d: "People who answered and wait for the team",
        sz: ["s", "m"]
      },
      { id: "stage", t: "Where people stand", ic: "layers", d: "Each person at the step reached now", sz: ["s", "w"] },
      {
        id: "member",
        t: "Per member",
        ic: "users-round",
        d: "Needs, selections, replies and interviews of each member",
        sz: ["m", "l"]
      },
      { id: "client", t: "Per client", ic: "building-2", d: "Needs and people of each client", sz: ["m", "l"] },
      {
        id: "week",
        t: "This week against last week",
        ic: "calendar-range",
        d: "Five counts of this week and of the week before",
        sz: ["s", "w"]
      },
      { id: "rate", t: "Reply rate", ic: "percent", d: "Replies for each person contacted", sz: ["s", "m"] },
      {
        id: "src",
        t: "Sources",
        ic: "linkedin",
        d: `People found in ${APPSERVICE.search} and in the CRM`,
        sz: ["s", "m"]
      },
      {
        id: "close",
        t: "Closing soon",
        ic: "calendar-clock",
        d: "Needs by closing date, with the days left",
        sz: ["s", "m"]
      },
      {
        id: "weekly",
        t: `${AW.stage(1)} per week`,
        ic: "chart-column",
        d: "People selected each week, by source",
        sz: ["w", "m", "l"]
      },
      ...(NEEDS_TILE
        ? [
            {
              id: "needs",
              t: "Needs",
              ic: "briefcase",
              d: "Each open need: client, owners and its people at each step",
              sz: ["l", "x", "m"]
            }
          ]
        : [])
    ];
    /* To turn it on, set this to true. */
    const NEEDS_IN_DEFAULT = false; /* needs NEEDS_TILE true as well */
    /** @type {string[][]} */
    const DEF = [
      ["funnel", "l"],
      ["states", "s"],
      ["replies", "s"],
      ["stage", "s"],
      ["member", "m"],
      ["client", "m"],
      ["week", "s"],
      ...(NEEDS_TILE && NEEDS_IN_DEFAULT ? [["needs", "l"]] : [])
    ];
    const fresh = () => DEF.map(([id, sz]) => ({ id, sz }));
    /** @type {{ client: string, member: number, last: string, per: string, split: string, pn: Panel | null, full: boolean, edit: boolean, lib: boolean, tiles: Tile[], snap: Tile[] | null, anim: string, count: boolean, lq: string, fit: boolean, flash: string, closed?: number, vx?: Needs }} */
    const D = {
      client: "",
      member: -1,
      last: "",
      per: "d30",
      split: "client",
      pn: null,
      full: false,
      edit: false,
      lib: false,
      tiles: fresh(),
      snap: null,
      anim: "",
      count: true,
      lq: "",
      fit: true,
      flash: ""
    };
    const lib = (/** @type {string} */ id) => LIB.find(x => x.id === id);
    const libOf = (/** @type {string} */ id) => {
      const L = lib(id);
      if (!L) throw new Error(`Unknown tile ${id}`);
      return L;
    };

    /* ---- figures ---- */
    const live = (/** @type {Need} */ n) =>
      !RL() && n.i === 0 && KK && KK.P && KK.P.length; /* the first need: its people are K.P */
    /* a need other than the first: its saved counts, moved by each status the Need page saved for that need (the page lists K.P, or n.people when set) */
    const moved = (/** @type {Need} */ n) => {
      const c = KEYS.map(k => n[k] || 0);
      const K1 = KK;
      if (!K1 || !K1.P || !(Number(n.found) > 0)) return c;
      const k = keyOf(n),
        ppl = Array.isArray(n.people) ? K1.P.filter(p => (n.people || []).includes(K1.idx(p))) : K1.P;
      ppl.forEach(p => {
        const v = savedK(p, k);
        if (v == null) return;
        const b = pst0(K1, p);
        for (let i = 0; i < 6; i++) c[i] += (v >= i ? 1 : 0) - (b >= i ? 1 : 0);
      });
      return c.map(v => Math.max(0, v));
    };
    const cnt = (/** @type {Need} */ n, /** @type {string} */ per) => {
      const K1 = KK;
      return RL()
        ? realCnt(n, per)
        : per === "week"
          ? [Number(n.week) || 0, ...(WEEK[n.need] || [0, 0, 0, 0, 0, 0]).slice(1)]
          : live(n) && K1
            ? STEPS.map((_, i) => K1.P.filter(p => pst(K1, p) >= i).length)
            : moved(n);
    };
    const tot = (/** @type {Needs} */ X, /** @type {string} */ per) =>
      STEPS.map((_, i) => X.needs.reduce((a, n) => a + cnt(n, per)[i], 0));
    const exc = (/** @type {number[]} */ c) => c.map((v, i) => Math.max(0, v - (c[i + 1] || 0)));
    const per = () => (D.per === "q" ? "d30" : D.per);
    const perL = () => {
      const pe = PER.find(p => p[0] === D.per);
      if (!pe) throw new Error(`Unknown period ${D.per}`);
      return pe[1];
    };
    /* real mode: the members of the team document "x.team" (the Team screen's, read when that screen loaded), each { n, i }; the
     signed-in person is the one of the same name. With no such member: the kit's team (the signed-in person alone) */
    /** @returns {Member[]} */
    const team = (/** @type {App} */ K) => {
      if (!RL() || !AppStore || typeof AppStore.get !== "function") return K.T.members;
      /** @type {{ members?: { n?: string, i?: string, active?: boolean }[] } | null | undefined} */
      let d = null;
      try {
        d = AppStore.get("x.team");
      } catch (e) {
        d = null;
      }
      const ms = d && Array.isArray(d.members) ? d.members.filter(m => m && m.n && m.active !== false) : [];
      if (!ms.length) return K.T.members;
      const me = O01ME,
        ini = (/** @type {string | undefined} */ s) =>
          String(s || "")
            .split(/\s+/)
            .filter(Boolean)
            .map(w => w[0])
            .join("")
            .slice(0, 2)
            .toUpperCase() || "?";
      return ms.map(m => ({
        n: String(m.n),
        i: m.i || ini(m.n),
        me: !!(me && me.name === m.n),
        ind: [],
        rev: 0,
        rep: 0,
        int: 0
      }));
    };
    const isOwn = (/** @type {Need} */ n, /** @type {Member | null} */ b) =>
      !!b && (n.own || []).some(o => o === b || (o && o.n === b.n));
    const owned = (/** @type {Needs} */ X, /** @type {Member | null} */ b) => X.needs.filter(n => isOwn(n, b));
    const PAL = ["var(--chart)", "#4b5563", "#7cc4ea", "#aab2bd"];
    const clients = (/** @type {Needs} */ X) => {
      /** @type {Map<string, { name: string, n0: Need, col: string, needs: Need[] }>} */
      const m = new Map();
      X.needs.forEach(n => {
        let g = m.get(n.client);
        if (!g) {
          g = { name: n.client, n0: n, col: n.col || PAL[m.size % 4], needs: [] };
          m.set(n.client, g);
        }
        g.needs.push(n);
      });
      return [...m.values()];
    };
    function crmOf(/** @type {App} */ K, /** @type {Needs} */ X, /** @type {Need} */ n, /** @type {number[]} */ c) {
      /* people from CRM at each step: the first need counts its people, the others take a fifth (SAMPLE) */
      if (
        RL() &&
        per() === "week" &&
        Array.isArray(n.added) &&
        n.added.filter(isAdded).some(a => !isNaN(Date.parse(String(a.at))))
      ) {
        /* this week: the dated adds of the last 7 days whose person came from the CRM */
        const wk = Date.now() - 7 * 864e5,
          inW = n.added.filter(isAdded).filter(a => Date.parse(String(a.at)) >= wk),
          crmP = (/** @type {Added} */ a) => {
            const p = K.P.find(q => q && (q.id === a.id || "id:" + q.id === a.id));
            return !!(p && p.src === "crm");
          };
        return STEPS.map((_, i) => Math.min(c[i], inW.filter(a => crmP(a) && (Number(a.s) || 0) >= i).length));
      }
      if (RL()) {
        const ppl = peopleOf(K, n).filter(p => p.src === "crm");
        return STEPS.map((_, i) =>
          Math.min(c[i], ppl.filter(p => (per() === "week" ? i === 0 : stepOf(K, n, p) >= i)).length)
        );
      } /* real: the people of the need with src "crm" */
      if (n.i === 0 && per() === "d30") {
        const top = [...K.P].sort((a, b) => (b.score ?? 0) - (a.score ?? 0)),
          bo = (/** @type {Person} */ p) => top.indexOf(p) % 3 === 1;
        return STEPS.map((_, i) => K.P.filter(p => bo(p) && pst(K, p) >= i).length);
      }
      return c.map(v => Math.round(v * 0.2));
    }
    const reached = (/** @type {App} */ K, /** @type {number} */ i) =>
      [...K.P].filter(p => pst(K, p) >= i).sort((a, b) => (b.score ?? 0) - (a.score ?? 0));
    const at = (/** @type {App} */ K, /** @type {number} */ j) =>
      [...K.P].filter(p => pst(K, p) === j).sort((a, b) => (b.score ?? 0) - (a.score ?? 0));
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
    /* a closing date typed in Moonshine ("20 December" or 2026-12-20); days from today in real mode, from the drawn day in sample mode */
    const daysLeft = (/** @type {string | undefined} */ s) => {
      const t = new Date(),
        ref = RL() ? new Date(t.getFullYear(), t.getMonth(), t.getDate()) : new Date(2026, 11, 4);
      /** @type {Date | null} */
      let d = null;
      const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(s || ""),
        m = /^(\d+) (\w+)/.exec(s || "");
      if (iso) d = new Date(+iso[1], +iso[2] - 1, +iso[3]);
      else if (m && MONS.indexOf(m[2]) > -1) {
        const mo = MONS.indexOf(m[2]);
        d = new Date(ref.getFullYear() + (mo < ref.getMonth() ? 1 : 0), mo, +m[1]);
      }
      return d ? Math.round((d.getTime() - ref.getTime()) / 864e5) : null;
    };
    const pct = (/** @type {number} */ a, /** @type {number} */ b) => (b ? Math.round((a / b) * 100) : 0);
    /* closed-everywhere r1 (K1): the closed figure is the count of the stored closed needs in both modes (a recruiter closes a need since 7 Dec, so
     sample mode keeps its closed needs too); the drawn 4 of sample mode is gone */
    const closedN = () => D.closed || 0;
    const waits = (/** @type {App} */ K, /** @type {Needs} */ X) =>
      WAIT.map((v, i) => {
        const n = X.needs.find(y => y.need === WAITN[i]);
        return n && live(n) ? at(K, 3).length : n ? v : 0;
      });
    /*
     No weekly history exists, so Replied and Interview are the step counts of the needs, each need once,
     the same counts Team prints per member (memberC: the needs a member owns, matched by name). "You" is the name the sidebar shows (K.H.member). */
    const ivs = (/** @type {App} */ K) => team(K).filter(b => D.member < 0 || team(K)[D.member] === b);
    const memberC = (/** @type {Needs} */ X, /** @type {Member} */ b) =>
      owned(X, b).reduce((a, n) => cnt(n, "d30").map((v, i) => a[i] + v), [0, 0, 0, 0, 0, 0]);
    const wk = (/** @type {App} */ K, /** @type {Needs} */ X) => {
      const w = tot(X, "week"),
        c = tot(X, "d30");
      w[3] = c[3];
      w[4] = c[4];
      return w;
    };
    const ini = (/** @type {string} */ n) =>
      String(n || "")
        .split(/\s+/)
        .filter(Boolean)
        .map(w => w[0])
        .join("")
        .slice(0, 2)
        .toUpperCase();
    const youB = (/** @type {App} */ K, /** @type {Member} */ b) => {
      if (!b || !b.me) return b;
      const n = youN(K, b);
      return n && n !== b.n ? { ...b, n, i: ini(n) } : b;
    };
    const BF = (/** @type {App} */ K, /** @type {Member[] | undefined} */ list, /** @type {number} */ sz) =>
      K.bfaces(
        (list || []).map(b => youB(K, b)),
        sz
      );
    const youN = (/** @type {App} */ K, /** @type {Member} */ b) => {
      if (!b || !b.me) return b ? b.n : "";
      const m = O01TEAM && typeof O01TEAM.me === "function" ? O01TEAM.me() : null;
      return (m && m.n) || (K.H && K.H.member) || b.n;
    };
    O01FIG = {
      version: 1,
      needCounts: (/** @type {App} */ K, /** @type {Need} */ n) => {
        KK = KK || K;
        return cnt(n, "d30");
      },
      replied: (/** @type {App} */ K, /** @type {Need[]} */ needs) => {
        KK = KK || K;
        return (needs || []).reduce((a, n) => a + cnt(n, "d30")[3], 0);
      },
      memberCounts: (/** @type {App} */ K, /** @type {Member} */ b) => {
        KK = KK || K;
        return memberC(O01X, b);
      },
      interviews: (/** @type {App} */ K, /** @type {Need[] | undefined} */ needs) => {
        KK = KK || K;
        return (needs || O01X.needs).reduce(
          (/** @type {number} */ a, /** @type {Need} */ n) => a + cnt(n, "d30")[4],
          0
        );
      }
    };
    const inboxN = (/** @type {App} */ K) =>
      O01INBOX && typeof O01INBOX.waiting === "function"
        ? (() => {
            try {
              const v = O01INBOX.waiting(K);
              return Number.isFinite(+v) ? +v : null;
            } catch (e) {
              return null;
            }
          })()
        : null;
    const selOf = (/** @type {Needs} */ X, /** @type {Member} */ b, /** @type {string} */ p) =>
      owned(X, b).reduce((a, n) => a + cnt(n, p)[1], 0);

    /* ---- small parts ---- */
    const N = (/** @type {string | number} */ v, /** @type {string} */ cls = "") =>
      `<b class="num ${cls}" data-ds-n="${v}">${v}</b>`;
    const LG = (/** @type {App} */ K, /** @type {Need} */ n, /** @type {string} */ s) => O01LOGO(K, n, s);
    const mini = (/** @type {Need} */ n, /** @type {number[]} */ c) =>
      `<div class="o01mf"><div class="o01mfl">${SHORT.map((s, i) => `<span><small>${s}</small><b class="num ${c[i] ? "" : "z"}">${c[i]}</b></span>`).join("")}</div>${F.svg([{ col: n.state === "paused" ? "#aab2bd" : "var(--chart)", v: c }], { h: 30, min: 4, pad: 0.09, solid: true, cls: "mini", align: "left" })}</div>`;
    const status = (/** @type {App} */ K, /** @type {Need} */ n) =>
      n.state === "paused"
        ? K.pill("Paused", "mute", "pause")
        : O01NEED && typeof O01NEED.running === "function" && O01NEED.running(n)
          ? `<span class="pill t-good"><i class="live"></i>Searching</span>`
          : K.pill("Open", "good", "briefcase");
    const delta = (/** @type {number} */ a, /** @type {number} */ b) => {
      const d = a - b;
      return `<em class="o01ds-dl ${d > 0 ? "up" : d < 0 ? "dn" : ""}" data-tip="${a} against ${b} the week before">${d > 0 ? "+" + d : d < 0 ? "−" + -d : "same"}</em>`;
    };
    const act = (
      /** @type {string} */ k,
      /** @type {string | number} */ a,
      /** @type {string} */ inner,
      /** @type {string} */ cls = "",
      /** @type {string} */ tip = ""
    ) =>
      `<a class="${cls} ${D.pn && D.pn.k === k && String(D.pn.a) === String(a) ? "on" : ""}" data-s-k="${k}" data-s-a="${a}"${tip ? ` data-tip="${tip}"` : ""}>${inner}</a>`;

    /* ---- the tiles ---- */
    /** @type {{ [tile: string]: (K: App, X: Needs, sz: string) => string }} */
    const T = {};
    T.funnel = (/** @type {App} */ K, /** @type {Needs} */ X, sz) => {
      const p = per(),
        c = tot(X, p),
        cl = clients(X);
      let /** @type {{ col: string, v: number[] }[]} */ layers, /** @type {string} */ leg;
      if (D.split === "client") {
        layers = cl.map(x => ({ col: x.col, v: STEPS.map((_, i) => x.needs.reduce((a, n) => a + cnt(n, p)[i], 0)) }));
        leg = cl
          .map(
            (x, j) =>
              `<span><i style="background:${F.paint(x.col)}"></i><em class="nm" data-tip="${K.esc(x.name)}">${K.esc(x.name)}</em><b class="num">${layers[j].v[0]}</b></span>`
          )
          .join("");
      } else {
        const bo = STEPS.map((_, i) => X.needs.reduce((a, n) => a + crmOf(K, X, n, cnt(n, p))[i], 0));
        layers = [
          { col: "var(--chart)", v: c.map((v, i) => v - bo[i]) },
          { col: "#374151", v: bo }
        ];
        leg = `<span><i style="background:var(--chart)"></i><em class="nm" data-tip="${APPSERVICE.searchHead}">${APPSERVICE.searchHead}</em><b class="num">${layers[0].v[0]}</b></span><span><i style="background:#374151"></i><em class="nm" data-tip="CRM">CRM</em><b class="num">${bo[0]}</b></span>`;
      }
      return `<div class="mh"><h3>Team funnel</h3><span class="muted o01ds-hm">${plural(X.count(X.needs), "need")} · ${perL().toLowerCase()}</span><span class="sp"></span><span class="o01leg o01ds-leg">${leg}</span>
        <div class="o01seg o01ds-sp" data-tip="Split the ribbon">${[
          ["client", "Client"],
          ["source", "Source"]
        ]
          .map(([id, l]) => `<button class="${D.split === id ? "on" : ""}" data-s-split="${id}">${l}</button>`)
          .join("")}</div></div>
      <div class="o01flow o01ds-fl">${F.svg(layers, { h: 150, glow: true })}<div class="o01fcs">${STEPS.map((l, i) => F.col(K, sz === "x" ? l : SHORT[i], SIC[i], c[i], i ? c[i - 1] : 0, `data-s-k="step" data-s-a="${i}" style="--w:${c[0] ? Math.min(1, c[i] / c[0]).toFixed(3) : 0}"`, !!(D.pn && D.pn.k === "step" && D.pn.a === i))).join("")}</div></div>
      <div class="o01ft o01ds-hint">${K.ic("info")}Click a step to see its people</div>`;
    };
    T.states = (/** @type {App} */ K, /** @type {Needs} */ X, sz) => {
      const run = X.needs.filter(n => n.state !== "paused"),
        pau = X.needs.filter(n => n.state === "paused"),
        soon = X.needs.filter(n => {
          const d = daysLeft(n.closes);
          return d != null && d <= 10;
        });
      /** @type {[string, string, number, string][]} */
      const seg = [
        ["run", "Open", run.length, "var(--chart)"],
        ["paused", "Paused", pau.length, "#c3c9d1"]
      ];
      return `<div class="mh"><h3>Needs by state</h3><span class="sp"></span>${act("state", "closed", `${K.ic("archive")}<b class="num">${closedN()}</b> closed`, "o01ds-cl", "Closed needs of the team, not counted in the open needs")}</div>
      <div class="o01ds-b o01ds-st"><div class="o01ds-big">${act("state", "all", `${N(X.count(X.needs))}<small>open</small>`, "o01ds-bg")}
          <div class="o01ds-sb">${seg.map(([id, l, v, col]) => (v ? `<a data-s-k="state" data-s-a="${id}" style="flex:${v};background:${col}" data-tip="${v} ${l.toLowerCase()}"></a>` : "")).join("")}</div></div>
        <div class="o01ds-sl">${seg.map(([id, l, v, col]) => act("state", id, `<i style="background:${col}"></i>${l}<b class="num">${v}</b>`)).join("")}
          <span class="o01ds-ofg"><span class="o01ds-of">of these</span>${act("state", "soon", `${K.ic("calendar-clock")}${soon.length ? `Closes in ${daysLeft(soon[0].closes) || 0} days` : "Closes within 10 days"}<b class="num">${soon.length}</b>`, "warn")}</span></div>
        ${sz === "m" ? `<div class="o01ds-ls">${X.needs.map(n => `<a class="o01ds-lr" data-s-k="state" data-s-a="${n.state === "paused" ? "paused" : "run"}">${LG(K, n, "xs")}<span class="e">${K.esc(n.need)}</span>${status(K, n)}</a>`).join("")}</div>` : ""}</div>`;
    };
    T.replies = (/** @type {App} */ K, X, sz) => {
      const IB = inboxN(K);
      const WT = waits(K, X),
        w = IB != null ? IB : WT.reduce((a, b) => a + b, 0),
        rp = at(K, 3),
        bs = team(K).filter((b, i) => WT[i]);
      return `<div class="mh"><h3>Replies waiting</h3><span class="sp"></span>${SMP("The first need counts its people at Replied now; the other needs and the age of the replies are drawn until the inbox is read")}${RL() ? "" : `<span class="pill t-warn">${K.ic("clock")}Oldest 2 days</span>`}</div>
      ${act(
        "replies",
        "all",
        `<span class="o01ds-big">${N(w)}<small>people wait for an answer</small></span>
        ${
          w
            ? `<span class="o01ds-rf">${rp
                .slice(0, 1)
                .map(p => K.av(p, 26))
                .join(
                  ""
                )}<span class="o01ds-rm num">+${Math.max(0, w - Math.min(1, rp.length))}</span><span class="o01ds-by">to answer by</span>${BF(K, bs, 22)}</span>`
            : ""
        }
        ${
          sz === "m"
            ? `<span class="o01ds-ls">${team(K)
                .map((b, i) =>
                  WT[i]
                    ? `<span class="o01ds-lr">${BF(K, [b], 20)}<span class="e">${K.esc(WAITN[i])}</span><em class="muted">${WAITD[i]}</em></span>`
                    : ""
                )
                .join("")}</span>`
            : ""
        }`,
        "o01ds-b o01ds-rp"
      )}
      <div class="o01ds-rl"><a class="lnk" data-go="o01-inbox">Open the inbox${K.ic("arrow-right")}</a></div>`;
    };
    T.stage = (/** @type {App} */ K, X, sz) => {
      const c = tot(X, per()),
        e = exc(c),
        all = e.reduce((a, b) => a + b, 0);
      return `<div class="mh"><h3>Where people stand</h3><span class="muted o01ds-hm">${N(all)} people</span><span class="sp"></span><span class="muted o01ds-now" data-tip="Each person counted once, at the step reached now; the funnel counts everyone who reached a step"><span class="o01ds-nw">at their step </span>now<span class="o01ds-np"> · ${perL().toLowerCase()}</span></span></div>
      <div class="o01ds-b o01ds-sg"><div class="o01ds-stb">${e.map((v, i) => (v ? `<a data-s-k="stage" data-s-a="${i}" class="${D.pn && D.pn.k === "stage" && D.pn.a === i ? "on" : ""}" style="flex:${v};background:${SCOL[i]}" data-tip="${v} at ${STEPS[i].toLowerCase()} now"></a>` : "")).join("")}</div>
        <div class="o01ds-stl">${e.map((v, i) => act("stage", i, `<span><i style="background:${SCOL[i]}"></i><b class="num">${v}</b></span><small>${SHORT[i]}</small>`, v ? "" : "z")).join("")}</div></div>`;
    };
    T.member = (/** @type {App} */ K, X, sz) => {
      const p = per(),
        bs = team(K),
        sel = bs.map(b => selOf(X, b, p)),
        mx = Math.max(1, ...sel),
        WT = waits(K, X);
      return `<div class="mh"><h3>Per member</h3><span class="cntb">${bs.length}</span><span class="sp"></span><span class="muted">${K.esc(K.T.name)} team</span></div>
      <div class="o01ds-b o01ds-mb ${sz}"><div class="o01ds-mr th"><span>Member</span><span class="r" data-tip="Open needs the member owns">Needs</span><span class="r" data-tip="People selected, ${perL().toLowerCase()}">${K.esc(AW.stage(1))}</span><span class="r o01ds-mw" data-tip="Replies that wait for the member's answer">Waiting</span><span data-tip="People at interview in the member's needs, against 5 each">Interviews</span>${sz === "l" ? "<span>Covers</span>" : ""}</div>
        ${bs.map((b, i) => `<a class="o01ds-mr ${D.pn && D.pn.k === "member" && D.pn.a === i ? "on" : ""}" data-s-k="member" data-s-a="${i}"><span class="who">${BF(K, [b], 26)}<b title="${K.esc(youN(K, b))}">${K.esc(youN(K, b))}${b.me ? `<small> you</small>` : ""}</b></span><span class="r num">${owned(X, b).length}</span><span class="r o01ds-sel">${sel[i] ? `<i style="width:${Math.round((sel[i] / mx) * 100)}%"></i>` : ""}<b class="num">${sel[i]}</b></span><span class="r num o01ds-mw ${WT[i] ? "w" : "z"}">${WT[i]}</span>${(iv => `<span class="o01ds-iv"><i>${[0, 1, 2, 3, 4].map(k => `<u class="${k < iv ? "on" : ""}"></u>`).join("")}</i><b class="num">${iv}<small>/5</small></b></span>`)(memberC(X, b)[4])}${sz === "l" ? `<span class="e muted">${(b.ind || []).map(K.esc).join(", ")}</span>` : ""}</a>`).join("")}</div>`;
    };
    T.client = (/** @type {App} */ K, X, sz) => {
      const p = per();
      return `<div class="mh"><h3>Per client</h3><span class="cntb">${clients(X).length}</span><span class="sp"></span><span class="muted">${perL().toLowerCase()}</span></div>
      <div class="o01ds-b o01ds-cb">${clients(X)
        .map((x, j) => {
          const c = STEPS.map((_, i) => x.needs.reduce((a, n) => a + cnt(n, p)[i], 0)),
            e = exc(c),
            teams = [...new Set(x.needs.map(n => n.clientTeam).filter(Boolean))];
          return `<a class="o01ds-cr ${D.pn && D.pn.k === "client" && D.pn.a === j ? "on" : ""}" data-s-k="client" data-s-a="${j}">${LG(K, x.n0, "sm")}<span class="t"><b title="${K.esc(x.name)}">${K.esc(x.name)}</b><small>${x.needs.length}&nbsp;need${x.needs.length > 1 ? "s" : ""}${teams.length ? ` · ${teams.length}&nbsp;team${teams.length > 1 ? "s" : ""}` : ""}</small></span>
          <span class="o01ds-cs"><span class="o01ds-stb sm">${e.map((v, i) => (v ? `<i style="flex:${v};background:${SCOL[i]}"></i>` : "")).join("")}</span><small><b class="num">${c[1]}</b> selected of <b class="num">${c[0]}</b></small></span>${sz === "l" ? `<span class="o01ds-ct">${teams.map(t => `<span class="chip sm">${K.esc(t)}</span>`).join("")}</span>` : ""}<span class="o01ds-cn" data-tip="People sent to the client">${K.ic("file-check-2")}<b class="num">${c[5]}</b> sent</span></a>`;
        })
        .join("")}</div>`;
    };
    T.week = (/** @type {App} */ K, X, sz) => {
      const w = wk(K, X);
      return `<div class="mh"><h3>This week</h3><span class="muted o01ds-hm">${RL() ? "" : "against last week"}</span><span class="sp"></span>${SMP("The week before is drawn: the product keeps no weekly history yet")}<span class="muted">${RL() ? "this week" : "1 to 4 December"}</span></div>
      <div class="o01ds-b o01ds-wk">${[0, 1, 2, 3, 4]
        .map(i => {
          const L0 = RL() ? 0 : LAST[i],
            mx = Math.max(w[i], L0, 1);
          return act(
            "week",
            i,
            `<small>${SHORT[i]}</small><span class="v">${N(w[i])}${RL() ? "" : delta(w[i], LAST[i])}</span><span class="o01ds-wb"><i style="width:${Math.round((w[i] / mx) * 100)}%"></i>${RL() ? "" : `<i class="l" style="width:${Math.round((LAST[i] / mx) * 100)}%"></i>`}</span>`
          );
        })
        .join("")}</div>`;
    };
    T.rate = (/** @type {App} */ K, X, sz) => {
      const c = tot(X, per()),
        r = pct(c[3], c[2]);
      return `<div class="mh"><h3>Reply rate</h3><span class="sp"></span><span class="muted">${perL().toLowerCase()}</span></div>
      ${act("step", 3, `<span class="ring o01ds-rg" style="--s:58px;--v:${r}"><b>${r}%</b></span><span class="o01ds-rt"><b class="num">${c[3]} of ${c[2]}</b><small>contacted people replied</small><em class="pill ${r >= 13 ? "t-good" : "t-bad"}">${r >= 13 ? "Above" : "Under"} the 13% floor</em></span>`, "o01ds-b o01ds-ra")}`;
    };
    T.src = (/** @type {App} */ K, /** @type {Needs} */ X, sz) => {
      const c = tot(X, per()),
        bo = X.needs.reduce((a, n) => a + crmOf(K, X, n, cnt(n, per()))[0], 0),
        li = c[0] - bo;
      /** @type {[string, string, number, string][]} */
      const rows = [
        ["LinkedIn", "linkedin", li, "#0078d7"],
        ["CRM", "database", bo, "#374151"]
      ];
      return `<div class="mh"><h3>Sources</h3><span class="sp"></span>${SMP("CRM share of the needs other than the first is drawn")}<span class="muted">people sourced</span></div>
      <div class="o01ds-b o01ds-so">${rows
        .map(
          ([l, i, v, col]) =>
            `<div class="o01ds-sr">${K.ic(i)}<span>${l === "CRM" ? "CRM" : APPSERVICE.searchHead}</span><i><u style="width:${pct(v, c[0])}%;background:${F.paint(col)}"></u></i><b class="num">${v}</b><em class="num">${pct(v, c[0])}%</em></div>`
        )
        .join("")}</div>`;
    };
    T.close = (/** @type {App} */ K, /** @type {Needs} */ X, sz) => {
      const ns = X.needs.filter(n => n.closes).sort((a, b) => (daysLeft(a.closes) ?? 0) - (daysLeft(b.closes) ?? 0));
      return `<div class="mh"><h3>Closing soon</h3><span class="cntb">${ns.length}</span></div>
      <div class="o01ds-b o01ds-ls">${ns
        .map(n => {
          const d = daysLeft(n.closes);
          return `<a class="o01ds-lr" data-s-k="state" data-s-a="soon">${LG(K, n, "xs")}<span class="e">${K.esc(n.need)}</span><em class="num ${(d ?? 0) <= 10 ? "w" : ""}">${d} days</em></a>`;
        })
        .join("")}</div>`;
    };
    /* one line per open need: client, title, owners and its counts at five steps, from the shared counts (cnt, O01FIG) */
    const openNeeds = (/** @type {Needs} */ X) => X.needs.filter(n => X.needOpen(n));
    T.needs = (/** @type {App} */ K, X, sz) => {
      const ns = openNeeds(X);
      return `<div class="mh"><h3>Needs</h3><span class="cntb">${ns.length}</span><span class="sp"></span><span class="muted">${perL().toLowerCase()}</span></div>
      <div class="o01ds-b o01ds-nd ${sz}"><div class="o01ds-ndr th"><span>Need</span>${sz === "m" ? "" : "<span>Owners</span>"}${SHORT.slice(
        0,
        sz === "m" ? 3 : 5
      )
        .map(l => `<span class="r">${l}</span>`)
        .join("")}</div>
        ${ns
          .map((n, j) => {
            const c = cnt(n, per());
            return `<a class="o01ds-ndr ${D.pn && D.pn.k === "need" && D.pn.a === j ? "on" : ""}" data-s-k="need" data-s-a="${j}">${LG(K, n, "xs")}<span class="t"><b>${K.esc(n.need)}</b><small>${K.esc(n.client)}</small></span>${sz === "m" ? "" : `<span class="o01ds-ndo">${BF(K, n.own || [], 20)}</span>`}${c
              .slice(0, sz === "m" ? 3 : 5)
              .map(v => `<span class="r o01ds-ndc"><b class="num ${v ? "" : "z"}">${v}</b></span>`)
              .join("")}</a>`;
          })
          .join("")}</div>`;
    };
    T.weekly = (/** @type {App} */ K, X, sz) => {
      const w = X.weeks,
        t = w.linkedin.map((v, i) => v + w.app[i]),
        mx = Math.max(...t);
      if (!(mx > 0))
        return `<div class="mh"><h3>${K.esc(AW.stage(1))} per week</h3></div>${EMPTY(K, "chart-column", "No one selected yet. People you select in a need show here each week.")}`;
      return `<div class="mh"><h3>${K.esc(AW.stage(1))} per week</h3><span class="sp"></span><span class="o01leg"><span><i style="background:var(--chart)"></i>${APPSERVICE.searchHead}</span><span><i style="background:#141414"></i>CRM</span></span></div>
      <div class="o01ds-b o01ds-wc">${t.map((v, i) => `<span class="o01ds-wcb" data-tip="Week of ${w.labels[i]}: ${w.linkedin[i]} from ${APPSERVICE.search}, ${w.app[i]} from the CRM"><span class="c" style="height:${Math.round((v / mx) * 100)}%"><i class="b" style="flex:${w.app[i]}"></i><i class="a" style="flex:${w.linkedin[i]}"></i></span><small>${w.labels[i]}</small></span>`).join("")}</div>`;
    };

    /* ---- the panel beside the tiles: the people or the needs behind a number ---- */
    const dnc = (/** @type {Person} */ p) => {
      const X = O01X;
      return !!(X && typeof X.canContact === "function" && X.canContact(p) === false);
    };
    /**
     * @param {App} K
     * @param {Person} p
     * @param {string} [extra]
     * @param {number | null} [st]
     */
    const prow = (K, p, extra = "", st = null) =>
      `<div class="o01ds-pr" data-peek="${K.idx(p)}">${K.av(p, 30)}<span class="t"><b>${K.esc(p.short || p.name || "")}</b><small>${K.esc(p.current || "")}</small></span><span class="o01ds-x e">${K.esc(K.city(p) || "")}</span>${extra}${dnc(p) ? `<span class="pill t-bad">${K.ic("ban")}Do not contact</span>` : ""}${(s => `<span class="pill t-${STONE[s]}">${K.ic(SIC[s])}${STEPS[s]}</span>`)(st != null ? st : pst(K, p))}${K.ring(p, 28)}<button class="btn icon sm o01ds-po" data-s-person="${K.idx(p)}" data-tip="Open the profile page">${K.ic("arrow-up-right")}</button></div>`;
    /**
     * @param {App} K
     * @param {Need} n
     * @param {number | undefined} v
     * @param {string} lbl
     * @param {string} [body]
     * @param {string} [extra]
     */
    const nrow = (K, n, v, lbl, body = "", extra = "") =>
      `<div class="o01ds-nb"><div class="o01ds-nh" data-go="o01-need" data-s-open="${O01X ? O01X.needs.indexOf(n) : n.i}" data-tip="Open this need">${LG(K, n, "sm")}<span class="t"><b>${K.esc(n.need)}</b><small>${K.esc(n.client)}${n.clientTeam ? ` · ${K.esc(n.clientTeam)}` : ""}</small></span>${extra}${BF(K, n.own, 20)}<span class="o01ds-nv"><b class="num">${v}</b><small>${lbl}</small></span>${K.ic("chevron-right", "go")}</div>${body}</div>`;
    const split = (/** @type {App} */ K, /** @type {Needs} */ X, /** @type {number[]} */ vs) => {
      const all = vs.reduce((a, b) => a + b, 0);
      return all
        ? `<div class="o01ds-ps">${X.needs.map((n, i) => (vs[i] ? `<i style="flex:${vs[i]};background:${F.paint(n.col || PAL[i % 4])}" data-tip="${K.esc(n.need)}: ${vs[i]}"></i>` : "")).join("")}</div>`
        : "";
    };
    function panel(/** @type {App} */ K, /** @type {Needs} */ X) {
      if (!D.pn) throw new Error("No panel is open");
      const p = per(),
        k = D.pn.k,
        a = D.pn.a,
        needs = X.needs;
      let ic = "filter",
        title = "",
        n = 0,
        subl = "",
        body = "";
      if (k === "step" || k === "stage") {
        const i = +a,
          vs = needs.map(x => (k === "step" ? cnt(x, p)[i] : exc(cnt(x, p))[i]));
        n = vs.reduce((x, y) => x + y, 0);
        ic = SIC[i];
        title = k === "step" ? `${STEPS[i]}` : `At ${STEPS[i].toLowerCase()} now`;
        subl = `${perL()} · ${k === "step" ? `reached this step or further` : "reached this step, not the next"}`;
        body =
          split(K, X, vs) +
          `<div class="o01ds-pls">${needs
            .map((x, j) => {
              if (!vs[j]) return "";
              const ppl = RL()
                ? peopleOf(K, x)
                    .filter(q => (k === "step" ? stepOf(K, x, q) >= i : stepOf(K, x, q) === i))
                    .sort((u, v) => (v.score || 0) - (u.score || 0))
                : x.i === 0
                  ? (k === "step" ? reached(K, i) : at(K, i)).slice(0, vs[j])
                  : [];
              return nrow(
                K,
                x,
                vs[j],
                vs[j] > 1 ? "people" : "person",
                ppl.length
                  ? `<div class="o01ds-pp">${ppl.map(q => prow(K, q, "", RL() ? stepOf(K, x, q) : null)).join("")}</div>`
                  : ""
              );
            })
            .join("")}
        ${needs.filter((x, j) => !vs[j]).length ? `<div class="o01ds-pz">${K.ic("circle-minus")}${needs.filter((x, j) => !vs[j]).length} needs have nobody at this step</div>` : ""}</div>`;
      } else if (k === "state") {
        const pick =
          a === "run"
            ? needs.filter(x => x.state !== "paused")
            : a === "paused"
              ? needs.filter(x => x.state === "paused")
              : a === "soon"
                ? needs.filter(x => {
                    const d = daysLeft(x.closes);
                    return d != null && d <= 10;
                  })
                : a === "closed"
                  ? []
                  : needs;
        ic = a === "paused" ? "pause" : a === "soon" ? "calendar-clock" : a === "closed" ? "archive" : "briefcase";
        /** @type {{ [a: string]: string }} */
        const titles = {
          run: "Open",
          paused: "Paused",
          soon: "Closing within 10 days",
          closed: "Closed this quarter",
          all: "Open needs"
        };
        title = titles[a];
        n = a === "closed" ? closedN() : pick.length;
        subl = "Needs of the " + K.T.name + " team, now";
        body =
          a === "closed"
            ? `<div class="o01ds-pz big">${K.ic("archive")}<span><b>${closedN()} closed need${closedN() === 1 ? "" : "s"}</b><small>They are listed under Needs, Closed</small></span><a class="btn sm" data-go="o01-needs">Open Needs${K.ic("arrow-right")}</a></div>`
            : `<div class="o01ds-pls">${pick
                .map(x => {
                  const d = daysLeft(x.closes);
                  return nrow(
                    K,
                    x,
                    x.found,
                    "sourced",
                    `<div class="o01ds-nf">${mini(x, cnt(x, p))}<span class="o01ds-nm">${status(K, x)}<span class="${d != null && d <= 10 ? "w" : ""}">${K.ic("calendar")}${x.closes ? `${K.esc(x.closes)} · ${d} days left` : "No closing date"}</span><span>${K.ic("clock")}Last run ${K.esc(x.last_run)}</span></span></div>`
                  );
                })
                .join("")}</div>`;
      } else if (k === "replies") {
        const WT = waits(K, X),
          IBn = inboxN(K),
          own = WT.reduce((x, y) => x + y, 0);
        ic = "reply";
        title = "Replies waiting";
        n = IBn != null ? IBn : own;
        subl =
          IBn != null
            ? "Conversations of the Inbox that wait for an answer"
            : "People who answered and wait for the team";
        body = `<div class="o01ds-pls">${team(K)
          .map((b, i) => {
            if (!WT[i]) return "";
            const x = needs.find(y => y.need === WAITN[i]);
            if (!x) return "";
            const ppl = x.i === 0 ? at(K, 3).slice(0, WT[i]) : [];
            return nrow(
              K,
              x,
              WT[i],
              "waiting",
              ppl.length
                ? `<div class="o01ds-pp">${ppl.map(q => prow(K, q, `<span class="o01ds-x muted">${WAITD[i]}</span>`)).join("")}</div>`
                : `<div class="o01ds-pz">${K.ic("linkedin")}${K.esc(AW.stage(3))} in ${APPSERVICE.search} ${WAITD[i]}, ${K.esc(b.n)} answers</div>`
            );
          })
          .join(
            ""
          )}${IBn != null && IBn !== own ? `<div class="o01ds-pz">${K.ic("inbox")}<a class="lnk" data-go="o01-inbox">All ${IBn} conversations that wait are in the Inbox${K.ic("arrow-right")}</a></div>` : ""}</div>`;
      } else if (k === "member") {
        const b = team(K)[+a],
          mine = owned(X, b);
        ic = "";
        title = youN(K, b) + (b.me ? " (you)" : "");
        n = selOf(X, b, per()); /* the head counts the member's selected people of the period, as the tile beside it */
        subl = AW.role("recruiter") + " · " + (b.ind || []).join(", ");
        const WT = waits(K, X),
          wn = needs.find(y => y.need === WAITN[+a]);
        body = `<div class="o01ds-pk">${[
          [selOf(X, b, p), "selected", perL().toLowerCase()],
          [WT[+a], "replies waiting", "now"],
          [memberC(X, b)[4] + "/5", "at interview", "of the needs"]
        ]
          .map(([v, l, s]) => `<span><b class="num">${v}</b><small>${l}</small><em>${s}</em></span>`)
          .join("")}</div>
        <div class="o01lab">Needs<span class="cntb">${mine.length}</span></div><div class="o01ds-pls">${mine.map(x => nrow(K, x, cnt(x, p)[1], "selected", `<div class="o01ds-nf">${mini(x, cnt(x, p))}</div>`)).join("")}</div>
        ${
          WT[+a] && wn
            ? `<div class="o01lab">Waiting for ${K.esc(b.me ? "your" : "the member's")} answer</div>${(x =>
                x.i === 0
                  ? `<div class="o01ds-pp solo">${at(K, 3)
                      .slice(0, 1)
                      .map(q => prow(K, q))
                      .join("")}</div>`
                  : `<div class="o01ds-pz">${K.ic("reply")}1 person on ${K.esc(x.need)}, ${WAITD[+a]}</div>`)(wn)}`
            : ""
        }`;
      } else if (k === "client") {
        const x = clients(X)[+a],
          teams = [...new Set(x.needs.map(y => y.clientTeam).filter(Boolean))];
        ic = "";
        title = x.name;
        n = x.needs.length;
        subl =
          [x.n0.domain, teams.length ? `${teams.length} client team${teams.length > 1 ? "s" : ""}` : ""]
            .filter(Boolean)
            .join(" · ") || `${x.needs.length} need${x.needs.length > 1 ? "s" : ""}`;
        const c = STEPS.map((_, i) => x.needs.reduce((s, y) => s + cnt(y, p)[i], 0));
        body = `<div class="o01ds-pk">${[
          [c[0], "sourced"],
          [c[1], "selected"],
          [c[3], "replied"],
          [c[5], "sent to the client"]
        ]
          .map(([v, l]) => `<span><b class="num">${v}</b><small>${l}</small><em>${perL().toLowerCase()}</em></span>`)
          .join("")}</div>
        <div class="o01lab">Client teams<span class="cntb">${teams.length}</span></div><div class="o01sg">${teams.map(t => `<span class="chip">${K.ic("users-round")}${K.esc(t)}</span>`).join("")}</div>
        <div class="o01lab">Needs<span class="cntb">${x.needs.length}</span></div><div class="o01ds-pls">${x.needs.map(y => nrow(K, y, cnt(y, p)[0], "sourced", `<div class="o01ds-nf">${mini(y, cnt(y, p))}<span class="o01ds-nm">${status(K, y)}<span>${K.ic("calendar")}${y.closes ? K.esc(y.closes) : "No closing date"}</span></span></div>`)).join("")}</div>`;
      } else if (k === "need") {
        const x = openNeeds(X)[+a];
        if (!x) {
          D.pn = null;
          return "";
        }
        const c = cnt(x, p);
        ic = "briefcase";
        title = x.need;
        n = c[0];
        subl = `${x.client} · ${x.clientTeam || ""} · ${perL().toLowerCase()}`;
        const ppl = RL()
          ? peopleOf(K, x).sort((u, v) => stepOf(K, x, v) - stepOf(K, x, u))
          : x.i === 0
            ? [...K.P].sort((u, v) => pst(K, v) - pst(K, u) || (v.score ?? 0) - (u.score ?? 0))
            : [];
        body = `<div class="o01ds-pk">${[
          [c[0], "sourced"],
          [c[1], "selected"],
          [c[3], "replied"],
          [c[4], "interview"]
        ]
          .map(([v, l]) => `<span><b class="num">${v}</b><small>${l}</small><em>${perL().toLowerCase()}</em></span>`)
          .join("")}</div>
        <div class="o01ds-pls">${nrow(K, x, c[0], "sourced", `<div class="o01ds-nf">${mini(x, c)}</div>`)}</div>
        ${ppl.length ? `<div class="o01lab">People<span class="cntb">${ppl.length}</span></div><div class="o01ds-pp">${ppl.map(q => prow(K, q, "", RL() ? stepOf(K, x, q) : null)).join("")}</div>` : `<div class="o01ds-pz">${K.ic("users")}${RL() ? "Nobody in this need yet" : "The people of this need are listed on its page"}</div>`}`;
      } else if (k === "week") {
        const i = +a,
          vs = needs.map(x => (i >= 3 ? cnt(x, "d30")[i] : cnt(x, "week")[i]));
        ic = SIC[i];
        n = vs.reduce((x, y) => x + y, 0);
        title = `${STEPS[i]} this week`;
        subl = `${LAST[i]} the week before · 1 to 4 December`;
        body =
          split(K, X, vs) +
          `<div class="o01ds-pls">${needs
            .map((x, j) =>
              vs[j]
                ? nrow(
                    K,
                    x,
                    vs[j],
                    "this week",
                    x.i === 0
                      ? `<div class="o01ds-pp">${reached(K, i)
                          .slice(0, vs[j])
                          .map(q => prow(K, q))
                          .join("")}</div>`
                      : ""
                  )
                : ""
            )
            .join("")}</div>`;
      }
      const head =
        k === "member"
          ? BF(K, [team(K)[+a]], 38)
          : k === "client"
            ? LG(K, clients(X)[+a].n0, "")
            : `<span class="tile t-soft">${K.ic(ic)}</span>`;
      return `<aside class="o01pn o01ds-pn ${D.full ? "full" : ""} ${D.anim === "pn" ? "" : "o01ds-q"}"><header>${head}<div class="tt"><b>${K.esc(title)}<span class="num o01ds-pc">${n}</span></b><small>${K.esc(subl)}</small></div>
        ${D.full ? `<button class="btn sm" data-s-full data-tip="The panel goes back beside the tiles">${K.ic("minimize-2")}Back to the tiles</button>` : `<button class="btn icon sm" data-s-full data-tip="Expand">${K.ic("maximize-2")}</button>`}<button class="btn sm o01ds-cx" data-s-close data-tip="Close  Esc">${K.ic("x")}Close</button></header>
      <div class="o01pb o01ds-pbd">${body}</div>
      <footer><span class="muted o01ds-ft">${K.ic("info")}A person opens the full profile</span><span class="sp"></span>${k === "member" || k === "client" ? `<button class="btn" data-s-filter="${k}:${a}">${K.ic("filter")}Filter the dashboard</button>` : ""}<button class="btn pri" data-go="o01-needs">${K.ic("briefcase")}Open in Needs</button></footer></aside>`;
    }

    /* ---- the tile library (edit mode), beside the tiles ---- */
    function library(/** @type {App} */ K) {
      const on = new Set(D.tiles.map(t => t.id)),
        q = D.lq.trim().toLowerCase(),
        hit = (/** @type {LibTile} */ x) => !q || (x.t + " " + x.d).toLowerCase().includes(q);
      const item = (/** @type {LibTile} */ x) =>
        `<div class="o01ds-li ${on.has(x.id) ? "in" : ""}"><span class="tile t-soft">${K.ic(x.ic)}</span><span class="t"><b>${K.esc(x.t)}</b><small>${K.esc(x.d)}</small></span><span class="o01ds-lz">${x.sz.map(s => `<i data-tip="${SZ[s][2]}" style="--w:${SZ[s][0]};--h:${SZ[s][1]}"></i>`).join("")}</span>${on.has(x.id) ? `<span class="o01ds-on" data-tip="This tile is on the dashboard; remove it from its tile bar">${K.ic("check")}Added</span>` : `<button class="btn sm" data-s-add="${x.id}">${K.ic("plus")}Add</button>`}</div>`;
      const off = LIB.filter(x => !on.has(x.id) && hit(x)),
        inn = LIB.filter(x => on.has(x.id) && hit(x));
      return `<aside class="o01pn o01ds-pn o01ds-lib ${D.anim === "lib" ? "" : "o01ds-q"}"><header><span class="tile t-soft">${K.ic("layout-grid")}</span><div class="tt"><b>Add a tile</b><small>${LIB.length} tiles in the library</small></div><button class="btn icon sm" data-s-libx data-tip="Close  Esc">${K.ic("x")}</button></header>
      <div class="o01pb"><label class="o01in">${K.ic("search")}<input data-s-lq placeholder="Find a tile" value="${K.esc(D.lq)}"></label>
        <div class="o01lab">Not on the dashboard<span class="cntb">${off.length}</span></div>${off.map(item).join("") || `<span class="muted o01ds-none">Every tile is on the dashboard</span>`}
        <div class="o01lab">On the dashboard<span class="cntb">${inn.length}</span></div>${inn.map(item).join("")}</div></aside>`;
    }

    /* ---- the screen ---- */
    const EMPTY = (/** @type {App} */ K, /** @type {string} */ ic, /** @type {string} */ text) =>
      `<div class="o01ds-b o01ds-empty"><span class="tile t-soft">${K.ic(ic)}</span><span class="t">${text}</span><button class="btn sm" data-go="o01-newneed">${K.ic("plus")}New need</button></div>`;
    /** @type {{ [tile: string]: string }} */
    const NOTHING = {
      funnel: "No need yet. Create one from a CRM request.",
      states: "No open need yet. Create one from a CRM request.",
      client: "No client yet. A client comes with its first need.",
      stage: "Nobody in a need yet. People show here once a need has some.",
      week: "Nothing this week yet. Start with a need.",
      needs: "No need yet. Create one from a CRM request.",
      close: "No closing date yet. Type one on a need.",
      src: "Nobody sourced yet. Start with a need.",
      rate: "Nobody contacted yet. Start with a need."
    };
    function tileHTML(/** @type {App} */ K, /** @type {Needs} */ X, /** @type {Tile} */ t, /** @type {number} */ j) {
      const L = libOf(t.id),
        [w, h] = SZ[t.sz];
      const none = RL() && NOTHING[t.id] && (!X.count(X.needs) || (t.id === "close" && !X.needs.some(n => n.closes)));
      const bar = D.edit
        ? `<div class="o01ds-et"><button class="o01ds-gr" data-s-grip="${t.id}" data-tip="Drag to move">${K.ic("grip-vertical")}</button><span class="o01ds-zs">${L.sz.map(s => `<button class="${s === t.sz ? "on" : ""}" data-s-size="${t.id}:${s}" data-tip="${SZ[s][2]}, ${(SZ[s][0] / 4) * 1} of 3 columns, ${SZ[s][1]} row${SZ[s][1] > 1 ? "s" : ""}">${SZ[s][2]}</button>`).join("")}</span><button class="o01ds-rm" data-s-rm="${t.id}" data-tip="Remove this tile">${K.ic("trash-2")}<span class="o01ds-rmw">Remove</span></button></div>`
        : "";
      return `<section class="card o01ds-t t-${t.id} z-${t.sz} ${D.flash === t.id ? "o01ds-new" : ""}" data-id="${t.id}" style="--w:${w};--h:${h};--i:${j}">${bar}${none ? `<div class="mh"><h3>${K.esc(t.id === "week" ? "This week" : L.t)}</h3></div>${EMPTY(K, L.ic, NOTHING[t.id])}` : T[t.id](K, X, t.sz)}${D.edit ? `<button class="o01ds-co" data-s-cyc="${t.id}" data-tip="Next size">${K.ic("move-diagonal-2")}</button>` : ""}</section>`;
    }
    function header(/** @type {App} */ K, /** @type {Needs} */ X) {
      if (D.edit)
        return `<header class="o01ds-hd o01ds-eh"><span class="tile sm t-ink">${K.ic("layout-dashboard")}</span><b>Editing the dashboard</b><span class="o01ds-fit ${D.fit ? "ok" : "no"}" data-s-fit>${K.ic(D.fit ? "check" : "triangle-alert")}${D.fit ? "Fits one screen" : "Taller than one screen"}</span><span class="o01ds-tc num">${D.tiles.length} tiles</span><span class="sp"></span>
      <button class="btn ${D.lib ? "on" : ""}" data-s-lib>${K.ic("plus")}Add a tile${K.kbd("A")}</button><button class="btn" data-s-reset data-tip="Reset to the standard layout">${K.ic("rotate-ccw")}Reset</button><button class="btn" data-s-cancel>Cancel</button><button class="btn pri" data-s-done>${K.ic("check")}Done${K.kbd("↵")}</button></header>`;
      return `<header class="o01ds-hd"><h1>${K.esc(K.T.name)} team</h1>${BF(K, team(K), 24)}<span class="o01ds-pt">${K.esc(AW.role("lead"))} ${K.esc(K.T.partner.n)}</span><span class="sp"></span>
      <div class="o01seg o01ds-per">${PER.map(([id, l]) => `<button class="${D.per === id ? "on" : ""}" data-s-per="${id}">${l}</button>`).join("")}</div>
      ${D.member >= 0 && team(K)[D.member] ? `<button class="btn on o01ds-fx" data-s-mclr data-tip="Show every member again">${BF(K, [team(K)[D.member]], 18)}${K.esc(team(K)[D.member].n)}${K.ic("x")}</button>` : ""}
      <button class="btn o01f ${D.client ? "on" : ""}" data-s-cli data-tip="${D.client ? "Next client; after the last one, all clients" : "Show one client"}">${K.ic("building-2")}${D.client ? K.esc(D.client) : "All clients"}${K.ic("chevron-down", "cv")}</button>
      <span class="o01ds-up" data-s-ref data-tip="Figures read at ${UPD}. Click to read again">${K.ic("refresh-cw")}${UPD}</span>
      <button class="btn" data-s-edit>${K.ic("pencil")}Edit${K.kbd("E")}</button></header>`;
    }
    function setState(/** @type {App} */ K, /** @type {string} */ st) {
      const m =
        st === "loaded"
          ? mine()
          : null; /* the plain dashboard opens as the person left it; the other drawn states keep their drawing */
      D.client = (m && m.client) || "";
      D.member = m && m.member != null ? m.member : -1;
      D.last = st;
      D.per = st === "period" ? "week" : (m && m.per) || "d30";
      D.split = (m && m.split) || "client";
      D.full = st === "full";
      D.edit = st === "edit" || st === "add";
      D.lib = st === "add";
      D.lq = "";
      D.pn = st === "step" || st === "full" ? { k: "step", a: 1 } : st === "tile" ? { k: "member", a: 1 } : null;
      D.tiles =
        m && Array.isArray(m.tiles) && m.tiles.length
          ? m.tiles.filter(t => lib(t.id) && SZ[t.sz]).map(t => ({ id: t.id, sz: t.sz }))
          : fresh();
      D.snap = D.edit ? fresh() : null;
      D.anim = st === "step" || st === "tile" || st === "full" ? "pn" : st === "add" ? "lib" : "";
      D.count = true;
      D.flash = "";
    }
    const again = (/** @type {App} */ K) => {
      D.count = false;
      K.redraw();
    };
    reg("o01-dash", {
      title: "Dashboard",
      icon: "layout-dashboard",
      nav: "o01-dash",
      states: [
        ["loaded", "The team, last 30 days"],
        ["step", "A funnel step, panel beside"],
        ["full", "The panel expanded"],
        ["tile", "A tile, panel beside"],
        ["edit", "Edit"],
        ["add", "The tile library"],
        ["period", "This week"]
      ],
      crumbs: (/** @type {App} */ K) => `<b>Dashboard</b>${D.edit ? `${K.ic("chevron-right")}<b>Edit</b>` : ""}`,
      /* on a phone (760 px or less) the client filter and Edit of the header are the top bar's other actions: each one clicks the header's own button */
      acts: (/** @type {App} */ K) =>
        !PHONE.matches || D.edit
          ? ""
          : `<button class="btn" data-ds-px="cli">${K.ic("building-2")}<span class="lbl">${D.client ? K.esc(D.client) : "All clients"}</span></button><button class="btn" data-ds-px="edit">${K.ic("pencil")}<span class="lbl">Edit the dashboard</span></button>`,
      html(/** @type {App} */ K, st) {
        const X0 = data(K);
        KK = K;
        UPD = upd();
        /* No tile of zeros is drawn while nothing exists. */
        if (X0.real && !X0.count(X0.needs))
          return `<div class="o01 o01ds e29-one" data-e29-empty="dash"><section class="card" style="--i:0"><div class="e29-s"><div><span class="tile">${K.ic("chart-column")}</span><h3>No figure yet</h3><p>The dashboard counts what happens on your needs: people found, contacted, replies and interviews.</p><div class="e29-acts"><button class="btn pri" data-e29-dcrm aria-haspopup="dialog">${K.ic("database")}Start from a CRM request</button></div></div></div></section></div>`;
        if (st !== D.last) setState(K, st);
        /* the filters chosen: one client, one member; the team is the team of the signed-in partner */
        const b = D.member >= 0 ? team(K)[D.member] : null,
          in_ = (/** @type {Need} */ n) => (!D.client || n.client === D.client) && (!b || isOwn(n, b)),
          X = { ...X0, needs: X0.needs.filter(n => SHUT.open(n) && in_(n)) };
        D.closed = X0.needs.filter(
          n => !SHUT.open(n) && in_(n)
        ).length; /* closed-everywhere r1 (K4): the Needs page's rule, O01NEEDSHUT below */
        D.vx = X;
        const side = D.lib ? library(K) : D.pn ? panel(K, X) : "";
        return `<div class="o01 o01ds ${D.edit ? "o01ds-ed" : ""} ${D.count ? "" : "o01ds-q"}">${header(K, X)}
        <div class="o01ds-w ${side ? "open" : ""} ${D.full && D.pn ? "full" : ""}"><div class="o01ds-g" data-s-grid>${D.edit ? `<div class="o01ds-gd">${Array.from({ length: 48 }, () => "<i></i>").join("")}</div>` : ""}${D.tiles.map((t, j) => tileHTML(K, X, t, j)).join("")}</div>${side}</div></div>`;
      },
      mount(root, /** @type {App} */ K) {
        const X = data(K),
          g = one(root, "[data-s-grid]"),
          w = one(root, ".o01ds-w");
        /* four rows of tiles fill the height of the screen, whatever its size */
        const fitRows = () => {
          if (!g || !w) return;
          const gap = parseFloat(getComputedStyle(g).rowGap) || 12,
            hgt =
              root.clientHeight -
              w.offsetTop -
              parseFloat(getComputedStyle(must(root, ":scope > *", HTMLElement)).paddingBottom || "18");
          const rh = Math.max(118, Math.floor((hgt - 3 * gap) / 4));
          g.style.setProperty("--rh", rh + "px");
          w.style.setProperty("--wh", 4 * rh + 3 * gap + "px");
          const last = Math.max(0, ...qsa(g, ".o01ds-t").map(t => t.offsetTop + t.offsetHeight));
          const fit = last <= 4 * rh + 3 * gap + 2;
          if (fit !== D.fit) {
            D.fit = fit;
            const f = one(root, "[data-s-fit]");
            if (f) {
              f.className = "o01ds-fit " + (fit ? "ok" : "no");
              f.innerHTML =
                K.ic(fit ? "check" : "triangle-alert") + (fit ? "Fits one screen" : "Taller than one screen");
              K.icons();
            }
          }
        };
        /* The title and its text never shrink; each client name keeps 8 letters
         (and its ellipsis) or its whole name; when the legend does not fit beside the title that way, it goes to a second line at the left */
        const fitHead = () => {
          const h = one(root, ".t-funnel .mh");
          if (!h) return;
          h.classList.remove("o01ds-h2");
          const l = one(h, ".o01ds-leg"),
            sw = one(h, ".o01ds-sp");
          if (!l || !sw || getComputedStyle(l).display === "none") return;
          qsa(l, ".nm").forEach(e => {
            const full = e.textContent ?? "",
              x = document.createElement("em");
            x.className = e.className;
            x.textContent = full.length > 8 ? full.slice(0, 8) + "\u2026" : full;
            x.style.cssText = "position:absolute;visibility:hidden;width:max-content;max-width:none;min-width:0";
            e.parentElement?.appendChild(x);
            e.style.minWidth = Math.ceil(x.getBoundingClientRect().width + 1) + "px";
            x.remove();
          });
          const W = (/** @type {Element | null} */ e) => (e ? e.getBoundingClientRect().width : 0),
            sp = qsa(l, ":scope > *"),
            g = parseFloat(getComputedStyle(l).columnGap) || 0;
          const mins = sp.map(s => {
            const e = one(s, ".nm"),
              sg = parseFloat(getComputedStyle(s).columnGap) || 0,
              m =
                W(s.querySelector("i")) +
                (parseFloat(e ? e.style.minWidth : "") || 0) +
                W(s.querySelector("b")) +
                2 * sg;
            s.style.minWidth = Math.ceil(m) + "px";
            return Math.ceil(m);
          });
          if (
            mins.reduce((a, v) => a + v, 0) + g * Math.max(0, sp.length - 1) > W(l) + 0.5 ||
            l.getBoundingClientRect().right > sw.getBoundingClientRect().left - 4
          )
            h.classList.add("o01ds-h2");
        };
        fitRows();
        fitHead();
        if (!__o01dsR) {
          __o01dsR = true;
          addEventListener("resize", () => {
            const r = document.querySelector(".scr.v-o01-dash");
            if (r) K.redraw();
          });
        }
        /* the figures count up when the screen opens or the period changes */
        if (
          D.count &&
          !document.documentElement.classList.contains("still") &&
          !matchMedia("(prefers-reduced-motion: reduce)").matches
        ) {
          const els = qsa(root, "[data-ds-n]"),
            t0 = performance.now(),
            step = (/** @type {number} */ now) => {
              const f = Math.min(1, (now - t0) / 520),
                e = 1 - Math.pow(1 - f, 3);
              els.forEach(el => {
                el.textContent = String(Math.round(Number(el.dataset.dsN) * e));
              });
              if (f < 1) requestAnimationFrame(step);
            };
          requestAnimationFrame(step);
        }
        D.count = false;
        D.anim = "";
        if (D.flash) {
          const id = D.flash;
          D.flash = "";
          const t = g && g.querySelector(`[data-id="${id}"]`);
          if (t && t.scrollIntoView) t.scrollIntoView({ block: "nearest" });
        }
        /* a fade at the foot of the panel while more is below */
        const pb = one(root, ".o01ds-pn > .o01pb");
        if (pb) {
          const more = () =>
            pb.parentElement?.classList.toggle("o01ds-more", pb.scrollHeight - pb.scrollTop - pb.clientHeight > 4);
          more();
          pb.addEventListener("scroll", more, { passive: true });
        }
        const lq = oneOf(root, "[data-s-lq]", HTMLInputElement);
        if (lq)
          lq.addEventListener("input", () => {
            D.lq = lq.value;
            again(K);
            const f = oneOf(document, "[data-s-lq]", HTMLInputElement);
            if (f) {
              f.focus();
              f.setSelectionRange(f.value.length, f.value.length);
            }
          });
        /* move a tile: drag it by its handle onto another tile */
        root.addEventListener("pointerdown", e => {
          const h = near(e, "[data-s-grip]");
          if (!h) return;
          e.preventDefault();
          const t0 = h.closest(".o01ds-t"),
            tile = t0 instanceof HTMLElement ? t0 : null,
            x0 = e.clientX,
            y0 = e.clientY;
          if (!tile || !g) return;
          /** @type {HTMLElement | null} */
          let over = null;
          tile.classList.add("o01ds-lift");
          g.classList.add("o01ds-drag");
          const mv = (/** @type {PointerEvent} */ ev) => {
            tile.style.transform = `translate(${ev.clientX - x0}px,${ev.clientY - y0}px) rotate(.6deg)`;
            tile.style.pointerEvents = "none";
            const el = document.elementFromPoint(ev.clientX, ev.clientY),
              t = el && el.closest(".o01ds-t");
            qsa(g, ".o01ds-drop").forEach(x => x.classList.remove("o01ds-drop"));
            over = t instanceof HTMLElement && t !== tile ? t : null;
            if (over) over.classList.add("o01ds-drop");
          };
          const up = () => {
            removeEventListener("pointermove", mv);
            removeEventListener("pointerup", up);
            const ov = over;
            if (ov) {
              const a = D.tiles.findIndex(t => t.id === tile.dataset.id),
                b = D.tiles.findIndex(t => t.id === ov.dataset.id),
                [it] = D.tiles.splice(a, 1);
              D.tiles.splice(b, 0, it);
              D.flash = it.id;
            }
            again(K);
          };
          addEventListener("pointermove", mv);
          addEventListener("pointerup", up);
        });
        root.addEventListener("click", e => {
          /* on a phone the panel is a sheet: a tap on its backdrop (the box around it) closes it */
          if (PHONE.matches && w && e.target === w && w.classList.contains("open")) {
            D.pn = null;
            D.lib = false;
            D.full = false;
            return again(K);
          }
          const po = near(e, "[data-s-person]");
          if (po) {
            e.stopPropagation();
            return K.go("o01-person", undefined, "p=" + po.dataset.sPerson);
          }
          const on = near(e, "[data-s-open]");
          if (on) {
            const i = Number(on.dataset.sOpen),
              NO = O01NEED;
            if (!X.needs[i]) return;
            /* v3-need's handle opens the need by its position and goes to its page; without it, the menu link data-go opens it after these lines */
            if (NO && typeof NO.open === "function" && NO.open(i)) {
              e.stopPropagation();
              return;
            }
            X.ui.open = i;
            X.open = X.needs[i];
            X.ui.openKey = String(X.open.id != null ? X.open.id : `${X.open.client}|${X.open.need}`);
            X.save("ui");
            return;
          }
          const f = near(e, "[data-s-filter],[data-s-mclr],[data-s-cli],[data-s-ref]");
          if (f) {
            const fd = f.dataset;
            if (fd.sFilter) {
              const [k, a] = fd.sFilter.split(":");
              if (k === "member") {
                D.member = +a;
              } else {
                const c = clients(D.vx || X)[+a];
                D.client = c ? c.name : "";
              }
              D.pn = null;
              D.full = false;
              D.count = true;
              persist();
              return K.redraw();
            }
            if (f.hasAttribute("data-s-mclr")) {
              D.member = -1;
              D.count = true;
              persist();
              return K.redraw();
            }
            if (f.hasAttribute("data-s-cli")) {
              const cs = clients(X).map(c => c.name),
                j = cs.indexOf(D.client);
              D.client = j + 1 < cs.length ? cs[j + 1] : "";
              D.pn = null;
              D.full = false;
              D.count = true;
              persist();
              return K.redraw();
            }
            if (f.hasAttribute("data-s-ref")) {
              D.count = true;
              K.toast("Figures read again at " + upd());
              return K.redraw();
            }
          }
          const t = near(
            e,
            "[data-s-k],[data-s-close],[data-s-full],[data-s-per],[data-s-split],[data-s-edit],[data-s-done],[data-s-cancel],[data-s-reset],[data-s-lib],[data-s-libx],[data-s-add],[data-s-rm],[data-s-size],[data-s-cyc]"
          );
          if (!t || near(e, "[data-peek],[data-go],[data-act]")) return;
          const d = t.dataset;
          if (d.sK) {
            if (D.edit) return;
            const sa = d.sA ?? "",
              a = isNaN(Number(sa)) ? sa : Number(sa),
              same = D.pn && D.pn.k === d.sK && D.pn.a === a;
            D.pn = same ? null : { k: d.sK, a };
            D.anim = same ? "" : "pn";
            if (!D.pn) D.full = false;
            return again(K);
          }
          if (t.hasAttribute("data-s-close")) {
            D.pn = null;
            D.full = false;
            return again(K);
          }
          if (t.hasAttribute("data-s-full")) {
            D.full = !D.full;
            return again(K);
          }
          if (d.sPer) {
            if (d.sPer === "q") {
              K.toast("This quarter holds the same open needs as the last 30 days. Drawn with the closed needs.");
            }
            D.per = d.sPer;
            D.count = true;
            persist();
            return K.redraw();
          }
          if (d.sSplit) {
            D.split = d.sSplit;
            persist();
            return again(K);
          }
          if (t.hasAttribute("data-s-edit")) {
            D.edit = true;
            D.snap = D.tiles.map(x => ({ ...x }));
            D.pn = null;
            D.full = false;
            return again(K);
          }
          if (t.hasAttribute("data-s-done")) {
            D.edit = false;
            D.lib = false;
            D.snap = null;
            persist();
            K.toast(ST.off ? "Layout kept on this page: saving is off (nostore)" : "Dashboard saved for you");
            return again(K);
          }
          if (t.hasAttribute("data-s-cancel")) {
            D.tiles = D.snap || fresh();
            D.edit = false;
            D.lib = false;
            D.snap = null;
            return again(K);
          }
          if (t.hasAttribute("data-s-reset")) {
            D.tiles = fresh();
            return again(K);
          }
          if (t.hasAttribute("data-s-lib")) {
            D.lib = !D.lib;
            D.anim = D.lib ? "lib" : "";
            return again(K);
          }
          if (t.hasAttribute("data-s-libx")) {
            D.lib = false;
            return again(K);
          }
          if (d.sAdd) {
            const L = libOf(d.sAdd);
            D.tiles.push({ id: L.id, sz: L.sz[0] });
            D.flash = L.id;
            return again(K);
          }
          if (d.sRm) {
            const L = libOf(d.sRm);
            D.tiles = D.tiles.filter(x => x.id !== d.sRm);
            K.toast(`${L.t} removed. It stays in the library.`);
            return again(K);
          }
          if (d.sSize) {
            const [id, s] = d.sSize.split(":"),
              x = D.tiles.find(y => y.id === id);
            if (x) x.sz = s;
            return again(K);
          }
          if (d.sCyc) {
            const x = D.tiles.find(y => y.id === d.sCyc),
              L = libOf(d.sCyc);
            if (!x) throw new Error(`No tile ${d.sCyc}`);
            x.sz = L.sz[(L.sz.indexOf(x.sz) + 1) % L.sz.length];
            return again(K);
          }
        });
      },
      esc(/** @type {App} */ K) {
        if (D.lib) {
          D.lib = false;
          again(K);
          return true;
        }
        if (D.full) {
          D.full = false;
          again(K);
          return true;
        }
        if (D.pn) {
          D.pn = null;
          again(K);
          return true;
        }
        if (D.edit) {
          D.tiles = D.snap || D.tiles;
          D.edit = false;
          D.snap = null;
          again(K);
          return true;
        }
      },
      key(k, e, /** @type {App} */ K) {
        if (k === "e" && !D.edit) {
          D.edit = true;
          D.snap = D.tiles.map(x => ({ ...x }));
          D.pn = null;
          D.full = false;
          again(K);
          return true;
        }
        if (k === "a" && D.edit) {
          D.lib = !D.lib;
          D.anim = D.lib ? "lib" : "";
          again(K);
          return true;
        }
        if (k === "Enter" && D.edit) {
          D.edit = false;
          D.lib = false;
          D.snap = null;
          persist();
          again(K);
          return true;
        }
      }
    });
  })();
}
