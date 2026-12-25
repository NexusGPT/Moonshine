/* The needs list (POST /api/v3/crm/needs). state "all": one searchOpportunities call; "open": one per open state, so a
   page holds up to MAX_ROWS of each. Every row read is answered: the next page starts after them. Sorted by creation date, newest first. */

import { callCrm } from "../call.ts";
import { MAX_ROWS } from "../constants.ts";
import { OPEN_OPPORTUNITY_STATES } from "./codes.ts";
import { listOf, totalOf } from "./map-common.ts";
import { toNeedLine } from "./map-need.ts";

export async function readNeeds(
  deps: { execute: import("../call.ts").Execute },
  { state, q, page }: { state: "open" | "all"; q: string | null; page: number }
) {
  const base = { sort: "creationDate", order: "desc", page, maxResults: MAX_ROWS, ...(q ? { keywords: q } : {}) };
  const asks = state === "open" ? OPEN_OPPORTUNITY_STATES.map(s => ({ ...base, opportunityStates: s })) : [base];
  const answers = [];
  for (const input of asks) answers.push(await callCrm(deps, "searchOpportunities", input));
  let total = 0;
  const needs = [];
  for (const a of answers) {
    const rows = listOf(a.data, "needs");
    total += totalOf(a.meta, rows);
    for (const r of rows) needs.push(toNeedLine(r, a.included));
  }
  needs.sort((x, y) => (y.received ?? "").localeCompare(x.received ?? "") || y.id.localeCompare(x.id));
  return { total, needs };
}
