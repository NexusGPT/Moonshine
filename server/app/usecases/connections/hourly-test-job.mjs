/* The hourly test: ONE background job per process, and one claim per account across processes.
   startHourlyTest(...) returns the job already running when called again (one timer, never two).
   Each round: (1) skipped when Unipile is not configured (the status says so); (2) CLAIM in one
   statement: every connected, non-sample account with a Unipile id whose last test is older than
   CLAIM_GAP_MINUTES gets last_test_at = now (advance first, so a second process or a second round
   claims none of them); (3) test each claimed account with testConnection, one at a time; a test
   that throws is logged at error level and counted in the status. Never fire-and-forget silently:
   `status()` answers what the last round did. */

/** @import { Database, Rows } from "../../db/database.mjs" */
/** @import { UnipilePort } from "./test-connection.mjs" */
/** @import { Publish } from "../types.ts" */
/** What the last round did (status()).
    @typedef {{ rounds: number, lastRoundAt: string | null, lastClaimed: number, lastPassed: number, lastFailed: number,
      lastErrors: { connectionId: string | null, message: string }[], skipped: string | null }} Status */
import { CLAIM_GAP_MINUTES, HOURLY_MS, LOG } from "./constants.mjs";
import { unipileStatus } from "./config.mjs";
import { testConnection } from "./test-connection.mjs";

export const CLAIM_SQL = `
update connection set last_test_at = $1
where id in (
  select id from connection
  where state = 'connected' and provider_account_id is not null and not sample
    and (last_test_at is null or last_test_at <= $1::timestamptz - make_interval(mins => $2))
  order by id for update skip locked
)
returning id, member_id`;

/** The running job. @typedef {{ runOnce: () => Promise<Status>, status: () => Status & { intervalMs: number }, stop: () => void, timer: ReturnType<typeof setInterval> }} Job */
/** @type {Job | null} */
let current = null;

/**
 * @returns {Job}
 * @param {{ db: Database, ports: { unipile: UnipilePort, publish: Publish }, intervalMs?: number, env?: NodeJS.Dict<string>, now?: () => Date }} options
 */
export function startHourlyTest({ db, ports, intervalMs = HOURLY_MS, env = process.env, now = () => new Date() }) {
  if (current) return current;
  /** @type {Status} */
  const status = {
    rounds: 0,
    lastRoundAt: null,
    lastClaimed: 0,
    lastPassed: 0,
    lastFailed: 0,
    lastErrors: [],
    skipped: null
  };

  async function runOnce() {
    const at = now();
    status.rounds += 1;
    status.lastRoundAt = at.toISOString();
    const config = unipileStatus(env);
    if (!config.ok) {
      status.skipped = `Unipile is not configured: ${config.missing.join(", ")} not set`;
      Object.assign(status, { lastClaimed: 0, lastPassed: 0, lastFailed: 0, lastErrors: [] });
      return { ...status };
    }
    status.skipped = null;
    /** @type {Rows<{ id: string, memberId: string }>} */
    const claim = await db.query(CLAIM_SQL, [at.toISOString(), CLAIM_GAP_MINUTES]);
    const claimed = claim.rows;
    /** @type {Status["lastErrors"]} */
    const errors = [];
    let passed = 0;
    let failed = 0;
    for (const row of claimed) {
      try {
        const r = await testConnection(db, { memberId: row.memberId, connectionId: row.id, now: at, env }, ports);
        if (r.kind === "test passed") passed += 1;
        else failed += 1;
      } catch (err) {
        console.error(`${LOG} hourly test of connection=${row.id} threw: ${err instanceof Error ? err.message : err}`);
        errors.push({ connectionId: row.id, message: err instanceof Error ? err.message : String(err) });
      }
    }
    Object.assign(status, { lastClaimed: claimed.length, lastPassed: passed, lastFailed: failed, lastErrors: errors });
    return { ...status };
  }

  const tick = () =>
    runOnce().catch(err => {
      console.error(`${LOG} hourly test round failed: ${err instanceof Error ? err.message : err}`);
      status.lastErrors = [{ connectionId: null, message: err instanceof Error ? err.message : String(err) }];
    });
  const timer = setInterval(tick, intervalMs);
  timer.unref?.();
  current = {
    runOnce,
    status: () => ({ ...status, intervalMs }),
    stop() {
      clearInterval(timer);
      if (current?.timer === timer) current = null;
    },
    timer
  };
  return current;
}

/** The running job, or null. */
export const hourlyTestJob = () => current;
