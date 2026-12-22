/* One need (GET /api/v3/crm/need?id=): one getOpportunityInformation call, kept 5 minutes in this process. */

import { callCrm } from "../call.mjs";
import { detailCache } from "./cache.mjs";
import { needKey } from "./ids.mjs";
import { toNeedLine, needText } from "./map-need.mjs";

/** @param {{ execute: import("../call.mjs").Execute, now: () => Date }} deps @param {string} id */
export async function readNeed(deps, id) {
  const { crmId } = needKey(id);
  const at = deps.now().getTime();
  const kept = detailCache.need.get(crmId, at);
  if (kept) return kept;
  const a = await callCrm(deps, "getOpportunityInformation", { id: crmId });
  const need = { ...toNeedLine(a.data, a.included), text: needText(a.data) };
  detailCache.need.set(crmId, need, at);
  return need;
}
