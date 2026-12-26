// node --test server/app/crm-copy/contract-copy.test.ts : the copy through the CRM contract, on the fixture CRM connector
// (server/connectors/fixtures/crm createFixtureCrm), and the seeded sample against a copy over the sample connector; scratch databases
// <prefix>crm_copy_engine_<pid> and <prefix>crm_copy_engine_<pid>_seed, dropped at the end (prefix: JOURNEYS_DB_PREFIX, else ms_scratch_).
// DATABASE_URL names the Postgres server (its database is used only to create and drop the scratch ones). Invented data only.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import pg from "pg";
import { createDatabase } from "../db/index.ts";
import { createContractCopy } from "./contract-copy.ts";
import { ConnectorError } from "../../connectors/errors.ts";
import { readOneRequest } from "./read/one-request.ts";
import { readOpenRequests } from "./read/open-requests.ts";
import { readPerson } from "./read/person.ts";
import { parseOpenRequests } from "./read/requests.ts";
import { runCrmCopy } from "../schedule/crm-copy.ts";
import { ensureState } from "./schema.ts";
import { KEYS_DOC } from "../usecases/connections/connector-keys.ts";
import { engineFor, wireCrmSyncConnector } from "./engine.ts";
import { readLiveHistory } from "./read/live-history.ts";
import { createFixtureCrm } from "../../connectors/fixtures/crm/index.mjs";
import { createSample } from "../../../connectors/crm/sample/index.ts";
import { seedSample, SAMPLE_CRM } from "../../../scripts/seed-sample.ts";
import { up as applyDatabaseSteps } from "../migrations/runner.ts";
import { testDatabaseUrl } from "../db/test-server.ts";

const SERVER = new URL(testDatabaseUrl("postgres"));
const NAME = `${process.env.JOURNEYS_DB_PREFIX || "ms_scratch_"}crm_copy_engine_${process.pid}`;
const at = db => {
  const u = new URL(SERVER);
  u.pathname = `/${db}`;
  return u.href;
};
const admin = async sql => {
  const c = new pg.Client({ connectionString: at("postgres") });
  await c.connect();
  try {
    await c.query(sql);
  } finally {
    await c.end();
  }
};
const PEOPLE = [
  {
    id: "f1",
    name: "Ines Vandaal",
    headline: "Planner",
    email: "ines.vandaal@example.test",
    location: "Ghent",
    skills: ["planning"],
    positions: [],
    history: []
  },
  {
    id: "f2",
    name: "Quillon Varga",
    headline: "Site engineer",
    email: null,
    location: null,
    skills: [],
    positions: [],
    history: []
  },
  {
    id: "f3",
    name: "Quillon Feltrane",
    headline: null,
    email: null,
    location: "Leuven",
    skills: ["costs"],
    positions: [],
    history: []
  }
];
const lines: string[] = [];
const atOnce = async () => {}; /* no test waits */
let db: import("./schema.ts").Database;

before(async () => {
  await admin(`drop database if exists ${NAME} with (force)`);
  await admin(`create database ${NAME}`);
  db = createDatabase({ connectionString: at(NAME), applicationName: "contract-copy-test" });
});
after(async () => {
  if (db) await db.close();
  await admin(`drop database if exists ${NAME} with (force)`);
});

const people = async () =>
  (await db.query("select id, first_name, last_name, removed_at from crm_person order by id")).rows;
const lastRun = async () => {
  const { rows }: import("../db/database.ts").Rows<{ state: string; progress: import("./contract-copy.ts").Progress }> =
    await db.query("select state, progress from crm_sync_run order by started_at desc limit 1");
  return rows[0];
};

test("two pages of people are copied, a second run doubles nothing, a line gone is marked removed, a page that throws counts as failed", async () => {
  const fx = createFixtureCrm({
    people: [
      ...PEOPLE,
      { ...PEOPLE[0], id: "f4", name: "Ysolde Vantreck", gender: "invented", birthDate: "2000-01-01" }
    ],
    pageSize: 2
  });
  const copy = createContractCopy({
    db,
    name: "fixture",
    connector: fx.connector,
    log: l => lines.push(l),
    sleep: atOnce
  });

  assert.deepEqual(await copy.start({ kind: "manual", by: "noor@example.com" }).then(r => r.started), true);
  await copy.idle();
  let run = await lastRun();
  assert.equal(run.state, "done");
  assert.deepEqual(
    run.progress.objects.people,
    { read: 4, written: 4, failed: 0, pagesFailed: 0, removed: 0 },
    "two pages of people"
  );
  assert.equal(run.progress.objects.clients.written, 2);
  assert.equal(run.progress.objects.needs.written, 1, "the open need only");
  assert.equal((await people()).length, 4);
  const raw = JSON.stringify((await db.query("select * from crm_person")).rows);
  assert.ok(!/gender|birth|2000-01-01/i.test(raw), "no gender and no birth date stored");

  await copy.start({ kind: "manual" });
  await copy.idle();
  assert.equal((await people()).length, 4, "a second run doubles nothing");
  assert.equal(
    (await db.query("select count(*)::int as n from crm_company where raw ->> 'connector' = 'fixture'")).rows[0].n,
    2
  );

  fx.held.people.splice(1, 1); /* f2 is no longer listed */
  await copy.start({ kind: "manual" });
  await copy.idle();
  const after3 = await people();
  assert.equal(after3.length, 4, "never deleted");
  assert.deepEqual(
    after3.filter(p => p.removedAt).map(p => p.id),
    ["candidate:f2"],
    "the line gone is marked removed"
  );
  assert.equal((await lastRun()).progress.objects.people.removed, 1);

  fx.held.failPage = 2;
  await copy.start({ kind: "manual" });
  await copy.idle();
  run = await lastRun();
  assert.equal(run.state, "done", "the run goes on after a failed page");
  assert.deepEqual(
    [run.progress.objects.people.read, run.progress.objects.people.failed],
    [2, 1],
    "the page that throws counts as failed"
  );
  assert.equal(run.progress.objects.clients.read, 2, "the next object is read");
  assert.equal((await people()).filter(p => p.removedAt).length, 1, "a list with a failed page marks nothing removed");

  const broken = createFixtureCrm({ failPage: 1 });
  const unavailable = async () => {
    throw Object.assign(new Error("x"), { code: "unavailable" });
  };
  const brokenConnector = { ...broken.connector, listClients: unavailable, listNeeds: unavailable };
  const none = createContractCopy({
    db,
    name: "fixture",
    connector: brokenConnector,
    log: l => lines.push(l),
    sleep: atOnce
  });
  await none.start({ kind: "manual" });
  await none.idle();
  run = await lastRun();
  assert.equal(run.state, "failed", "a run that read nothing ends failed");
  assert.equal(run.progress.reason, "the CRM did not answer");
  for (const l of lines)
    assert.ok(!/Ines|Vandaal|Quillon|Ysolde|@example/.test(l), `no name or e-mail in a log line: ${l}`);
});

test("the seeded sample and a copy over the sample connector are one line each: the counts stay, no line is marked removed", async () => {
  const name = `${NAME}_seed`;
  await admin(`drop database if exists ${name} with (force)`);
  await admin(`create database ${name}`);
  const one = createDatabase({ connectionString: at(name), applicationName: "contract-copy-test-seed" });
  const raw = new pg.Client({ connectionString: at(name) });
  try {
    await applyDatabaseSteps({ connectionString: at(name) });
    await raw.connect();
    assert.ok((await seedSample(raw)).wrote > 0, "the seed writes on an empty database");
    const counts = async () =>
      (
        await raw.query(`select (select count(*)::int from crm_company) as clients, (select count(*)::int from crm_person) as people,
      (select count(*)::int from crm_opportunity) as needs, (select count(*)::int from crm_company where removed_at is not null) + (select count(*)::int from crm_person where removed_at is not null)
      + (select count(*)::int from crm_opportunity where removed_at is not null) as removed`)
      ).rows[0];
    const seeded = await counts();
    assert.ok(
      seeded.clients > 0 && seeded.people > 0 && seeded.needs > 0,
      `the seed writes clients, people and open requests: ${JSON.stringify(seeded)}`
    );
    const copy = createContractCopy({ db: one, name: SAMPLE_CRM, connector: createSample(), log: () => {} });
    await copy.start({ kind: "manual" });
    await copy.idle();
    const run = (await raw.query("select state, progress from crm_sync_run order by started_at desc limit 1")).rows[0];
    assert.equal(run.state, "done");
    assert.deepEqual(await counts(), seeded, "after Copy now: the same counts and no line marked removed");
  } finally {
    await raw.end().catch(() => {});
    await one.close();
    await admin(`drop database if exists ${name} with (force)`);
  }
});

test("stop and resume: the run resumes at the connector's cursor", async () => {
  const fx = createFixtureCrm({ people: PEOPLE, pageSize: 1 });
  const copy = createContractCopy({ db, name: "fixture", connector: fx.connector, log: () => {} });
  const s = await copy.start({ kind: "manual", autorun: false });
  assert.ok(s.started);
  await copy.runLoop(s.id, { maxSteps: 2 });
  await copy.stop();
  assert.equal((await lastRun()).state, "stopped");
  const again = await copy.start({ kind: "manual" });
  assert.ok(again.started);
  assert.equal(again.id, s.id, "the same run");
  await copy.idle();
  const run = await lastRun();
  assert.equal(run.state, "done");
  assert.equal(run.progress.objects.people.read, 3, "each page read once");
});

/** The lines marked removed, of the three tables. */
const removedLines = async () =>
  (
    await db.query(`select (select count(*)::int from crm_person where removed_at is not null) as people,
      (select count(*)::int from crm_company where removed_at is not null) as clients,
      (select count(*)::int from crm_opportunity where removed_at is not null) as needs`)
  ).rows[0];
const runOf = async (id: string) => {
  const {
    rows
  }: import("../db/database.ts").Rows<{
    state: string;
    cursor: import("./contract-copy.ts").Cursor;
    progress: import("./contract-copy.ts").Progress;
  }> = await db.query("select state, cursor, progress from crm_sync_run where id = $1", [id]);
  return rows[0];
};
const notConnected = async () => {
  throw Object.assign(new Error("x"), { code: "not-connected" });
};

test("a CRM that loses its key half-way stops the run at its place, marks nobody removed, and the next start goes on from there", async () => {
  const fx = createFixtureCrm({ people: PEOPLE, pageSize: 2 });
  const said: string[] = [];
  const log = (l: string) => said.push(l);
  const whole = createContractCopy({ db, name: "fixture", connector: fx.connector, log });
  await whole.start({ kind: "manual" });
  await whole.idle();
  assert.equal((await lastRun()).state, "done");
  const before = await removedLines();

  let lost = true;
  const connector = () => (lost ? { ...fx.connector, listClients: notConnected } : fx.connector);
  const copy = createContractCopy({ db, name: "fixture", connector, log });
  const first = await copy.start({ kind: "manual" });
  assert.ok(first.started);
  await copy.idle();
  const stopped = await runOf(first.id);
  assert.equal(stopped.state, "stopped");
  assert.deepEqual(stopped.cursor, { object: "clients", after: null, pages: 0 }, "its place is kept");
  assert.equal(stopped.progress.objects.people.read, 3, "both pages of people were read");
  assert.deepEqual([stopped.progress.objects.clients.failed, stopped.progress.objects.needs.failed], [0, 0]);
  assert.deepEqual(
    [stopped.progress.lastCode, stopped.progress.reason],
    ["not-connected", "the CRM is waiting for its key"]
  );
  assert.deepEqual(await removedLines(), before, "nobody is marked removed");

  lost = false;
  const again = await copy.start({ kind: "manual" });
  assert.ok(again.started);
  assert.equal(again.id, first.id, "the same run");
  await copy.idle();
  const done = await runOf(first.id);
  assert.equal(done.state, "done");
  assert.deepEqual(
    [done.progress.objects.people.read, done.progress.objects.clients.read],
    [3, 2],
    "the people are not read again"
  );
  assert.deepEqual([done.progress.lastCode, done.progress.reason], [undefined, undefined], "the old reason is gone");
  assert.deepEqual(await removedLines(), before);
  for (const l of said)
    assert.ok(!/Ines|Vandaal|Quillon|Feltrane|@example/.test(l), `no name or e-mail in a log line: ${l}`);
});

test("a run a restart left behind is taken up at its place by the next start; one that still runs, or of another CRM, is not", async () => {
  const fx = createFixtureCrm({ people: PEOPLE, pageSize: 1 });
  const engine = (name: string) => createContractCopy({ db, name, connector: fx.connector, log: () => {} });
  const leftBehind = async () => {
    const copy = engine("fixture");
    const s = await copy.start({ kind: "manual", autorun: false });
    assert.ok(s.started);
    await copy.runLoop(s.id, { maxSteps: 2 });
    return s.id;
  };
  const makeStale = (id: string) =>
    db.query("update crm_sync_run set heartbeat_at = now() - interval '10 minutes' where id = $1", [id]);

  const id = await leftBehind();
  const restarted = engine("fixture");
  assert.deepEqual(await restarted.start({ kind: "manual" }), { started: false, reason: "already-running" });
  await makeStale(id);
  assert.deepEqual(await restarted.start({ kind: "manual" }), { started: true, id });
  await restarted.idle();
  const run = await runOf(id);
  assert.deepEqual([run.state, run.progress.objects.people.read], ["done", 3], "each page read once");

  const foreign = await leftBehind();
  await makeStale(foreign);
  const other = engine("another");
  const own = await other.start({ kind: "manual", autorun: false });
  assert.ok(own.started);
  assert.notEqual(own.id, foreign, "the place in one CRM says nothing about another");
  assert.equal((await runOf(foreign)).state, "stopped");
  assert.deepEqual((await runOf(own.id)).cursor, { object: "people", after: null, pages: 0 });
  await other.stop();
});

const emptied = async () => {
  await db.query("truncate crm_sync_run, crm_person, crm_company, crm_opportunity cascade");
};
/** A CRM of three people, a page each, that refuses the calls numbered in `no` (1, 2...) for pace. */
const limitedCrm = (no: (call: number) => boolean, retryAfter?: number) => {
  const fx = createFixtureCrm({ people: PEOPLE, pageSize: 1 });
  let calls = 0;
  const connector = {
    ...fx.connector,
    listPeople: async (input: { after?: string }) => {
      calls += 1;
      if (no(calls))
        throw Object.assign(new ConnectorError("rate-limited"), retryAfter === undefined ? {} : { retryAfter });
      return fx.connector.listPeople(input);
    }
  };
  return { connector, calls: () => calls };
};

test("a page the CRM takes minutes to answer does not read as a copy that stopped: the heartbeat goes on", async t => {
  await emptied();
  t.mock.timers.enable({ apis: ["setInterval"] });
  const fx = createFixtureCrm({ people: PEOPLE });
  let alive = false;
  const connector = {
    ...fx.connector,
    listPeople: async (input: { after?: string }) => {
      await db.query("update crm_sync_run set heartbeat_at = now() - interval '2 minutes'");
      t.mock.timers.tick(20_000);
      for (let i = 0; i < 100 && !alive; i++)
        alive =
          (await db.query("select heartbeat_at > now() - interval '1 minute' as alive from crm_sync_run")).rows[0]
            .alive === true;
      return fx.connector.listPeople(input);
    }
  };
  const copy = createContractCopy({ db, name: "fixture", connector, log: () => {}, sleep: atOnce });
  await copy.start({ kind: "first" });
  await copy.idle();
  assert.equal(alive, true);
  assert.equal((await lastRun()).state, "done");
});

test("a page the CRM is too busy for is asked again after the wait the CRM named, and nobody is missed", async () => {
  await emptied();
  const crm = limitedCrm(n => n === 2, 7);
  let waited = 0;
  const sleep = async (ms: number) => {
    waited += ms;
  };
  const copy = createContractCopy({ db, name: "fixture", connector: crm.connector, log: () => {}, sleep });
  await copy.start({ kind: "first" });
  await copy.idle();
  const run = await lastRun();
  assert.equal(run.state, "done");
  assert.deepEqual(run.progress.objects.people, { read: 3, written: 3, failed: 0, pagesFailed: 0, removed: 0 });
  assert.equal(waited, 7000);
});

test("a CRM that keeps refusing for pace stops the run at its page, and the timer goes on from there", async () => {
  await emptied();
  let limited = true;
  const crm = limitedCrm(n => limited && n >= 2);
  const copy = createContractCopy({ db, name: "fixture", connector: crm.connector, log: () => {}, sleep: atOnce });
  const s = await copy.start({ kind: "first" });
  assert.ok(s.started);
  await copy.idle();
  const stopped = await runOf(s.id);
  assert.deepEqual([stopped.state, stopped.progress.lastCode], ["stopped", "rate-limited"]);
  assert.deepEqual(stopped.cursor, { object: "people", after: "1", pages: 1, tries: 0 }, "its place is kept");
  assert.equal(stopped.progress.objects.clients.read, 0, "no other list is asked");
  assert.equal(crm.calls(), 5, "one page read, the next asked four times");

  limited = false;
  assert.deepEqual(await copy.tick({ nightly: true }), { resumed: null, started: s.id });
  await copy.idle();
  const done = await runOf(s.id);
  assert.deepEqual([done.state, done.progress.objects.people.read], ["done", 3]);
});

test("the timer copies a CRM again after 20 hours, not before, and never starts its first copy", async () => {
  await emptied();
  const fx = createFixtureCrm({ people: PEOPLE });
  const copy = createContractCopy({ db, name: "fixture", connector: fx.connector, log: () => {}, sleep: atOnce });
  const nothing = { resumed: null, started: null };
  assert.deepEqual(await copy.tick({ nightly: true }), nothing, "nobody copied this CRM yet");
  const first = await copy.start({ kind: "first" });
  await copy.idle();
  assert.deepEqual(await copy.tick({ nightly: true }), nothing, "copied a moment ago");
  await db.query("update crm_sync_run set started_at = now() - interval '21 hours'");
  assert.deepEqual(await copy.tick(), nothing, "only the nightly tick copies again");
  const night = await copy.tick({ nightly: true });
  assert.ok(night.started && first.started && night.started !== first.id);
  await copy.idle();
  assert.equal((await runOf(night.started)).state, "done");
});

test("a person's past jobs, and a request with no client and its owner, are on the pages that read the copy", async () => {
  await emptied();
  const jobs = [
    { title: "Site lead", company: "Ostrelle", from: "2022-03-01", to: null },
    { title: "Planner", company: "Brivane", from: "2018-01-01", to: "2022-02-01" }
  ];
  const fx = createFixtureCrm({ people: [{ ...PEOPLE[0], positions: jobs }] });
  const { items } = await fx.connector.listNeeds({ state: "open" });
  const connector = {
    ...fx.connector,
    listNeeds: async () => ({ items: [items[0], { ...items[0], id: "need-9", client: null }], next: null })
  };
  const copy = createContractCopy({ db, name: "fixture", connector, log: () => {}, sleep: atOnce });
  await copy.start({ kind: "first" });
  await copy.idle();

  const read = await readPerson(db, "candidate:f1");
  assert.deepEqual(
    read?.person.positions.map(p => [p.title, p.company, p.from, p.to]),
    jobs.map(j => [j.title, j.company, j.from, j.to])
  );
  const { requests, total } = await readOpenRequests(db, parseOpenRequests({ open: true }));
  assert.equal(total, 2);
  assert.deepEqual(requests.map(r => [r.id, r.client?.name ?? null, r.manager?.name]).sort(), [
    ["opportunity:need-1", "Brivane", "Ysolde Vantreck"],
    ["opportunity:need-9", null, "Ysolde Vantreck"]
  ]);
  assert.equal((await readOneRequest(db, "need-9"))?.request.client, null);
});

test("the timer's job copies the CRM the settings name, and leaves the sample one and one with no key alone", async () => {
  await emptied();
  const fx = createFixtureCrm({ people: PEOPLE });
  const crm = { name: "fixture", connector: async () => fx.connector };
  try {
    wireCrmSyncConnector(async () => crm);
    const engine = engineFor(db, { crm });
    await engine.start({ kind: "first" });
    await engine.idle();
    await db.query("update crm_sync_run set started_at = now() - interval '21 hours'");

    wireCrmSyncConnector(async () => ({ ...crm, refused: async () => new ConnectorError("not-connected") }));
    assert.match((await runCrmCopy({ db })).note, /waits for its key/);
    wireCrmSyncConnector(async () => ({ ...crm, name: "sample" }));
    assert.match((await runCrmCopy({ db })).note, /sample mode/);
    wireCrmSyncConnector(async () => crm);
    assert.match((await runCrmCopy({ db })).note, /^nightly run .+ started$/);
    await engine.idle();
    assert.equal((await db.query("select count(*)::int as n from crm_sync_run")).rows[0].n, 2);
  } finally {
    wireCrmSyncConnector(null);
  }
});

test("after a change of CRM the pages show the new one's people only; an empty or a broken list hides nobody; the old CRM's come back with its next copy", async () => {
  await emptied();
  const copyOf = async (name: string, connector: ReturnType<typeof createFixtureCrm>["connector"]) => {
    const copy = createContractCopy({ db, name, connector, log: () => {} });
    await copy.start({ kind: "manual" });
    await copy.idle();
    return (await people()).filter(p => !p.removedAt).map(p => p.id);
  };
  const old = createFixtureCrm({ people: PEOPLE }).connector,
    fresh = createFixtureCrm({ people: PEOPLE.map(p => ({ ...p, id: `new-${p.id}` })) }).connector;
  const olds = await copyOf("fixture", old);
  assert.equal(olds.length, 3);
  assert.deepEqual(await copyOf("empty", createFixtureCrm({ people: [] }).connector), olds);
  const broken = {
    ...fresh,
    listPeople: async () => {
      throw new Error("x");
    }
  };
  assert.deepEqual(await copyOf("another", broken), olds);
  assert.deepEqual(
    await copyOf("another", fresh),
    olds.map(id => String(id).replace("candidate:", "candidate:new-"))
  );
  assert.deepEqual(await copyOf("fixture", old), olds);
});

test("a CRM picked while a copy of another runs ends that copy: not one line of the new CRM is read under the old name", async () => {
  await emptied();
  const old = createFixtureCrm({ people: PEOPLE, pageSize: 1 });
  const fresh = createFixtureCrm({ people: PEOPLE.map(p => ({ ...p, id: `new-${p.id}` })), pageSize: 1 });
  const picked = { name: "another", connector: async () => fresh.connector };
  const switching = {
    ...old.connector,
    listPeople: async (input: { after?: string }) => {
      wireCrmSyncConnector(async () => picked); /* while the first page is read */
      return old.connector.listPeople(input);
    }
  };
  const crm = { name: "fixture", connector: async () => switching };
  try {
    wireCrmSyncConnector(async () => crm);
    const engine = engineFor(db, { crm });
    const s = await engine.start({ kind: "first" });
    assert.ok(s.started);
    await engine.idle();
    const run = await runOf(s.id);
    assert.deepEqual([run.state, run.progress.objects.people.read], ["stopped", 1]);
    assert.deepEqual(
      (await people()).map(p => p.id),
      ["candidate:f1"]
    );
    const next = engineFor(db, { crm: picked });
    const own = await next.start({ kind: "first" });
    assert.ok(own.started && own.id !== s.id, "the CRM picked has a run of its own");
    await next.idle();
    assert.equal((await runOf(own.id)).progress.objects.people.read, 3);
  } finally {
    wireCrmSyncConnector(null);
  }
});

test("a run started before the CRM's key last changed is not gone on with: another account's place says nothing about this one's lists", async () => {
  await emptied();
  const fx = createFixtureCrm({ people: PEOPLE, pageSize: 1 });
  const crm = { name: "fixture", connector: async () => fx.connector };
  const typeKey = (at: Date) =>
    db.query(
      "insert into app_state (key, value) values ($1, $2::jsonb) on conflict (key) do update set value = excluded.value",
      [KEYS_DOC, JSON.stringify({ "crm/fixture": { last4: "0000", at: at.toISOString() } })]
    );
  const halfWay = async () => {
    const s = await engine.start({ kind: "manual", autorun: false });
    assert.ok(s.started);
    await engine.runLoop(s.id, { maxSteps: 1 });
    return s.id;
  };
  wireCrmSyncConnector(async () => crm);
  const engine = engineFor(db, { crm });
  try {
    await ensureState(db);
    await typeKey(new Date(Date.now() - 3_600_000));
    const stopped = await halfWay();
    await engine.stop();
    const same = await engine.start({ kind: "manual", autorun: false });
    assert.ok(same.started && same.id === stopped, "the key is older than the run: it goes on");
    await engine.stop();
    await typeKey(new Date());
    const anew = await engine.start({ kind: "manual", autorun: false });
    assert.ok(anew.started && anew.id !== stopped, "a new run from the first page");
    await engine.stop();

    const left = await halfWay();
    await typeKey(new Date());
    await db.query("update crm_sync_run set heartbeat_at = now() - interval '10 minutes' where id = $1", [left]);
    assert.deepEqual(await engine.tick(), { resumed: null, started: null }, "a run a restart left behind neither");
    assert.equal((await runOf(left)).state, "stopped");

    const running = await halfWay();
    await typeKey(new Date());
    await engine.runLoop(running);
    const ended = await runOf(running);
    assert.deepEqual([ended.state, ended.progress.objects.people.read], ["stopped", 1], "a run that runs ends");
  } finally {
    wireCrmSyncConnector(null);
    await db.query("delete from app_state where key = $1", [KEYS_DOC]);
  }
});

test("a person's history is asked of the CRM when a page opens them: no CRM gives it in its lists; a refusal is told, never an empty history", async () => {
  await emptied();
  const fx = createFixtureCrm({ people: PEOPLE });
  const asked: string[] = [];
  let answer: () => Promise<{ at: string; kind: string; text: string }[]> = async () => [
    { at: "2026-11-02T09:00:00Z", kind: "note", text: "<p>Called &amp; free in January</p>" },
    { at: "2026-12-01T09:00:00Z", kind: "site_visit", text: "" }
  ];
  const connector = {
    ...fx.connector,
    getPerson: async ({ id }: { id: string }) => {
      asked.push(id);
      return { ...PEOPLE[0], history: await answer() };
    }
  };
  const crm = { name: "fixture", connector: async () => connector };
  try {
    wireCrmSyncConnector(async () => crm);
    const engine = engineFor(db, { crm });
    await engine.start({ kind: "first" });
    await engine.idle();
    const read = await readPerson(db, "candidate:f1");
    assert.deepEqual([read?.historyIn, read?.history], ["crm", []]);
    assert.deepEqual(asked, [], "the copy asks no person one by one");

    const got = await readLiveHistory(db, "candidate:f1");
    assert.deepEqual(asked, ["f1"]);
    assert.deepEqual(
      got?.history?.map(h => [h.type.label, h.at, h.text]),
      [
        ["Site visit", "2026-12-01T09:00:00Z", null],
        ["Note", "2026-11-02T09:00:00Z", "Called & free in January"]
      ]
    );
    assert.equal(await readLiveHistory(db, "candidate:nobody"), null);

    answer = async () => {
      throw new ConnectorError("rate-limited", "the CRM asks to wait");
    };
    assert.match((await readLiveHistory(db, "candidate:f1"))?.reason ?? "", /did not give .*asks to wait/);
    answer = () => new Promise(() => {});
    assert.match((await readLiveHistory(db, "candidate:f1", 20))?.reason ?? "", /no answer in time/);
    wireCrmSyncConnector(async () => ({ ...crm, name: "another" }));
    assert.match((await readLiveHistory(db, "candidate:f1"))?.reason ?? "", /no longer connected/);
  } finally {
    wireCrmSyncConnector(null);
  }
});

test("a CRM that names the kind in its ids (candidate:12, company:5, opportunity:7) is copied under the ids the pages open", async () => {
  await emptied();
  const fx = createFixtureCrm({ people: PEOPLE });
  const asked: string[] = [];
  const connector = {
    ...fx.connector,
    listPeople: async () => ({ items: [{ ...PEOPLE[0], id: "candidate:12" }], next: null }),
    listClients: async () => ({ items: [{ id: "company:5", name: "Brivane", site: null, own: false }], next: null }),
    listNeeds: async () => ({
      items: [
        {
          id: "opportunity:7",
          title: "Planner",
          client: { id: "company:5", name: "Brivane" },
          state: "open" as const,
          openedOn: null,
          owner: null,
          description: null
        }
      ],
      next: null
    }),
    getPerson: async ({ id }: { id: string }) => {
      asked.push(id);
      return { ...PEOPLE[0], id };
    }
  };
  const crm = { name: "fixture", connector: async () => connector };
  try {
    wireCrmSyncConnector(async () => crm);
    const copy = createContractCopy({ db, name: "fixture", connector, log: () => {}, sleep: atOnce });
    await copy.start({ kind: "first" });
    await copy.idle();
    assert.equal((await readPerson(db, "candidate:12"))?.person.name, "Ines Vandaal");
    const { requests } = await readOpenRequests(db, parseOpenRequests({ open: true }));
    assert.deepEqual(
      requests.map(r => [r.id, r.client?.id]),
      [["opportunity:7", "company:5"]]
    );
    assert.deepEqual((await readLiveHistory(db, "candidate:12"))?.history, []);
    assert.deepEqual(asked, ["candidate:12"], "the CRM is asked with its own id");
  } finally {
    wireCrmSyncConnector(null);
  }
});
