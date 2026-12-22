// node --test tables-at-start.test.mjs : T-tables. The tables a request used to make on its first use (app_state; the CRM copy's
// eight tables) are made by the server's start (schema.mjs prepareTables, the exact call of server/server.mjs). After that work ended, the
// first ask of the saved state route and of every CRM copy route runs ZERO create statements. The real server, started with no database
// and with a database that never answers, still answers its health route at once (the start never waits on the tables).
// Its own scratch database (makeScratch); the server runs as a child on APP_TABLES_TEST_PORT or a port the system gives as free, and is stopped by its pid.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import net from "node:net";
import path from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";
import { makeScratch, captureConsole } from "../../tests/scratch-db.mjs";
import { prepareTables, ensureCrmCopy, ensureState } from "../../schema.mjs";
import { withRequestScope, createDatabase } from "../../../db/index.mjs";
import { call, BASE, ApiError } from "./_call.mjs";
import { TEST_HOST } from "../../../db/test-server.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(here, "../../../../..");
const STATE = await import(pathToFileURL(path.join(REPO, "server/app/routes/v3/state.mjs")).href);
/** A port the system says is free now (a fixed port clashed with another test file of the same run: the workspace-files double holds 8817). */
async function freePort() {
  const probe = net.createServer();
  await new Promise(r => probe.listen(0, "127.0.0.1", () => r(undefined)));
  const address = probe.address();
  const port = typeof address === "object" && address ? address.port : 0;
  await new Promise(r => probe.close(r));
  return port;
}
const PORT = Number(process.env.APP_TABLES_TEST_PORT ?? (await freePort()));

const cap = captureConsole();
let scratch,
  db,
  seq = 0;
before(async () => {
  scratch = await makeScratch();
  db = scratch.db;
  process.env.CRM_MODE = "real";
});
after(async () => {
  cap.restore();
  delete process.env.CRM_MODE;
  if (scratch) await scratch.drop();
});

/** A create statement in a [sql] line (the line: "[sql] req=<id> n=<n> ms=<ms> <outcome> <text>"). */
export const isCreate = line => /^\[sql\] req=\S+ n=\d+ ms=\S+ \S+ create /i.test(line);
/** @param {() => Promise<unknown>} fn */
async function scoped(fn) {
  const id = `tables${++seq}`;
  /** @type {unknown} */
  let answer;
  /** @type {Error | null} */
  let error = null;
  try {
    answer = await withRequestScope(id, fn);
  } catch (e) {
    if (!(e instanceof Error)) throw e;
    error = e;
  }
  return { answer, error, statements: cap.lines.filter(l => l.startsWith(`[sql] req=${id} `)) };
}
/** @param {string} method @param {string} p @param {{ body?: unknown, params?: { [name: string]: string } }} [request] */
const stateCall = (method, p, { body, params = {} } = {}) => {
  const r = STATE.routes.find(x => x.method === method && x.path === p);
  const ctx = {
    req: { method, headers: { "x-vibe-auth-via": "session", "x-vibe-user-id": "u-invented" } },
    url: new URL(`http://x${p}`),
    res: {},
    requestId: "t",
    twin: false,
    params,
    query: new URLSearchParams(""),
    db,
    readJson: async () => body,
    json: () => {},
    fail: (c, m, f = null) => {
      throw new ApiError(c, m, f);
    }
  };
  return r.handler(ctx);
};

/* Every route of routes/v3/crm-copy.mjs, once, with a body it accepts. */
/** @type {[string, string, { body?: unknown, query?: string }][]} */
const COPY_ASKS = [
  ["GET", BASE, {}],
  ["POST", `${BASE}/people`, { body: { removed: "without", counts: true, limit: 0 } }],
  ["GET", `${BASE}/person`, { query: "id=candidate:1" }],
  ["POST", `${BASE}/clients`, { body: {} }],
  ["GET", `${BASE}/client`, { query: "id=company:1" }],
  ["GET", `${BASE}/client/proposals`, { query: "id=company:1" }],
  ["GET", `${BASE}/client/activity`, { query: "id=company:1" }],
  ["POST", `${BASE}/requests`, { body: {} }],
  ["GET", `${BASE}/request`, { query: "id=opportunity:1" }],
  ["POST", `${BASE}/doubles`, { body: {} }],
  [
    "POST",
    `${BASE}/doubles/check`,
    { body: { people: [{ ref: "r1", name: "Invented Person", mails: ["x@invented.invalid"] }] } }
  ]
];

test("T-tables after the start's work, the first ask of the saved state route and of every CRM copy route runs zero create statements", async () => {
  const made = await prepareTables(db, { copy: true });
  assert.deepEqual(made, { state: "ok", copy: "ok" });
  const report = [];
  const get = await scoped(() => stateCall("GET", "/api/v3/state"));
  const put = await scoped(() =>
    stateCall("PUT", "/api/v3/state/:key", { body: { value: { n: 1 } }, params: { key: "tables-test" } })
  );
  /** @type {[string, Awaited<ReturnType<typeof scoped>>][]} */
  const asked = [
    ["GET state", get],
    ["PUT state", put]
  ];
  for (const [label, r] of asked) {
    assert.equal(r.error, null, `${label}: ${r.error && r.error.message}`);
    report.push(`${label}: ${r.statements.length} statements, ${r.statements.filter(isCreate).length} create`);
  }
  for (const [method, p, opts] of COPY_ASKS) {
    const r = await scoped(() => call(db, method, p, opts));
    assert.ok(r.error === null || r.error instanceof ApiError, `${method} ${p}: ${r.error && r.error.message}`);
    report.push(`${method} ${p}: ${r.statements.length} statements, ${r.statements.filter(isCreate).length} create`);
  }
  const sync = await scoped(() =>
    ensureCrmCopy(db)
  ); /* the call GET /api/v3/crm-sync makes before it reads (it needs a wired CRM to go further) */
  report.push(`crm-sync's ensureCrmCopy: ${sync.statements.length} statements`);
  process.stderr.write(`T-TABLES\n  ${report.join("\n  ")}\n`);
  const creates = cap.lines.filter(l => /^\[sql\] req=tables\d+ /.test(l) && isCreate(l));
  assert.deepEqual(creates, [], "no request runs a create statement once the start's work ended");
  assert.equal(sync.statements.length, 0);
});

test("T-tables a request that comes before the start's work ended waits for that same work: the statements are not run twice", async () => {
  /* a second database object on the same scratch database: its start has not run yet */
  const other = createDatabase({
    connectionString: `postgres://${TEST_HOST}/${scratch.name}`,
    applicationName: "tables-test"
  });
  try {
    const start = prepareTables(other, { copy: true }); /* not awaited: the start */
    const early = await scoped(() => Promise.all([ensureState(other), ensureCrmCopy(other)]));
    await start;
    assert.deepEqual(early.statements.filter(isCreate), [], "the early request ran no create of its own");
  } finally {
    await other.close();
  }
});

/* ---- the real server ---- */
function boot(extraEnv) {
  const env = { ...process.env, PORT: String(PORT), ...extraEnv };
  delete env.NODE_ENV;
  for (const [k, v] of Object.entries(extraEnv)) if (v === undefined) delete env[k];
  const child = spawn(process.execPath, ["server/server.mjs"], { cwd: REPO, env, stdio: ["ignore", "pipe", "pipe"] });
  let log = "";
  child.stdout.on("data", d => {
    log += d;
  });
  child.stderr.on("data", d => {
    log += d;
  });
  const t0 = performance.now();
  /* resolves with the log as it was when the listen line came: the order of the events, never a clock, says what the start waited on */
  const ready = new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`no listen line on :${PORT} within 60 s. Log:\n${log}`)), 60_000);
    const check = () => {
      if (log.includes(`on :${PORT}`)) {
        clearTimeout(timer);
        resolve({ ms: performance.now() - t0, logAtListen: log });
      }
    };
    child.stdout.on("data", check);
    child.on("exit", code => {
      clearTimeout(timer);
      reject(new Error(`server exited with ${code} before listening. Log:\n${log}`));
    });
  });
  /** @type {() => Promise<void>} */
  const stop = () =>
    new Promise(resolve => {
      if (child.exitCode !== null) return resolve();
      child.once("exit", resolve);
      child.kill("SIGTERM");
    });
  return { ready, stop, log: () => log };
}

test("T-tables the server started with NO database (allowed only under the test switch) answers its health route; the start logs the tables as skipped", async () => {
  const s = boot({ DATABASE_URL: undefined, APP_TWIN: undefined, CRM_MODE: "real", MOONSHINE_TEST_HOOKS: "1" });
  try {
    await s.ready;
    const hz = await fetch(`http://127.0.0.1:${PORT}/api/healthz`);
    assert.equal(hz.status, 200);
    assert.equal((await hz.json()).database, "not configured");
    assert.match(s.log(), /\[tables\] start: state=skipped copy=skipped/);
  } finally {
    await s.stop();
  }
});

test("T-tables the server started with a database that NEVER answers does not listen: it stops with a plain message and a non-zero exit (never listens with no database step applied)", async () => {
  const sockets = new Set();
  const silent = net.createServer(sock => {
    sockets.add(sock);
  }); /* accepts, never answers: the connect waits its 5 s timeout */
  await new Promise(r => silent.listen(0, "127.0.0.1", () => r(undefined)));
  const silentAddress = silent.address();
  const dead = `postgres://app@127.0.0.1:${typeof silentAddress === "object" && silentAddress ? silentAddress.port : 0}/app_none`;
  const s = boot({ DATABASE_URL: dead, APP_TWIN: undefined, CRM_MODE: "real" });
  try {
    await assert.rejects(
      s.ready,
      /server exited with 1 before listening/,
      "the start listened with a database that never answers"
    );
    assert.match(s.log(), /database: the database does not answer/);
    assert.doesNotMatch(s.log(), new RegExp(`on :${PORT}`));
  } finally {
    await s.stop();
    for (const sock of sockets) sock.destroy();
    await new Promise(r => silent.close(r));
  }
});
