/* The conversations of a real installation: those saved in x.inbox and those the messaging connection wrote in the app's database. A
   conversation is named only after the person whose own id it stored; a stored place in the list names nobody. */
import type { App, Needs, Person } from "../../../../src/screen-types.ts";
import type { Who } from "../inbox-team.ts";
import { dayLabel, hhmm, msOf, timeOf } from "./times.ts";
import type { Entry, InboxDoc, LastMessage, Made, Msg, ServerThread, Thread } from "./types.ts";

/** the person's own id as a conversation stores it: "bo:<CRM id>" of a person read from the firm's database, else "id:<id>" */
export const whoOf = (p: Person | undefined) => {
  if (!p) return null;
  if (p.bo && p.bo.id != null && p.bo.id !== "") return `bo:${p.bo.id}`;
  return p.id != null && p.id !== "" ? `id:${p.id}` : null;
};
/** the place each person stands at now, by their own id */
export const placesOf = (P: Person[]) => {
  const at = new Map<string, number>();
  P.forEach((p, i) => {
    const w = whoOf(p);
    if (w != null && !at.has(w)) at.set(w, i);
  });
  return at;
};
/** where the person of a started conversation stands, -1 when it does not show: in real mode only its own mode and a stored id count;
    one stored before the id was kept shows in the sample by its place */
export const madeAt = (m: Made | null | undefined, real: boolean, P: Person[], at: Map<string, number>) => {
  const mode = real ? "real" : "sample";
  if (!m || (m.mode != null && m.mode !== mode)) return -1;
  if (m.who == null) return !real && m.mode == null && typeof m.p === "number" && P[m.p] ? m.p : -1;
  return at.get(m.who) ?? -1;
};

/** what the document keeps of a conversation nobody touched yet */
export const entryOf = (t: Thread, person: number | null): Entry => ({
  unread: t.unread,
  own: t.own,
  status: t.wait ? "waiting" : "answered",
  snooze: null,
  archived: false,
  need: t.need ? t.need.i : null,
  person,
  replies: [],
  since: t.since || 0
});
/** when the last message of these conversations was written; 0 when none has a time */
export const newest = (ts: Thread[]) => Math.max(0, ...ts.flatMap(t => t.msgs.map(m => m.ms || 0)));

/* the account's product, as the server names it, in lower case */
const PRODUCT: { [product: string]: string } = { linkedin: "li", "linkedin recruiter": "rec", outlook: "ol" };
const NOTHING = ["Nothing to answer", "Answered", "Done"],
  ANSWER = ["Answer the reply", "The person waits on an answer", "Today"];
const why = (theirs: boolean, need?: string) => [
  ["Answers the last reply", theirs ? "the last message of the person" : "the thread so far"],
  need ? ["Names the next step of the need", need] : ["Asks for the CV", "to read it against a need"]
];

function saved(K: App, X: Needs, doc: InboxDoc, channels: { [channel: string]: unknown }) {
  const at = placesOf(K.P),
    started = new Set((Array.isArray(doc.made) ? doc.made : []).filter(m => m?.id != null).map(m => m.id)),
    out: Thread[] = [];
  for (const [id, e] of Object.entries(doc.c && typeof doc.c === "object" ? doc.c : {})) {
    /* one started on this page is drawn from the list `made`, under the person whose id it stored */
    if (!e || typeof e !== "object" || started.has(id)) continue;
    const p = e.who != null ? at.get(e.who) : undefined;
    if (p == null) continue;
    const app = e.application && typeof e.application === "object" ? e.application : null,
      all = (Array.isArray(e.msgs) ? e.msgs : [])
        .filter(m => m && typeof m.t === "string")
        .map(m => ({ m, ms: msOf(m) })),
      msgs: Msg[] = [];
    let day = "";
    all.forEach(({ m, ms }, i) => {
      const d = dayLabel(ms, m.day);
      if (d && d !== day) msgs.push({ day: d });
      day = d || day;
      msgs.push({
        by: typeof m.by === "string" || typeof m.by === "number" ? m.by : 0,
        at: hhmm(ms, m.at),
        ms,
        t: m.t,
        ...(i === 0 && app?.file ? { file: app.file } : {})
      });
    });
    const last = all.at(-1),
      since = all.filter(x => x.m.by === "them").at(-1)?.ms ?? Number.NaN,
      need = e.need != null ? X.needs[e.need] || null : null,
      wait = e.status === "waiting";
    out.push({
      id,
      p,
      ch: e.ch && channels[e.ch] ? e.ch : e.ch === "mail" ? "ol" : "li",
      real: true,
      ...(app ? { kind: "app" } : {}),
      need,
      own: e.own ?? null,
      wait,
      unread: !!e.unread,
      time: last ? timeOf(last.ms, last.m) : "",
      since,
      msgs,
      why: why(Number.isFinite(since), need?.need),
      next: !wait ? NOTHING : app ? ["Add to a need", "Nobody took this application yet", "Today"] : ANSWER
    });
  }
  return out;
}

const HELD = new Map([
  ["waiting", "Not sent yet"],
  ["unknown", "It may not have gone"]
]);
/** under a message that did not go, or not yet: that, and why */
const noteOf = ({ undelivered: u, sendMode }: LastMessage) => {
  if (sendMode === "dry run") return { note: "Not sent: dry run." };
  return u ? { note: `${HELD.get(u.state) ?? "Not sent"}${u.reason ? `: ${u.reason}` : ""}.` } : {};
};

/** a conversation of the app's database, with its messages (the last one alone until it is opened) and what was sent from here since it was read */
function received(K: App, it: ServerThread, me: Who): Thread | null {
  const p = K.P.findIndex(x => x?.id != null && String(x.id) === String(it.person.id));
  if (p < 0) return null;
  const lm = it.lastMessage,
    ms = lm ? Date.parse(lm.at) : Number.NaN,
    theirs = lm?.direction === "in",
    own = it.ownedByMe ? me : (it.owner?.id ?? null),
    since = (Array.isArray(it.sent) ? it.sent : []).map(x => ({
      by: me,
      at: hhmm(Date.parse(x.at)),
      ms: Date.parse(x.at),
      t: x.text
    })),
    wait = !!it.waiting && !since.length,
    said: (Msg & { ms: number })[] = (it.messages ?? []).map(m => ({
      by: m.direction === "in" ? "them" : m.mine ? me : (m.author?.memberId ?? 0),
      at: hhmm(Date.parse(m.at)),
      ms: Date.parse(m.at),
      t: m.text,
      ...noteOf(m)
    })),
    msgs: Msg[] = [];
  if (!said.length && lm) said.push({ by: theirs ? "them" : (own ?? 0), at: hhmm(ms), ms, t: lm.text, ...noteOf(lm) });
  let day = "";
  for (const m of [...said, ...since]) {
    if (dayLabel(m.ms) !== day) msgs.push({ day: dayLabel(m.ms) });
    day = dayLabel(m.ms);
    msgs.push(m);
  }
  return {
    id: it.threadId,
    p,
    ch: PRODUCT[String(it.product || "").toLowerCase()] || "li",
    real: true,
    srv: true,
    mine: !!it.mine,
    need: null,
    own,
    wait,
    unread: wait,
    time: lm ? timeOf(ms) : "",
    since: theirs ? ms : Number.NaN,
    meaning: theirs && !since.length ? it.meaning : null,
    msgs,
    why: why(theirs),
    next: wait ? ANSWER : NOTHING
  };
}

/** every conversation of a person on the page: those that wait first, the longest wait first */
export function storedThreads(
  K: App,
  X: Needs,
  doc: InboxDoc,
  server: ServerThread[],
  me: Who,
  channels: { [channel: string]: unknown }
) {
  const out = saved(K, X, doc, channels),
    drawn = new Set(out.map(t => t.id));
  for (const it of server) {
    const t = drawn.has(it.threadId) ? null : received(K, it, me);
    if (t) out.push(t);
  }
  const since = (t: Thread) => (t.wait && Number.isFinite(t.since) ? (t.since ?? 0) : Number.MAX_VALUE);
  return out.sort((a, b) => Number(b.wait) - Number(a.wait) || since(a) - since(b));
}

/** the person of an application joins the people when new, with the same fields as the people already there */
export const joinPeople = (K: App, p: Person) => {
  const P = K.D?.people || K.P,
    at = P.indexOf(p),
    i = at < 0 && p?.id != null ? P.findIndex(x => x?.id === p.id) : at;
  if (i >= 0) return { i, isNew: false };
  const had = new Map(Object.entries(p)),
    fields = Object.entries(P[0] || p).map(([k, v]) => [k, had.get(k) ?? (Array.isArray(v) ? [] : null)]);
  P.push(JSON.parse(JSON.stringify(Object.fromEntries(fields))));
  return { i: P.length - 1, isNew: true };
};
