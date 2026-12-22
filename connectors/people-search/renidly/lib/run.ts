/* The reading rules of a plan (plan.ts renidlyPlan): the connector's searchCriteria() (../index.ts) reads its pages with
   advanceRenidly; the caller keeps the state between requests.
   The state: rq { queries: [{ params, cursor, exhausted, calls }], after, rest, filtered, excluded, used }. The queries of the plan are
   read in order, RENIDLY_PAGE people a call, by cursor, until the run's
   max is reached or every query is exhausted. A person is taken once: by the vendor's id and by LinkedIn handle (the seen keys, kept in the
   run's id documents as "<id>" and "h:<handle>"). The people of `exclude` (already in the need: an id or a handle) are left out after
   reading. The after-checks (plan.ts afterCheck) keep a row only when it holds a word of each other group, each other language, and no
   left-out word; the rows they leave out are counted once each in `filtered`. When the max is reached in the middle of a page, the rest of
   that page is kept (mapped, no picture) in the run's rest document, read first when the run goes on: no page is asked twice.
   One request makes at most `pages` vendor calls. */

import { afterWhy } from "./plan.ts";
import { productName } from "../../../../server/settings/load.ts";

export type Params = import("./plan.ts").Params;
export type Checked = import("./plan.ts").Checked;
export type FilteredBy = { keywords: number; languages: number; words: number };
/** The reading state of a run on this vendor; one stored by an older version lacks the later counts. */
export type ReadState = {
  queries: { params: Params; cursor: string | null; exhausted: boolean; calls: number }[];
  after: import("./plan.ts").After;
  rest: number;
  filtered: number;
  excluded: number;
  read?: number;
  used?: number;
  filteredBy?: FilteredBy;
};
/** What of a run the reading needs and sets. */
export type Run = {
  status: string;
  max: number;
  taken?: number;
  rq: ReadState;
  exclude?: unknown;
  budgetStop?: boolean;
  reason?: string;
  failKind?: string;
  failReason?: string;
  failStatus?: number | null;
  pages?: number;
  lastIds?: (string | null | undefined)[];
  total?: number | null;
  found?: null;
};
export type PageAnswer = import("./client.ts").Page | import("./client.ts").Refusal;
/** S15: a run's budget of search calls: RENIDLY_RUN_CALLS_PER_50 x ceil(max / 50), at least RENIDLY_RUN_CALLS_MIN
    (docs/CONSTANTS.md row 23). At the budget the run ends done with budgetStop and a plain reason; nothing more is asked. */
export const RENIDLY_RUN_CALLS_PER_50 = 3;
export const RENIDLY_RUN_CALLS_MIN = 6;
export const renidlyBudget = (max: number) =>
  Math.max(RENIDLY_RUN_CALLS_MIN, RENIDLY_RUN_CALLS_PER_50 * Math.ceil((Number(max) || 1) / 50));
export const budgetReason = (n: number) =>
  `${productName()} stopped after ${n} calls: most people read did not hold your keywords or languages`;
/** S21: the exclude list as keys: a person id, a LinkedIn handle, or a LinkedIn address brought to its handle; lower case; the last 1,000. */
export function excludeKeys(v: unknown) {
  const out: string[] = [];
  for (const x of Array.isArray(v) ? v : []) {
    if (typeof x !== "string" || !x.trim() || x.length > 500) continue;
    const m = /linkedin\.com\/in\/([^/?#\s]+)/i.exec(x.trim());
    let k = m ? m[1] : x.trim();
    try {
      k = decodeURIComponent(k);
    } catch {
      /* kept as written */
    }
    k = k.toLowerCase();
    if (!out.includes(k)) out.push(k);
  }
  return out.slice(-1000);
}
/** The run's state on this vendor, from a plan. */
export const runState = (plan: { queries: { params: Params }[]; after: ReadState["after"] }): ReadState => ({
  queries: plan.queries.map(q => ({ params: q.params, cursor: null, exhausted: false, calls: 0 })),
  after: plan.after,
  rest: 0,
  filtered: 0,
  excluded: 0,
  read: 0,
  filteredBy: { keywords: 0, languages: 0, words: 0 }
});
/**
 * search-keep K3: the counts of a run as the routes answer them: lines read from the vendor, people left out because this search already holds
 * them (excluded: not taken, not read again), people left out by the filter, by rule. A run stored before K3 answers 0 for what it did not count.
 */
export const countsOf = (rq: Partial<ReadState> | null | undefined) => ({
  read: (rq && rq.read) || 0,
  excluded: (rq && rq.excluded) || 0,
  filtered: (rq && rq.filtered) || 0,
  filteredBy: { keywords: 0, languages: 0, words: 0, ...((rq && rq.filteredBy) || {}) }
});
/** Whether a run has more to read: a page's rest, or a query not exhausted. */
export const hasMore = (run: { rq?: ReadState | null }) =>
  !!(run.rq && (run.rq.rest > 0 || run.rq.queries.some(q => !q.exhausted)));
const handleOf = (p: Checked) =>
  p.handle
    ? String(p.handle).toLowerCase()
    : p.linkedin
      ? ((/\/in\/([^/?#]+)/.exec(p.linkedin) || [])[1]?.toLowerCase() ?? null)
      : null;
export const seenKeys = (p: Checked) =>
  [p.id ? String(p.id) : null, handleOf(p) ? "h:" + handleOf(p) : null].filter(x => x !== null);

/**
 * Reads on. deps: { key, opts (client options), seen: Set, loadRest(), saveRest(people), save(people, keys), read?, map? }. Returns the
 * people taken. read(params, cursor) answers one page as client.ts searchPage does ({ ok, rows, next, more } or a failure; it may throw
 * instead), by default searchPage with deps.key and deps.opts; map(row) makes the person the checks read (map.ts mapSearchRow, or more).
 * Sets run.status (running, done, failed), run.error and run.failKind; run.total is null while running and the count taken when done.
 */
export async function advanceRenidly<P extends Checked = Checked>(
  run: Run,
  pages: number,
  deps: {
    key?: string;
    opts?: import("./client.ts").CallOptions;
    seen: Set<string>;
    loadRest: () => Promise<P[]>;
    saveRest: (people: P[]) => Promise<unknown>;
    save: (people: P[], keys: string[]) => Promise<unknown>;
    read?: (params: Params, cursor: string | null) => Promise<PageAnswer>;
    map: (row: unknown) => P;
  }
) {
  const got: P[] = [];
  const newKeys: string[] = [];
  const rq = run.rq,
    ex = new Set(excludeKeys(run.exclude || []));
  const read =
      deps.read ||
      (async (params, cursor) =>
        (await import("./client.ts")).searchPage(
          deps.key ?? "",
          params,
          cursor,
          deps.opts ?? { record: async () => {} }
        )),
    map = deps.map;
  const left = () => run.max - (run.taken || 0);
  /* one row in order: true when it was looked at, false when the max is reached before it */
  const take = (p: P) => {
    if (left() <= 0) return false;
    const keys = seenKeys(p);
    if (!keys.length || keys.some(k => deps.seen.has(k))) return true;
    if ((p.id && ex.has(String(p.id).toLowerCase())) || ex.has(handleOf(p) ?? "")) {
      rq.excluded += 1;
      return true;
    }
    for (const k of keys) {
      deps.seen.add(k);
      newKeys.push(k);
    }
    const why = afterWhy(p, rq.after); /* K7: an empty language list is unknown, never a reason */
    if (why) {
      rq.filtered += 1;
      rq.filteredBy = rq.filteredBy || { keywords: 0, languages: 0, words: 0 };
      rq.filteredBy[why] = (rq.filteredBy[why] || 0) + 1;
      return true;
    }
    got.push(p);
    run.taken = (run.taken || 0) + 1;
    return true;
  };
  const consume = (list: P[]) => {
    for (let i = 0; i < list.length; i++) if (!take(list[i])) return list.slice(i);
    return [];
  };
  let rest: P[] = rq.rest > 0 ? consume(await deps.loadRest()) : [];
  let calls = 0;
  while (run.status === "running" && !rest.length && left() > 0) {
    const q = rq.queries.find(x => !x.exhausted);
    if (!q || calls >= pages) break;
    if ((rq.used || 0) >= renidlyBudget(run.max)) {
      run.status = "done";
      run.budgetStop = true;
      run.reason = budgetReason(rq.used ?? 0);
      break;
    }
    calls += 1;
    rq.used = (rq.used || 0) + 1;
    const pg = await read(q.params, q.cursor);
    if (!pg.ok) {
      run.status = "failed";
      run.failKind = pg.kind;
      run.failReason = pg.reason;
      run.failStatus = pg.status;
      break;
    }
    run.pages = (run.pages || 0) + 1;
    q.calls += 1;
    q.cursor = pg.more ? pg.next : null;
    if (!pg.more) q.exhausted = true;
    rq.read = (rq.read || 0) + pg.rows.length; /* K3: every line the vendor answered */
    rest = consume(pg.rows.map(map));
  }
  if (rq.rest > 0 || rest.length) await deps.saveRest(rest);
  rq.rest = rest.length;
  if (got.length || newKeys.length) await deps.save(got, newKeys);
  if (got.length) run.lastIds = got.map(p => p.id);
  if (run.status === "running" && (left() <= 0 || !hasMore(run))) run.status = "done";
  run.total = run.status === "running" ? null : run.taken || 0;
  run.found = null;
  return got;
}
