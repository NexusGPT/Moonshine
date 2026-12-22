/* The search_job row: one background search, so a restart resumes it (OUTSIDE THE SIGNED DATA MAP,
   data_model_notes a). Every statement here names the job or the need by id; the caller's scope is checked
   before (start-search-job.ts) from the authenticated member id, never from the body. */

import type { Database, Queryable, Rows } from "../../db/database.ts";
import type { SearchJob } from "../../../../src/contracts/types.ts";
import { randomBytes } from "node:crypto";

export const OPEN_STATUSES = ["queued", "running"];

/** A job id: prefix, time in ms (13 digits, so a later id sorts after), random hex. */
export const newJobId = (now: Date) =>
  `sj-${String(now.getTime()).padStart(13, "0")}-${randomBytes(4).toString("hex")}`;

const COLUMNS = "id, need_id, started_by, status, profiles_done, failure_reason, started_at, sample";

/**
 * Find the open job of a need, or create one, in ONE transaction under a per-need lock, so two starts at the same
 * moment cannot both create a job. Out: { job, created }.
 */
export async function openOrCreateJob(
  db: Database,
  { needId, memberId, now, sample }: { needId: string; memberId: string; now: Date; sample: boolean }
): Promise<{ job: SearchJob; created: boolean }> {
  return db.transaction(async (tx: Queryable) => {
    await tx.query("select pg_advisory_xact_lock(hashtext('search_job:' || $1))", [needId]);
    const open: Rows<SearchJob> = await tx.query(
      `select ${COLUMNS} from search_job where need_id = $1 and status = any($2::text[]) order by started_at desc, id desc limit 1`,
      [needId, OPEN_STATUSES]
    );
    if (open.rows[0]) return { job: open.rows[0], created: false };
    const id = newJobId(now);
    const ins: Rows<SearchJob> = await tx.query(
      `insert into search_job (${COLUMNS}) values ($1, $2, $3, 'queued', 0, null, $4, $5) returning ${COLUMNS}`,
      [id, needId, memberId, now.toISOString(), sample]
    );
    return { job: ins.rows[0], created: true };
  });
}

/** Every job left open (a restart resumes them), oldest first. */
export async function listOpenJobs(db: Database) {
  const { rows }: Rows<SearchJob> = await db.query(
    `select ${COLUMNS} from search_job where status = any($1::text[]) order by started_at, id`,
    [OPEN_STATUSES]
  );
  return rows;
}

export async function readJob(db: Database, jobId: string) {
  const { rows }: Rows<SearchJob> = await db.query(`select ${COLUMNS} from search_job where id = $1`, [jobId]);
  return rows[0] ?? null;
}

/** queued -> running (a resumed running job stays running). */
export async function markRunning(db: Database, jobId: string) {
  await db.query("update search_job set status = 'running' where id = $1 and status in ('queued', 'running')", [jobId]);
}

/** profiles_done only grows: a late write of a lower count never moves it back. */
export async function setProfilesDone(db: Database, jobId: string, done: number) {
  await db.query("update search_job set profiles_done = greatest(profiles_done, $2) where id = $1", [jobId, done]);
}

export async function markDone(db: Database, jobId: string, done: number) {
  await db.query(
    "update search_job set status = 'done', profiles_done = greatest(profiles_done, $2), failure_reason = null where id = $1",
    [jobId, done]
  );
}

export async function markFailed(db: Database, jobId: string, reason: string | undefined) {
  const text = String(reason || "the search stopped").slice(0, 500);
  await db.query("update search_job set status = 'failed', failure_reason = $2 where id = $1", [jobId, text]);
}
