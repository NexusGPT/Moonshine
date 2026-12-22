/* The timer of the scheduled-jobs connector "timer", cut from the starter's job scheduler (its 1 s tick that never
   throws out of the interval, its stale-run rule) and fitted to the scheduled-jobs contract
   (server/connectors/contracts/scheduled-jobs.mjs): run(name) -> Promise<{ ok, note? }>.

   Due times: a job of everyMinutes is due at each multiple of its period counted from 1970-01-01 00:00 UTC
   (everyMinutes 60: on the hour; 1440: at midnight UTC), the same moments in every process. The first due time is the
   next one after start(): a start never runs a job at once.

   One run per due time across processes: before a run, the process takes the job's lease document in app_state,
     key   "@server/timer-lease.<job>"     (the server's own scope: the state route never reads or writes it)
     value { due, holder, state: "running" | "done" | "failed", leasedAt, until, finishedAt?, note? }
   by one statement that writes it only when its due is older than this due time and the last run is not still
   going (state "running" and until not passed). The process whose statement wrote the row runs the job; every other
   process gets no row and skips. A run still going at the next due time keeps that time from running (never two runs
   of one job at once); a holder that died mid-run gives the job back when its lease ends (until = the next due time).
   Without a database (db null) the lease is kept in this process only.

   createTimer({ db, minuteMs, tickMs, now, holder, log }) -> { start, stop, tick, leaseOf }
     db        an object with query(text, params) (the app's database, a pg Pool), or null
     minuteMs  the length of a minute (60 000; tests use less); tickMs: how often it looks (1 000; 0: only tick())
     now       the clock (Date.now); holder: the name of this process in the lease (pid and a random part) */

import { randomBytes } from "node:crypto";
import scheduledJobs, { jobResult } from "../../../../server/connectors/contracts/scheduled-jobs.mjs";
import { ConnectorError, codeOf, messageOf } from "../../../../server/connectors/errors.mjs";
import { STATE_SQL } from "../../../../server/app/crm-copy/schema.mjs";

/** One job of the timer. @typedef {{ name: string, everyMinutes: number }} Job */
/** What start() is given. @typedef {{ jobs: Job[], run: (name: string) => Promise<import("../../../../server/connectors/contracts/scheduled-jobs.mjs").JobResult> }} StartInput */
/** The lease document of one due time. @typedef {{ due: number, holder: string, state: "running" | "done" | "failed", leasedAt: number, until: number, finishedAt?: number, note?: string }} Lease */
/** The part of the database the timer uses. @typedef {{ query: <R extends { [column: string]: unknown }>(text: string, params?: unknown[]) => Promise<{ rows: R[], rowCount?: number | null }> }} Pg */

export const LEASE_PREFIX = "@server/timer-lease.";
export const WRITER = "scheduled-jobs/timer";
const NOTE_MAX = 200;
const LOG = "[scheduled-jobs/timer]";

/** The due time (ms) of the period that the moment t falls in. */
export const dueOf = (/** @type {number} */ t, /** @type {number} */ everyMinutes, minuteMs = 60_000) => {
  const period = everyMinutes * minuteMs;
  return Math.floor(t / period) * period;
};

const CLAIM = `insert into app_state (key, value, updated_by) values ($1, $2::jsonb, '${WRITER}')
  on conflict (key) do update set value = excluded.value, updated_at = now(), updated_by = excluded.updated_by
  where coalesce((app_state.value->>'due')::bigint, -1) < $3::bigint
    and (coalesce(app_state.value->>'state', '') <> 'running' or coalesce((app_state.value->>'until')::bigint, 0) <= $4::bigint)
  returning key`;
const FINISH = `update app_state set value = value || $2::jsonb, updated_at = now(), updated_by = '${WRITER}'
  where key = $1 and (value->>'due')::bigint = $3::bigint and value->>'holder' = $4`;

/** The lease store: app_state through db, or a map of this process. */
function leaseStore(/** @type {Pg | null} */ db) {
  if (!db) {
    /** @type {Map<string, Lease>} */
    const kept = new Map();
    return {
      async claim(/** @type {string} */ key, /** @type {Lease} */ doc, /** @type {number} */ now) {
        const old = kept.get(key);
        if (old && !(old.due < doc.due && (old.state !== "running" || old.until <= now))) return false;
        kept.set(key, doc);
        return true;
      },
      async finish(
        /** @type {string} */ key,
        /** @type {Partial<Lease>} */ doc,
        /** @type {number} */ due,
        /** @type {string} */ holder
      ) {
        const old = kept.get(key);
        if (old && old.due === due && old.holder === holder) kept.set(key, { ...old, ...doc });
      },
      async read(/** @type {string} */ key) {
        return kept.get(key) ?? null;
      }
    };
  }
  /** @type {Promise<unknown> | null} */
  let made = null;
  const ready = () =>
    (made ??= db.query(STATE_SQL).catch((/** @type {unknown} */ e) => {
      made = null;
      throw e;
    }));
  return {
    async claim(/** @type {string} */ key, /** @type {Lease} */ doc, /** @type {number} */ now) {
      await ready();
      const r = await db.query(CLAIM, [key, JSON.stringify(doc), doc.due, now]);
      return (r.rowCount ?? r.rows.length) === 1;
    },
    async finish(
      /** @type {string} */ key,
      /** @type {Partial<Lease>} */ doc,
      /** @type {number} */ due,
      /** @type {string} */ holder
    ) {
      await db.query(FINISH, [key, JSON.stringify(doc), due, holder]);
    },
    async read(/** @type {string} */ key) {
      await ready();
      /** @type {{ rows: { value: Lease | null }[] }} */
      const { rows } = await db.query("select value from app_state where key = $1", [key]);
      return rows[0]?.value ?? null;
    }
  };
}

/** A note of at most NOTE_MAX characters. */
const noteOf = (/** @type {unknown} */ s) => String(s ?? "").slice(0, NOTE_MAX);

/** @param {{ db?: Pg | null, minuteMs?: number, tickMs?: number, now?: () => number, holder?: string, log?: (line: string) => void }} [given] */
export function createTimer({
  db = null,
  minuteMs = 60_000,
  tickMs = 1_000,
  now = Date.now,
  holder,
  log = console.log
} = {}) {
  const me = holder ?? `${process.pid}-${randomBytes(4).toString("hex")}`;
  const store = leaseStore(db);
  /** @type {Job[]} */
  let jobs = [],
    /** @type {StartInput["run"] | null} */
    run = null,
    /** @type {ReturnType<typeof setInterval> | null} */
    interval = null,
    generation = 0;
  const last = new Map(); // job -> the last due time this process looked at
  const busy = new Set(); // jobs this process runs now

  async function runOne(/** @type {Job} */ job, /** @type {number} */ due, /** @type {number} */ gen) {
    const key = LEASE_PREFIX + job.name;
    const at = now();
    /** @type {Lease} */
    const doc = { due, holder: me, state: "running", leasedAt: at, until: due + job.everyMinutes * minuteMs };
    let won;
    try {
      won = await store.claim(key, doc, at);
    } catch (e) {
      log(`${LOG} lease not taken: ${job.name} (${codeOf(e) ?? "database"})`);
      return;
    }
    if (!won || gen !== generation) return;
    /** @type {Partial<Lease>} */
    let end;
    try {
      // stop() may have cleared it since the claim: the call then failed with this very message
      if (!run) throw new TypeError("run is not a function");
      const out = await run(job.name);
      const ok = jobResult.safeParse(out);
      end = ok.success
        ? { state: out.ok ? "done" : "failed", ...(out.note !== undefined ? { note: noteOf(out.note) } : {}) }
        : { state: "failed", note: "run answered a wrong shape: expected { ok, note? }" };
    } catch (e) {
      end = { state: "failed", note: noteOf(`run threw: ${messageOf(e)}`) };
    }
    try {
      // the lease of a run that outlived it may be another process's now: finish writes only its own due time
      await store.finish(key, { ...end, finishedAt: now() }, due, me);
    } catch (e) {
      log(`${LOG} end of run not kept: ${job.name} (${codeOf(e) ?? "database"})`);
    }
    if (end.state === "failed") log(`${LOG} ${job.name} failed at due ${new Date(due).toISOString()}`);
  }

  /** One look: each job whose due time came since the last look is claimed and, when won, run. */
  async function tick() {
    if (!run) return;
    const gen = generation;
    const t = now();
    const work = [];
    for (const job of jobs) {
      const due = dueOf(t, job.everyMinutes, minuteMs);
      if (due <= (last.get(job.name) ?? -Infinity)) continue;
      last.set(job.name, due);
      if (busy.has(job.name)) {
        log(`${LOG} ${job.name} still running at due ${new Date(due).toISOString()}: this due time is skipped`);
        continue;
      }
      busy.add(job.name);
      work.push(runOne(job, due, gen).finally(() => busy.delete(job.name)));
    }
    await Promise.all(work);
  }

  async function start(/** @type {StartInput} */ input) {
    const p = scheduledJobs.functions.start.input.safeParse(input);
    if (!p.success) throw new ConnectorError("invalid", "start({ jobs: [{ name, everyMinutes }], run })");
    await stop();
    jobs = p.data.jobs;
    run = input.run;
    const t = now();
    for (const job of jobs) last.set(job.name, dueOf(t, job.everyMinutes, minuteMs));
    if (tickMs > 0) {
      interval = setInterval(() => {
        tick().catch(e => log(`${LOG} tick failed: ${messageOf(e)}`));
      }, tickMs);
      interval.unref?.();
    }
    return { running: jobs.map(j => j.name) };
  }

  async function stop() {
    if (interval) clearInterval(interval);
    interval = null;
    generation += 1;
    jobs = [];
    run = null;
    last.clear();
    return { stopped: true };
  }

  return { start, stop, tick, leaseOf: (/** @type {string} */ name) => store.read(LEASE_PREFIX + name), holder: me };
}
