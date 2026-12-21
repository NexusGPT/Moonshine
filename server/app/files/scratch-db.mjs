/* The scratch database of the file and logo tests: ms_scratch_core_files_logos_<process id> on the local Postgres
   (the server DATABASE_URL names, server/app/db/test-server.mjs), made at the start and dropped at
   the end. The maintenance database "postgres" is connected only to create and to drop the scratch one, by its exact name.
   The same face as server/app/crm-copy/tests/scratch-db.mjs (name, db, drop, empty), plus `url`. */

import pg from "pg";
import { createDatabase } from "../db/index.mjs";
import { TEST_HOST } from "../db/test-server.mjs";
export { captureConsole } from "../crm-copy/tests/scratch-db.mjs";

const HOST = TEST_HOST;

export async function makeScratch() {
  const name = `ms_scratch_core_files_logos_${process.pid}`;
  if (!/^ms_scratch_core_files_logos_[0-9]+$/.test(name)) throw new Error("bad scratch name");
  const admin = new pg.Client({ connectionString: `postgres://${HOST}/postgres` });
  await admin.connect();
  try {
    await admin.query(`drop database if exists ${name} with (force)`);
    await admin.query(`create database ${name}`);
  } finally {
    await admin.end();
  }
  const url = `postgres://${HOST}/${name}`;
  const db = createDatabase({ connectionString: url, applicationName: "core-files-logos-test" });
  return {
    name,
    db,
    url,
    async drop() {
      await db.close();
      const a = new pg.Client({ connectionString: `postgres://${HOST}/postgres` });
      await a.connect();
      try {
        await a.query(`drop database if exists ${name} with (force)`);
      } finally {
        await a.end();
      }
    },
    /** Empty every table of the copy (the tables stay). */
    async empty() {
      const { rows } = await db.query("select to_regclass('crm_sync_error') as t");
      if (rows[0].t === null) return;
      await db.query(
        "truncate crm_sync_error, crm_sync_run, crm_action, crm_positioning, crm_person, crm_opportunity, crm_contact, crm_company"
      );
    }
  };
}
