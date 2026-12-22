/* stopOnReply: a person replied; their follow-ups stop (signed choice 8: "cancelled when the person
   replies"; J18.6 "Stopped: replied").

   In: q (the database, or a transaction's { query }), { personId, memberId }. memberId = the owner of the account
   the reply came in on: only that member's sequences stop (tenant scope; colleagues' sequences are question 2).
   Computation: ONE statement: every open enrolment (stopped null) of that person in a sequence owned by
   that member gets stopped 'replied' and nextDueAt null. A follow-up draft already written stays as a row
   (nothing is deleted); the Follow-ups due read leaves out the drafts of a stopped enrolment.
   Out: { stopped: [{ id, sequenceId, before }] }. Sends nothing; a repeat stops nothing more. */

/** @import { Queryable, Rows } from "../../db/database.mjs" */

const SQL = `update sequence_enrolment e set stopped = 'replied', next_due_at = null
  from sequence s
  where s.id = e.sequence_id and s.owner_member_id = $2 and e.person_id = $1 and e.stopped is null
  returning e.id, e.sequence_id`;

/** @param {Queryable} q @param {{ personId: string, memberId: string }} args */
export async function stopOnReply(q, { personId, memberId }) {
  /** @type {Rows<{ id: string, sequenceId: string }>} */
  const { rows } = await q.query(SQL, [personId, memberId]);
  return { stopped: rows.map(r => ({ id: r.id, sequenceId: r.sequenceId, before: null })) };
}
