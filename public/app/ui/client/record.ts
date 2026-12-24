/* One client: its record in the CRM copy joined with the needs, the conversations and the notes the app keeps of it. */
import type { App, InboxDoc, Need, Needs, Shared } from "../../../../src/screen-types.ts";
import { O01INBOX } from "../screen-inbox.ts";
import { shared } from "../shared.ts";
import { AppStore } from "../store.ts";
import type { ClientDoc, ClientFound, Request, Talk, Visit } from "./types.ts";

export const flat = (s: unknown) =>
  String(s ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
export const NOTEAM = "No team stated";
/** the team of a request or a contact, "" when nobody stated one */
export const teamSaid = (team: string | null | undefined) => (flat(team) === flat(NOTEAM) ? "" : (team ?? ""));

export function data(K: App): Needs {
  if (!shared.O01) throw new Error("the needs document is not built yet");
  return shared.O01(K);
}

/* ---- the needs of the app and the requests of the CRM ---- */

/** the CRM's number of the request a need came from */
const requestNo = (n: Need) => String(n.boId || n.bo?.id || n.crmId || "");
const idsOf = (r: Request) => [r.id, r.id.replace(/^\D+/, ""), r.reference].filter(Boolean).map(String);
export const same = (n: Need, r: Request) => {
  const no = requestNo(n);
  return (!!no && idsOf(r).includes(no)) || flat(n.need) === flat(r.title);
};
/** the needs of the app that belong to a client: made from one of its requests, or under its name */
export function needsOf(X: Needs, name: string, requests: Request[] = []) {
  const ids = new Set(requests.flatMap(idsOf));
  return X.needs.filter(n => ids.has(requestNo(n)) || (!!n.client && flat(n.client) === flat(name)));
}
export function visitOf(K: App, rec: ClientFound): Visit {
  const X = data(K),
    { name } = rec.client;
  return { K, X, rec, name, needs: needsOf(X, name, rec.needs) };
}
/** what New need starts from: a request of the CRM */
export function pickOf(v: Visit, r: Request): NonNullable<Shared["O01NNPICK"]> {
  const i = (v.X.crm ?? []).findIndex(q => flat(q.t) === flat(r.title) && flat(q.c) === flat(v.name)),
    pick: NonNullable<Shared["O01NNPICK"]> = {
      client: v.name,
      id: r.id.replace(/^\D+/, ""),
      t: r.title,
      c: v.name,
      d: "",
      place: r.place ?? undefined,
      team: teamSaid(r.team) || null
    };
  return i < 0 ? pick : { ...pick, sample: i };
}

/* ---- what is kept of a client here ---- */

/** the end of a key of the store: letters, numbers and lines */
export const keyOf = (id: string, most: number) =>
  id
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, most);
const docKey = (id: string) => `clientdoc.${keyOf(id, 60)}`;
export function docOf(id: string): ClientDoc {
  const d: ClientDoc = AppStore.get(docKey(id), () => ({ decides: {}, notes: [], files: [] }), 1);
  d.decides ??= {};
  d.notes ??= [];
  d.files ??= [];
  return d;
}
export const saveDoc = (id: string) => AppStore.save(docKey(id));
/** marks a contact as the one who decides, or takes the mark away */
export function decide(id: string, contact: string) {
  const { decides } = docOf(id);
  if (decides[contact]) delete decides[contact];
  else decides[contact] = true;
  saveDoc(id);
}

/** the conversations of the Inbox about the needs of a client */
export function talksOf(v: Visit): Talk[] {
  /* the Inbox makes its document the first time it is asked */
  O01INBOX.waitingIds(v.K);
  const box: InboxDoc = AppStore.get("x.inbox", () => ({ c: {} }), 1),
    lines = new Map(O01INBOX.threads(v.K).map(t => [t.id, t]));
  return Object.entries(box.c ?? {}).flatMap(([id, t]) => {
    const line = lines.get(id),
      need = t?.need == null ? undefined : v.X.needs[t.need];
    if (!t || !line || !need || !v.needs.includes(need)) return [];
    return {
      id,
      name: line.name || "Someone",
      need,
      wait: t.status === "waiting" && !t.snooze,
      mine: t.own === 0,
      unread: !!t.unread,
      closed: !!t.archived,
      channel: line.channel ?? "",
      time: line.time ?? "",
      last: line.last ?? "",
      lastBy: line.lastBy ?? ""
    };
  });
}
/** the person in a conversation waits for this person's answer */
export const yourTurn = (t: Talk) => !t.closed && t.wait && t.mine;
/** the Inbox on the conversations of a need */
export function openInbox(v: Visit, need: Need | undefined) {
  if (need) shared.O01INBOXNEED = v.X.needs.indexOf(need);
  v.K.go("o01-inbox");
}

/** the name to show of a contact or a person whom the CRM may hold without one */
export const nameOf = (p: { name: string | null }) => p.name || "No name";
