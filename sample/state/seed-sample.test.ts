/* Invented data only: the tests of the sample documents (sample/state/*.json) and of scripts/seed-sample.ts.
   node --test sample/state/seed-sample.test.ts
   The database part makes its own scratch database ms_scratch_sample_data_t<pid> on the server DATABASE_URL names,
   runs the script twice and drops it; it is skipped, with the reason, when that server does not answer. */

import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import pg from "pg";
import { pageVersions } from "../../journeys/lib/plant.ts";
import { daysFrom, movedBy, SAMPLE_DAY } from "../../scripts/seed-sample.ts";
import { testDatabaseUrl } from "../../server/app/db/test-server.ts";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..", "..");
const SCRIPT = path.join(ROOT, "scripts", "seed-sample.ts");
const files = readdirSync(HERE)
  .filter(f => f.endsWith(".json"))
  .sort();
type Thread = {
  status?: string;
  snooze?: unknown;
  archived?: unknown;
  replies?: unknown[];
  application?: unknown;
  msgs?: { by: unknown }[];
  who: string;
};
type Step = { ch: string; at: string; on: string };
type Run = { steps: { [i: string]: Step } };
const docs = Object.fromEntries(
  files.map(f => {
    const j = JSON.parse(readFileSync(path.join(HERE, f), "utf8"));
    return [j.key, j];
  })
);
const roster = JSON.parse(readFileSync(path.join(ROOT, "sample", "roster.json"), "utf8")).people;

test("every sample document names its key, says it is invented, and a page document carries the version the page reads", () => {
  const pv = pageVersions(ROOT);
  assert.ok(files.length >= 10, `sample/state holds ${files.length} documents`);
  for (const f of files) {
    const j = JSON.parse(readFileSync(path.join(HERE, f), "utf8"));
    assert.match(j.key ?? "", /^(@server\/)?[a-z0-9][a-z0-9._-]{0,79}$/, `${f}: key`);
    assert.equal(f, `${j.key.replace("@server/", "server.")}.json`, `${f}: the file is named after its key`);
    assert.match(j._format ?? "", /invented/i, `${f}: _format says the data is invented`);
    if (j.key.startsWith("@server/")) {
      assert.ok(j.value && typeof j.value === "object", `${f}: a server row holds value`);
      continue;
    }
    /* x.found.<k> is read by a built key (data.ts: ST.get("x.found." + k, null, XV)), at the version of every keep() of data.ts */
    /* needdoc.<key> is read by a built key too (need-doc.ts: ST.get("needdoc." + san(id), seed, 1)), at version 1 */
    if (/^needdoc\.[a-z0-9_-]+$/.test(j.key)) {
      assert.equal(j.v, 1, `${f}: version of a need's document`);
      assert.ok(j.d && Array.isArray(j.d.blocks), `${f}: blocks`);
      continue;
    }
    const asked = /^x\.found\.\d+$/.test(j.key) ? "x.needs" : j.key;
    assert.ok(pv.has(asked), `${f}: the page reads no document ${j.key}`);
    assert.deepEqual(j.v, pv.get(asked), `${f}: version`);
    assert.ok(j.d !== undefined, `${f}: d`);
  }
});

test("the sample: 10 roster people marked sample, one open need named Data engineer with 4 criteria, one sequence, replies waiting, one application, notes, one duplicate pair", () => {
  const data = docs.data.d;
  assert.equal(data.people.length, 10);
  assert.deepEqual(data.people.map(p => p.name).sort(), roster.map(p => p.name).sort());
  assert.ok(data.people.every(p => p.sample === true));
  assert.equal(data.criteria.length, 4);
  for (const part of ["note", "need", "criteria", "people", "factors", "home"]) assert.ok(part in data, `data.${part}`);
  const needs = docs["x.needs"].d;
  assert.equal(needs.length, 1);
  assert.equal(needs[0].state, "open");
  assert.match(needs[0].need, /Data engineer/);
  assert.equal(needs[0].client, data.need.client);
  assert.equal(needs[0].found, 10);
  assert.equal(docs["x.sequences"].d.list.length, 1);
  assert.equal(docs["x.sequences"].d.enrolled[docs["x.sequences"].d.list[0].id].length >= 3, true);
  const threads = Object.values<Thread>(docs["x.inbox"].d.c);
  assert.ok(threads.filter(t => t.status === "waiting" && !t.snooze && !t.archived).length >= 2);
  assert.ok(threads.some(t => (t.replies ?? []).length > 0));
  assert.equal(threads.filter(t => t.application).length, 1);
  assert.ok(Object.keys(docs["ui.person"].d.notes).length >= 2);
  assert.equal(Object.keys(docs).filter(k => k.startsWith("@server/crm-doubles.p.")).length, 1);
  assert.ok(docs["x.searches"].d.length >= 1 && docs["x.searches"].d.every(s => s.need === 0));
  assert.equal(Object.keys(docs["x.found.0"].d).length, 10);
});

test("no sample document holds a protected trait, a picture, an outside service's name or a non-reserved address", () => {
  for (const f of files) {
    const text = readFileSync(path.join(HERE, f), "utf8");
    assert.doesNotMatch(
      text,
      /"(gender|sex|birth\w*|birthYear|age|dob|religion|origin|health)"\s*:/i,
      `${f}: protected trait`
    );
    assert.doesNotMatch(text, /"picture"\s*:\s*"/, `${f}: picture`);
    assert.doesNotMatch(text, /linked\s*in|outlook|gmail|people data labs/i, `${f}: outside service`);
    for (const m of text.matchAll(/[\w.+-]+@([\w-]+\.)+[a-z]+/gi))
      assert.match(m[0], /@example\.test$/, `${f}: ${m[0]}`);
  }
});

const ADMIN = testDatabaseUrl("postgres");
const reach = async () => {
  const c = new pg.Client({ connectionString: ADMIN });
  try {
    await c.connect();
    return c;
  } catch (e) {
    return String(e.code ?? e.message);
  }
};
const admin = await reach();
const run = (...args) => execFileSync(process.execPath, [SCRIPT, ...args], { cwd: ROOT, encoding: "utf8" }).trim();

test("the seed writes the documents on an empty database, reports the figures, and a second run writes nothing", {
  skip: typeof admin === "string" ? `no database server: ${admin}` : false
}, async () => {
  assert.ok(typeof admin !== "string", "the test runs only when the server answered");
  const name = `ms_scratch_sample_data_t${process.pid}`;
  await admin.query(`drop database if exists ${name}`);
  await admin.query(`create database ${name}`);
  try {
    const first = run("--database", name, "--report");
    assert.match(first, new RegExp(`^seed-sample: wrote ${files.length} documents$`, "m"), first);
    assert.match(
      first,
      /^seed-sample report: open needs 1, people of the need 10, replies waiting [1-9]\d*, sequences 1, duplicate pairs 1$/m,
      first
    );
    const second = run("--database", name, "--report");
    assert.match(second, /^seed-sample: wrote nothing \(the database already holds the app's documents\)$/m, second);
    const db = new pg.Client({ connectionString: testDatabaseUrl(name) });
    await db.connect();
    try {
      const rows = (await db.query("select key, value, updated_by from app_state order by key")).rows;
      assert.equal(rows.filter(r => r.key !== "@server/sample-seeded").length, files.length);
      const data = rows.find(r => r.key === "data").value;
      assert.equal(data.v, 2);
      assert.equal(data.d.people.length, 10);
      assert.ok(rows.every(r => r.updated_by === "seed-sample"));
      assert.equal(
        rows.find(r => r.key === "x.searches").value.d[0].name.length > 0,
        true,
        "a search's name is written as name"
      );
      assert.equal(
        rows.find((r: { key: string }) => r.key === "x.needs").value.d[0].closes,
        movedBy(docs["x.needs"].d[0].closes, daysFrom(new Date())),
        "the need's closing day is moved to the day of the write"
      );
    } finally {
      await db.end();
    }
  } finally {
    await admin.query(`drop database if exists ${name}`);
  }
});

test("a database that already holds a page document is left as it is", {
  skip: typeof admin === "string" ? `no database server: ${admin}` : false
}, async () => {
  assert.ok(typeof admin !== "string", "the test runs only when the server answered");
  const name = `ms_scratch_sample_data_u${process.pid}`;
  await admin.query(`drop database if exists ${name}`);
  await admin.query(`create database ${name}`);
  try {
    const db = new pg.Client({ connectionString: testDatabaseUrl(name) });
    await db.connect();
    try {
      await db.query(
        "create table app_state (key text primary key, value jsonb not null, updated_at timestamptz not null default now(), updated_by text)"
      );
      await db.query("insert into app_state (key, value) values ('x.needs', $1)", [
        JSON.stringify({ v: "1.2", d: [] })
      ]);
      assert.match(run("--database", name), /wrote nothing/);
      assert.equal((await db.query("select count(*)::int as n from app_state")).rows[0].n, 1);
    } finally {
      await db.end();
    }
  } finally {
    await admin.query(`drop database if exists ${name}`);
  }
});

test.after(async () => {
  if (typeof admin !== "string") await admin.end();
});

test("the sample's dates move from its own day to the day of the write, each in the form it was written", () => {
  const days = daysFrom(new Date("2026-12-22T15:00:00Z"));
  assert.equal(days, 14);
  assert.equal(daysFrom(new Date(`${SAMPLE_DAY}T12:00:00Z`)), 0);
  assert.equal(daysFrom(new Date("2026-12-21T23:30:00Z")), 14, "00:30 in Brussels is the next day there");
  assert.equal(daysFrom(new Date("2026-12-22T04:30:00Z"), "America/New_York"), 13, "23:30 the day before there");
  assert.equal(daysFrom(new Date("2026-12-21T15:30:00Z"), "Asia/Tokyo"), 14, "00:30 the day after there");
  for (const [was, now] of [
    ["2026-12-07T07:00:00.000Z", "2026-12-21T07:00:00.000Z"],
    ["2026-12-01T07:00:00Z", "2026-12-15T07:00:00Z"],
    ["2026-12-07", "2026-12-21"],
    ["18 December", "1 January"],
    ["Once, 2 December", "Once, 16 December"],
    ["09:00", "09:00"],
    ["Today", "Today"],
    ["available from February", "available from February"]
  ])
    assert.equal(movedBy(was, days), now, was);
  assert.deepEqual(
    movedBy({ a: ["3 January"], n: 5 }, -30),
    { a: ["4 December"], n: 5 },
    "a day of January is of the next year"
  );
  assert.equal(movedBy("18 December", 0), "18 December");
});

test("each step of the sample sequence holds its message, not the key of a text", () => {
  for (const step of docs["x.sequences"].d.list[0].steps)
    for (const text of [step.b, step.subj ?? "a subject"]) assert.match(text, / /, text);
});

test("the sample sequence's runs are in the sequences job's shape, and the people who wrote back in the Inbox are stopped as replied", () => {
  const { list, enrolled, runs } = docs["x.sequences"].d;
  const seq = list[0];
  assert.deepEqual(Object.keys(runs), [seq.id], "runs[<sequence>][<person>] (server/app/schedule/sequences.ts)");
  const mine = runs[seq.id];
  for (const [person, run] of Object.entries<Run>(mine)) {
    assert.ok(enrolled[seq.id].includes(person), `${person} is enrolled`);
    for (const [i, step] of Object.entries<Step>(run.steps)) {
      assert.equal(step.ch, seq.steps[Number(i)].ch, `${person} step ${i}: the channel of the sequence's step`);
      assert.match(step.at, /^\d{2}:\d{2}$/, `${person} step ${i}: at is the hour`);
      assert.ok(!Number.isNaN(Date.parse(step.on)), `${person} step ${i}: on is the day it went`);
    }
  }
  const sent = Object.values<Run>(mine).reduce((n, r) => n + Object.keys(r.steps).length, 0);
  assert.equal(sent, seq.sent, "the steps recorded are the sequence's sent");
  const wrote = Object.values<Thread>(docs["x.inbox"].d.c)
    .filter(t => (t.msgs ?? []).some((m: { by: unknown }) => m.by === "them"))
    .map(t => t.who.replace(/^id:/, ""))
    .filter(p => enrolled[seq.id].includes(p))
    .sort();
  const stopped = Object.keys(mine)
    .filter(p => mine[p].stopped === "replied")
    .sort();
  assert.deepEqual(stopped, wrote);
  assert.equal(seq.replied, stopped.length);
});
