/* writeInterviewRecord({ personId, needId, notes }): one interview action in CRM.
   Order (each refusal makes no CRM call after it):
   1. personId, needId, notes filled (`invalid`, field named);
   2. `findNeed(needId)` (injected, reads Moonshine) gives the need, else `not-found` field needId;
   4. personId is a CRM key (candidate:<id> / resource:<id>), else `not-found` field personId: this version
      creates no CRM candidate, only an action on a person CRM holds;
   5. getCandidate / getResource: a 404 gives `not-found` field personId;
   6. createAction { data: { type: "action", attributes: { typeOf, startDate, text }, relationships:
      { dependsOn: { data: { id, type } } } } }; the answer's data.id is the action id.
   Out: { recordId, recordedAt (now, to the second), sample: false }. */

import { crmWriteResultSchema } from "../../../../src/contracts/index.mjs";
import { CrmAdapterError, UNAVAILABLE_WORDS } from "../../sample/lib/errors.mjs";
import { filled } from "../../sample/lib/rows.mjs";
import { callCrm, getOrNull } from "./call.mjs";
import { parseKey } from "./map.mjs";
import { encodeRealRecordId } from "./record-id.mjs";
import { WRITE_ACTION_TYPE } from "./constants.mjs";
import { productName } from "../../../../server/settings/load.mjs";

const GET = { candidate: "getCandidate", resource: "getResource" };
const NOT_IN_CRM = `This person is not in CRM. ${productName()} records an interview only on a person CRM holds.`;

/**
 * @param {{ execute: import("./call.mjs").Execute, now: () => Date, writes: boolean, findNeed?: (needId: string) => Promise<object|null> }} deps
 * @param {{ personId: string, needId: string, notes: string }} args
 */
export async function writeInterviewRecord(deps, args) {
  const personId = filled(args?.personId, "personId");
  const needId = filled(args?.needId, "needId");
  const notes = filled(args?.notes, "notes");
  if (deps.writes !== true) {
    console.error("[crm] writeInterviewRecord: writing to CRM is off in this server (writes: false); no call made");
    throw new CrmAdapterError("unavailable", UNAVAILABLE_WORDS);
  }
  if (typeof deps.findNeed === "function" && !(await deps.findNeed(needId)))
    throw new CrmAdapterError("not-found", "This need does not exist.", { field: "needId" });
  const key = parseKey(personId);
  if (!key) throw new CrmAdapterError("not-found", NOT_IN_CRM, { field: "personId" });
  const person = await getOrNull(deps, GET[key.kind], { id: key.crmId });
  if (!person || person.data === null) throw new CrmAdapterError("not-found", NOT_IN_CRM, { field: "personId" });

  const recordedAt = new Date(Math.floor(deps.now().getTime() / 1000) * 1000).toISOString();
  const created = await callCrm(deps, "createAction", {
    data: {
      type: "action",
      attributes: { typeOf: WRITE_ACTION_TYPE[key.kind], startDate: recordedAt, text: notes },
      relationships: { dependsOn: { data: { id: key.crmId, type: key.kind } } }
    }
  });
  const actionId =
    created.data && created.data.id !== undefined && created.data.id !== null ? String(created.data.id) : "";
  if (!actionId) {
    console.error("[crm] createAction: the answer names no action id");
    throw new CrmAdapterError("internal", `CRM answered something ${productName()} cannot read.`);
  }
  return crmWriteResultSchema.parse({
    recordId: encodeRealRecordId({ a: actionId, p: personId, at: recordedAt }),
    recordedAt,
    sample: false
  });
}
