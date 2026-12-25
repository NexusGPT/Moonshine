/* The Clients page: the lines of the CRM copy, what is worked out from them, its table and the client beside it. clients.tsx draws it. */
import { APP } from "../../_kit/app.ts";
import { TEAM } from "../../_kit/team.ts";
import type { App, Need } from "../../../../src/screen-types.ts";
import { daysTo } from "../client/days.ts";
import { LEVELS } from "../client/levels.ts";
import { data, flat } from "../client/record.ts";
import { copy, read, type On } from "../client/sync.ts";
import type { ClientAnswer, ClientFound } from "../client/types.ts";
import { O01COPY } from "../copy.ts";
import { O01ME } from "../data.ts";
import { one } from "../dom.ts";
import { listCopy } from "../list-empty.ts";
import { O01NEED } from "../screen-need.ts";
import { shared } from "../shared.ts";
import { tableModel, type Col, type Id, type Model } from "../table/model.ts";
import type { TSaved, TView } from "../table/rules.ts";
import { APPBRAND } from "../words.ts";

type Relationship = NonNullable<ClientFound["client"]["relationship"]>;
/** one line as the copy answers it; a value it does not know is left out */
export type ClientLine = {
  id: string;
  name: string;
  sector?: string | null;
  town?: string | null;
  owner?: { name?: string } | null;
  lastContact?: string | null;
  lastContactType?: { label?: string } | string | null;
  removedAt?: string | null;
  sent?: number;
  accepted?: number;
  placedNow?: number;
  contacts?: number;
  proposals?: number;
  openNeeds?: number;
  relationship?: Relationship | null;
  logo?: boolean | null;
  domain?: string | null;
};
type Lines = { available?: boolean; stale?: boolean; empty?: boolean; reason?: string } & {
  clients?: ClientLine[];
  total: number;
  limit: number;
};

export const S: {
  state: string;
  rows: ClientLine[];
  total: number;
  /** "part" while the lines after the first page are read */
  phase: "" | "reading" | "part" | "ready" | "empty" | "off";
  reason: string;
  /** a page of lines did not come */
  short: boolean;
  open: string | null;
  records: Map<string, ClientAnswer | null>;
  asks: number;
} = {
  state: "",
  rows: [],
  total: 0,
  phase: "",
  reason: "",
  short: false,
  open: null,
  records: new Map(),
  asks: 0
};
export const shown = () => document.body.dataset.cur === "o01-clients";
export const again = () => {
  if (shown()) APP.redraw();
};

/* ---- the needs of the app, by client ---- */

let byClient = new Map<string, Need[]>();
const running = (n: Need) => !/^(paused|filled|archived)/.test(String(n.state || ""));
/** once before each drawing */
function joinNeeds(K: App) {
  byClient = new Map();
  for (const { n } of data(K).openNeeds()) {
    if (!running(n)) continue;
    const k = flat(n.client);
    byClient.set(k, [...(byClient.get(k) ?? []), n]);
  }
}
export const needsHere = (r: ClientLine) => byClient.get(flat(r.name)) ?? [];
/** the open requests of the CRM that no need of the app was made from */
export const crmOnly = (r: ClientLine) => Math.max(0, (r.openNeeds ?? 0) - needsHere(r).length);
const needNames = (r: ClientLine) => {
  const names = needsHere(r).map(n => n.need);
  return names.length ? names : [r.openNeeds ? "CRM only" : "No open need"];
};

/* ---- what a line says ---- */

export const levelOf = (r: ClientLine) => r.relationship?.level ?? "";
export const share = (r: { sent?: number; accepted?: number }) =>
  r.sent ? Math.round((100 * (r.accepted ?? 0)) / r.sent) : null;
export const since = (r: ClientLine) => {
  const n = daysTo(r.lastContact);
  return n == null ? null : -n;
};
export const typeOf = (r: ClientLine) => {
  const t = r.lastContactType;
  return (typeof t === "string" ? t : t?.label) ?? "";
};
const mineNames = () => {
  const me = TEAM.members.find(m => m.me);
  return [O01ME?.name, APP.H?.member, me?.n].filter(Boolean).map(flat);
};
const isMine = (r: ClientLine) => !!r.owner?.name && mineNames().includes(flat(r.owner.name));

/* ---- the table ---- */

const values = (of: (r: ClientLine) => string | null | undefined) =>
  [...new Set(S.rows.map(of).filter(v => v != null && v !== ""))].map(String).sort((a, b) => a.localeCompare(b));
function columns(): Col<ClientLine>[] {
  const num = (
    id: string,
    g: string,
    l: string,
    w: number,
    v: (r: ClientLine) => number | string | null | undefined,
    more: Partial<Col<ClientLine>> = {}
  ): Col<ClientLine> => ({ id, g, l, w, t: "num", v: r => v(r) ?? "", ...more });
  return [
    {
      id: "sector",
      g: "Client",
      l: "Sector",
      w: 150,
      t: "enum",
      quick: true,
      group: true,
      opts: values(r => r.sector),
      v: r => r.sector ?? ""
    },
    {
      id: "town",
      g: "Client",
      l: "Town",
      w: 130,
      t: "enum",
      quick: true,
      group: true,
      opts: values(r => r.town),
      v: r => r.town ?? ""
    },
    num("contacts", "Client", "Contacts", 92, r => r.contacts),
    num("proposals", "Client", "Proposals", 100, r => r.proposals),
    {
      id: "rel",
      g: "Relationship",
      l: "Relationship",
      w: 208,
      t: "enum",
      quick: true,
      group: true,
      /* the weakest first, so that the strongest leads when the column is sorted down, as the largest number does */
      opts: Object.values(LEVELS)
        .map(l => l.word)
        .reverse(),
      dir: ["Strongest first", "Weakest first"],
      v: r => LEVELS[levelOf(r)]?.word ?? ""
    },
    num("req12", "Relationship", "Requests in 12 months", 150, r => r.relationship?.requests12),
    num("fil12", "Relationship", "Filled in 12 months", 144, r => r.relationship?.filled12),
    num("openreq", "Work", "Open needs", 220, r => r.openNeeds, {
      dir: ["Most open needs first", "Fewest first"],
      grow: true
    }),
    {
      id: "needs",
      g: "Work",
      l: "Needs",
      w: 200,
      t: "list",
      quick: true,
      opts: [...new Set([...byClient.values()].flat().map(n => n.need)), "CRM only", "No open need"],
      v: needNames
    },
    num("placed", "Work", "Placed now", 96, r => r.placedNow, { full: r => !!r.placedNow }),
    num("acc", "Work", "Accepted", 120, r => (r.sent == null ? null : (share(r) ?? 0)), {
      u: "%",
      full: r => !!r.sent
    }),
    num("last", "Contact", "Last contact", 164, r => r.lastContact, {
      dir: ["Most recent first", "Longest ago first"],
      full: r => !!r.lastContact
    }),
    num("lastdays", "Contact", "Days since last contact", 168, since, { u: "days" }),
    {
      id: "owner",
      g: "Owner",
      l: "Owner",
      w: 160,
      t: "enum",
      quick: true,
      group: true,
      opts: [...values(r => r.owner?.name), "Not assigned"],
      v: r => r.owner?.name || "Not assigned",
      full: r => !!r.owner?.name
    },
    {
      id: "mine",
      g: "Owner",
      l: "Mine",
      w: 96,
      t: "enum",
      opts: ["Mine", "Not mine"],
      v: r => (isMine(r) ? "Mine" : "Not mine")
    }
  ];
}
const HIDE = ["sector", "town", "contacts", "lastdays", "proposals", "req12", "fil12", "needs", "mine"];
const view = (id: string, name: string, ic: string, st: Partial<TView>): TSaved => ({
  id,
  name,
  ic,
  st: { f: [], sort: [{ k: "rel", d: -1 }], group: null, hide: HIDE, ...st }
});
const make = () =>
  tableModel<ClientLine>({
    id: "clients",
    title: "Clients",
    file: "app-clients",
    noun: ["client", "clients"],
    findIn: "Find a client, a sector, a town",
    name: {
      l: "Name",
      g: "Client",
      w: 240,
      v: r => r.name,
      q: r => [r.name, r.sector, r.town].filter(Boolean).join(" ")
    },
    cols: columns,
    rows: () => S.rows,
    key: r => r.id,
    tie: (a, b) =>
      (b.relationship?.points ?? 0) - (a.relationship?.points ?? 0) ||
      (since(a) ?? 1e9) - (since(b) ?? 1e9) ||
      flat(a.name).localeCompare(flat(b.name)),
    last: { col: "last", is: r => Number(since(r) == null) },
    views: [
      view("all", "All clients", "building-2", {}),
      view("open", "With an open need", "briefcase-business", { f: [{ c: "openreq", op: "gte", v: "1" }] }),
      view("mine", "Mine", "user-round", { f: [{ c: "mine", op: "in", v: ["Mine"] }] }),
      view("cold", "No contact for 60 days", "clock-alert", {
        f: [{ c: "lastdays", op: "gte", v: "61" }],
        sort: [{ k: "last", d: 1 }]
      }),
      view("placed", "With people placed", "user-check", {
        f: [{ c: "placed", op: "gte", v: "1" }],
        sort: [{ k: "placed", d: -1 }]
      })
    ],
    open,
    redraw: again
  });
let made: Model<ClientLine> | undefined;
/** made at the first drawing, when what the person kept of it can be read */
export const table = () => (made ??= make());
/** the view "Mine" of someone who manages no client */
export const noneMine = () =>
  table().state.view === "mine" && !table().state.q && table().state.f.length === 1 && !S.rows.some(isMine);

/* ---- the figures over the table ---- */

export function figures() {
  const sum = (of: (r: ClientLine) => number) => S.rows.reduce((a, r) => a + of(r), 0);
  return {
    levels: Object.entries(LEVELS).map(([id, l]) => ({
      id,
      word: l.word,
      n: S.rows.filter(r => levelOf(r) === id).length
    })),
    open: sum(r => r.openNeeds ?? 0),
    openIn: S.rows.filter(r => r.openNeeds).length,
    only: sum(crmOnly),
    placed: sum(r => r.placedNow ?? 0),
    placedAt: S.rows.filter(r => r.placedNow).length,
    /* the needs of the app that close within a week */
    due: [...byClient.values()].flat().filter(n => {
      const d = O01NEED.days(n.closes);
      return d != null && d >= 0 && d <= 7;
    }).length
  };
}

/* ---- reading the lines ---- */

const FIRST = { limit: 200, sort: "lastContact", dir: "desc" };
async function load() {
  const mine = ++S.asks,
    old = () => mine !== S.asks;
  S.phase = "reading";
  readStatus();
  const a: Lines | null = await O01COPY.clients(FIRST, "o01cls");
  if (old() || a?.stale) return;
  if (!a?.clients || a.available === false) {
    Object.assign(S, { phase: a?.empty ? "empty" : "off", reason: a?.reason ?? "", rows: [], total: 0 });
    return again();
  }
  Object.assign(S, { rows: a.clients, total: a.total, short: false, phase: a.total ? "ready" : "empty" });
  if (a.total > a.clients.length) {
    S.phase = "part";
    again();
    /* the others in one question; a server that gives fewer at a time is asked for each page */
    const rest: Lines | null = await O01COPY.clients({ ...FIRST, offset: a.clients.length, rest: true }),
      got = rest?.clients ?? [],
      from: number[] = [];
    for (let at = a.clients.length + got.length; at < a.total; at += a.limit) from.push(at);
    const pages: (Lines | null)[] = await Promise.all(from.map(offset => O01COPY.clients({ ...FIRST, offset })));
    if (old()) return;
    S.rows = [...a.clients, ...got, ...pages.flatMap(p => p?.clients ?? [])];
    S.short = pages.some(p => !p?.clients);
    S.phase = "ready";
  }
  again();
}
export function reload() {
  O01COPY.forget();
  S.records.clear();
  if (S.open) readRecord(S.open);
  load();
  again();
}
export const on: On = { shown, redraw: again, ended: reload };
/** what the list says of the CRM and its copy, and "Copy now": the same on People */
export const LIST = listCopy("clients", {
  live: () => O01COPY.mode === "real",
  here: shown,
  redraw(copying) {
    if (copying) {
      O01COPY.forget();
      readStatus();
    }
    again();
  },
  ended: reload,
  status: () => copy.st
});
async function readStatus() {
  await read();
  readLogos();
  again();
}

/* the server reads the logos of the clients once per visit, when some are not known yet and no import runs */
let asked = false;
async function readLogos() {
  const unknown = copy.st?.logos?.unknown ?? 0;
  if (asked || !unknown || copy.st?.run || O01COPY.mode !== "real") return;
  asked = true;
  const a: { available?: boolean; running?: boolean } | null = await fetch("/api/v3/copy/logos", {
    method: "POST",
    credentials: "same-origin",
    headers: { "content-type": "application/json" },
    body: "{}"
  })
    .then(r => r.json())
    .catch(() => null);
  if (a?.available !== false && a?.running) watchLogos(unknown, 0);
}
/** follows the count of the unknown ones down; at none left, or no change twice, the lines are read again */
const watchLogos = (last: number, still: number) =>
  setTimeout(async () => {
    if (!shown()) return;
    O01COPY.forget();
    await read();
    const left = copy.st?.logos?.unknown ?? 0;
    if (left && left < last) return watchLogos(left, 0);
    if (left && still < 1) return watchLogos(last, still + 1);
    reload();
  }, 4000);

/* ---- the client beside the list ---- */

export async function readRecord(id: string, afresh = false) {
  if (S.records.has(id) && !afresh) return;
  S.records.set(id, null);
  const a: ClientAnswer | null = await O01COPY.client({ id });
  S.records.set(id, a ?? { available: false, reason: "The copy gave no answer" });
  if (S.open === id) again();
}
/** opens a client beside the list; the same line again closes it */
export function open(id: Id | null) {
  S.open = id == null || S.open === id ? null : String(id);
  if (S.open) readRecord(S.open);
  again();
}
export const order = () =>
  table()
    .look()
    .shown.map(r => r.id);
export function walk(by: number) {
  const ids = order(),
    next = ids[ids.indexOf(S.open ?? "") + by];
  if (next == null) return;
  table().state.foc = next;
  open(next);
}

/* ---- the page ---- */

export function newNeed(client = "") {
  shared.O01NNPICK = client ? { client } : null;
  APP.go("o01-newneed");
}
/** before each drawing: the state the address asks for */
export function enter(K: App, state: string) {
  joinNeeds(K);
  if (state === S.state) return;
  Object.assign(S, { state, open: null });
  table().set(state === "find" ? { q: "grid" } : {});
  if (state === "empty") Object.assign(S, { asks: S.asks + 1, phase: "empty", rows: [], total: 0 });
  else load().then(() => state === "panel" && S.rows[0] && open(order()[0]));
}
/** the page comes on screen: how old the copy is is read again */
export function arrive() {
  asked = false;
  LIST.open();
  if (S.phase !== "reading" && S.state !== "empty") readStatus();
}
export function esc() {
  if (table().state.menu) return table().esc();
  if (S.open == null) return table().esc();
  open(null);
  return true;
}
export function key(k: string, e: KeyboardEvent) {
  if (S.open != null && (k === "j" || k === "k")) {
    walk(k === "j" ? 1 : -1);
    return true;
  }
  if (k === "/") {
    e.preventDefault();
    one(document, "#view [data-t-q]")?.focus();
    return true;
  }
  return table().key(k, e);
}
export const said = () => (S.reason ? S.reason : `${APPBRAND.name} could not read its copy of the CRM.`);
