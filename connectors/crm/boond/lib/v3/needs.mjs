/* The needs list (POST /api/v3/crm/needs). state "all": one searchOpportunities call. Sorted by creation date, newest first. */

import { callCrm } from "../call.mjs";
import { MAX_ROWS } from "../constants.mjs";
import { OPEN_OPPORTUNITY_STATES } from "./codes.mjs";
import { listOf, totalOf } from "./map-common.mjs";
import { toNeedLine } from "./map-need.mjs";

/** @param {{ execute: import("../call.mjs").Execute }} deps @param {{ state: 'open'|'all', q: string|null, page: number }} req */
export async function readNeeds(deps, { state, q, page }) {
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
  return { total, needs: needs.slice(0, MAX_ROWS) };
}
