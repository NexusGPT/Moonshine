/* A scratch database for the schedule tests: ms_scratch_core_schedule_<pid>_<hex> on the local Postgres of the lane
   (SCHEDULE_TEST_PG, else the server of DATABASE_URL as the public checks set it, else postgres://atlas@127.0.0.1:54329), made with the app's tables (its migrations, as the server's start
   applies them: the sequences job reads members, their accounts and the rules of contact) and app_state, dropped at the end. It carries the
   mark of journeys/lib/scratch-db.mjs, so a stopped test process drops it and the next start drops what a killed one left. */

import { createDatabase } from "../../db/index.mjs";
import { ensureState } from "../../crm-copy/schema.mjs";
import { up } from "../../migrations/runner.mjs";
import { testScratchDb } from "../../../../journeys/lib/scratch-db.mjs";

const SERVER = process.env.SCHEDULE_TEST_PG || (process.env.DATABASE_URL ? process.env.DATABASE_URL.replace(/\/[^/]*$/, "") : "postgres://atlas@127.0.0.1:54329");

export async function scratchDatabase() {
  const scratch = await testScratchDb({ adminUrl: `${SERVER}/postgres`, prefix: "ms_scratch_core_schedule_" });
  const db = createDatabase({ connectionString: scratch.url, applicationName: "schedule-test" });
  const drop = async () => {
    try {
      await db.close?.();
    } finally {
      await scratch.drop();
    }
  };
  try {
    await up({ connectionString: scratch.url });
    await ensureState(db);
  } catch (e) {
    await drop();
    throw e;
  }
  return { db, drop };
}

export async function putDoc(db, key, value) {
  await db.query(`insert into app_state (key, value, updated_by) values ($1, $2::jsonb, 'test')
    on conflict (key) do update set value = excluded.value, updated_at = now(), updated_by = excluded.updated_by`, [key, JSON.stringify(value)]);
}
export async function getDoc(db, key) {
  const { rows } = await db.query("select value, updated_at::text as at from app_state where key = $1", [key]);
  return rows[0] || null;
}
