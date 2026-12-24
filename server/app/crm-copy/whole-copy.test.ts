/* Whether a CRM was ever copied whole (whole-copy.ts), from the runs kept: a later run that did less takes nothing back.
   Makes a scratch database on the server DATABASE_URL names, and drops it at the end. Invented figures only.
   Run: DATABASE_URL=... node --test server/app/crm-copy/whole-copy.test.ts */
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { after, before, beforeEach, test } from "node:test";
import pg from "pg";
import type { Queryable } from "../db/database.ts";
import { createDatabase } from "../db/index.ts";
import { testDatabaseUrl } from "../db/test-server.ts";
import { ensureCrmCopy } from "./schema.ts";
import { onceWhole } from "./whole-copy.ts";

const NAME = `ms_scratch_whole_copy_t${process.pid}_${randomBytes(3).toString("hex")}`;
const admin = new pg.Client({ connectionString: testDatabaseUrl("postgres") });
const server = createDatabase({ connectionString: testDatabaseUrl(NAME) });
/** the rows each question read; the object is new for each test, as what a process remembers is */
let read: number[] = [];
let db: Queryable = server;

before(async () => {
  assert.ok(process.env.DATABASE_URL, "DATABASE_URL is not set: this test needs the local Postgres");
  await admin.connect();
  await admin.query(`create database ${NAME}`);
  await ensureCrmCopy(server);
});
after(async () => {
  await server.close();
  await admin.query(`drop database if exists ${NAME} with (force)`);
  await admin.end();
});
beforeEach(async () => {
  await server.query("truncate crm_sync_run cascade");
  at = 0;
  read = [];
  db = {
    query: async (text, params) => {
      const r = await server.query<never>(text, params);
      read.push(r.rows.length);
      return r;
    }
  };
});

let at = 0;
const list = (pagesFailed = 0) => ({ read: 10, written: 10, failed: pagesFailed, pagesFailed, removed: 0 });
const progress = (connector: string, pagesFailed = 0) => ({
  engine: "connector",
  connector,
  objects: { people: list(), clients: list(), needs: list(pagesFailed) }
});
/** One more run, an hour after the one before. */
async function ran(state: "running" | "done" | "failed" | "stopped", kept: unknown) {
  at++;
  await server.query(
    `insert into crm_sync_run (id, kind, state, started_at, ended_at, progress)
     values ($1, 'manual', $2, $3, $4, $5::jsonb)`,
    [
      `run-${at}`,
      state,
      new Date(Date.UTC(2026, 2, 1, at)),
      state === "running" ? null : new Date(Date.UTC(2026, 2, 1, at, 30)),
      JSON.stringify(kept)
    ]
  );
}
const whole = (connector = "invented") => ran("done", progress(connector));
const partial = () => ran("done", progress("invented", 1));

for (const [then, more] of [
  ["running", () => ran("running", progress("invented"))],
  ["partial", partial],
  ["stopped", () => ran("stopped", progress("invented"))]
] as const)
  test(`whole, then ${then}: it was copied whole`, async () => {
    await whole();
    await more();
    assert.equal(await onceWhole(db, "invented"), true);
  });

test("whole on another CRM only: this one was not", async () => {
  await whole("another");
  await partial();
  assert.equal(await onceWhole(db, "invented"), false);
  assert.equal(await onceWhole(db, "another"), true);
});

test("never whole: not copied, stopped, failed, in part", async () => {
  assert.equal(await onceWhole(db, "invented"), false);
  await ran("stopped", progress("invented"));
  await ran("failed", progress("invented", 1));
  await partial();
  assert.equal(await onceWhole(db, "invented"), false);
});

test("runs whose progress cannot be read take nothing from a whole one", async () => {
  await ran("done", "damaged");
  await ran("done", { ...progress("invented"), objects: "damaged" });
  assert.equal(await onceWhole(db, "invented"), false);
  await whole();
  await ran("done", { ...progress("invented"), objects: "damaged" });
  assert.equal(await onceWhole(db, "invented"), true);
});

test("hundreds of runs: a few rows a statement, each run once, and a whole one that comes later is seen", async () => {
  for (let i = 0; i < 130; i++) await partial();
  assert.equal(await onceWhole(db, "invented"), false);
  assert.ok(Math.max(...read) <= 20, `rows a statement: ${read}`);
  read = [];
  assert.equal(await onceWhole(db, "invented"), false);
  assert.deepEqual(read, [0], "the runs judged before are not read again");
  await whole();
  assert.equal(await onceWhole(db, "invented"), true);
  read = [];
  assert.equal(await onceWhole(db, "invented"), true);
  assert.deepEqual(read, [], "a whole copy stays one: nothing is asked");
});
