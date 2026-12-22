/* The server half of the page and server agreement (screens-data/page-and-server-agreement.md, points 1 to 4), with NO CRM
   setting at all (CRM_MODE unset, no CRM call wired):
   1-2. the mode answer (GET /api/v3/crm and the crm part of GET /api/v3/boot) is "real" for a signed-in person, with
        `available` and a plain `reason` for the live CRM;
   3.   the copy's addresses read their tables: rows planted in the copy's tables are answered by people, person, clients,
        client, team and requests; an empty copy gives the empty answer (available false, empty true, its sentence);
        no route file under server/app/routes answers the sample-mode sentence;
   F2:  with no CRM setting, the logos reading starts for a signed-in person (a stand-in reader) and is refused with 401 with no session.
   In-process: the route handlers called the way the router calls them, an in-process caller (no start), on scratch databases
   ms_scratch_copysrv_a<pid>_<hex> (planted) and _e (empty) made from DATABASE_URL, the app's steps applied, dropped at the end.
   Every name invented. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import { IncomingMessage, ServerResponse } from "node:http";
import { Socket } from "node:net";
import { createDatabase } from "../../db/index.mjs";
/** @import { Ctx, Route } from "../../router.mjs" */
/** @import { Database } from "../../db/database.mjs" */
import { ApiError } from "../../router.mjs";
import { routes as copyRoutes } from "./crm-copy.mjs";
import { routes as crmRoutes } from "./crm.mjs";
import { routes as bootRoutes } from "./boot.mjs";
import { wireCrmExecute } from "../../../../src/contracts/crm-connector.mjs";
import { readdirSync, statSync } from "node:fs";
import { savePersonFile } from "../../files/person-files.mjs";
import * as logos from "../../logos/logos.mjs";

const pg = createRequire(import.meta.url)("pg");
const HERE = path.dirname(fileURLToPath(import.meta.url));
const MIGRATE = path.resolve(HERE, "../../migrations/run.mjs");
const PERSON = {
  "x-vibe-auth-via": "session",
  "x-vibe-user-id": "u-invented-copy",
  "x-vibe-user-email": "lena.copy@example.com"
};
const dbs = {};
const keepMode = process.env.CRM_MODE;

async function scratch(tag) {
  const name = `ms_scratch_copysrv_${tag}${process.pid}_${randomBytes(3).toString("hex")}`;
  const u = new URL(process.env.DATABASE_URL ?? "");
  u.pathname = `/${name}`;
  const admin = new pg.Client({ connectionString: process.env.DATABASE_URL });
  await admin.connect();
  await admin.query(`create database "${name}"`);
  await admin.end();
  /** @type {NodeJS.ProcessEnv} */
  const env = { ...process.env, DATABASE_URL: u.toString() };
  delete env.APP_MIGRATE_ALLOW_REMOTE;
  assert.equal(spawnSync(process.execPath, [MIGRATE, "up"], { env, encoding: "utf8" }).status, 0);
  return {
    name,
    db: createDatabase({ connectionString: u.toString(), applicationName: "copy-agreement-test" }),
    raw: u.toString()
  };
}

let fileId = null;
/** The answer as the page reads it (JSON).
    @param {Route[]} list @param {Database} db @param {string} method @param {string} p
    @param {{ body?: unknown, query?: string, headers?: { [name: string]: string } }} [o] */
async function call(list, db, method, p, { body = {}, query = "", headers = PERSON } = {}) {
  const r = list.find(x => x.method === method && x.path === p);
  assert.ok(r, `no route ${method} ${p}`);
  let status = 200,
    sent = null;
  let bytes = null;
  const req = Object.assign(new IncomingMessage(new Socket()), { method, headers });
  const res = Object.assign(new ServerResponse(req), {
    writeHead: (/** @type {number} */ st) => {
      status = st;
    },
    setHeader: () => {},
    end: (/** @type {string | undefined} */ b) => {
      bytes = Buffer.from(b ?? "").toString("latin1");
    }
  });
  /** @type {Ctx} */
  const ctx = {
    req,
    url: new URL(`http://x${p}${query ? "?" + query : ""}`),
    res,
    requestId: "t",
    twin: false,
    params: {},
    query: new URLSearchParams(query),
    db,
    readJson: async () => body,
    json: (s, b) => {
      status = s;
      sent = b;
    },
    fail: (c, m, f = null) => {
      throw new ApiError(c, m, f);
    }
  };
  const v = await r.handler(ctx);
  return { status, body: JSON.parse(JSON.stringify(v ?? sent ?? (bytes === null ? null : { bytes }))) };
}

before(async () => {
  assert.ok(process.env.DATABASE_URL, "DATABASE_URL is not set: this test needs the local Postgres");
  delete process.env.CRM_MODE;
  wireCrmExecute(null);
  dbs.a = await scratch("a");
  dbs.e = await scratch("e");
  const c = new pg.Client({ connectionString: dbs.a.raw });
  await c.connect();
  await c.query(`insert into crm_person (id, kind, crm_id, first_name, last_name, name_search) values
    ('candidate:9001', 'candidate', '9001', 'Ada', 'Invented', 'ada invented'),
    ('resource:9002', 'resource', '9002', 'Bram', 'Invented', 'bram invented')`);
  /* a team of two: a director (type 3) and a member (type 2) whose main manager is the director */
  await c.query(
    "insert into crm_person (id, kind, crm_id, first_name, last_name, name_search, type_of) values ('resource:9003', 'resource', '9003', 'Cleo', 'Invented', 'cleo invented', 3)"
  );
  await c.query("update crm_person set type_of = 2, main_manager_id = '9003' where id = 'resource:9002'");
  await c.query(
    "insert into crm_company (crm_id, name, name_search, domain) values ('9101', 'Invented Firm One', 'invented firm one', 'invented-firm-one.example')"
  );
  await c.query(
    "insert into crm_opportunity (crm_id, title, state, company_id, crm_created_at) values ('9201', 'Invented role', 0, '9101', now())"
  );
  await c.end();
  const saved = await savePersonFile(dbs.a.db, {
    person: "candidate:9001",
    name: "cv_invented_9001.pdf",
    bytes: Buffer.from("%PDF-1.4\ninvented cv body of an invented person\n%%EOF\n"),
    at: "2026-12-09"
  });
  assert.equal(saved.ok, true, JSON.stringify(saved));
  fileId = saved.id;
});

after(async () => {
  if (keepMode === undefined) delete process.env.CRM_MODE;
  else process.env.CRM_MODE = keepMode;
  const admin = new pg.Client({ connectionString: process.env.DATABASE_URL });
  await admin.connect();
  for (const d of Object.values(dbs)) {
    await d.db.close();
    await admin.query(`drop database if exists "${d.name}" with (force)`);
  }
  await admin.end();
});

test("1-2: the mode answer is 'real' for a signed-in person, with available and a plain reason (no CRM setting)", async () => {
  const r = await call(crmRoutes, dbs.a.db, "GET", "/api/v3/crm");
  assert.deepEqual(r.body, { mode: "real", available: false, reason: "no CRM is connected" });
  const b = await call(bootRoutes, dbs.a.db, "GET", "/api/v3/boot");
  assert.deepEqual(b.body.crm, {
    status: 200,
    body: { mode: "real", available: false, reason: "no CRM is connected" }
  });
  // A live CRM wired in the firm's real-CRM start (CRM_MODE "real"): available. A CRM wired with no such start is not asked.
  wireCrmExecute(async () => ({}));
  try {
    assert.deepEqual((await call(crmRoutes, dbs.a.db, "GET", "/api/v3/crm")).body, {
      mode: "real",
      available: false,
      reason: "no CRM is connected"
    });
    process.env.CRM_MODE = "real";
    assert.deepEqual((await call(crmRoutes, dbs.a.db, "GET", "/api/v3/crm")).body, {
      mode: "real",
      available: true,
      reason: null
    });
  } finally {
    wireCrmExecute(null);
    delete process.env.CRM_MODE;
  }
});

/* The six addresses of the agreement; the planted test adds the team's second member, person/files and person/file (8). */
/** @type {[string, string, string, { [key: string]: unknown }, string, string][]} */
const SIX = [
  ["people", "POST", "/api/v3/copy/people", {}, "", "candidate:9001"],
  ["person", "GET", "/api/v3/copy/person", {}, "id=candidate:9001", "candidate:9001"],
  ["clients", "POST", "/api/v3/copy/clients", {}, "", "Invented Firm One"],
  ["client", "GET", "/api/v3/copy/client", {}, "id=company:9101", "Invented Firm One"],
  ["team", "GET", "/api/v3/copy/team", {}, "", "resource:9003"],
  ["requests", "POST", "/api/v3/copy/requests", {}, "", "Invented role"]
];

test("3: with no CRM setting, rows planted in the copy's tables (people, a client, a request, a team of two, a file) are answered by the eight addresses", async () => {
  /** @type {typeof SIX} */
  const EIGHT = [
    ...SIX,
    ["team member", "GET", "/api/v3/copy/team", {}, "", "resource:9002"],
    ["person/files", "GET", "/api/v3/copy/person/files", {}, "person=candidate:9001", "cv_invented_9001.pdf"],
    ["person/file", "GET", "/api/v3/copy/person/file", {}, `id=${fileId}`, "invented cv body"]
  ];
  const missing = [];
  for (const [what, method, p, body, query, mark] of EIGHT) {
    const r = await call(copyRoutes, dbs.a.db, method, p, { body, query });
    if (!JSON.stringify(r.body).includes(mark)) missing.push(`${what}: ${JSON.stringify(r.body).slice(0, 160)}`);
  }
  assert.deepEqual(missing, [], "addresses that did not answer the planted rows");
});

/* The empty answer as the copy gives it today (point 3 "the answer they give today for an empty copy", point 4 "nothing else
   changes"): the tables made by the app's steps and holding no row: the lists with no line and a total of 0, one record "not held";
   no table at all: { available: false, empty: true, reason }. Never the sample-mode sentence. */
test("3: an empty copy gives the empty answer on the six addresses (tables with no row, and no table at all)", async () => {
  const wrong = [];
  const lists = { people: "people", clients: "clients", requests: "requests", team: "people" };
  for (const [what, method, p, body, query] of SIX) {
    const r = await call(copyRoutes, dbs.e.db, method, p, { body, query });
    const b = r.body ?? {};
    const ok = lists[what]
      ? Array.isArray(b[lists[what]]) && b[lists[what]].length === 0 && b.total === 0
      : b.available === false && typeof b.reason === "string";
    if (!ok || /sample mode/.test(JSON.stringify(b))) wrong.push(`${what}: ${JSON.stringify(b).slice(0, 160)}`);
  }
  const c = new pg.Client({ connectionString: dbs.e.raw });
  await c.connect();
  await c.query(
    "drop table crm_sync_error, crm_sync_run, crm_action, crm_positioning, crm_opportunity, crm_contact, crm_company, crm_person"
  );
  await c.end();
  for (const [what, method, p, body, query] of SIX) {
    const r = await call(
      copyRoutes,
      createDatabase({ connectionString: dbs.e.raw, applicationName: "copy-agreement-test-2" }),
      method,
      p,
      { body, query }
    );
    const b = r.body ?? {};
    if (b.available !== false || b.empty !== true || typeof b.reason !== "string")
      wrong.push(`no table, ${what}: ${JSON.stringify(b).slice(0, 160)}`);
  }
  assert.deepEqual(wrong, []);
});

const routeFiles = d =>
  readdirSync(d).flatMap(n => {
    const p = path.join(d, n);
    return statSync(p).isDirectory() ? routeFiles(p) : n.endsWith(".mjs") && !n.endsWith(".test.mjs") ? [p] : [];
  });
test("3: no route file under server/app/routes answers the sample-mode sentence", () => {
  const files = routeFiles(path.resolve(HERE, ".."));
  assert.ok(files.length > 50, `${files.length} route files`);
  const hits = files
    .filter(f => /is in sample mode on this server|REASONS\.sample\b/.test(readFileSync(f, "utf8")))
    .map(f => path.relative(path.resolve(HERE, ".."), f));
  assert.deepEqual(hits, []);
});

test("F2: with no CRM setting the logos reading starts for a signed-in person (a stand-in reader, no outside call) and is refused with 401 with no session", async () => {
  const asked = [];
  logos.setLogoReader(async domain => {
    asked.push(domain);
    return null;
  });
  try {
    await assert.rejects(
      call(copyRoutes, dbs.a.db, "POST", "/api/v3/copy/logos", { headers: {} }),
      e => e instanceof ApiError && e.code === "unauthenticated"
    );
    const r = await call(copyRoutes, dbs.a.db, "POST", "/api/v3/copy/logos");
    assert.deepEqual([r.body.mode, r.body.available, r.body.started], ["real", true, true], JSON.stringify(r.body));
    for (let i = 0; i < 100 && logos.readingState(dbs.a.db).running; i++) await new Promise(ok => setTimeout(ok, 50));
    assert.deepEqual(asked, ["invented-firm-one.example"], "only the client's own domain was asked, by the stand-in");
    await call(copyRoutes, dbs.a.db, "POST", "/api/v3/copy/logos", { body: { stop: true } });
  } finally {
    logos.setLogoReader(undefined);
  }
});
