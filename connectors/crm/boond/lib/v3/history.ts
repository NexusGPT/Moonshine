/* The history of one person (GET /api/v3/crm/history?id=): one getCandidateActions or getResourceActions
   call, newest first, at most 50 lines. Not cached. */

import { callCrm } from "../call.ts";
import { personKey } from "./ids.ts";
import { listOf } from "./map-common.ts";
import { historyOf } from "./map-other.ts";

const ACTION = { candidate: "getCandidateActions", resource: "getResourceActions" };

export async function readHistory(deps: { execute: import("../call.ts").Execute }, id: string) {
  const { kind, crmId } = personKey(id);
  const a = await callCrm(deps, ACTION[kind], { id: crmId });
  return historyOf(listOf(a.data, "history"), kind);
}
