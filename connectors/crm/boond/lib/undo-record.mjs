/* undoRecord(recordId): deletes the interview action a write made, inside CRM_UNDO_MINUTES.
   Order (no call after a refusal):
   1. the id does not decode → not-found, no call;
   2. `writes: true` missing → unavailable, no call;
   3. getAction { id }: a 404 → not-found (undone already); the action must depend on the person of the id;
   4. getCandidateActions / getResourceActions: the action must be the person's LATEST interview, else
      not-found (a later record replaced it);
   5. crmUndoAllowed(action startDate as CRM holds it, now), else refused;
   6. deleteAction { id } → { ok: true }.
   Every failure returns { ok: false, error: ApiError }; nothing is thrown. */

import { crmUndoAllowed, CRM_UNDO_MINUTES } from "../../../../src/contracts/index.mjs";
import { CrmAdapterError, UNAVAILABLE_WORDS } from "../../sample/lib/errors.mjs";
import { callCrm, getOrNull } from "./call.mjs";
import { parseKey, momentOf, latestInterview } from "./map.mjs";
import { decodeRealRecordId } from "./record-id.mjs";
import { ACTIONS_OF } from "./get-record.mjs";
import { productName } from "../../../../server/settings/load.mjs";

const GONE = "This CRM record no longer exists, or a later record replaced it.";
/** @param {ConstructorParameters<typeof CrmAdapterError>[0]} code @param {string} message @param {string | null} [field]
    @returns {{ ok: false, error: import('../../../../src/contracts/types.ts').ApiError }} */
const no = (code, message, field = null) => ({
  ok: false,
  error: new CrmAdapterError(code, message, { field }).toApiError()
});

/**
 * @param {{ execute: import("./call.mjs").Execute, now: () => Date, writes: boolean }} deps @param {string} recordId
 * @returns {Promise<{ ok: true } | { ok: false, error: import('../../../../src/contracts/types.ts').ApiError }>}
 */
export async function undoRecord(deps, recordId) {
  const parts = decodeRealRecordId(recordId);
  const key = parts && parseKey(parts.id);
  if (!parts || !key) return no("not-found", GONE, "recordId");
  if (deps.writes !== true) {
    console.error("[crm] undoRecord: writing to CRM is off in this server (writes: false); no call made");
    return no("unavailable", UNAVAILABLE_WORDS);
  }
  try {
    const got = await getOrNull(deps, "getAction", { id: parts.actionId });
    const action = got?.data;
    const on = action?.relationships?.dependsOn?.data;
    if (!action || !on || String(on.id) !== key.crmId || on.type !== key.kind) return no("not-found", GONE, "recordId");
    const latest = latestInterview((await callCrm(deps, ACTIONS_OF[key.kind], { id: key.crmId })).data, key.kind);
    if (!latest || latest.id !== parts.actionId) return no("not-found", GONE, "recordId");
    const at = momentOf(action.attributes?.startDate);
    if (!at || !crmUndoAllowed(at, deps.now().toISOString()))
      return no("refused", `A CRM record can be undone for ${CRM_UNDO_MINUTES} minutes only.`);
    await callCrm(deps, "deleteAction", { id: parts.actionId });
    return { ok: true };
  } catch (e) {
    if (e instanceof CrmAdapterError) return { ok: false, error: e.toApiError() };
    console.error(`[crm] undoRecord failed: ${e instanceof Error ? e.name : "unknown error"}`);
    return no("internal", `CRM answered something ${productName()} cannot read.`);
  }
}
