/* Screen read `followups` (Follow-ups due, J18.5). ONE statement: the caller (CTE `me`, imported) and
   - rows: the follow-up drafts the tick wrote (step > 1, status draft or approved) of the caller's
     sequences whose enrolment is still open. Each: person, sequence label, step and step count, channel,
     text, status, when it was due, the wait it took, the first outgoing message to the person on the
     caller's threads, the caller's account for that channel (LinkedIn → LinkedIn, InMail → LinkedIn
     Recruiter, email → Outlook), the block of api-outreach (imported SQL), and needsClick: true always.
   - sent: follow-up drafts sent in the last 24 h, with the latest outgoing message on the person's thread
     of the caller, the dry-run line (WORDS.dryRunLine at HH:MM Brussels) and where the enrolment stands now.
   - nextDue (earliest open nextDueAt), comingDays (open enrolments due per Brussels day, the next 5 days),
     team (each member of the caller's team in force: drafts waiting, their channels), repliesWaiting
     (shared number: the caller's open threads whose latest message came in). */

/** @import { Database, Rows } from "../../db/database.mjs" */
/** @import { HeadJson, PersonJson } from "./sql.mjs" */
/** @import { RuleOfContact } from "../outreach/block-sql.mjs" */
/** @typedef {import("zod").output<typeof import("../../../../src/contracts/screens/api-sequences.mjs").followupsPayloadSchema>} Payload */
/** One draft due, before the payload's own fields are added (head, person, rule and saidNo become label, facts and block).
    @typedef {Omit<Payload["rows"][number], "person" | "sequenceLabel" | "stepCount" | "block" | "needsClick"> & { head: HeadJson, person: PersonJson, rule: RuleOfContact | null, saidNo: string | null }} DueRow */
import { WORDS } from "../../../../src/contracts/index.mjs";
import { ME_CTE } from "../settings/me.mjs";
import { ruleSql, saidNoSql, blockOf } from "../outreach/block-sql.mjs";
import { SAY as OUTREACH_SAY } from "../outreach/constants.mjs";
import { clockIn, monthsBefore } from "../outreach/language.mjs";
import { COMING_DAYS, SAID_NO_MONTHS, SENT_SHOWN_HOURS, TIME_ZONE } from "./constants.mjs";
import { ISO, WAIT, head, headSql, personFacts, personJsonSql, waitDaysSql } from "./sql.mjs";

const PRODUCT = `(case d.channel when 'LinkedIn' then 'LinkedIn' when 'InMail' then 'LinkedIn Recruiter' else 'Outlook' end)`;
const OPEN_DRAFTS = `from message_draft d
  join sequence_enrolment e on d.id = 'fu-' || e.id || '-' || d.step
  join sequence s on s.id = e.sequence_id`;

const SQL = `${ME_CTE}
select me.id as member_id, me.name, me.team_id,
  (select coalesce(json_agg(json_build_object('draftId', d.id, 'enrolmentId', e.id, 'person', ${personJsonSql("p")}, 'sequenceId', s.id,
      'head', ${headSql("s")}, 'step', d.step, 'channel', d.channel, 'text', d.text, 'status', d.status, 'sample', d.sample,
      'dueAt', ${ISO("e.next_due_at")},
      'waitDays', coalesce((select ${waitDaysSql("st", "s")} from sequence_step st where st.sequence_id = s.id and st.number = d.step limit 1), s.default_delay_days),
      'firstMessageAt', (select ${ISO("min(m.at)")} from message m join thread t on t.id = m.thread_id where t.person_id = p.id and t.owner_member_id = me.id and m.direction = 'out'),
      'account', (select json_build_object('connectionId', c.id, 'product', c.product, 'state', c.state) from connection c where c.member_id = me.id and c.product = ${PRODUCT} order by c.id limit 1),
      'rule', ${ruleSql("p", "me.team_id")}, 'saidNo', ${saidNoSql("p", "$3")})
      order by e.next_due_at nulls last, p.last_name, d.id), '[]'::json)
    ${OPEN_DRAFTS} join person p on p.id = d.person_id
    where s.owner_member_id = me.id and d.step > 1 and d.status in ('draft', 'approved') and e.stopped is null) as rows,
  (select coalesce(json_agg(json_build_object('draftId', d.id, 'person', ${personJsonSql("p")}, 'step', d.step, 'sentAt', ${ISO("lm.at")}, 'sendMode', lm.send_mode,
      'next', json_build_object('step', case when e.stopped is null then e.current_step end, 'dueAt', ${ISO("e.next_due_at")}, 'stopped', e.stopped))
      order by lm.at desc, d.id), '[]'::json)
    ${OPEN_DRAFTS} join person p on p.id = d.person_id
    join lateral (select m.at, m.send_mode from message m join thread t on t.id = m.thread_id
      where t.person_id = p.id and t.owner_member_id = me.id and m.direction = 'out' order by m.at desc, m.id desc limit 1) lm on true
    where s.owner_member_id = me.id and d.step > 1 and d.status = 'sent' and lm.at >= $2::timestamptz - make_interval(hours => ${SENT_SHOWN_HOURS})) as sent,
  (select json_build_object('at', ${ISO("e.next_due_at")}, 'personName', p.first_name || ' ' || p.last_name)
    from sequence_enrolment e join sequence s on s.id = e.sequence_id join person p on p.id = e.person_id
    where s.owner_member_id = me.id and s.status = 'published' and e.stopped is null and e.next_due_at > $2::timestamptz
    order by e.next_due_at, e.id limit 1) as next_due,
  (select coalesce(json_agg(json_build_object('day', to_char(g.day, 'YYYY-MM-DD'), 'count',
      (select count(*) from sequence_enrolment e join sequence s on s.id = e.sequence_id
        where s.owner_member_id = me.id and s.status = 'published' and e.stopped is null
          and (e.next_due_at at time zone $4)::date = g.day::date)) order by g.day), '[]'::json)
    from generate_series((($2::timestamptz at time zone $4)::date + 1)::timestamp, (($2::timestamptz at time zone $4)::date + ${COMING_DAYS})::timestamp, interval '1 day') g(day)) as coming_days,
  (select coalesce(json_agg(json_build_object('memberId', b.id, 'name', b.name,
      'due', (select count(*) ${OPEN_DRAFTS} where s.owner_member_id = b.id and d.step > 1 and d.status in ('draft', 'approved') and e.stopped is null),
      'channels', (select coalesce(json_agg(distinct d.channel), '[]'::json) ${OPEN_DRAFTS} where s.owner_member_id = b.id and d.step > 1 and d.status in ('draft', 'approved') and e.stopped is null))
      order by b.name, b.id), '[]'::json)
    from member b where me.team_id is not null and b.id in (select mm.member_id from membership mm where mm.team_id = me.team_id and mm.effective_from <= current_date
      and not exists (select 1 from membership m2 where m2.member_id = mm.member_id and m2.effective_from <= current_date and m2.effective_from > mm.effective_from))) as team,
  (select count(*) from thread t where t.owner_member_id = me.id and t.status = 'open'
    and (select m.direction from message m where m.thread_id = t.id order by m.at desc, m.id desc limit 1) = 'in') as replies_waiting,
  to_char(($2::timestamptz at time zone $4)::date, 'YYYY-MM-DD') as today
from me`;

/** @param {Database} db @param {{ userId: string | null, now: Date }} args */
export async function readFollowups(db, { userId, now }) {
  /** @type {Rows<{ memberId: string, name: string, teamId: string | null, rows: DueRow[],
        sent: (Omit<Payload["sent"][number], "person" | "sent"> & { person: PersonJson, sentAt: string, sendMode: string })[],
        nextDue: Payload["nextDue"], comingDays: { day: string, count: number }[], team: Payload["team"], repliesWaiting: number, today: string }>} */
  const {
    rows: [r]
  } = await db.query(SQL, [userId, now.toISOString(), monthsBefore(now, SAID_NO_MONTHS), TIME_ZONE]);
  if (!r) return null;
  const rows = r.rows.map(({ head: h, rule, saidNo, person, ...x }) => ({
    ...x,
    person: personFacts(person),
    sequenceLabel: head(h).label,
    stepCount: Number(h.stepCount),
    block: blockOf(rule, saidNo, OUTREACH_SAY)?.label ?? null,
    needsClick: true
  }));
  return {
    teamId: r.teamId,
    payload: {
      me: { memberId: r.memberId, name: r.name },
      today: r.today,
      timeZone: TIME_ZONE,
      rows,
      approveAllCount: rows.filter(x => x.status === "draft" && x.block === null).length,
      sent: r.sent.map(x => ({
        draftId: x.draftId,
        person: personFacts(x.person),
        step: x.step,
        sent: {
          at: x.sentAt,
          sendMode: x.sendMode,
          line:
            x.sendMode === "dry run"
              ? WORDS.dryRunLine.replace("{time}", clockIn(x.sentAt))
              : `Sent ${clockIn(x.sentAt)}`
        },
        next: x.next
      })),
      nextDue: r.nextDue,
      comingDays: r.comingDays.map(d => ({ day: d.day, count: Number(d.count) })),
      team: r.team.map(t => ({ ...t, due: Number(t.due) })),
      repliesWaiting: Number(r.repliesWaiting),
      wait: WAIT
    }
  };
}
