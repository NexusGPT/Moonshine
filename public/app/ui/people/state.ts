/* The state of the People page: its table, the person beside it, the states it can be opened in, and its keys. people.tsx draws it. */
import { APP } from "../../_kit/app.ts";
import type { App } from "../../../../src/screen-types.ts";
import { O01COPY } from "../copy.ts";
import { one } from "../dom.ts";
import { esc as escFile } from "../person/files.ts";
import { AppStore } from "../store.ts";
import { tableModel, type Id, type Model } from "../table/model.ts";
import { shape } from "./columns.ts";
import { CP, LIST, byRecord, decide, refresh } from "./copy.ts";
import { compare, openPairs } from "./doubles.ts";
import {
  Q,
  again,
  data,
  idx,
  load,
  mine,
  mode,
  ms,
  newForm,
  openPlace,
  page,
  placeOf,
  ranked,
  table
} from "./members.ts";
import type { CopyEvent, CopyRecord, Row, Sheet } from "./types.ts";

/** the record of the CRM of the open person: null for a person only the app holds */
export const beside: { id: string; record: CopyRecord | null } = { id: "", record: null };
export function readRecord(id: string, redraw = again) {
  if (beside.id === id) return;
  Object.assign(beside, { id, record: { loading: true, id } });
  O01COPY.person(id).then((r: (CopyRecord & { available?: boolean; reason?: string }) | null) => {
    if (beside.id !== id) return;
    beside.record = r && r.available !== false ? r : { fail: r?.reason || "The copy did not answer", id };
    if (beside.record.historyIn === "crm") readHistory(id, beside.record, redraw);
    redraw();
  });
}
function readHistory(id: string, record: CopyRecord, redraw: () => void) {
  record.historyRead = { loading: true };
  O01COPY.history(id).then((a: { available?: boolean; reason?: string; history?: CopyEvent[] }) => {
    record.history = a.history ?? [];
    record.historyRead = a.available === false ? { why: a.reason || "The CRM did not answer" } : {};
    if (beside.record === record) redraw();
  });
}
/** opens the person of a line beside the table; the same line again closes them */
export function open(id: Id | null) {
  Q.open = Q.open === id ? null : id;
  if (Q.open == null || !String(Q.open).includes(":")) beside.id = "";
  else readRecord(String(Q.open));
  again();
}
/** the lines a person walks through beside the table: one per person, in the order of the table */
export function order(): Id[] {
  const seen = new Set<Id>();
  return table()
    .look()
    .shown.map(r => r.id)
    .filter(id => {
      const who = String(id).includes(":") ? id : placeOf(id);
      return !seen.has(who) && seen.add(who);
    });
}
export const at = (ids: Id[]) => {
  const now = openPlace();
  return ids.findIndex(id => (now == null ? id === Q.open : !String(id).includes(":") && placeOf(id) === now));
};
export function walk(by: number) {
  const ids = order(),
    next = ids[at(ids) + by];
  if (next == null) return;
  table().state.foc = next;
  open(next);
}
export function openSheet(sheet: Sheet | null) {
  Q.sheet = sheet;
  Object.assign(Q.dup, { i: 0, pick: {} });
  if (sheet === "dup") openPairs(APP);
  if (sheet === "removed" && mode.copy)
    O01COPY.people({ removed: "only", limit: 50 }, "pp-g").then((r: typeof CP.gone) => {
      if (r && r.available !== false) CP.gone = r;
      again();
    });
  again();
}

function make(copy: boolean) {
  const T: Model<Row> = tableModel({
    ...shape(APP, copy, () => T?.state.group ?? null),
    open,
    redraw: again
  });
  return T;
}
function turn(copy: boolean) {
  if (page.T && mode.copy === copy) return;
  mode.copy = copy;
  page.T = make(copy);
  if (Q.last) page.T.set();
}

function setState(K: App, st: string) {
  Object.assign(Q, {
    last: st,
    open: null,
    sheet: null,
    M: null,
    removed: new Map(),
    crm: new Set(),
    seq: new Set(),
    add: { ids: [], to: 1, st: 1 },
    dup: { i: 0, pick: {}, done: new Set() },
    rm: []
  });
  newForm();
  if (st === "loaded") {
    load(K);
    Q.saved = JSON.stringify(mine());
  }
  const R = ranked(),
    X = data(K),
    place = (i: number) => (R[i] ? [idx(K, R[i])] : []),
    bid = X.needs.find(n => n.need === "Bid Manager") ?? X.needs.find(Boolean),
    /* a line of the copy is ticked by its record */
    lineOf = (i: number): Id => (mode.copy ? ([...byRecord(K)].find(([, p]) => p === K.P[i])?.[0] ?? i) : i),
    tick = new Set([0, 2, 3].flatMap(place).map(lineOf)),
    need = { c: "needs", op: "in", v: bid ? [bid.need] : [] };
  if (st === "person") Q.open = place(1).map(lineOf)[0] ?? null;
  if (st === "add-need" && bid) {
    const free = R.filter(p => !ms(K, p).some(m => m.n === bid.i)).slice(0, 3);
    Q.add = { ids: free.map(p => idx(K, p)), to: bid.i, st: 1 };
    Q.sheet = "add";
  }
  if (st === "duplicates") Q.sheet = "dup";
  if (st === "removed") {
    for (const i of place(7))
      Q.removed.set(i, { why: "Asked not to be contacted", by: "Camille R.", at: "2 December", left: 28 });
    for (const i of place(9))
      Q.removed.set(i, { why: "Not a fit for any need", by: "Assem", at: "27 November", left: 23 });
    Q.sheet = "removed";
  }
  const states: { [state: string]: Parameters<Model<Row>["set"]>[0] } = {
    filter: { f: mode.copy ? [need] : [need, { c: "client", op: "in", v: bid ? [bid.client] : [] }] },
    search: { q: "safety" },
    group: mode.copy ? { view: "inneed" } : { view: "byneed" },
    ticked: { tick },
    "add-need": { tick },
    empty: { f: [{ c: "exp", op: "gte", v: "40" }] }
  };
  table().set(states[st]);
  if (Q.open != null && String(Q.open).includes(":")) readRecord(String(Q.open));
}

/** the owner's review can show the states of the copy no click reaches: copystate=import or noanswer, in the sample only */
export function sampleState() {
  const s = /[?&]copystate=(import|noanswer)(&|$)/.exec(location.search)?.[1];
  if (s && O01COPY.mode !== "real") O01COPY.sample.set(s === "import" ? "importing" : "noanswer");
}

/** before each drawing: the table of the copy or of the app's own people, and the state the address asks for */
export function enter(K: App, st: string) {
  decide(turn);
  if (st !== Q.last) setState(K, st);
}
/** the page comes on screen: what other pages changed since is read again */
export function arrive(K: App) {
  Q.M = null;
  LIST.open();
  if (mode.copy) refresh();
  compare(K);
  if (CP.ready) table().ask(true);
}

export function esc() {
  const T = table();
  /* an open file of the person closes first */
  if (escFile()) return true;
  /* an open window or menu of the page takes the key itself */
  if (document.querySelector("#view dialog[open], #view [popover]:popover-open")) {
    if (!T.state.menu) return;
    T.menu(null);
    return true;
  }
  if (T.state.menu) return T.esc();
  if (Q.open != null) {
    open(null);
    return true;
  }
  return T.esc();
}
export function key(k: string, e: KeyboardEvent) {
  if (Q.sheet) return;
  if (Q.open != null && (k === "j" || k === "k")) {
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
/** the width a person gave the panel */
export const width = () => (Q.last === "loaded" ? mine().w : null);
export function setWidth(w: number) {
  mine().w = Math.round(Math.max(340, Math.min(640, w)));
  AppStore.save("ui.people");
  again();
}
