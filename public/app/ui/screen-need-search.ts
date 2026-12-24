/* A search started on a need's Searches tab stays in the need: the sentence is read where it was typed, "Run the search" turns the tab into
   that search, the four start windows open over the need, and "Full screen" goes to the page with "Back to the need" on it. need/searches.tsx
   draws these parts of New search and of the page of a search with a kit of their own, whose state, redraw and moves stay in the need.
   The address keeps view=o01-need and tab=searches; an open search adds s=<its place in the list of searches>, so a reload opens it again. */
import { APP } from "../_kit/app.ts";
import type { App, Need, Needs, Search } from "../../../src/screen-types.ts";
import { near, one, oneOf } from "./dom.ts";
import { O01SRHOST } from "./screen-searches.ts";
import { dropRead, run as runSearch } from "./search/run.ts";
import { DR, M } from "./search/state.ts";
import { enter as enterState, host, isWay, openFor } from "./search/visit.ts";
import { shared } from "./shared.ts";

export type NeedHandles = {
  K: App;
  X: Needs;
  n: Need;
  key: string;
  list: () => Search[];
  repaint: () => void;
};
export type OpenSearch = { at: number; s: Search };

/** `reads` the need whose sentence is read in the tab, `st` the state of New search over the need, `focus` what takes the focus next */
const H: { reads: string | null; st: string; shown: number | null; focus: string | null; top: number | null } = {
  reads: null,
  st: "loaded",
  shown: null,
  focus: null,
  top: null
};
/** the need page's handles, given at each drawing of the tab */
let C: NeedHandles | null = null;

/* ---- the address: s names the open search ---- */
const sOf = () => {
  const v = new URLSearchParams(location.search).get("s");
  return v != null && /^\d+$/.test(v) ? +v : null;
};
const setS = (at: number | null) => {
  const u = new URL(location.href);
  if (at == null) u.searchParams.delete("s");
  else {
    u.searchParams.set("tab", "searches");
    u.searchParams.set("s", String(at));
  }
  history.replaceState(history.state, "", u);
};
const openOf = (X: Needs, list: Search[]): OpenSearch | null => {
  const at = sOf(),
    s = at == null ? undefined : X.searches[at];
  return at != null && s && list.includes(s) && !s.archived ? { at, s } : null;
};

/* ---- the kits: the app's own, with state, redraw and moves that stay in the need ---- */
const again = () => (document.body.dataset.cur === "o01-need" && C ? C.repaint() : APP.redraw());
const moves = (K: App) => ({
  arg: (): string | null => null,
  go(v: string, tab: string | null, arg: string) {
    const at = v === "o01-searches" ? /(?:^|&)s=(\d+)/.exec(arg || "")?.[1] : null;
    return at != null && document.body.dataset.cur === "o01-need" ? open(+at) : K.go(v, tab, arg);
  }
});
/** the kit of New search over the need */
const startKit = (K: App): App =>
  Object.assign(Object.create(K), moves(K), {
    state: () => H.st,
    setState(s: string) {
      if (s === "file") {
        /* a file stands in the place of the sentence on the page of New search */
        H.st = "loaded";
        Object.assign(DR, { for: C?.key ?? null, at: Date.now() });
        return K.go("o01-search", null, "state=file&from=need");
      }
      if (s === "loaded") {
        H.reads = C?.key ?? null;
        H.focus = "[data-s-sent]";
      } else if (!isWay(s)) return; /* "one", after the move to the search: it is open in the tab */
      H.st = s;
      again();
    },
    redraw: again,
    nsxClose() {
      H.st = "loaded";
      again();
      one(document, "#view [data-s-sq]")?.focus({ preventScroll: true });
    }
  });
/** the kit of the page of a search in the tab */
const pageKit = (K: App): App =>
  Object.assign(Object.create(K), moves(K), {
    state: () => "one",
    setState: (s: string) => (s === "loaded" ? close() : again()),
    redraw: again,
    arg: (n: string) => (n === "state" ? "one" : null)
  });

/** the page of a search knows it is drawn in the need: the address stays the need's */
function hosted<T>(draw: () => T) {
  O01SRHOST.on = true;
  try {
    return draw();
  } finally {
    O01SRHOST.on = false;
  }
}

/* ---- the moves ---- */
/** Run search in the tab, or on the page of New search when it cannot start here */
function run(key: string, text: string) {
  if (!C) return openFor(APP, key, text);
  const K = startKit(C.K),
    t = text.trim();
  host(K, C.key, t || undefined);
  dropRead();
  H.reads = C.key;
  H.focus = "[data-s-sent]";
  /* nothing written: the criteria of the need, as "Select manually" runs them */
  H.st = t ? "loaded" : "manual";
  enterState(K, H.st);
  runSearch(K);
}
function openWay(w: string) {
  if (!C) return;
  host(C.K, C.key);
  H.st = w;
  C.repaint();
}
/** Change: back to the sentence as it was typed */
function change() {
  dropRead();
  H.reads = null;
  again();
  const ta = oneOf(document, "#view [data-s-sq]", HTMLTextAreaElement);
  ta?.focus({ preventScroll: true });
  ta?.setSelectionRange(ta.value.length, ta.value.length);
}
function open(at: number) {
  if (H.reads) dropRead();
  Object.assign(H, { reads: null, st: "loaded", shown: null, focus: ".o01sr-hd2 h1" });
  setS(at);
  again();
}
function close() {
  H.shown = null;
  setS(null);
  again();
  one(document, "#view [data-s-runsearch]")?.focus({ preventScroll: true });
}
function full() {
  if (!C) return;
  const o = openOf(C.X, C.list());
  if (o) return C.K.go("o01-searches", null, `state=one&s=${o.at}&from=need`);
  DR.keep = true;
  C.K.go("o01-search", null, "from=need");
}

export const O01NSX = {
  openOf,
  startKit,
  pageKit,
  run,
  open,
  openWay,
  change,
  close,
  full,
  way: () => (H.st === "loaded" ? null : H.st),
  /** the sentence of this need is being read, or stands read */
  readsFor: (key: string) => H.reads === key && !!(M.reading || M.read),
  fold: () => sOf() != null,
  /** each drawing of the tab: its handles, then the focus on what a move brought */
  drawn(ctx: NeedHandles) {
    C = ctx;
    const el = H.focus && one(document, `#view ${H.focus}`);
    if (!el) return;
    H.focus = null;
    el.tabIndex = -1;
    el.focus({ preventScroll: true });
  },
  openHTML(K: App, o: OpenSearch) {
    if (H.shown !== o.at) {
      H.shown = o.at;
      O01SRHOST.open();
    }
    return hosted(
      () =>
        `<div class="scr v-o01-searches o01nsx-in" data-st="one">${shared.SCREENS?.["o01-searches"]?.html?.(pageKit(K), "one") ?? ""}</div>`
    );
  },
  mountOpen(K: App, box: HTMLElement) {
    K.icons();
    const page = one(box, ".o01nsx-in");
    if (page) hosted(() => shared.SCREENS?.["o01-searches"]?.mount?.(page, pageKit(K)));
  },
  /** Escape: of the open search first, then the sentence goes back to typing */
  esc(K: App) {
    if (sOf() != null) return shared.SCREENS?.["o01-searches"]?.esc?.(pageKit(K)) === true;
    if (!C || !O01NSX.readsFor(C.key)) return false;
    change();
    return true;
  },
  /** the need page after another screen: no start window stays open; a sentence that was read stays, for "Back to the need" */
  enter() {
    H.st = "loaded";
    H.top = null;
  },
  /** the scroll of the page, kept over a drawing while a search is open in the tab */
  keepTop() {
    const sc = document.querySelector("#view .scr");
    H.top = sc && sOf() != null ? sc.scrollTop : null;
  },
  putTop() {
    const sc = document.querySelector("#view .scr");
    if (sc && H.top != null) sc.scrollTop = H.top;
    H.top = null;
  }
};

/** What this file does when the page loads: main.ts calls it once, in the page's order. */
export function start() {
  /* "Back to the need" on a page that was opened from it: the Searches tab as it was left */
  document.addEventListener(
    "click",
    e => {
      if (!near(e, "[data-nsx-back]")) return;
      e.preventDefault();
      e.stopPropagation();
      const s = document.body.dataset.cur === "o01-searches" ? sOf() : null;
      APP.go("o01-need", null, `tab=searches${s != null ? `&s=${s}` : ""}`);
    },
    true
  );
}
