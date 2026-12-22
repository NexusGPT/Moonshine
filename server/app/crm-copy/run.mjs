/*

   createSyncEngine({ db, execute, env, log, retryWaitMs, sleep, now }) -> { start, stop, tick, runLoop, step, status, idle }
   (`now` and `sleep` are the clock and the wait of the pace and the retries; a test gives a clock that waits no real time.)

   WHAT A RUN DOES
     kinds     first and manual read everything; nightly reads every LIST again and reads a full record only for a line that is new or whose
               update date is newer than its full record's date (lists of CRM cannot be filtered by date, except the candidates').
     order     lists: clients, contacts, needs, consultants, candidates, positionings, actions; then the full records of needs, clients, people;
               then the web domain of each client; then the links of actions to clients; then ANALYZE and the end. A run that ends "done"
               starts the logo lookup of the clients with no logo (logo-find.mjs startLogoFind), in the background: it runs only when the
               LinkdAPI settings are set and live paid calls are on, and it never changes the run's state.
     pace      every call to CRM (a list page or a full record) takes a slot of the run's pace (pace.mjs): at most
               CRM_SYNC_PER_MINUTE calls a minute at the start (default 60), never over CRM_SYNC_MAX_PER_MINUTE (default 120),
               both read when the run's loop starts. A call CRM refuses for pace pauses every call for 60 s, cuts the pace, and is asked
               again: it never counts as a retry and never writes a line of crm_sync_error. After 40 pauses in a row with no accepted call,
               the run ends `stopped` with progress.error "rate-limited" (start resumes it). progress.pace = { perMinute, ceiling,
               pausedUntil, refused } is saved with each step. While a step waits for a slot or a pause, the heartbeat is written at least
               every 30 s, so the tick never takes a run that only waits for a second loop. A stop ends a wait at once.
     guard     every call made is counted in progress.calls = { made, refused, failed } (and progress.callsByDay, per UTC day). When
               CRM_SYNC_MAX_CALLS_PER_RUN calls were made by this loop of the run, or CRM_SYNC_MAX_CALLS_PER_DAY calls by all
               runs that day (no limit when unset), the run ends `stopped` with progress.error "budget". When 10 different calls in a row
               fail with one code that is not not-found (CRM refuses everything: its monthly quota answers 422, code "refused"), the run
               ends `stopped` with that code: the step that met it writes nothing, and the lines and pages an earlier step marked failed
               in that same row of failures lose their error line and are read again (the cursor goes back before the first of them; a
               list goes back to its first page).
               Each of these stops is resumed by start, which clears progress.error.
     repair    the full records due in a run include the lines an EARLIER run left in crm_sync_error with a code that can be retried
               (unavailable, rate-limited, internal); a line read well has those error lines removed.
     steps     one step = one page (up to 4 pages at once) of a list, or one chunk of full records (5 x the parallel setting), or one phase.
               The step writes its lines AND saves where it is (cursor), its counters (progress) and the heartbeat in ONE transaction, so a
               stop or a crash never loses or repeats a step. A run that stopped resumes at its cursor, never at the start.
     one run   at a time: the unique index of crm_sync_run. A second start answers { started: false, reason: "already-running" }.
     removed   a line CRM no longer lists gets removed_at, never deleted, and ONLY when its list was read to the end with no failed page in
               this run and the number of distinct lines read equals CRM's own total; a line that comes back gets removed_at emptied.
     speed     after 500 full records of people the run writes its measured speed and the projected end (progress.speed).
     logs      the object, counts and a code of a fixed list (log.mjs). Never a name, a mail, a phone or a text of CRM.
   Nothing here runs at boot. A server that does not call start or tick never touches CRM or the tables. */

/** @import { Database } from "../db/database.mjs" */
import { randomUUID } from "node:crypto";
import { faultOf } from "../db/database.mjs";
import { ensureCrmCopy, countOf, countsOf } from "./schema.mjs";
import { createCopyCaller, CopyError } from "./call.mjs";
import { makeLog, consoleLog } from "./log.mjs";
import { LISTS, LIST_BY_OBJECT, readPage, mapRows, pagesOf } from "./lists.mjs";
import { readDetails, parallelOf } from "./details.mjs";
import { createPace, paceSettings, PaceHalt, createCallGuard, budgetSettings } from "./pace.mjs";
import { upsertList, updateDetail, SPECS, DETAIL } from "./upsert.mjs";
import {
  DETAIL_OBJECTS,
  OBJECTS,
  RETRYABLE_CODES,
  afterList,
  callsOfOthers,
  dueOf,
  firstCursor,
  firstProgress,
  isCursor,
  isProgress,
  isPartProgress,
  loadRun
} from "./run-state.mjs";
import { pickDomain } from "./domain.mjs";
import { startLogoFind } from "../logos/logo-find.mjs";

export const STALE_HEARTBEAT_SECONDS = 60;
export const NIGHTLY_GAP_HOURS = 20;
const KINDS = ["first", "manual", "nightly"];
const CHUNK_FACTOR = 5;
const LIST_GROUP_MAX = 4;
const SPEED_AFTER = 500;
const DOMAIN_CHUNK = 500;
const DATA_TABLES = ["crm_company", "crm_contact", "crm_opportunity", "crm_person", "crm_positioning", "crm_action"];
/** A wait for a slot or a pause is cut in pieces of at most BEAT_MS; the heartbeat is written when BEAT_MS passed since the last one. */
export const BEAT_MS = 15000;

class Superseded extends Error {}

/** @import { Rows } from "../db/database.mjs" */
/** @import { Queryable, SyncRunRow } from "./schema.mjs" */
/** @import { Cursor, DetailCursor, DomainCursor, ErrorLine, ListCursor, LoopEnd, Progress, Run, RunCtx, StepEnd } from "./run-state.mjs" */

/** @param {{ db: import("./schema.mjs").Database, execute?: import("./call.mjs").Execute | null, env?: Partial<NodeJS.ProcessEnv>, log?: import("./log.mjs").Sink, retryWaitMs?: number | ((attempt: number) => number), sleep?: (ms: number) => Promise<unknown>, now?: () => number }} deps */
export function createSyncEngine({
  db,
  execute,
  env = process.env,
  log: sink = consoleLog,
  retryWaitMs,
  sleep = ms => new Promise(r => setTimeout(r, ms)),
  now = Date.now
}) {
  const lg = makeLog(sink);
  /** @type {(attempt: number) => number} */
  const wait =
    typeof retryWaitMs === "function" ? retryWaitMs : a => (typeof retryWaitMs === "number" ? retryWaitMs : 1000 * a);
  /** @type {Map<string, { stop: boolean, done: Promise<void>, ctx: RunCtx }>} */
  const active = new Map(); /* run id -> { stop, done, ctx } for a loop of THIS process */
  /** @type {Map<string, RunCtx>} */
  const ctxs = new Map(); /* run id -> { pace, caller, ... } of the loop of THIS process */
  const parallel = () => parallelOf(env);

  /* ---------------- the pace of a run ---------------- */
  /** The pace, the caller and the wait of one loop of a run. The settings are read here, when the loop starts. @param {string} id */
  function makeCtx(id) {
    let wake = () => {};
    /** @type {Promise<void>} */
    const stopSignal = new Promise(r => {
      wake = r;
    });
    /** The wait of the pace: pieces of at most BEAT_MS, the heartbeat between them, cut short by a stop. @type {(ms: number) => Promise<void>} */
    const pacedSleep = async ms => {
      let left = ms;
      while (left > 0) {
        if (ctx.stopped) throw new PaceHalt("stop");
        const d = Math.min(left, BEAT_MS);
        await Promise.race([sleep(d), stopSignal]);
        left -= d;
        await beat(ctx);
      }
    };
    /** @type {RunCtx} */
    const ctx = {
      id,
      stopped: false,
      lastBeat: now(),
      signalStop: () => {
        ctx.stopped = true;
        ctx.pace.halt("stop");
        wake();
      },
      pace: createPace({
        ...paceSettings(env),
        now,
        sleep: pacedSleep,
        log: (code, counts) => lg("pace", code, counts)
      }),
      guard: null,
      caller: null,
      streakRows: [] /* the error lines written while failures are in a row: { row, streakId } */
    };
    return ctx;
  }

  /** The caller of a loop, made with its guard at its first step from what the run saved (its calls so far).
      @param {RunCtx} ctx @param {unknown} progress */
  function ready(ctx, progress) {
    if (ctx.caller) return ctx.caller;
    const saved = isPartProgress(progress) ? progress : {};
    ctx.guard = createCallGuard({
      ...budgetSettings(env),
      now,
      dayBase: day => callsOfOthers(db, ctx.id, day),
      start: { calls: saved.calls, byDay: saved.callsByDay }
    });
    ctx.caller = createCopyCaller({ execute, log: sink, pace: ctx.pace, guard: ctx.guard });
    return ctx.caller;
  }

  /** Writes the heartbeat when BEAT_MS passed since the last one. A run no longer running halts the pace (the step is dropped). @param {RunCtx} ctx */
  async function beat(ctx) {
    if (ctx.stopped) throw new PaceHalt("stop");
    if (now() - ctx.lastBeat < BEAT_MS) return;
    ctx.lastBeat = now();
    let r;
    try {
      r = await db.query("update crm_sync_run set heartbeat_at = now() where id = $1 and state = 'running'", [ctx.id]);
    } catch {
      lg("run", "heartbeat-failed");
      return;
    } /* the step's own save says whether the database is down */
    if (r.rowCount === 0) {
      ctx.pace.halt("superseded");
      throw new PaceHalt("superseded");
    }
  }

  /** @param {string} id */
  const ctxOf = id => {
    let c = ctxs.get(id);
    if (!c) {
      c = makeCtx(id);
      ctxs.set(id, c);
    }
    return c;
  };

  /* ---------------- reading the run ---------------- */
  /** Saves where the run is, in the step's transaction. A run that is no longer running supersedes the step: it is rolled back.
      @param {Queryable} tx @param {string} id @param {Cursor} cursor @param {Progress} progress */
  async function save(tx, id, cursor, progress) {
    const c = ctxs.get(id);
    if (c) {
      progress.pace = c.pace.state();
      c.lastBeat = now();
      if (c.guard) {
        const g = c.guard.state();
        progress.calls = g.calls;
        progress.callsByDay = g.byDay;
      }
    }
    const r = await tx.query(
      "update crm_sync_run set cursor = $2::jsonb, progress = $3::jsonb, heartbeat_at = now() where id = $1 and state = 'running'",
      [id, JSON.stringify(cursor), JSON.stringify(progress)]
    );
    if (r.rowCount === 0) throw new Superseded();
  }

  /** @param {Queryable} tx @param {string} id @param {ErrorLine[]} errors */
  async function recordErrors(tx, id, errors) {
    if (!errors.length) return;
    const c = ctxs.get(id),
      st = c?.guard?.streak();
    if (c && st) for (const e of errors) if (e.code === st.code) c.streakRows.push({ row: e, streakId: st.id });
    await tx.query(
      `insert into crm_sync_error (run_id, object, crm_id, code) select $1, x.object, x.crm_id, x.code from jsonb_to_recordset($2::jsonb) as x(object text, crm_id text, code text)
       on conflict (run_id, object, crm_id) do update set code = excluded.code, at = now()`,
      [id, JSON.stringify(errors)]
    );
  }

  /** @param {string} what @returns {import("./lists.mjs").RetryOptions} */
  const retryOptions = what => ({ wait, sleep, onRetry: attempt => lg(what, "retry", { attempt }) });
  /** @param {Run} run */
  const callerOf = run => ready(ctxOf(run.id), run.progress);

  /* ---------------- phase: lists ---------------- */
  /** @param {Run} run @param {ListCursor} cursor @param {Progress} progress */
  async function stepList(run, cursor, progress) {
    const def = LIST_BY_OBJECT[cursor.object];
    const p = progress.objects[def.object];
    const group = [];
    if (cursor.pages === null) group.push(cursor.page);
    else
      for (
        let n = cursor.page;
        n <= Math.min(cursor.pages, cursor.page + Math.min(parallel(), LIST_GROUP_MAX) - 1);
        n++
      )
        group.push(n);
    const results = await Promise.all(
      group.map(async n => {
        try {
          return { n, ...(await readPage(callerOf(run), def, n, retryOptions(def.action))) };
        } catch (e) {
          if (e instanceof PaceHalt) throw e;
          return { n, code: e instanceof CopyError ? e.code : "internal" };
        }
      })
    );
    /** @type {ErrorLine[]} */
    const errors = [];
    /** @type {import("./upsert.mjs").CopyRow[]} */
    const rows = [];
    let total = cursor.total,
      rowsPerPage = cursor.rowsPerPage,
      pages = cursor.pages,
      ok = cursor.ok;
    for (const r of results) {
      if (r.code !== undefined) {
        ok = false;
        p.pagesFailed += 1;
        errors.push({ object: `list:${def.object}`, crm_id: `page:${r.n}`, code: r.code });
        lg(def.object, "page-failed", { page: r.n });
        continue;
      }
      total = r.total;
      p.total = r.total;
      p.read += r.rows.length;
      if (rowsPerPage === null) rowsPerPage = r.rows.length;
      const mapped = mapRows(def, r.rows);
      rows.push(...mapped.ok);
      for (const id of mapped.refused) errors.push({ object: def.object, crm_id: id, code: "row-refused" });
      p.failed += mapped.refused.length;
    }
    if (pages === null)
      pages =
        total === null ? 0 : pagesOf(total, rowsPerPage ?? 0); /* page 1 failed: no page count, the list is not read */
    const next = Math.max(...group) + 1;
    const listDone = next > pages || pages === 0;
    const spec = SPECS[def.spec];
    let removed = 0;
    await db.transaction(async tx => {
      p.written += await upsertList(tx, spec, rows);
      await recordErrors(tx, run.id, errors);
      if (listDone) {
        if (!ok) lg(def.object, "list-incomplete", { total: total ?? 0 });
        else removed = await markRemoved(tx, def, run, total);
      }
      const nextCursor = listDone ? afterList(def.object) : { ...cursor, page: next, pages, rowsPerPage, total, ok };
      await save(tx, run.id, nextCursor, progress);
    });
    if (listDone) lg(def.object, "list-read", { total: total ?? 0, read: p.read, written: p.written, removed });
    return false;
  }

  /** Marks removed the lines this run did not see, when the list was read to its end. Returns how many.
      @param {Queryable} tx @param {import("./lists.mjs").ListDef} def @param {Run} run @param {number | null} total */
  async function markRemoved(tx, def, run, total) {
    const kindIs = def.kind ? "kind = $2 and " : "";
    const args = def.kind ? [run.id, def.kind] : [run.id];
    const thisRun = "(select started_at from crm_sync_run where id = $1)";
    const lines = `select count(*) as n from ${def.table} where`;
    const seen = await countOf(tx, `${lines} ${kindIs}synced_at >= ${thisRun}`, args);
    const heldSql = `${lines} ${def.kind ? "kind = $1 and " : ""}removed_at is null`;
    const held = await countOf(tx, heldSql, def.kind ? [def.kind] : []);
    if (total === 0 && held > 0) {
      lg(def.object, "list-empty", { held });
      return 0;
    }
    if (seen !== total) {
      lg(def.object, "list-count-differs", { total, seen });
      return 0;
    }
    const r = await tx.query(
      `update ${def.table} set removed_at = now() where ${kindIs}removed_at is null and synced_at < ${thisRun}`,
      args
    );
    return r.rowCount;
  }

  /* ---------------- phase: full records ---------------- */
  /** @param {Run} run @param {DetailCursor} cursor @param {Progress} progress */
  async function stepDetail(run, cursor, progress) {
    const object = cursor.object,
      spec = DETAIL[object],
      d = progress.details[object];
    const kind = run.kind;
    const t0 = now();
    const dueNow = dueOf(kind, object, spec.key, run.id);
    if (!cursor.entered) {
      d.due = await countOf(db, `select count(*) as n from ${spec.table} where ${dueNow.where}`, dueNow.args);
      cursor = { ...cursor, entered: true };
    }
    const size = parallel() * CHUNK_FACTOR;
    /** @type {Rows<{ k: string }>} */
    const { rows: due } = await db.query(
      `select ${spec.key} as k from ${spec.table} where ${dueNow.where} and ${spec.key} > $${dueNow.args.length + 1} order by ${spec.key} limit ${size}`,
      [...dueNow.args, cursor.after]
    );
    if (!due.length) {
      const i = DETAIL_OBJECTS.indexOf(object);
      /** @type {Cursor} */
      const nextCursor =
        i + 1 < DETAIL_OBJECTS.length
          ? { phase: "detail", object: DETAIL_OBJECTS[i + 1], after: "", entered: false }
          : { phase: "domain", after: "" };
      lg(object, "details-read", { due: d.due, read: d.read, failed: d.failed });
      await db.transaction(tx => save(tx, run.id, nextCursor, progress));
      return false;
    }
    const keys = due.map(r => r.k);
    const { ok, failed } = await readDetails(callerOf(run), object, keys, {
      parallel: parallel(),
      wait,
      sleep,
      onRetry: (attempt, n) => lg(object, "retry", { attempt, lines: n })
    });
    for (let i = 0; i < failed.length; i++) lg(object, "detail-failed", {});
    d.read += ok.length;
    d.failed += failed.length;
    d.workMs += now() - t0;
    const failedKeys = new Set(failed.map(f => f.key));
    const readKeys = keys.filter(k => !failedKeys.has(k));
    if (object === "person" && !progress.speed && d.read >= SPEED_AFTER) {
      const perMinute = Math.max(1, Math.round(d.read / (Math.max(d.workMs, 1) / 60000)));
      progress.speed = {
        atPeople: d.read,
        peoplePerMinute: perMinute,
        minutesLeft: Math.max(0, Math.ceil((d.due - d.read) / perMinute)),
        at: new Date(now()).toISOString()
      };
      lg("person", "speed", { atPeople: d.read, perMinute, minutesLeft: progress.speed.minutesLeft });
    }
    await db.transaction(async tx => {
      await updateDetail(tx, spec, ok);
      if (readKeys.length) {
        await tx.query(
          "delete from crm_sync_error where object = $1 and run_id <> $2 and code = any($3::text[]) and crm_id = any($4::text[])",
          [object, run.id, RETRYABLE_CODES, readKeys]
        );
      }
      await recordErrors(
        tx,
        run.id,
        failed.map(f => ({ object, crm_id: f.key, code: f.code }))
      );
      await save(tx, run.id, { ...cursor, after: keys[keys.length - 1] }, progress);
    });
    return false;
  }

  /* ---------------- phase: web domains, links ---------------- */
  /** @param {Run} run @param {DomainCursor} cursor @param {Progress} progress */
  async function stepDomain(run, cursor, progress) {
    /** @type {Rows<Pick<import("./schema.mjs").CompanyRow, "crmId" | "website">>} */
    const { rows: cos } = await db.query(
      `select crm_id, website from crm_company where removed_at is null and crm_id > $1 order by crm_id limit ${DOMAIN_CHUNK}`,
      [cursor.after]
    );
    if (!cos.length) {
      lg("company", "domains-set", { read: progress.domains.read, set: progress.domains.set });
      await db.transaction(tx => save(tx, run.id, { phase: "link" }, progress));
      return false;
    }
    const ids = cos.map(c => c.crmId);
    /** @type {Rows<{ companyId: string, email: string }>} */
    const { rows: mails } = await db.query(
      "select company_id, email from crm_contact where removed_at is null and company_id = any($1::text[]) and email is not null",
      [ids]
    );
    /** @type {Map<string, string[]>} */
    const byCompany = new Map();
    for (const m of mails) {
      const l = byCompany.get(m.companyId) ?? [];
      l.push(m.email);
      byCompany.set(m.companyId, l);
    }
    const set = cos.map(c => {
      const r = pickDomain({ website: c.website, emails: byCompany.get(c.crmId) ?? [] });
      return { crm_id: c.crmId, domain: r.domain, source: r.source };
    });
    progress.domains.read += cos.length;
    progress.domains.set += set.filter(s => s.domain).length;
    await db.transaction(async tx => {
      await tx.query(
        `update crm_company c set domain = x.domain, domain_source = x.source from jsonb_to_recordset($1::jsonb) as x(crm_id text, domain text, source text)
        where c.crm_id = x.crm_id and (c.domain is distinct from x.domain or c.domain_source is distinct from x.source)`,
        [JSON.stringify(set)]
      );
      await save(tx, run.id, { phase: "domain", after: cos[cos.length - 1].crmId }, progress);
    });
    return false;
  }

  /** @param {Run} run @param {Progress} progress */
  async function stepLink(run, progress) {
    await db.transaction(async tx => {
      await tx.query(
        "update crm_action a set company_id = c.company_id from crm_contact c where a.about_kind = 'contact' and a.about_id = c.crm_id and a.company_id is null and c.company_id is not null"
      );
      await tx.query(
        "update crm_action a set company_id = o.company_id from crm_opportunity o where a.about_kind = 'opportunity' and a.about_id = o.crm_id and a.company_id is null and o.company_id is not null"
      );
      await save(tx, run.id, { phase: "end" }, progress);
    });
    return false;
  }

  /* ---------------- end ---------------- */
  /** @param {Run} run @param {Progress} progress */
  async function stepEnd(run, progress) {
    for (const t of DATA_TABLES) await db.query(`analyze ${t}`);
    const read = OBJECTS.reduce((n, o) => n + progress.objects[o].read, 0);
    const failedPages = OBJECTS.reduce((n, o) => n + progress.objects[o].pagesFailed, 0);
    if (read === 0 && failedPages > 0) {
      const st = ctxs
        .get(run.id)
        ?.guard?.streak(); /* nothing read and the last calls all failed with one code: CRM refuses everything */
      if (st) throw new PaceHalt("refused-all", st.code);
      await finish(run.id, "failed", "unavailable", progress);
      return "failed";
    }
    await finish(run.id, "done", null, progress);
    startLogoFind(
      db
    ); /* the logos of the clients that have none (logo-find.mjs): in the background, only when switched on; never fails the run */
    return "done";
  }

  /** @param {string} id @param {Run["state"]} state @param {string | null} [code] @param {Progress | null} [progress] */
  async function finish(id, state, code = null, progress = null) {
    const c = ctxs.get(id);
    if (progress && c) progress.pace = c.pace.state();
    const r = await db.query(
      `update crm_sync_run set state = $2, ended_at = now(), heartbeat_at = now()${progress ? ", progress = $3::jsonb" : ""} where id = $1 and state = 'running'`,
      progress ? [id, state, JSON.stringify(code ? { ...progress, error: code } : progress)] : [id, state]
    );
    if (r.rowCount) {
      const counts = progress ? Object.fromEntries(OBJECTS.map(o => [o, progress.objects[o].read])) : {};
      lg("run", state === "done" ? "run-done" : state === "stopped" ? "run-stopped" : "run-failed", counts);
    }
  }

  /**
   * Ends a run whose calls were halted: `stopped`, progress.error = `code` (none for a stop), the pace and the calls saved; the
   * saved cursor is kept (the step that was cut writes nothing), so start resumes it. For a refusal of everything ("refused-all"),
   * the error lines written during that same row of failures are removed, their counts taken back, and the cursor of the full
   * records goes back before the first of their lines, so that they are read again.
   * @param {string} id @param {string} reason @param {string | null} code
   */
  async function finishHalted(id, reason, code) {
    const c = ctxs.get(id);
    let ended = false;
    await db.transaction(async tx => {
      /** @type {Rows<Pick<Run, "progress" | "cursor">>} */
      const {
        rows: [run]
      } = await tx.query("select progress, cursor from crm_sync_run where id = $1 and state = 'running' for update", [
        id
      ]);
      if (!run) return;
      const progress = isPartProgress(run.progress) ? run.progress : {};
      let cursor = isCursor(run.cursor) ? run.cursor : null;
      if (reason === "refused-all" && c) cursor = await undoRow(tx, id, c, progress, cursor);
      if (code) progress.error = code;
      if (c) {
        progress.pace = c.pace.state();
        if (c.guard) {
          const g = c.guard.state();
          progress.calls = g.calls;
          progress.callsByDay = g.byDay;
        }
      }
      await tx.query(
        "update crm_sync_run set state = 'stopped', ended_at = now(), heartbeat_at = now(), progress = $2::jsonb, cursor = $3::jsonb where id = $1",
        [id, JSON.stringify(progress), JSON.stringify(cursor ?? run.cursor)]
      );
      ended = true;
    });
    if (ended) {
      if (code) lg("run", reason === "cap" ? "rate-limited" : reason);
      lg("run", "run-stopped");
    }
  }

  /** Takes back the failed lines and pages of the last row of failures (see finishHalted). Returns the cursor to save.
      @param {Queryable} tx @param {string} id @param {RunCtx} c @param {Partial<Progress>} progress @param {Cursor | null} cursor @returns {Promise<Cursor | null>} */
  async function undoRow(tx, id, c, progress, cursor) {
    const st = c.guard?.streak();
    const rows = st ? c.streakRows.filter(x => x.streakId === st.id).map(x => x.row) : [];
    if (!rows.length) return cursor;
    await tx.query(
      `delete from crm_sync_error e using jsonb_to_recordset($2::jsonb) as x(object text, crm_id text, code text)
      where e.run_id = $1 and e.object = x.object and e.crm_id = x.crm_id and e.code = x.code`,
      [id, JSON.stringify(rows)]
    );
    /* Every call since the first of these failures failed: nothing read well after it is lost by going back to it. */
    /** @type {number | null} */
    let firstList = null;
    /** @type {{ at: number, object: import("./details.mjs").DetailObject, key: string } | null} */
    let first = null;
    for (const r of rows) {
      if (r.object.startsWith("list:")) {
        const object = r.object.slice(5),
          p = progress.objects?.[object];
        if (p) p.pagesFailed = Math.max(0, p.pagesFailed - 1);
        const at = LISTS.findIndex(l => l.object === object);
        if (at >= 0 && (firstList === null || at < firstList)) firstList = at;
        continue;
      }
      const d = progress.details?.[r.object];
      if (d) d.failed = Math.max(0, d.failed - 1);
      const at = DETAIL_OBJECTS.findIndex(o => o === r.object);
      if (at >= 0 && (!first || at < first.at || (at === first.at && r.crm_id < first.key)))
        first = { at, object: DETAIL_OBJECTS[at], key: r.crm_id };
    }
    if (firstList !== null) {
      /* the list is read again from its first page, and its counts with it */
      const object = LISTS[firstList].object,
        p = progress.objects?.[object];
      if (p) Object.assign(p, { total: null, read: 0, written: 0, failed: 0 });
      lg(object, "rewound", { pages: rows.length });
      return { phase: "list", object, page: 1, pages: null, rowsPerPage: null, total: null, ok: true };
    }
    if (!first || !cursor || cursor.phase !== "detail") return cursor;
    const now_ = DETAIL_OBJECTS.indexOf(cursor.object);
    if (first.at > now_ || (first.at === now_ && first.key > cursor.after)) return cursor;
    const spec = DETAIL[first.object];
    /** @type {Rows<{ k: string | null }>} */
    const {
      rows: [b]
    } = await tx.query(`select max(${spec.key}) as k from ${spec.table} where ${spec.key} < $1`, [first.key]);
    lg(first.object, "rewound", { lines: rows.length });
    return { phase: "detail", object: first.object, after: b?.k ?? "", entered: true };
  }

  /* ---------------- one step ---------------- */
  /** Does the next step of a run. Answers { ended, state }. @param {string} id @returns {Promise<StepEnd>} */
  async function step(id) {
    const run = await loadRun(db, id);
    if (!run) throw new Error("no such run");
    if (run.state !== "running") return { ended: true, state: run.state };
    const cursor = isCursor(run.cursor) ? run.cursor : firstCursor();
    const progress = isProgress(run.progress) ? run.progress : firstProgress();
    switch (cursor.phase) {
      case "list":
        await stepList(run, cursor, progress);
        break;
      case "detail":
        await stepDetail(run, cursor, progress);
        break;
      case "domain":
        await stepDomain(run, cursor, progress);
        break;
      case "link":
        await stepLink(run, progress);
        break;
      default:
        return { ended: true, state: await stepEnd(run, progress) };
    }
    return { ended: false, state: "running" };
  }

  /* ---------------- the loop ---------------- */
  /** Calls the next step until the run ends, is stopped, or `maxSteps` steps are done (a test's way to leave a run half-way).
      @param {string} id @param {{ maxSteps?: number }} [options] @returns {Promise<LoopEnd>} */
  async function runLoop(id, { maxSteps = Infinity } = {}) {
    const running = active.get(id);
    if (running) return running.done.then(() => ({ ended: false, state: "running", steps: 0 }));
    let loopDone = () => {};
    /** @type {Promise<void>} */
    const done = new Promise(res => {
      loopDone = res;
    });
    const rec = { stop: false, done, ctx: makeCtx(id) };
    ctxs.set(id, rec.ctx);
    active.set(id, rec);
    let steps = 0;
    try {
      for (;;) {
        if (rec.stop) {
          await finish(id, "stopped");
          return { ended: true, state: "stopped", steps };
        }
        if (steps >= maxSteps) return { ended: false, state: "running", steps };
        let r;
        try {
          r = await step(id);
        } catch (e) {
          if (e instanceof Superseded) return { ended: true, state: "stopped", steps };
          if (e instanceof PaceHalt) {
            const h = rec.ctx.pace.haltInfo() ?? { reason: e.reason, code: e.code };
            if (h.reason === "superseded") return { ended: true, state: "stopped", steps };
            await finishHalted(id, h.reason, h.code);
            return h.code
              ? { ended: true, state: "stopped", steps, error: h.code }
              : { ended: true, state: "stopped", steps };
          }
          const { name, code } = faultOf(e);
          const down = name === "DatabaseError" && (code === "unavailable" || code === "not-configured");
          lg("run", "step-failed", {});
          if (down)
            return {
              ended: false,
              state: "running",
              steps,
              error: "unavailable"
            }; /* the heartbeat goes old: tick resumes it */
          await finish(id, "failed", "internal", null).catch(() => {});
          return { ended: true, state: "failed", steps };
        }
        steps++;
        if (r.ended) return { ended: true, state: r.state, steps };
      }
    } finally {
      active.delete(id);
      if (ctxs.get(id) === rec.ctx) ctxs.delete(id);
      loopDone();
    }
  }

  /** @type {Promise<LoopEnd | void>} */
  let lastLaunch = Promise.resolve();
  /** @param {string} id */
  const launch = id => runLoop(id).catch(() => {});

  /* ---------------- start, stop, tick, status ---------------- */
  /** @param {{ kind?: string, by?: string | null, autorun?: boolean }} [options]
      @returns {Promise<{ started: true, id: string } | { started: false, reason: string }>} */
  async function start({ kind = "manual", by = null, autorun = true } = {}) {
    if (!KINDS.includes(kind)) return { started: false, reason: "invalid" };
    if (typeof execute !== "function") return { started: false, reason: "not-wired" };
    await ensureCrmCopy(db);
    /** @type {string | null} */
    let id = null;
    try {
      /** @type {Rows<{ id: string }>} */
      const {
        rows: [live]
      } = await db.query("select id from crm_sync_run where state = 'running' limit 1");
      if (live) return { started: false, reason: "already-running" };
      /** @type {Rows<Pick<Run, "id" | "state">>} */
      const {
        rows: [last]
      } = await db.query("select id, state from crm_sync_run order by started_at desc limit 1");
      if (last && last.state === "stopped") {
        const r = await db.query(
          "update crm_sync_run set state = 'running', ended_at = null, heartbeat_at = now(), progress = progress - 'error' where id = $1 and state = 'stopped'",
          [last.id]
        );
        if (r.rowCount) {
          id = last.id;
          lg("run", "run-resumed");
        }
      }
      if (!id) {
        id = randomUUID();
        await db.query(
          "insert into crm_sync_run (id, kind, started_by, state, cursor, progress) values ($1, $2, $3, 'running', $4::jsonb, $5::jsonb)",
          [id, kind, by, JSON.stringify(firstCursor()), JSON.stringify(firstProgress())]
        );
        lg("run", "run-started");
      }
    } catch (e) {
      if (faultOf(e).pgCode === "23505") return { started: false, reason: "already-running" };
      throw e;
    }
    if (autorun) lastLaunch = launch(id);
    return { started: true, id };
  }

  async function stop() {
    await ensureCrmCopy(db);
    /** @type {Rows<{ id: string }>} */
    const {
      rows: [run]
    } = await db.query("select id from crm_sync_run where state = 'running' limit 1");
    if (!run) return { stopped: false, reason: "not-running" };
    const rec = active.get(run.id);
    if (rec) {
      rec.stop = true;
      rec.ctx.signalStop();
      await rec.done;
    } else await finish(run.id, "stopped");
    return { stopped: true };
  }

  /** @param {{ nightly?: boolean, autorun?: boolean }} [options] */
  async function tick({ nightly = false, autorun = true } = {}) {
    if (typeof execute !== "function") return { resumed: null, started: null };
    await ensureCrmCopy(db);
    /** @type {Rows<{ id: string, stale: boolean }>} */
    const {
      rows: [run]
    } = await db.query(
      `select id, heartbeat_at < now() - make_interval(secs => ${STALE_HEARTBEAT_SECONDS}) as stale from crm_sync_run where state = 'running' limit 1`
    );
    if (run) {
      if (!run.stale || active.has(run.id)) return { resumed: null, started: null };
      await db.query("update crm_sync_run set heartbeat_at = now() where id = $1 and state = 'running'", [run.id]);
      lg("run", "stalled");
      lg("run", "run-resumed");
      if (autorun) lastLaunch = launch(run.id);
      return { resumed: run.id, started: null };
    }
    if (nightly) {
      const {
        rows: [recent]
      } = await db.query(
        `select 1 as x from crm_sync_run where started_at > now() - make_interval(hours => ${NIGHTLY_GAP_HOURS}) limit 1`
      );
      if (!recent) {
        const s = await start({ kind: "nightly", by: "tick", autorun });
        return { resumed: null, started: s.started ? s.id : null };
      }
    }
    return { resumed: null, started: null };
  }

  /** The run now, the last run that ended, and the lines of the copy not marked removed, per object. */
  async function status() {
    const cols = "id, kind, state, started_at, ended_at, heartbeat_at, progress";
    /** @type {Promise<Rows<SyncRunRow>>} */
    const running = db.query(`select ${cols} from crm_sync_run where state = 'running' limit 1`);
    /** @type {Promise<Rows<SyncRunRow>>} */
    const before = db.query(
      `select ${cols} from crm_sync_run where state <> 'running' order by ended_at desc nulls last limit 1`
    );
    const [
      {
        rows: [run]
      },
      {
        rows: [last]
      },
      counts
    ] = await Promise.all([
      running,
      before,
      countsOf(
        db,
        OBJECTS,
        `select 'company' as object, count(*) as n from crm_company where removed_at is null
        union all select 'contact', count(*) from crm_contact where removed_at is null
        union all select 'opportunity', count(*) from crm_opportunity where removed_at is null
        union all select kind, count(*) from crm_person where removed_at is null group by kind
        union all select 'positioning', count(*) from crm_positioning where removed_at is null
        union all select 'action', count(*) from crm_action where removed_at is null`
      )
    ]);
    return { run: run ?? null, last: last ?? null, counts };
  }

  /** Resolves when the loop launched by the last start or tick has ended (for a test or a clean shutdown). */
  const idle = () => lastLaunch;

  return { start, stop, tick, runLoop, step, status, idle };
}
