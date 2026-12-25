/* The list of needs without its drawing: which needs show, what is ticked, and the open requests of the CRM under them.
   needs/needs.tsx draws it; the page of one need (screen-need.ts) owns what a need is and what can be done to it. */
import type { App, Need, Needs } from "../../../src/screen-types.ts";
import { copyAsk, copyLine, heldIds } from "./crm-copy.ts";
import { requestsWait } from "./crm-requests.ts";
import { dayFull } from "./need-dates.ts";
import { isMine, newOwner } from "./need-owner.ts";
import { addedByWeek } from "./needs/angles.ts";
import { O01NEEDLIST, O01NEEDMADE, O01NEEDTPL, type CopyBody, type CopyLine } from "./screen-need.ts";
import { O01TEAM } from "./screen-team.ts";
import { shared } from "./shared.ts";
import { AppStore } from "./store.ts";

/** the tab, scope, search and view of the list, kept from one visit to the next */
export type NeedsUi = { tab: string; scope: number; q: string; view: string };

const FRESH: NeedsUi = { tab: "open", scope: 2, q: "", view: "cards" },
  OFF = !AppStore || AppStore.off,
  here = { ...FRESH };
export const ui = (): NeedsUi =>
  OFF ? here : AppStore.get("ui.needs", { ...FRESH }, 2); /* 2: "My team" was kept while it still showed every team */
const asked = () => ui().q.trim();

/* on a phone the list shows cards whatever view is kept */
export const PHONE = window.matchMedia("(max-width: 760px)");

/** the view the address asked for, until the person picks one */
let last = "",
  forced = "";
export function viewOf(state: string): string {
  if (state !== last) {
    last = state;
    forced = state === "table" ? "table" : "";
  }
  return PHONE.matches ? "cards" : forced || ui().view;
}

const holds = (q: string, words: (string | undefined)[]) => words.join(" ").toLowerCase().includes(q.toLowerCase());
/** Mine, My team (a need nobody owns yet is the team's to take) or All teams. */
function inScope(K: App, X: Needs): (n: Need) => boolean {
  const { scope } = ui();
  if (scope === 0) return n => isMine(X, n);
  if (scope === 2) return () => true;
  const team = O01TEAM.names(K);
  return n => !team.size || !n.own?.length || n.own.some(o => o.me || team.has(o.n));
}

/** the needs of the tab and the scope, before the search */
export function listed(K: App, X: Needs, tab = ui().tab): Need[] {
  const mine = inScope(K, X);
  return X.needs.filter(n => (tab === "closed") === O01NEEDLIST.shut(n) && mine(n));
}
export const found = (ns: Need[]) => ns.filter(n => holds(asked(), [n.need, n.client, n.clientTeam, n.team]));
export const ticked = (X: Needs) =>
  X.needs.filter(n => O01NEEDLIST.ticked.has(n) && !O01NEEDLIST.shut(n)); /* one closed on another page is not */

/* SAMPLE: a sample need holds figures and no people, so its people are spread over the weeks by an invented rhythm */
const RHYTHM = [
  [0, 0, 1, 2, 1, 1, 2, 3],
  [0, 1, 3, 4, 3, 2, 2, 1],
  [0, 0, 0, 2, 3, 1, 3, 3],
  [3, 4, 2, 1, 1, 0, 0, 0]
];
/** the people added to a need in each of the last eight weeks */
export function weeksOf(n: Need): number[] {
  if (O01NEEDLIST.real()) return addedByWeek(n);
  const by = RHYTHM[(n.i || 0) % RHYTHM.length],
    all = by.reduce((a, v) => a + v, 0);
  return by.map(v => Math.round((v * (n.found || 0)) / all));
}

/* ---- the open requests of the CRM that are no need yet ---- */
type Copy = {
  /** "idle" nothing asked, "wait" the first answer is on its way, "ok", "off" no answer */
  st: "idle" | "wait" | "ok" | "off";
  list: CopyLine[];
  total: number;
  /** the search and the needs of the last question */
  q: string;
  held: string;
  busy: boolean;
};
const PAGE = 20;
const copy: Copy = { st: "idle", list: [], total: 0, q: "", held: "", busy: false };
let turn = 0,
  sampleShown = PAGE,
  typing: ReturnType<typeof setTimeout> | undefined;

/** Reads the requests of the copy: the first ones of the search, or with `more` the next ones. */
export async function readCopy(K: App, X: Needs, more = false) {
  const q = asked(),
    exclude = heldIds(X),
    mine = ++turn,
    body: CopyBody = { open: true, limit: PAGE, offset: more ? copy.list.length : 0 };
  if (q) body.q = q;
  if (exclude.length) body.exclude = exclude;
  copy.held = exclude.join(",");
  copy.busy = true;
  if (!more && !copy.list.length) copy.st = "wait";
  if (more || copy.st === "wait") again(K);
  const r = await copyAsk("POST", "/requests", body);
  if (mine !== turn) return; /* a later question was asked: this answer is dropped */
  copy.busy = false;
  /* a copy that was never made has no request: crm-requests.ts says why */
  if (r?.empty || (r && r.available !== false && Array.isArray(r.requests))) {
    const rows = (r.requests ?? []).map(copyLine);
    copy.list = more ? copy.list.concat(rows) : rows;
    copy.total = Number(r.total) || copy.list.length;
    copy.q = q;
    copy.st = "ok";
  } else {
    copy.st = more ? "ok" : "off";
    if (r?.reason) console.info(`[app needs] copy: ${r.reason}`);
  }
  again(K);
}
const again = (K: App) => {
  if (document.querySelector("#view .o01nl")) K.redraw();
};

/** why there is no request to list, when the CRM or its copy is the reason */
export const noRequests = (K: App, X: Needs) =>
  O01NEEDLIST.real() && !asked() && copy.st !== "wait" && !requests(X).rows.length
    ? requestsWait(
        "#view .o01nl",
        () => readCopy(K, X),
        () => K.redraw()
      )
    : null;

/** true when the copy was never read, or a need was made or removed since */
export const copyOld = (X: Needs) =>
  O01NEEDLIST.real() && !copy.busy && (copy.st === "idle" || (copy.st === "ok" && copy.held !== heldIds(X).join(",")));

/** the requests to draw: the rows, how many there are in all, and what the copy said when it has none */
export function requests(X: Needs): { rows: CopyLine[]; total: number; st: Copy["st"]; busy: boolean } {
  const q = asked();
  if (!O01NEEDLIST.real()) {
    const all = (X.crm || []).flatMap((b, si) => (b.on || !holds(q, [b.t, b.c]) ? [] : [{ ...b, si }]));
    return { rows: all.slice(0, sampleShown), total: all.length, st: "ok", busy: false };
  }
  const held = new Set(X.needs.map(n => n.boId).filter(Boolean)),
    /* while the answer to a new search is on its way, the rows already here that match it */
    rows = copy.list.filter(r => !held.has(r.id ?? undefined) && (copy.q === q || holds(q, [r.t, r.c, r.team])));
  return {
    rows,
    total: copy.q === q ? Math.max(rows.length, copy.total) : rows.length,
    st: copy.st === "idle" ? "wait" : copy.st,
    busy: copy.busy
  };
}

export function moreRequests(K: App, X: Needs) {
  if (O01NEEDLIST.real()) return void readCopy(K, X, true);
  sampleShown += PAGE;
  K.redraw();
}

/** Makes a need of a request and opens it; in sample mode New need opens with it. */
export async function createNeed(K: App, X: Needs, r: CopyLine) {
  if (!O01NEEDLIST.real()) {
    shared.O01NNPICK = { sample: r.si };
    return K.go("o01-newneed");
  }
  const d = await copyAsk("GET", `/request?id=${encodeURIComponent(String(r.id))}`),
    q = d && d.available !== false && d.request ? d.request : null,
    client = q?.client?.name || r.c || "No client",
    known = X.needs.find(x => x.client === client),
    like: Partial<Need> = X.needs.find(Boolean) || {},
    place = q?.place || r.place,
    n = O01NEEDTPL.blank(X),
    i = X.needs.length;
  Object.assign(n, {
    need: q?.title || r.t || "New need",
    client,
    clientTeam: (q ? copyLine(q).team : r.team) || "",
    state: "running",
    started: true,
    mine: true,
    i,
    boId: r.id,
    own: newOwner(X),
    team: like.team || "",
    g: known ? known.g : Math.max(-1, ...X.needs.map(x => x.g || 0)) + 1,
    domain: known?.domain || "",
    tone: known?.tone || "soft",
    col: known ? known.col : "#aab2bd"
  });
  if (place && typeof place === "string") n.place = place;
  if (q?.text) n.jobText = String(q.text);
  if (q) n.bq = O01NEEDLIST.snapshot(q);
  O01NEEDMADE.add(n);
  X.needs.push(n);
  X.save("needs");
  O01NEEDLIST.open(K, i);
  K.go("o01-need");
}

/* ---- the first visit: no need in any tab ---- */
/** the three newest open requests of the CRM; none while they are read, or when the copy has none */
export const newest: { list: (CopyLine & { day: string })[]; total: number } = { list: [], total: 0 };
let newestAsked = false;
export async function readNewest(K: App) {
  if (newestAsked || !O01NEEDLIST.real()) return;
  newestAsked = true;
  const r = await copyAsk("POST", "/requests", { open: true, limit: 3, offset: 0, sort: "received", dir: "desc" });
  if (!r || r.available === false || !Array.isArray(r.requests) || !r.requests.length) return;
  const year = ` ${new Date().getFullYear()}`;
  newest.list = r.requests
    .slice(0, 3)
    .map((l: Parameters<typeof copyLine>[0]) => ({ ...copyLine(l), day: dayFull(l?.received).replace(year, "") }));
  newest.total = Number(r.total) || newest.list.length;
  again(K);
}
/** New need, empty or on one request of the CRM */
export function startNeed(K: App, r?: CopyLine) {
  shared.O01NNPICK = r
    ? {
        id: r.id == null ? undefined : String(r.id),
        t: r.t,
        c: r.c,
        d: r.d ? `Received ${r.d}` : "",
        place: r.place ?? undefined
      }
    : null;
  K.go("o01-newneed");
}
/** New need, on its job description step: paste a text or choose a file */
export function startFromText(K: App) {
  shared.O01NNPICK = { from: "jd" };
  K.go("o01-newneed");
  K.setState("jd");
}

/* ---- what a control does ---- */
function set(K: App, to: Partial<NeedsUi>) {
  Object.assign(ui(), to);
  if (!OFF) AppStore.save("ui.needs");
  K.redraw();
}
export function pickTab(K: App, tab: string) {
  O01NEEDLIST.ticked.clear();
  set(K, { tab });
}
export const pickScope = (K: App, scope: number) => set(K, { scope });
export function pickView(K: App, view: string) {
  forced = "";
  set(K, { view });
}
export function search(K: App, q: string) {
  const was = asked();
  set(K, { q });
  if (!O01NEEDLIST.real() || asked() === was) return;
  /* one question once the typing rests, not one for each letter */
  clearTimeout(typing);
  typing = setTimeout(() => readCopy(K, O01NEEDLIST.data(K)), 200);
}
export function openNeed(K: App, X: Needs, n: Need) {
  O01NEEDLIST.open(K, X.needs.indexOf(n));
  K.go("o01-need");
}
export function tick(K: App, ns: Need[], on: boolean) {
  for (const n of ns) O01NEEDLIST.ticked[on ? "add" : "delete"](n);
  K.redraw();
}
export function untick(K: App) {
  O01NEEDLIST.ticked.clear();
  K.redraw();
}

/** Why the list shows no need, and what the person can do about it. */
export type Why = {
  key: string;
  icon: string;
  title: string;
  text: string;
  does: ("clear" | "open" | "all" | "new" | "closed")[];
};
export function whyNone(K: App, X: Needs): Why {
  const u = ui(),
    tab = u.tab === "closed" ? "closed" : "open",
    open = X.needs.filter(n => !O01NEEDLIST.shut(n)).length,
    closed = listed(K, X, "closed").length;
  if (asked())
    return {
      key: `${tab}-q`,
      icon: "search-x",
      title: "No need matches",
      text: `No ${tab} need here matches “${asked()}”.`,
      does: ["clear"]
    };
  if (tab === "closed")
    return {
      key: "closed",
      icon: "archive",
      title: "No closed need",
      text: "A closed need comes here, with its people and its searches.",
      does: ["open"]
    };
  if (open)
    return {
      key: "other",
      icon: "briefcase",
      title: ui().scope === 0 ? "No open need of yours" : "No open need in your team",
      text: `${open === 1 ? "1 open need is" : `${open} open needs are`} in All teams.`,
      does: ["all", "new"]
    };
  const next = requests(X).rows.length ? "start a need from a CRM request below." : "create a need.";
  if (!closed)
    return {
      key: "none",
      icon: "briefcase",
      title: "No open need",
      text: `${next[0].toUpperCase()}${next.slice(1)}`,
      does: ["new"]
    };
  return {
    key: "closed-all",
    icon: "briefcase",
    title: "No open need",
    text:
      closed === 1
        ? `Your need is closed. Reopen it, or ${next}`
        : `Your ${closed} needs are closed. Reopen one, or ${next}`,
    does: ["new", "closed"]
  };
}
