/* Use cases: publish-sequence and pause-sequence (J18.2). The caller must own the sequence.
   Publish: refused (422 `refused`) while publishProblems lists a problem, with every problem's words joined;
   else status → published. Pause: status → paused. One transaction, the row locked first.
   Out: { changes, events }: one change on status, or none when the status is already the asked one. */

import type { Database, Queryable, Rows } from "../../db/database.ts";
import type { ActionInput } from "../types.ts";
import { SequenceError } from "./errors.ts";
import { SAY } from "./constants.ts";
import { publishProblems } from "./problems.ts";

const LOCK_SQL =
  "select id, status, default_delay_days from sequence where id = $1 and owner_member_id = $2 for update";
const STEPS_SQL =
  "select number, channel, days_after_previous, text from sequence_step where sequence_id = $1 order by number, id";

async function setStatus(db: Database, sequenceId: string, memberId: string, to: string, check: boolean) {
  return db.transaction(async (tx: Queryable) => {
    const locked: Rows<{ id: string; status: string; defaultDelayDays: number }> = await tx.query(LOCK_SQL, [
      sequenceId,
      memberId
    ]);
    const seq = locked.rows[0];
    if (!seq) throw new SequenceError("not-found", SAY.notYours, "sequenceId");
    if (check) {
      const found: Rows<{ number: number; channel: string; daysAfterPrevious: number; text: string }> = await tx.query(
        STEPS_SQL,
        [sequenceId]
      );
      const steps = found.rows;
      const problems = publishProblems(steps, seq.defaultDelayDays);
      if (problems.length) throw new SequenceError("refused", problems.map(p => p.message).join(" "), "sequenceId");
    }
    if (seq.status === to) return { changes: [] };
    await tx.query("update sequence set status = $2 where id = $1", [sequenceId, to]);
    return { changes: [{ record: "sequence", id: sequenceId, field: "status", before: seq.status, after: to }] };
  });
}

export const publishSequence = (
  db: Database,
  input: ActionInput<"publish-sequence">,
  { memberId }: { memberId: string }
) => setStatus(db, input.sequenceId, memberId, "published", true);
export const pauseSequence = (db: Database, input: ActionInput<"pause-sequence">, { memberId }: { memberId: string }) =>
  setStatus(db, input.sequenceId, memberId, "paused", false);
