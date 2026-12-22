/* The invitation of a local installation (option 1): the team lead's add-member takes an e-mail; the member row is the
   pending invitation (identity = the lower-cased e-mail, identity_kind "local-pending", which no session matches); the
   sign-in connector's invitation check (mayJoin) reads such a row; the first sign-in of an account with that e-mail binds
   the row to the account. Run in-process with the start's own request handler (gate.mjs) and the local sign-in
   connector, on a scratch database ms_scratch_coreid_i<pid>_<hex> made from DATABASE_URL and dropped at the end.
   Invented names, e-mails at example.com. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import { createAppRouter } from "../../router.mjs";
import { createDatabase } from "../../db/index.mjs";
import { useSignIn } from "../signin.mjs";
import { createRequestHandler } from "../gate.mjs";
import { invitationCheck } from "../invitations.mjs";
import { readPersonByIdentity } from "../person-query.mjs";
import createLocal from "../../../../connectors/sign-in/local/index.mjs";
import { testScratchDb } from "../../../../journeys/lib/scratch-db.mjs";
import { portOf } from "../../../port-of.mjs";
const pg = createRequire(import.meta.url)("pg");
const HERE = path.dirname(fileURLToPath(import.meta.url));
const MIGRATE = path.resolve(HERE, "../../migrations/run.mjs");
const PASSWORD = "Invented-pass-6631!";

let adminUrl, scratch, url, db, raw, server, base, local, lead, teamId;

/** @param {string} method @param {string} p
    @param {{ cookie?: string | null, body?: unknown, headers?: { [name: string]: string } }} [o] */
async function call(method, p, { cookie, body } = {}) {
  /** @type {{ [name: string]: string }} */
  const h = { origin: base };
  if (cookie) h.cookie = cookie;
  if (body) h["content-type"] = "application/json";
  const r = await fetch(base + p, { method, headers: h, body: body ? JSON.stringify(body) : undefined });
  const text = await r.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = text;
  }
  return { status: r.status, body: json, setCookie: r.headers.getSetCookie() };
}
const sessionPair = setCookie => setCookie.map(s => s.split(";")[0]).find(p => /session_token=/.test(p)) ?? null;
/* Hardening: an invited sign-up carries the code add-member showed once (before: no code). */
const signUp = (email, who, code) =>
  call("POST", "/api/auth/sign-up/email", {
    body: { email, password: PASSWORD, name: who, ...(code ? { code } : {}) }
  });

before(async () => {
  adminUrl = process.env.DATABASE_URL;
  assert.ok(adminUrl, "DATABASE_URL is not set: this test needs the local Postgres");
  scratch = await testScratchDb({ adminUrl, prefix: "ms_scratch_coreid_i" });
  url = scratch.url;
  /** @type {NodeJS.ProcessEnv} */
  const env = { ...process.env, DATABASE_URL: url };
  delete env.APP_MIGRATE_ALLOW_REMOTE;
  assert.equal(spawnSync(process.execPath, [MIGRATE, "up"], { env, encoding: "utf8" }).status, 0);
  db = createDatabase({ connectionString: url, applicationName: "invite-test" });
  raw = new pg.Client({ connectionString: url });
  await raw.connect();
  let handleApi = null;
  server = http.createServer((req, res) => handleApi(req, res, new URL(req.url ?? "/", "http://x")));
  await new Promise(ok => server.listen(0, "127.0.0.1", () => ok(undefined)));
  base = `http://127.0.0.1:${portOf(server)}`;
  local = createLocal({
    settings: null,
    env: { DATABASE_URL: url, PORT: String(portOf(server)) },
    mayJoin: invitationCheck(db)
  });
  useSignIn(local, "local");
  const app = await createAppRouter({ db, twin: false });
  handleApi = createRequestHandler({
    app,
    signIn: local,
    productName: "Invented Product",
    env: { PORT: String(portOf(server)) }
  });
  const up = await signUp("lena.lead@example.com", "Lena Lead");
  assert.equal(up.status, 200, JSON.stringify(up.body));
  lead = sessionPair(up.setCookie);
  const team = await call("POST", "/api/welcome/first-team", { cookie: lead, body: { teamName: "Invented Team" } });
  assert.equal(team.status, 200, JSON.stringify(team.body));
  teamId = team.body.teamId;
});

after(async () => {
  try {
    useSignIn(null);
    if (server)
      await new Promise(ok => {
        server.closeAllConnections?.();
        server.close(() => ok(undefined));
      });
    await local?.close?.();
    if (raw) await raw.end();
    if (db) await db.close();
  } finally {
    await scratch?.drop();
  }
});

const invite = (email, who = "Invented Person") =>
  call("POST", "/api/actions/add-member", { cookie: lead, body: { name: who, email, teamId, industries: [] } });

test("the team lead invites an e-mail: it joins as a recruiter and lands in the team it was added to", async () => {
  const r = await invite("Noor.Invited@Example.com", "Noor Invited");
  assert.equal(r.status, 200, JSON.stringify(r.body));
  const pending = (await raw.query("select identity, identity_kind from member where name = 'Noor Invited'")).rows;
  assert.deepEqual(pending, [{ identity: "noor.invited@example.com", identity_kind: "local-pending" }]);
  const up = await signUp("noor.invited@example.com", "Noor Invited", r.body.once?.code);
  assert.equal(up.status, 200, JSON.stringify(up.body));
  const noor = sessionPair(up.setCookie);
  assert.equal(
    (await call("GET", "/api/screens/settings", { cookie: noor })).status,
    200,
    "the invited person reads a closed screen"
  );
  const rows = (
    await raw.query(
      `select u.role, u.administrator, b.identity_kind, m.team_id, m.role as membership
      from "user" u join member b on b.identity = u.id join membership m on m.member_id = b.id where u.email = $1`,
      ["noor.invited@example.com"]
    )
  ).rows;
  assert.deepEqual(rows, [
    { role: "recruiter", administrator: false, identity_kind: "nexus", team_id: teamId, membership: "member" }
  ]);
  assert.equal(
    (await raw.query("select count(*)::int as n from member where identity_kind = 'local-pending'")).rows[0].n,
    0,
    "the pending row was bound, not copied"
  );
});

test("an e-mail nobody invited is refused", async () => {
  const r = await signUp("ivo.stranger@example.com", "Ivo Stranger");
  assert.equal(r.status, 403, JSON.stringify(r.body));
  assert.equal(
    (await raw.query('select count(*)::int as n from "user" where email = $1', ["ivo.stranger@example.com"])).rows[0].n,
    0
  );
});

/* Adding the same e-mail again replaces the code. */
test("the same e-mail invited twice (any letter case) keeps one pending row and replaces the code", async () => {
  const one = await invite("mara.twice@example.com");
  assert.equal(one.status, 200);
  const again = await invite("MARA.Twice@example.com");
  assert.equal(again.status, 200, JSON.stringify(again.body));
  assert.notEqual(again.body.once.code, one.body.once.code);
  assert.equal(
    (await raw.query("select count(*)::int as n from member where identity = 'mara.twice@example.com'")).rows[0].n,
    1
  );
});

test("a pending row never signs anybody in by itself", async () => {
  assert.equal((await invite("ivo.pending@example.com")).status, 200);
  assert.equal((await call("GET", "/api/screens/settings")).status, 401, "no session");
  const read = await readPersonByIdentity(db, "ivo.pending@example.com");
  assert.equal(read.member, null, "the identity read matched a pending row");
});

test("a removed pending row closes the door again", async () => {
  const tom = await invite("tom.removed@example.com");
  assert.equal(tom.status, 200);
  await raw.query(
    "delete from membership where member_id in (select id from member where identity = 'tom.removed@example.com')"
  );
  await raw.query("delete from member where identity = 'tom.removed@example.com'");
  const r = await signUp(
    "tom.removed@example.com",
    "Tom Removed",
    tom.body.once.code
  ); /* the right code: the row is gone */
  assert.equal(r.status, 403, JSON.stringify(r.body));
});
