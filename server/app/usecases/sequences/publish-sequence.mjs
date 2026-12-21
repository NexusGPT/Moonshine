/* Use cases: publish-sequence and pause-sequence (J18.2). The caller must own the sequence.
   Publish: refused (422 `refused`) while publishProblems lists a problem, with every problem's words joined;
   else status → published. Pause: status → paused. One transaction, the row locked first.
   Out: { changes, events }: one change on status, or none when the status is already the asked one. */

import { SequenceError } from "./errors.mjs";
import { SAY } from "./constants.mjs";
import { publishProblems } from "./problems.mjs";

const LOCK_SQL =
  "select id, status, default_delay_days from sequence where id = $1 and owner_member_id = $2 for update";
const STEPS_SQL =
  "select number, channel, days_after_previous, text from sequence_step where sequence_id = $1 order by number, id";

async function setStatus(db, sequenceId, memberId, to, check) {
  return db.transaction(async tx => {
    const seq = (await tx.query(LOCK_SQL, [sequenceId, memberId])).rows[0];
    if (!seq) throw new SequenceError("not-found", SAY.notYours, "sequenceId");
    if (check) {
      const steps = (await tx.query(STEPS_SQL, [sequenceId])).rows;
      const problems = publishProblems(steps, seq.defaultDelayDays);
      if (problems.length) throw new SequenceError("refused", problems.map(p => p.message).join(" "), "sequenceId");
    }
    if (seq.status === to) return { changes: [] };
    await tx.query("update sequence set status = $2 where id = $1", [sequenceId, to]);
    return { changes: [{ record: "sequence", id: sequenceId, field: "status", before: seq.status, after: to }] };
  });
}

export const publishSequence = (db, input, { memberId }) =>
  setStatus(db, input.sequenceId, memberId, "published", true);
export const pauseSequence = (db, input, { memberId }) => setStatus(db, input.sequenceId, memberId, "paused", false);
