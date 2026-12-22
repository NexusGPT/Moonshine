/* Use case: save-sequence-step (J18.2 "adds a step on day 7 by Outlook"). The caller must own the sequence.
   In: { sequenceId, number, channel, daysAfterPrevious, text, stopRule }.
   One transaction: lock the sequence; the step with that number is updated, else a new step is added, only
   as the next number (a gap is refused, 422). A step may be saved with no text (a draft step); publish
   refuses it. A save on a published sequence turns it back to draft: the change waits for a publish
   (drawing "This sequence has unpublished changes"); a paused one stays paused.
   Out: { changes }: one change per field that moved, plus the status change. */

/** @import { Database, Queryable, Rows } from "../../db/database.mjs" */
/** @import { ActionInput } from "../types.ts" */
/** @import { Change, SequenceStep } from "../../../../src/contracts/types.ts" */
import { sequenceStepSchema } from "../../../../src/contracts/index.mjs";
import { SequenceError } from "./errors.mjs";
import { IDS, SAY } from "./constants.mjs";

/** @type {["channel" | "daysAfterPrevious" | "text" | "stopRule", string][]} */
const FIELDS = [
  ["channel", "channel"],
  ["daysAfterPrevious", "days_after_previous"],
  ["text", "text"],
  ["stopRule", "stop_rule"]
];

/** @param {Database} db @param {ActionInput<"save-sequence-step">} input @param {{ memberId: string }} who */
export async function saveSequenceStep(db, input, { memberId }) {
  return db.transaction(async (/** @type {Queryable} */ tx) => {
    /** @type {Rows<{ id: string, status: string }>} */
    const locked = await tx.query("select id, status from sequence where id = $1 and owner_member_id = $2 for update", [
      input.sequenceId,
      memberId
    ]);
    const seq = locked.rows[0];
    if (!seq) throw new SequenceError("not-found", SAY.notYours, "sequenceId");
    /** @type {Rows<{ maxNumber: number, step: Pick<SequenceStep, "id" | "channel" | "daysAfterPrevious" | "text" | "stopRule"> | null }>} */
    const {
      rows: [read]
    } = await tx.query(
      `select
      (select coalesce(max(number), 0)::int from sequence_step where sequence_id = $1) as max_number,
      (select json_build_object('id', id, 'channel', channel, 'daysAfterPrevious', days_after_previous, 'text', text, 'stopRule', stop_rule)
         from sequence_step where sequence_id = $1 and number = $2 order by id limit 1) as step`,
      [input.sequenceId, input.number]
    );
    /** @type {Change[]} */
    const changes = [];
    const old = read.step;
    if (!old && input.number !== read.maxNumber + 1)
      throw new SequenceError("refused", SAY.stepGap(read.maxNumber), "number");
    const id = old?.id ?? IDS.step(input.sequenceId, input.number);
    const row = sequenceStepSchema.parse({
      id,
      sequenceId: input.sequenceId,
      number: input.number,
      channel: input.channel,
      daysAfterPrevious: input.daysAfterPrevious,
      text: input.text,
      stopRule: input.stopRule,
      sample: false
    });
    if (old) {
      await tx.query(
        "update sequence_step set channel = $2, days_after_previous = $3, text = $4, stop_rule = $5 where id = $1",
        [id, row.channel, row.daysAfterPrevious, row.text, row.stopRule]
      );
    } else {
      await tx.query(
        "insert into sequence_step (id, sequence_id, number, channel, days_after_previous, text, stop_rule, sample) values ($1, $2, $3, $4, $5, $6, $7, false)",
        [id, row.sequenceId, row.number, row.channel, row.daysAfterPrevious, row.text, row.stopRule]
      );
    }
    for (const [field] of FIELDS) {
      const before = old ? old[field] : null;
      if (before !== row[field]) changes.push({ record: "sequence-step", id, field, before, after: row[field] });
    }
    if (changes.length && seq.status === "published") {
      await tx.query("update sequence set status = 'draft' where id = $1", [seq.id]);
      changes.push({ record: "sequence", id: seq.id, field: "status", before: "published", after: "draft" });
    }
    return { changes };
  });
}
