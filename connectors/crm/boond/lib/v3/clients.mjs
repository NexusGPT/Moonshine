/* The clients list (POST /api/v3/crm/clients): one searchCompanies call, newest first, at most 50 lines. */

import { callCrm } from "../call.mjs";
import { MAX_ROWS } from "../constants.mjs";
import { listOf, totalOf } from "./map-common.mjs";
import { toClientLine } from "./map-other.mjs";

/** @param {{ execute: import("../call.mjs").Execute }} deps @param {{ q: string|null, page: number }} req */
export async function readClients(deps, { q, page }) {
  const a = await callCrm(deps, "searchCompanies", {
    sort: "creationDate",
    order: "desc",
    page,
    maxResults: MAX_ROWS,
    ...(q ? { keywords: q, keywordsType: "name" } : {})
  });
  const rows = listOf(a.data, "clients");
  return { total: totalOf(a.meta, rows), clients: rows.slice(0, MAX_ROWS).map(toClientLine) };
}
