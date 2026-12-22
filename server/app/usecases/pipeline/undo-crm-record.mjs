/* Action undo-crm-record { recordId } (signed choice 17: undo for 5 minutes).
   1. The record id names its CRM row and the moment of its write (the adapter's decodeRecordId);
      undecodable → 404.
   2. CRM, through the port `crm.undoRecord(recordId)`: refused after CRM_UNDO_MINUTES (422) or
      unknown (404) → returned as is, nothing changes in Moonshine.
   3. One transaction: each pipeline row of that person (the row id is the person id, or a `source` of
      kind CRM names it) standing at 'In the CRM' with the date of THIS write goes back: the 'In the CRM'
      date is removed and the stage becomes the stage of the latest remaining date. The notes stay in Moonshine.
   Out: { id, entry, from, changes, notify } (id = the first row moved back, or the record id). */

/** @import { Database, Queryable, Rows } from "../../db/database.mjs" */
/** @import { Me, ActionInput, CrmPort } from "../types.ts" */
/** @import { PipelineEntry } from "../../../../src/contracts/types.ts" */
import { refuse, change } from "../dashboard/action-error.mjs";
import { decodeCrmRecordId as decodeRecordId } from "../../../../src/contracts/crm-connector.mjs";
import { IN_CRM } from "./write-crm-record.mjs";

/** @param {{ db: Database, crm: CrmPort, me: Me, input: ActionInput<"undo-crm-record">, log?: Pick<Console, "error"> }} args */
export async function undoCrmRecord({ db, crm, me, input, log = console }) {
  const parts = decodeRecordId(input.recordId);
  if (!parts) refuse("not-found", "This CRM record cannot be found.", "recordId");
  const undone = await crm.undoRecord(input.recordId);
  if (!undone.ok) {
    log.error(`[pipeline] undo-crm-record: CRM refused ${undone.error.code}: ${undone.error.message}`);
    refuse(undone.error.code, undone.error.message, "recordId");
  }
  return db.transaction(async (/** @type {Queryable} */ tx) => {
    /** @type {Rows<Pick<PipelineEntry, "id" | "personId" | "needId" | "memberId" | "stage" | "stageDates">>} */
    const { rows } = await tx.query(
      `select id, person_id, need_id, member_id, stage, stage_dates from pipeline_entry
        where stage = $3 and (stage_dates->>$3)::timestamptz = $2::timestamptz
          and (person_id = $1 or person_id in (select s.person_id from source s where s.kind = 'CRM' and s.detail = $1))
        order by id for update`,
      [parts.id, parts.at, IN_CRM]
    );
    const changes = [];
    const notify = new Set([me.member.id]);
    for (const entry of rows) {
      const stageDates = { ...entry.stageDates };
      delete stageDates[IN_CRM];
      const back =
        Object.entries(stageDates).sort((a, b) => Date.parse(b[1]) - Date.parse(a[1]))[0]?.[0] ?? "Interview";
      await tx.query("update pipeline_entry set stage = $2, stage_dates = $3::jsonb where id = $1", [
        entry.id,
        back,
        JSON.stringify(stageDates)
      ]);
      changes.push(change("pipeline-entry", entry.id, "stage", entry.stage, back));
      notify.add(entry.memberId);
    }
    changes.push(change("crm-record", parts.id, "recordedAt", parts.at, null));
    const first = rows[0];
    return {
      id: first?.id ?? parts.id,
      entry: first ? { ...first, stage: changes[0].after } : null,
      from: first ? IN_CRM : null,
      changes,
      notify: [...notify]
    };
  });
}
