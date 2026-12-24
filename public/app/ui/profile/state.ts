/* The page of a person in a need: who is on it, their place among the people of the need, and what is open on it. */
import type { App, Person } from "../../../../src/screen-types.ts";
import { data, idx, isReal } from "../people/members.ts";
import { readRecord } from "../person/record.ts";
import type { LineApi, Reason } from "../reason.ts";
import { O01NEEDPAGE as P, O01NEEDPPL } from "../screen-need.ts";
import { quoteOf } from "./marks.ts";

export type Tab = "score" | "activity" | "messages" | "crm" | "notes";
export const S: {
  last: string;
  tab: Tab;
  /** the criterion whose passages are marked */
  pick: string | null;
  /** the criteria that are unfolded */
  open: Set<string>;
  /** the reason that is asked before a yes or a no is saved */
  ask: { kind: "yes" | "no"; reason: Reason | null } | null;
  line: LineApi | null;
  /** the window of the sequences */
  sheet: boolean;
  /** the page went on to this person by itself or with J and K: it says so once */
  next: boolean;
  /** where the person stood before they left the list (skipped) */
  at: number;
} = {
  last: "",
  tab: "score",
  pick: null,
  open: new Set(),
  ask: null,
  line: null,
  sheet: false,
  next: false,
  at: 0
};

/** the people of the open need in the order of their score, the skipped ones left out */
export const people = (K: App) => {
  const { open } = data(K);
  return open ? O01NEEDPPL.of(open).people : [];
};

/** ?p= is the place of the person in the list of all; without it the state of the address says who */
export function personOf(K: App): Person | null {
  if (!data(K).open) return null;
  const asked = K.arg("p"),
    given = asked == null ? null : K.P[Number(asked)];
  if (given) return given;
  const list = people(K),
    first = list.find(p => p === K.P[3]) ?? list[0],
    state = K.state();
  if (state === "crm" && !isReal(K)) return list[1] ?? first;
  if (state === "next") return list[list.indexOf(first) + 1] ?? first;
  return first ?? null;
}

/** their place, and who comes before and after */
export function around(K: App, p: Person) {
  const list = people(K),
    at = list.indexOf(p);
  if (at > -1) S.at = at;
  return { at, of: list.length, before: list[S.at - 1], after: at > -1 ? list[at + 1] : list[S.at] };
}

const fresh = () => Object.assign(S, { pick: null, open: new Set(), ask: null, sheet: false, next: false });
export function enter(K: App, state: string, p: Person) {
  void readRecord(K, p);
  const now = `${state}:${idx(K, p)}`;
  if (now === S.last) return;
  fresh();
  S.last = now;
  S.tab = state === "messages" || state === "crm" || state === "notes" ? state : "score";
  S.next = state === "next";
  if (state === "evidence") {
    const { scored } = data(K).model;
    S.pick = (scored.find(c => quoteFor(K, p, c.id)) ?? scored[0])?.id ?? null;
  }
}
/** goes on to a person of the list; the part that is open on the right stays */
export function show(K: App, p: Person | undefined) {
  if (!p) return false;
  const i = idx(K, p);
  fresh();
  S.next = true;
  S.last = `${K.state()}:${i}`;
  K.go("o01-profile", null, `p=${i}`);
  return true;
}
export function back(K: App, p: Person) {
  if (P.Q.person != null) P.Q.person = idx(K, p);
  K.go("o01-need");
}

/** the words of the profile the reading of a criterion rests on */
export function quoteFor(K: App, p: Person, id: string | null) {
  const { model } = data(K),
    c = model.crit.find(x => x.id === id),
    r = c && model.read(p, c);
  return !r || r.pending || r.status === "not_stated" ? null : quoteOf(r.ev);
}
export function pick(K: App, id: string | null) {
  S.pick = S.pick === id ? null : id;
  K.redraw();
}
export function tab(K: App, to: Tab) {
  S.tab = to;
  K.redraw();
}

/** Escape does one thing at a time: the reason, then the marks, then back to the people of the need */
export function esc(K: App) {
  if (document.querySelector("#view dialog[open], #view [popover]:popover-open")) return;
  const p = personOf(K);
  if (S.ask || S.pick) {
    if (S.ask) S.ask = null;
    else S.pick = null;
    K.redraw();
  } else if (p) back(K, p);
  else K.go("o01-need");
  return true;
}
