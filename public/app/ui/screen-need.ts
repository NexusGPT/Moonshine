/* The needs: their state, their people, their searches, how one is closed, and what the page of one need holds and does. The list of needs
   is drawn by needs/, the page of one need by need/; both read and call what this file hands out.
   REAL: need 0, its four criteria, its ten people, their evidence lines. SAMPLE: weights, scores per criterion, confidence, sources, the other needs. */
import type {
  App,
  EvaluationStatus,
  Member,
  Need,
  Needs,
  Person,
  PersonMark,
  Screen,
  Search
} from "../../../src/screen-types.ts";
/** the state of the page of one need */
export type NeedPage = {
  tab: string;
  /** the page picked the tab, not the person: it follows the need */
  tabAuto: boolean;
  /** the need the tab was picked for */
  tabNeed: string;
  /** the step of the funnel that is picked: its people and those further */
  step: number | null;
  /** the criteria and the schedule are open over the table */
  open: boolean;
  /** the person beside the table, by place */
  person: number | null;
  /** who to open beside the table at the next drawing */
  beside?: number | null;
  /** the state of the address drawn last */
  last: string;
  own: { [place: number]: string };
  mem: { [key: string]: PersonMark | undefined };
  /** the reason being written in the panel, and the line it is written in */
  rs: { i: number; kind: string; reason: ReasonValue | null } | null;
  rsLine: ReasonLine | null;
  scroll: { [tab: string]: number };
  hideSkipped: boolean;
  skipUndo: { ids: number[]; at: number } | null;
  uip?: { fold: boolean; cal: { [needKey: string]: boolean } };
};
/** why a person was kept or skipped (reason.ts) */
export type ReasonValue = { good: string[]; weak: string[]; new: string[]; text: string };
/** one answer of the reason pop-up */
export type ReasonChoice = { person: Person; reason: ReasonValue };
/** a reason line mounted in the panel */
export type ReasonLine = import("./reason.ts").LineApi;
/** one request of the CRM copy as the list shows it, or a sample request of the data file */
export type CopyLine = {
  id?: string | number | null;
  t: string;
  c: string;
  team?: string;
  d: string;
  ad?: string;
  place?: string | null;
  rd?: string;
  on?: boolean;
  si?: number;
};
/** one request as the CRM copy sends it */
export type CopyRequest = {
  id?: string;
  title?: string;
  client?: { name?: string } | null;
  team?: string;
  received?: string;
  answerDue?: string;
  place?: string;
};
/** what a question to the CRM copy sends */
export type CopyBody = {
  open?: boolean;
  limit?: number;
  offset?: number;
  sort?: string;
  dir?: string;
  q?: string;
  exclude?: (string | number | null | undefined)[];
};
import { must, near, one, qsa } from "./dom.ts";
import { AppStore } from "./store.ts";
import { APPSERVICE, APPWORDS } from "./words.ts";
import { O01CLOCK, O01ME, O01NEEDSHUT, O01SNAME, O01X } from "./data.ts";
import { O01CW, O01SEARCHFOR } from "./screen.ts";
import { O01NEEDDOC } from "./need-doc.ts";
import { O01REASON } from "./reason.ts";
import { O01SRGO, O01SRTAKE } from "./screen-searches.ts";
import { O01NSX } from "./screen-need-search.ts";
import { O01TEAM } from "./screen-team.ts";
import { O01FIG } from "./screen-dash.ts";
import { APP } from "../_kit/app.ts";
import { O01SIDEBAR } from "./shell.ts";
import { shared } from "./shared.ts";
import { dayFull, daysLeft, lastRunAt } from "./need-dates.ts";
import { fromCrm, isReal, requestOf, snapshot, startOf } from "./need/facts.ts";
import { resetRequests } from "./need/requests.ts";
import { tableModel, type Col, type Id, type Model } from "./table/model.ts";

/** the people of the open need in the order the table shows */
export type RankSet = {
  key: string | null;
  n: Need | undefined;
  list: Person[];
  skipped: Person[];
  pos: Map<Person, number>;
  lp: Map<Person, number>;
  out: boolean | null;
};
export type NeedOutcome = { id: string; label: string; short: string };
/** what Undo puts back on a need closed or reopened */
export type NeedUndo = { n: Need; state: string; closed: Need["closed"]; had: boolean };
/** what other screens ask of the need page */
export type NeedPageApi = {
  key(n: Need): string;
  navigationKey(n: Need): string;
  count(n?: Partial<Need>): number;
  review(n?: Need): number;
  days(s: string | null | undefined): number | null;
  /** when a search of the need last ran, in words; "" when none did */
  lastRun(n: Need): string;
  running(n: Need): boolean;
  open(k: number | string): boolean;
};
export type NeedClose = {
  menu(anchor: Element, n: Need): void;
  ask(ns: Need[]): void;
  reopen(ns: Need[]): void;
  outcomes: NeedOutcome[];
  /** how a closed need ended, in a few words; null while it is open */
  said(n: Need): { label: string; ours: boolean } | null;
};
/** what the list of needs (needs-list.ts) reads and does through this page */
export type NeedList = {
  data(K: App): Needs;
  real(): boolean;
  shut(n: Need): boolean;
  /** its people at each of the six steps */
  counts(n: Need): number[];
  /** its people who wait for a yes or a no */
  review(n: Need): number;
  lastRun(n: Need): string;
  searches(n: Need): number;
  /** the day a closed need's searches stopped */
  stopped(n: Need): string;
  owners(n: Need): Member[];
  fromCrm(n: Need): boolean;
  /** the reference and the start day of its CRM request */
  crmFacts(n: Need): string;
  ticked: Set<Need>;
  open(K: App, i: number): void;
  close(K: App, ns: Need[], back?: Element | null): void;
  reopen(K: App, ns: Need[]): void;
  pause(K: App, ns: Need[], on: boolean): void;
  snapshot(q: BqIn): Need["bq"];
};
/** the people of one need now */
export type NeedPeople = {
  places: number[];
  who: (string | null)[];
  all: Person[];
  people: Person[];
  count: number;
  review: number;
  saved?: boolean;
};
export type NeedPeopleApi = {
  who(p: Person): string | null;
  of(n: Need): NeedPeople;
  step(n: Need, p: Person): number;
  isNew(n: Need, p: Person): boolean;
  /** true when the person is skipped in need n */
  out(n: Need, p: Person): boolean;
  /** the open need: sets the person's step (0 to 5), or skips them (-1) with a reason */
  set(p: Person, s: number, reason?: Partial<ReasonValue>): void;
};
export type NeedSearches = { of(n: Need): Search[]; people(n: Need, s: Search): number };
export type NeedTemplate = {
  keys: { [field: string]: string | number | boolean | Member[]; own: Member[]; team: string };
  blank(X: Needs): Need;
};
/** one request as the CRM copy answers it */
export type BqIn = {
  contact?: { name?: string | null; role?: string | null; department?: string | null } | null;
  place?: string | null;
  reference?: string | null;
  startDate?: string | null;
  start?: string | null;
  endDate?: string | null;
  end?: string | null;
  answerDue?: string | null;
  expertise?: string | null;
  team?: string | null;
  text?: string | null;
  textFrom?: string | null;
};
/** a contact of the CRM request */
export type ClContact = { name?: string | null; role?: string | null; department?: string | null };
/** the CRM's values of a need */
export type BqView = {
  contact?: ClContact | null;
  place?: string | null;
  reference?: string | null;
  start?: string | null;
  end?: string | null;
  due?: string | null;
  expertise?: string | null;
  team?: string | null;
  job?: string | null;
};
/** a search, task, inbox entry or sequence: it names its need by place */
export type NeedItem = { need?: string | number | null };
/** a document of items that name a need (x.searches, x.tasks, x.inbox, x.sequences) */
export type ItemDoc = NeedItem[] | { c?: { [id: string]: NeedItem }; list?: NeedItem[] } | null | undefined;

/** what the page of one need reads and calls (need/) */
/** how a search stands: `none` when it was never run */
type SearchState = { t: string; tone: string; ic: string; tip?: string; prog?: string; none?: boolean };
export type NeedPageParts = ReturnType<typeof build>;
export let O01NEED: NeedPageApi;
export let O01NEEDCLOSE: NeedClose;
export let O01NEEDCRIT: (n: Need) => boolean;
export let O01NEEDLIST: NeedList;
export let O01NEEDMADE: WeakSet<Need>;
export let O01NEEDPPL: NeedPeopleApi;
export let O01NEEDSRCH: NeedSearches;
export let O01NEEDTPL: NeedTemplate;
export let O01NEEDPAGE: NeedPageParts;

/** What this file did when the page loaded: main.ts calls it once, in the page's order. */
export function start() {
  O01NEEDPAGE = build();
}
function build() {
  /* The running signal of a search, set by the helper search-all in the search's own document: ONE function, set its names here.
     The search item of X.searches carries it.run = { id, status, taken, total, running, line }; running is true while status is "running".
     Returns { taken, total, done:false } for a search reading people now, or null (older shapes: it.progress, or state "Running", still read).
     stopRun asks the run route to stop, as the Searches screen does. Large numbers show with thousands separators. */
  const runOf = (s: Search | null | undefined) => {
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
  const stOfS = (s: Search) => {
    const r = s && s.run && typeof s.run === "object" ? s.run : null,
      n = (v: number | string | null | undefined) => (Number(v) || 0).toLocaleString("en-US");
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
  const foundOfS = (s: Search) => {
    const r = s && s.run && typeof s.run === "object" ? s.run : null;
    if (r && r.taken != null && r.taken !== "" && Number.isFinite(+r.taken)) return +r.taken;
    if (r && typeof r.total === "number" && Number.isFinite(r.total)) return r.total;
    const K = APP;
    return K && s ? peopleOfSearch(K, data(K), s) : 0;
  };
  const stopRun = (s: Search | null | undefined) => {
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
  const fmt = (v: number | string | null | undefined) =>
    v == null || v === "" || isNaN(+v) ? String(v == null ? "" : v) : (+v).toLocaleString("en-US");
  const reg = (id: string, def: Omit<Screen, "states"> & { states?: string[][] }) => {
    const screens = shared.SCREENS || {};
    shared.SCREENS = screens;
    screens[id] = { states: [["loaded", "Loaded"]], ...def };
  };
  /* open-rule: this page WRITES the closed state (closeNeeds, reopenNeeds); every READ of it asks the data layer through its
     doorway (data.ts O01NEEDSHUT.shut), like every other screen. */
  const SHUT = (n: Need) => !!O01NEEDSHUT && O01NEEDSHUT.shut(n);
  let XX: Needs | undefined;
  const data = (K: App) => {
    if (XX) return XX;
    if (!shared.O01) throw new Error("Missing shared.O01");
    return (XX = shared.O01(K));
  };
  /* 4 Dec 18:00, real mode (REAL-MODE.md, places N2, N3, C10, P16, P17): X.real is true when the firm's copy reads CRM. Then no invented
     value shows: the needs and people are the store's, "In the CRM" reads p.bo.since, nothing writes to CRM, no "sample" mark. */
  const REAL = isReal;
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
  const sinceOf = (p: Person) => {
    const y = /^(\d{4})/.exec(String((p && p.bo && p.bo.since) || ""));
    return y ? y[1] : "";
  };
  const noContact = (p: Person) => !!(O01X && typeof O01X.canContact === "function" && O01X.canContact(p) === false);
  const NOWRITE = "Writing to the CRM is not on yet";
  /* Keep document keys unchanged. Navigation can distinguish same-title needs by uid. */
  const NKEY = (n: Need) => (n ? String(n.id != null ? n.id : `${n.client}|${n.need}`) : "");
  const LS = "app.openNeed",
    STOREOFF = !AppStore || AppStore.off;
  const lsGet = () => {
    try {
      return localStorage.getItem(LS) || "";
    } catch (e) {
      return "";
    }
  };
  const lsSet = (v: string) => {
    try {
      localStorage.setItem(LS, v);
    } catch (e) {
      /* no local storage: the shared key still holds it */
    }
  };
  function keepOpen(X: Needs) {
    if (STOREOFF || !X || !X.open) return;
    const k = navigationKey(X.open);
    if (X.ui.openKey !== k) {
      X.ui.openKey = k;
      X.save("ui");
    }
    if (lsGet() !== k) lsSet(k);
  }
  function backOpen(X: Needs) {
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
  /* 4 Dec 13:10: the menu's "Current need" (drawn once by shell.ts) follows the open need after every click and key, without a reload */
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
    shared.O01 = Object.assign((K: App) => backOpen(o01(K)), { __reopen: true });
  }
  /* the six stage names of the settings (ui/words.ts); a person's step is kept as its number 0 to 5 */
  const W = APPWORDS,
    STEPS: string[] = W.stages;
  const SIC = ["search", "bookmark", "send", "reply", "video", "file-check-2"],
    STONE = ["mute", "ink", "sky", "warn", "good", "info"];
  /* the figures of a need: a count that is absent or not a number reads 0 (never "undefined", "null" or "NaN" on a page) */
  /* Another need, made from a request and with no criteria made, shows the empty state of the criteria. Real mode: the model is the need's. */
  const critOwn = (n: Need) =>
    REAL() ||
    !n ||
    n.i === 0 ||
    !!n.critMade ||
    (Number(n.found) || 0) > 0 ||
    (Array.isArray(n.people) && n.people.length > 0);
  const critOkN = (X: Needs) => critOwn(X.open) && X.critOK();
  O01NEEDCRIT = (n: Need) => critOwn(n);
  /* lane need-people (A4): in real mode a card shows the figures of the need's people now (O01FIG.needCounts, the Dashboard's, built on O01NEEDPPL), never a stored n.found */
  const counts = (n: Need) => {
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
  const sub = (K: App) => K.P.find(p => K.stage(p) === "Interview");
  const pst = (K: App, p: Person) => {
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
  /* 4 Dec 13:45 (v3-agent: "a sure yes on both must-haves"): a must-have reads at five levels, so a met reading and a likely one differ.
     Yes = met, Likely = probable, Unsure = met or probable read with less than 50% sure, No = not met, Not stated = the profile says nothing */
  const LV: { [level: string]: [string, string] } = {
      "Yes": ["good", "check"],
      "Likely": ["info", "equal"],
      "Unsure": ["warn", "circle-help"],
      "No": ["bad", "x"],
      "Not stated": ["mute", "minus"]
    },
    LVS = Object.keys(LV);
  const lvl = (r: { status: EvaluationStatus; sure: number }) =>
    r.status === "not_met"
      ? "No"
      : r.status === "not_stated"
        ? "Not stated"
        : r.sure < 0.5
          ? "Unsure"
          : r.status === "met"
            ? "Yes"
            : "Likely";
  /** the ticked lines of the needs table */
  const ticked = new Set<Need>();
  /* need-close r1: the open menu of three dots, the open popup, the last undo */
  const NX: {
    menu: { el: HTMLElement; anchor: Element; n: Need } | null;
    pop: { el: HTMLElement; ns: Need[]; back: Element | null } | null;
    undo: NeedUndo[] | null;
    tt: ReturnType<typeof setTimeout> | number;
  } = { menu: null, pop: null, undo: null, tt: 0 };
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
    blank(X: Needs) {
      const tpl = Object.assign({}, NEED_KEYS, (X && X.needs && X.needs.find(Boolean)) || {}),
        n: Need & { [key: string]: unknown } = Object.assign({}, NEED_KEYS);
      Object.entries(tpl).forEach(([k, v]) => {
        n[k] = typeof v === "number" ? 0 : typeof v === "boolean" ? false : Array.isArray(v) ? [] : "";
      });
      delete n.id;
      const ST = AppStore;
      if (ST && ST.NID) n[ST.NID] = ST.uid();
      return n;
    }
  }; /* run-chips (fourth read): every new need gets its uid here, the one template of both creation sites (createFromCopy below, screen-newneed.ts create) */
  function openNeed(K: App, i: number) {
    const X = data(K);
    if (!X.needs[i]) return;
    X.ui.open = i;
    X.open = X.needs[i];
    X.save("ui");
    keepOpen(X);
  }
  const meIni = (nm: string | null | undefined) =>
    String(nm || "")
      .split(/\s+/)
      .filter(Boolean)
      .map(w => w[0])
      .join("")
      .slice(0, 2)
      .toUpperCase();
  function asMe(b: Member): Member;
  function asMe(b: Member | null | undefined): Member | null | undefined;
  function asMe(b: Member | null | undefined) {
    if (!b) return b;
    const T = O01TEAM,
      m = T && typeof T.me === "function" ? T.me() : null,
      K = APP;
    const mine = b.me || (m && K && K.T && K.T.members[m.idx] === b);
    return mine && m && m.n ? { ...b, n: m.n, i: meIni(m.n) } : b;
  }
  O01NEEDMADE = O01NEEDMADE || new WeakSet();
  O01NEEDLIST = {
    data,
    real: REAL,
    shut: SHUT,
    counts,
    review: (n: Need) => reviewCount(n),
    lastRun: (n: Need) => lastRun(n),
    searches: (n: Need) => (REAL() ? searchesOf(data(APP), n).length : n.i === 0 ? 2 : 1),
    stopped: (n: Need) => dayShort(n.closed?.day),
    owners: (n: Need) => (n.own || []).map(b => asMe(b)),
    fromCrm,
    crmFacts: (n: Need) => {
      const b = requestOf(n);
      return b ? `${b.reference ? `Ref ${b.reference} · ` : ""}Start ${startOf(b)}` : "";
    },
    ticked,
    open: openNeed,
    close: askClose,
    reopen: reopenNeeds,
    pause: setPause,
    snapshot
  };
  reg("o01-needs", {
    title: "Needs",
    icon: "briefcase",
    nav: "o01-needs",
    states: [
      ["loaded", "Cards"],
      ["table", "Table"]
    ],
    acts: (K: App) =>
      `<button class="btn pri" data-go="o01-newneed">${K.ic("plus")}<span class="lbl">New need</span>${K.kbd("N")}</button>`,
    view: () => import("./needs/needs.tsx"),
    /* Escape clears the ticks of the table, after an open menu or window has closed */
    esc(K: App) {
      if (!ticked.size || NX.pop || document.querySelector('#view [aria-haspopup="menu"][aria-expanded="true"]'))
        return;
      ticked.clear();
      K.redraw();
      return true;
    },
    key(k: string, _e: KeyboardEvent, K: App) {
      if (k === "n") {
        K.go("o01-newneed");
        return true;
      }
    } /* N = New need */
  });

  /* ---------------- one need ---------------- */
  const Q: NeedPage = {
    tab: "",
    tabAuto: false,
    tabNeed: "",
    step: null,
    open: false,
    person: null,
    last: "",
    own: {},
    mem: {},
    rs: null,
    rsLine: null,
    scroll: {},
    hideSkipped: false,
    skipUndo: null
  };
  /* 4 Dec 12:05: the ticked people of a need survive a reload. Kept in AppStore "ui.table" under "need.ticks", per need; off with nostore=1 */
  const TK = () => {
    if (OFF) return null;
    const seed: { "need.ticks"?: { [needKey: string]: (string | number)[] } } = {};
    const db = AppStore.get("ui.table", seed, 1);
    return (db["need.ticks"] = db["need.ticks"] && typeof db["need.ticks"] === "object" ? db["need.ticks"] : {});
  };
  /* lane need-people (H1): in real mode a tick is stored by identity ("bo:<CRM id>" or "id:<id>") and found again wherever the person stands; a stored place ticks nobody
     in real mode (sample mode: places, as before). The page keeps its ticks as places of the moment (the table's own keys). */
  const tickSave = (K: App) => {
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
  const tickLoad = (K: App) => {
    const m = TK();
    if (!m || !Array.isArray(m[nkey(K)])) return;
    const L = m[nkey(K)],
      R = REAL(),
      ws: Set<string | number | null> = new Set(L.filter(isWho)),
      out = new Set<string | number>();
    if (ws.size)
      K.P.forEach((p, i) => {
        if (p && ws.has(whoOf(p))) out.add(i);
      });
    if (!R)
      L.filter(isPlace).forEach((i: string | number) => {
        if (K.P[+i]) out.add(+i);
      });
    T.state.tick = out;
  };
  /** draws the page again with what changed */
  const again = (K: App) => {
    tickSave(K);
    K.redraw();
  };
  /** the writer of a first criterion: one sentence, shown for review before it scores anyone (screen.ts) */
  const CWN = () => O01CW.CW.need;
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
  const nkey = (K: App) => {
    const X = data(K),
      n = X.open,
      i = X.needs.indexOf(n);
    return String(n && n.id != null ? n.id : i < 0 ? 0 : i);
  };
  const pget = (K: App, p: Person, f: "o01st" | "o01skip" | "o01seq" | "o01bd") =>
    OFF ? Q.mem[f + ":" + K.idx(p)] : p[f] && typeof p[f] === "object" ? p[f][nkey(K)] : undefined;
  const pput = (K: App, ids: number[], f: "o01st" | "o01skip" | "o01seq" | "o01bd", v: PersonMark) => {
    ids.forEach((i: number) => {
      const p: { [mark in typeof f]?: { [needKey: string]: PersonMark } } | undefined = K.P[i];
      if (!p) return;
      if (OFF) Q.mem[f + ":" + i] = v;
      else (p[f] = p[f] && typeof p[f] === "object" && !Array.isArray(p[f]) ? p[f] : {})[nkey(K)] = v;
    });
    if (!OFF) data(K).save("data");
  };
  /* REAL: the last event the app stored for person p on need n (its add, its skip), with its date; a dash when none is stored.
     Never a sentence of the built-in sample (LAST). */
  const atDay = (v: string | number | null | undefined) => {
    const d = typeof v === "number" || /^\d{4}-\d{2}-\d{2}/.test(String(v || "")) ? new Date(v ?? 0) : null;
    return d && !isNaN(d.getTime()) ? `${d.getDate()} ${MONS[d.getMonth()]} ${d.getFullYear()}` : "";
  };
  const lastOf = (K: App, n: Need, p: Person) => {
    const ev: [number, string][] = [],
      a = addedOf(n, p),
      s = skipOf(K, p);
    if (a && typeof a === "object" && atDay(a.at)) ev.push([new Date(a.at ?? 0).getTime(), "Added " + atDay(a.at)]);
    if (s?.at && atDay(s.at)) ev.push([new Date(s.at).getTime(), "Skipped " + atDay(s.at)]);
    return ev.length ? ev.sort((x, y) => y[0] - x[0])[0][1] : "—";
  };
  const stp = (K: App, p: Person) =>
    stepN(
      K,
      data(K).open,
      p,
      nkey(K)
    ); /* lane need-people (L2): the saved step, else the status stored with the add (a.s), else the stage */
  /* the last step set on a person (the client accepts them) fills the open need: its state "filled" with the day, and each of its searches
     stopped (a run going is stopped on the server, a schedule no longer runs); Reopen on the banner makes it run again */
  const fillNeed = (K: App) => {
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
  const setStat = (K: App, ids: number[], s: number) => {
    pput(K, ids, "o01st", s);
    if (s === STEPS.length - 1 && ids.length && !OFF) fillNeed(K);
  };
  /* Kept per person and per need (o01skip), like the status. */
  const skipOf = (K: App, p: Person) => skipN(K, data(K).open, p, nkey(K));
  const reasonText = (K: App, r: string | Partial<ReasonValue> | null | undefined) => {
    if (!r) return "";
    if (typeof r === "string") return r.trim();
    const M = data(K).model,
      nm = (id: string) => {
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
  function skipPeople(K: App, list: { i: number; reason?: string | Partial<ReasonValue> | null }[], quiet?: boolean) {
    /* list: [{ i, reason }] */
    const at = Date.now();
    list.forEach(x => pput(K, [x.i], "o01skip", { reason: reasonText(K, x.reason), at }));
    Q.skipUndo = { ids: list.map(x => x.i), at };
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
  function skipToast(K: App, msg: string) {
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
  function unskip(K: App, ids: number[]) {
    pput(K, ids, "o01skip", null);
  }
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
  const savedOnly = (n: Need) => !REAL() && !!n && !Array.isArray(n.people) && n.i !== 0 && (n.found || 0) > 0;
  /* The faults H1, H2, M1, M2, L2: the people of a need are kept by IDENTITY, never by their place in K.P (in real mode that list
     is the firm's database: it grows and changes order with every import). One identity per person in the whole app, the Inbox's (screen-inbox.ts whoOf):
     "bo:" + the CRM id, else "id:" + the person's id. What a need stores:
       n.people  identities (new) or places (old shape)   n.gone  identities (written in real mode) or places (written in sample mode, old shape)
       n.added   [{ id, s, sc, at }] (People, the person page) or a plain id: the person whose id (or identity) it names, once, with its status s
     A place applies in SAMPLE mode only (the sample's list never changes); in real mode a stored place is read as nothing: nobody is shown, hidden
     or ticked by a guess. Nothing here writes: a load reads the stored need as it is.
     O01NEEDPPL.of(n) is the ONE answer to "who are the people of this need now": the need page (table, counts, side bar, to review, the per-search
     count), the Dashboard, Home and Team (O01FIG.needCounts, screen-dash.ts) and the Needs list cards read it. */
  const whoOf = (p: Person) =>
    !p
      ? null
      : p.bo && p.bo.id != null && p.bo.id !== ""
        ? "bo:" + p.bo.id
        : p.id != null && p.id !== ""
          ? "id:" + p.id
          : null;
  const isWho = (v: string | number) => typeof v === "string" && /^(bo|id):./.test(v);
  const isPlace = (v: string | number) =>
    (typeof v === "number" && Number.isInteger(v) && v >= 0) || (typeof v === "string" && /^\d+$/.test(v));
  const keyN = (n: Need) => {
    const X = O01X,
      i = X && X.needs ? X.needs.indexOf(n) : -1;
    return String(n && n.id != null ? n.id : i < 0 ? 0 : i);
  };
  /* the added entry of person p on need n (any stored shape), or null */
  const addedOf = (n: Need, p: Person) => {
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
  const members = (K: App, n: Need) => {
    if (!n || !K || !K.P) return [];
    const R = REAL(),
      L = Array.isArray(n.people) ? n.people : !R && n.i === 0 ? null : [];
    const pl = new Set(),
      ws = new Set(),
      ids = new Set();
    if (L)
      L.forEach((v: string | number) => {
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
      gw: Set<string | number | null> = new Set(g.filter(isWho)),
      gp = new Set(R ? [] : g.filter(isPlace).map(Number)),
      out: number[] = [];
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
  const stepN = (K: App, n: Need, p: Person, key?: string) => {
    if (!p) return 0;
    const o =
      OFF && n === data(K).open
        ? Q.mem["o01st:" + K.idx(p)]
        : p.o01st && typeof p.o01st === "object"
          ? p.o01st[key == null ? keyN(n) : key]
          : undefined;
    if (o != null && !isNaN(+o)) return Math.max(0, Math.min(5, +o));
    /* a status the profile page kept for itself, before both pages shared one */
    const own = p.pf?.[String(n.i)]?.st;
    if (own != null) return own;
    const a = addedOf(n, p);
    if (a && typeof a === "object" && a.s != null && !isNaN(+a.s)) return Math.max(0, Math.min(5, +a.s));
    return pstOf(K, p);
  };
  /* New: a person still at the first step whom the last run of a search of need n found (its add carries that run), or a found person whose
     record names a search of this need with no run and no list of its own, as the Searches screen counts it (screen-searches.ts ownFound) */
  const newIn = (K: App, n: Need, p: Person) => {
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
  const skipN = (K: App, n: Need, p: Person, key: string) => {
    const s =
      OFF && n === data(K).open
        ? Q.mem["o01skip:" + K.idx(p)]
        : p.o01skip && typeof p.o01skip === "object"
          ? p.o01skip[key]
          : undefined;
    /* a person the profile page put out of the need for itself, before both pages shared one mark */
    if (s === undefined && p.pf?.[String(n.i)]?.out) return { reason: "", at: 0 };
    return s && typeof s === "object" ? s : null;
  };
  /* ONE function: the people of need n now. { places, who, all (members, skipped ones too), people (not skipped: the People tab's list), count, review } */
  const needPeople = (K: App, n: Need) => {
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
      places: people.map((p: Person) => K.idx(p)),
      who: people.map(whoOf),
      all,
      people,
      count: people.length,
      review: people.filter((p: Person) => stepN(K, n, p, k) === 0).length
    };
  };
  O01NEEDPPL = {
    who: whoOf,
    of: (n: Need) => needPeople(APP, n),
    step: (n: Need, p: Person) => {
      const K = APP;
      return K ? stepN(K, n, p) : 0;
    },
    isNew: (n: Need, p: Person) => {
      const K = APP;
      return !!K && newIn(K, n, p);
    },
    out: (n: Need, p: Person) => !!skipN(APP, n, p, keyN(n)),
    set: (p: Person, s: number, reason?: Partial<ReasonValue>) => {
      const K = APP,
        ids = [K.idx(p)];
      pput(K, ids, "o01skip", s < 0 ? { reason: reasonText(K, reason), at: Date.now() } : null);
      if (s >= 0) setStat(K, ids, s);
    }
  };
  const mine = (K: App) => {
    const n = data(K).open || {},
      m = members(K, n);
    return m.map(i => K.P[i]);
  };
  /* 4 Dec 14:10: the people figure of a need, the first figure of its funnel: its people on the page, or its saved figure for a sample
     need with no people of its own. The left menu (shell.ts line 14) shows it under the open need. */
  const peopleCount = (n: Need) => needPeople(APP, n).count;
  const reviewCount = (n: Need) => needPeople(APP, n).review;
  /* 4 Dec 14:10, for other screens (v3-dash): open a need by its key and go to its page.
     O01NEED.key(n) -> the key of a need (n.id, else "client|title"); O01NEED.open(key or place) -> true when opened;
     O01NEED.count(n) -> the people figure above */
  O01NEED = {
    key: (n: Need) => NKEY(n),
    navigationKey,
    count: (n: Need) => peopleCount(n || (O01X || {}).open),
    /* 6 Dec, for the side bar: the people of a need at Sourced (the filter "To review" opens), and the days left to a closing date by this page's own reckoning */
    review: (n: Need) => reviewCount(n || (O01X || {}).open),
    days: s => daysLeft(s),
    lastRun: (n: Need) => lastRun(n),
    /* yes-reason (Y8): true while a search of the need is running (this page's own rule: runOf of its searches) */
    running: (n: Need) => {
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
      if (!K || document.body.dataset.cur !== "o01-need") return;
      const X = data(K),
        n = X.open;
      if (n && n.state !== "filled" && !SHUT(n) && critOkN(X) && peopleCount(n) > 0) shared.O01CRGO = Date.now();
    },
    true
  );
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
  const dayShort = (v: string | null | undefined) => {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(v || ""));
    return m ? `${+m[3]} ${MONS[+m[2] - 1].slice(0, 3)}` : "";
  };
  const todayIso = () => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  };
  const outOf = (n: Need) => OUTS.find(x => x[0] === n.closed?.outcome) || OUTS[3];
  const closedText = (n: Need) => [outOf(n)[2], dayShort(n.closed?.day)].filter(Boolean).join(" · ");
  const meName = () => {
    const T = O01TEAM,
      m = T && typeof T.me === "function" ? T.me() : null,
      M0 = O01ME || {};
    return String((REAL() ? M0.name : m && m.n) || (m && m.n) || M0.name || "Signed-in person").trim();
  };
  const onNeedPage = () => document.body.dataset.cur === "o01-need";
  const redrawAll = (K: App) => {
    if (onNeedPage()) again(K);
    else K.redraw();
    if (O01SIDEBAR && O01SIDEBAR.sync) O01SIDEBAR.sync();
  };
  /* the list's exit: each card, table line and side bar line of the needs fades and lifts away, then the lists are drawn again (no motion when still) */
  function leave(K: App, ns: Need[], done: () => void) {
    const X = data(K),
      els: HTMLElement[] = [];
    ns.forEach((n: Need) => {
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
  function toastUndo(K: App, msg: string, undo?: NeedUndo[] | null) {
    const el = document.getElementById("toast");
    if (!el) return K.toast(msg);
    NX.undo = undo || null;
    el.innerHTML = `<span>${K.esc(msg)}</span>${undo ? `<button type="button" data-nx-undo>Undo</button>` : ""}`;
    el.classList.add("on");
    clearTimeout(NX.tt);
    NX.tt = setTimeout(() => el.classList.remove("on"), 6000);
  }
  function closeNeeds(K: App, ns: Need[], outcome: string, note: string | null | undefined) {
    const X = data(K),
      o = OUTS.find(x => x[0] === outcome);
    if (!o || !ns.length) return;
    const undo = ns.map((n: Need) => ({
        n,
        state: n.state,
        closed: n.closed,
        had: Object.hasOwn(n, "closed")
      })),
      day = todayIso(),
      at = new Date().toISOString(),
      by = meName();
    leave(K, ns, () => {
      ns.forEach((n: Need) => {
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
        ticked.delete(n);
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
  function reopenNeeds(K: App, ns: Need[]) {
    const X = data(K);
    if (!ns.length) return;
    const undo = ns.map((n: Need) => ({
      n,
      state: n.state,
      closed: n.closed,
      had: Object.hasOwn(n, "closed")
    }));
    ns.forEach((n: Need) => {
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
  function undoLast(K: App) {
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
  function setPause(K: App, ns: Need[], on: boolean) {
    const X = data(K);
    ns.forEach((n: Need) => {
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
  /* store.ts calls this rule (AppStore.rule) when a save of the
     needs ("x.needs") meets a newer stored version, before its three-way merge. It decides two fields of each need, state and closed, together:
     - this page closed or reopened the need itself (its open state or its close record differs from what it read): its state and record win whole;
     - else, the stored need is closed: the stored state and record win, whatever this page changed in its state; when this page had changed the
       state (a pause, a resume), the person is told in the toast "<need> was closed by <who> at <time>. Your change was not kept.";
     - else (the stored need is open): today's merge, which already takes the other tab's reopen when this page did not change the state.
     Every other field of a need, and every other need, keeps today's merge. A need is matched by its id, else by its title and client. Read through the
     data layer only (X.needOpen). Once the merged list is in place, a need whose open state changed is drawn again at once (Needs, its page, side bar). */
  const twin = (a: Need, b: Need) => {
    const F = AppStore && AppStore.NID;
    if (!a || !b || typeof a !== "object" || typeof b !== "object") return false;
    if (F && a[F] != null && b[F] != null)
      return a[F] === b[F]; /* run-chips (fourth read): two needs with uids are the same need only by uid */
    return a.id != null || b.id != null ? a.id === b.id : a.need === b.need && a.client === b.client;
  };
  const hhmm = (v: string | number | null | undefined) => {
    const d = new Date(v || "");
    return isNaN(d.getTime())
      ? ""
      : `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
  };
  function closeRule(base: Need[], mine: Need[], theirs: Need[]) {
    const X = O01X;
    if (!X || !X.needOpen || !Array.isArray(mine) || !Array.isArray(theirs)) return null;
    const sig = (n: Need) => (X.needOpen(n) ? "open" : JSON.stringify(n.closed || null)),
      lost: { need: string; by: string; at: string }[] = [];
    let moved = false;
    const find = (L: Need[] | null | undefined, n: Need, i: number) =>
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
     The one-time ids (data.ts gives each stored need without a uid one at load, X.uidNew): when that save meets another page's ids for the same
     old list, this page throws its own away and takes the stored ones (the list is never reordered, so place i of the old list is place i there). */
  function placesRule(base: Need[], mine: Need[], theirs: Need[]) {
    const after0 = closeRule(base, mine, theirs),
      ST = AppStore,
      X = O01X;
    if (!Array.isArray(mine) || !Array.isArray(theirs) || !ST || typeof ST.keepById !== "function") return after0;
    if (!Array.isArray(base)) base = [];
    const F = ST.NID,
      idOf = (n: Need) => (n && typeof n === "object" && n[F] != null ? n[F] : null),
      have = new Set(theirs.map(idOf).filter(v => v != null)),
      fresh = typeof ST.fresh === "function" ? ST.fresh() : X && X.uidNew instanceof Set ? X.uidNew : new Set();
    mine.forEach((m, i) => {
      const k = idOf(m);
      if (k == null || !fresh.has(k) || have.has(k) || !base[i] || idOf(base[i]) != null)
        return; /* only a need this page READ without a uid */
      /*
         When it already has a uid (another new page gave it first), this page takes that uid; else it gets this page's uid (the only field added). */
      const mineIds: Set<string | null> = new Set(mine.map(idOf).filter(v => v != null)),
        like = (x: Need) =>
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
  /* the items that name a need: a list (x.searches, x.tasks), the entries of x.inbox ({ c: { <conversation id>: { need, ... } } }, screen-inbox.ts) and
     the sequences of x.sequences ({ list: [{ need, ... }] }, screen-sequences.ts) */
  const itemsOf = (key: string, D: ItemDoc) =>
    Array.isArray(D)
      ? D
      : D && typeof D === "object"
        ? key === "x.inbox" && D.c && typeof D.c === "object"
          ? Object.values(D.c)
          : key === "x.sequences" && Array.isArray(D.list)
            ? D.list
            : []
        : [];
  const FOREIGN: Map<string, number> =
    new Map(); /* JSON of an item -> how many copies of it in this page's document came from the store (an item equal to one of the page's own: only the extra copies are foreign; equal copies are interchangeable) */
  function pointerRule(key: string) {
    return (base: ItemDoc, mine: ItemDoc) => {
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
  placesRule.ids = true; /* store.ts put(): every need leaves with a uid (fourth read) */
  placesRule.emptyBase = true;
  function navigationKey(n: Need) {
    return n?.uid ? "uid:" + n.uid : NKEY(n);
  }
  function findNeed(list: Need[], key: string, previous?: number | null) {
    const exact = list.findIndex((n: Need) => n && navigationKey(n) === key);
    if (exact !== -1) return exact;
    // Older selections used client and title. Prefer the saved position if it still matches.
    if (previous != null && list[previous] && NKEY(list[previous]) === key) return Number(previous);
    return list.findIndex((n: Need) => n && NKEY(n) === key);
  }
  const placeOf = (v: string | number | null | undefined) =>
    typeof v === "number" && Number.isInteger(v) && v >= 0
      ? v
      : typeof v === "string" && /^\d+$/.test(v)
        ? +v
        : null; /* a place written as a number or as a string like "3" */
  function placesAfter(map: Map<number, number | null>, len: number, added: Set<number>) {
    const K = APP,
      X = K ? data(K) : O01X,
      ST = AppStore;
    if (!X || !ST) return;
    const raw = ST.get("x.needs"),
      list = Array.isArray(raw) ? raw : [];
    const moved = [...map].some(([i, j]) => i !== j) || list.length !== len;
    if (!moved) return;
    /* only this page's own new needs carry a new place: no stored need is renumbered */
    map.forEach((j: number | null, i: number) => {
      const n = j == null ? null : list[j];
      if (added.has(i) && n && typeof n === "object" && Number.isInteger(n.i) && n.i !== j) n.i = j;
    });
    /* the items that name a need: a list (x.searches, x.tasks), the entries of x.inbox ({ c: { <conversation id>: { need, ... } } }, screen-inbox.ts) and
       the sequences of x.sequences ({ list: [{ need, ... }] }, screen-sequences.ts); only a document this page has read (one it never read is left as stored) */
    ["x.searches", "x.tasks", "x.inbox", "x.sequences"].forEach(key => {
      if (!ST.keys().includes(key)) return;
      const L = itemsOf(key, ST.get(key));
      if (!L.length) return;
      let ch = false;
      const skip = new Map(FOREIGN);
      L.forEach(s => {
        if (!s || typeof s !== "object" || ST.storedItem(key, s)) return;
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
      const P = UIP(); /* read from the store when no screen of this page read it yet (a stale key would stay stored) */
      if (P && P.cal && typeof P.cal === "object" && !ST.storedItem("ui.needpage", P.cal)) {
        const c: { [needKey: string]: boolean } = {};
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
  function closeMenu(back?: boolean) {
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
  function openMenu(K: App, anchor: Element, n: Need) {
    const was = NX.menu && NX.menu.anchor === anchor;
    closeMenu();
    if (was) return;
    const closed = SHUT(n),
      paused = n.state === "paused",
      el = document.createElement("div");
    const it = (k: string, ic: string, t: string) =>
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
  /* the popup (the app's standard popup: .o01ov is lifted to the top layer by shell.ts, its backdrop darkens and blurs the whole window) */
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
  function askClose(K: App, ns: Need[], back?: Element | null) {
    closeMenu();
    closePop();
    ns = ns.filter((n: Need) => n && !SHUT(n));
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
      const r: HTMLElement | null = w.querySelector("[data-nx-out]");
      if (r && NX.pop && NX.pop.el === w) r.focus({ preventScroll: true });
    }, 30);
  }
  function confirmPop(K: App) {
    const p = NX.pop;
    if (!p) return;
    const c: HTMLInputElement | null = p.el.querySelector("[data-nx-out]:checked");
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
  /* for the side bar (shell.ts): the same menu on a need's line */
  O01NEEDCLOSE = {
    menu: (anchor, n: Need) => {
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
    outcomes: OUTS.map(o => ({ id: o[0], label: o[1], short: o[2] })),
    said: n => (SHUT(n) ? { label: closedText(n), ours: outOf(n)[0] === "us" } : null)
  };
  /* On the need table the row shows the
     label beside the score, is greyed, ranks and sorts by score after every person who passes; the funnel counts are unchanged. */
  const GATE_WORD = "Fails a must-have";
  /* 0 every must-have is met, 1 one is to check, 2 one is failed: the order of the people before their score */
  const mustRankOf = (K: App, p: Person) => (K && p && data(K).scoreOf(p) != null ? data(K).model.mustRank(p) : 0);
  const failsGate = (K: App, p: Person) => mustRankOf(K, p) === 2;
  /** The must-haves with this status, by name. */
  const mustsOf = (K: App, p: Person, status: string) => {
    const { musts, read } = data(K).model;
    return musts
      .filter(c => read(p, c).status === status)
      .map(c => c.name)
      .join(", ");
  };
  /* data.ts sends "app:readings" { id } when a judged answer is saved on a person: the page draws again when it shows that person */
  window.addEventListener("app:readings", e => {
    const K = APP,
      d = (e instanceof CustomEvent && e.detail) || {};
    if (!K || !onNeedPage()) return;
    const p = K.P.find(q => q.id === d.id) || (typeof d.id === "number" ? K.P[d.id] : null);
    if (p && ranked(K).includes(p)) again(K);
  });
  /* Part C Step 0: the people of the need are ranked once per state of the list, never once per row. The ranking is kept
     with a key: the need, the number of people and of removed people, the confirmation, and the sum of the scores (a score change, a
     weight change or a new reading changes the order, and the key with it). RK.pos gives a person's place, RK.lp the place among the
     people not in CRM (the sample's "every third person is in CRM"), so a row never searches the list. */
  let RK: RankSet = { key: null, n: undefined, list: [], skipped: [], pos: new Map(), lp: new Map(), out: false };
  const rankOf = (K: App) => {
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
  const ranked = (K: App) => rankOf(K).list.slice();
  /* a removal is kept by identity in real mode ("bo:<CRM id>" or "id:<id>"); the sample keeps places, its list never changes */
  const drop = (K: App, ids: number[]) => {
    const n = data(K).open,
      add = REAL() ? ids.map(i => whoOf(K.P[i])).filter(w => w !== null) : ids;
    n.gone = [...new Set([...(n.gone || []), ...add])];
    data(K).save("needs");
  };
  const ownerOf = (K: App, n: Need, p: Person) => {
    const os = n.own || [],
      nm = Q.own[K.idx(p)];
    return (nm && os.find(o => o.n === nm)) || os[K.idx(p) % (os.length || 1)];
  };
  /* ---- one person of the open need, as the table and the panel say it ---- */
  const job = (p: Person) => (p.positions || [])[0] || {};
  /* the sample: every third person of the ranking is in the CRM */
  const sampleCrm = (p: Person) => (rankOf(APP).pos.get(p) || 0) % 3 === 1;
  const inCrm = (p: Person) => (REAL() ? !!p.bo?.id : sampleCrm(p));
  const isNew = (p: Person) => {
    const n = data(APP).open;
    if (REAL()) return newIn(APP, n, p);
    const i = rankOf(APP).lp.get(p) ?? -1;
    return i > -1 && i < (n.new || 5);
  };
  const seqOf = (p: Person) => {
    const v = pget(APP, p, "o01seq");
    return v ? (typeof v === "string" ? v : SEQS[0]) : "";
  };
  const crmOf = (p: Person) =>
    inCrm(p) || (REAL() ? !!sinceOf(p) : stp(APP, p) >= 5 || !!pget(APP, p, "o01bd")) ? "In CRM" : "Not in the CRM";
  const ownerNow = (p: Person): Member | undefined => {
    if (!REAL()) return asMe(ownerOf(APP, data(APP).open, p));
    const name = p.bo?.owner?.name;
    return name ? { n: name, i: meIni(name) } : undefined;
  };
  const addedDay = (p: Person) =>
    REAL() ? dayFull(p.added) || "Not stated" : sampleCrm(p) ? "1 December" : isNew(p) ? RUN0 : "Yesterday 07:00";
  const lastSaid = (p: Person) => (REAL() ? lastOf(APP, data(APP).open, p) : LAST[stp(APP, p)]);
  const education = (p: Person) => {
    const x = (p.education || [])[0] || {};
    return [x.school, [x.degree, x.field].filter(Boolean).join(", ")].filter(Boolean);
  };

  function columns(): Col<Person>[] {
    const X = data(APP),
      M = X.model;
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
        v: p => (skipOf(APP, p) ? "Skipped" : STEPS[stp(APP, p)])
      },
      { id: "title", g: "Profile", l: "Job title", w: 176, t: "text", v: p => job(p).title || "" },
      {
        id: "company",
        g: "Profile",
        l: "Company",
        w: 164,
        t: "enum",
        group: true,
        v: p => String(job(p).company || "").trim()
      },
      { id: "score", g: "Match", l: "Score", w: rankOf(APP).out ? 196 : 84, t: "num", v: p => X.scoreOf(p) },
      ...M.crit.map(
        (c): Col<Person> => ({
          id: `c-${c.id}`,
          g: "Match",
          l: c.name,
          w: c.must ? 116 : 108,
          t: c.must ? "enum" : "num",
          opts: c.must ? LVS : undefined,
          group: !!c.must,
          v: p => (X.scoreOf(p) == null ? null : c.must ? lvl(M.read(p, c)) : M.read(p, c).v)
        })
      ),
      { id: "exp", g: "Background", l: "Experience", w: 124, t: "num", u: "years", v: p => p.years_total ?? "" },
      { id: "edu", g: "Background", l: "Education", w: 200, t: "text", v: p => education(p).join(", ") },
      { id: "lang", g: "Background", l: "Languages", w: 190, t: "list", v: p => (p.languages || []).map(l => l.name) },
      { id: "skills", g: "Background", l: "Skills", w: 250, t: "list", v: p => p.skills || [] },
      {
        id: "seq",
        g: "Follow-up",
        l: "Sequence",
        w: 196,
        t: "enum",
        group: true,
        opts: ["In a sequence", "Not in a sequence"],
        v: p => (stp(APP, p) >= 2 || seqOf(p) ? "In a sequence" : "Not in a sequence")
      },
      {
        id: "crm",
        g: "Follow-up",
        l: "In CRM",
        w: 150,
        t: "enum",
        group: true,
        opts: ["In CRM", "Not in the CRM"],
        v: crmOf
      },
      {
        id: "owner",
        g: "Follow-up",
        l: "Owner",
        w: 84,
        t: "enum",
        group: true,
        quick: true,
        opts: REAL() ? undefined : (X.open.own || []).map(o => asMe(o).n),
        v: p => ownerNow(p)?.n || "No owner"
      },
      {
        id: "source",
        g: "Follow-up",
        l: "Source",
        w: 216,
        t: "enum",
        group: true,
        quick: true,
        opts: REAL() ? undefined : [...X.searches].map(s => SN(s)),
        v: p => SN(srcOfP(APP, X, p))
      },
      {
        id: "added",
        g: "Follow-up",
        l: "Added",
        w: 130,
        t: "enum",
        group: true,
        opts: REAL() ? undefined : [RUN0, "Yesterday 07:00", "1 December"],
        v: addedDay
      },
      { id: "last", g: "Follow-up", l: "Last activity", w: 200, t: "text", v: lastSaid }
    ];
  }
  const people = (n: number) => `${n} ${n === 1 ? "person" : "people"}`;
  const byScore = [{ k: "score", d: -1 }];
  const T: Model<Person> = tableModel<Person>({
    id: "need",
    title: "People",
    /* the file is named after the need */
    get file() {
      return `people-${String(data(APP).open?.need || "need")
        .toLowerCase()
        .replace(/[^\p{L}\p{N}]+/gu, "-")
        .replace(/^-|-$/g, "")}`;
    },
    noun: ["person", "people"],
    cols: columns,
    name: {
      l: "Name",
      g: "Person",
      w: 236,
      v: p => String(p.short || ""),
      q: p => [p.name, p.short, APP.city(p)].join(" ")
    },
    rows: () => {
      const { list, skipped } = rankOf(APP);
      return Q.step == null ? [...list, ...skipped] : list.filter(p => stp(APP, p) >= (Q.step ?? 0));
    },
    hidden: (p, f) =>
      Q.hideSkipped &&
      !!skipOf(APP, p) &&
      !f.some(x => x.c === "status" && x.op === "in" && [x.v].flat().includes("Skipped")),
    key: p => APP.idx(p),
    tie: (a, b) =>
      critOkN(data(APP)) ? mustRankOf(APP, a) - mustRankOf(APP, b) || (b.score ?? 0) - (a.score ?? 0) : 0,
    /* a skipped person is last in every sort; one who fails a must-have comes after all who pass in a sort by score */
    always: p => !!skipOf(APP, p),
    last: { col: "score", is: p => mustRankOf(APP, p) },
    open: id => {
      Q.person = Q.person === id ? null : Number(id);
      again(APP);
    },
    redraw: () => again(APP),
    edits: "status",
    edit: (ids, v, bulk) => setStatus(ids.map(Number), v, bulk),
    beforeEdit: (ids, v) => reasonBefore(ids.map(Number), v),
    remove: ids => drop(APP, ids.map(Number)),
    views: [
      { id: "all", name: "All people", ic: "users", st: { f: [], sort: byScore, group: null, hide: [] } },
      {
        id: "best",
        name: "Best matches",
        ic: "trophy",
        st: { f: [{ c: "score", op: "gte", v: "70" }], sort: byScore, group: null, hide: [] }
      },
      {
        id: "todo",
        name: "To contact",
        ic: "send",
        st: {
          f: [{ c: "status", op: "in", v: [STEPS[0], STEPS[1]] }],
          sort: byScore,
          group: null,
          hide: ["seq", "last"]
        }
      },
      { id: "flow", name: "By status", ic: "rows-3", st: { f: [], sort: byScore, group: "status", hide: [] } }
    ]
  });
  /** the people in the order the table shows them */
  const order = () => T.look().shown.map(p => APP.idx(p));
  const tickedIds = () => [...T.state.tick].map(Number);
  /** The step of these people. A step for many never moves a person backward: one who is already further keeps it. */
  function setStatus(ids: number[], v: string, bulk: boolean): string | undefined {
    const K = APP,
      to = STEPS.indexOf(v);
    if (v === "Skipped") {
      skipPeople(
        K,
        ids.map(i => ({ i })),
        true
      );
      return;
    }
    const back = ids.filter(i => K.P[i] && skipOf(K, K.P[i]));
    if (back.length) unskip(K, back);
    if (!bulk) {
      setStat(K, ids, to);
      return;
    }
    const mv = ids.filter(i => K.P[i] && stp(K, K.P[i]) < to),
      far = ids.length - mv.length;
    setStat(K, mv, to);
    return `${people(mv.length)} moved to ${v}${far ? `, ${far} already further` : ""}`;
  }
  /* Selecting and skipping ask for a reason (reason.ts): a window for the table, a line in the panel beside it. Nothing changes before it is saved. */
  async function reasonBefore(ids: number[], v: string): Promise<boolean> {
    const K = APP,
      X = data(K),
      n = X.open,
      up = STEPS.indexOf(v) === 1 ? ids.filter(i => K.P[i] && stp(K, K.P[i]) < 1) : [];
    if (!up.length) return true;
    const said = await O01REASON.ask(
      K,
      X,
      n,
      up.map(i => K.P[i]),
      "yes"
    );
    if (!Array.isArray(said)) return false;
    for (const r of said) O01REASON.save(n, r.person, "yes", r.reason);
    return true;
  }
  async function skipTicked() {
    const K = APP,
      X = data(K),
      n = X.open,
      ids = tickedIds();
    if (!ids.length) return;
    const said = await O01REASON.ask(
      K,
      X,
      n,
      ids.map(i => K.P[i]),
      "no"
    );
    if (!Array.isArray(said)) return;
    for (const r of said) O01REASON.save(n, r.person, "no", r.reason);
    skipPeople(
      K,
      said.map(r => ({ i: K.idx(r.person), reason: r.reason }))
    );
    for (const i of ids) T.state.tick.delete(i);
    again(K);
  }
  /** the reason written in the panel is saved: the person is selected or skipped, and the next one opens */
  function saveReason() {
    const K = APP,
      r = Q.rs,
      line = Q.rsLine;
    if (!r || !line || !O01REASON.valid(line.get())) return;
    const reason = line.get(),
      ids = order(),
      at = ids.indexOf(r.i);
    O01REASON.save(data(K).open, K.P[r.i], r.kind, reason);
    if (r.kind === "yes") setStat(K, [r.i], 1);
    else {
      skipPeople(K, [{ i: r.i, reason }], true);
      T.state.tick.delete(r.i);
    }
    Q.rs = null;
    Q.person = ids[at + 1] ?? ids[at - 1] ?? null;
    T.state.foc = Q.person;
    if (r.kind === "yes") K.toast(`Moved to ${STEPS[1]}, with your reason`);
    else skipToast(K, "Skipped, with your reason. The person stays in this need, status Skipped");
    again(K);
  }
  const askReason = (i: number, kind: "yes" | "no" | null) => {
    Q.rs = kind ? { i, kind, reason: null } : null;
    again(APP);
  };
  /** Puts people into a sequence. Those with no "yes" yet get the question of its reason first; a cancel adds nobody. */
  async function addToSequence(ids: number[], name = SEQS[0]) {
    const K = APP,
      X = data(K),
      n = X.open,
      free = ids.filter(i => !noContact(K.P[i])),
      kept = ids.length - free.length;
    if (kept) K.toast(`${kept} marked Do not contact: not added`);
    if (!free.length) return;
    /* oldest first: the newest choice of a person is the one that stays */
    const last = new Map(O01REASON.choices(n).map(c => [String(c.person), c.kind])),
      ask = free.filter(i => last.get(String(K.P[i].id ?? i)) !== "yes");
    if (ask.length) {
      const said = await O01REASON.ask(
        K,
        X,
        n,
        ask.map(i => K.P[i]),
        "yes",
        { sub: `${people(ask.length)}, into the sequence ${name}` }
      );
      if (!Array.isArray(said)) return again(K);
      for (const r of said) O01REASON.save(n, r.person, "yes", r.reason);
      const low = ask.filter(i => stp(K, K.P[i]) < 1);
      if (low.length) setStat(K, low, 1);
    }
    pput(K, free, "o01seq", name);
    K.toast(
      `${free.length === 1 ? "Added" : `${people(free.length)} added`} to the sequence ${name}. Nothing is sent: dry run`
    );
    again(K);
  }
  function addToCrm(ids: number[]) {
    if (REAL()) return APP.toast(NOWRITE);
    pput(APP, ids, "o01bd", true);
    APP.toast(
      ids.length === 1
        ? "Marked as added to the CRM: sample, the CRM is not reached from here"
        : `${people(ids.length)} marked as added to the CRM: sample`
    );
    again(APP);
  }
  function takeBackSkip(i: number) {
    unskip(APP, [i]);
    APP.toast("Skip undone");
    again(APP);
  }
  /** the person before or after the one in the panel */
  function stepPerson(by: number) {
    const ids = order(),
      i = ids.findIndex(x => x === Q.person);
    if (!ids.length) return;
    Q.person = ids[Math.max(0, Math.min(ids.length - 1, i + by))];
    T.state.foc = Q.person;
    again(APP);
  }
  /** what the states of the address show (?state=) */
  const STATES = (K: App): { [state: string]: Parameters<typeof T.set>[0] } => {
    const id = (i: number) => K.idx(ranked(K)[i]),
      three = () => new Set<Id>([id(0), id(2), id(3)]);
    return {
      cols: { menu: "cols" },
      ticked: { tick: three() },
      group: { group: "status" },
      sort2: { sort: [{ k: "status", d: -1 }, ...byScore], menu: "sort" },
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
      edit: { tick: three(), menu: "edit" },
      save: { f: [{ c: "status", op: "in", v: [STEPS[3], STEPS[4], STEPS[5]] }], menu: "save" },
      status: { menu: `st:${id(1)}` }
    };
  };
  const EASE = "cubic-bezier(.2,.8,.2,1)";
  /* The parts of the page. The address keeps the one that is open (?tab=), the keys 1 to 4 pick one, F folds the funnel (on People, F is
       the table's filter). */
  const TABS = [
    { id: "brief", l: "Brief", ic: "file-text" },
    { id: "people", l: "People", ic: "users" },
    { id: "searches", l: "Searches", ic: "search" },
    { id: "notes", l: "Notes", ic: "notebook-pen" }
  ];
  const isTab = (t: string | null) => TABS.some(x => x.id === t);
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
  const docId = (n: Need) => O01NEEDDOC.documentId(n) ?? NKEY(n);
  const noteList = (n: Need) => O01NEEDDOC.notes(docId(n));
  const noteCount = (n: Need) => O01NEEDDOC.count(docId(n));
  /* A search with no need belongs to no need page"): the searches of a need are those
     saved for it (s.need, its place in the list of needs). A search with no need is on no need page; in sample mode the two seed searches (no need
     written) are the sample need's, as on a fresh page. */
  /* the searches of a need: a draft (a search being set, written as soon as a seed is added) is not one of them yet */
  const searchesOf = (X: Needs, n: Need) => {
    const i = n ? X.needs.indexOf(n) : -1;
    return i < 0
      ? []
      : X.searches.filter(s => s && s.draft !== true && (s.need == null ? !REAL() && n.i === 0 : s.need === i));
  };
  /* a run of one of the need's searches found people who are not written into the need yet (the first run of a new need): they are on their way */
  const peopleComing = (X: Needs, n: Need) =>
    searchesOf(X, n).some(s => s.runId && +s.found > 0 && !s.runIn && String(s.runKey || "").startsWith("nn-"));
  /* REAL: never the stored n.last_run, which no run renews */
  const lastRun = (n: Need) =>
    REAL()
      ? dayTxt(
          lastRunAt(
            searchesOf(data(APP), n),
            needPeople(APP, n).all.map(p => p.foundAt)
          ) ?? ""
        )
      : n.last_run || "";
  /* A search line counts the people of the need's own list, the list the People tab, the six counters and the side bar count:
     a stored figure of the search (s.found, s.fresh) is never shown as people, so a search whose people are not in this mode's list says 0 people. */
  const srcOfP = (K: App, X: Needs, p: Person) =>
    REAL()
      ? p.src === "crm" || p.bo
        ? { name: "CRM", ic: "database" }
        : X.searches.find(s => s && p.search && s.name === p.search) || { name: "Not stated", ic: "circle-help" }
      : X.searches[(rankOf(K).pos.get(p) || 0) % 3 === 1 ? 1 : 0];
  function SN(s: Search | { name: string; ic: string }): string;
  function SN(s: null | undefined): null | undefined;
  function SN(s: Search | { name: string; ic: string } | null | undefined) {
    return O01SNAME ? O01SNAME(s) : s && s.name;
  } /* the name a stored search shows (data.ts O01SNAME) */
  const srcIs = (nm: string, s: Search) => nm === s.name || (nm === "CRM" && s.name === "CRM");
  const peopleOfSearch = (K: App, X: Needs, s: Search) =>
    s ? ranked(K).filter((p: Person) => srcIs(srcOfP(K, X, p).name, s)).length : 0;
  /* r12: the same count for a need that is not open (its list of people, the sample's every-third-person-in-CRM in list order), and the two for
     New search's list "Searches of this need" (screen.ts): O01NEEDSRCH.of(n), .people(n, s) */
  /* lane need-people (M2): the people of a need that is not open come from the one function (by identity, the added ones and removals read), the same list as its People tab */
  const peopleOfSearchN = (K: App, X: Needs, n: Need, s: Search) => {
    if (!s || !n) return 0;
    if (n === X.open) return peopleOfSearch(K, X, s);
    const NP = needPeople(K, n);
    const L = REAL() ? NP.people : NP.all;
    return REAL()
      ? L.filter((p: Person) => srcIs(srcOfP(K, X, p).name, s)).length
      : L.filter((p: Person, j: number) => X.searches[j % 3 === 1 ? 1 : 0] === s).length;
  };
  O01NEEDSRCH = {
    of: (n: Need) => {
      const K = APP;
      return K ? searchesOf(data(K), n) : [];
    },
    people: (n: Need, s: Search) => {
      const K = APP;
      return K ? peopleOfSearchN(K, data(K), n, s) : 0;
    }
  };
  /** no person and no search yet */
  const isDraft = (n: Need) =>
    !SHUT(n) && n.state !== "filled" && !peopleCount(n) && !(n.found ?? 0) && !searchesOf(data(APP), n).length;
  const pad2 = (v: number | string) => String(v).padStart(2, "0");
  const dayTxt = (v: string | undefined) => {
    const t = v ? new Date(v) : null;
    if (!t || isNaN(t.getTime())) return String(v || "");
    if (/^\d{4}-\d{2}-\d{2}$/.test(String(v)))
      return `${t.getDate()} ${MONS[t.getMonth()]}${t.getFullYear() === new Date().getFullYear() ? "" : " " + t.getFullYear()}`;
    const now = new Date(),
      d0 = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime(),
      diff = Math.round((d0(now) - d0(t)) / 864e5),
      hm = `${pad2(t.getHours())}:${pad2(t.getMinutes())}`;
    return diff === 0
      ? `Today ${hm}`
      : diff === 1
        ? `Yesterday ${hm}`
        : `${t.getDate()} ${MONS[t.getMonth()]}${t.getFullYear() === now.getFullYear() ? "" : " " + t.getFullYear()} ${hm}`;
  };
  /* What is typed in the Searches tab is this need's draft (O01SEARCHFOR, one per need, kept after a reload). Run search reads it in the
       tab (screen-need-search.ts); with nothing typed, it runs the criteria the need has.
       The key names this need only: NKEY is "client|title" for a need with no id, so two alike get the uid (else the place) added. */
  const SKEY = (n: Need) => {
    const k = NKEY(n),
      L = data(APP).needs;
    return L.filter(m => m && NKEY(m) === k).length < 2 ? k : `${k}#${n.uid ?? L.indexOf(n)}`;
  };
  const draftOf = (n: Need) => O01SEARCHFOR.draft(SKEY(n));
  /** the search criteria this need has, never another need's */
  const criteriaOf = (n: Need) =>
    data(APP)
      .groupsOf(n)
      .filter(x => x.inc.length || x.exc.length);
  const runSearch = (n: Need, text: string) => {
    const t = text.trim();
    if (!t && !criteriaOf(n).length) return;
    if (!O01NSX.run(t)) O01SEARCHFOR.run(SKEY(n), t);
  };
  /** starts a search that was never run and opens it; the click is the person's go for its criteria */
  const runNow = (n: Need, s: Search) => {
    const X = data(APP),
      at = X.searches.indexOf(s);
    if (!X.searchOK(s)) X.confirmSearch(s, n);
    O01SRGO?.(at);
    O01NSX.open(at);
  };
  /** a line of the Searches tab: how many people it brought, how many are new, and its state */
  const searchLine = (s: Search): { mine: number; fresh: number; found?: number; st: SearchState } => {
    const K = APP,
      X = data(K),
      mine = peopleOfSearch(K, X, s);
    if (!REAL())
      return {
        mine,
        fresh: ranked(K).filter(p => srcOfP(K, X, p).name === s.name && isNew(p)).length,
        st: { t: s.state || "Scheduled", tone: "mute", ic: "clock" }
      };
    return { mine, fresh: 0, found: s.run && typeof s.run === "object" ? foundOfS(s) : mine, st: stOfS(s) };
  };

  /** The six figures over the page, and where their people came from. */
  function figures(n: Need) {
    const K = APP,
      X = data(K),
      L = ranked(K),
      crm = L.filter(inCrm),
      at = (ps: Person[]) => STEPS.map((_, i) => ps.filter(p => stp(K, p) >= i).length),
      saved = savedOnly(n),
      c = saved ? counts(n) : at(L),
      cb = at(crm),
      cl = c.map((v, i) => v - cb[i]),
      /* in real mode the first figure is what the searches found: each one's own last count */
      ran = REAL() ? searchesOf(X, n).filter(s => s.run && typeof s.run === "object" && foundOfS(s) > 0) : [],
      found = ran.reduce((a, s) => a + foundOfS(s), 0),
      time = (s: Search) => Date.parse(s.at || "") || 0,
      newest = [...ran].sort((a, b) => time(b) - time(a))[0];
    if (found) c[0] = cl[0] = found;
    return { saved, c, cl, cb, found, by: ran.length, newest };
  }
  const setUrlTab = (t: string) => {
    const u = new URL(location.href);
    if (u.searchParams.get("tab") === t) return;
    u.searchParams.set("tab", t);
    history.replaceState(history.state, "", u);
  };
  /** opens a part of the page; each one keeps its own scroll */
  function pickTab(t: string) {
    if (t === Q.tab || !isTab(t)) return;
    const box = document.querySelector("#view .scr");
    if (box) Q.scroll[Q.tab] = box.scrollTop;
    Q.tab = t;
    Q.tabAuto = false;
    setUrlTab(t);
    again(APP);
    if (box) box.scrollTop = Q.scroll[t] || 0;
  }
  function fold(on = !UIP().fold) {
    UIP().fold = on;
    uipSave();
    again(APP);
  }
  /** the funnel is one line: folded by the person, or while a search is open in its tab */
  const isFolded = () => !!UIP().fold || (Q.tab === "searches" && O01NSX.fold());
  function pickStep(i: number | null) {
    Q.step = i === Q.step ? null : i;
    Q.person = null;
    Q.tab = "people";
    setUrlTab("people");
    again(APP);
  }
  /** what the page starts from at each drawing: the part of the page, and the state the address asks for */
  function enter(K: App, st: string) {
    const X = data(K),
      n = X.open,
      /* the people of a run of the timer join their need before the first visit to Searches */
      _joined = O01SRTAKE?.(K);
    if (!n) return null;
    keepOpen(X);
    if (Q.rs && Q.rs.i !== Q.person) Q.rs = null;
    const key = String(X.needs.indexOf(n)),
      filled = peopleCount(n) > 0 || peopleComing(X, n);
    if (Q.tabNeed !== key) {
      /* a need with people, or with people on their way, opens on them; an empty one on its Brief, with the ways to start */
      const asked = new URLSearchParams(location.search).get("tab");
      Q.tabNeed = key;
      Q.tabAuto = !isTab(asked);
      Q.tab = asked && isTab(asked) ? asked : filled ? "people" : "brief";
      Q.scroll = {};
      resetRequests();
    } else if (Q.tabAuto && Q.tab === "brief" && filled) Q.tab = "people";
    if (st !== Q.last) {
      const table = STATES(K)[st];
      Object.assign(Q, { last: st, open: st === "open", step: st === "step" ? 2 : null, own: {}, mem: {} });
      Q.person = st === "person" ? K.idx(ranked(K)[1]) : null;
      if (st !== "loaded") Q.tab = "people";
      T.set(table);
      if (!table) tickLoad(K);
    }
    /* a page that sends a person here opens them beside the table */
    if (Q.beside != null) Object.assign(Q, { tab: "people", person: Q.beside, beside: null });
    /* "To review" of the side bar: the people at the first step; read once, then gone from the address */
    const u = new URL(location.href);
    if (u.searchParams.get("filter") === "review") {
      u.searchParams.delete("filter");
      history.replaceState(history.state, "", u);
      Object.assign(Q, { tab: "people", step: null, person: null });
      T.state.f = [{ c: "status", op: "in", v: [STEPS[0]] }];
      T.state.q = "";
    }
    setUrlTab(Q.tab);
    return n;
  }
  /** a new visit of the page: no writer and no start window is left open */
  function arrive() {
    O01NSX.enter();
    Object.assign(CWN(), { st: "edit", props: [], reason: "" });
  }
  const setNeutral = (v: number) => {
    const X = data(APP);
    X.model.S.neutral = v;
    X.model.apply();
    X.save("model");
    if (!OFF) X.save("data");
    again(APP);
  };
  const setState = (n: Need, on: "running" | "paused") => {
    n.state = on;
    data(APP).save("needs");
    APP.toast(on === "paused" ? "Need paused: its searches stop" : "Need open: its searches run again");
    again(APP);
  };
  const stopNeed = (n: Need) => {
    stopRun(searchesOf(data(APP), n).find(s => runOf(s)));
    again(APP);
  };
  /** the calibration was offered once for this need */
  const calibrated = (n: Need) => UIP().cal[String(data(APP).needs.indexOf(n))];
  const calibrate = (n: Need) => {
    UIP().cal[String(data(APP).needs.indexOf(n))] = true;
    uipSave();
    APP.go("o01-criteria");
  };

  reg("o01-need", {
    title: "Need",
    icon: "briefcase",
    nav: "o01-need",
    states: [
      ["loaded", "People of the need"],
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
    crumbs: (K: App) => {
      const n = data(K).open;
      if (!n) return `<a data-go="o01-needs">Needs</a>`;
      return `<a data-go="o01-needs">Needs</a>${K.ic("chevron-right")}${n.client && n.client !== "No client" ? `<a data-go="o01-client" data-arg="client=${K.esc(encodeURIComponent(n.client))}" data-tip="Open the page of the client">${K.esc(n.client)}</a>${K.ic("chevron-right")}` : ""}<b>${K.esc(n.need)}</b>`;
    },
    acts: (K: App) =>
      `<button class="btn" data-go="o01-criteria">${K.ic("sliders-horizontal")}<span class="lbl">Calibrate</span></button><button class="btn pri" data-go="o01-search">${K.ic("plus")}<span class="lbl">New search</span></button>`,
    view: () => import("./need/need.tsx"),
    esc(K: App) {
      if (Q.rs) {
        askReason(Q.rs.i, null);
        return true;
      }
      /* an open window or menu of the page takes the key itself */
      if (document.querySelector("#view dialog[open], #view [popover]:popover-open")) {
        if (!T.state.menu) return;
        T.menu(null);
        return true;
      }
      if (Q.tab === "searches" && O01NSX.esc(K)) return true;
      if (T.state.menu) return T.esc();
      if (Q.person != null) {
        Q.person = null;
        again(K);
        return true;
      }
      return T.esc();
    },
    key(k: string, e: KeyboardEvent, K: App) {
      if (!data(K).open) return;
      if (k === "n" && e.shiftKey) {
        /* on the Brief, the document adds the note itself */
        if (Q.tab === "brief") return true;
        e.preventDefault();
        pickTab("notes");
        one(document, "#view [data-s-notein]")?.focus();
        return true;
      }
      if (/^[1-4]$/.test(k) && !e.shiftKey) {
        pickTab(TABS[+k - 1].id);
        return true;
      }
      if (k === "f" && Q.tab !== "people") {
        fold();
        return true;
      }
      if (Q.tab !== "people") return;
      const p = Q.person == null ? null : K.P[Q.person];
      if (p && Q.person != null && (k === "s" || k === "x") && !skipOf(K, p)) {
        e.preventDefault();
        askReason(Q.person, k === "s" ? "yes" : "no");
        return true;
      }
      if (p && (k === "j" || k === "k")) {
        stepPerson(k === "j" ? 1 : -1);
        return true;
      }
      if (k === "/") {
        e.preventDefault();
        one(document, "#view [data-t-q]")?.focus();
        return true;
      }
      return T.key(k, e);
    }
  });

  return {
    Q,
    T,
    data,
    again,
    enter,
    arrive,
    figures,
    STEPS,
    SIC,
    STONE,
    SEQS,
    LV,
    EV,
    NOWRITE,
    TABS,
    job,
    inCrm,
    isNew,
    seqOf,
    ownerNow,
    addedDay,
    lastSaid,
    education,
    sinceOf,
    noContact,
    addedToCrm: (p: Person) => !!pget(APP, p, "o01bd"),
    stepOf: (p: Person) => stp(APP, p),
    skipped: (p: Person) => skipOf(APP, p),
    skippedCount: () => rankOf(APP).skipped.length,
    ranked: () => ranked(APP),
    failsGate: (p: Person) => failsGate(APP, p),
    mustRankOf: (p: Person) => mustRankOf(APP, p),
    mustsOf: (p: Person, status: string) => mustsOf(APP, p, status),
    lvl,
    sourceOf: (p: Person) => srcOfP(APP, data(APP), p),
    nameOf: (s: Search | { name: string; ic: string }) => SN(s),
    order,
    tickedIds,
    skipTicked,
    askReason,
    saveReason,
    addToSequence,
    addToCrm,
    takeBackSkip,
    stepPerson,
    asMe,
    shut: SHUT,
    isDraft,
    setState,
    stopNeed,
    closeNeed: (n: Need, back: Element) => askClose(APP, [n], back),
    reopen: (n: Need) => reopenNeeds(APP, [n]),
    critOk: (n: Need) => critOwn(n) && data(APP).critOK(),
    critOwn,
    writer: CWN,
    setNeutral,
    peopleCount,
    searchesOf: (n: Need) => searchesOf(data(APP), n),
    runOf,
    noteCount,
    noteList,
    docId,
    dayTxt,
    runs: () =>
      REAL()
        ? []
        : [
            { day: RUN0, n: 5 },
            { day: "Yesterday 07:00", n: 2 },
            { day: "Tuesday 07:00", n: 0 },
            { day: "Monday 07:00", n: 3 }
          ],
    SKEY,
    draftOf,
    criteriaOf,
    runSearch,
    runNow,
    searchLine,
    pickTab,
    fold,
    isFolded,
    pickStep,
    calibrated,
    calibrate
  };
}
