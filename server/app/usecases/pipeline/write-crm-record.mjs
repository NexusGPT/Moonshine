/* Action write-crm-record { personId, needId, notes } (signed choice 17: the notes stay in Moonshine and go
   to CRM; CRM wins after the record).
   1. Transaction A (the Moonshine copy FIRST, so a CRM failure keeps the notes here): the entry of the
      person and need, locked; unknown → 404; not the caller's and caller not a partner → 403;
      pipeline_entry.notes = notes.
   2. CRM, through the port `crm.writeInterviewRecord({ personId: <CRM key>, needId, notes })`.
      CRM key = the person's latest `source` of kind CRM (detail = the record id), else the person id.
      A CrmAdapterError is logged with its real message and returned as a refusal of its code
      (unavailable: "CRM did not answer. Kept here, retry later.").
   3. Transaction B: stage = 'In the CRM', stageDates['In the CRM'] = the record's recordedAt.
   Out: { id, entry, from, changes, undoId: recordId, notify }. */

/** @import { Database, Queryable, Rows } from "../../db/database.mjs" */
/** @import { Me, ActionInput, CrmPort } from "../types.ts" */
/** @import { PipelineEntry } from "../../../../src/contracts/types.ts" */
import { refuse, change } from "../dashboard/action-error.mjs";
import { CrmAdapterError } from "../../../../connectors/crm/sample/lib/index.mjs";

export const IN_CRM = "In the CRM";

/** @param {{ db: Database, crm: CrmPort, me: Me, input: ActionInput<"write-crm-record">, log?: Pick<Console, "error"> }} args */
export async function writeCrmRecord({ db, crm, me, input, log = console }) {
  const prior = await db.transaction(async (/** @type {Queryable} */ tx) => {
    /** @type {Rows<Pick<PipelineEntry, "id" | "memberId" | "stage" | "stageDates" | "notes"> & { crmKey: string | null }>} */
    const { rows } = await tx.query(
      `select pe.id, pe.member_id, pe.stage, pe.stage_dates, pe.notes,
              (select s.detail from source s where s.person_id = pe.person_id and s.kind = 'CRM' and s.detail is not null
                order by s.at desc, s.id desc limit 1) as crm_key
         from pipeline_entry pe where pe.person_id = $1 and pe.need_id = $2 for update`,
      [input.personId, input.needId]
    );
    const entry = rows[0];
    if (!entry) refuse("not-found", "This person is not in the pipeline of this need.", "personId");
    if (entry.memberId !== me.member.id && me.role !== "partner")
      refuse("forbidden", "Only the member who follows this person, or a partner, records in CRM.", "personId");
    await tx.query("update pipeline_entry set notes = $2 where id = $1", [entry.id, input.notes]);
    return entry;
  });

  let written;
  try {
    written = await crm.writeInterviewRecord({
      personId: prior.crmKey ?? input.personId,
      needId: input.needId,
      notes: input.notes
    });
  } catch (e) {
    if (e instanceof CrmAdapterError) {
      log.error(`[pipeline] write-crm-record ${prior.id}: CRM refused ${e.code}: ${e.message}`);
      refuse(e.code, e.message, e.field ?? null);
    }
    throw e;
  }

  const stageDates = { ...prior.stageDates, [IN_CRM]: written.recordedAt };
  await db.transaction(async (/** @type {Queryable} */ tx) => {
    await tx.query("update pipeline_entry set stage = $2, stage_dates = $3::jsonb where id = $1", [
      prior.id,
      IN_CRM,
      JSON.stringify(stageDates)
    ]);
  });
  const changes = [];
  if (prior.notes !== input.notes) changes.push(change("pipeline-entry", prior.id, "notes", prior.notes, input.notes));
  changes.push(change("crm-record", written.recordId, "recordedAt", null, written.recordedAt));
  if (prior.stage !== IN_CRM) changes.push(change("pipeline-entry", prior.id, "stage", prior.stage, IN_CRM));
  return {
    id: prior.id,
    entry: { id: prior.id, personId: input.personId, needId: input.needId, stage: IN_CRM },
    from: prior.stage,
    changes,
    undoId: written.recordId,
    notify: [...new Set([me.member.id, prior.memberId])]
  };
}
