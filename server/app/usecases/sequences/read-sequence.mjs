/* Screen reads `sequence` (the editor, J18.2) and `sequence-people` (people and stats, J18.3), ONE statement
   each: the caller (CTE `me`, imported) and ONE sequence the caller owns (`?id=`). Unknown or a colleague's
   sequence: no row → the route answers 404.
   Editor: head, steps (with the wait each really takes and the people at it), the publish problems (the
   same pure function as the publish action), people in it, active, the wait rule.
   People: lane (open enrolments per step), stopped counts, one row per enrolment (person, stage of the
   need, current step and channel, next due, due now, stopped, the follow-up draft the tick wrote), the kept
   people of the need not enrolled yet (latest decision keep), and per step: drafts sent and replies that
   came after it (an enrolment stopped 'replied' at step N+1 replied to step N). */

/** @import { Database, Rows } from "../../db/database.mjs" */
/** @import { HeadJson, PersonJson } from "./sql.mjs" */
/** One step of the editor, with the people at it (a count comes as a number).
    @typedef {{ id: string, number: number, channel: string, daysAfterPrevious: number, text: string, stopRule: string, sample: boolean, peopleHere: number }} StepJson
    @typedef {{ peopleIn: number, active: number, replied: number, refused: number, done: number }} CountsJson */
import { ME_CTE } from "../settings/me.mjs";
import { ISO, WAIT, head, headSql, personFacts, personJsonSql } from "./sql.mjs";
import { SAY } from "./constants.mjs";
import { publishProblems, waitDays } from "./problems.mjs";

const STEPS = (
  /** @type {string} */ s
) => `(select coalesce(json_agg(json_build_object('id', x.id, 'number', x.number, 'channel', x.channel,
    'daysAfterPrevious', x.days_after_previous, 'text', x.text, 'stopRule', x.stop_rule, 'sample', x.sample,
    'peopleHere', (select count(*) from sequence_enrolment e where e.sequence_id = ${s}.id and e.stopped is null and e.current_step = x.number))
    order by x.number, x.id), '[]'::json) from sequence_step x where x.sequence_id = ${s}.id)`;
const COUNTS = (
  /** @type {string} */ s
) => `(select json_build_object('peopleIn', count(*), 'active', count(*) filter (where e.stopped is null),
    'replied', count(*) filter (where e.stopped = 'replied'), 'refused', count(*) filter (where e.stopped = 'refused'),
    'done', count(*) filter (where e.stopped = 'done')) from sequence_enrolment e where e.sequence_id = ${s}.id)`;

const EDITOR_SQL = `${ME_CTE}
select me.id as member_id, ${headSql("s")} as head, ${STEPS("s")} as steps, ${COUNTS("s")} as counts
from me join sequence s on s.id = $2 and s.owner_member_id = me.id`;

const PEOPLE_SQL = `${ME_CTE}
select me.id as member_id, ${headSql("s")} as head, ${STEPS("s")} as steps, ${COUNTS("s")} as counts,
  (select coalesce(json_agg(json_build_object('enrolmentId', e.id, 'person', ${personJsonSql("p")}, 'currentStep', e.current_step,
      'stepChannel', st.channel, 'nextDueAt', ${ISO("e.next_due_at")}, 'due', (e.stopped is null and e.next_due_at <= $3::timestamptz),
      'stopped', e.stopped, 'sample', e.sample,
      'stage', (select pe.stage from pipeline_entry pe where pe.person_id = e.person_id and pe.need_id = s.need_id limit 1),
      'followUp', (select json_build_object('draftId', d.id, 'status', d.status, 'text', d.text) from message_draft d where d.id = 'fu-' || e.id || '-' || e.current_step))
      order by e.stopped nulls first, e.next_due_at nulls last, p.last_name, e.id), '[]'::json)
    from sequence_enrolment e join person p on p.id = e.person_id
    left join sequence_step st on st.sequence_id = s.id and st.number = e.current_step
    where e.sequence_id = s.id) as rows,
  (select coalesce(json_agg(${personJsonSql("p")} order by p.last_name, p.id), '[]'::json)
    from person p
    where (select d.kind from decision d where d.need_id = s.need_id and d.person_id = p.id order by d.at desc, d.id desc limit 1) = 'keep'
      and not exists (select 1 from sequence_enrolment e where e.sequence_id = s.id and e.person_id = p.id)) as waiting,
  (select coalesce(json_object_agg(x.step, x.n), '{}'::json) from (select d.step, count(*) as n from message_draft d
      join sequence_enrolment e on e.person_id = d.person_id and e.sequence_id = s.id
      where d.need_id = s.need_id and d.status = 'sent' group by d.step) x) as sent,
  (select coalesce(json_object_agg(x.step, x.n), '{}'::json) from (select e.current_step - 1 as step, count(*) as n from sequence_enrolment e
      where e.sequence_id = s.id and e.stopped = 'replied' and e.current_step > 1 group by e.current_step) x) as replied_after
from me join sequence s on s.id = $2 and s.owner_member_id = me.id`;

const stepRows = (/** @type {StepJson[]} */ steps, /** @type {number} */ defaultDelayDays) =>
  steps.map(x => ({ ...x, peopleHere: Number(x.peopleHere), waitDays: waitDays(x, defaultDelayDays) }));

/** @param {Database} db @param {{ userId: string | null, sequenceId: string }} args */
export async function readSequence(db, { userId, sequenceId }) {
  /** @type {Rows<{ memberId: string, head: HeadJson, steps: StepJson[], counts: CountsJson }>} */
  const {
    rows: [r]
  } = await db.query(EDITOR_SQL, [userId, sequenceId]);
  if (!r) return null;
  const problems = publishProblems(r.steps, r.head.defaultDelayDays);
  return {
    sequence: head(r.head),
    steps: stepRows(r.steps, r.head.defaultDelayDays),
    problems,
    canPublish: problems.length === 0,
    peopleIn: Number(r.counts.peopleIn),
    active: Number(r.counts.active),
    wait: WAIT,
    stopsWhen: SAY.stopsWhen
  };
}

/** @param {Database} db @param {{ userId: string | null, sequenceId: string, now: Date }} args */
export async function readSequencePeople(db, { userId, sequenceId, now }) {
  /** @type {Rows<{ memberId: string, head: HeadJson, steps: StepJson[], counts: CountsJson,
        rows: { enrolmentId: string, person: PersonJson, currentStep: number, stepChannel: string | null, nextDueAt: string | null, due: boolean,
          stopped: string | null, sample: boolean, stage: string | null, followUp: { draftId: string, status: string, text: string } | null }[],
        waiting: PersonJson[], sent: { [step: string]: number }, repliedAfter: { [step: string]: number } }>} */
  const {
    rows: [r]
  } = await db.query(PEOPLE_SQL, [userId, sequenceId, now.toISOString()]);
  if (!r) return null;
  const stepCount = r.steps.length;
  return {
    sequence: head(r.head),
    lane: r.steps.map(x => ({ step: x.number, channel: x.channel, people: Number(x.peopleHere) })),
    stoppedCounts: {
      replied: Number(r.counts.replied),
      refused: Number(r.counts.refused),
      done: Number(r.counts.done)
    },
    rows: r.rows.map(x => ({ ...x, person: personFacts(x.person), stage: x.stage ?? null, stepCount })),
    waitingToStart: r.waiting.map(personFacts),
    stats: {
      replyRate: { replied: Number(r.counts.replied), of: Number(r.counts.peopleIn) },
      perStep: r.steps.map(x => ({
        step: x.number,
        channel: x.channel,
        sent: Number(r.sent[x.number] ?? 0),
        replied: Number(r.repliedAfter[x.number] ?? 0)
      }))
    }
  };
}
