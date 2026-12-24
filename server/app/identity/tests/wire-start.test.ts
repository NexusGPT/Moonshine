/* The real start (node server/server.ts) on an EMPTY scratch database, with settings that pick the sample connectors
   and the timer (a copy of moonshine.settings.yaml with those lines changed, in a temporary folder):
   - a start writes no document of a page, no mark of the sample agency and no line of the CRM copy, the first time or later;
   - a database that held the sample agency before the start keeps every row as it was;
   - the timer of the settings is started with the job registry's jobs and calls one at its first due time (the next
     whole minute: every_minutes 1);
   - GET / opens the app's first page.
   A free port of its own (start-server.ts). Scratch database ms_scratch_wire_server_s<pid><hex>, made from
   DATABASE_URL, dropped at the end. The sample agency a test writes by hand is the invented one of sample/state. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { mkdtempSync, readFileSync, writeFileSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import { startServer, stopServer } from "./start-server.ts";
import { sampleRows, seedSample, MARK } from "../../../../scripts/seed-sample.ts";

const pg = createRequire(import.meta.url)("pg");
const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "../../../..");
const SERVER = path.join(ROOT, "server/server.ts");

let settingsPath: string;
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
async function q(sql, p: unknown[] = []) {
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

/** Every row a start must leave alone, with the time of its last write: the documents of the pages, all the sample wrote, its
    mark too, and the lines of the CRM copy. The server's own rows (a job's lease, a key "@...") are not among them. */
async function records() {
  const documents = await q(
    "select key, updated_at::text as at from app_state where left(key, 1) <> '@' or key = $1 or updated_by = 'seed-sample' order by key",
    [MARK]
  );
  const copied: { [table: string]: unknown[] } = {};
  for (const table of ["crm_person", "crm_company", "crm_contact", "crm_opportunity"]) {
    const [{ there }] = await q("select to_regclass($1) is not null as there", [table]);
    copied[table] = there ? await q(`select crm_id, to_jsonb(t) as line from ${table} t order by crm_id`) : [];
  }
  return { documents, copied };
}
const NOTHING = { documents: [], copied: { crm_person: [], crm_company: [], crm_contact: [], crm_opportunity: [] } };

test("the first start on an empty database writes no sample and no mark", async () => {
  assert.deepEqual(await records(), NOTHING);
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
  for (const p of ["/brand/README.md", "/brand/..%2Fpackage.json", "/brand/tests/brand.test.ts", "/brand/none.svg"]) {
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

/* Stopped before the first look, and started again with a timer that is not due: a job writes on its own (a step of the
   sample is sent in the sending hours), and only what the start itself writes is asked here. */
async function stopWithNoJobDue() {
  await stopServer(srv.child);
  writeFileSync(settingsPath, sampleSettings().replace("every_minutes: 1", "every_minutes: 1440"));
}

test("a second start on the same database writes nothing", async () => {
  await stopWithNoJobDue();
  srv = await start();
  assert.deepEqual(await records(), NOTHING);
});

test("an installation that holds the sample agency keeps every row as it was", async () => {
  await stopWithNoJobDue();
  const db = new pg.Client({ connectionString: url });
  await db.connect();
  try {
    await seedSample(db);
  } finally {
    await db.end();
  }
  const before = await records();
  assert.deepEqual(before.documents.map(d => d.key).sort(), [...sampleRows().map(r => r.key), MARK].sort());
  for (const [table, lines] of Object.entries(before.copied)) assert.ok(lines.length > 0, `${table} holds the sample`);
  srv = await start();
  assert.deepEqual(await records(), before);
});
