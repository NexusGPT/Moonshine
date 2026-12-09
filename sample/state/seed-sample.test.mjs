/* Invented data only: the tests of the sample documents (sample/state/*.json) and of scripts/seed-sample.mjs.
   node --test sample/state/seed-sample.test.mjs
   The database part makes its own scratch database ms_scratch_sample_data_t<pid> on postgres://atlas@127.0.0.1:54329,
   runs the script twice and drops it; it is skipped, with the reason, when that server does not answer. */

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { execFileSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";
import { pageVersions } from "../../journeys/lib/plant.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..", "..");
const SCRIPT = path.join(ROOT, "scripts", "seed-sample.mjs");
const files = readdirSync(HERE).filter((f) => f.endsWith(".json")).sort();
const docs = Object.fromEntries(files.map((f) => { const j = JSON.parse(readFileSync(path.join(HERE, f), "utf8")); return [j.key, j]; }));
const roster = JSON.parse(readFileSync(path.join(ROOT, "sample", "roster.json"), "utf8")).people;

test("every sample document names its key, says it is invented, and a page document carries the version the page reads", () => {
  const pv = pageVersions(ROOT);
  assert.ok(files.length >= 10, `sample/state holds ${files.length} documents`);
  for (const f of files) {
    const j = JSON.parse(readFileSync(path.join(HERE, f), "utf8"));
    assert.match(j.key ?? "", /^(@server\/)?[a-z0-9][a-z0-9._-]{0,79}$/, `${f}: key`);
    assert.equal(f, `${j.key.replace("@server/", "server.")}.json`, `${f}: the file is named after its key`);
    assert.match(j._format ?? "", /invented/i, `${f}: _format says the data is invented`);
    if (j.key.startsWith("@server/")) { assert.ok(j.value && typeof j.value === "object", `${f}: a server row holds value`); continue; }
    /* x.found.<k> is read by a built key (data.js: ST.get("x.found." + k, null, XV)), at the version of every keep() of data.js */
    /* needdoc.<key> is read by a built key too (need-doc.js: ST.get("needdoc." + san(id), seed, 1)), at version 1 */
    if (/^needdoc\.[a-z0-9_-]+$/.test(j.key)) { assert.equal(j.v, 1, `${f}: version of a need's document`); assert.ok(j.d && Array.isArray(j.d.blocks), `${f}: blocks`); continue; }
    const asked = /^x\.found\.\d+$/.test(j.key) ? "x.needs" : j.key;
    assert.ok(pv.has(asked), `${f}: the page reads no document ${j.key}`);
    assert.deepEqual(j.v, pv.get(asked), `${f}: version`);
    assert.ok(j.d !== undefined, `${f}: d`);
  }
});

test("the sample: 10 roster people marked sample, one open need named Data engineer with 6 criteria (2 must, 4 scored weighing 100), one sequence, replies waiting, one application, notes, one duplicate pair", () => {
  const data = docs.data.d;
  assert.equal(data.people.length, 10);
  assert.deepEqual(data.people.map((p) => p.name).sort(), roster.map((p) => p.name).sort());
  assert.ok(data.people.every((p) => p.sample === true));
  assert.equal(data.criteria.length, 6);
  assert.equal(data.criteria.filter((c) => c.kind === "must").length, 2, "2 must-have criteria");
  const W = docs["x.model"].d.w; assert.equal(Object.values(W).reduce((a, b) => a + b, 0), 100, "the 4 scored criteria weigh 100");
  for (const part of ["note", "need", "criteria", "people", "factors", "home"]) assert.ok(part in data, `data.${part}`);
  const needs = docs["x.needs"].d;
  assert.equal(needs.length, 1);
  assert.equal(needs[0].state, "open");
  assert.match(needs[0].need, /Data engineer/);
  assert.equal(needs[0].client, data.need.client);
  assert.equal(needs[0].found, 10);
  assert.equal(docs["x.sequences"].d.list.length, 1);
  assert.equal(docs["x.sequences"].d.enrolled[docs["x.sequences"].d.list[0].id].length >= 3, true);
  const threads = Object.values(docs["x.inbox"].d.c);
  assert.ok(threads.filter((t) => t.status === "waiting" && !t.snooze && !t.archived).length >= 2);
  assert.ok(threads.some((t) => (t.replies ?? []).length > 0));
  assert.equal(threads.filter((t) => t.application).length, 1);
  assert.ok(Object.keys(docs["ui.person"].d.notes).length >= 2);
  assert.equal(Object.keys(docs).filter((k) => k.startsWith("@server/crm-doubles.p.")).length, 1);
  assert.ok(docs["x.searches"].d.length >= 1 && docs["x.searches"].d.every((s) => s.need === 0));
  assert.equal(Object.keys(docs["x.found.0"].d).length, 10);
});

test("no sample document holds a protected trait, a picture, an outside service's name or a non-reserved address", () => {
  for (const f of files) {
    const text = readFileSync(path.join(HERE, f), "utf8");
    assert.doesNotMatch(text, /"(gender|sex|birth\w*|birthYear|age|dob|religion|origin|health)"\s*:/i, `${f}: protected trait`);
    assert.doesNotMatch(text, /"picture"\s*:\s*"/, `${f}: picture`);
    assert.doesNotMatch(text, /linked\s*in|outlook|gmail|people data labs/i, `${f}: outside service`);
    for (const m of text.matchAll(/[\w.+-]+@([\w-]+\.)+[a-z]+/gi)) assert.match(m[0], /@example\.test$/, `${f}: ${m[0]}`);
  }
});

const ADMIN = "postgres://atlas@127.0.0.1:54329/postgres";
const reach = async () => { const c = new pg.Client({ connectionString: ADMIN }); try { await c.connect(); return c; } catch (e) { return String(e.code ?? e.message); } };
const admin = await reach();
const run = (...args) => execFileSync(process.execPath, [SCRIPT, ...args], { cwd: ROOT, encoding: "utf8" }).trim();

test("the seed writes the documents on an empty database, reports the figures, and a second run writes nothing", { skip: typeof admin === "string" ? `no database server: ${admin}` : false }, async () => {
  const name = `ms_scratch_sample_data_t${process.pid}`;
  await admin.query(`drop database if exists ${name}`);
  await admin.query(`create database ${name}`);
  try {
    const first = run("--database", name, "--report");
    assert.match(first, new RegExp(`^seed-sample: wrote ${files.length} documents$`, "m"), first);
    assert.match(first, /^seed-sample report: open needs 1, people of the need 10, replies waiting [1-9]\d*, sequences 1, duplicate pairs 1$/m, first);
    const second = run("--database", name, "--report");
    assert.match(second, /^seed-sample: wrote nothing \(the database already holds the app's documents\)$/m, second);
    const db = new pg.Client({ connectionString: `postgres://atlas@127.0.0.1:54329/${name}` });
    await db.connect();
    try {
      const rows = (await db.query("select key, value, updated_by from app_state order by key")).rows;
      assert.equal(rows.filter((r) => r.key !== "@server/sample-seeded").length, files.length);
      const data = rows.find((r) => r.key === "data").value;
      assert.equal(data.v, 2);
      assert.equal(data.d.people.length, 10);
      assert.ok(rows.every((r) => r.updated_by === "seed-sample"));
      assert.equal(rows.find((r) => r.key === "x.searches").value.d[0].name.length > 0, true, "a search's name is written as name");
    } finally { await db.end(); }
  } finally {
    await admin.query(`drop database if exists ${name}`);
  }
});

test("a database that already holds a page document is left as it is", { skip: typeof admin === "string" ? `no database server: ${admin}` : false }, async () => {
  const name = `ms_scratch_sample_data_u${process.pid}`;
  await admin.query(`drop database if exists ${name}`);
  await admin.query(`create database ${name}`);
  try {
    const db = new pg.Client({ connectionString: `postgres://atlas@127.0.0.1:54329/${name}` });
    await db.connect();
    try {
      await db.query("create table app_state (key text primary key, value jsonb not null, updated_at timestamptz not null default now(), updated_by text)");
      await db.query("insert into app_state (key, value) values ('x.needs', $1)", [JSON.stringify({ v: "1.2", d: [] })]);
      assert.match(run("--database", name), /wrote nothing/);
      assert.equal((await db.query("select count(*)::int as n from app_state")).rows[0].n, 1);
    } finally { await db.end(); }
  } finally {
    await admin.query(`drop database if exists ${name}`);
  }
});

test.after(async () => { if (typeof admin !== "string") await admin.end(); });
