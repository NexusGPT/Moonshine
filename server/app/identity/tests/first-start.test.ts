/* The first team (routes/settings/welcome.ts): it writes the team and nothing invented.
   In-process: the start's request handler (gate.ts), the router, the local sign-in connector, a scratch database
   ms_scratch_first_start_<pid>_<hex> made from DATABASE_URL and dropped at the end; each test starts with the administrator's
   account and no team. Invented names, e-mails at example.com. */

import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import http from "node:http";
import { after, before, beforeEach, test } from "node:test";
import pg from "pg";
import createLocal from "../../../../connectors/sign-in/local/index.ts";
import { portOf } from "../../../port-of.ts";
import { createDatabase } from "../../db/index.ts";
import { testDatabaseUrl } from "../../db/test-server.ts";
import { up as applyDatabaseSteps } from "../../migrations/runner.ts";
import { createAppRouter } from "../../router.ts";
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

test("a team name of 120 characters is accepted; 121, none or a field too many is refused and writes nothing", async () => {
  for (const [body, field] of [
    [{ teamName: "x".repeat(121) }, "teamName"],
    [{ teamName: "  " }, "teamName"],
    [{}, "teamName"],
    [{ teamName: TEAM, start: "sample" }, "start"],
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

test("a second first team is refused and changes nothing", async () => {
  assert.equal((await firstTeam({ teamName: TEAM })).status, 200);
  const r = await firstTeam({ teamName: "Invented Second Team" });
  assert.equal(r.status, 409, JSON.stringify(r.body));
  assert.deepEqual(await held(), ONE_TEAM);
});

test("only the administrator is asked: a second account is refused, and writes no team", async () => {
  const { teamId } = (await firstTeam({ teamName: TEAM })).body;
  const invited = await call("POST", "/api/actions/add-member", {
    cookie: lead,
    body: { name: "Noor Second", email: "noor.second@example.com", teamId, industries: [] }
  });
  const second = await signUp("noor.second@example.com", "Noor Second", invited.body.once?.code);
  await raw.query(`truncate ${TABLES.join(", ")} cascade`);
  const r = await firstTeam({ teamName: TEAM }, second);
  assert.equal(r.status, 403, JSON.stringify(r.body));
  assert.deepEqual(await held(), NOTHING);
});

test("GET /api/welcome holds no record and no person", async () => {
  const r = await call("GET", "/api/welcome");
  assert.deepEqual(Object.keys(r.body).sort(), ["firstAccountOpen", "signIn", "signUpClosed", "signUpCode"]);
});
