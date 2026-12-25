/* The clients of the side bar and what waits on their needs. One line per client of the person; a client folds on its needs.
   Both come from what the app already holds: X.needs (each with its client), and X.clients for a client with no need yet.
   Kept for the person: the open clients and the scroll place (X.ui in real mode; the visit's session storage in sample mode). */
import { APP } from "../../_kit/app.ts";
import type { App, Need } from "../../../../src/screen-types.ts";
import { repliesByNeed } from "../replies-waiting.ts";
import { O01NEED } from "../screen-need.ts";
import { data } from "../search/state.ts";
import { shared } from "../shared.ts";

/** A need as the side bar lists it: its people to review, its replies waiting, whether it closes within 3 days, what waits in all. */
export type SbNeed = { n: Need; key: string; rv: number; rp: number; so: boolean; w: number; dot: string };
/** A client of the side bar with its needs. */
export type SbClient = { name: string; needs: SbNeed[]; w: number };

export const NO_CLIENT = "No client";
const clientOf = (n: Need) => String(n.client || "").trim() || NO_CLIENT;
const closing = (day: string) => {
  const d = O01NEED.days(day);
  return d != null && d >= 0 && d <= 3;
};

/** the open needs only: a closed need is under Closed on the Needs page */
export const openCount = (K: App) => {
  const X = data(K);
  return (X.needs || []).filter((n, i) => X.needOpen(n) && !X.isHidden(X.needs, i)).length;
};

/** The clients: most recent need first (a need made later stands later in X.needs), by name in the sample. */
export function clients(K: App): SbClient[] {
  const X = data(K),
    replies = repliesByNeed(K),
    by = new Map<string, Need[]>(),
    last = new Map<string, number>();
  (X.needs || []).forEach((n, i) => {
    if (!X.needOpen(n)) return;
    const c = clientOf(n);
    last.set(c, i);
    by.set(c, [...(by.get(c) ?? []), n]);
  });
  for (const c of Array.isArray(X.clients) ? X.clients : []) if (c && !by.has(c)) by.set(c, []);
  return [...by]
    .sort(([a], [b]) => (X.real ? (last.get(b) ?? -1) - (last.get(a) ?? -1) : 0) || a.localeCompare(b))
    .map(([name, list]) => {
      const needs = list.map(n => {
        const rv = O01NEED.review(n),
          rp = replies[n.i] || 0,
          so = closing(n.closes),
          live = !/^(paused|filled|archived)/.test(String(n.state || ""));
        return {
          n,
          key: O01NEED.navigationKey(n),
          rv,
          rp,
          so,
          w: rv + rp || (so ? 1 : 0),
          dot: rv + rp ? "b" : so ? "w" : live ? "g" : "q"
        };
      });
      return { name, needs, w: needs.reduce((sum, x) => sum + x.w, 0) };
    });
}

/* ---- kept for the person ---- */
type Kept = { open: string[] | null; scroll: number };
let kept: Kept | null = null,
  followed: Need | null | undefined;

function read(): Kept {
  const X = data(APP);
  try {
    if (X.real) return { open: X.ui.sbOpen ?? null, scroll: X.ui.sbScroll || 0 };
    return JSON.parse(sessionStorage.getItem("app.sidebar") ?? "") ?? { open: null, scroll: 0 };
  } catch {
    return { open: null, scroll: 0 };
  }
}
function keep(part: Partial<Kept>) {
  const X = data(APP),
    now = Object.assign(state(), part);
  try {
    if (X.real) {
      X.ui.sbOpen = now.open;
      X.ui.sbScroll = now.scroll;
      X.save("ui");
    } else sessionStorage.setItem("app.sidebar", JSON.stringify(now));
  } catch {
    /* storage may be blocked: the bar then forgets at reload */
  }
}
const state = () => (kept ??= read());

/** The open clients of `list`. The client of the need the person opens unfolds with it. */
export function unfolded(list: SbClient[]) {
  const need = data(APP).open ?? null,
    name = need && list.find(c => c.needs.some(x => x.n === need))?.name,
    first = followed === undefined;
  if (state().open == null && name && first) state().open = [name]; /* shown, and kept with the next change */
  const open = state().open ?? [];
  if (name && need !== followed && !first && !open.includes(name)) keep({ open: [...open, name] });
  followed = need;
  return new Set(state().open);
}
export function fold(name: string, on: boolean) {
  const rest = (state().open ?? []).filter(c => c !== name);
  keep({ open: on ? [...rest, name] : rest });
}
export const scrolled = () => state().scroll;
let pause: ReturnType<typeof setTimeout> | undefined;
export function keepScroll(top: number) {
  state().scroll = top;
  clearTimeout(pause);
  pause = setTimeout(() => keep({}), 250);
}

/* ---- where a line goes ---- */
/** New need, with this client picked */
export function newNeed(client?: string) {
  shared.O01NNPICK = client === NO_CLIENT ? { pool: true } : client ? { client } : null;
  APP.go("o01-newneed");
}
export const openClient = (name: string) => APP.go("o01-client", `client=${encodeURIComponent(name)}`);
