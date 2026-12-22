/* found-store D3: the two calls the run code makes after its own write (WIRING.md beside the lane says where). They NEVER throw: a failure
   of the new store never fails a run or a paid read. A failure is written as ONE log line with no person data (the run id when it has the
   shape of one, the vendor, the error's code or kind) and returned as a count, `storeMisses`, that the caller adds to its answer.
     afterPage(db, { runId, vendor, userId, searchKey, needId, people })  -> { saved, storeMisses }
     afterFull(db, { vendor, personId, handle, record, parts })           -> { saved, storeMisses } */

import type { Database } from "../db/database.ts";
import type { FoundDb } from "./schema.ts";
import type { PageArgs, FullArgs } from "./store.ts";
/** One request's budget: set once a store call gave up on the lock. */
export type Budget = { waited: boolean };
import { faultOf } from "../db/database.ts";
import { savePage, saveFull, holdsFull as storeHoldsFull } from "./store.ts";

export const LOG = "[found-store]";
const RUN_ID = /^[a-z0-9-]{8,64}$/;
const VENDOR = /^[a-z][a-z0-9-]{0,19}$/;
/** What a log line may say of an error: its code (a Postgres code like 42P01) or its kind, never its message (a message may quote a value). */
export const codeOf = (error: unknown) => {
  const e = faultOf(error);
  const c = typeof e.code === "string" && /^[A-Za-z0-9_-]{1,32}$/.test(e.code) ? e.code : null;
  return c || (typeof e.name === "string" && /^[A-Za-z]{1,40}$/.test(e.name) ? e.name : "error");
};
const runOf = (a: { runId?: unknown } | null | undefined) =>
  a && typeof a.runId === "string" && RUN_ID.test(a.runId) ? a.runId : "?";
const vendorOf = (a: { vendor?: unknown } | null | undefined) =>
  a && typeof a.vendor === "string" && VENDOR.test(a.vendor) ? a.vendor : "?";
const countOf = (a: { people?: unknown } | null | undefined) => (a && Array.isArray(a.people) ? a.people.length : 0);

/** Returns the run. */
export function missOf<T extends { storeMisses?: number }>(
  run: T | null | undefined,
  r: { storeMisses?: unknown } | null | undefined
) {
  const n = r && typeof r.storeMisses === "number" && Number.isInteger(r.storeMisses) ? r.storeMisses : 0;
  if (!run || typeof run !== "object" || !n) return run;
  Object.defineProperty(run, "storeMisses", {
    value: (run.storeMisses || 0) + n,
    enumerable: false,
    writable: true,
    configurable: true
  });
  return run;
}

/** A request (a person read, a run's request, a similar run, a "Get full info") makes one budget
    and passes it as `budget` to every store call: after the first store call that gave up on a lock (55P03, after its 2 s), every later call
    with that budget is skipped at once and counted as a miss. */
export const storeBudget = () => ({ waited: false });
const budgets: WeakMap<object, Budget> = new WeakMap();
/** The budget of ONE REQUEST, held by that request's own context object (ctx): every run the request advances (the tick, a run continued)
    shares it, and it ends with the request (a WeakMap: nothing keeps it after ctx is gone). */
export const budgetOf = (holder: unknown): Budget => {
  if (!holder || typeof holder !== "object") return storeBudget();
  if (!budgets.has(holder)) budgets.set(holder, storeBudget());
  return budgets.get(holder) ?? storeBudget();
};
const LOCK_GAVE_UP = "55P03";
const spent = (a: { budget?: Budget } | null | undefined) => !!(a && a.budget && a.budget.waited === true);
const note = (a: { budget?: Budget } | null | undefined, e: unknown) => {
  if (a && a.budget && faultOf(e).code === LOCK_GAVE_UP) a.budget.waited = true;
};

/** After a run saved a page of people (both vendors, and the find-similar run). */
export async function afterPage(
  db: FoundDb | null,
  a: PageArgs & { budget?: Budget },
  log: (line: string) => void = console.error
) {
  const n = countOf(a);
  if (!n) return { saved: 0, storeMisses: 0 };
  if (spent(a)) {
    try {
      log(`${LOG} page not stored run=${runOf(a)} vendor=${vendorOf(a)} people=${n} code=skipped-after-lock-wait`);
    } catch {
      /* no throw */
    }
    return { saved: 0, storeMisses: n };
  }
  try {
    if (!db || typeof db.query !== "function") throw Object.assign(new Error("no database"), { code: "no-db" });
    const r = await savePage(db, a);
    return { saved: r.people, storeMisses: 0 };
  } catch (e) {
    note(a, e);
    try {
      log(`${LOG} page not stored run=${runOf(a)} vendor=${vendorOf(a)} people=${n} code=${codeOf(e)}`);
    } catch {
      /* a log that throws changes nothing */
    }
    return { saved: 0, storeMisses: n };
  }
}

/** -> true / false; never throws; a lock wait that gave up marks the budget spent and answers { miss: true }. */
export async function holdsFull(
  db: Database,
  key: string,
  a: { budget?: Budget } = {},
  log: (line: string) => void = console.error
) {
  if (spent(a)) return { miss: true };
  try {
    return { held: await storeHoldsFull(db, key) };
  } catch (e) {
    note(a, e);
    try {
      log(`${LOG} store not read code=${codeOf(e)}`);
    } catch {
      /* no throw */
    }
    return { miss: true };
  }
}

/** After a full profile (and/or its email and phone parts) was read and stored by today's code. */
export async function afterFull(
  db: FoundDb | null,
  a: FullArgs & { budget?: Budget },
  log: (line: string) => void = console.error
) {
  if (spent(a)) {
    try {
      log(`${LOG} full profile not stored vendor=${vendorOf(a)} code=skipped-after-lock-wait`);
    } catch {
      /* no throw */
    }
    return { saved: 0, storeMisses: 1 };
  }
  try {
    if (!db || typeof db.query !== "function") throw Object.assign(new Error("no database"), { code: "no-db" });
    const r = await saveFull(db, a);
    return { saved: r.saved, storeMisses: 0 };
  } catch (e) {
    note(a, e);
    try {
      log(`${LOG} full profile not stored vendor=${vendorOf(a)} code=${codeOf(e)}`);
    } catch {
      /* a log that throws changes nothing */
    }
    return { saved: 0, storeMisses: 1 };
  }
}
