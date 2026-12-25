/* When a CRM was last copied whole (whole-copy.ts), from the runs kept: a later run that did less takes nothing back.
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
import { lastCopies, lastWhole } from "./whole-copy.ts";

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

/** when the nth run ended */
const end = (n: number) => new Date(Date.UTC(2026, 2, 1, n, 30)).toISOString();
const when = async (connector = "invented") => {
  const at = await lastWhole(db, connector);
  return at && new Date(at).toISOString();
};

for (const [then, more] of [
  ["running", () => ran("running", progress("invented"))],
  ["partial", partial],
  ["stopped", () => ran("stopped", progress("invented"))]
] as const)
  test(`whole, then ${then}: the whole one is the last`, async () => {
    await whole();
    await more();
    assert.equal(await when(), end(1));
  });

test("whole twice, with one in part between and after: the later whole one", async () => {
  for (const run of [whole, partial, whole, partial]) await run();
  assert.equal(await when(), end(3));
});

test("whole on another CRM only: this one was not", async () => {
  await whole("another");
  await partial();
  assert.equal(await when(), null);
  assert.equal(await when("another"), end(1));
});

test("never whole: not copied, stopped, failed, in part", async () => {
  assert.equal(await when(), null);
  await ran("stopped", progress("invented"));
  await ran("failed", progress("invented", 1));
  await partial();
  assert.equal(await when(), null);
});

test("runs whose progress cannot be read take nothing from a whole one", async () => {
  await ran("done", "damaged");
  await ran("done", { ...progress("invented"), objects: "damaged" });
  assert.equal(await when(), null);
  await whole();
  await ran("done", { ...progress("invented"), objects: "damaged" });
  assert.equal(await when(), end(3));
});

test("hundreds of runs: a few rows a statement, each run once, and a whole one that comes later is seen", async () => {
  for (let i = 0; i < 130; i++) await partial();
  assert.equal(await when(), null);
  assert.ok(Math.max(...read) <= 20, `rows a statement: ${read}`);
  assert.equal(
    read.reduce((n, rows) => n + rows, 0),
    130
  );
  read = [];
  assert.equal(await when(), null);
  assert.deepEqual(read, [0], "the runs judged before are not read again");
  await whole();
  assert.equal(await when(), end(131));
  await partial();
  read = [];
  assert.equal(await when(), end(131));
  assert.deepEqual(read, [1], "only the new one is judged, and the whole one is remembered");
});

test("the last ten copies of this CRM that ended, the newest first, each as it ended", async () => {
  for (let i = 0; i < 9; i++) await whole();
  await partial();
  await whole("another");
  await ran("stopped", progress("invented"));
  await ran("stopped", { ...progress("invented"), lastCode: "unavailable", retryAt: end(20) });
  await ran("running", progress("invented"));
  const copies = await lastCopies(db, "invented");
  assert.deepEqual(
    copies.map(c => c.state),
    ["stopped", "partial", ...Array(8).fill("whole")]
  );
  assert.deepEqual(new Date(copies[0].at).toISOString(), end(12));
});
