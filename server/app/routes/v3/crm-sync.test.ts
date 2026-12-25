// node --test crm-sync.test.ts : T11, the routes of the CRM copy (GET, start, stop, tick) on a fake CRM and a scratch database
// (app_crm_scratch_<pid>, dropped at the end). No live call: the fake CRM is the only CRM. Invented data only.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { IncomingMessage, ServerResponse } from "node:http";
import { Socket } from "node:net";
import { pathToFileURL, fileURLToPath } from "node:url";
import type { Ctx } from "../../router.ts";
import path from "node:path";
import { setSyncClockForTests, wireCrmSyncConnector } from "../../crm-copy/engine.ts";
import { createFixtureCrm } from "../../../connectors/fixtures/crm/index.mjs";
import { createFakeCrm } from "../../crm-copy/tests/fake-crm.ts";
import { makeScratch, captureConsole } from "../../crm-copy/tests/scratch-db.ts";
import { ensureState } from "../../crm-copy/schema.ts";
import { copyCounts, OBJECTS, virtualClock } from "../../crm-copy/tests/_helpers.ts";

const here = path.dirname(fileURLToPath(import.meta.url));
const { ApiError } = await import(pathToFileURL(path.join(here, "../../router.ts")).href);
const { wireCrmExecute } = await import(
  pathToFileURL(path.join(here, "../../../../src/contracts/crm-connector.ts")).href
);
let M: typeof import("./crm-sync.ts") | null = null,
  loadErr: Error | null = null;
try {
  M = await import(pathToFileURL(path.join(here, "crm-sync.ts")).href);
} catch (e) {
  loadErr = e instanceof Error ? e : null;
}
const clock = virtualClock(); /* the pace of the engine and the quota of the fake run on this clock: no real waiting */
setSyncClockForTests(clock);
wireCrmSyncConnector(async () => null); /* no CRM connector of the settings: the built-in wiring only */
const need = () => {
  if (!M) throw new Error("routes/v3/crm-sync.ts is missing: " + (loadErr && loadErr.message));
  return M;
};
const route = (method, p) => need().routes.find(r => r.method === method && r.path === p);
const BASE = "/api/v3/crm-sync";
const cap = captureConsole();
const SECRET = "invented-tick-secret";
const SMALL = {
  candidates: 400,
  resources: 60,
  companies: 30,
  contacts: 100,
  opportunities: 20,
  positionings: 30,
  actions: 60
};
let scratch, db, fake;
const saved = {
  mode: process.env.CRM_MODE,
  secret: process.env.APP_TICK_SECRET,
  parallel: process.env.CRM_SYNC_PARALLEL
};

before(async () => {
  scratch = await makeScratch();
  db = scratch.db;
  process.env.APP_TICK_SECRET = SECRET;
});
after(async () => {
  cap.restore();
  wireCrmExecute(null);
  const restore: [string, string | undefined][] = [
    ["CRM_MODE", saved.mode],
    ["APP_TICK_SECRET", saved.secret],
    ["CRM_SYNC_PARALLEL", saved.parallel]
  ];
  for (const [k, v] of restore) {
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
  if (scratch) await scratch.drop();
});

const PERSON = { "x-vibe-auth-via": "session", "x-vibe-user-id": "u-invented" };
const ADMIN = { ...PERSON, "x-vibe-user-id": "u-invented-admin" };
const TICK = { "x-vibe-auth-via": "app-token", "x-app-tick-secret": SECRET };
/** The answer as the page reads it (JSON). */
async function call(
  method: string,
  p: string,
  { headers = PERSON, body = {} }: { headers?: { [name: string]: string }; body?: unknown } = {}
) {
  const r = route(method, p);
  if (!r) throw new Error(`no route ${method} ${p}`);
  const req = Object.assign(new IncomingMessage(new Socket()), { method, headers });
  let other: { status: number; sent: unknown } | null = null;
  const ctx: Ctx = {
    req,
    url: new URL("http://x" + p),
    res: new ServerResponse(req),
    requestId: "t",
    twin: false,
    params: {},
    query: new URLSearchParams(),
    db,
    readJson: async () => body,
    json: (status, sent) => {
      other = { status, sent };
    },
    fail: (c, m, f = null) => {
      throw new ApiError(c, m, f);
    }
  };
  const answer = await r.handler(ctx);
  return JSON.parse(JSON.stringify(other ?? answer));
}
const refused = async fn => {
  try {
    await fn();
  } catch (e) {
    return e instanceof ApiError ? e.code : "other:" + e.message;
  }
  return "answered";
};
const tableExists = async name => (await db.query("select to_regclass($1) as t", [name])).rows[0].t !== null;
async function until(fn, ms = 60000) {
  const t = Date.now();
  for (;;) {
    const v = await fn();
    if (v) return v;
    if (Date.now() - t > ms) throw new Error("timeout");
    await new Promise(r => setTimeout(r, 25));
  }
}

test("T11 every route but tick needs a signed-in person (401 otherwise), in every mode", async () => {
  fake = createFakeCrm({ seed: 3, ...SMALL });
  fake.useClock(clock);
  wireCrmExecute(fake.execute);
  for (const mode of [undefined, "real"]) {
    if (mode === undefined) delete process.env.CRM_MODE;
    else process.env.CRM_MODE = mode;
    for (const [m, p] of [
      ["GET", BASE],
      ["POST", BASE + "/start"],
      ["POST", BASE + "/stop"]
    ]) {
      assert.equal(
        await refused(() => call(m, p, { headers: {}, body: { kind: "first" } })),
        "unauthenticated",
        `${m} ${p} (${mode ?? "sample"})`
      );
      assert.equal(
        await refused(() => call(m, p, { headers: { "x-vibe-auth-via": "session" }, body: { kind: "first" } })),
        "unauthenticated",
        "a session without a user id"
      );
    }
  }
  assert.equal(fake.calls.searchCompanies ?? 0, 0);
  assert.equal(await tableExists("crm_company"), false);
});

test("T11 sample mode and a server with no CRM wired: each route answers { available: false, reason }, with no call and no table", async () => {
  delete process.env.CRM_MODE;
  wireCrmExecute(fake.execute);
  const asks: [string, string, unknown][] = [
    ["GET", BASE, {}],
    ["POST", BASE + "/start", { kind: "first" }],
    ["POST", BASE + "/stop", {}]
  ];
  for (const [m, p, body] of asks) {
    const a = await call(m, p, { body });
    assert.deepEqual(Object.keys(a).sort(), ["available", "reason"], `${m} ${p}`);
    assert.equal(a.available, false);
    assert.ok(typeof a.reason === "string" && a.reason.length > 10);
    /* The page and server agreement: the plain reason of the mode answer. Before: "The CRM is in sample mode on this server: nothing is copied". */
    assert.equal(a.reason, "no CRM is connected", `${m} ${p}`);
  }
  const t = await call("POST", BASE + "/tick", { headers: TICK, body: { nightly: true } });
  assert.deepEqual(Object.keys(t).sort(), ["available", "reason"]);
  process.env.CRM_MODE = "real";
  wireCrmExecute(null);
  const startAsks: [string, string, unknown][] = [
    ["GET", BASE, {}],
    ["POST", BASE + "/start", { kind: "first" }]
  ];
  for (const [m, p, body] of startAsks) {
    const a = await call(m, p, { body });
    assert.equal(a.available, false, "real mode, not wired");
    assert.equal(
      a.reason,
      "no CRM is connected",
      'real mode, not wired: the same plain reason (before: "The CRM is not connected on this server: nothing is copied")'
    );
  }
  assert.equal(Object.keys(fake.calls).length, 0, "no call to CRM");
  assert.equal(await tableExists("crm_company"), false, "no table");
  assert.equal(await tableExists("crm_sync_run"), false);
});

test("T11 GET with CRM wired: the shape of the spec, then through a whole run", async () => {
  process.env.CRM_MODE = "real";
  wireCrmExecute(fake.execute);
  delete process.env.CRM_SYNC_PARALLEL;
  const idle = await call("GET", BASE);
  assert.deepEqual(Object.keys(idle).sort(), ["available", "copy", "counts", "history", "last", "mode", "run"]);
  assert.deepEqual([idle.mode, idle.available, idle.run, idle.last, idle.history], ["real", true, null, null, []]);
  assert.deepEqual(Object.keys(idle.counts).sort(), [...OBJECTS].sort());
  assert.ok(Object.values(idle.counts).every(n => n === 0));
  assert.deepEqual(idle.copy, { state: "none", people: 0, at: null });
  assert.equal(await tableExists("crm_company"), true, "the tables are made when the sync is used");

  assert.equal(
    await call("POST", BASE + "/start", { body: { kind: "nightly" } }).catch(e => e.code),
    "invalid",
    "start takes first or manual"
  );
  assert.equal(await call("POST", BASE + "/start", { body: {} }).catch(e => e.code), "invalid");
  const s = await call("POST", BASE + "/start", { body: { kind: "first" } });
  assert.deepEqual(Object.keys(s).sort(), ["id", "started"]);
  assert.equal(s.started, true);
  assert.equal(typeof s.id, "string");
  assert.deepEqual(await call("POST", BASE + "/start", { body: { kind: "manual" } }), {
    started: false,
    reason: "already-running"
  });
  const mid = await call("GET", BASE);
  assert.deepEqual(Object.keys(mid.run).sort(), [
    "endedAt",
    "heartbeatAt",
    "id",
    "kind",
    "progress",
    "startedAt",
    "state"
  ]);
  assert.deepEqual(
    [mid.run.id, mid.run.kind, mid.run.state, mid.run.endedAt, mid.last],
    [s.id, "first", "running", null, null]
  );
  assert.equal(mid.copy.state, "copying");
  await until(async () => (await call("GET", BASE)).run === null);
  const done = await call("GET", BASE);
  assert.deepEqual(Object.keys(done.last).sort(), [
    "endedAt",
    "heartbeatAt",
    "id",
    "kind",
    "progress",
    "startedAt",
    "state"
  ]);
  assert.deepEqual([done.last.id, done.last.state, done.run], [s.id, "done", null]);
  assert.ok(done.last.endedAt && done.last.progress && typeof done.last.progress === "object");
  assert.deepEqual(done.counts, fake.totals());
  assert.deepEqual(done.counts, await copyCounts(db));
  const people = SMALL.candidates + SMALL.resources;
  const { lines, ...copy } = done.copy;
  assert.deepEqual(copy, { state: "whole", people, at: done.last.endedAt, whole: done.last.endedAt });
  assert.deepEqual([lines.people, lines.clients], [people, SMALL.companies]);
  const { objects, ...ended } = done.history[0];
  assert.deepEqual([done.history.length, ended], [1, { at: done.last.endedAt, state: "whole" }]);
  assert.deepEqual(objects.people, { read: people, gone: 0, failed: 0 });
});

test("T11 the app's own token is accepted (a person is still checked for the group)", async () => {
  process.env.CRM_MODE = "real";
  wireCrmExecute(fake.execute);
  const APP = { "x-vibe-auth-via": "app-token" };
  const a = await call("GET", BASE, { headers: APP });
  assert.equal(a.available, true, "GET with the app token answers the state, not 403");
  assert.deepEqual(await call("POST", BASE + "/stop", { headers: APP }), { stopped: false, reason: "not-running" });
  assert.equal(
    await refused(() => call("GET", BASE, { headers: { "x-vibe-auth-via": "session" } })),
    "unauthenticated",
    "a session with no person is still refused"
  );
});

test("T11 stop: the running run takes the state stopped; start resumes it", async () => {
  await scratch.empty();
  fake = createFakeCrm({
    seed: 4,
    candidates: 3000,
    resources: 200,
    companies: 30,
    contacts: 100,
    opportunities: 20,
    positionings: 30,
    actions: 60
  });
  fake.useClock(clock);
  wireCrmExecute(fake.execute);
  assert.deepEqual(await call("POST", BASE + "/stop"), { stopped: false, reason: "not-running" });
  const s = await call("POST", BASE + "/start", { body: { kind: "manual" } });
  await until(async () => (fake.calls.getCandidateInformation ?? 0) > 20);
  assert.deepEqual(await call("POST", BASE + "/stop"), { stopped: true });
  const after = await call("GET", BASE);
  assert.deepEqual([after.run, after.last.id, after.last.state], [null, s.id, "stopped"]);
  assert.ok(after.last.endedAt);
  const reads = fake.calls.getCandidateInformation;
  const again = await call("POST", BASE + "/start", { body: { kind: "manual" } });
  assert.deepEqual([again.started, again.id], [true, s.id]);
  await until(async () => (await call("GET", BASE)).run === null);
  const fin = await call("GET", BASE);
  assert.equal(fin.last.state, "done");
  /* A stop ends the step at once (also during a pause of the pace): the lines of the step it cut are read again, at most one chunk (5 x the parallel setting). */
  assert.ok(
    fake.calls.getCandidateInformation >= 3000 && fake.calls.getCandidateInformation <= 3000 + 5 * 3,
    `each candidate read once, but the cut chunk (${fake.calls.getCandidateInformation} reads, ${reads} before the stop)`
  );
  assert.deepEqual(fin.counts, fake.totals());
});

test("the night's copy is stopped by an administrator alone; one a person started, by whoever is signed in", async () => {
  await scratch.empty();
  const before = process.env.APP_ADMIN_USERS;
  process.env.APP_ADMIN_USERS = "u-invented-admin";
  const running = (kind: string) =>
    db.query("insert into crm_sync_run (id, kind, state, heartbeat_at) values ($1, $1, 'running', now())", [kind]);
  const stateOf = async (id: string) =>
    (await db.query("select state from crm_sync_run where id = $1", [id])).rows[0].state;
  try {
    await running("nightly");
    assert.equal(await refused(() => call("POST", BASE + "/stop")), "forbidden");
    assert.equal(await stateOf("nightly"), "running");
    assert.deepEqual(await call("POST", BASE + "/stop", { headers: ADMIN }), { stopped: true });
    assert.equal(await stateOf("nightly"), "stopped");
    await running("manual");
    assert.deepEqual(await call("POST", BASE + "/stop"), { stopped: true });
    assert.equal(await stateOf("manual"), "stopped");
  } finally {
    if (before === undefined) delete process.env.APP_ADMIN_USERS;
    else process.env.APP_ADMIN_USERS = before;
  }
});

test("T11 tick: only with the app token and the tick secret (else the router's 404); it resumes a stalled run and starts a nightly one", async () => {
  assert.equal(
    await refused(() => call("POST", BASE + "/tick", { headers: PERSON })),
    "not-found",
    "a signed-in person is not enough"
  );
  assert.equal(
    await refused(() => call("POST", BASE + "/tick", { headers: { ...TICK, "x-app-tick-secret": "wrong" } })),
    "not-found"
  );
  assert.equal(
    await refused(() => call("POST", BASE + "/tick", { headers: { ...TICK, "x-vibe-auth-via": "session" } })),
    "not-found"
  );
  const saved = process.env.APP_TICK_SECRET;
  delete process.env.APP_TICK_SECRET;
  assert.equal(
    await refused(() => call("POST", BASE + "/tick", { headers: TICK })),
    "not-found",
    "no secret set: always 404"
  );
  process.env.APP_TICK_SECRET = saved;

  await scratch.empty();
  fake = createFakeCrm({ seed: 6, ...SMALL });
  fake.useClock(clock);
  wireCrmExecute(fake.execute);
  const none = await call("POST", BASE + "/tick", { headers: TICK, body: {} });
  assert.deepEqual(none, { resumed: null, started: null });
  await db.query(
    "insert into crm_sync_run (id, kind, state, heartbeat_at) values ('stalled-1', 'first', 'running', now() - interval '3 minutes')"
  );
  assert.deepEqual(await call("POST", BASE + "/tick", { headers: TICK, body: {} }), {
    resumed: "stalled-1",
    started: null
  });
  await until(async () => (await call("GET", BASE)).run === null);
  assert.deepEqual([(await call("GET", BASE)).last.id, (await call("GET", BASE)).last.state], ["stalled-1", "done"]);
  assert.deepEqual(
    await call("POST", BASE + "/tick", { headers: TICK, body: { nightly: true } }),
    { resumed: null, started: null },
    "a run started in the last 20 hours: no nightly run"
  );
  await db.query("update crm_sync_run set started_at = now() - interval '21 hours'");
  const n = await call("POST", BASE + "/tick", { headers: TICK, body: { nightly: true } });
  assert.equal(n.resumed, null);
  assert.equal(typeof n.started, "string");
  await until(async () => (await call("GET", BASE)).run === null);
  const g = await call("GET", BASE);
  assert.deepEqual([g.last.id, g.last.kind, g.last.state], [n.started, "nightly", "done"]);
});

test("only an administrator starts the copy the sample leaves with: from anyone else it is a copy like any other", async () => {
  const { CRM_MODE: mode, APP_ADMIN_USERS: admins } = process.env;
  delete process.env.CRM_MODE;
  process.env.APP_ADMIN_USERS = "u-invented-admin";
  const { connector } = createFixtureCrm();
  wireCrmSyncConnector(async () => ({ name: "fixture", connector: async () => connector }));
  try {
    for (const [headers, kind] of [
      [PERSON, "manual"],
      [TICK, "manual"],
      [ADMIN, "first"]
    ] as const) {
      await scratch.empty();
      await ensureState(db);
      const { id } = await call("POST", BASE + "/start", { headers, body: { kind: "first" } });
      await until(async () => (await call("GET", BASE)).run === null);
      const { rows } = await db.query("select kind from crm_sync_run where id = $1", [id]);
      assert.deepEqual(rows, [{ kind }]);
    }
  } finally {
    wireCrmSyncConnector(async () => null);
    if (mode !== undefined) process.env.CRM_MODE = mode;
    if (admins === undefined) delete process.env.APP_ADMIN_USERS;
    else process.env.APP_ADMIN_USERS = admins;
  }
});

test("the first copy, made again by the schedule, is the night's: an administrator alone stops it", async () => {
  const { CRM_MODE: mode, APP_ADMIN_USERS: admins } = process.env;
  delete process.env.CRM_MODE;
  process.env.APP_ADMIN_USERS = "u-invented-admin";
  await scratch.empty();
  let answer = () => {};
  const waits = new Promise<void>(res => {
    answer = res;
  });
  const { connector } = createFixtureCrm();
  const slow = { ...connector, listPeople: async () => waits.then(() => ({ items: [], next: null })) };
  wireCrmSyncConnector(async () => ({ name: "fixture", connector: async () => slow }));
  try {
    await db.query(
      `insert into crm_sync_run (id, kind, started_by, state, started_at, ended_at, progress) values ('r1', 'first', 'ada@example.com', 'failed',
         $1, $1, '{"engine":"connector","connector":"fixture","objects":{}}')`,
      [new Date(clock.now() - 3 * 86_400_000)]
    );
    const { started } = await call("POST", BASE + "/tick", { headers: TICK, body: { nightly: true } });
    assert.ok(started);
    const { run } = await call("GET", BASE);
    assert.deepEqual([run.id, run.kind, run.progress.scheduled], [started, "first", true]);
    assert.equal(await refused(() => call("POST", BASE + "/stop")), "forbidden");
    const stopping = call("POST", BASE + "/stop", { headers: ADMIN });
    answer();
    assert.deepEqual(await stopping, { stopped: true });
  } finally {
    answer();
    wireCrmSyncConnector(async () => null);
    if (mode !== undefined) process.env.CRM_MODE = mode;
    if (admins === undefined) delete process.env.APP_ADMIN_USERS;
    else process.env.APP_ADMIN_USERS = admins;
  }
});

test("the group a copy reads is named to an administrator, and to nobody else", async () => {
  await scratch.empty();
  const { CRM_MODE: mode, APP_ADMIN_USERS: admins } = process.env;
  delete process.env.CRM_MODE;
  process.env.APP_ADMIN_USERS = "u-invented-admin";
  const { connector } = createFixtureCrm();
  wireCrmSyncConnector(async () => ({ name: "fixture", connector: async () => connector }));
  try {
    const progress = { engine: "connector", connector: "fixture", error: "group-gone", objects: {} };
    await db.query(
      `insert into crm_sync_run (id, kind, state, ended_at, progress) values ('g1', 'manual', 'failed', now(), $1::jsonb)`,
      [JSON.stringify({ ...progress, group: { id: "7", label: "Invented list" } })]
    );
    const read = async (headers: { [name: string]: string }) => {
      const answer = await call("GET", BASE, { headers });
      return [answer.copy.state, answer.copy.group, JSON.stringify(answer).includes("Invented list")];
    };
    assert.deepEqual(await read(ADMIN), ["group-gone", "Invented list", true]);
    assert.deepEqual(await read(PERSON), ["group-gone", undefined, false]);
  } finally {
    wireCrmSyncConnector(async () => null);
    if (mode !== undefined) process.env.CRM_MODE = mode;
    if (admins === undefined) delete process.env.APP_ADMIN_USERS;
    else process.env.APP_ADMIN_USERS = admins;
  }
});

test("what a whole copy brought is this CRM's lines alone: not a file's, the sample's, another CRM's, nor who left", async () => {
  await scratch.empty();
  const { CRM_MODE: mode } = process.env;
  delete process.env.CRM_MODE;
  const { connector } = createFixtureCrm();
  wireCrmSyncConnector(async () => ({ name: "fixture", connector: async () => connector }));
  try {
    const progress = { engine: "connector", connector: "fixture", objects: { people: { read: 1, removed: 2 } } };
    await db.query(
      `insert into crm_sync_run (id, kind, state, ended_at, progress) values ('l1', 'manual', 'done', now(), $1::jsonb)`,
      [JSON.stringify(progress)]
    );
    for (const [n, from] of ["fixture", "@file", "sample", "another", "fixture"].entries()) {
      const raw = JSON.stringify({ connector: from }),
        left = n === 4 ? "now()" : "null";
      await db.query(
        `insert into crm_person (id, kind, crm_id, raw_list, removed_at) values ('candidate:' || $1, 'candidate', $1, $2, ${left})`,
        [`l${n}`, raw]
      );
      await db.query(`insert into crm_company (crm_id, name, raw, removed_at) values ($1, 'Invented', $2, ${left})`, [
        `l${n}`,
        raw
      ]);
    }
    /* an open one, a closed one, and one whose client is in no list: Home and Needs list the first alone */
    for (const [id, state, client] of [
      ["l0", 5, "l0"],
      ["l1", 2, "l0"],
      ["l2", 5, "l4"]
    ])
      await db.query(
        `insert into crm_opportunity (crm_id, title, state, company_id, raw) values ($1, 'Invented', $2, $3, '{"connector":"fixture"}')`,
        [id, state, client]
      );
    const { copy, history } = await call("GET", BASE);
    assert.deepEqual(copy.lines, { people: 1, clients: 1, requests: 1 });
    assert.deepEqual(history, [{ at: copy.at, state: "whole", objects: { people: { read: 1, gone: 2, failed: 0 } } }]);
  } finally {
    wireCrmSyncConnector(async () => null);
    if (mode !== undefined) process.env.CRM_MODE = mode;
  }
});

test("who is on hold is an administrator's to read and to remove; another token answers 409 with the new figures", async () => {
  await scratch.empty();
  const { CRM_MODE: mode, APP_ADMIN_USERS: admins } = process.env;
  delete process.env.CRM_MODE;
  process.env.APP_ADMIN_USERS = "u-invented-admin";
  const { connector } = createFixtureCrm();
  wireCrmSyncConnector(async () => ({ name: "fixture", connector: async () => connector }));
  try {
    const held = (id: string, missing: string) =>
      db.query(
        `insert into crm_person (id, kind, crm_id, first_name, last_name, raw_list, missing_since)
         values ('candidate:' || $1, 'candidate', $1, 'Ada', 'Invented', '{"connector":"fixture"}', ${missing})`,
        [id]
      );
    await held("h1", "now()");
    await held("h2", "null");
    assert.deepEqual((await call("GET", BASE)).copy.hold, { people: 1, clients: 0 }, "a member reads the figures");
    const token = "0".repeat(32);
    for (const headers of [PERSON, { "x-vibe-auth-via": "app-token" }]) {
      assert.equal(await refused(() => call("GET", `${BASE}/held`, { headers })), "forbidden");
      assert.equal(await refused(() => call("POST", `${BASE}/held/remove`, { headers, body: { token } })), "forbidden");
    }
    const asked = await call("GET", `${BASE}/held`, { headers: ADMIN });
    assert.deepEqual({ ...asked, token: "" }, { people: 1, clients: 0, names: ["Ada Invented"], token: "" });
    const remove = (body: object) => call("POST", `${BASE}/held/remove`, { headers: ADMIN, body });
    for (const body of [{}, { token: "short" }, { token, all: true }])
      assert.equal(await refused(() => remove(body)), "invalid");
    assert.deepEqual(await remove({ token }), { status: 409, sent: asked });
    assert.deepEqual(await remove({ token: asked.token }), { removed: { people: 1, clients: 0 } });
    assert.equal((await call("GET", BASE)).copy.hold, undefined);
    assert.equal((await db.query("select count(*)::int as n from crm_person where removed_at is null")).rows[0].n, 1);
  } finally {
    wireCrmSyncConnector(async () => null);
    if (mode !== undefined) process.env.CRM_MODE = mode;
    if (admins === undefined) delete process.env.APP_ADMIN_USERS;
    else process.env.APP_ADMIN_USERS = admins;
  }
});

for (const missing of [undefined, ["invented.lists.read"]])
  test(`a key that passed a test since the copy was refused ${missing ? "still lacks the permission the copy asked for" : "is not refused any more"}, for everybody`, async () => {
    await scratch.empty();
    await ensureState(db);
    const { CRM_MODE: mode } = process.env;
    delete process.env.CRM_MODE;
    const { connector } = createFixtureCrm({ failPage: 1, failWith: { code: "refused", missing } }),
      name = missing ? "lacking" : "refusing"; /* an engine is kept by its name */
    wireCrmSyncConnector(async () => ({ name, connector: async () => connector }));
    try {
      await call("POST", `${BASE}/start`, { body: { kind: "manual" } });
      await until(async () => (await call("GET", BASE)).run === null);
      const { copy } = await call("GET", BASE);
      assert.equal(copy.state, "refused");
      const tested = async (state: string, seconds: number) => {
        const test = { state, at: new Date(Date.parse(copy.at) + seconds * 1000).toISOString() };
        await db.query(
          `insert into app_state (key, value) values ('@server/connector-keys', $1::jsonb)
         on conflict (key) do update set value = excluded.value`,
          [JSON.stringify({ [`crm/${name}`]: { test } })]
        );
        const now = (await call("GET", BASE)).copy;
        assert.deepEqual(now.missing, missing);
        return now.state;
      };
      assert.equal(await tested("connected", -60), "refused", "tested before");
      assert.equal(await tested("failed", 60), "refused", "a test that failed says nothing good");
      assert.equal(await tested("connected", 60), missing ? "refused" : "stopped");
    } finally {
      await db.query("delete from app_state where key = '@server/connector-keys'");
      wireCrmSyncConnector(async () => null);
      if (mode !== undefined) process.env.CRM_MODE = mode;
    }
  });
