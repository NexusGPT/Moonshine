/* The messaging events job: what happened at the messaging service since the last tick, for a messaging connector that
   offers events() (server/connectors/contracts/messaging.ts); with any other connector it has nothing to do.
   Each event, by its type:
     reply    lands in the Inbox through receiveMessage (usecases/inbox/receive-message.ts). Its account is the connection
              whose provider account is the event's accountId (a LinkedIn row first). Its person is the one person whose
              profile address has the LinkedIn handle of the sender's address (found/identity.ts handleOfValue): the address
              this app's own send named, else the service's own. A person row first; with none, the one person of the
              sequences' documents (sequences.ts peopleOf) or of a run record that joined a campaign at that address, written
              as a person row with the reply. No connection, no handle, no person or more than one: left out, never guessed,
              and kept with why on the cursor's row (left, the last LEFT_MAX) and in the log, by its event and thread ids.
              The service's thread is kept with the conversation (usecases/inbox/reply-message.ts keepServiceThread), so
              the Inbox answers into that thread, from that account only. What the service sent into it (sent: the steps of a
              campaign) joins the conversation as the member's own messages, once each.
              A reply that asks not to be contacted again also closes its thread as refused
              (usecases/inbox/close-thread.ts): the "said no" every send checks (usecases/outreach/block-sql.ts). It also
              stops, as said no, each sequence's run record whose person joined its campaign at that
              handle, the people of the found lists included, and takes them out of the campaign (saidNo); the service
              itself never adds them again (recipient_opted_out).
     reply-unread  a reply the service named but could not read yet (whether it asks not to be contacted is not known): the
              cursor stays before it and it is read again at the next tick, never passed over; after READ_TRIES tries it
              lands in the Inbox as a reply to read (UNREAD), so a person looks at it, and the cursor goes on.
     account  the state of the connections of that account, as a status report of the service (usecases/connections/
              apply-state-report.ts): a changed state writes one event and tells its member. An account signed in with a
              link this app keeps (linkId: usecases/connections/request-sign-in.ts) first connects that link's row with it,
              so a sign-in finished while the server restarted reaches its member.
   Each tick, before the events, every sign-in link the app keeps is read once (resumeSignIns): a used one connects its row.
     campaign-person  a person of a sequence's campaign (sequence-campaigns.ts: the campaign's id on runs[<sequence>]
              [CAMPAIGN], the person's on their run record, enrolment) moved: each step that went is recorded done on their
              run record, as a real send of the campaign (by "campaign", dry false), so the Sequences screen counts it and
              draws where they stand; replied stops them as replied, asked not to be written to as said no; an end for another
              reason stops them with its words. A campaign or a person the documents do not name is counted as other.
     send     a message of the Inbox that waits or failed after the service took it, and why: kept beside the message (usecases/
              inbox/reply-message.ts keepSendState), so the conversation says so until it goes. A campaign's step, which no
              conversation holds yet, is counted as other.
     other    counted, left as it is.
   The cursor, the id of the last event read, is the app_state row CURSOR_KEY, written after each page: the next tick reads
   on from it. An event read twice writes nothing twice (each use case keeps one of each). At most PAGES pages a tick. */

import type { Database, Queryable, Rows } from "../db/database.ts";
import type { Hosted } from "../usecases/connections/request-sign-in.ts";
import type { AnyMessaging, Event } from "../../connectors/contracts/messaging.ts";
import type { JobPerson, LeftReply, SequencesDoc, Why } from "./stored-docs.ts";
/** The database with its transactions. */
export type EventsDb = Queryable & Pick<Database, "transaction">;
/** What the job uses of a messaging connector. */
export type EventsMessaging = Partial<Pick<AnyMessaging, "send" | "events" | "removePerson">> &
  ({ signInLink?: undefined; readSignInLink?: undefined } | Hosted);
/** A reply as it lands in the Inbox. */
export type Reply = Omit<Extract<Event, { type: "reply" }>, "type">;
/** The people of the documents and the sequences' run records, read when a reply needs them. */
export type Docs = () => Promise<{ people: Map<string, JobPerson>; runs: SequencesDoc["runs"] }>;
/** Why a reply is left out. */
export type NoOne = { why: Why; id?: undefined; newPerson?: undefined };
import type { Publish } from "../usecases/types.ts";
import { readDoc, JOB_WRITER } from "./docs.ts";
import { faultOf } from "../db/database.ts";
import { messageIdFor } from "../usecases/inbox/ids.ts";
import { receiveMessage } from "../usecases/inbox/receive-message.ts";
import { closeThread } from "../usecases/inbox/close-thread.ts";
import { keepSendState, keepServiceThread } from "../usecases/inbox/reply-message.ts";
import { applyStateReport } from "../usecases/connections/apply-state-report.ts";
import { linkUsed, resumeSignIns } from "../usecases/connections/request-sign-in.ts";
import { handleOf, handleOfValue, handleSql } from "../found/identity.ts";
import { publish as streamPublish } from "../stream/index.ts";
import { updateDoc } from "./docs.ts";
import { KEY, inner, sentOf, peopleOf, str } from "./sequences.ts";
import { CAMPAIGN, applyMove } from "./sequence-campaigns.ts";
import { safeKey } from "../routes/v3/state.ts";
import { loadSettings } from "../../settings/load.ts";

export const CURSOR_KEY = "@server/messaging-events";
export const PAGES = 10;
export const READ_TRIES = 5;
/** The replies left out, kept on the cursor's row so a person can see them: the last ones only. */
export const LEFT_MAX = 50;
const LOG = "[app:schedule] messaging events:";
export const UNREAD =
  "A reply came that could not be read here: open the conversation on the network to read it, and stop the person if they ask.";
const PUT = `insert into app_state (key, value, updated_by) values ($1, $2::jsonb, $3)
  on conflict (key) do update set value = excluded.value, updated_at = now(), updated_by = excluded.updated_by`;
const CONNECTION_SQL =
  "select id, member_id from connection where provider_account_id = $1 order by (product = 'LinkedIn') desc, id limit 1";
const SENT_SQL = `insert into message (id, connection_id, thread_id, text, at, sample, direction, send_mode, provider_message_id)
  values ($1, $2, $3, $4, $5, false, 'out', 'live', $6) on conflict do nothing`;
const PEOPLE_SQL = `select id from person where ${handleSql("profile_url")} = $1 order by id limit 2`;
const PERSON_ID_SQL = "select 1 from person where id = $1";

/**
 * Who a reply at this handle comes from: the one person row at it; with none, the one person of the sequences' documents at it, or
 * of a run record that joined a campaign at it, with the person row to write ({ id, newPerson }); else { why }, never a guess.
 * The documents only link the handle to an id: a page can write them, so no field of theirs is copied. The row holds the name the
 * messaging service gave the sender (the reply's thread participant), the sender's address and nothing else, never sample.
 */
async function senderOf(
  db: Queryable,
  handle: string,
  docs: Docs,
  e: Reply,
  now: Date
): Promise<NoOne | { id: string; newPerson: object | null; why?: undefined }> {
  const { rows }: Rows<{ id: string }> = await db.query(PEOPLE_SQL, [handle]);
  if (rows.length === 1) return { id: rows[0].id, newPerson: null };
  if (rows.length > 1) return { why: "two people have its LinkedIn handle" };
  /* the identities at this handle, one per id: each person of the documents with it now, and each id a run record joined a campaign
     at it, only while the documents give that id no other handle now (an id that has another handle now is someone else) */
  const { people, runs } = await docs(),
    ids: Set<string> = new Set();
  for (const [id, p] of people) if (!p.twice && handleOf(p) === handle) ids.add(id);
  for (const seq of Object.keys(runs).filter(safeKey))
    for (const id of Object.keys(own(runs, seq) ?? {}).filter(safeKey)) {
      if (handleOfValue(own(own(own(runs, seq), id), "to")) !== handle) continue;
      const p = people.get(id),
        current = p && !p.twice ? handleOf(p) : null;
      if (current && current !== handle)
        return {
          why: "the person who joined a campaign at its LinkedIn handle has another handle in the documents now"
        };
      ids.add(id);
    }
  if (ids.size !== 1)
    return { why: ids.size ? "two people have its LinkedIn handle" : "no one known has its LinkedIn handle" };
  const [id] = ids;
  if (people.get(id)?.twice) return { why: "two people share the id of the person at its LinkedIn handle" };
  if ((await db.query(PERSON_ID_SQL, [id])).rows.length)
    return { why: "a person of another LinkedIn handle has the id of the person at it" };
  const name = str(e.from?.name).split(/\s+/);
  return {
    id,
    newPerson: {
      id,
      firstName: name[0] ?? "",
      lastName: name.slice(1).join(" "),
      headline: null,
      location: null,
      profileUrl: e.from.profileUrl,
      languages: [],
      experiences: [],
      education: [],
      notice: null,
      fetchedAt: now.toISOString(),
      sample: false
    }
  };
}

/** One reply: { written, refused } or { left: why }. An error of the Inbox's own (a reply it refuses) leaves the reply out. */
async function reply(
  db: EventsDb,
  publish: Publish,
  e: Reply,
  docs: Docs,
  now: Date
): Promise<
  { written: boolean; refused: boolean; left?: undefined } | { left: string; written?: undefined; refused?: undefined }
> {
  const { rows }: Rows<{ id: string; memberId: string }> = await db.query(CONNECTION_SQL, [e.accountId]);
  const conn = rows[0];
  if (!conn) return { left: "no connection of this app has its account" };
  const handle = handleOfValue(e.from?.profileUrl);
  if (!handle) return { left: "its sender has no LinkedIn handle" };
  const who = await senderOf(db, handle, docs, e, now);
  if (who.why) return { left: who.why };
  try {
    const r = await receiveMessage(
      { db, publish },
      {
        connectionId: conn.id,
        providerMessageId: e.messageId,
        channel: "LinkedIn",
        text: e.text,
        at: e.at,
        personId: who.id,
        newPerson: who.newPerson,
        sourceKind: null,
        sample: false
      }
    );
    await keepServiceThread(db, r.threadId, {
      threadId: e.threadId,
      accountId: e.accountId,
      meaning: e.meaning
    });
    for (const m of e.sent ?? [])
      await db.query(SENT_SQL, [messageIdFor(conn.id, m.id), conn.id, r.threadId, m.text, m.at, m.id]);
    if (e.optOut) await closeThread({ db, publish }, { memberId: conn.memberId, threadId: r.threadId, refused: true });
    return { written: r.written, refused: e.optOut };
  } catch (err) {
    if (faultOf(err).name === "InboxError") return { left: "the Inbox refused it" };
    throw err;
  }
}

const own: <O extends object, K extends keyof O>(o: O | null | undefined, k: K) => O[K] | undefined = (o, k) =>
  o && typeof o === "object" && Object.hasOwn(o, k) ? o[k] : undefined;

/** An opt-out from this handle: each run record of a sequence whose person joined its campaign at it is stopped as said no and
    taken out of the campaign; the sequences job takes out anyone else the campaign holds at it, reading its list
    (sequence-campaigns.ts). How many records were stopped. */
async function saidNo(db: Queryable, messaging: EventsMessaging, handle: string | null) {
  if (!handle) return 0;
  let stopped = 0,
    out: { seq: string; id: string; campaign: string; enrolment: string }[] = [];
  await updateDoc(db, KEY, V => {
    const runs = own(inner(V), "runs") ?? {};
    stopped = 0;
    out = [];
    for (const seq of Object.keys(runs).filter(safeKey)) {
      const people = own(runs, seq),
        campaign = own(own(people, CAMPAIGN), "campaign");
      for (const id of Object.keys(people ?? {}).filter(safeKey)) {
        const r = own(people, id);
        if (!r || r.stopped === "said no" || handleOfValue(r.to) !== handle) continue;
        r.stopped = "said no";
        stopped++;
        if (typeof r.enrolment === "string" && typeof campaign === "string")
          out.push({ seq, id, campaign, enrolment: r.enrolment });
      }
    }
    return stopped ? V : null;
  });
  if (typeof messaging.removePerson === "function")
    for (const x of out) await messaging.removePerson({ campaignId: x.campaign, personId: x.enrolment });
  return stopped;
}
/** The campaign's moves of one page on the run records of x.sequences, in one write: the number of people it named. */
async function moved(db: Queryable, events: Extract<Event, { type: "campaign-person" }>[], zone: string) {
  if (!events.length) return 0;
  let named = 0;
  await updateDoc(db, KEY, V => {
    const D = inner(V),
      runs = own(D, "runs") ?? {};
    named = 0;
    for (const e of events) {
      const seq = Object.keys(runs).find(k => safeKey(k) && own(own(runs, k), CAMPAIGN)?.campaign === e.campaignId);
      const people = seq && own(runs, seq),
        person = people && Object.keys(people).find(k => safeKey(k) && own(people, k)?.enrolment === e.personId);
      const s = person && (Array.isArray(D.list) ? D.list : []).find(x => x && x.id === seq);
      const r = s && own(people, person);
      if (!r) continue;
      named++;
      applyMove(s, r, zone, e);
      s.sent = sentOf(D, seq);
    }
    return named ? V : null;
  });
  return named;
}

export async function runMessagingEvents({
  db,
  messaging,
  publish = streamPublish,
  now = new Date(),
  hours
}: {
  db: Database;
  messaging: EventsMessaging;
  publish?: Publish;
  now?: Date;
  hours?: { time_zone: string };
}): Promise<{ ok: boolean; note: string }> {
  if (typeof messaging?.events !== "function")
    return { ok: true, note: "the messaging connector has no events to read" };
  const zone = (hours ?? loadSettings().sending_hours).time_zone;
  const kept = await readDoc(db, CURSOR_KEY);
  let after = typeof kept?.value?.after === "string" ? kept.value.after : undefined;
  const tries = kept?.value?.tries && typeof kept.value.tries === "object" ? kept.value.tries : {};
  const n = { replies: 0, refused: 0, accounts: 0, people: 0, left: 0, other: 0, unread: 0 };
  if (typeof messaging.readSignInLink === "function")
    n.accounts += await resumeSignIns(db, messaging, { publish, now });
  /* the sequences' people and run records, read once a run and only when a reply needs them */
  let read: ReturnType<Docs> | null = null;
  const docs: Docs = () =>
    (read ??= (async () => ({
      people: await peopleOf(db),
      runs: own(inner((await readDoc(db, KEY))?.value), "runs") ?? {}
    }))());
  const wasLeft = Array.isArray(kept?.value?.left) ? kept.value.left : [],
    leftOut: LeftReply[] = [];
  const leave = (e: Reply | Omit<Reply, "text" | "optOut">, why: string) => {
    n.left++;
    leftOut.push({ id: e.id, at: e.at, threadId: e.threadId ?? null, accountId: e.accountId ?? null, why });
    console.log(`${LOG} the reply ${e.id} of the thread ${e.threadId ?? "(none)"} is left out: ${why}`);
  };
  for (let page = 0; page < PAGES; page++) {
    const got = await messaging.events(after ? { after } : {});
    const moves = got.events.filter(e => e.type === "campaign-person"),
      named = await moved(db, moves, zone);
    n.people += named;
    n.other += moves.length - named;
    let stop = null;
    for (const [i, e] of got.events.entries()) {
      if (e.type === "reply-unread") {
        const t = (Object.hasOwn(tries, e.id) ? Number(tries[e.id]) || 0 : 0) + 1;
        if (t < READ_TRIES) {
          stop = { i, tries: { [e.id]: t } };
          n.unread++;
          break;
        }
        const r = await reply(db, publish, { ...e, text: UNREAD, optOut: false }, docs, now);
        if (r.left) leave(e, r.left);
        if (r.written) n.replies++;
        continue;
      }
      if (e.type === "account") {
        if (e.linkId && e.state === "connected")
          n.accounts +=
            (await linkUsed(db, { linkId: e.linkId, accountId: e.accountId, at: e.at }, { publish }))?.changed.length ??
            0;
        n.accounts += (
          await applyStateReport(
            db,
            { messagingAccountId: e.accountId, state: e.state, reason: e.reason, at: e.at },
            { publish }
          )
        ).changed.length;
      } else if (e.type === "reply") {
        if (e.optOut) await saidNo(db, messaging, handleOfValue(e.from?.profileUrl));
        const r = await reply(db, publish, e, docs, now);
        if (r.left) leave(e, r.left);
        if (r.written) n.replies++;
        if (r.refused) n.refused++;
      } else if (e.type === "send") {
        if (!(await keepSendState(db, e))) n.other++;
      } else if (e.type !== "campaign-person") n.other++;
    }
    /* a reply not read yet: the cursor stays right before it */
    const next = !stop ? got.after : stop.i > 0 ? got.events[stop.i - 1].id : after;
    if ((next && next !== after) || stop) {
      after = next || after;
      const left = [...wasLeft.filter(x => !leftOut.some(y => y.id === x?.id)), ...leftOut].slice(-LEFT_MAX);
      await db.query(PUT, [
        CURSOR_KEY,
        JSON.stringify({
          after: after ?? null,
          at: now.toISOString(),
          ...(stop ? { tries: stop.tries } : {}),
          ...(left.length ? { left } : {})
        }),
        JOB_WRITER
      ]);
    }
    if (stop || !got.more) break;
  }
  return {
    ok: true,
    note: `${n.replies} replies in the Inbox (${n.refused} asked not to be contacted), ${n.accounts} accounts changed, ${n.people} people of campaigns moved; left as they are: ${n.left} replies of no one known, ${n.other} other events${n.unread ? `; a reply not read yet: read again at the next tick` : ""}`
  };
}
