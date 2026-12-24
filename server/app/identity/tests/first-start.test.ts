/* The first team and the choice of start that comes with it (routes/settings/welcome.ts): own data unless the sample agency is
   asked for, and the sample written with the team or not at all.
   In-process: the start's request handler (gate.ts), the router, the local sign-in connector, a scratch database
   ms_scratch_first_start_<pid>_<hex> made from DATABASE_URL and dropped at the end; each test starts with the administrator's
   account and no team. Invented names, e-mails at example.com. */

import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import { syncBuiltinESMExports } from "node:module";
import path from "node:path";
import { after, before, beforeEach, test } from "node:test";
import pg from "pg";
import createLocal from "../../../../connectors/sign-in/local/index.ts";
import { portOf } from "../../../port-of.ts";
import { forgetSettings, ROOT } from "../../../settings/load.ts";
import { createDatabase } from "../../db/index.ts";
import { testDatabaseUrl } from "../../db/test-server.ts";
import { up as applyDatabaseSteps } from "../../migrations/runner.ts";
import { createAppRouter } from "../../router.ts";
import { MARK } from "../../usecases/setup/start.ts";
import { createRequestHandler } from "../gate.ts";
import { invitationCheck } from "../invitations.ts";
import { useSignIn } from "../signin.ts";

const NAME = `ms_scratch_first_start_${process.pid}_${randomBytes(3).toString("hex")}`;
const PASSWORD = "Invented-pass-4471!";
const TEAM = "Invented Team";
const admin = new pg.Client({ connectionString: testDatabaseUrl("postgres") });
const raw = new pg.Client({ connectionString: testDatabaseUrl(NAME) });
const db = createDatabase({ connectionString: testDatabaseUrl(NAME), applicationName: "first-start-test" });
let handle: ReturnType<typeof createRequestHandler> | null = null;
const server = http.createServer((req, res) => handle?.(req, res, new URL(req.url ?? "/", "http://x")));
let base = "",
  lead = "",
  closeSignIn = async () => {};

async function call(method: string, p: string, { cookie, body }: { cookie?: string; body?: object } = {}) {
  const r = await fetch(base + p, {
    method,
    headers: { origin: base, "content-type": "application/json", ...(cookie ? { cookie } : {}) },
    body: body ? JSON.stringify(body) : undefined
  });
  return { status: r.status, body: await r.json(), setCookie: r.headers.getSetCookie() };
}
async function signUp(email: string, name: string, code?: string) {
  const r = await call("POST", "/api/auth/sign-up/email", { body: { email, password: PASSWORD, name, code } });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  const session = r.setCookie.map(c => c.split(";")[0]).find(c => /session_token=/.test(c));
  assert.ok(session, "the sign-up answers a session");
  return session;
}
const firstTeam = (body: object, cookie = lead) => call("POST", "/api/welcome/first-team", { cookie, body });

const TABLES = ["team", "member", "membership", "entity", "app_state", "crm_person", "crm_company", "crm_opportunity"];
/** how many rows each table holds */
async function held() {
  const n: { [table: string]: number } = {};
  for (const t of TABLES) n[t] = (await raw.query(`select count(*)::int as n from ${t}`)).rows[0].n;
  return n;
}
const NOTHING = Object.fromEntries(TABLES.map(t => [t, 0]));
const ONE_TEAM = { ...NOTHING, team: 1, member: 1, membership: 1, entity: 1 };

before(async () => {
  assert.ok(process.env.DATABASE_URL, "DATABASE_URL is not set: this test needs the local Postgres");
  await admin.connect();
  await admin.query(`create database ${NAME}`);
  await applyDatabaseSteps({ connectionString: testDatabaseUrl(NAME) });
  await raw.connect();
  await new Promise<void>(ok => server.listen(0, "127.0.0.1", () => ok()));
  base = `http://127.0.0.1:${portOf(server)}`;
  const env = { DATABASE_URL: testDatabaseUrl(NAME), PORT: String(portOf(server)) };
  const local = createLocal({ settings: null, env, mayJoin: invitationCheck(db) });
  closeSignIn = async () => local.close?.();
  useSignIn(local, "local");
  handle = createRequestHandler({
    app: await createAppRouter({ db, twin: false }),
    signIn: local,
    productName: "Invented Product",
    env
  });
  lead = await signUp("lena.start@example.com", "Lena Start");
});
after(async () => {
  useSignIn(null);
  server.closeAllConnections();
  await new Promise<void>(ok => server.close(() => ok()));
  await closeSignIn();
  await raw.end();
  await db.close();
  await admin.query(`drop database if exists ${NAME} with (force)`);
  await admin.end();
});
beforeEach(async () => {
  await raw.query(`truncate ${TABLES.join(", ")}, crm_contact cascade`);
});

test("a team name alone starts with the agency's own data: a team, no mark, nothing invented", async () => {
  const r = await firstTeam({ teamName: TEAM });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.deepEqual(await held(), ONE_TEAM);
});

test("the sample agency asked for: the team, the mark, the sample need, its ten people and the copy's lines", async t => {
  const log = t.mock.method(console, "log", () => {});
  const r = await firstTeam({ teamName: TEAM, start: "sample" });
  log.mock.restore();
  assert.equal(r.status, 200, JSON.stringify(r.body));
  const n = await held();
  assert.equal(n.team, 1);
  assert.ok(n.crm_person > 0 && n.crm_company > 0 && n.crm_opportunity > 0, JSON.stringify(n));
  const docs = await raw.query("select key, value from app_state where key = any($1::text[])", [
    [MARK, "x.needs", "data"]
  ]);
  const doc = new Map(docs.rows.map(d => [d.key, d.value]));
  assert.ok(doc.has(MARK));
  assert.equal(doc.get("x.needs").d[0].seed, "sample");
  assert.equal(doc.get("data").d.people.length, 10);
  const lines = log.mock.calls.map(c => c.arguments.join(" ")).filter(l => l.startsWith("[welcome]"));
  assert.equal(lines.length, 1);
  assert.match(
    lines[0],
    /^\[welcome\] req=\S+ first team start=sample documents=\d+ people=\d+ clients=\d+ requests=\d+$/
  );
});

test("a sample that cannot be written leaves no team and no half of it, and the same request works afterwards", async t => {
  /* the last file the sample reads is looked for at a place that does not exist: by then the team, the documents and the
     copy's people are in the transaction */
  const read = fs.readFileSync;
  const asked = path.join("sample", "crm", "requests.json");
  let missed = 0;
  t.mock.method(console, "error", () => {});
  const wrong = t.mock.method(fs, "readFileSync", (file: fs.PathOrFileDescriptor, encoding: BufferEncoding) => {
    if (!String(file).endsWith(asked)) return read(file, encoding);
    missed++;
    return read(`${file}.missing`, encoding);
  });
  syncBuiltinESMExports();
  try {
    const r = await firstTeam({ teamName: TEAM, start: "sample" });
    assert.equal(missed, 1, "the wrong path was asked for");
    assert.equal(r.status, 500, JSON.stringify(r.body));
  } finally {
    wrong.mock.restore();
    syncBuiltinESMExports();
  }
  assert.deepEqual(await held(), NOTHING);
  assert.equal((await call("GET", "/api/welcome")).body.firstAccountOpen, true, "the page is where it was");
  const again = await firstTeam({ teamName: TEAM, start: "sample" });
  assert.equal(again.status, 200, JSON.stringify(again.body));
  assert.equal((await held()).team, 1);
});

test("an installation that already holds a need of its own is not given the sample, nor a team", async () => {
  await raw.query("insert into app_state (key, value) values ('x.needs', $1::jsonb)", [
    JSON.stringify({ v: 1, d: [{ need: "Own need", i: 0, seed: "" }] })
  ]);
  const r = await firstTeam({ teamName: TEAM, start: "sample" });
  assert.equal(r.status, 409, JSON.stringify(r.body));
  assert.equal(r.body.error.field, "start");
  assert.deepEqual(await held(), { ...NOTHING, app_state: 1 });
});

test("with another CRM in the settings the sample is not offered, and is refused when asked for", async () => {
  const was = process.env.MOONSHINE_SETTINGS;
  process.env.MOONSHINE_SETTINGS = path.join(ROOT, "server/connectors/fixtures/settings.yaml");
  forgetSettings();
  try {
    assert.equal((await call("GET", "/api/welcome")).body.sample, false);
    const r = await firstTeam({ teamName: TEAM, start: "sample" });
    assert.equal(r.status, 422, JSON.stringify(r.body));
    assert.deepEqual(r.body.error, {
      code: "refused",
      message: "The sample agency is not available with this CRM.",
      field: "start"
    });
    assert.deepEqual(await held(), NOTHING);
  } finally {
    if (was === undefined) delete process.env.MOONSHINE_SETTINGS;
    else process.env.MOONSHINE_SETTINGS = was;
    forgetSettings();
  }
});

test("a team name of 120 characters is accepted; 121, none, another start or a field too many is refused and writes nothing", async () => {
  for (const [body, field] of [
    [{ teamName: "x".repeat(121), start: "sample" }, "teamName"],
    [{ teamName: "  " }, "teamName"],
    [{ start: "own" }, "teamName"],
    [{ teamName: TEAM, start: "both" }, "start"],
    [{ teamName: TEAM, sample: true }, "sample"]
  ] as const) {
    const r = await firstTeam(body);
    assert.equal(r.status, 400, JSON.stringify(r.body));
    assert.equal(r.body.error.field, field);
  }
  assert.deepEqual(await held(), NOTHING);
  assert.equal((await firstTeam({ teamName: "x".repeat(120) })).status, 200);
  assert.equal((await raw.query("select length(name) as n from team")).rows[0].n, 120);
});

test("a second first team is refused and changes nothing, with the sample or without", async () => {
  assert.equal((await firstTeam({ teamName: TEAM })).status, 200);
  for (const start of ["own", "sample"]) {
    const r = await firstTeam({ teamName: "Invented Second Team", start });
    assert.equal(r.status, 409, JSON.stringify(r.body));
    assert.deepEqual(await held(), ONE_TEAM);
  }
});

test("only the administrator is asked: a second account is refused, and writes neither a team nor the sample", async () => {
  const { teamId } = (await firstTeam({ teamName: TEAM })).body;
  const invited = await call("POST", "/api/actions/add-member", {
    cookie: lead,
    body: { name: "Noor Second", email: "noor.second@example.com", teamId, industries: [] }
  });
  const second = await signUp("noor.second@example.com", "Noor Second", invited.body.once?.code);
  await raw.query(`truncate ${TABLES.join(", ")} cascade`);
  const r = await firstTeam({ teamName: TEAM, start: "sample" }, second);
  assert.equal(r.status, 403, JSON.stringify(r.body));
  assert.deepEqual(await held(), NOTHING);
});

test("GET /api/welcome says that the sample is offered, and holds no record and no person", async () => {
  const r = await call("GET", "/api/welcome");
  assert.equal(r.body.sample, true);
  assert.deepEqual(Object.keys(r.body).sort(), ["firstAccountOpen", "sample", "signIn", "signUpClosed", "signUpCode"]);
});
