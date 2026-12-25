/* The state of the page of one client: the client the address names, its record in the CRM copy, the tab and the person beside the page.
   client.tsx draws it. A tab makes no call: everything is read from the one answer of the client. */
import { useState } from "react";
import { APP } from "../../_kit/app.ts";
import type { App, Need } from "../../../../src/screen-types.ts";
import { O01COPY } from "../copy.ts";
import { isClientId } from "../copy-ids.ts";
import { listCopy } from "../list-empty.ts";
import { readRecord } from "../people/state.ts";
import { O01NEED } from "../screen-need.ts";
import { shared } from "../shared.ts";
import { pickOf } from "./record.ts";
import { copy, read as readStatus } from "./sync.ts";
import type { Action, ClientAnswer, ClientFound, ClientMissing, Proposal, Request, Visit } from "./types.ts";

export const TABS = [
  { id: "overview", icon: "layout-dashboard", label: "Overview" },
  { id: "activity", icon: "activity", label: "Activity" },
  { id: "conversations", icon: "messages-square", label: "Conversations" },
  { id: "candidates", icon: "users", label: "Candidates" },
  { id: "needs", icon: "briefcase-business", label: "Needs" },
  { id: "teams", icon: "network", label: "Teams" },
  { id: "contacts", icon: "contact", label: "Contacts" },
  { id: "notes", icon: "sticky-note", label: "Notes" },
  { id: "files", icon: "folder", label: "Files" }
] as const;
export type TabId = (typeof TABS)[number]["id"];

export const Q: {
  key: string | null;
  rec: ClientFound | null;
  /** why there is no record; null while it is read */
  gone: ClientMissing | null;
  at: number;
  asks: number;
  /** the older pages a person asked for */
  more: { actions: Action[]; proposals: Proposal[] };
  /** the person beside the page, and the list they come from */
  person: string | null;
  ids: string[];
} = { key: null, rec: null, gone: null, at: 0, asks: 0, more: { actions: [], proposals: [] }, person: null, ids: [] };

const shown = () => document.body.dataset.cur === "o01-client";
export const again = () => {
  if (shown()) APP.redraw();
};

/* ---- the client of the address ---- */

const address = () => new URLSearchParams(location.search);
const named = () => (address().get("client") ?? "").trim();
const asKey = (key: string) => (isClientId(key) ? { id: key } : { name: key });
export const nameSaid = () =>
  Q.rec?.client.name ?? Q.gone?.matches?.[0]?.name ?? (isClientId(Q.key ?? "") ? "This client" : Q.key || "Client");

function take(a: ClientAnswer) {
  Q.at = Date.now();
  if (a.client) return void Object.assign(Q, { rec: a, gone: null });
  /* a page that shows a client keeps it when a later answer fails */
  if (!Q.rec) Q.gone = a;
}
async function read(key: string) {
  const mine = ++Q.asks,
    a: ClientAnswer | null = await O01COPY.client(asKey(key));
  if (mine !== Q.asks || (a && a === Q.rec)) return;
  take(a ?? { available: false, reason: "The copy did not answer" });
  again();
}
/** reads the client again; what is on the page stays until the answer comes */
export function reload() {
  O01COPY.forget();
  if (!Q.rec) Q.gone = null;
  if (Q.key) read(Q.key);
  again();
}
/** how the copy of the CRM stands, and "Copy now" */
export const LIST = listCopy("clients", {
  live: () => O01COPY.mode === "real",
  here: shown,
  redraw: again,
  ended: reload,
  status: () => copy.st
});

/** before each drawing: the client the address names, the kept answer first */
export function enter() {
  const key = named();
  if (key === Q.key) return;
  Object.assign(Q, { key, rec: null, gone: null, more: { actions: [], proposals: [] }, person: null, ids: [] });
  if (!key) {
    Q.gone = { unnamed: true };
    return;
  }
  const kept: ClientAnswer | null = O01COPY.peek("client", asKey(key));
  if (kept) take(kept);
  read(key);
}
/** the page comes on screen: a record older than a minute is read again, and how old the copy is */
export function arrive() {
  if (Q.key && Q.key === named() && Date.now() - Q.at > 60_000) read(Q.key);
  LIST.open();
  /* a server's copy is followed; the sample's is read */
  if (O01COPY.mode !== "real") readStatus().then(again);
}

/* ---- the tab: the address holds it ---- */

export const tabNow = (): TabId => TABS.find(t => t.id === address().get("tab"))?.id ?? "overview";
export function pickTab(tab: string) {
  const to = new URL(location.href);
  if (tab === "overview") to.searchParams.delete("tab");
  else to.searchParams.set("tab", tab);
  history.replaceState(history.state, "", to);
  Q.person = null;
  APP.redraw();
  document.querySelector("#view .scr")?.scrollTo(0, 0);
}

/* ---- the person beside the page ---- */

export function openPerson(id: string | null, ids = Q.ids) {
  Object.assign(Q, { person: Q.person === id ? null : id, ids });
  if (Q.person) readRecord(Q.person, again);
  again();
}
export function walk(by: number) {
  const next = Q.ids[Q.ids.indexOf(Q.person ?? "") + by];
  if (next) openPerson(next);
}

/* ---- the needs ---- */

export const openNeed = (v: Visit, n: Need | undefined) => n && O01NEED.open(v.X.needs.indexOf(n));

export function newNeed(client: string, team?: string) {
  shared.O01NNPICK = { client, ...(team ? { team } : {}) };
  APP.go("o01-newneed");
}
export function startFrom(v: Visit, r: Request) {
  shared.O01NNPICK = pickOf(v, r);
  v.K.go("o01-newneed");
}

/* ---- the keys ---- */

export function esc() {
  if (!Q.person) return false;
  openPerson(null);
  return true;
}
export function key(k: string, e: KeyboardEvent, _K: App) {
  if (e.shiftKey || e.metaKey || e.ctrlKey || e.altKey || document.querySelector("#view dialog[open]")) return false;
  if (Q.person && (k === "j" || k === "k")) {
    walk(k === "j" ? 1 : -1);
    return true;
  }
  const tab = /^[1-9]$/.test(k) && TABS[+k - 1];
  if (!tab) return false;
  pickTab(tab.id);
  return true;
}

/* ---- what a person chose or typed in a tab, kept while they look at another one ---- */

const kept = new Map<string, string>();
export function useKept(name: string, first = "") {
  const at = `${Q.key}|${name}`,
    [v, set] = useState(() => kept.get(at) ?? first);
  return [
    v,
    (to: string) => {
      kept.set(at, to);
      set(to);
    }
  ] as const;
}
