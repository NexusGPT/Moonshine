/* The full record of the lines that need it (BUILD-SPEC "details.mjs"): the people (information + technical data, two calls), the needs
   (getOpportunityInformation) and the clients (getCompanyInformation).
   At most N lines at a time (setting CRM_SYNC_PARALLEL, 1 to 12, default 3; a person is two calls at once), and every call takes a
   slot of the run's pace (pace.mjs): the pace, not N, sets how many calls a minute CRM gets. A call refused for pace is asked again
   by the caller after the pause; it is not one of the retries and its line is never reported as failed. After another failed call:
   wait, then retry up to 3 times with HALF the parallel calls; then the line is reported as failed (the run writes one line in
   crm_sync_error and goes on). A `not-found` is not retried. A PaceHalt (the pace halted) ends the read at once and is thrown.
   Every answer is stripped of the three fields before it is mapped. */

import { CopyError } from "./call.mjs";
import { PaceHalt } from "./pace.mjs";
import { strip } from "./strip.mjs";
import { pool, RETRIES } from "./lists.mjs";
import { mapOpportunityDetail } from "./map-opportunity.mjs";
import { mapCompanyDetail } from "./map-company.mjs";
import { mapPersonDetail } from "./map-person.mjs";

export const PARALLEL_VAR = "CRM_SYNC_PARALLEL";
export const PARALLEL_DEFAULT = 3;

/** How many lines are read at once: the setting when it is a whole number from 1 to 12, else 3. @param {Partial<NodeJS.ProcessEnv>} [env] */
export function parallelOf(env = process.env) {
  const n = Number(env?.[PARALLEL_VAR]);
  return Number.isInteger(n) && n >= 1 && n <= 12 ? n : PARALLEL_DEFAULT;
}

/** @param {import("./call.mjs").CallAnswer} r */
const one = r => {
  const d = Array.isArray(r.data) ? r.data[0] : r.data;
  if (!d || typeof d !== "object") throw new CopyError("internal");
  return strip(d);
};

/** The reader of each kind: key -> mapped row (the key of the line in its table is `row.<keyColumn>`). */
/** @typedef {"opportunity" | "company" | "person"} DetailObject */
/** @type {Record<DetailObject, (caller: import("./call.mjs").CopyCaller, key: string) => Promise<import("./upsert.mjs").CopyRow>>} */
export const READERS = {
  opportunity: async (caller, key) =>
    mapOpportunityDetail(one(await caller.call("getOpportunityInformation", { id: key }))),
  company: async (caller, key) => mapCompanyDetail(one(await caller.call("getCompanyInformation", { id: key }))),
  person: async (caller, key) => {
    const [prefix, id] = key.split(":");
    const kind = prefix === "resource" ? "resource" : "candidate";
    const Kind = kind === "resource" ? "Resource" : "Candidate";
    const [info, tech] = await Promise.all([
      caller.call(`get${Kind}Information`, { id }),
      caller.call(`get${Kind}TechnicalData`, { id })
    ]);
    return mapPersonDetail(one(info), one(tech), kind);
  }
};

/**
 * @param {import("./call.mjs").CopyCaller} caller
 * @param {DetailObject} object
 * @param {string[]} keys the lines to read (keys of their table)
 * @param {{ parallel?: number } & Omit<import("./lists.mjs").RetryOptions, "retries" | "onRetry"> & { onRetry?: (attempt: number, lines: number) => void }} [options]
 * @returns {Promise<{ ok: import("./upsert.mjs").CopyRow[], failed: { key: string, code: string }[] }>}
 */
export async function readDetails(
  caller,
  object,
  keys,
  {
    parallel = PARALLEL_DEFAULT,
    wait = () => 0,
    sleep = ms => new Promise(r => setTimeout(r, ms)),
    onRetry = () => {}
  } = {}
) {
  const read = READERS[object];
  /** @type {Map<string, import("./upsert.mjs").CopyRow>} */
  const ok = new Map();
  /** @type {Map<string, string>} */
  const final = new Map();
  let pending = keys;
  for (let attempt = 0; attempt <= RETRIES && pending.length; attempt++) {
    if (attempt > 0) {
      onRetry(attempt, pending.length);
      const ms = wait(attempt);
      if (ms > 0) await sleep(ms);
    }
    const conc = attempt === 0 ? parallel : Math.max(1, Math.floor(parallel / 2));
    const out = await pool(pending, conc, async key => {
      try {
        return { key, row: await read(caller, key), code: null };
      } catch (e) {
        if (e instanceof PaceHalt) throw e;
        return { key, row: null, code: e instanceof CopyError ? e.code : "internal" };
      }
    });
    pending = [];
    for (const r of out) {
      if (r.row) ok.set(r.key, r.row);
      else if (r.code === "not-found") final.set(r.key, r.code);
      else {
        final.set(r.key, r.code);
        pending.push(r.key);
      }
    }
    for (const k of ok.keys()) final.delete(k);
  }
  return {
    ok: keys.map(k => ok.get(k)).filter(row => row !== undefined),
    failed: keys.flatMap(key => {
      const code = final.get(key);
      return code !== undefined && !ok.has(key) ? [{ key, code }] : [];
    })
  };
}
