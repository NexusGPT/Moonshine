/* Use case: the caller's alerts feed. In: { db, memberId }. One SQL statement.
   Out: the alerts payload (screens/api-search.mjs).
   - rows: every alert of the caller (alert.member_id = caller), unread first, then newest first, then id.
     Each row joins the thing its target names, to say who or what it is about:
       thread -> the person and the latest incoming message · need -> the need's title, client and the
       people still to review, with the strongest of them · connection -> the product, its state and the
       latest stop reason · note -> its author, the person it is on and its text ·
       sequence-enrolment / message-draft -> the person · member -> that member's name.
   - tabs: all, unread, mentions (kind mention), accounts (kind account stopped).
   - empty-state facts: the caller's connections connected of total, the schedule of the caller's
     running campaigns, the weekly interview target (preference, default 5). */

/** @import { Database, Rows } from "../../db/database.mjs" */
/** One alert with the facts joined to it (ALERTS_SQL); the joined columns are null when the alert has no such target.
    @typedef {{ alertId: string, kind: string, read: boolean, at: string, target: { record: string, id: string }, sample: boolean,
      threadPerson: string | null, threadText: string | null, needTitle: string | null, needClient: string | null, toReview: number | null,
      bestName: string | null, bestScore: number, needId: string | null, product: string | null, connectionState: string | null,
      stopReason: string | null, connectionId: string | null, noteAuthor: string | null, notePerson: string | null, noteText: string | null,
      notePersonId: string | null, otherPerson: string | null, otherMember: string | null }} AlertJoin */
import { isoSql, needTitleSql } from "./sql.mjs";

export const EMPTY_LINE = "Nothing happened while you were away.";
export const DEFAULT_WEEKLY_INTERVIEWS = 5;
const PERSON_NAME = (/** @type {string} */ a) => `btrim(${a}.first_name || ' ' || ${a}.last_name)`;

export const ALERTS_SQL = `
with mine as (select a.* from alert a where a.member_id = $1),
rows as (
  select a.id, a.kind, a.read, a.at, a.target, a.sample,
    tp.name as thread_person, tp.person_id as thread_person_id, tm.text as thread_text,
    coalesce(${needTitleSql("n")}, nc.name) as need_title, nc.name as need_client, n.id as need_id, nr.to_review, nr.best_name, nr.best_score,
    cn.product, cn.state as connection_state, cn.id as connection_id, ce.reason as stop_reason, ce.at as stopped_at,
    nb.name as note_author, np.name as note_person, np.id as note_person_id, nt.text as note_text,
    op.name as other_person, op.id as other_person_id, ob.name as other_member
  from mine a
  left join lateral (
    select t.person_id, ${PERSON_NAME("p")} as name from thread t join person p on p.id = t.person_id
    where a.target->>'record' = 'thread' and t.id = a.target->>'id') tp on true
  left join lateral (
    select m.text from message m where a.target->>'record' = 'thread' and m.thread_id = a.target->>'id' and m.direction = 'in'
    order by m.at desc, m.id desc limit 1) tm on true
  left join need n on a.target->>'record' = 'need' and n.id = a.target->>'id'
  left join client nc on nc.id = n.client_id
  left join lateral (
    select count(*)::int as to_review,
      (array_agg(${PERSON_NAME("p")} order by s.value desc, p.id))[1] as best_name,
      max(s.value) as best_score
    from score s join person p on p.id = s.person_id
    where n.id is not null and s.need_id = n.id and not exists (
      select 1 from decision d where d.need_id = n.id and d.person_id = s.person_id)) nr on true
  left join connection cn on a.target->>'record' = 'connection' and cn.id = a.target->>'id'
  left join lateral (
    select e.reason, e.at from connection_event e where cn.id is not null and e.connection_id = cn.id and e.kind = 'stopped'
    order by e.at desc, e.id desc limit 1) ce on true
  left join note nt on a.target->>'record' = 'note' and nt.id = a.target->>'id'
  left join member nb on nb.id = nt.author_id
  left join lateral (
    select p.id, ${PERSON_NAME("p")} as name from person p where nt.subject->>'kind' = 'person' and p.id = nt.subject->>'id') np on true
  left join lateral (
    select p.id, ${PERSON_NAME("p")} as name from person p where p.id = case a.target->>'record'
      when 'sequence-enrolment' then (select se.person_id from sequence_enrolment se where se.id = a.target->>'id')
      when 'message-draft' then (select md.person_id from message_draft md where md.id = a.target->>'id')
      when 'person' then a.target->>'id' end) op on true
  left join member ob on a.target->>'record' = 'member' and ob.id = a.target->>'id'
)
select
  (select coalesce(json_agg(json_build_object(
     'alertId', r.id, 'kind', r.kind, 'read', r.read, 'at', ${isoSql("r.at")}, 'target', r.target, 'sample', r.sample,
     'threadPerson', r.thread_person, 'threadPersonId', r.thread_person_id, 'threadText', r.thread_text,
     'needId', r.need_id, 'needTitle', r.need_title, 'needClient', r.need_client, 'toReview', r.to_review, 'bestName', r.best_name, 'bestScore', r.best_score,
     'connectionId', r.connection_id, 'product', r.product, 'connectionState', r.connection_state, 'stopReason', r.stop_reason,
     'stoppedAt', ${isoSql("r.stopped_at")},
     'noteAuthor', r.note_author, 'notePerson', r.note_person, 'notePersonId', r.note_person_id, 'noteText', r.note_text,
     'otherPerson', r.other_person, 'otherPersonId', r.other_person_id, 'otherMember', r.other_member
   ) order by r.read, r.at desc, r.id), '[]'::json) from rows r) as rows,
  (select count(*) from connection c where c.member_id = $1 and c.state = 'connected')::int as connected,
  (select count(*) from connection c where c.member_id = $1)::int as accounts,
  (select string_agg(distinct c.schedule, ' · ') from campaign c join campaign_member cb on cb.campaign_id = c.id
     where cb.member_id = $1 and c.state = 'running') as next_run,
  (select (p.weekly_targets->>'interviews')::int from preference p where p.member_id = $1) as weekly_interviews`;

/** Builds the row a person reads from the joined facts. */
/** @param {AlertJoin} r */
export function alertRow(r) {
  const base = { alertId: r.alertId, kind: r.kind, read: r.read, at: r.at, target: r.target, sample: r.sample };
  const targetOpen = { screen: "home", id: null };
  switch (r.kind) {
    case "reply":
      return {
        ...base,
        subject: r.threadPerson,
        title: `${r.threadPerson ?? "A person"} replied to your message`,
        detail: r.threadText,
        action: { label: "Reply", open: { screen: "candidate-conversation", id: r.target.id } }
      };
    case "new people": {
      const what = r.needTitle ? `${r.needTitle}${r.needClient ? ` · ${r.needClient}` : ""}` : "your need";
      return {
        ...base,
        subject: r.needTitle,
        title: `${r.toReview ?? 0} new people to review for ${what}`,
        detail: r.bestName ? `The strongest is ${r.bestName}, at ${Math.round(r.bestScore)}` : null,
        action: { label: "Review", open: { screen: "people", id: r.needId ?? r.target.id } }
      };
    }
    case "account stopped": {
      const product = r.product ?? "An account";
      const now = r.connectionState && r.connectionState !== "stopped" ? ` Now ${r.connectionState}.` : "";
      return {
        ...base,
        subject: r.product,
        title: `${product} stopped`,
        detail: `Its searches wait. Sign in again to restart them.${r.stopReason ? ` Reason: ${r.stopReason}.` : ""}${now}`,
        action: { label: "Sign in again", open: { screen: "connections", id: r.connectionId ?? r.target.id } }
      };
    }
    case "mention":
      return {
        ...base,
        subject: r.noteAuthor,
        title: `${r.noteAuthor ?? "A colleague"} mentioned you${r.notePerson ? ` on ${r.notePerson}` : ""}`,
        detail: r.noteText,
        action: { label: "Open", open: r.notePersonId ? { screen: "candidate", id: r.notePersonId } : targetOpen }
      };
    case "follow-up due":
      return {
        ...base,
        subject: r.otherPerson,
        title: `Follow-up for ${r.otherPerson ?? "a person"} is due`,
        detail: null,
        action: { label: "Open", open: { screen: "outreach", id: null } }
      };
    default:
      return {
        ...base,
        subject: r.otherMember,
        title: `${r.otherMember ?? "Your partner"} reminded you`,
        detail: null,
        action: { label: "Open", open: targetOpen }
      };
  }
}

/** @param {{ db: Database, memberId: string }} args */
export async function readAlerts({ db, memberId }) {
  /** @type {Rows<{ rows: AlertJoin[], nextRun: string | null, connected: number, accounts: number, weeklyInterviews: number | null }>} */
  const { rows } = await db.query(ALERTS_SQL, [memberId]);
  const r = rows[0];
  const list = r.rows.map(alertRow);
  const unread = list.filter(x => !x.read).length;
  return {
    unread,
    tabs: {
      all: list.length,
      unread,
      mentions: list.filter(x => x.kind === "mention").length,
      accounts: list.filter(x => x.kind === "account stopped").length
    },
    rows: list,
    emptyLine: EMPTY_LINE,
    nextRun: r.nextRun,
    accounts: { connected: r.connected, total: r.accounts },
    weeklyInterviews: r.weeklyInterviews ?? DEFAULT_WEEKLY_INTERVIEWS
  };
}
