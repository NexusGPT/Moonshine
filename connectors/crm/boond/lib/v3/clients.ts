/* The clients list (POST /api/v3/crm/clients): one searchCompanies call, newest first, at most 50 lines. */

import { callCrm } from "../call.ts";
import { MAX_ROWS } from "../constants.ts";
import { listOf, totalOf } from "./map-common.ts";
import { toClientLine } from "./map-other.ts";

export async function readClients(
  deps: { execute: import("../call.ts").Execute },
  { q, page }: { q: string | null; page: number }
) {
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
