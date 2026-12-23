/* One need (GET /api/v3/crm/need?id=): one getOpportunityInformation call, kept 5 minutes in this process. */

import { callCrm } from "../call.ts";
import { detailCache } from "./cache.ts";
import { needKey } from "./ids.ts";
import { toNeedLine, needText } from "./map-need.ts";

export async function readNeed(deps: { execute: import("../call.ts").Execute; now: () => Date }, id: string) {
  const { crmId } = needKey(id);
  const at = deps.now().getTime();
  const kept = detailCache.need.get(crmId, at);
  if (kept) return kept;
  const a = await callCrm(deps, "getOpportunityInformation", { id: crmId });
  const need = { ...toNeedLine(a.data, a.included), text: needText(a.data) };
  detailCache.need.set(crmId, need, at);
  return need;
}
