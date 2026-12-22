/* Tests of state 'demo' and its additive door (`run.mjs demo`), T1 to T6, on a scratch database
   `zz_seed_demo_<pid>_<hex>` this file creates, migrates and drops.
   Run: DATABASE_URL="postgres://app@127.0.0.1:54329/app_test" APP_TWIN=1 node --test 'server/app/seed/**\/*.test.mjs'
   T4b runs the name scan when APP_NAME_LIST names the list (the file is read by the scan only). */

import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { join, dirname } from "node:path";
import { randomBytes } from "node:crypto";
import { createDatabase } from "../db/index.mjs";
import { testScratchDb } from "../../../journeys/lib/scratch-db.mjs";
import { loadState, buildState } from "./index.mjs";
import { prepareRows } from "./rows.mjs";
import { seedDemo } from "./run.mjs";
import { scan } from "./name-scan.mjs";
import { DEMO_PERSON, DEMO_TEAM, SECOND_NEED, HOSTED_TEST_MEMBER } from "./states/demo.mjs";
import { SAMPLE_NEED_ID } from "./states/base.mjs";
import { readPersonByIdentity } from "../identity/person-query.mjs";
import { readHome } from "../usecases/pipeline/read-home.mjs";
import { readPipeline } from "../usecases/pipeline/read-pipeline.mjs";
import { readPeople } from "../usecases/people/read-people.mjs";
import { readCandidate } from "../usecases/people/read-candidate.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const MIGRATE = join(HERE, "../migrations/run.mjs");
const SEED_RUN = join(HERE, "run.mjs");
const ROOT = join(HERE, "../../..");
const IDENT = `zz-demo-identity-${randomBytes(4).toString("hex")}`;

let adminUrl;
let scratch;
let scratchName;
let scratchUrl;
let db;

async function tables() {
  return (
    await db.query(
      "select tablename from pg_tables where schemaname = 'public' and tablename <> 'app_migration' order by 1"
    )
  ).rows.map(r => r.tablename);
}
/** Every row of every Moonshine table as JSON text, keyed `table:id` (a table without an id column,
    such as `app_state` and the `crm_*` copy tables the database steps create, is keyed by the row itself). */
async function fullSnapshot() {
  const out = new Map();
  for (const t of await tables()) {
    for (const r of (await db.query(`select to_jsonb(x)->>'id' as id, to_jsonb(x)::text as j from "${t}" x`)).rows)
      out.set(`${t}:${r.id ?? r.j}`, r.j);
  }
  return out;
}
const total = async () => [...(await fullSnapshot()).keys()].length;
const identityOf = async id =>
  (await db.query("select identity from member where id = $1", [id])).rows[0]?.nexusIdentity;
/** @param {string} url @param {NodeJS.ProcessEnv} [extra] */
const demoRun = (url, extra = {}) => {
  /** @type {NodeJS.ProcessEnv} */
  const env = { ...process.env, DATABASE_URL: url, ...extra };
  delete env.APP_TWIN;
  if (!("APP_SEED_ALLOW_REMOTE" in extra)) delete env.APP_SEED_ALLOW_REMOTE;
  const r = spawnSync(process.execPath, [SEED_RUN, "demo"], { env, encoding: "utf8" });
  return { code: r.status, text: `${r.stdout}${r.stderr}` };
};
const addedOf = text => Number((text.match(/demo added: (\d+) rows/) ?? [])[1]);

describe("Moonshine seed: state demo and its additive door", () => {
  before(async () => {
    adminUrl = process.env.DATABASE_URL;
    assert.ok(adminUrl, "DATABASE_URL is not set: these tests need the local Postgres");
    assert.ok(["127.0.0.1", "localhost"].includes(new URL(adminUrl).hostname), "tests run on the local Postgres only");
    scratch = await testScratchDb({ adminUrl, prefix: "zz_seed_demo_" });
    scratchName = scratch.name;
    scratchUrl = scratch.url;
    const m = spawnSync(process.execPath, [MIGRATE, "up"], {
      env: { ...process.env, DATABASE_URL: scratchUrl },
      encoding: "utf8"
    });
    assert.equal(m.status, 0, `migrations failed: ${m.stderr}`);
    db = createDatabase({ connectionString: scratchUrl, applicationName: "app-seed-demo-test" });
    await loadState("base", { db, env: { APP_TWIN: "1" } });
  });

  after(async () => {
    try {
      if (db) await db.close();
    } finally {
      await scratch?.drop();
    }
  });

  it("T1 on a database holding base, demo loads and every base row is unchanged (but the demo person's identity)", async () => {
    const before = await fullSnapshot();
    const r = demoRun(scratchUrl, { APP_DEMO_IDENTITY: IDENT });
    assert.equal(r.code, 0, r.text);
    const after = await fullSnapshot();
    const changed = [];
    for (const [key, j] of before) {
      if (!after.has(key)) changed.push(`${key} gone`);
      else if (after.get(key) !== j) {
        const a = JSON.parse(after.get(key));
        const b = JSON.parse(j);
        const sameButIdentity =
          key === `member:${DEMO_PERSON}` &&
          JSON.stringify({ ...a, identity: null }) === JSON.stringify({ ...b, identity: null });
        if (!sameButIdentity) changed.push(`${key} changed`);
      }
    }
    assert.deepEqual(changed, [], "a base row changed");
    const demoOnly =
      Object.values(prepareRows(buildState("demo", new Date())).counts).reduce((a, b) => a + b, 0) - before.size;
    assert.equal(after.size - before.size, demoOnly);
    assert.equal(addedOf(r.text), demoOnly);
    assert.equal(
      (await db.query("select count(*)::int as n from need where client_id = 'client-hollisant'")).rows[0].n,
      1,
      "a second Hollisant need"
    );
  });

  it("T2 a second run inserts 0 rows", async () => {
    const n = await total();
    const r = demoRun(scratchUrl, { APP_DEMO_IDENTITY: IDENT });
    assert.equal(r.code, 0, r.text);
    assert.equal(addedOf(r.text), 0, r.text);
    assert.equal(await total(), n);
  });

  it("T3 the identity is set once, a taken identity is refused and writes nothing, the value is never printed", async () => {
    assert.equal(await identityOf(DEMO_PERSON), IDENT);
    const same = demoRun(scratchUrl, { APP_DEMO_IDENTITY: IDENT });
    assert.match(same.text, /identity unchanged/);
    const taken = await identityOf("member-sample-victor");
    const snap = await fullSnapshot();
    const refused = demoRun(scratchUrl, { APP_DEMO_IDENTITY: taken });
    assert.equal(refused.code, 1, refused.text);
    assert.match(refused.text, /already held by another person; nothing written/);
    assert.deepEqual(await fullSnapshot(), snap, "a refused run wrote");
    const unset = demoRun(scratchUrl, {});
    assert.equal(unset.code, 1);
    assert.match(unset.text, /APP_DEMO_IDENTITY is not set/);
    await assert.rejects(seedDemo(db, "  "), /not set/);
    for (const r of [same, refused, unset]) {
      assert.ok(!r.text.includes(IDENT) && !r.text.includes(taken), "an identity was printed");
      assert.ok(!r.text.includes(scratchName) && !r.text.includes("postgres://"), "the connection string was printed");
    }
  });

  it("T4a every row of the database and of the state is sample", async () => {
    for (const [record, value] of buildState("demo", new Date()))
      assert.equal(value.sample, true, `${record} ${value.id} not sample`);
    const withSample = (
      await db.query(
        "select table_name from information_schema.columns where table_schema = 'public' and column_name = 'sample'"
      )
    ).rows.map(r => r.tableName);
    assert.ok(withSample.length > 30);
    for (const t of withSample) {
      const n = (await db.query(`select count(*)::int as n from "${t}" where sample is distinct from true`)).rows[0].n;
      assert.equal(n, 0, `${t}: ${n} rows not sample`);
    }
  });

  it("T4b the name scan finds 0 real names in the seed (with the demo state)", {
    skip: process.env.APP_NAME_LIST ? false : "APP_NAME_LIST is not set"
  }, () => {
    const r = scan({ listPath: process.env.APP_NAME_LIST, root: ROOT });
    const summary = r.lines[r.lines.length - 1];
    assert.equal(r.code, 0, summary);
    assert.match(summary, /hits: 0$/);
  });

  it("T5 for the demo person, home, pipeline, people and candidate answer with data", async () => {
    const now = new Date();
    const p = await readPersonByIdentity(db, IDENT);
    assert.ok(p?.member && p.team);
    assert.equal(p.member.id, DEMO_PERSON);
    assert.equal(p.role, "partner");
    assert.equal(p.team.id, DEMO_TEAM);
    assert.equal(p.team.partnerId, DEMO_PERSON);
    const me = { member: p.member, team: p.team, role: p.role, access: "test" };
    const at = now.toISOString();
    const home = await readHome({ db, me, now: at });
    const stages = home.stageCounts.filter(s => s.count > 0).length;
    assert.ok(stages >= 5, `home: ${stages} stages above 0`);
    assert.ok(home.stuck >= 3, `home stuck ${JSON.stringify(home.stuck)}`);
    assert.ok(home.newPeople.total >= 3, `home new people ${home.newPeople.total}`);
    assert.ok(home.repliesWaiting >= 1 && home.openNeeds >= 1 && home.unreadAlerts >= 1, JSON.stringify(home));
    assert.ok(home.team !== null, "home has no team part for the partner");
    const board = await readPipeline({ db, me, scope: "me", now: at, needId: null });
    assert.ok(board.columns.filter(c => c.count > 0).length >= 5, "pipeline: fewer than 5 stages");
    assert.ok((board.stuck.count ?? board.stuck) >= 3, `pipeline stuck ${JSON.stringify(board.stuck)}`);
    const team = await readPipeline({ db, me, scope: "team", now: at, needId: null });
    assert.ok(
      team.needs.length >= 2 || team.columns.some(c => c.cards.some(x => x.needId === SECOND_NEED)),
      "team scope lacks the second need"
    );
    const people = await readPeople(db, { memberId: DEMO_PERSON, needId: SAMPLE_NEED_ID });
    const judged = people.rows.length + people.ruledOut.length;
    assert.ok(judged >= 10, `people: ${judged} judged`);
    assert.ok(people.ruledOut.length >= 1, "people: no one ruled out");
    const rec = await readCandidate(db, { memberId: DEMO_PERSON, needId: SAMPLE_NEED_ID, personId: "demo-p01" });
    assert.ok(rec.person && rec.row, "candidate: no person or row");
    const t = await readPersonByIdentity(db, `sample-${HOSTED_TEST_MEMBER.id}`);
    assert.ok(t?.team);
    assert.equal(t.team.id, "team-delta");
    assert.equal(
      (await db.query("select count(*)::int as n from need where owner_member_id = $1", [HOSTED_TEST_MEMBER.id]))
        .rows[0].n,
      0
    );
    assert.equal(
      (await db.query("select count(*)::int as n from pipeline_entry where member_id = $1", [HOSTED_TEST_MEMBER.id]))
        .rows[0].n,
      0
    );
  });

  it("T6 the remote guard refuses demo without the allow setting, and prints no URL", () => {
    const remote = new URL(scratchUrl);
    remote.hostname = "db.example.invalid";
    const far = demoRun(remote.toString(), { APP_DEMO_IDENTITY: IDENT });
    assert.equal(far.code, 1);
    assert.match(far.text, /not 127\.0\.0\.1 or localhost/);
    assert.ok(!far.text.includes("postgres://") && !far.text.includes(IDENT));
  });
});
