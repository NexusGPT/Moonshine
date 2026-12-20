/* The messaging events job: what happened at the messaging service since the last tick, for a messaging connector that
   offers events() (server/connectors/contracts/messaging.mjs); with any other connector it has nothing to do.
   Each event, by its type:
     reply    lands in the Inbox through receiveMessage (usecases/inbox/receive-message.mjs). Its account is the connection
              whose provider account is the event's accountId (a LinkedIn row first). Its person is the one person whose
              profile address has the LinkedIn handle of the sender's address (found/identity.mjs handleOfValue): the address
              this app's own send named, else the service's own. No connection, no handle, no person or more than one: left
              out and counted, never guessed. A reply that asks not to be contacted again also closes its thread as refused
              (usecases/inbox/close-thread.mjs): the "said no" every send checks (usecases/outreach/block-sql.mjs). It also
              stops, as said no, each sequence's run record whose person joined its campaign at that
              handle, the people of the found lists included, and takes them out of the campaign (saidNo); the service
              itself never adds them again (recipient_opted_out).
     reply-unread  a reply the service named but could not read yet (whether it asks not to be contacted is not known): the
              cursor stays before it and it is read again at the next tick, never passed over; after READ_TRIES tries it
              lands in the Inbox as a reply to read (UNREAD), so a person looks at it, and the cursor goes on.
     account  the state of the connections of that account, as a status report of the service (usecases/connections/
              apply-state-report.mjs): a changed state writes one event and tells its member.
     campaign-person  a person of a sequence's campaign (sequence-campaigns.mjs: the campaign's id on runs[<sequence>]
              [CAMPAIGN], the person's on their run record, enrolment) moved: each step that went is recorded done on their
              run record, as a real send of the campaign (by "campaign", dry false), so the Sequences screen counts it and
              draws where they stand; replied (or asked not to be written to) stops them as replied; an end for another
              reason stops them with its words. A campaign or a person the documents do not name is counted as other.
     other    counted, left as it is.
   The cursor, the id of the last event read, is the app_state row CURSOR_KEY, written after each page: the next tick reads
   on from it. An event read twice writes nothing twice (each use case keeps one of each). At most PAGES pages a tick. */

import { readDoc, JOB_WRITER } from "./docs.mjs";
import { receiveMessage } from "../usecases/inbox/receive-message.mjs";
import { closeThread } from "../usecases/inbox/close-thread.mjs";
import { applyStateReport } from "../usecases/connections/apply-state-report.mjs";
import { handleOfValue } from "../found/identity.mjs";
import { publish as streamPublish } from "../stream/index.mjs";
import { updateDoc } from "./docs.mjs";
import { KEY, inner, sentOf } from "./sequences.mjs";
import { CAMPAIGN, applyMove } from "./sequence-campaigns.mjs";
import { safeKey } from "../routes/v3/state.mjs";

export const CURSOR_KEY = "@server/messaging-events";
export const PAGES = 10;
export const READ_TRIES = 5;
export const UNREAD = "A reply came that could not be read here: open the conversation on the network to read it, and stop the person if they ask.";
const PUT = `insert into app_state (key, value, updated_by) values ($1, $2::jsonb, $3)
  on conflict (key) do update set value = excluded.value, updated_at = now(), updated_by = excluded.updated_by`;
const CONNECTION_SQL = "select id, member_id from connection where provider_account_id = $1 order by (product = 'LinkedIn') desc, id limit 1";
/* shortcut: the handle is compared as stored, lower case; an address stored percent-encoded is not decoded here */
const PEOPLE_SQL = "select id from person where lower(substring(profile_url from 'linkedin\\.com/in/([^/?#]+)')) = $1 order by id limit 2";

/** One reply: { written, refused } or { left: true }. An error of the Inbox's own (a reply it refuses) leaves the reply out. */
async function reply(db, publish, e) {
  const conn = (await db.query(CONNECTION_SQL, [e.accountId])).rows[0];
  const handle = handleOfValue(e.from.profileUrl);
  const people = conn && handle ? (await db.query(PEOPLE_SQL, [handle])).rows : [];
  if (people.length !== 1) return { left: true };
  try {
    const r = await receiveMessage({ db, publish }, {
      connectionId: conn.id, providerMessageId: e.messageId, channel: "LinkedIn", text: e.text, at: e.at,
      personId: people[0].id, newPerson: null, sourceKind: null, sample: false,
    });
    if (e.optOut) await closeThread({ db, publish }, { memberId: conn.memberId, threadId: r.threadId, refused: true });
    return { written: r.written, refused: e.optOut };
  } catch (err) {
    if (err?.name === "InboxError") return { left: true };
    throw err;
  }
}

const own = (o, k) => (o && typeof o === "object" && Object.hasOwn(o, k) ? o[k] : undefined);

/** An opt-out from this handle: each run record of a sequence whose person joined its campaign at it is stopped as said no and
    taken out of the campaign; the sequences job takes out anyone else the campaign holds at it, reading its list
    (sequence-campaigns.mjs). How many records were stopped. */
async function saidNo(db, messaging, handle) {
  if (!handle) return 0;
  let stopped = 0, out = [];
  await updateDoc(db, KEY, (V) => {
    const runs = own(inner(V), "runs") ?? {};
    stopped = 0; out = [];
    for (const seq of Object.keys(runs).filter(safeKey)) {
      const people = own(runs, seq), campaign = own(own(people, CAMPAIGN), "campaign");
      for (const id of Object.keys(people ?? {}).filter(safeKey)) {
        const r = own(people, id);
        if (!r || r.stopped === "said no" || handleOfValue(r.to) !== handle) continue;
        r.stopped = "said no"; stopped++;
        if (typeof r.enrolment === "string" && typeof campaign === "string") out.push({ seq, id, campaign, enrolment: r.enrolment });
      }
    }
    return stopped ? V : null;
  });
  if (typeof messaging.removePerson === "function") for (const x of out) await messaging.removePerson({ campaignId: x.campaign, personId: x.enrolment });
  return stopped;
}
/** The campaign's moves of one page on the run records of x.sequences, in one write: the number of people it named. */
async function moved(db, events) {
  if (!events.length) return 0;
  let named = 0;
  await updateDoc(db, KEY, (V) => {
    const D = inner(V), runs = own(D, "runs") ?? {};
    named = 0;
    for (const e of events) {
      const seq = Object.keys(runs).find((k) => safeKey(k) && own(own(runs, k), CAMPAIGN)?.campaign === e.campaignId);
      const people = seq && own(runs, seq), person = people && Object.keys(people).find((k) => safeKey(k) && own(people, k)?.enrolment === e.personId);
      const s = person && (Array.isArray(D.list) ? D.list : []).find((x) => x && x.id === seq);
      if (!s) continue;
      named++;
      applyMove(s, own(people, person), e);
      s.sent = sentOf(D, seq);
    }
    return named ? V : null;
  });
  return named;
}

/**
 * @param {{ db: object, messaging: object, publish?: Function, now?: Date }} o
 * @returns {Promise<{ ok: boolean, note: string }>}
 */
export async function runMessagingEvents({ db, messaging, publish = streamPublish, now = new Date() }) {
  if (typeof messaging?.events !== "function") return { ok: true, note: "the messaging connector has no events to read" };
  const kept = await readDoc(db, CURSOR_KEY);
  let after = typeof kept?.value?.after === "string" ? kept.value.after : undefined;
  const tries = kept?.value?.tries && typeof kept.value.tries === "object" ? kept.value.tries : {};
  const n = { replies: 0, refused: 0, accounts: 0, people: 0, left: 0, other: 0, unread: 0 };
  for (let page = 0; page < PAGES; page++) {
    const got = await messaging.events(after ? { after } : {});
    const moves = got.events.filter((e) => e.type === "campaign-person"), named = await moved(db, moves);
    n.people += named; n.other += moves.length - named;
    let stop = null;
    for (const [i, e] of got.events.entries()) {
      if (e.type === "reply-unread") {
        const t = (Object.hasOwn(tries, e.id) ? Number(tries[e.id]) || 0 : 0) + 1;
        if (t < READ_TRIES) { stop = { i, tries: { [e.id]: t } }; n.unread++; break; }
        const r = await reply(db, publish, { ...e, text: UNREAD, optOut: false });
        if (r.left) n.left++;
        if (r.written) n.replies++;
        continue;
      }
      if (e.type === "account") {
        n.accounts += (await applyStateReport(db, { messagingAccountId: e.accountId, state: e.state, reason: e.reason, at: e.at }, { publish })).changed.length;
      } else if (e.type === "reply") {
        if (e.optOut) await saidNo(db, messaging, handleOfValue(e.from?.profileUrl));
        const r = await reply(db, publish, e);
        if (r.left) n.left++;
        if (r.written) n.replies++;
        if (r.refused) n.refused++;
      } else if (e.type !== "campaign-person") n.other++;
    }
    /* a reply not read yet: the cursor stays right before it */
    const next = !stop ? got.after : stop.i > 0 ? got.events[stop.i - 1].id : after;
    if ((next && next !== after) || stop) {
      after = next || after;
      await db.query(PUT, [CURSOR_KEY, JSON.stringify({ after: after ?? null, at: now.toISOString(), ...(stop ? { tries: stop.tries } : {}) }), JOB_WRITER]);
    }
    if (stop || !got.more) break;
  }
  return { ok: true, note: `${n.replies} replies in the Inbox (${n.refused} asked not to be contacted), ${n.accounts} accounts changed, ${n.people} people of campaigns moved; left as they are: ${n.left} replies of no one known, ${n.other} other events${n.unread ? `; a reply not read yet: read again at the next tick` : ""}` };
}
