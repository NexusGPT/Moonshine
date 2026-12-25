/* Tests of the seven creation scripts and their runner, on a scratch
   database `ms_scratch_mig_*` that this file creates and drops. Run:
     DATABASE_URL="postgres://<role>@127.0.0.1:<port>/<a database of yours>" node --test server/app/migrations/migrations.test.ts
   DATABASE_URL only names the server: nothing is written to that database itself.
   With no DATABASE_URL the tests fail on purpose. */

import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { join, dirname } from "node:path";
import { createRequire } from "node:module";
import { RECORD_SCHEMAS, TECHNICAL_SCHEMAS } from "../../../src/contracts/records.ts";
import { checkTarget, listScripts } from "./runner.ts";
import { testScratchDb } from "../../../journeys/lib/scratch-db.ts";

const pg = createRequire(import.meta.url)("pg");
const HERE = dirname(fileURLToPath(import.meta.url));
const RUN = join(HERE, "run.ts");

// Typed here on purpose, so a script that drifts from this list fails this file.
const EXPECTED = {
  "0001_core": ["member", "need", "criterion", "person", "evaluation", "decision"],
  "0002_calibration": ["pair_answer", "factor_level"],
  "0003_campaigns_pipeline": ["campaign", "campaign_run", "pipeline_entry", "crm_record"],
  "0004_outreach": ["message", "message_draft", "sequence"],
  "0005_connections": ["connection", "connection_event"],
  "0006_full_product": [
    "team",
    "entity",
    "membership",
    "member_industry",
    "client",
    "source",
    "score",
    "campaign_member",
    "campaign_person",
    "application",
    "ruled_out",
    "thread",
    "template",
    "sequence_step",
    "sequence_enrolment",
    "dashboard_tile",
    "review_session",
    "team_decision",
    "note",
    "rule_of_contact",
    "preference",
    "alert",
    "saved_view",
    "document",
    "person_merge",
    "onboarding_step",
    "search_job"
  ],
  "0007_documents_crm_copy": [
    "app_state",
    "crm_company",
    "crm_contact",
    "crm_opportunity",
    "crm_person",
    "crm_positioning",
    "crm_action",
    "crm_sync_run",
    "crm_sync_error"
  ],
  "0008_sign_in_accounts": ["user", "session", "account", "verification"],
  "0009_removals_on_hold": [],
  "0010_email_opt_out": [],
  "0011_file_opt_out": ["file_opt_out"]
};
// Tables of the stored documents, the CRM copy and the sign-in library: no record of records.ts. Records left out with the chat assistant.
const NOT_RECORDS = new Set([
  ...EXPECTED["0007_documents_crm_copy"],
  ...EXPECTED["0008_sign_in_accounts"],
  ...EXPECTED["0011_file_opt_out"]
]);
const LEFT_OUT = new Set(["chat_conversation", "chat_message", "chat_share", "screen_change"]);
const SCRIPTS = Object.keys(EXPECTED).length;
const ORDER = Object.keys(EXPECTED);
const ALL_TABLES = Object.values(EXPECTED).flat();

// A record name of the map -> its table. Two records are names of another table (CONTRACT.md).
const TABLE_OF = { "conversation-message": "message", "connection-test": "connection_event" };
// A field of records.ts whose column has another name: the provider ids and the CRM identity.
const FIELD_OF = {
  unipile_id: ["provider_message_id"],
  unipile_account_id: ["provider_account_id"],
  messaging_account_id: ["provider_account_id"],
  nexus_identity: ["identity", "identity_kind"]
};
const tableOf = record => TABLE_OF[record] ?? record.replaceAll("-", "_");
const snake = k => k.replace(/[A-Z]/g, c => `_${c.toLowerCase()}`);
const columnOf = field => FIELD_OF[snake(field)] ?? [snake(field)];

function fieldsOf(schema) {
  const t = schema._zod.def.type;
  if (t === "object") return Object.keys(schema.shape);
  if (t === "pipe") return fieldsOf(schema._zod.def.in);
  if (t === "union") return [...new Set(schema._zod.def.options.flatMap(fieldsOf))];
  throw new Error(`unexpected schema kind ${t}`);
}

let adminUrl;
let scratch;
let scratchName;
let scratchUrl;
let db;

function run(command, url = scratchUrl, extraEnv = {}) {
  const env: NodeJS.ProcessEnv = { ...process.env, DATABASE_URL: url, ...extraEnv };
  if (!("APP_MIGRATE_ALLOW_REMOTE" in extraEnv)) delete env.APP_MIGRATE_ALLOW_REMOTE;
  const r = spawnSync(process.execPath, [RUN, command], { env, encoding: "utf8" });
  return { code: r.status, out: r.stdout, err: r.stderr, lines: r.stdout.trim().split("\n") };
}

async function tables() {
  const r = await db.query("select tablename from pg_tables where schemaname = 'public' order by 1");
  return r.rows.map(x => x.tablename);
}

async function columnsOf(table) {
  const r = await db.query(
    "select column_name from information_schema.columns where table_schema = 'public' and table_name = $1 order by 1",
    [table]
  );
  return r.rows.map(x => x.column_name);
}

/** Tables, columns with type and null rule, constraints with definition, indexes with definition. */
async function snapshot() {
  const cols = await db.query(`select table_name || '.' || column_name || ' ' || data_type || ' ' || is_nullable as s
    from information_schema.columns where table_schema = 'public' order by 1`);
  const cons =
    await db.query(`select conrelid::regclass::text || ' ' || conname || ' ' || pg_get_constraintdef(oid) as s
    from pg_constraint where connamespace = 'public'::regnamespace order by 1`);
  const idx = await db.query("select indexdef as s from pg_indexes where schemaname = 'public' order by 1");
  return [...cols.rows, ...cons.rows, ...idx.rows].map(x => x.s);
}

async function insert(table, row) {
  const cols = Object.keys(row);
  const vals = cols.map(c => (row[c] !== null && typeof row[c] === "object" ? JSON.stringify(row[c]) : row[c]));
  await db.query(
    `insert into "${table}" (${cols.map(c => `"${c}"`).join(", ")}) values (${cols.map((_, i) => `$${i + 1}`).join(", ")})`,
    vals
  );
}

/** Runs good rows then the bad one inside a transaction that is always rolled back. */
async function expectRefused(constraint, good, bad) {
  await db.query("begin");
  try {
    for (const [t, r] of good) await insert(t, r);
    await assert.rejects(insert(bad[0], bad[1]), (e: { constraint?: string; message: string }) => {
      assert.equal(e.constraint, constraint, `expected ${constraint}, got ${e.constraint ?? e.message}`);
      return true;
    });
  } finally {
    await db.query("rollback");
  }
}

const T = "2026-12-03T08:00:00Z";
const ROWS = {
  pipeline_entry: (o = {}) => ({
    id: "pe-1",
    person_id: "p-1",
    need_id: "n-1",
    member_id: "b-1",
    stage: "Sourced",
    stage_dates: {},
    interview_at: null,
    notes: null,
    sample: true,
    ...o
  }),
  decision: (o = {}) => ({
    id: "d-1",
    need_id: "n-1",
    person_id: "p-1",
    member_id: "b-1",
    at: T,
    sample: true,
    kind: "keep",
    reason: null,
    ...o
  }),
  message: (o = {}) => ({
    id: "m-1",
    connection_id: "c-1",
    thread_id: "t-1",
    text: "Hello",
    at: T,
    sample: true,
    direction: "out",
    send_mode: "dry run",
    provider_message_id: null,
    ...o
  }),
  connection_event: (o = {}) => ({
    id: "ce-1",
    connection_id: "c-1",
    reason: null,
    at: T,
    sample: true,
    kind: "connected",
    detail: null,
    ...o
  }),
  pair_answer: (o = {}) => ({
    id: "pa-1",
    need_id: "n-1",
    person_a_id: "p-1",
    person_b_id: "p-2",
    pick: "a",
    member_id: "b-1",
    at: T,
    sample: true,
    ...o
  }),
  application: (o = {}) => ({
    id: "a-1",
    person_id: "p-1",
    unit: null,
    years_experience: 4,
    seniority: "Junior",
    source: "website form",
    arrived_at: T,
    taken: null,
    sample: true,
    ...o
  }),
  crm_record: (o = {}) => ({
    id: "br-1",
    kind: "consultant",
    name: "Ada Invented",
    unit: null,
    bench_end: null,
    last_interview: null,
    interview_notes: null,
    recorded_at: null,
    sample: true,
    ...o
  }),
  search_job: (o = {}) => ({
    id: "sj-1",
    need_id: "n-1",
    started_by: "b-1",
    status: "running",
    profiles_done: 0,
    failure_reason: null,
    started_at: T,
    sample: true,
    ...o
  }),
  rule_of_contact: (o = {}) => ({
    id: "rc-1",
    target: { kind: "person", personId: "p-1" },
    reason: "Asked not to",
    scope: "firm",
    team_id: null,
    set_by: "b-1",
    at: T,
    sample: true,
    ...o
  }),
  person_merge: (o = {}) => ({
    id: "pm-1",
    winner_person_id: "p-1",
    merged_person_id: "p-2",
    facts_kept: [],
    by: "b-1",
    at: T,
    undone: false,
    sample: true,
    ...o
  }),
  evaluation: (o = {}) => ({
    id: "e-1",
    need_id: "n-1",
    person_id: "p-1",
    marks: [],
    traits: [],
    factor_marks: Array(8).fill({ factor: "experience", mark: null, basisLine: null }),
    reason_line: "",
    computed_at: T,
    sample: true,
    ...o
  }),
  campaign_run: (o = {}) => ({
    id: "cr-1",
    campaign_id: "ca-1",
    at: T,
    people_found: 3,
    new_people: 2,
    asked: null,
    missed: null,
    failure_reason: null,
    sample: true,
    ...o
  }),
  campaign_member: (o = {}) => ({
    id: "cb-1",
    campaign_id: "ca-1",
    member_id: "b-1",
    is_owner: true,
    sample: true,
    ...o
  })
};

describe("Migrations", () => {
  before(async () => {
    adminUrl = process.env.DATABASE_URL;
    assert.ok(adminUrl, "DATABASE_URL is not set: these tests need the local Postgres");
    checkTarget(adminUrl); // throws unless 127.0.0.1 or localhost
    scratch = await testScratchDb({ adminUrl, prefix: "ms_scratch_mig_" });
    scratchName = scratch.name;
    scratchUrl = scratch.url;
    db = new pg.Client({ connectionString: scratchUrl });
    await db.connect();
  });

  after(async () => {
    try {
      if (db) await db.end();
    } finally {
      await scratch?.drop();
    }
  });

  it("refuses a host other than 127.0.0.1 or localhost, before any connection", () => {
    const r = run("status", "postgres://app@db.example.invalid:5432/app");
    assert.equal(r.code, 2, r.err);
    assert.match(r.err, /refused: host db\.example\.invalid is not 127\.0\.0\.1 or localhost/);
    const s = run("up", "postgres://app@localhost:54329/app?host=/tmp");
    assert.equal(s.code, 2, s.err);
    assert.match(s.err, /refused: host \(set by \?host=\)/);
  });

  it("starts from an empty database: status reads 0 of 7 and creates nothing", async () => {
    assert.deepEqual(await tables(), []);
    const r = run("status");
    assert.equal(r.code, 0, r.err);
    assert.equal(r.lines.at(-1), `0 of ${SCRIPTS} applied`);
    assert.deepEqual(await tables(), []);
  });

  it("up applies the seven scripts in order and creates every table of the map", async () => {
    const r = run("up");
    assert.equal(r.code, 0, r.err);
    assert.deepEqual(r.lines.slice(1), [
      ...ORDER.map(n => `${n}  applied`),
      `${SCRIPTS} of ${SCRIPTS} applied (${SCRIPTS} new)`
    ]);
    assert.deepEqual(await tables(), [...ALL_TABLES, "app_migration"].sort());
    const ledger = await db.query("select id, name from app_migration order by id");
    assert.deepEqual(
      ledger.rows.map(x => x.name),
      ORDER
    );
  });

  it("a second up changes nothing", async () => {
    const before = await snapshot();
    const ledgerBefore = (await db.query("select id, checksum, applied_at from app_migration order by id")).rows;
    const r = run("up");
    assert.equal(r.code, 0, r.err);
    assert.deepEqual(r.lines.slice(1), [
      ...ORDER.map(n => `${n}  already applied`),
      `${SCRIPTS} of ${SCRIPTS} applied (0 new)`
    ]);
    assert.deepEqual(await snapshot(), before);
    assert.deepEqual(
      (await db.query("select id, checksum, applied_at from app_migration order by id")).rows,
      ledgerBefore
    );
  });

  it("every record of records.ts has its table, with exactly one column per field", async () => {
    const schemas = { ...RECORD_SCHEMAS, ...TECHNICAL_SCHEMAS };
    assert.equal(Object.keys(RECORD_SCHEMAS).length, 49);
    const covered = new Set();
    for (const [record, schema] of Object.entries(schemas)) {
      const table = tableOf(record);
      if (LEFT_OUT.has(table)) continue;
      covered.add(table);
      const want = fieldsOf(schema).flatMap(columnOf).sort();
      assert.deepEqual(await columnsOf(table), want, `table ${table} (record ${record})`);
    }
    assert.deepEqual(
      [...covered].sort(),
      ALL_TABLES.filter(t => !NOT_RECORDS.has(t)).sort(),
      "a table with no record, or a record with no table"
    );
    assert.ok(!(await columnsOf("person")).includes("last_contact_at"), "invariant 2");
    assert.ok(!(await columnsOf("evaluation")).some(c => c.includes("score")), "invariant 3");
  });

  it("search_job exists and message.send_mode takes 'dry run' and 'live' only", async () => {
    assert.deepEqual(await columnsOf("search_job"), [
      "failure_reason",
      "id",
      "need_id",
      "profiles_done",
      "sample",
      "started_at",
      "started_by",
      "status"
    ]);
    await db.query("begin");
    try {
      await insert("message", ROWS.message());
      await insert("message", ROWS.message({ id: "m-2", send_mode: "live", provider_message_id: "u-2" }));
      await insert(
        "message",
        ROWS.message({ id: "m-3", direction: "in", send_mode: null, provider_message_id: "u-3" })
      );
      const modes = await db.query("select send_mode from message order by id");
      assert.deepEqual(
        modes.rows.map(x => x.send_mode),
        ["dry run", "live", null]
      );
    } finally {
      await db.query("rollback");
    }
    // Another word is refused (both the word-list check and invariant 5 refuse it; Postgres names either).
    await db.query("begin");
    try {
      await assert.rejects(insert("message", ROWS.message({ send_mode: "draft" })), (e: { constraint?: string }) =>
        ["message_send_mode_check", "message_direction_mode_check"].includes(String(e.constraint))
      );
    } finally {
      await db.query("rollback");
    }
    // The word list itself is one named check holding exactly the two words.
    const def = await db.query(
      "select pg_get_constraintdef(oid) as d from pg_constraint where conname = 'message_send_mode_check'"
    );
    assert.equal(def.rows.length, 1);
    assert.deepEqual([...def.rows[0].d.matchAll(/'([^']+)'::text/g)].map(m => m[1]).sort(), ["dry run", "live"]);
  });

  it("the invariants hold as named constraints", async () => {
    await expectRefused(
      "pipeline_entry_person_need_key",
      [["pipeline_entry", ROWS.pipeline_entry()]],
      ["pipeline_entry", ROWS.pipeline_entry({ id: "pe-2" })]
    );
    await expectRefused("pipeline_entry_stage_check", [], ["pipeline_entry", ROWS.pipeline_entry({ stage: "Won" })]);
    await expectRefused("decision_skip_reason", [], ["decision", ROWS.decision({ kind: "skip" })]);
    await expectRefused("message_direction_mode_check", [], ["message", ROWS.message({ provider_message_id: "u-1" })]);
    await expectRefused(
      "message_direction_mode_check",
      [],
      ["message", ROWS.message({ direction: "in", send_mode: null })]
    );
    await expectRefused("message_direction_mode_check", [], ["message", ROWS.message({ send_mode: "live" })]);
    await expectRefused(
      "connection_event_detail_check",
      [],
      ["connection_event", ROWS.connection_event({ kind: "test passed" })]
    );
    await expectRefused(
      "connection_event_detail_check",
      [],
      ["connection_event", ROWS.connection_event({ detail: { reads: [] } })]
    );
    await expectRefused("pair_answer_two_people", [], ["pair_answer", ROWS.pair_answer({ person_b_id: "p-1" })]);
    await expectRefused("application_sample_check", [], ["application", ROWS.application({ sample: false })]);
    await expectRefused("crm_record_sample_check", [], ["crm_record", ROWS.crm_record({ sample: false })]);
    await expectRefused("search_job_failure_reason_check", [], ["search_job", ROWS.search_job({ status: "failed" })]);
    await expectRefused(
      "search_job_failure_reason_check",
      [],
      ["search_job", ROWS.search_job({ failure_reason: "x" })]
    );
    await expectRefused("rule_of_contact_team_check", [], ["rule_of_contact", ROWS.rule_of_contact({ scope: "team" })]);
    await expectRefused(
      "person_merge_two_people",
      [],
      ["person_merge", ROWS.person_merge({ merged_person_id: "p-1" })]
    );
    await expectRefused("evaluation_factor_marks_shape", [], ["evaluation", ROWS.evaluation({ factor_marks: [] })]);
    await expectRefused("campaign_run_counts_check", [], ["campaign_run", ROWS.campaign_run({ new_people: 4 })]);
    await expectRefused(
      "campaign_member_one_owner_key",
      [["campaign_member", ROWS.campaign_member()]],
      ["campaign_member", ROWS.campaign_member({ id: "cb-2", member_id: "b-2" })]
    );
    await expectRefused(
      "crm_person_id_shape",
      [],
      ["crm_person", { id: "candidate:7", kind: "candidate", crm_id: "8" }]
    );
    await expectRefused(
      "pipeline_entry_stage_check",
      [],
      ["pipeline_entry", ROWS.pipeline_entry({ stage: "In the copy" })]
    );
    await expectRefused(
      "member_identity_key",
      [
        [
          "member",
          {
            id: "m-1",
            identity: "a@example.com",
            identity_kind: "local",
            name: "Ada Invented",
            unit: null,
            sample: true
          }
        ]
      ],
      [
        "member",
        { id: "m-2", identity: "a@example.com", identity_kind: "local", name: "Ada Invented", unit: null, sample: true }
      ]
    );
    // and the good rows of each are accepted
    await db.query("begin");
    try {
      for (const [t, make] of Object.entries(ROWS)) await insert(t, make());
    } finally {
      await db.query("rollback");
    }
  });

  it("0009 gives who was removed long ago their 30 days from now, and leaves the others as they are", async () => {
    for (const step of ["0011", "0010", "0009"]) assert.equal(run("down").code, 0, step);
    const line = (id: string, removed_at: string | null) =>
      insert("crm_person", { id: `candidate:${id}`, kind: "candidate", crm_id: id, removed_at });
    await line("gone", "2020-01-02T00:00:00Z");
    await line("here", null);
    assert.equal(run("up").code, 0);
    const { rows } = await db.query(
      "select crm_id, removed_at > now() - interval '5 minutes' as fresh, missing_since, erased_at from crm_person order by 1"
    );
    assert.deepEqual(rows, [
      { crm_id: "gone", fresh: true, missing_since: null, erased_at: null },
      { crm_id: "here", fresh: null, missing_since: null, erased_at: null }
    ]);
    await db.query("delete from crm_person");
  });

  it("0010 leaves who was here with no word on e-mail or calls, and indexes only who opted out of e-mail", async () => {
    for (const step of ["0011", "0010"]) assert.equal(run("down").code, 0, step);
    await insert("crm_person", { id: "candidate:here", kind: "candidate", crm_id: "here" });
    assert.equal(run("up").code, 0);
    const { rows } = await db.query("select no_email, no_calls, do_not_contact from crm_person");
    assert.deepEqual(rows, [{ no_email: null, no_calls: null, do_not_contact: false }]);
    const index = await db.query("select indexdef from pg_indexes where indexname = 'crm_person_no_email'");
    assert.match(index.rows[0].indexdef, /\(id\) WHERE no_email$/);
    await db.query("delete from crm_person");
  });

  it("0011 is not reversed while it holds an opt-out: it is a promise made to a person", async () => {
    await insert("file_opt_out", { import_id: "0a1b2c3d", key: "mail:ann@example.com" });
    const r = run("down");
    assert.equal(r.code, 1, r.out);
    assert.match(r.err, /refused: reversing 0011_file_opt_out would delete data in file_opt_out \(1 rows\)/);
    await db.query("delete from file_opt_out");
  });

  it("down refuses to reverse a script whose table holds a row, and changes nothing", async () => {
    for (const step of ["0011", "0010", "0009"]) assert.equal(run("down").code, 0, step);
    await insert("verification", { id: "v-1", identifier: "x", value: "x", expiresAt: T });
    try {
      const before = await snapshot();
      const r = run("down");
      assert.equal(r.code, 1, r.out);
      assert.match(r.err, /refused: reversing 0008_sign_in_accounts would delete data in verification \(1 rows\)/);
      assert.deepEqual(await snapshot(), before);
      assert.equal(run("status").lines.at(-1), `${SCRIPTS - 3} of ${SCRIPTS} applied`);
    } finally {
      await db.query("delete from verification where id = 'v-1'");
      run("up");
    }
  });

  it("up refuses when an applied script's file changed; status flags it", async () => {
    await db.query("update app_migration set checksum = 'tampered' where id = '0003'");
    try {
      const r = run("up");
      assert.equal(r.code, 1, r.out);
      assert.match(r.err, /refused: 0003_campaigns_pipeline: its up file changed after it was applied/);
      const s = run("status");
      assert.match(s.out, /0003_campaigns_pipeline {2}applied \S+ {2}CHANGED SINCE APPLIED/);
    } finally {
      const real = listScripts().find(x => x.id === "0003").checksum;
      await db.query("update app_migration set checksum = $1 where id = '0003'", [real]);
    }
  });

  it("each script reverses: up, down, up, and down removes exactly its own tables", async () => {
    const full = await snapshot();
    for (let k = ORDER.length - 1; k >= 0; k -= 1) {
      const name = ORDER[k];
      const before = await tables();
      for (const t of EXPECTED[name]) assert.ok(before.includes(t), `${t} present before reversing ${name}`);
      const r = run("down");
      assert.equal(r.code, 0, r.err);
      assert.equal(r.lines[1], `${name}  reversed (${EXPECTED[name].length} tables dropped)`);
      assert.equal(r.lines.at(-1), `${k} of ${SCRIPTS} applied`);
      const after = await tables();
      assert.deepEqual(
        after,
        before.filter(t => !EXPECTED[name].includes(t)),
        `down of ${name}`
      );
      assert.equal(run("status").lines.at(-1), `${k} of ${SCRIPTS} applied`);
    }
    assert.deepEqual(await tables(), ["app_migration"]);
    assert.equal(run("down").lines.at(-1), `nothing to reverse: 0 of ${SCRIPTS} applied`);
    const r = run("up");
    assert.equal(r.code, 0, r.err);
    assert.equal(r.lines.at(-1), `${SCRIPTS} of ${SCRIPTS} applied (${SCRIPTS} new)`);
    assert.deepEqual(await snapshot(), full, "the schema after up, down, up equals the first one");
    assert.equal(run("status").lines.at(-1), `${SCRIPTS} of ${SCRIPTS} applied`);
  });
});
