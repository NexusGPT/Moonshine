/* Reads one list of CRM to its end, page by page (BUILD-SPEC "lists.mjs"), and the helpers every read of the engine shares:
   `retrying` (after a failed call: wait, retry up to RETRIES times) and `pool` (at most N calls at once).
   Every page is a call of the caller, so it takes a slot of the run's pace (pace.mjs) like a full record. A page refused for pace is
   asked again by the caller after the pause: it is not one of the RETRIES and never a failed page. A PaceHalt (the pace halted) is
   never retried: it ends the step.
   A list page holds up to 500 lines; the actions list answers 30 a page whatever is asked. The page count comes from the first
   page (meta.totals.rows and the lines it returned), so a server that answers fewer lines than asked is still read to its end. */

import { strip } from "./strip.mjs";
import { CopyError } from "./call.mjs";
import { PaceHalt } from "./pace.mjs";
import { mapCompanyList } from "./map-company.mjs";
import { mapContactList } from "./map-contact.mjs";
import { mapOpportunityList } from "./map-opportunity.mjs";
import { mapPersonList } from "./map-person.mjs";
import { mapPositioningList } from "./map-positioning.mjs";
import { mapActionList } from "./map-action.mjs";

export const RETRIES = 3;

/** The lists, in the order of a run: clients, contacts, needs, consultants, candidates, positionings, actions. */
export const LISTS = Object.freeze([
  {
    object: "company",
    action: "searchCompanies",
    size: 500,
    spec: "company",
    map: mapCompanyList,
    table: "crm_company",
    key: "crm_id"
  },
  {
    object: "contact",
    action: "searchContacts",
    size: 500,
    spec: "contact",
    map: mapContactList,
    table: "crm_contact",
    key: "crm_id"
  },
  {
    object: "opportunity",
    action: "searchOpportunities",
    size: 500,
    spec: "opportunity",
    map: mapOpportunityList,
    table: "crm_opportunity",
    key: "crm_id"
  },
  {
    object: "resource",
    action: "searchResources",
    size: 500,
    spec: "person",
    map: row => mapPersonList(row, "resource"),
    table: "crm_person",
    key: "id",
    kind: "resource"
  },
  {
    object: "candidate",
    action: "searchCandidates",
    size: 500,
    spec: "person",
    map: row => mapPersonList(row, "candidate"),
    table: "crm_person",
    key: "id",
    kind: "candidate"
  },
  {
    object: "positioning",
    action: "searchPositionings",
    size: 500,
    spec: "positioning",
    map: mapPositioningList,
    table: "crm_positioning",
    key: "crm_id"
  },
  {
    object: "action",
    action: "searchActions",
    size: 30,
    spec: "action",
    map: mapActionList,
    table: "crm_action",
    key: "crm_id"
  }
]);
export const LIST_BY_OBJECT = Object.freeze(Object.fromEntries(LISTS.map(l => [l.object, l])));

/** Runs `fn(attempt)` until it answers, waiting between tries; a `not-found` is final, a PaceHalt is thrown at once. Throws the last CopyError. */
export async function retrying(
  fn,
  { retries = RETRIES, wait = () => 0, sleep = ms => new Promise(r => setTimeout(r, ms)), onRetry = () => {} } = {}
) {
  let last;
  for (let attempt = 0; attempt <= retries; attempt++) {
    if (attempt > 0) {
      onRetry(attempt);
      const ms = wait(attempt);
      if (ms > 0) await sleep(ms);
    }
    try {
      return await fn(attempt);
    } catch (e) {
      last = e;
      if (e instanceof PaceHalt || (e instanceof CopyError && e.code === "not-found")) throw e;
    }
  }
  throw last;
}

/** Applies fn to every item with at most `n` running at once; results in the order of the items. */
export async function pool(items, n, fn) {
  const out = new Array(items.length);
  let next = 0;
  const worker = async () => {
    for (;;) {
      const i = next++;
      if (i >= items.length) return;
      out[i] = await fn(items[i], i);
    }
  };
  await Promise.all(Array.from({ length: Math.max(1, Math.min(n, items.length)) }, worker));
  return out;
}

/** One page of a list, read with its retries: { rows, total } with every line already stripped of the three fields. */
export async function readPage(caller, def, page, retryOptions) {
  const { data, meta } = await retrying(() => caller.call(def.action, { page, maxResults: def.size }), retryOptions);
  if (!Array.isArray(data)) throw new CopyError("internal");
  const total = Number(meta?.totals?.rows);
  return { rows: data.map(strip), total: Number.isFinite(total) ? total : data.length };
}

/** Maps lines to rows. A line the mapper refuses is counted and named by its CRM number (never by its content). */
export function mapRows(def, rows) {
  const ok = [],
    refused = [];
  for (const row of rows) {
    try {
      ok.push(def.map(row));
    } catch {
      refused.push(
        String(row && row.id !== undefined && row.id !== null && String(row.id) !== "" ? row.id : "unknown")
      );
    }
  }
  return { ok, refused };
}

/** The number of pages of a list from its first page: the total over the lines that page returned. */
export const pagesOf = (total, firstPageRows) =>
  total <= 0 ? 0 : firstPageRows <= 0 ? 1 : Math.max(1, Math.ceil(total / firstPageRows));
