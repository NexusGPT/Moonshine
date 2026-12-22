/* The history of one person (GET /api/v3/crm/history?id=): one getCandidateActions or getResourceActions
   call, newest first, at most 50 lines. Not cached. */

import { callCrm } from "../call.mjs";
import { personKey } from "./ids.mjs";
import { listOf } from "./map-common.mjs";
import { historyOf } from "./map-other.mjs";

const ACTION = { candidate: "getCandidateActions", resource: "getResourceActions" };

/** @param {{ execute: import("../call.mjs").Execute }} deps @param {string} id */
export async function readHistory(deps, id) {
  const { kind, crmId } = personKey(id);
  const a = await callCrm(deps, ACTION[kind], { id: crmId });
  return historyOf(listOf(a.data, "history"), kind);
}
