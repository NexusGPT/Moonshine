// node --test server/app/crm-copy/contract-copy.test.mjs : the copy through the CRM contract, on the fixture CRM connector
// (server/connectors/fixtures/crm createFixtureCrm) and a scratch database (ms_scratch_s6_crm_copy_engine_<pid>, dropped at the end).
// DATABASE_URL names the Postgres server (its database is used only to create and drop the scratch one). Invented data only.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import pg from "pg";
import { createDatabase } from "../db/index.mjs";
import { createContractCopy } from "./contract-copy.mjs";
import { createFixtureCrm } from "../../connectors/fixtures/crm/index.mjs";

const SERVER = new URL(process.env.DATABASE_URL || "postgres://atlas@127.0.0.1:54329/postgres");
const NAME = `ms_scratch_s6_crm_copy_engine_${process.pid}`;
const at = (db) => { const u = new URL(SERVER); u.pathname = `/${db}`; return u.href; };
const admin = async (sql) => { const c = new pg.Client({ connectionString: at("postgres") }); await c.connect(); try { await c.query(sql); } finally { await c.end(); } };
const PEOPLE = [
  { id: "f1", name: "Ines Vandaal", headline: "Planner", email: "ines.vandaal@example.test", location: "Ghent", skills: ["planning"], positions: [], history: [] },
  { id: "f2", name: "Quillon Varga", headline: "Site engineer", email: null, location: null, skills: [], positions: [], history: [] },
  { id: "f3", name: "Quillon Feltrane", headline: null, email: null, location: "Leuven", skills: ["costs"], positions: [], history: [] },
];
const lines = [];
let db;

before(async () => { await admin(`drop database if exists ${NAME} with (force)`); await admin(`create database ${NAME}`); db = createDatabase({ connectionString: at(NAME), applicationName: "contract-copy-test" }); });
after(async () => { if (db) await db.close(); await admin(`drop database if exists ${NAME} with (force)`); });

const people = async () => (await db.query("select id, first_name, last_name, removed_at from crm_person order by id")).rows;
const lastRun = async () => (await db.query("select state, progress from crm_sync_run order by started_at desc limit 1")).rows[0];

test("two pages of people are copied, a second run doubles nothing, a line gone is marked removed, a page that throws counts as failed", async () => {
  const fx = createFixtureCrm({ people: [...PEOPLE, { ...PEOPLE[0], id: "f4", name: "Ysolde Vantreck", gender: "invented", birthDate: "2000-01-01" }], pageSize: 2 });
  const copy = createContractCopy({ db, name: "fixture", connector: fx.connector, log: (l) => lines.push(l) });

  assert.deepEqual(await copy.start({ kind: "manual", by: "noor@example.com" }).then((r) => r.started), true);
  await copy.idle();
  let run = await lastRun();
  assert.equal(run.state, "done");
  assert.deepEqual(run.progress.objects.people, { read: 4, written: 4, failed: 0, pagesFailed: 0, removed: 0 }, "two pages of people");
  assert.equal(run.progress.objects.clients.written, 2);
  assert.equal(run.progress.objects.needs.written, 1, "the open need only");
  assert.equal((await people()).length, 4);
  const raw = JSON.stringify((await db.query("select * from crm_person")).rows);
  assert.ok(!/gender|birth|2000-01-01/i.test(raw), "no gender and no birth date stored");

  await copy.start({ kind: "manual" }); await copy.idle();
  assert.equal((await people()).length, 4, "a second run doubles nothing");
  assert.equal((await db.query("select count(*)::int as n from crm_company where raw ->> 'connector' = 'fixture'")).rows[0].n, 2);

  fx.held.people.splice(1, 1); /* f2 is no longer listed */
  await copy.start({ kind: "manual" }); await copy.idle();
  const after3 = await people();
  assert.equal(after3.length, 4, "never deleted");
  assert.deepEqual(after3.filter((p) => p.removedAt).map((p) => p.id), ["candidate:f2"], "the line gone is marked removed");
  assert.equal((await lastRun()).progress.objects.people.removed, 1);

  fx.held.failPage = 2;
  await copy.start({ kind: "manual" }); await copy.idle();
  run = await lastRun();
  assert.equal(run.state, "done", "the run goes on after a failed page");
  assert.deepEqual([run.progress.objects.people.read, run.progress.objects.people.failed], [2, 1], "the page that throws counts as failed");
  assert.equal(run.progress.objects.clients.read, 2, "the next object is read");
  assert.equal((await people()).filter((p) => p.removedAt).length, 1, "a list with a failed page marks nothing removed");

  const broken = createFixtureCrm({ failPage: 1 });
  broken.connector.listClients = async () => { throw Object.assign(new Error("x"), { code: "unavailable" }); };
  broken.connector.listNeeds = broken.connector.listClients;
  const none = createContractCopy({ db, name: "fixture", connector: broken.connector, log: (l) => lines.push(l) });
  await none.start({ kind: "manual" }); await none.idle();
  run = await lastRun();
  assert.equal(run.state, "failed", "a run that read nothing ends failed");
  assert.equal(run.progress.reason, "the CRM did not answer");
  for (const l of lines) assert.ok(!/Ines|Vandaal|Quillon|Ysolde|@example/.test(l), `no name or e-mail in a log line: ${l}`);
});

test("stop and resume: the run resumes at the connector's cursor", async () => {
  const fx = createFixtureCrm({ people: PEOPLE, pageSize: 1 });
  const copy = createContractCopy({ db, name: "fixture", connector: fx.connector, log: () => {} });
  const s = await copy.start({ kind: "manual", autorun: false });
  await copy.runLoop(s.id, { maxSteps: 2 });
  await copy.stop();
  assert.equal((await lastRun()).state, "stopped");
  const again = await copy.start({ kind: "manual" });
  assert.equal(again.id, s.id, "the same run");
  await copy.idle();
  const run = await lastRun();
  assert.equal(run.state, "done");
  assert.equal(run.progress.objects.people.read, 3, "each page read once");
});
