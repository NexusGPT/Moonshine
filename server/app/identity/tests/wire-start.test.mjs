/* The real start (node server/server.mjs) on an EMPTY scratch database, with settings that pick the sample connectors
   and the timer (a copy of moonshine.settings.yaml with those lines changed, in a temporary folder):
   - the sample data (scripts/seed-sample.mjs) is written at the first start, and a second start writes nothing;
   - the timer of the settings is started with the job registry's jobs and calls one at its first due time (the next
     whole minute: every_minutes 1);
   - GET / opens the app's first page.
   A free port of its own (start-server.mjs). Scratch database ms_scratch_wire_server_s<pid><hex>, made from
   DATABASE_URL, dropped at the end. Every document written is the invented sample of sample/state. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { mkdtempSync, readFileSync, writeFileSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import { startServer, stopServer } from "./start-server.mjs";
import { sampleRows, MARK } from "../../../../scripts/seed-sample.mjs";

const pg = createRequire(import.meta.url)("pg");
const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "../../../..");
const SERVER = path.join(ROOT, "server/server.mjs");

/** @type {string} */
let settingsPath;
let adminUrl, name, url, dir, srv;

function cleanEnv(extra) {
  const e = { ...process.env, ...extra };
  for (const k of [
    "APP_TWIN",
    "MOONSHINE_LISTEN",
    "BETTER_AUTH_URL",
    "BETTER_AUTH_SECRET",
    "AUTH_SECRET",
    "MOONSHINE_TEST_HOOKS",
    "APP_MIGRATE_ALLOW_REMOTE",
    "NODE_ENV"
  ])
    if (!(k in (extra ?? {}))) delete e[k];
  return e;
}
const sampleSettings = () =>
  readFileSync(path.join(ROOT, "moonshine.settings.yaml"), "utf8")
    .replace(/^  crm: .*$/m, "  crm: sample")
    .replace(/^  people-search: .*$/m, "  people-search: sample")
    .replace(/^  messaging: .*$/m, "  messaging: dry-run")
    .replace(/^  scheduled-jobs: .*$/m, "  scheduled-jobs: timer")
    .replace(/^  every_minutes: .*$/m, "  every_minutes: 1");
async function q(sql, p = []) {
  const c = new pg.Client({ connectionString: url });
  await c.connect();
  try {
    return (await c.query(sql, p)).rows;
  } finally {
    await c.end();
  }
}
const start = () =>
  startServer({
    serverFile: SERVER,
    root: ROOT,
    env: cleanEnv({ DATABASE_URL: url, MOONSHINE_SETTINGS: settingsPath })
  });
const until = async (fn, ms) => {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    if (await fn()) return true;
    await new Promise(r => setTimeout(r, 250));
  }
  return false;
};

before(async () => {
  adminUrl = process.env.DATABASE_URL;
  assert.ok(adminUrl, "DATABASE_URL is not set: this test needs the local Postgres");
  name = `ms_scratch_wire_server_s${process.pid}${randomBytes(3).toString("hex")}`;
  const u = new URL(adminUrl);
  u.pathname = `/${name}`;
  url = u.toString();
  const admin = new pg.Client({ connectionString: adminUrl });
  await admin.connect();
  await admin.query(`create database "${name}"`);
  await admin.end();
  dir = mkdtempSync(path.join(os.tmpdir(), "ms-wire-start-"));
  settingsPath = path.join(dir, "sample.settings.yaml");
  writeFileSync(settingsPath, sampleSettings());
  srv = await start();
});

after(async () => {
  if (srv?.child) await stopServer(srv.child);
  const admin = new pg.Client({ connectionString: adminUrl });
  await admin.connect();
  await admin.query(`drop database if exists "${name}" with (force)`);
  await admin.end();
  if (dir) rmSync(dir, { recursive: true, force: true });
});

test("the first start writes the sample data once", async () => {
  const want = [...sampleRows().map(r => r.key), MARK].sort();
  assert.match(srv.output(), new RegExp(`sample data: wrote ${want.length - 1} documents`), srv.output().slice(-3000));
  const keys = (await q("select key from app_state where key = any($1::text[])", [want])).map(r => r.key).sort();
  assert.deepEqual(keys, want);
});

test("GET / opens the app's first page", async () => {
  const r = await fetch(srv.base + "/", { redirect: "manual" });
  assert.equal(r.status, 200);
  assert.match(await r.text(), /\/app\/ui\/index\.html/);
  const page = await fetch(srv.base + "/app/ui/index.html");
  assert.equal(page.status, 200);
  assert.match(page.headers.get("content-type") ?? "", /text\/html/);
});

test("GET /brand/<file> answers a picture of the brand folder; any other name or file does not", async () => {
  const r = await fetch(srv.base + "/brand/mark-24.svg");
  assert.equal(r.status, 200);
  assert.equal(r.headers.get("content-type"), "image/svg+xml");
  assert.equal(await r.text(), readFileSync(path.join(ROOT, "brand/mark-24.svg"), "utf8"));
  for (const p of ["/brand/README.md", "/brand/..%2Fpackage.json", "/brand/tests/brand.test.mjs", "/brand/none.svg"]) {
    const x = await fetch(srv.base + p);
    const t = await x.text();
    assert.ok(!t.includes('"name"') && !t.includes("import "), p + " answered a file outside the brand pictures");
    assert.notEqual(x.headers.get("content-type"), "image/svg+xml", p);
  }
});

test("the timer of the settings is started with the jobs and calls one in the running server", {
  timeout: 120_000
}, async () => {
  assert.ok(
    await until(() => /scheduled jobs \(timer\): crm-copy, searches, sequences/.test(srv.output()), 10_000),
    srv.output().slice(-3000)
  );
  assert.ok(
    await until(() => /\[app:schedule\] (crm-copy|searches|sequences) (ok=|failed)/.test(srv.output()), 90_000),
    "no job was called: " + srv.output().slice(-3000)
  );
  const leases = await q(
    "select key, value->>'state' as state from app_state where left(key, 20) = '@server/timer-lease.'"
  );
  assert.ok(leases.length >= 1, "a lease document of a run");
});

test("a second start on the same database writes nothing", async () => {
  /* stopped before the first look, and started again with a timer that is not due: a job writes on its own (a step of the
     sample is sent in the sending hours), and only what the start itself writes is asked here */
  await stopServer(srv.child);
  writeFileSync(settingsPath, sampleSettings().replace("every_minutes: 1", "every_minutes: 1440"));
  const before = await q(
    "select key, updated_at::text as at from app_state where left(key, 1) <> '@' or key = $1 order by key",
    [MARK]
  );
  srv = await start();
  assert.match(srv.output(), /sample data: wrote nothing/, srv.output().slice(-3000));
  const again = await q(
    "select key, updated_at::text as at from app_state where left(key, 1) <> '@' or key = $1 order by key",
    [MARK]
  );
  assert.deepEqual(again, before);
});
