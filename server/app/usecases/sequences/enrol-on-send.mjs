/*

   In: q (the database, or a transaction's { query } when the caller already holds one),
       { personId, needId, step, sentAt }.
   Computation, in one transaction (the caller's, or its own):
   1. The need's sequence (the first by id). None yet: create `seq-<needId>` as a draft owned by the need's
      owner, default wait DEFAULT_SEQUENCE.delayDays (7, signed choice 8). No need row: nothing is written.
   2. The person's enrolment (id `<sequenceId>-enr-<personId>`). A stopped enrolment stays stopped (a person
      who replied never restarts). Else currentStep = N+1 and
      - the sequence has steps and none numbered N+1: stopped 'done', nextDueAt null;
      - else nextDueAt = sentAt + the wait of step N+1 (its days, or the sequence default when it says 0 or
        does not exist yet), counted in calendar days in Brussels.
   Out: { enrolment, sequenceId, created } or null (no need). Sends nothing. */

/** @import { Queryable, Rows } from "../../db/database.mjs" */
import { sequenceEnrolmentSchema } from "../../../../src/contracts/index.mjs";
import { DEFAULT_SEQUENCE, IDS, TIME_ZONE } from "./constants.mjs";

const SEQUENCE_SQL = `select s.id, s.default_delay_days from sequence s where s.need_id = $1 order by s.id limit 1`;
const CREATE_SQL = `insert into sequence (id, need_id, status, owner_member_id, default_delay_days, sample)
  select $1, n.id, 'draft', n.owner_member_id, $3, false from need n where n.id = $2
  on conflict (id) do nothing returning id, default_delay_days`;
const PLAN_SQL = `select
  (select count(*)::int from sequence_step x where x.sequence_id = $1) as step_count,
  (select x.days_after_previous from sequence_step x where x.sequence_id = $1 and x.number = $2 order by x.id limit 1) as next_days,
  (select json_build_object('id', e.id, 'stopped', e.stopped) from sequence_enrolment e where e.sequence_id = $1 and e.person_id = $3 order by e.id limit 1) as enrolment`;
const DUE_SQL = `select to_char((($1::timestamptz at time zone '${TIME_ZONE}') + make_interval(days => $2::int)) at time zone '${TIME_ZONE}' at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as due`;
const UPSERT_SQL = `insert into sequence_enrolment (id, person_id, sequence_id, current_step, next_due_at, stopped, sample)
  values ($1, $2, $3, $4, $5, $6, false)
  on conflict (id) do update set current_step = excluded.current_step, next_due_at = excluded.next_due_at, stopped = excluded.stopped
  returning id, person_id, sequence_id, current_step, next_due_at, stopped, sample`;

/** @param {Queryable & { transaction?: <T>(fn: (tx: Queryable) => Promise<T>) => Promise<T> }} q @param {{ personId: string, needId: string, step: number, sentAt: string }} args */
export async function enrolOnSend(q, { personId, needId, step, sentAt }) {
  if (typeof q.transaction === "function")
    return q.transaction((/** @type {Queryable} */ tx) => enrol(tx, { personId, needId, step, sentAt }));
  return enrol(q, { personId, needId, step, sentAt });
}

/** @param {Queryable} tx @param {{ personId: string, needId: string, step: number, sentAt: string }} args */
async function enrol(tx, { personId, needId, step, sentAt }) {
  let created = false;
  /** @type {Rows<{ id: string, defaultDelayDays: number }>} */
  const found = await tx.query(SEQUENCE_SQL, [needId]);
  let seq = found.rows[0];
  if (!seq) {
    /** @type {Rows<{ id: string, defaultDelayDays: number }>} */
    const made = await tx.query(CREATE_SQL, [IDS.sequence(needId), needId, DEFAULT_SEQUENCE.delayDays]);
    seq = made.rows[0];
    if (!seq) return null;
    created = true;
  }
  const next = step + 1;
  /** @type {Rows<{ stepCount: number, nextDays: number | null, enrolment: { id: string, stopped: string | null } | null }>} */
  const planned = await tx.query(PLAN_SQL, [seq.id, next, personId]);
  const plan = planned.rows[0];
  const id = plan.enrolment?.id ?? IDS.enrolment(seq.id, personId);
  if (plan.enrolment?.stopped) {
    const kept = (
      await tx.query(
        "select id, person_id, sequence_id, current_step, next_due_at, stopped, sample from sequence_enrolment where id = $1",
        [id]
      )
    ).rows[0];
    return { enrolment: sequenceEnrolmentSchema.parse(kept), sequenceId: seq.id, created };
  }
  const past = plan.stepCount > 0 && plan.nextDays === null;
  const days = plan.nextDays && plan.nextDays > 0 ? plan.nextDays : seq.defaultDelayDays;
  const due = past ? null : (await tx.query(DUE_SQL, [sentAt, days])).rows[0].due;
  const row = (await tx.query(UPSERT_SQL, [id, personId, seq.id, next, due, past ? "done" : null])).rows[0];
  return { enrolment: sequenceEnrolmentSchema.parse(row), sequenceId: seq.id, created };
}
