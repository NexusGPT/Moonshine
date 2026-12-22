/* The database layer (server/app/db) against a REAL Postgres: the test database named by
   DATABASE_URL (local: postgres://app@127.0.0.1:54329/app_test). No URL = red, never a
   skip (docs/TEST-PLAN.md, `pnpm test` row).

   Writes only inside its own schema `zz_db_lane_probe`, dropped at the end; the app's
   tables belong to lane migrations and are never touched here. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { fileURLToPath } from "node:url";
import { createDatabase, DatabaseError, readDatabaseHealth, withRequestScope, statementCount } from "../index.mjs";

const URL_ = process.env.DATABASE_URL;
const SCHEMA = "zz_db_lane_probe";
const INDEX = fileURLToPath(new URL("../index.mjs", import.meta.url));
let db;

before(async () => {
  assert.ok(URL_, "DATABASE_URL is not set: these checks need the test database (no URL = red)");
  db = createDatabase({ connectionString: URL_ });
  await db.query(`drop schema if exists ${SCHEMA} cascade`);
  await db.query(`create schema ${SCHEMA}`);
});
after(async () => {
  if (!db) return;
  await db.query(`drop schema if exists ${SCHEMA} cascade`);
  await db.close();
});

test("values arrive in the contract's forms: day, moment with Z, count as a number, columns in camelCase", async () => {
  const { rows } = await db.query(
    `select date '2026-12-03' as start_day,
            timestamptz '2026-12-03 09:12:00+01' as sent_at,
            timestamp '2026-12-03 08:12:00' as plain_at,
            count(*) as row_count,
            9007199254740993::bigint as huge,
            12.50::numeric as amount,
            '{"inner_key": 1}'::jsonb as payload_json`
  );
  assert.deepEqual(rows[0], {
    startDay: "2026-12-03",
    sentAt: "2026-12-03T08:12:00.000Z",
    plainAt: "2026-12-03T08:12:00.000Z",
    rowCount: 1,
    huge: "9007199254740993",
    amount: "12.50",
    payloadJson: { inner_key: 1 }
  });
});

test("a day stays the same day whatever the server's time zone", async () => {
  const { rows } = await db.query("select date '2026-01-01' as d");
  assert.equal(rows[0].d, "2026-01-01");
});

test("parameters travel as parameters ($1), not as text pasted into the statement", async () => {
  const tricky = "O'Brien; drop table x; --";
  const { rows } = await db.query("select $1::text as v", [tricky]);
  assert.equal(rows[0].v, tricky);
});

test("statements are counted per request scope", async () => {
  const counts = await Promise.all(
    [1, 3].map(n =>
      withRequestScope(`t${n}`, async () => {
        for (let i = 0; i < n; i++) await db.query("select 1");
        return statementCount();
      })
    )
  );
  assert.deepEqual(counts, [1, 3]);
});

test("health runs exactly one statement and returns the database clock", async () => {
  const [health, count] = await withRequestScope("h", async () => [await readDatabaseHealth(db), statementCount()]);
  assert.equal(count, 1);
  assert.equal(health.state, "up");
  assert.match(health.now, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/);
  assert.ok(Math.abs(Date.parse(health.now) - Date.now()) < 60_000, "database clock within a minute of this machine's");
});

test("a bad statement throws `internal` carrying Postgres's real message", async () => {
  await assert.rejects(db.query("select * from zz_no_such_table"), e => {
    assert.ok(e instanceof DatabaseError);
    assert.equal(e.code, "internal");
    assert.equal(e.pgCode, "42P01");
    assert.match(e.message, /zz_no_such_table/);
    return true;
  });
});

test("a transaction commits together or rolls back together", async () => {
  await db.query(`create table ${SCHEMA}.tx (id text primary key)`);
  await db.transaction(async tx => {
    await tx.query(`insert into ${SCHEMA}.tx values ($1)`, ["a"]);
  });
  await assert.rejects(
    db.transaction(async tx => {
      await tx.query(`insert into ${SCHEMA}.tx values ($1)`, ["b"]);
      await tx.query(`insert into ${SCHEMA}.tx values ($1)`, ["a"]); // duplicate key
    })
  );
  const { rows } = await db.query(`select id from ${SCHEMA}.tx order by id`);
  assert.deepEqual(rows, [{ id: "a" }]);
});

test("an unreachable database fails fast with `unavailable`; no configuration fails with `not-configured`", async () => {
  const dead = createDatabase({ connectionString: "postgres://app@127.0.0.1:1/app_test" });
  const started = Date.now();
  await assert.rejects(dead.query("select 1"), e => e instanceof DatabaseError && e.code === "unavailable");
  assert.ok(Date.now() - started < 6_000);
  await dead.close();
  const none = createDatabase({});
  assert.equal(none.configured, false);
  await assert.rejects(none.query("select 1"), e => e instanceof Error && "code" in e && e.code === "not-configured");
  assert.deepEqual(await readDatabaseHealth(none), { state: "not configured" });
});

test("a row written by one process is read by the next one (state outlives a restart)", async () => {
  const run = promisify(execFile);
  const script = body => `
    const { createDatabase } = await import(${JSON.stringify(INDEX)});
    const db = createDatabase({ connectionString: process.env.DATABASE_URL });
    ${body}
    await db.close();`;
  await run(
    process.execPath,
    [
      "--input-type=module",
      "-e",
      script(`
    await db.query("create table ${SCHEMA}.restart_probe (id text primary key, written_at timestamptz not null)");
    await db.query("insert into ${SCHEMA}.restart_probe values ('before-restart', now())");`)
    ],
    { env: process.env }
  );
  const { stdout } = await run(
    process.execPath,
    [
      "--input-type=module",
      "-e",
      script(`
    const { rows } = await db.query("select id from ${SCHEMA}.restart_probe");
    process.stdout.write("ROWS " + JSON.stringify(rows));`)
    ],
    { env: process.env }
  );
  assert.match(stdout, /ROWS \[\{"id":"before-restart"\}\]/);
});
