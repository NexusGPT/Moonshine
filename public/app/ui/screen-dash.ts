/* The dashboard of the team's pipeline, for a team lead (view o01-dash). Home is the dashboard of one person; this one is the team.
   A click on a figure or a row opens a panel beside the page with the people or the needs behind it.
   This file holds the figures, the state and what each control does (DASH); dash/ draws them, and is read when the person opens the screen. */
import type { App, Member, Need, Needs, Person } from "../../../src/screen-types.ts";
/** the panel beside the page: what it lists (k) and which one (a) */
export type Panel = { k: string; a: string | number };
/** what one person chose */
type Mine = { per: string; client: string; split?: string; member?: string };
type Doc = { by: { [user: string]: Mine } };
/** a member as the Dashboard counts them: a lead has every need of the team, as on the Team screen */
type Dasher = Member & { lead?: boolean };
type Added = Extract<NonNullable<Need["added"]>[number], object>;
/** the people of a need, each with the step they are at, and how many reached each step */
type Counted = { people: { p: Person; step: number }[]; c: number[] };
/** the counts the other screens read */
type Fig = {
  version: number;
  needCounts(K: App, n: Need): number[];
  replied(K: App, needs: Need[]): number;
  memberCounts(K: App, b: Member): number[];
  interviews(K: App, needs?: Need[]): number;
};

import { O01NEEDSHUT, O01X } from "./data.ts";
import { daysLeft } from "./need-dates.ts";
import { byWeek, weeksIn } from "./needs/angles.ts";
import { repliesByNeed } from "./replies-waiting.ts";
import { O01INBOX } from "./screen-inbox.ts";
import { O01NEED, O01NEEDPPL } from "./screen-need.ts";
import { O01TEAM, ownsNeed } from "./screen-team.ts";
import { shared } from "./shared.ts";
import { AppStore } from "./store.ts";
import { APPWORDS } from "./words.ts";

/** The funnel has four colours: with more than four clients, the three with the most people and the others together. */
export function fourLayers(of: { name: string; v: number[] }[]) {
  if (of.length <= 4) return of;
  const by = [...of].sort((a, b) => b.v[0] - a.v[0]),
    rest = by.slice(3);
  return [
    ...by.slice(0, 3),
    { name: `${rest.length} other clients`, v: rest[0].v.map((_, i) => rest.reduce((a, x) => a + x.v[i], 0)) }
  ];
}

export let O01FIG: Fig;
export let DASH: ReturnType<typeof model>;

/** What this file did when the page loaded: main.ts calls it once, in the page's order. */
export function start() {
  DASH = model();
}

function model() {
  let XX: Needs | undefined;
  const data = (K: App) => {
    if (XX) return XX;
    if (!shared.O01) throw new Error("the needs document is not built yet");
    return (XX = shared.O01(K));
  };
  /* the six stage names of the settings (ui/words.ts) and their short forms; a person's step is kept as its number 0 to 5 */
  const STEPS: string[] = APPWORDS.stages,
    SHORT = STEPS.map((_, i) => APPWORDS.short(i));
  const SIC = ["search", "bookmark", "send", "reply", "video", "file-check-2"],
    STONE = ["mute", "ink", "sky", "warn", "good", "info"];
  const KEYS: ("found" | "kept" | "contacted" | "replied" | "interview" | "submitted")[] = [
    "found",
    "kept",
    "contacted",
    "replied",
    "interview",
    "submitted"
  ];
  /* what a figure counts: every person of the needs, or the ones added in the last seven days. Only the add of a person carries a date
   (a change of status keeps none), so no other period is offered. */
  const PER: [string, string][] = [
    ["all", "So far"],
    ["week", "Added this week"]
  ];
  /* what a person chose: one document "ui.dash", one entry per signed-in person */
  const who = () => {
    const id = AppStore.me?.()?.userId;
    return id ? `u${id}` : "anon";
  };
  const doc = (): Doc => AppStore.get("ui.dash", { by: {} }, 1);
  const mine = (): Mine => {
    const d = doc();
    d.by = d.by || {};
    return d.by[who()] || (d.by[who()] = { per: "all", client: "" });
  };
  const persist = () => {
    const m = mine();
    m.per = D.per;
    m.client = D.client;
    m.split = D.split;
    m.member = D.member;
    AppStore.save("ui.dash");
  };

  /* The people of a need and their steps come from the need page's one function (O01NEEDPPL, screen-need.ts), so the Dashboard, Home and Team
   say what the need's People tab lists */
  const isAdded = (a: NonNullable<Need["added"]>[number]): a is Added => !!a && typeof a === "object";
  /** who was added to a need in the last seven days */
  const addedThisWeek = (n: Need) =>
    new Set(
      (n.added || []).filter(isAdded).flatMap(a => {
        const who = a.who || a.id;
        return who && byWeek([a.at ?? ""], Date.now(), 1)[0] ? [who] : [];
      })
    );
  /** how many people reached each step */
  const reach = (people: Counted["people"]) => STEPS.map((_, i) => people.filter(x => x.step >= i).length);
  const countNeed = (n: Need, per: string): Counted => {
    const { people, saved } = O01NEEDPPL.of(n),
      week = per === "week" ? addedThisWeek(n) : null,
      at = people
        .filter(p => !week || week.has(p.id) || week.has(O01NEEDPPL.who(p) || ""))
        .map(p => ({ p, step: O01NEEDPPL.step(n, p) }));
    /* a sample need holds its figures only, with no people */
    return {
      people: at,
      c: saved && !week ? KEYS.map(k => Number(n[k]) || 0) : reach(at)
    };
  };
  /* what one draw has read already: every section and the panel ask for the same needs. read() starts it afresh */
  let kept = new Map<Need, { [per: string]: Counted }>(),
    replies: { [need: number]: number } = {};
  const counted = (n: Need, per: string) => {
    const of = kept.get(n) ?? {};
    of[per] ??= countNeed(n, per);
    kept.set(n, of);
    return of[per];
  };
  const cnt = (n: Need, per: string) => counted(n, per).c;
  /** each step's count over some needs */
  const add = (of: number[][]) => STEPS.map((_, i) => of.reduce((a, c) => a + c[i], 0));
  const sumOf = (needs: Need[], p: string) => add(needs.map(n => cnt(n, p)));

  /* ---- state of the screen ---- */
  const D: {
    client: string;
    split: string;
    member: string;
    last: string;
    per: string;
    pn: Panel | null;
    run: number;
    closed: number;
  } = {
    client: "",
    split: "client",
    member: "",
    last: "",
    per: "all",
    pn: null,
    run: 0 /* goes up when the figures are new: the counts run up again */,
    closed: 0
  };

  /* ---- figures ---- */
  const per = () => (D.per === "week" ? "week" : "all");
  /* read once per draw */
  let TM: Dasher[] = [];
  /* the Team screen's members (its lead first), then an owner of a need who is not one of them */
  const readTeam = (K: App): Dasher[] => {
    if (!O01X.real) return K.T.members;
    const ms: Dasher[] = O01TEAM.rows(K).map(m => ({ ...m.b, lead: m.b.partner })),
      names = new Set(ms.map(m => m.n));
    for (const o of O01X.needs.flatMap(n => n.own || []))
      if (!names.has(o.n)) {
        names.add(o.n);
        ms.push(o);
      }
    return ms;
  };
  const isOwn = (n: Need, b: Dasher | null) => !!b && ownsNeed(n, b.n, !!b.lead);
  const owned = (X: Needs, b: Dasher | null) => X.needs.filter(n => isOwn(n, b));
  /** the clients that have an open need, in the order of the needs */
  const clients = (X: Needs) => [...new Set(X.needs.map(n => n.client))];
  /* the replies that wait on the needs a member owns */
  const waitsOf = (needs: Need[]) => needs.reduce((a, n) => a + (replies[n.i] || 0), 0);
  const waits = (X: Needs) => TM.map(b => waitsOf(owned(X, b)));
  const ini = (n: string) =>
    String(n || "")
      .split(/\s+/)
      .filter(Boolean)
      .map(w => w[0])
      .join("")
      .slice(0, 2)
      .toUpperCase();
  const youB = (K: App, b: Member) => {
    if (!b || !b.me) return b;
    const n = youN(K, b);
    return n && n !== b.n ? { ...b, n, i: ini(n) } : b;
  };
  const youN = (K: App, b: Member) => {
    if (!b || !b.me) return b ? b.n : "";
    return O01TEAM.me()?.n || K.H?.member || b.n;
  };
  O01FIG = {
    version: 1,
    needCounts: (_K: App, n: Need) => countNeed(n, "all").c,
    replied: (_K: App, needs: Need[]) => (needs || []).reduce((a, n) => a + countNeed(n, "all").c[3], 0),
    memberCounts: (_K: App, b: Member) => add(owned(O01X, b).map(n => countNeed(n, "all").c)),
    interviews: (_K: App, needs?: Need[]) => (needs || O01X.needs).reduce((a, n) => a + countNeed(n, "all").c[4], 0)
  };
  /** the people who wait for an answer, in the needs counted now */
  const waiting = (K: App, X: Needs) => (D.client || D.member ? waitsOf(X.needs) : O01INBOX.waitingIds(K).length);

  /* the colours of the drawings: they are in dash.css, taken from the painting */
  const PAL = ["var(--c0)", "var(--c1)", "var(--c2)", "var(--c3)"],
    SCOL = ["var(--s0)", "var(--s1)", "var(--s2)", "var(--s3)", "var(--s4)", "var(--s5)"];
  const byClient = (X: Needs) => clients(X).map(name => ({ name, needs: X.needs.filter(n => n.client === name) }));
  /** the people who came from the CRM, at each step */
  const crmOf = (needs: Need[], p: string) =>
    reach(needs.flatMap(n => counted(n, p).people.filter(x => x.p.src === "crm" || !!x.p.bo)));
  /** how many people stand at each step now, from how many reached it */
  const now = (c: number[]) => c.map((v, i) => Math.max(0, v - (c[i + 1] || 0)));
  /** the needs whose closing day is between `from` and `to` days away, the first to close first */
  const closing = (needs: Need[], from: number, to: number) =>
    needs
      .filter(n => {
        const d = daysLeft(n.closes);
        return d != null && d >= from && d <= to;
      })
      .sort((a, b) => (daysLeft(a.closes) ?? 0) - (daysLeft(b.closes) ?? 0));
  const closingSoon = (needs: Need[]) => closing(needs, 0, 10);
  const pastClosing = (needs: Need[]) => closing(needs, -Infinity, -1);
  /** the people added in each of the last eight weeks */
  const weeks = (needs: Need[]) =>
    needs.map(n => weeksIn(n, !!O01X.real)).reduce((a, by) => a.map((v, i) => v + by[i]), Array(8).fill(0));
  function setState(st: string) {
    const m = st === "loaded" ? mine() : null; /* the plain dashboard opens as the person left it */
    D.client = m?.client || "";
    D.split = m?.split || "client";
    D.member = m?.member || "";
    D.last = st;
    D.per = st === "period" ? "week" : m?.per || "all";
    D.pn = st === "step" ? { k: "step", a: 1 } : st === "member" ? { k: "member", a: 1 } : null;
    D.run++;
  }
  /** The needs the dashboard counts now: the open ones of the client chosen. Null while no need exists. */
  function read(K: App, st: string): Needs | null {
    const X0 = data(K);
    TM = readTeam(K);
    kept = new Map();
    replies = repliesByNeed(K);
    if (X0.real && !X0.count(X0.needs)) return null;
    if (st !== D.last) setState(st);
    /* a member who left the team filters nothing */
    const b = TM.find(m => m.n === D.member) ?? null;
    if (!b) D.member = "";
    const in_ = (n: Need) => (!D.client || n.client === D.client) && (!b || isOwn(n, b));
    /* which needs are open is the Needs page's rule (data.ts O01NEEDSHUT) */
    const all = X0.needs.filter(in_),
      X = { ...X0, needs: all.filter(n => O01NEEDSHUT.open(n)) };
    D.closed = all.length - X.needs.length;
    /* a panel closes with its row: the need closed, the client has no open need left, the member left the team */
    const rows: { [k: string]: unknown[] } = { need: X.needs, client: clients(X), member: TM };
    if (D.pn && rows[D.pn.k] && !rows[D.pn.k][+D.pn.a]) D.pn = null;
    return X;
  }

  /* ---- what each control does ---- */
  /* new figures: the counts run up again, and the panel closes */
  const recount = (K: App) => {
    D.pn = null;
    D.run++;
    persist();
    K.redraw();
  };
  const close = (K: App) => {
    D.pn = null;
    K.redraw();
  };
  const does = {
    close,
    /** opens the panel of a figure; the same figure again closes it */
    pick(K: App, k: string, a: string | number) {
      D.pn = D.pn?.k === k && D.pn.a === a ? null : { k, a };
      K.redraw();
    },
    period(K: App, p: string) {
      D.per = p;
      recount(K);
    },
    client(K: App, name: string) {
      D.client = name;
      recount(K);
    },
    /** counts only the needs a member owns; "" counts everyone's */
    member(K: App, name: string) {
      D.member = name;
      recount(K);
    },
    split(K: App, s: string) {
      D.split = s;
      persist();
      K.redraw();
    },
    person: (K: App, i: number) => K.go("o01-person", `p=${i}`),
    need(K: App, n: Need) {
      O01NEED.open(data(K).needs.indexOf(n));
    }
  };

  /* the panel lies over the page here, as in dash.css */
  const SMALL = window.matchMedia("(max-width: 1023px)");

  shared.SCREENS = shared.SCREENS || {};
  shared.SCREENS["o01-dash"] = {
    title: "Dashboard",
    icon: "layout-dashboard",
    nav: "o01-dash",
    states: [
      ["loaded", "The team"],
      ["step", "A funnel step, panel beside"],
      ["member", "A member, panel beside"],
      ["period", "This week"]
    ],
    crumbs: () => "<b>Dashboard</b>",
    view: () => import("./dash/dashboard.tsx"),
    esc(K: App) {
      if (!D.pn) return;
      close(K);
      return true;
    }
  };

  return {
    ...does,
    D,
    SMALL,
    STEPS,
    SHORT,
    SIC,
    STONE,
    PER,
    read,
    data,
    team: () => TM,
    per,
    cnt,
    sumOf,
    counted,
    replies: () => replies,
    owned,
    clients,
    byClient,
    crmOf,
    now,
    closingSoon,
    pastClosing,
    weeks,
    PAL,
    SCOL,
    waits,
    waiting,
    youB,
    youN
  };
}
