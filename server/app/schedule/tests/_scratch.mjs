/* A scratch database for the schedule tests: ms_scratch_core_schedule_<pid>_<hex> on the local Postgres of the lane
   (SCHEDULE_TEST_PG, else postgres://atlas@127.0.0.1:54329), made with app_state only, dropped at the end. */

import { randomBytes } from "node:crypto";
import pg from "pg";
import { createDatabase } from "../../db/index.mjs";
import { ensureState } from "../../crm-copy/schema.mjs";

const SERVER = process.env.SCHEDULE_TEST_PG || "postgres://atlas@127.0.0.1:54329";

export async function scratchDatabase() {
  const name = `ms_scratch_core_schedule_${process.pid}_${randomBytes(3).toString("hex")}`;
  const admin = new pg.Client({ connectionString: `${SERVER}/postgres` });
  await admin.connect();
  await admin.query(`create database "${name}"`);
  await admin.end();
  const db = createDatabase({ connectionString: `${SERVER}/${name}`, applicationName: "schedule-test" });
  await ensureState(db);
  return {
    db,
    async drop() {
      await db.close?.();
      const a = new pg.Client({ connectionString: `${SERVER}/postgres` });
      await a.connect();
      await a.query(`drop database if exists "${name}" with (force)`);
      await a.end();
    },
  };
}

export async function putDoc(db, key, value) {
  await db.query(`insert into app_state (key, value, updated_by) values ($1, $2::jsonb, 'test')
    on conflict (key) do update set value = excluded.value, updated_at = now(), updated_by = excluded.updated_by`, [key, JSON.stringify(value)]);
}
export async function getDoc(db, key) {
  const { rows } = await db.query("select value, updated_at::text as at from app_state where key = $1", [key]);
  return rows[0] || null;
}
