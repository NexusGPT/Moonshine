/* The pace of the calls to CRM during an import, and the guard that counts them. One small module with no I/O of its own: the
   clock (`now`), the wait (`sleep`), the log and the count of the day's earlier calls are given to it.

   createPace({ perMinute, floor, ceiling, pauseMs, maxPauses, now, sleep, log }) -> { slot, refused, good, state, halt }
     slot()          resolves when the next call may start, with a ticket for refused/good. Calls start at most `perMinute` a minute,
                     evenly spaced (one call every ceil(60000 / perMinute) ms). Throws PaceHalt when the pace is halted.
     refused(ticket) CRM refused a call for pace. EVERY call then waits `pauseMs` (60 s); the pace is cut to 60% and the ceiling is
                     lowered to 80% of the pace that was refused. One cut a pause: a call started before the pause began brings no
                     new cut. After `maxPauses` (40) pauses in a row with no accepted call between them, the pace halts ("cap").
     good(ticket)    CRM answered a call. Two clean minutes' worth of calls (2 x perMinute, no refusal between) raise the pace by
                     15%, up to the ceiling. The pace never goes under `floor` (6 a minute).
     state()         { perMinute, ceiling, pausedUntil (ISO time or null), refused (calls refused so far) }.
     halt(reason, code) every waiting and later slot() throws PaceHalt(reason, code).
   The pace a run starts with comes from the settings (paceSettings): CRM_SYNC_PER_MINUTE (start pace, whole number 6 to 600,
   default 60) and CRM_SYNC_MAX_PER_MINUTE (ceiling, whole number 6 to 600, default 120); a start above the ceiling starts at
   the ceiling.

   createCallGuard({ perRun, perDay, dayBase, now, start, threshold }) -> { before, after, state, streak }
     before()        before each call (a call asked again after a pause too): throws PaceHalt("budget", "budget") when this loop made
                     `perRun` calls, or the day (UTC) holds `perDay` calls (dayBase(day): the calls of the other runs that day, plus
                     this run's). No limit when a setting is unset. Counts the call as made.
     after(key, code) the outcome of the call `key` (action and record): null (answered), "rate-limited", "not-found" or a failure
                     code. A failure is counted as failed, a refusal as refused. A refusal of everything: when `threshold` (10)
                     DIFFERENT calls in a row fail with the same code that is not `not-found`, it throws PaceHalt("refused-all", code).
                     An answer or a not-found ends the row; a pace refusal neither ends nor lengthens it; a retry of a call already in
                     the row does not lengthen it (so one line that always fails never stops a run).
     state()         { calls: { made, refused, failed }, byDay: { "YYYY-MM-DD": calls made that day by this run } } (cumulative over
                     the run: `start` is what the run saved before this loop).
   Settings (budgetSettings): CRM_SYNC_MAX_CALLS_PER_RUN and CRM_SYNC_MAX_CALLS_PER_DAY, whole numbers from 1;
   unset or not a whole number: no limit. The run budget counts the calls of one loop of the run (from its start or resume), so a
   run stopped by it can be resumed. */

export const PER_MINUTE_VAR = "CRM_SYNC_PER_MINUTE";
export const MAX_CALLS_PER_RUN_VAR = "CRM_SYNC_MAX_CALLS_PER_RUN";
export const MAX_CALLS_PER_DAY_VAR = "CRM_SYNC_MAX_CALLS_PER_DAY";
export const REFUSED_ALL_AFTER = 10;
export const MAX_PER_MINUTE_VAR = "CRM_SYNC_MAX_PER_MINUTE";
export const PACE_DEFAULTS = Object.freeze({ perMinute: 60, ceiling: 120, floor: 6, pauseMs: 60000, maxPauses: 40 });
const MIN = 6,
  MAX = 600;
const CUT = 0.6,
  CEILING_CUT = 0.8,
  RAISE = 1.15,
  CLEAN_MINUTES = 2;

/** Thrown when the calls of a run must end: reason "cap" (too many pauses in a row, code "rate-limited"), "refused-all" (code: the
    failure's code), "budget" (code "budget"), "stop" or "superseded" (no code). */
export class PaceHalt extends Error {
  /** @param {string} reason @param {string | null} [code] */
  constructor(reason, code = null) {
    super(reason);
    this.name = "PaceHalt";
    this.reason = reason;
    this.code = code;
  }
}

/** @param {unknown} v @param {number} lo @param {number} hi */
const wholeIn = (v, lo, hi) => {
  if (v === undefined || v === null || String(v).trim() === "") return null;
  const n = Number(v);
  return Number.isInteger(n) && n >= lo && n <= hi ? n : null;
};

/** The call budgets of a run, from the settings: { perRun, perDay }, each a whole number from 1 or null (no limit). */
export function budgetSettings(env = process.env) {
  return {
    perRun: wholeIn(env?.[MAX_CALLS_PER_RUN_VAR], 1, Number.MAX_SAFE_INTEGER),
    perDay: wholeIn(env?.[MAX_CALLS_PER_DAY_VAR], 1, Number.MAX_SAFE_INTEGER)
  };
}

/** @param {number} ms */
const dayOf = ms => new Date(ms).toISOString().slice(0, 10);

/**
 * @typedef {{ made: number, refused: number, failed: number }} CallCounts
 * @typedef {ReturnType<typeof createCallGuard>} CallGuard
 * @typedef {ReturnType<typeof createPace>} Pace
 * @typedef {{ epoch: number }} Ticket
 */
/**
 * @param {{
 *   perRun?: number | null,
 *   perDay?: number | null,
 *   dayBase?: (day: string) => Promise<number> | number,
 *   now?: () => number,
 *   start?: { calls?: Partial<CallCounts>, byDay?: Record<string, number> } | null,
 *   threshold?: number
 * }} [options]
 */
export function createCallGuard({
  perRun = null,
  perDay = null,
  dayBase = async () => 0,
  now = Date.now,
  start = null,
  threshold = REFUSED_ALL_AFTER
} = {}) {
  const calls = {
    made: Number(start?.calls?.made) || 0,
    refused: Number(start?.calls?.refused) || 0,
    failed: Number(start?.calls?.failed) || 0
  };
  /** @type {Record<string, number>} */
  const byDay = { ...(start?.byDay && typeof start.byDay === "object" ? start.byDay : {}) };
  /** @type {Map<string, number>} */
  const bases = new Map(); /* day -> calls of the other runs that day, read once */
  /** @type {string | null} */
  let rowCode = null;
  let loopMade = 0,
    rowId = 0;
  const row = new Set();

  async function before() {
    if (perRun !== null && loopMade >= perRun) throw new PaceHalt("budget", "budget");
    const day = dayOf(now());
    if (perDay !== null) {
      const base = bases.get(day) ?? (Number(await dayBase(day)) || 0);
      bases.set(day, base);
      if (base + (byDay[day] ?? 0) >= perDay) throw new PaceHalt("budget", "budget");
    }
    loopMade += 1;
    calls.made += 1;
    byDay[day] = (byDay[day] ?? 0) + 1;
  }

  /** @param {string} key @param {string | null} code */
  function after(key, code) {
    if (code === "rate-limited") {
      calls.refused += 1;
      return;
    }
    if (code) calls.failed += 1;
    if (!code || code === "not-found") {
      if (row.size) rowId += 1;
      row.clear();
      rowCode = null;
      return;
    }
    if (code !== rowCode) {
      rowId += 1;
      row.clear();
      rowCode = code;
    }
    row.add(key);
    if (row.size >= threshold) throw new PaceHalt("refused-all", code);
  }

  const state = () => ({ calls: { ...calls }, byDay: { ...byDay } });
  /** The failures in a row now: { id, code } (the id changes with each new row), or null when the last outcome was an answer. */
  const streak = () => (row.size ? { id: rowId, code: rowCode } : null);
  return { before, after, state, streak };
}

/** The start pace and the ceiling of a run, from the settings. */
export function paceSettings(env = process.env) {
  const ceiling = wholeIn(env?.[MAX_PER_MINUTE_VAR], MIN, MAX) ?? PACE_DEFAULTS.ceiling;
  const perMinute = wholeIn(env?.[PER_MINUTE_VAR], MIN, MAX) ?? PACE_DEFAULTS.perMinute;
  return { perMinute: Math.min(perMinute, ceiling), ceiling };
}

/**
 * @param {{
 *   perMinute?: number,
 *   floor?: number,
 *   ceiling?: number,
 *   pauseMs?: number,
 *   maxPauses?: number,
 *   now?: () => number,
 *   sleep?: (ms: number) => Promise<unknown>,
 *   log?: (code: string, counts: Record<string, number>) => void
 * }} [options]
 */
export function createPace({
  perMinute = PACE_DEFAULTS.perMinute,
  floor = PACE_DEFAULTS.floor,
  ceiling = PACE_DEFAULTS.ceiling,
  pauseMs = PACE_DEFAULTS.pauseMs,
  maxPauses = PACE_DEFAULTS.maxPauses,
  now = Date.now,
  sleep = ms => new Promise(r => setTimeout(r, ms)),
  log = () => {}
} = {}) {
  let top = Math.max(floor, ceiling);
  let pace = Math.min(top, Math.max(floor, perMinute));
  /** @type {string | null} */
  let halted = null;
  /** @type {string | null} */
  let haltCode = null;
  let nextAt = 0,
    pausedUntil = 0,
    epoch = 0,
    clean = 0,
    refusedCount = 0,
    pausesInRow = 0;
  const gap = () => Math.ceil(60000 / pace);

  async function slot() {
    for (;;) {
      if (halted) throw new PaceHalt(halted, haltCode);
      const t = now();
      if (pausedUntil > t) {
        await sleep(pausedUntil - t);
        continue;
      }
      if (nextAt > t) {
        await sleep(nextAt - t);
        continue;
      }
      nextAt = t + gap();
      return { epoch };
    }
  }

  /** @param {Ticket | null} [ticket] */
  function refused(ticket) {
    refusedCount += 1;
    if (ticket ? ticket.epoch !== epoch : pausedUntil > now())
      return; /* the pause that covers this call is already running */
    if (pausesInRow >= maxPauses) {
      if (!halted) {
        halted = "cap";
        haltCode = "rate-limited";
        log("rate-limited", { pauses: pausesInRow, refused: refusedCount });
      }
      return;
    }
    const was = pace;
    epoch += 1;
    pausesInRow += 1;
    clean = 0;
    top = Math.max(floor, Math.min(top, Math.round(was * CEILING_CUT)));
    pace = Math.max(floor, Math.min(top, Math.round(was * CUT)));
    pausedUntil = now() + pauseMs;
    nextAt = pausedUntil;
    log("paused", { perMinute: pace, ceiling: top, pauses: pausesInRow });
  }

  /** @param {Ticket | null} [ticket] */
  function good(ticket) {
    pausesInRow = 0;
    if (ticket && ticket.epoch !== epoch) return; /* started before the last pause: not a clean call of this pace */
    clean += 1;
    if (clean < CLEAN_MINUTES * pace) return;
    clean = 0;
    if (pace >= top) return;
    pace = Math.min(top, Math.max(floor, Math.round(pace * RAISE)));
    log("pace-up", { perMinute: pace, ceiling: top });
  }

  const state = () => ({
    perMinute: pace,
    ceiling: top,
    pausedUntil: pausedUntil > now() ? new Date(pausedUntil).toISOString() : null,
    refused: refusedCount
  });
  /** @param {string} reason @param {string | null} [code] */
  const halt = (reason, code = null) => {
    if (!halted) {
      halted = reason;
      haltCode = code;
    }
  };

  const haltInfo = () => (halted ? { reason: halted, code: haltCode } : null);
  return { slot, refused, good, state, halt, haltInfo };
}
