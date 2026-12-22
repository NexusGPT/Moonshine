/* writeInterviewRecord({ personId, needId, notes }): records an interview in CRM.
   Inputs: personId (a CRM id, or an Moonshine person id), needId (an Moonshine need), notes (filled).
   Computation, in ONE transaction:
   1. the need must exist (`not-found`, field needId); its unit is the unit of a new record;
   2. the person's row in `crm_record` (locked):
      - present: interview_notes = notes, recorded_at = now, last_interview = the UTC day of now;
      - absent: the Moonshine person must exist (`not-found`, field personId); a row is inserted with
        the person's id, kind 'past candidate', name "first last", the need's unit, no bench end.
        A row inserted by a concurrent write between the lock and the insert gives `conflict`.
   Output: { recordId, recordedAt, sample: true }. recordId lets undoRecord put the row back
   (record-id.ts). Every row is sample: true (the table refuses anything else). */

import type { Database, Queryable, Rows } from "../../../../server/app/db/database.ts";
import { crmWriteResultSchema } from "../../../../src/contracts/index.ts";
import { COLUMNS, filled } from "./rows.ts";
import { CrmAdapterError, storeFailure } from "./errors.ts";
import { encodeRecordId } from "./record-id.ts";

export async function writeInterviewRecord(
  { db, now }: { db: Pick<Database, "transaction">; now: () => Date },
  args: { personId: string; needId: string; notes: string }
) {
  const personId = filled(args?.personId, "personId");
  const needId = filled(args?.needId, "needId");
  const notes = filled(args?.notes, "notes");
  const recordedAt = new Date(now().getTime()).toISOString();
  const day = recordedAt.slice(0, 10);

  try {
    const parts = await db.transaction(async (tx: Queryable) => {
      const need = await tx.query("select unit from need where id = $1", [needId]);
      if (!need.rows.length) throw new CrmAdapterError("not-found", "This need does not exist.", { field: "needId" });

      const current: Rows<{ lastInterview: string | null; interviewNotes: string | null; recordedAt: string | null }> =
        await tx.query(`select ${COLUMNS} from crm_record where id = $1 for update`, [personId]);
      if (current.rows.length) {
        const row = current.rows[0];
        await tx.query(
          "update crm_record set interview_notes = $2, recorded_at = $3, last_interview = $4 where id = $1",
          [personId, notes, recordedAt, day]
        );
        return {
          id: personId,
          at: recordedAt,
          created: false,
          prev: {
            lastInterview: row.lastInterview ?? null,
            interviewNotes: row.interviewNotes ?? null,
            recordedAt: row.recordedAt ?? null
          }
        };
      }

      const person = await tx.query("select first_name, last_name from person where id = $1", [personId]);
      if (!person.rows.length)
        throw new CrmAdapterError("not-found", "This person does not exist.", { field: "personId" });
      const p = person.rows[0];
      const name = `${String(p.firstName).trim()} ${String(p.lastName).trim()}`.trim();
      const inserted = await tx.query(
        `insert into crm_record (id, kind, name, unit, bench_end, last_interview, interview_notes, recorded_at, sample)
         values ($1, 'past candidate', $2, $3, null, $4, $5, $6, true) on conflict (id) do nothing returning id`,
        [personId, name, need.rows[0].unit ?? null, day, notes, recordedAt]
      );
      if (!inserted.rows.length)
        throw new CrmAdapterError("conflict", "Another record of this person was just made. Try again.");
      return { id: personId, at: recordedAt, created: true, prev: null };
    });
    return crmWriteResultSchema.parse({ recordId: encodeRecordId(parts), recordedAt, sample: true });
  } catch (e) {
    throw storeFailure("writeInterviewRecord", e);
  }
}
