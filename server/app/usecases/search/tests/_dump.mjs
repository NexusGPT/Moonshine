/* Hand capture of the five reads on seed state J24 (not a test; its name starts with "_").
   Run: DATABASE_URL=postgres://app@127.0.0.1:54329/app_test node server/app/usecases/search/tests/_dump.mjs <out.json>
   Makes, loads and drops its own scratch database. */
import { writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { join, dirname } from "node:path";
import { randomBytes } from "node:crypto";
import pg from "pg";
import { createDatabase } from "../../../db/index.mjs";
import { loadState } from "../../../seed/index.mjs";
import { searchPalette } from "../search-palette.mjs";
import { readAlerts } from "../read-alerts.mjs";
import { readFeedback } from "../read-feedback.mjs";
import { readFailures } from "../read-failures.mjs";
import { readShortcuts } from "../read-shortcuts.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const admin = new pg.Client({ connectionString: process.env.DATABASE_URL });
const name = `zz_api_search_${process.pid}_${randomBytes(3).toString("hex")}`;
const u = new URL(process.env.DATABASE_URL);
u.pathname = `/${name}`;
await admin.connect();
await admin.query(`create database "${name}"`);
let db;
try {
  const m = spawnSync(process.execPath, [join(HERE, "../../../migrations/run.mjs"), "up"], {
    env: { ...process.env, DATABASE_URL: u.toString() },
    encoding: "utf8"
  });
  if (m.status !== 0) throw new Error(m.stderr);
  db = createDatabase({ connectionString: u.toString() });
  await loadState("J24", { db, now: new Date(), env: { APP_TWIN: "1" } });
  const memberId = "member-lena";
  const out = {
    paletteElia: await searchPalette({ db, memberId, text: "Hollisant", scope: "all" }),
    paletteIdle: await searchPalette({ db, memberId, text: "", scope: "all" }),
    alerts: await readAlerts({ db, memberId }),
    feedback: await readFeedback({ db, memberId }),
    failures: await readFailures({ db, memberId, path: "/needs/hollisant-2025-07" }),
    shortcutsPeople: readShortcuts({ on: "people" })
  };
  writeFileSync(process.argv[2], JSON.stringify(out, null, 2));
} finally {
  if (db) await db.close();
  await admin.query(`drop database if exists "${name}" with (force)`);
  await admin.end();
}
