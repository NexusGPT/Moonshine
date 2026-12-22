/* undoRecord(recordId): takes back one interview record, inside CRM_UNDO_MINUTES of its
   recordedAt (crmUndoAllowed of the contract; exactly 5 minutes is still inside).
   Computation, in ONE transaction, on the row locked:
   - an id that does not decode, a row that is gone, or a row whose recorded_at is no longer the
     write's (a later record replaced it, or it was undone) → { ok: false, error: not-found };
   - past the window → { ok: false, error: refused }, the row untouched;
   - else the write made the row → it is deleted; the write changed the row → notes, recorded_at
     and last_interview go back to their values before the write → { ok: true }.
   A store failure returns { ok: false, error: unavailable | internal } (the real cause is logged). */

import type { Database, Queryable, Rows } from "../../../../server/app/db/database.ts";
import { crmUndoAllowed, CRM_UNDO_MINUTES } from "../../../../src/contracts/index.ts";
import { CrmAdapterError, storeFailure } from "./errors.ts";
import { decodeRecordId } from "./record-id.ts";

const GONE = "This CRM record no longer exists, or a later record replaced it.";

export async function undoRecord(
  { db, now }: { db: Pick<Database, "transaction">; now: () => Date },
  recordId: string
): Promise<{ ok: true } | { ok: false; error: import("../../../../src/contracts/types.ts").ApiError }> {
  const parts = decodeRecordId(recordId);
  if (!parts) return { ok: false, error: new CrmAdapterError("not-found", GONE, { field: "recordId" }).toApiError() };
  const at = new Date(now().getTime()).toISOString();
  try {
    return await db.transaction(async (tx: Queryable) => {
      const { rows }: Rows<{ recordedAt: string | null }> = await tx.query(
        "select recorded_at from crm_record where id = $1 for update",
        [parts.id]
      );
      const stored = rows[0]?.recordedAt;
      if (!stored || Date.parse(stored) !== Date.parse(parts.at)) {
        return { ok: false, error: new CrmAdapterError("not-found", GONE, { field: "recordId" }).toApiError() };
      }
      if (!crmUndoAllowed(parts.at, at)) {
        return {
          ok: false,
          error: new CrmAdapterError(
            "refused",
            `A CRM record can be undone for ${CRM_UNDO_MINUTES} minutes only.`
          ).toApiError()
        };
      }
      if (parts.created) {
        await tx.query("delete from crm_record where id = $1", [parts.id]);
      } else {
        const p = parts.prev;
        if (!p) throw new TypeError("a record id of a change holds the state before it");
        await tx.query(
          "update crm_record set interview_notes = $2, recorded_at = $3, last_interview = $4 where id = $1",
          [parts.id, p.interviewNotes, p.recordedAt, p.lastInterview]
        );
      }
      return { ok: true };
    });
  } catch (e) {
    return { ok: false, error: storeFailure("undoRecord", e).toApiError() };
  }
}
