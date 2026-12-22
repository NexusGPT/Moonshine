/* Never open by absence: a start that cannot hand over a sign-in connector does not listen. It ends with a plain
   message and a non-zero exit. Three cases, each with settings of tests/fixtures (invented data):
   the settings name a sign-in connector that does not exist; they name none; the named one fails to load (the
   planted connector server/connectors/fixtures/planted/crm-throws, whose module throws, named as the sign-in one).
   A free port (start-server.mjs; round 3 of the hardening: before, the fixed port 4052); no database (DATABASE_URL unset). */

import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { startServer, stopServer, freePort } from "./start-server.mjs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { testDatabaseUrl } from "../../db/test-server.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "../../../..");
const SERVER = path.join(ROOT, "server/server.mjs");
const P = String(await freePort());
const LISTENED = new RegExp(` on :${P}`);

function start(settings) {
  const env = { ...process.env, PORT: P, MOONSHINE_SETTINGS: path.join(HERE, "fixtures", settings) };
  for (const k of ["DATABASE_URL", "APP_TWIN", "MOONSHINE_LISTEN", "MOONSHINE_TEST_HOOKS", "NODE_ENV"]) delete env[k];
  return spawnSync(process.execPath, [SERVER], { cwd: ROOT, env, encoding: "utf8", timeout: 30_000 });
}

/** @type {[string, RegExp, string][]} */
const refused = [
  [
    "settings-signin-nowhere.yaml",
    /sign-in: no connector named nowhere/,
    "the settings name a sign-in connector that does not exist"
  ],
  ["settings-signin-none.yaml", /sign-in/, "the settings name no sign-in connector"],
  [
    "settings-signin-throws.yaml",
    /connector sign-in\/fixture-crm-throws did not load/,
    "the named sign-in connector fails to load"
  ]
];
for (const [settings, words, why] of refused) {
  test(`${why}: the start does not listen and exits non-zero with a plain message`, () => {
    const r = start(settings);
    const log = `${r.stdout}${r.stderr}`;
    assert.notEqual(r.status, 0, `exit ${r.status}: ${log.slice(0, 1500)}`);
    assert.equal(r.signal, null, `the start was still running after 30 s (signal ${r.signal}): it listened`);
    assert.doesNotMatch(log, LISTENED, "it listened");
    assert.match(log, words);
  });
}

for (const [why, db] of [
  ["a database that does not exist", testDatabaseUrl("ms_scratch_coreid_never_made")],
  ["a database server that does not answer", "postgres://app@127.0.0.1:1/ms_scratch_coreid_nowhere"]
]) {
  test(`${why}: the start does not listen and exits non-zero with a plain message`, () => {
    const env = { ...process.env, PORT: P, DATABASE_URL: db };
    for (const k of ["APP_TWIN", "MOONSHINE_LISTEN", "MOONSHINE_TEST_HOOKS", "NODE_ENV", "MOONSHINE_SETTINGS"])
      delete env[k];
    const r = spawnSync(process.execPath, [SERVER], { cwd: ROOT, env, encoding: "utf8", timeout: 30_000 });
    const log = `${r.stdout}${r.stderr}`;
    assert.notEqual(r.status, 0, `exit ${r.status}: ${log.slice(0, 1500)}`);
    assert.equal(r.signal, null, "it listened");
    assert.doesNotMatch(log, LISTENED, "it listened");
    assert.match(log, /the database (does not answer|does not exist)/);
  });
}

test("no database setting at all: the start does not listen and says in one sentence what to set", () => {
  const env = { ...process.env, PORT: P };
  for (const k of [
    "DATABASE_URL",
    "APP_TWIN",
    "MOONSHINE_LISTEN",
    "MOONSHINE_TEST_HOOKS",
    "NODE_ENV",
    "MOONSHINE_SETTINGS"
  ])
    delete env[k];
  const r = spawnSync(process.execPath, [SERVER], { cwd: ROOT, env, encoding: "utf8", timeout: 30_000 });
  const log = `${r.stdout}${r.stderr}`;
  assert.notEqual(r.status, 0, `exit ${r.status}: ${log.slice(0, 1500)}`);
  assert.equal(r.signal, null, "it listened");
  assert.doesNotMatch(log, LISTENED, "it listened");
  assert.match(log, /database: no database is set: set DATABASE_URL to a Postgres database/);
});

test("no database setting with the test switch: the server starts for tests and says so loudly", async () => {
  const env = { ...process.env, MOONSHINE_TEST_HOOKS: "1" };
  for (const k of ["DATABASE_URL", "APP_TWIN", "MOONSHINE_LISTEN", "NODE_ENV", "MOONSHINE_SETTINGS"]) delete env[k];
  const srv = await startServer({ serverFile: SERVER, root: ROOT, env: env, waitMs: 30_000 });
  const log = srv.output();
  try {
    assert.match(log, new RegExp(` on :${srv.port}`), log.slice(0, 1500));
    assert.match(log, /NO DATABASE under MOONSHINE_TEST_HOOKS=1/);
  } finally {
    await stopServer(srv.child);
  }
});

test("the settings name the fixture sign-in connector (a test part): without the test opening the start refuses and says so", () => {
  const r = start("settings-signin-fixture.yaml");
  const log = `${r.stdout}${r.stderr}`;
  assert.notEqual(r.status, 0, `exit ${r.status}: ${log.slice(0, 1500)}`);
  assert.equal(r.signal, null, "it listened");
  assert.doesNotMatch(log, LISTENED, "it listened");
  assert.match(log, /the settings name a test connector \(fixture\)/);
});

test("with the test opening (MOONSHINE_TEST_HOOKS=1) the fixture sign-in starts, said loudly", async () => {
  const env = {
    ...process.env,
    MOONSHINE_SETTINGS: path.join(HERE, "fixtures", "settings-signin-fixture.yaml"),
    MOONSHINE_TEST_HOOKS: "1"
  };
  for (const k of ["DATABASE_URL", "APP_TWIN", "MOONSHINE_LISTEN", "NODE_ENV"]) delete env[k];
  const srv = await startServer({ serverFile: SERVER, root: ROOT, env: env, waitMs: 30_000 });
  const log = srv.output();
  try {
    assert.match(log, new RegExp(` on :${srv.port}`), log.slice(0, 1500));
    assert.match(log, /TEST SIGN-IN CONNECTOR \(fixture\) under MOONSHINE_TEST_HOOKS=1/);
  } finally {
    await stopServer(srv.child);
  }
});
