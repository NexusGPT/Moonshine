/* The people list (POST /api/v3/crm/people). kind "candidates": searchCandidates; kind "bench":
   searchResources with resourceStates 1 (Bench). One call, newest first, at most 50 lines. `q` goes as CRM `keywords` with no name filter (a job phrase finds
   people; the adapter's listPastCandidates searches names only).
   kind "soon" (docs/CRM-MAP.md section 9): the consultants in state Mission whose availability day is at most
   today plus withinDays (both days kept), soonest first. A day already past means CRM was not updated: that line is
   kept with `overdue: true` and so comes before the future days; every other line of "soon" and "bench-soon" carries
   `overdue: false`. Until a copy of CRM exists, the Mission consultants are read
   page by page, 50 a call, 10 calls at most; `scanned` counts the rows read, `complete` is false when the 10 calls
   stopped the read with rows left, `undated` counts the consultants whose availability is not a day (left out).
   kind "bench-soon": the bench (the one call of "bench") first, then the people of "soon". `page` pages the kept list,
   50 a page; `total` is the count of the kept list. */

import { callCrm } from "../call.ts";
import {
  MAX_ROWS,
  RESOURCE_STATE_BENCH,
  RESOURCE_STATE_MISSION,
  SOON_MAX_CALLS,
  FIRM_TIME_ZONE
} from "../constants.ts";
import { listOf, totalOf, isoDay } from "./map-common.ts";
import { toPersonLine } from "./map-person.ts";

export type Req = {
  kind: "candidates" | "bench" | "soon" | "bench-soon";
  q: string | null;
  page: number;
  withinDays?: number;
};

export async function readPeople(
  deps: { execute: import("../call.ts").Execute; now?: () => Date },
  { kind, q, page, withinDays }: Req
) {
  if (kind === "soon" || kind === "bench-soon") return readSoon(deps, { kind, q, page, withinDays });
  const base = { sort: "creationDate", order: "desc", page, maxResults: MAX_ROWS, ...(q ? { keywords: q } : {}) };
  const isBench = kind === "bench";
  const a = isBench
    ? await callCrm(deps, "searchResources", { ...base, resourceStates: RESOURCE_STATE_BENCH })
    : await callCrm(deps, "searchCandidates", base);
  const rows = listOf(a.data, "people");
  return {
    total: totalOf(a.meta, rows),
    people: rows.slice(0, MAX_ROWS).map(r => toPersonLine(r, isBench ? "resource" : "candidate", a.included))
  };
}

/** "YYYY-MM-DD" of a moment in the firm's time zone. */
const firmDay = (d: Date) =>
  new Intl.DateTimeFormat("en-CA", {
    timeZone: FIRM_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).format(d);

/** The day `n` days after an ISO day. */
const addDays = (day: string, n: number | undefined) => {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + Number(n));
  return d.toISOString().slice(0, 10);
};

/** The Mission consultants inside the window, read page by page; plus the bench first for "bench-soon". */
async function readSoon(
  deps: { execute: import("../call.ts").Execute; now?: () => Date },
  { kind, q, page, withinDays }: Req
) {
  const from = firmDay(typeof deps.now === "function" ? deps.now() : new Date());
  const to = addDays(from, withinDays);
  const keywords = q ? { keywords: q } : {};
  let bench: (ReturnType<typeof toPersonLine> & { overdue: boolean })[] = [];
  let benchComplete = true;
  if (kind === "bench-soon") {
    const b = await callCrm(deps, "searchResources", {
      sort: "creationDate",
      order: "desc",
      page: 1,
      maxResults: MAX_ROWS,
      ...keywords,
      resourceStates: RESOURCE_STATE_BENCH
    });
    const rows = listOf(b.data, "people");
    bench = rows.slice(0, MAX_ROWS).map(r => ({ ...toPersonLine(r, "resource", b.included), overdue: false }));
    benchComplete = totalOf(b.meta, rows) <= bench.length;
  }
  let scanned = 0;
  let undated = 0;
  let complete = false;
  const kept: { d: string; line: ReturnType<typeof toPersonLine> & { overdue: boolean } }[] = [];
  for (let call = 1; call <= SOON_MAX_CALLS; call += 1) {
    const a = await callCrm(deps, "searchResources", {
      sort: "creationDate",
      order: "desc",
      page: call,
      maxResults: MAX_ROWS,
      ...keywords,
      resourceStates: RESOURCE_STATE_MISSION
    });
    const rows = listOf(a.data, "people").slice(0, MAX_ROWS);
    scanned += rows.length;
    for (const r of rows) {
      const line = toPersonLine(r, "resource", a.included);
      const d = isoDay(line.availability);
      if (d === null) undated += 1;
      else if (d <= to) kept.push({ d, line: { ...line, overdue: d < from } });
    }
    const metaTotal = Number(a.meta?.totals?.rows);
    const more = rows.length === MAX_ROWS && (!Number.isFinite(metaTotal) || scanned < metaTotal);
    if (!more) {
      complete = true;
      break;
    }
  }
  kept.sort((x, y) => (x.d < y.d ? -1 : x.d > y.d ? 1 : x.line.id < y.line.id ? -1 : x.line.id > y.line.id ? 1 : 0));
  const seen = new Set(bench.map(p => p.id));
  const all = [...bench, ...kept.map(k => k.line).filter(p => !seen.has(p.id))];
  const start = (page - 1) * MAX_ROWS;
  return {
    total: all.length,
    people: all.slice(start, start + MAX_ROWS),
    withinDays,
    window: { from, to },
    scanned,
    complete: complete && benchComplete,
    undated
  };
}
