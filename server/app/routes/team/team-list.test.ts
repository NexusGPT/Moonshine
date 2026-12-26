/* The Team screen's one list, on the server: GET /api/screens/team gives every person of the team with the e-mail, the
   role and the state ("active", "invited" with the day the code ends, "ended"); add-member invites with either role;
   change-role turns a recruiter into a team lead and back, only for a team lead of that team, never taking the role from
   the last team lead. Run in-process with the start's own request handler (identity/gate.ts), the app's router and the
   local sign-in connector, on a scratch database ms_scratch_tlist_<pid>_<hex> made from DATABASE_URL and dropped at
   the end. Invented names, e-mails at example.com. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import { createAppRouter } from "../../router.ts";
import { createDatabase } from "../../db/index.ts";
import { useSignIn } from "../../identity/signin.ts";
import { createRequestHandler } from "../../identity/gate.ts";
import { invitationCheck } from "../../identity/invitations.ts";
import createLocal from "../../../../connectors/sign-in/local/index.ts";
import { portOf } from "../../../port-of.ts";

const pg = createRequire(import.meta.url)("pg");
const HERE = path.dirname(fileURLToPath(import.meta.url));
const MIGRATE = path.resolve(HERE, "../../migrations/run.ts");
const PASSWORD = "Invented-pass-8830!";
let adminUrl, name, db, raw, server, base, local, lead, teamId;

const EMPTY: Body = { data: { members: [] }, teamId: "", changes: [], error: { message: "" } };
type Member = { name: string; role: string; memberId: string };
/** What the routes answer, as the tests read it. */
type Body = {
  data: { members: Member[] };
  teamId: string;
  once?: { code?: string };
  changes: { id: string; record: string; field: string; before: unknown; after: unknown }[];
  error: { message: string };
};
async function call(
  method: string,
  p: string,
  { cookie, body, origin }: { cookie?: string | null; body?: unknown; origin?: string } = {}
) {
  const h: { [name: string]: string } = { origin: origin ?? base };
  if (cookie) h.cookie = cookie;
  if (body) h["content-type"] = "application/json";
  const r = await fetch(base + p, { method, headers: h, body: body ? JSON.stringify(body) : undefined });
  const text = await r.text();
  let json: Body;
  try {
    json = JSON.parse(text);
  } catch {
    json = { ...EMPTY, error: { message: text } };
  }
  return { status: r.status, body: json, setCookie: r.headers.getSetCookie() };
}
const sessionPair = setCookie => setCookie.map(s => s.split(";")[0]).find(p => /session_token=/.test(p)) ?? null;
const signUp = (email, who, code?) =>
  call("POST", "/api/auth/sign-up/email", {
    body: { email, password: PASSWORD, name: who, ...(code ? { code } : {}) }
  });
const invite = (email, who, role?, cookie = lead) =>
  call("POST", "/api/actions/add-member", {
    cookie,
    body: { name: who, email, teamId, industries: [], ...(role ? { role } : {}) }
  });
const team = async (cookie = lead) => {
  const r = await call("GET", "/api/screens/team", { cookie });
  assert.equal(r.status, 200, JSON.stringify(r.body).slice(0, 300));
  return r.body.data;
};
const line = (data, who) => data.members.find(m => m.name === who);

before(async () => {
  adminUrl = process.env.DATABASE_URL;
  assert.ok(adminUrl, "DATABASE_URL is not set: this test needs the local Postgres");
  name = `ms_scratch_tlist_${process.pid}_${randomBytes(3).toString("hex")}`;
  const u = new URL(adminUrl);
  u.pathname = `/${name}`;
  const admin = new pg.Client({ connectionString: adminUrl });
  await admin.connect();
  await admin.query(`create database "${name}"`);
  await admin.end();
  const env: NodeJS.ProcessEnv = { ...process.env, DATABASE_URL: u.toString() };
  delete env.APP_MIGRATE_ALLOW_REMOTE;
  assert.equal(spawnSync(process.execPath, [MIGRATE, "up"], { env, encoding: "utf8" }).status, 0);
  db = createDatabase({ connectionString: u.toString(), applicationName: "team-list-test" });
  raw = new pg.Client({ connectionString: u.toString() });
  await raw.connect();
  let handleApi: ReturnType<typeof createRequestHandler> | undefined;
  server = http.createServer((req, res) => handleApi?.(req, res, new URL(req.url ?? "/", "http://x")));
  await new Promise(ok => server.listen(0, "127.0.0.1", ok));
  base = `http://127.0.0.1:${portOf(server)}`;
  local = createLocal({
    settings: null,
    env: { DATABASE_URL: u.toString(), PORT: String(portOf(server)) },
    mayJoin: invitationCheck(db, { env: {} }),
    limits: false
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
  const t = await call("POST", "/api/welcome/first-team", { cookie: lead, body: { teamName: "Invented Team" } });
  assert.equal(t.status, 200, JSON.stringify(t.body));
  teamId = t.body.teamId;
});

after(async () => {
  useSignIn(null);
  if (server)
    await new Promise(ok => {
      server.closeAllConnections?.();
      server.close(ok);
    });
  await local?.close?.();
  if (raw) await raw.end();
  if (db) await db.close();
  const admin = new pg.Client({ connectionString: adminUrl });
  await admin.connect();
  await admin.query(`drop database if exists "${name}" with (force)`);
  await admin.end();
});

let rex, ida;

test("a team of one lead, one recruiter and one invited person: three lines, each with its e-mail, role and state", async () => {
  const r = await invite("rex.recruiter@example.com", "Rex Recruiter");
  assert.equal(r.status, 200, JSON.stringify(r.body));
  const up = await signUp("rex.recruiter@example.com", "Rex Recruiter", r.body.once?.code);
  assert.equal(up.status, 200, JSON.stringify(up.body));
  rex = sessionPair(up.setCookie);
  assert.equal(
    (await call("GET", "/api/screens/team", { cookie: rex })).status,
    200,
    "the first request binds the account"
  );
  ida = await invite("ida.invited@example.com", "Ida Invited");
  assert.equal(ida.status, 200, JSON.stringify(ida.body));
  const data = await team();
  assert.equal(data.members.length, 3, JSON.stringify(data.members.map(m => m.name)));
  const pick = m => ({
    email: m.email,
    role: m.role,
    access: m.access,
    account: typeof m.userId === "string",
    ends: typeof m.inviteEndsAt === "string"
  });
  assert.deepEqual(pick(line(data, "Lena Lead")), {
    email: "lena.lead@example.com",
    role: "partner",
    access: "active",
    account: true,
    ends: false
  });
  assert.deepEqual(pick(line(data, "Rex Recruiter")), {
    email: "rex.recruiter@example.com",
    role: "member",
    access: "active",
    account: true,
    ends: false
  });
  assert.deepEqual(pick(line(data, "Ida Invited")), {
    email: "ida.invited@example.com",
    role: "member",
    access: "invited",
    account: false,
    ends: true
  });
  const days = (Date.parse(line(data, "Ida Invited").inviteEndsAt) - Date.now()) / 86_400_000;
  assert.ok(days > 6.9 && days <= 7, `the code ends in ${days} days`);
  /* a recruiter reads the same list */
  const seen = await team(rex);
  assert.deepEqual(seen.members.map(m => m.name).sort(), data.members.map(m => m.name).sort());
});

test("the invited person becomes active after the sign-up; an invitation whose code ran out reads ended", async () => {
  const up = await signUp("ida.invited@example.com", "Ida Invited", ida.body.once?.code);
  assert.equal(up.status, 200, JSON.stringify(up.body));
  assert.equal((await call("GET", "/api/screens/team", { cookie: sessionPair(up.setCookie) })).status, 200);
  assert.equal(line(await team(), "Ida Invited").access, "active");
  const old = await invite("otto.old@example.com", "Otto Old");
  assert.equal(old.status, 200);
  await raw.query(
    "update verification set \"expiresAt\" = now() - interval '1 minute' where identifier = 'moonshine-invite:otto.old@example.com'"
  );
  assert.equal(line(await team(), "Otto Old").access, "ended");
});

test("a person who already has an account is not invited: nobody could use the code", async () => {
  const before = (await team()).members.length;
  const r = await invite(" Rex.Recruiter@example.com ", "Rex Recruiter");
  assert.equal(r.status, 409, JSON.stringify(r.body));
  assert.match(r.body.error.message, /already a member/);
  assert.equal((await team()).members.length, before, "no second line for the same person");
});

test("an invitation can be made with the team lead role", async () => {
  const r = await invite("pia.partner@example.com", "Pia Partner", "partner");
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(line(await team(), "Pia Partner").role, "partner");
});

test("a team lead changes a role, the list shows it, and the change is kept as a membership row with the action's changes", async () => {
  const rexId = line(await team(), "Rex Recruiter").memberId;
  const before = (await raw.query("select count(*)::int as n from membership where member_id = $1", [rexId])).rows[0].n;
  const up = await call("POST", "/api/actions/change-role", {
    cookie: lead,
    body: { memberId: rexId, role: "partner" }
  });
  assert.equal(up.status, 200, JSON.stringify(up.body));
  assert.deepEqual(
    up.body.changes.map(c => [c.record, c.field, c.before, c.after]),
    [["membership", "role", "member", "partner"]]
  );
  assert.equal(line(await team(), "Rex Recruiter").role, "partner");
  const rows = (
    await raw.query("select role from membership where member_id = $1 order by effective_from, id", [rexId])
  ).rows;
  assert.ok(rows.length >= before, "the membership rows stay");
  const back = await call("POST", "/api/actions/change-role", {
    cookie: lead,
    body: { memberId: rexId, role: "member" }
  });
  assert.equal(back.status, 200, JSON.stringify(back.body));
  assert.equal(line(await team(), "Rex Recruiter").role, "member");
});

test("the last team lead of a team keeps the role; the refusal says why in plain words", async () => {
  /* Pia is invited as a team lead and has not signed up: Lena is the only lead who can sign in */
  const early = await call("POST", "/api/actions/change-role", {
    cookie: lead,
    body: { memberId: line(await team(), "Lena Lead").memberId, role: "member" }
  });
  assert.equal(early.status, 409, "an invited lead does not count");
  const pia = line(await team(), "Pia Partner");
  assert.ok(pia, "the person invited as a team lead is on the list");
  assert.equal(
    (await call("POST", "/api/actions/change-role", { cookie: lead, body: { memberId: pia.memberId, role: "member" } }))
      .status,
    200
  );
  const me = line(await team(), "Lena Lead");
  const r = await call("POST", "/api/actions/change-role", {
    cookie: lead,
    body: { memberId: me.memberId, role: "member" }
  });
  assert.equal(r.status, 409, JSON.stringify(r.body));
  assert.equal(r.body.error.message, "A team needs at least one team lead: make someone else team lead first.");
  assert.equal(line(await team(), "Lena Lead").role, "partner");
});

test("a recruiter and a team lead of another team are refused by the server; a change from another site is refused", async () => {
  const lena = line(await team(), "Lena Lead");
  const ida2 = line(await team(), "Ida Invited");
  const byRecruiter = await call("POST", "/api/actions/change-role", {
    cookie: rex,
    body: { memberId: ida2.memberId, role: "partner" }
  });
  assert.equal(byRecruiter.status, 403, JSON.stringify(byRecruiter.body));
  /* a team lead of another team */
  const o = await invite("olga.other@example.com", "Olga Other");
  const up = await signUp("olga.other@example.com", "Olga Other", o.body.once?.code);
  const olga = sessionPair(up.setCookie);
  assert.equal((await call("GET", "/api/screens/team", { cookie: olga })).status, 200);
  const oid = o.body.changes[0].id;
  await raw.query(
    "insert into team (id, name, entity_id, partner_id, sample) values ('team-other-7', 'Other Invented Team', 'entity-other-7', $1, false)",
    [oid]
  );
  await raw.query(
    "insert into membership (id, member_id, team_id, role, effective_from, sample) values ('mem-zz-other-7', $1, 'team-other-7', 'partner', current_date, false)",
    [oid]
  );
  const byOther = await call("POST", "/api/actions/change-role", {
    cookie: olga,
    body: { memberId: ida2.memberId, role: "partner" }
  });
  assert.equal(byOther.status, 403, JSON.stringify(byOther.body));
  const foreign = await call("POST", "/api/actions/change-role", {
    cookie: lead,
    body: { memberId: ida2.memberId, role: "partner" },
    origin: "https://elsewhere.example.com"
  });
  assert.equal(foreign.status, 403, JSON.stringify(foreign.body));
  const leaves = await call("POST", "/api/actions/remove-member", { cookie: olga, body: { memberId: oid } });
  assert.equal(leaves.status, 409, "the only lead of a team cannot be removed from it");
  assert.equal(leaves.body.error.message, "A team needs at least one team lead: make someone else team lead first.");
  assert.equal(line(await team(), "Ida Invited").role, "member");
  assert.equal(lena.role, "partner");
});
