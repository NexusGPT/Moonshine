/* The People table over the server's copy of the CRM: what the table asks as a question of the copy, the pages of its answer, and the
   status of the copy. The app's own people who are not in the CRM come before the lines of the copy. */
import { APP } from "../../_kit/app.ts";
import type { App, CrmLine, Person } from "../../../../src/screen-types.ts";
import { O01COPY } from "../copy.ts";
import { answerOf } from "../read-ahead.ts";
import { APPBOOT } from "../store.ts";
import type { Question, Remote } from "../table/model.ts";
import type { TFilter } from "../table/rules.ts";
import { APPBRAND } from "../words.ts";
import { DB } from "./doubles.ts";
import { Q, again, data, furthest, idx, mode, ms, openNeeds, ownerOf, page, shown } from "./members.ts";
import type { CopyAnswer, CopyQuestion, CopyRun, CopyStatus, Facet, Row } from "./types.ts";

const PAGE = 50;
export const CP: {
  /** the status of the copy; `raw` is the answer as it came */
  st: CopyStatus | null;
  raw: CopyStatus | null;
  busy: boolean;
  poll: ReturnType<typeof setInterval> | 0;
  ticks: number;
  /** "busy" while a person's "Sync now" is read, "done" for a moment after */
  sync: "" | "busy" | "done";
  /** the number of the last question, and of the last answer on screen */
  asks: number;
  shown: number;
  /** the first answer is there */
  ready: boolean;
  fail: string;
  /** the question on screen, as the table and as the copy say it */
  said: Question;
  q: CopyQuestion;
  words: string[];
  /** the app's own people of this question, then the lines of the copy read so far */
  own: Person[];
  lines: CrmLine[];
  total: number;
  reading: boolean;
  /** every line read, whatever the question was */
  byId: Map<string, CrmLine>;
  views: { [view: string]: number } | null;
  viewsBusy: boolean;
  /** the codes and ids behind the names a filter shows */
  states: Map<string, { code?: number; kind?: string }>;
  owners: Map<string, string>;
  /** the people gone from the CRM */
  gone: CopyAnswer | null;
} = {
  st: null,
  raw: null,
  busy: false,
  poll: 0,
  ticks: 0,
  sync: "",
  asks: 0,
  shown: 0,
  ready: false,
  fail: "",
  said: { q: "", f: [], sort: [], view: "all" },
  q: {},
  words: [],
  own: [],
  lines: [],
  total: 0,
  reading: false,
  byId: new Map(),
  views: null,
  viewsBusy: false,
  states: new Map(),
  owners: new Map(),
  gone: null
};

/* ---- who is in the copy, who is only here ---- */

let linked: { P: Person[]; n: number; v: number; by: Map<string, Person> } | null = null;
/** the people of the app by their record in the CRM: their own, or the one a double was linked to */
export function byRecord(K: App) {
  if (linked && linked.P === K.P && linked.n === K.P.length && linked.v === DB.v) return linked.by;
  const by = new Map<string, Person>();
  for (const p of K.P) if (p?.bo?.id) by.set(String(p.bo.id), p);
  for (const [ref, l] of DB.links) {
    const p = K.P.find(x => x?.id === ref);
    if (p) by.set(l.id, p);
  }
  linked = { P: K.P, n: K.P.length, v: DB.v, by };
  return by;
}
export const forgetLinks = () => {
  linked = null;
};
/** the people who are not in the CRM; one with a link is the line of the copy */
export const only = (K: App) => K.P.filter(p => p && !p.bo?.id && !DB.links.has(p.id) && !Q.removed.has(idx(K, p)));
/** everyone in an open need, as the view "In a need" counts them */
export const inNeed = (K: App) => [...only(K), ...byRecord(K).values()].filter(p => ms(K, p).length);
export const all = (K: App) => (CP.st?.counts?.candidate ?? 0) + (CP.st?.counts?.resource ?? 0) + only(K).length;
const recordsOf = (K: App, is: (p: Person) => boolean) => [...byRecord(K)].filter(([, p]) => is(p)).map(([id]) => id);

/* ---- the views of the CRM connector ---- */

/** a view of the connector that the copy knows itself: its name there and its icon */
const KNOWN: { [id: string]: [string, string] } = {
  consultants: ["consultants", "briefcase"],
  bench: ["bench", "armchair"],
  "free-60": ["free60", "calendar-clock"],
  free60: ["free60", "calendar-clock"]
};
export const GENERAL: [id: string, name: string, icon: string][] = [
  ["all", "All people", "users"],
  ["inneed", "In a need", "layers"],
  ["notcontacted", "Not contacted", "send"]
];
/** the saved views the connector offers: with the start of the page, else asked once */
export function crmViews(): [id: string, name: string, icon: string][] {
  type V = { id: string; label: string };
  let views: V[] | undefined = APPBOOT?.app?.crm?.views;
  if (!Array.isArray(views)) {
    try {
      const a = answerOf("/api/v3/crm/views");
      views = a.status === 200 ? JSON.parse(a.responseText).views : [];
    } catch {
      views = [];
    }
  }
  const ours = GENERAL.map(([, name]) => name.toLowerCase());
  return (views ?? [])
    .filter(
      v => typeof v?.id === "string" && typeof v.label === "string" && !ours.includes(v.label.trim().toLowerCase())
    )
    .map(v => (KNOWN[v.id] ? [KNOWN[v.id][0], v.label, KNOWN[v.id][1]] : [`crm:${v.id}`, v.label, "briefcase"]));
}
/** the people of a view only the connector knows, read page after page; null while they are read */
const viewIds: { [view: string]: string[] | null } = {};
async function readView(view: string) {
  viewIds[view] = null;
  const ids: string[] = [];
  let after = "";
  for (let i = 0; i < 50; i++) {
    const r = await fetch(
      `/api/v3/crm/view?id=${encodeURIComponent(view.slice(4))}${after ? `&after=${encodeURIComponent(after)}` : ""}`,
      { credentials: "same-origin" }
    ).catch(() => null);
    const T = page.T;
    if (r?.status === 404 && T) {
      /* the connector dropped the view */
      T.state.saved = T.state.saved.filter(v => v.id !== view);
      if (T.state.view === view) T.view("all");
      return;
    }
    if (!r?.ok) break;
    const j: { people?: { id?: string | number }[]; next?: string } = await r.json();
    for (const p of j.people ?? []) if (p?.id != null) ids.push(String(p.id));
    after = j.next ?? "";
    if (!after) break;
  }
  viewIds[view] = ids;
  if (page.T?.state.view === view) page.T.ask(true);
  again();
}
function idsOfView(view: string) {
  if (!(view in viewIds)) readView(view);
  return viewIds[view] ?? [];
}

/* ---- the question ---- */

const FREE: [label: string, view: string, days: number][] = [
  ["On the bench", "bench", 0],
  ["Free within 30 days", "free60", 30],
  ["Free within 60 days", "free60", 60],
  ["Free within 90 days", "free60", 90]
];
/** the columns the copy can sort by, as it names them */
const SORTS: { [col: string]: string } = {
  name: "name",
  state: "state",
  exp: "experience",
  loc: "town",
  owner: "owner",
  avail: "availability",
  upd: "updated"
};
const flat = (s: string | null | undefined) =>
  String(s ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
/** the bound of a filter on the years of work; null while its box is empty */
const years = (f: TFilter) => {
  const v = [f.v].flat()[0],
    n = Math.floor(Number(v));
  return !v || !Number.isFinite(n) || n < 0 ? null : Math.min(100, n);
};

function questionOf(K: App, s: Question): CopyQuestion {
  /* someone gone from the CRM is found by a search and is in no count */
  const q: CopyQuestion = { removed: s.q ? "with" : "without" };
  if (["consultants", "bench", "free60"].includes(s.view)) {
    q.view = s.view;
    if (s.view === "free60") q.withinDays = 60;
    if (!s.sort.length) Object.assign(q, { sort: "availability", dir: "asc" });
  }
  if (s.view === "inneed") q.ids = recordsOf(K, p => ms(K, p).length > 0).slice(0, 200);
  if (s.view.startsWith("crm:")) q.ids = idsOfView(s.view).slice(0, 200);
  if (s.view === "notcontacted")
    Object.assign(q, { view: s.view, exceptIds: recordsOf(K, p => furthest(K, p) >= 2).slice(0, 500) });
  if (s.q) q.q = s.q;
  for (const f of s.f) {
    const vs = [f.v].flat().filter(Boolean);
    if (f.c === "exp") {
      const n = years(f);
      if (n != null) q[f.op === "lte" ? "maxYears" : "minYears"] = n;
    }
    if (!vs.length) continue;
    if (f.c === "state") {
      const known = vs.flatMap(v => CP.states.get(v) ?? []);
      q.states = known.flatMap(x => x.code ?? []);
      q.kind = known.find(x => x.kind)?.kind;
    } else if (f.c === "skills") q.skills = vs;
    else if (f.c === "loc") q.towns = vs;
    else if (f.c === "owner") q.owners = vs.flatMap(v => CP.owners.get(v) ?? []);
    else if (f.c === "avail") {
      const free = FREE.find(([l]) => l === vs[0]);
      if (free) Object.assign(q, { view: free[1], withinDays: free[2] || undefined });
    } else if (f.c === "needs")
      q.ids = recordsOf(K, p => ms(K, p).some(m => vs.includes(data(K).needs[m.n].need))).slice(0, 200);
  }
  /* an empty list of ids would ask for everyone */
  if (q.ids && !q.ids.length) q.ids = ["none:0"];
  if (!q.states?.length) delete q.states;
  /* candidates and consultants share the numbers of their states */ else if (!q.view && !q.kind) q.kind = "candidate";
  const [first] = s.sort;
  if (first && SORTS[first.k]) Object.assign(q, { sort: SORTS[first.k], dir: first.d < 0 ? "desc" : "asc" });
  return q;
}

/** the app's own people of a question: the same rules, for what is known of them */
function ownOf(K: App, s: Question, words: string[]) {
  const needs = s.f.filter(f => f.c === "needs").flatMap(f => f.v),
    exp = s.f.filter(f => f.c === "exp");
  if (s.f.some(f => f.c !== "needs" && f.c !== "exp") || !GENERAL.some(([id]) => id === s.view)) return [];
  const inView = (p: Person) =>
      s.view === "inneed" ? ms(K, p).length > 0 : s.view === "notcontacted" ? furthest(K, p) < 2 : true,
    has = (p: Person) => {
      const text = flat([p.name, p.short, p.positions?.[0]?.title, ...(p.skills || [])].join(" "));
      return words.every(w => text.includes(w));
    },
    inYears = (p: Person, f: TFilter) => {
      const n = years(f),
        y = p.years_total;
      return n == null || (y != null && (f.op === "lte" ? y <= n : y >= n));
    },
    found = only(K).filter(
      p =>
        inView(p) &&
        (!needs.length || ms(K, p).some(m => needs.includes(data(K).needs[m.n].need))) &&
        exp.every(f => inYears(p, f)) &&
        has(p)
    ),
    [first] = s.sort,
    of: { [col: string]: (p: Person) => string | number | null | undefined } = {
      state: p => furthest(K, p),
      exp: p => p.years_total,
      loc: p => K.city(p),
      owner: p => ownerOf(K, p)?.n,
      name: p => p.name
    },
    by = first && of[first.k];
  if (!by) return found;
  /* who has no value goes last, both ways */
  return found
    .map(p => ({ p, v: by(p) || null }))
    .sort((a, b) =>
      a.v == null || b.v == null
        ? Number(a.v == null) - Number(b.v == null)
        : (typeof a.v === "number" && typeof b.v === "number"
            ? a.v - b.v
            : String(a.v).localeCompare(String(b.v), "en")) * first.d
    )
    .map(x => x.p);
}

const taken = (lines: CrmLine[]) => {
  for (const l of lines) if (l.id) CP.byId.set(l.id, l);
  return lines;
};
/** a kept filter names states and owners: their codes are read before the question goes out */
async function learn(K: App, s: Question) {
  const missing = (c: string, known: Map<string, unknown>) =>
    s.f.some(f => f.c === c && [f.v].flat().some(v => v && !known.has(v)));
  if (missing("state", CP.states)) await facet(K, "state", "", s);
  if (missing("owner", CP.owners)) await facet(K, "owner", "", s);
}
async function ask(s: Question) {
  const K = APP,
    mine = ++CP.asks;
  CP.fail = "";
  countViews(K);
  await learn(K, s);
  const q = questionOf(K, s),
    a: CopyAnswer & { stale?: boolean } = await O01COPY.people({ ...q, offset: 0, limit: PAGE }, "pp");
  /* a newer question went out: the lines on screen stay until its answer */
  if (mine !== CP.asks || a.stale) return;
  const off = a.available === false;
  Object.assign(CP, {
    fail: off ? a.reason || "The copy did not answer" : "",
    said: s,
    q,
    words: flat(s.q).split(/\s+/).filter(Boolean),
    ready: true,
    reading: false,
    shown: CP.shown + 1,
    total: off ? 0 : a.total,
    lines: off ? [] : taken(a.people),
    own: []
  });
  if (!off) CP.own = ownOf(K, s, CP.words);
  again();
}
async function more() {
  if (CP.reading || !CP.ready || CP.lines.length >= CP.total) return;
  CP.reading = true;
  const on = CP.shown,
    a: CopyAnswer = await O01COPY.people({ ...CP.q, offset: CP.lines.length, limit: PAGE }, "pp-more");
  if (on !== CP.shown) return;
  CP.reading = false;
  if (a.stale || a.available === false || !a.people.length) return;
  CP.lines = [...CP.lines, ...taken(a.people)];
  again();
}
async function countViews(K: App) {
  if (CP.viewsBusy) return;
  CP.viewsBusy = true;
  const contacted = recordsOf(K, p => furthest(K, p) >= 2).slice(0, 500),
    a: CopyAnswer = await O01COPY.people({ counts: true, limit: 0, removed: "without", exceptIds: contacted }, "pp-v");
  CP.viewsBusy = false;
  if (!a.views) return;
  CP.views = a.views;
  again();
}

/* ---- the values of a filter ---- */

const FACETS: { [col: string]: string } = { state: "state", skills: "skill", loc: "town", owner: "owner" };
async function facet(K: App, col: string, word: string, s: Question) {
  const kind = FACETS[col],
    q = questionOf(K, { ...s, f: s.f.filter(f => f.c !== col) }),
    a: CopyAnswer = await O01COPY.people({ ...q, limit: 0, facets: [kind], facetQ: word || undefined }, `pp-f${col}`);
  if (a.stale) return null;
  const found = a.facets?.[kind] ?? [];
  if (col === "state") {
    /* a name both kinds of people have says which one it is */
    const twice = (o: Facet) => found.some(x => x !== o && x.code === o.code && x.kind !== o.kind);
    return found.map(o => {
      const consultant = o.kind === "resource" || o.kind === "consultant",
        v = `${o.label ?? ""}${twice(o) ? (consultant ? ", consultants" : ", candidates") : ""}`;
      CP.states.set(v, { code: o.code, kind: consultant ? "consultant" : o.kind });
      return { v, n: o.n };
    });
  }
  if (col === "owner")
    return found.map(o => {
      if (o.name && o.id) CP.owners.set(o.name, o.id);
      return { v: o.name ?? "", n: o.n };
    });
  return found.map(o => ({ v: o.v ?? "", n: o.n }));
}
async function values(col: string, word: string, s: Question) {
  const K = APP,
    has = (v: string) => flat(v).includes(flat(word));
  if (col === "needs")
    return openNeeds(K)
      .filter(n => has(n.need))
      .map(n => ({ v: n.need, n: inNeed(K).filter(p => ms(K, p).some(m => m.n === n.i)).length }));
  if (col === "avail") {
    const q = questionOf(K, { ...s, f: s.f.filter(f => f.c !== "avail") });
    return Promise.all(
      FREE.filter(([v]) => has(v)).map(async ([v, view, days]) => {
        const a: CopyAnswer = await O01COPY.people({ ...q, limit: 0, view, withinDays: days || undefined }, `pp-f${v}`);
        return { v, n: a.total || 0 };
      })
    );
  }
  return FACETS[col] ? facet(K, col, word, s) : [];
}

const rowOf = (l: CrmLine): Row => ({ id: l.id ?? "", line: l, p: byRecord(APP).get(l.id ?? "") });
const ownRow = (p: Person): Row => ({ id: idx(APP, p), p });
export const remote: Remote<Row> = {
  rows: () => [...CP.own.map(ownRow), ...CP.lines.map(rowOf)],
  found: () => (CP.ready ? CP.own.length + CP.total : null),
  all: () => all(APP),
  viewCount(id) {
    const v = CP.views ?? {};
    if (id === "all") return (v.all || 0) + only(APP).length;
    if (id === "inneed") return inNeed(APP).length;
    if (id === "notcontacted") return (v.notcontacted || 0) + only(APP).filter(p => furthest(APP, p) < 2).length;
    return id.startsWith("crm:") ? idsOfView(id).length : v[id] || 0;
  },
  failed: () => CP.fail,
  ask,
  more,
  values,
  line(id) {
    const l = CP.byId.get(String(id));
    return l ? rowOf(l) : APP.P[Number(id)] ? ownRow(APP.P[Number(id)]) : undefined;
  },
  /* shortcut: a file holds the first 5,000 lines; the server would have to write the file for more */
  async every() {
    const on = CP.shown;
    while (on === CP.shown && CP.lines.length < Math.min(CP.total, 100 * PAGE)) {
      const had = CP.lines.length,
        a: CopyAnswer = await O01COPY.people({ ...CP.q, offset: had, limit: PAGE }, "pp-file");
      if (a.stale || a.available === false || !a.people.length || CP.lines.length !== had) break;
      CP.lines = [...CP.lines, ...taken(a.people)];
    }
    return remote.rows();
  },
  filter: ["state", "skills", "loc", "owner", "needs", "avail", "exp"],
  sort: ["state", "exp", "loc", "owner", "avail", "upd"],
  /* the copy sorts its own lines, so the app's people are sorted apart */
  parts: () =>
    CP.said.sort.length && CP.own.length && CP.total
      ? {
          of: r => (r.line ? "In the CRM" : `In ${APPBRAND.name} only`),
          size: part => (part === "In the CRM" ? CP.total : CP.own.length)
        }
      : null
};

/* ---- the status of the copy ---- */

/** the server restarts a run that has been silent for a minute; after three the page says it is paused */
const SILENT = 180_000;
const answers = (r: CopyRun | null | undefined) => {
  const at = Date.parse(r?.heartbeatAt || "");
  return r && (Number.isNaN(at) || Date.now() - at <= SILENT) ? r : null;
};
export const failed = (s: CopyStatus | null) =>
  !!s?.lastFailed && (!s.syncedAt || Date.parse(s.lastFailed.endedAt) > Date.parse(s.syncedAt));
export const paused = (s: CopyStatus | null) => !!s && s.available !== false && !s.run && !s.syncedAt && !failed(s);

function take(raw: CopyStatus) {
  const had = CP.st?.run,
    run = answers(raw.run);
  CP.raw = raw;
  CP.st = run === (raw.run ?? null) ? raw : { ...raw, run: null, staleRun: raw.run };
  if (raw.run && !CP.poll) {
    CP.ticks = 0;
    CP.poll = setInterval(poll, 250);
  }
  if (had && !CP.st.run) {
    O01COPY.forget();
    page.T?.ask(true);
  }
}
/** a running copy is read four times a second at first (a short one ends at once), every second to half a minute, then every 5 s */
function poll() {
  if (!shown() || !CP.raw?.run) {
    if (CP.poll) clearInterval(CP.poll);
    CP.poll = 0;
    return;
  }
  const n = ++CP.ticks;
  if (n > 16 && (n > 120 ? n % 20 : n % 4)) return;
  O01COPY.forget();
  refresh();
}
export async function refresh() {
  if (CP.busy) return;
  CP.busy = true;
  const s: CopyStatus | null = await O01COPY.status();
  CP.busy = false;
  if (!s || s === CP.raw) return;
  if (s.available !== false) take(s);
  else if (CP.st) return;
  else CP.st = s;
  again();
}
/** "Sync now", "Retry now" and "Resume import": a started run shows as the import, and its end gives the new time */
export async function sync() {
  const K = APP;
  if (CP.sync === "busy") return;
  CP.sync = "busy";
  again();
  if (O01COPY.mode === "real") {
    const r: { available?: boolean; started?: boolean; reason?: string } | null = await O01COPY.sync.start("manual");
    if (r && (r.available === false || (r.started === false && r.reason !== "already-running")))
      K.toast(`The copy did not start: ${r.reason || "no answer"}`);
  } else await new Promise(done => setTimeout(done, 900));
  O01COPY.forget();
  CP.sync = "done";
  await refresh();
  again();
  setTimeout(() => {
    CP.sync = "";
    again();
  }, 2500);
}
export async function stopImport() {
  await O01COPY.sync.stop();
  O01COPY.forget();
  refresh();
}

/* ---- the copy or the app's own people ---- */

const off = () => /[?&]copy=0(&|$)/.test(location.search);
/** a copy with nobody in it, or one that does not answer: the table lists the app's own people */
const holds = (s: CopyStatus | null) =>
  !!s && s.available !== false && (s.counts?.candidate || 0) + (s.counts?.resource || 0) > 0;
let held: boolean | null = null,
  asking = false;
/** the first drawing is of the copy; its status comes beside it and can give the app's own people back. `turn` makes the other table. */
export async function decide(turn: (copy: boolean) => void) {
  if (off()) return turn(false);
  if (O01COPY.mode !== "real") return turn(true);
  if (held) return;
  if (held === null) turn(true);
  if (asking) return;
  asking = true;
  const s: CopyStatus | null = await O01COPY.status();
  asking = false;
  held = holds(s);
  if (held !== mode.copy) {
    turn(held);
    again();
  }
}
