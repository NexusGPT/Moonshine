/* The hardening of the sign-in (9 December 2026; the bar: H1 to H8 of the outside reading). Run in-process with the start's
   own request handler (gate.ts), the app's router and the local sign-in connector (Better Auth), on scratch databases
   ms_scratch_hard_t<pid>_<hex> (a) and ..._w<pid>_<hex> (b, for the first account of a network start) made from
   DATABASE_URL and dropped at the end. The connector's limits run on a test clock (create({ now })), so a test moves
   time instead of waiting. Invented names, e-mails at example.com. */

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
import { useSignIn } from "../signin.ts";
import { createRequestHandler } from "../gate.ts";
import * as invitations from "../invitations.ts";
import createLocal from "../../../../connectors/sign-in/local/index.ts";
import * as authLib from "../../../../connectors/sign-in/local/lib/auth.ts";
import { createHash } from "node:crypto";
import { portOf } from "../../../port-of.ts";
const pg = createRequire(import.meta.url)("pg");
const HERE = path.dirname(fileURLToPath(import.meta.url));
const MIGRATE = path.resolve(HERE, "../../migrations/run.ts");
const PASSWORD = "Invented-pass-7710!";
const CLOSED = "This sign-up is not open. Ask your team lead for an invitation code.";
/* The rules of the bar and the lead's rulings, written here as numbers (not read from the code under test). */
const MAX_WRONG = 10;
const LIMITS = { perAddress: { window: 60, max: 10 }, perMail: { failures: 5, closedMs: 15 * 60_000 } };
const hashCode = code =>
  createHash("sha256")
    .update(
      String(code)
        .toUpperCase()
        .replace(/[\s-]+/g, "")
    )
    .digest("hex");
const { invitationCheck } = invitations;

type Body = {
  teamId: string;
  undoId: string;
  changes: { id: string }[];
  signIn: { label: string };
  user: { email: string; role: string };
  data: { members: { memberId: string; invited: boolean }[] };
  signUpCode: string | null;
  signUpClosed: string;
  firstAccountOpen: boolean;
  once: { code: string; days: number };
  error?: { code: string; message: string };
  message: string;
};
type Sent = { cookie?: string | null; body?: unknown; headers?: { [name: string]: string } };
type Wire = { status: number | undefined; text: string };
let handleApi: ReturnType<typeof createRequestHandler> | null = null;
let dbUrl: string | undefined;
const welcomeSeen: Body[] =
  []; /* GET /api/welcome on the empty installation, then between the first sign-up and the first team */
let firstCookie,
  adminUrl,
  made: string[] = [],
  db,
  raw,
  server,
  base,
  local,
  lead,
  teamId,
  T = Date.parse("2026-12-09T09:00:00Z");
const now = () => T;
const tick = ms => {
  T += ms;
};
const bodies: { p: string; text: string }[] =
  []; /* every answer body of the run, searched for the session token (H5) */

async function scratch(tag) {
  const name = `ms_scratch_hard_${tag}${process.pid}_${randomBytes(3).toString("hex")}`;
  const u = new URL(adminUrl);
  u.pathname = `/${name}`;
  const admin = new pg.Client({ connectionString: adminUrl });
  await admin.connect();
  await admin.query(`create database "${name}"`);
  await admin.end();
  made.push(name);
  const env: NodeJS.ProcessEnv = { ...process.env, DATABASE_URL: u.toString() };
  delete env.APP_MIGRATE_ALLOW_REMOTE;
  assert.equal(spawnSync(process.execPath, [MIGRATE, "up"], { env, encoding: "utf8" }).status, 0);
  return u.toString();
}

async function call(method: string, p: string, { cookie, body, headers = {} }: Sent = {}) {
  const h: { [name: string]: string } = { origin: base, ...headers };
  if (cookie) h.cookie = cookie;
  if (body) h["content-type"] = "application/json";
  const t0 = performance.now();
  const r = await fetch(base + p, { method, headers: h, body: body ? JSON.stringify(body) : undefined });
  const text = await r.text();
  const ms = performance.now() - t0;
  bodies.push({ p, text });
  let json;
  try {
    json = JSON.parse(text);
  } catch {
    json = text;
  }
  return { status: r.status, body: json, setCookie: r.headers.getSetCookie(), ms };
}
const sessionPair = setCookie => setCookie.map(s => s.split(";")[0]).find(p => /session_token=/.test(p)) ?? null;
const signUp = (email, who, code?, headers?) =>
  call("POST", "/api/auth/sign-up/email", {
    body: { email, password: PASSWORD, name: who, ...(code === undefined ? {} : { code }) },
    headers
  });
const signIn = (email, password = PASSWORD, headers?) =>
  call("POST", "/api/auth/sign-in/email", { body: { email, password }, headers });
const accounts = async email =>
  (await raw.query('select count(*)::int as n from "user" where email = $1', [email])).rows[0].n;
const invite = (email, who = "Invented Person", cookie = lead) =>
  call("POST", "/api/actions/add-member", { cookie, body: { name: who, email, teamId, industries: [] } });
/** The code an add-member with an e-mail shows once (once.code of the action answer). */
const codeOf = r => {
  assert.match(
    String(r.body?.once?.code),
    /^[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}$/,
    `no code shown: ${JSON.stringify(r.body).slice(0, 200)}`
  );
  return r.body.once.code;
};
/** The answer of every team action (routes/team/_action.ts): no other part. */
const SHAPE = ["action", "at", "changes", "ok", "screens", "undoId"];
const fresh = () => tick(LIMITS.perAddress.window * 1000 + 1000); /* a new window of the address limit */

before(async () => {
  adminUrl = process.env.DATABASE_URL;
  assert.ok(adminUrl, "DATABASE_URL is not set: this test needs the local Postgres");
  const url = await scratch("t");
  dbUrl = url;
  db = createDatabase({ connectionString: url, applicationName: "hardening-test" });
  raw = new pg.Client({ connectionString: url });
  await raw.connect();
  handleApi = null;
  server = http.createServer((req, res) => handleApi?.(req, res, new URL(req.url ?? "/", "http://x")));
  await new Promise(ok => server.listen(0, "127.0.0.1", () => ok(undefined)));
  base = `http://127.0.0.1:${portOf(server)}`;
  /* The default start: no limit setting (limits on), this machine only (no setup code). */
  local = createLocal({
    settings: null,
    env: { DATABASE_URL: url, PORT: String(portOf(server)) },
    mayJoin: invitationCheck(db, { env: {} }),
    now
  });
  useSignIn(local, "local");
  const app = await createAppRouter({ db, twin: false });
  handleApi = createRequestHandler({
    app,
    signIn: local,
    productName: "Invented Product",
    env: { PORT: String(portOf(server)) }
  });
  welcomeSeen.push((await call("GET", "/api/welcome")).body);
  const up = await signUp("lena.lead@example.com", "Lena Lead");
  assert.equal(up.status, 200, JSON.stringify(up.body));
  lead = sessionPair(up.setCookie);
  firstCookie = lead;
  welcomeSeen.push((await call("GET", "/api/welcome")).body);
  const team = await call("POST", "/api/welcome/first-team", { cookie: lead, body: { teamName: "Invented Team" } });
  assert.equal(team.status, 200, JSON.stringify(team.body));
  teamId = team.body.teamId;
});

after(async () => {
  useSignIn(null);
  if (server)
    await new Promise(ok => {
      server.closeAllConnections?.();
      server.close(() => ok(undefined));
    });
  await local?.close?.();
  if (raw) await raw.end();
  if (db) await db.close();
  const admin = new pg.Client({ connectionString: adminUrl });
  await admin.connect();
  for (const n of made) await admin.query(`drop database if exists "${n}" with (force)`);
  await admin.end();
});

test("H1 a network start: the first sign-up needs the setup code printed once on the console; none on this machine only", async () => {
  const url = await scratch("w");
  const wdb = createDatabase({ connectionString: url, applicationName: "hardening-wide" });
  const printed: string[] = [];
  const waitPrint = async (list, n) => {
    for (let i = 0; i < 100 && list.length < n; i++) await new Promise(r => setTimeout(r, 20));
  };
  /* start A, then start B (the next start): A's code dies with it */
  const a = invitationCheck(wdb, { env: { MOONSHINE_LISTEN: "all" }, print: l => printed.push(l) });
  await waitPrint(printed, 1);
  const b = invitationCheck(wdb, { env: { MOONSHINE_LISTEN: "all" }, print: l => printed.push(l) });
  await waitPrint(printed, 2);
  assert.equal(printed.length, 2, "one line per start");
  const [codeA, codeB] = printed.map(l => l.match(/: ([A-Z0-9-]{14})$/)?.[1]);
  assert.ok(codeA && codeB && codeA !== codeB, printed.join(" | "));
  assert.equal(await a.first({ code: codeA }), true);
  const c = createLocal({ settings: null, env: { DATABASE_URL: url, PORT: "4999" }, mayJoin: b, now });
  try {
    const none = await c.signUp({ email: "wide.first@example.com", password: PASSWORD, name: "Wide First" });
    const wrong = await c.signUp({
      email: "wide.first@example.com",
      password: PASSWORD,
      name: "Wide First",
      code: "AAAA-BBBB-CCCC"
    });
    const old = await c.signUp({
      email: "wide.first@example.com",
      password: PASSWORD,
      name: "Wide First",
      code: codeA
    });
    for (const r of [none, wrong, old]) assert.deepEqual(r, { ok: false, reason: CLOSED });
    assert.equal((await wdb.query('select count(*)::int as n from "user"')).rows[0].n, 0, "no account made");
    const ok = await c.signUp({
      email: "wide.first@example.com",
      password: PASSWORD,
      name: "Wide First",
      code: codeB.toLowerCase()
    });
    assert.equal(ok.ok, true, ok.reason);
    assert.equal(ok.administrator, true);
    assert.equal(b.holdsSetup(), false, "the setup code dies at the first account");
    const used = await c.signUp({
      email: "wide.second@example.com",
      password: PASSWORD,
      name: "Wide Second",
      code: codeB
    });
    assert.deepEqual(used, { ok: false, reason: CLOSED }, "a used setup code");
    /* the code in no stored row in a readable form, and in no answer of the connector */
    const dump = JSON.stringify(
      (
        await wdb.query(
          'select (select json_agg(u) from "user" u) a, (select json_agg(s) from session s) b, (select json_agg(x) from account x) c, (select json_agg(v) from verification v) d'
        )
      ).rows
    );
    for (const code of [codeA, codeB]) {
      assert.equal(
        dump.includes(code) || dump.includes(code.replace(/-/g, "")),
        false,
        "the setup code in a stored row"
      );
      assert.equal(JSON.stringify([none, wrong, old, ok, used]).includes(code), false, "the setup code in an answer");
    }
    /* a start with an account: no code printed */
    const later: string[] = [];
    const d = invitationCheck(wdb, { env: { MOONSHINE_LISTEN: "all" }, print: l => later.push(l) });
    await new Promise(r => setTimeout(r, 300));
    assert.deepEqual(later, []);
    assert.equal(d.holdsSetup(), false);
  } finally {
    await c.close();
    await wdb.close();
  }
  /* this machine only: no code asked (the lead of before() signed up with none), and none printed */
  const quiet: string[] = [];
  const e = invitationCheck(db, { env: {}, print: l => quiet.push(l) });
  assert.equal(await e.first({}), true);
  assert.deepEqual(quiet, []);
});

test("H8 GET /api/welcome says which code a sign-up needs and the one sentence of a closed sign-up", async () => {
  const r = await call("GET", "/api/welcome");
  assert.equal(r.status, 200);
  assert.deepEqual([r.body.firstAccountOpen, r.body.signUpCode, r.body.signUpClosed], [false, "invitation", CLOSED]);
  assert.deepEqual(
    welcomeSeen.map(w => [w.firstAccountOpen, w.signUpCode]),
    [
      [true, null],
      [true, "invitation"]
    ],
    "empty: no code on this machine; after the first account: an invitation"
  );
  assert.deepEqual(
    [invitations.SIGN_UP_CLOSED, authLib.INVITE_REASON],
    [CLOSED, CLOSED],
    "the page's sentence is the connector's"
  );
});

test("H2 an invitation code: shown once to the team lead, kept hashed, 7 days, one use; no code, a wrong, an expired or a used one is refused", async () => {
  fresh();
  const r = await invite("Noor.Invited@Example.com", "Noor Invited");
  assert.equal(r.status, 200, JSON.stringify(r.body));
  const code = codeOf(r);
  assert.equal(r.body.once.days, 7);
  const row = (
    await raw.query(
      "select value, extract(epoch from (\"expiresAt\" - now()))::int as secs from verification where identifier = 'moonshine-invite:noor.invited@example.com'"
    )
  ).rows[0];
  assert.equal(row.value, `h=${hashCode(code)};t=0;u=0`, "only the hash is kept");
  assert.ok(row.secs > 7 * 86400 - 120 && row.secs <= 7 * 86400, `expires in ${row.secs} s`);
  const team = await call("GET", "/api/screens/team", { cookie: lead });
  assert.equal(JSON.stringify(team.body).includes(code), false, "the code in a later read");
  for (const c of [undefined, "", "AAAA-BBBB-CCCC"]) {
    const no = await signUp("noor.invited@example.com", "Noor Invited", c);
    assert.deepEqual([no.status, no.body.message], [403, CLOSED], String(c));
  }
  await raw.query(
    "update verification set \"expiresAt\" = now() - interval '1 second' where identifier = 'moonshine-invite:noor.invited@example.com'"
  );
  const late = await signUp("noor.invited@example.com", "Noor Invited", code);
  assert.deepEqual([late.status, late.body.message], [403, CLOSED], "an expired code");
  await raw.query(
    "update verification set \"expiresAt\" = now() + interval '7 days' where identifier = 'moonshine-invite:noor.invited@example.com'"
  );
  assert.equal(await accounts("noor.invited@example.com"), 0, "no account made by a refusal");
  fresh();
  const ok = await signUp("noor.invited@example.com", "Noor Invited", code);
  assert.equal(ok.status, 200, JSON.stringify(ok.body));
  assert.equal(ok.body.user.role, "recruiter");
  fresh();
  const again = await signUp("noor.invited@example.com", "Noor Again", code);
  assert.deepEqual([again.status, again.body.message], [403, CLOSED], "a used code");
  assert.equal(await accounts("noor.invited@example.com"), 1);
});

test("H2 ten wrong codes close the invitation; adding the e-mail again replaces the code; two sign-ups with the right code at once make one account", async () => {
  fresh();
  const code = codeOf(await invite("ten.tries@example.com"));
  for (let i = 0; i < MAX_WRONG; i++) {
    tick(4 * 60_000);
    assert.equal((await signUp("ten.tries@example.com", "Ten Tries", `WRNG-${i}AAA-AAAA`)).status, 403);
  }
  tick(16 * 60_000);
  const closed = await signUp("ten.tries@example.com", "Ten Tries", code);
  assert.deepEqual([closed.status, closed.body.message], [403, CLOSED], "the right code after ten wrong ones");
  fresh();
  const first = codeOf(await invite("twice.asked@example.com"));
  const second = await invite("TWICE.asked@example.com");
  assert.equal(second.status, 200, JSON.stringify(second.body));
  assert.notEqual(codeOf(second), first);
  assert.equal(
    (await raw.query("select count(*)::int as n from member where identity = 'twice.asked@example.com'")).rows[0].n,
    1,
    "one pending row"
  );
  assert.equal((await signUp("twice.asked@example.com", "Twice Asked", first)).status, 403, "the replaced code");
  fresh();
  const both = await Promise.all([
    signUp("twice.asked@example.com", "Twice Asked", codeOf(second)),
    signUp("twice.asked@example.com", "Twice Asked", codeOf(second))
  ]);
  assert.deepEqual(both.map(r => r.status).sort(), [200, 403], JSON.stringify(both.map(r => r.body)));
  assert.equal(await accounts("twice.asked@example.com"), 1);
});

test("H3 not invited, an account that exists, a wrong code: one status, one sentence, alike in time; sign-in: one answer for an unknown e-mail and a wrong password", async () => {
  fresh();
  await invite("wrong.code@example.com");
  const cases = {
    notInvited: ["nobody.asked@example.com"],
    exists: ["lena.lead@example.com"],
    wrongCode: ["wrong.code@example.com"]
  };
  const seen: Record<string, [number, Body, number]> = {};
  for (const [k, [mail]] of Object.entries(cases)) {
    const times: number[] = [];
    for (let i = 0; i < 4; i++) {
      tick(16 * 60_000);
      const r = await signUp(mail, "Some Name", "WXYZ-WXYZ-WXYZ");
      times.push(r.ms);
      seen[k] = [r.status, r.body, 0];
    }
    seen[k][2] = times.sort((x, y) => x - y)[1];
  }
  const shapes = Object.values(seen).map(([s, b]) => JSON.stringify([s, b]));
  assert.equal(new Set(shapes).size, 1, shapes.join(" | "));
  assert.deepEqual(JSON.parse(shapes[0]), [403, { code: "SIGN_UP_NOT_OPEN", message: CLOSED }]);
  const ms = Object.values(seen).map(x => x[2]);
  console.log(
    `[H3] median-ish ms of the three refusals: ${JSON.stringify(Object.fromEntries(Object.entries(seen).map(([k, v]) => [k, Math.round(v[2])])))}`
  );
  assert.ok(Math.max(...ms) - Math.min(...ms) < 50, `times ${ms.join(", ")}`);
  fresh();
  const unknown = await signIn("nobody.here@example.com");
  const wrongPw = await signIn("lena.lead@example.com", "Wrong-pass-0000!");
  assert.deepEqual([unknown.status, unknown.body], [wrongPw.status, wrongPw.body]);
  assert.equal(unknown.status, 401);
});

test("H4 the limits, on with no setting: 10 a minute by the socket's address (a header changes nothing), 5 refusals by e-mail, and the person gets in after the wait", async () => {
  fresh();
  const got: number[] = [];
  for (let i = 0; i < 12; i++) {
    const r = await signIn(`guess.${i}@example.com`, "Wrong-pass-1111!", {
      "x-forwarded-for": `198.51.100.${i}`,
      "x-moonshine-peer": `203.0.113.${i}`
    });
    got.push(r.status);
  }
  assert.deepEqual(got, [...Array(10).fill(401), 429, 429], "the 11th and 12th from one address");
  assert.equal(
    (await signUp("any.one@example.com", "Any One", "AAAA-AAAA-AAAA")).status,
    403,
    "sign-up has its own count"
  );
  fresh();
  assert.equal((await signIn("lena.lead@example.com")).status, 200, "a new minute: in");
  /* by e-mail from this address: 5 wrong passwords, then even the right one gets the refusal itself (round 2; before: 429); after 15 minutes it gets in */
  for (let i = 0; i < LIMITS.perMail.failures; i++) {
    tick(1000);
    assert.equal((await signIn("lena.lead@example.com", "Wrong-pass-2222!")).status, 401);
  }
  fresh();
  const shut = await signIn("lena.lead@example.com");
  assert.deepEqual(
    [shut.status, shut.body],
    [401, { code: "INVALID_EMAIL_OR_PASSWORD", message: "Invalid email or password" }],
    JSON.stringify(shut.body)
  );
  tick(LIMITS.perMail.closedMs);
  const open = await signIn("lena.lead@example.com");
  assert.equal(open.status, 200, JSON.stringify(open.body));
  lead = sessionPair(open.setCookie);
});

test("H5 the session token travels in the cookie only: no answer body of the sign-in holds it", async () => {
  fresh();
  const from = bodies.length; /* round 3: the test counts its own bodies, so it stands alone */
  const up = await signIn("lena.lead@example.com");
  assert.equal(up.status, 200, JSON.stringify(up.body));
  const raw1 = up.setCookie.find(s => /session_token=/.test(s));
  assert.ok(raw1);
  assert.match(raw1, /; HttpOnly/i);
  assert.match(raw1, /; SameSite=Lax/i);
  const cookie = sessionPair(up.setCookie);
  const signed = decodeURIComponent(cookie.split("=").slice(1).join("="));
  const token = signed.split(".")[0];
  const read = await call("GET", "/api/auth/get-session", { cookie });
  assert.equal(read.status, 200);
  assert.equal(read.body.user.email, "lena.lead@example.com");
  await call("GET", "/api/auth/list-sessions", { cookie });
  fresh();
  const inn = await signIn("lena.lead@example.com");
  const cookie2 = sessionPair(inn.setCookie);
  const token2 = decodeURIComponent(cookie2.split("=").slice(1).join("=")).split(".")[0];
  await call("POST", "/api/auth/sign-out", { cookie: cookie2, body: {} });
  const first = decodeURIComponent(firstCookie.split("=").slice(1).join("=")).split(
    "."
  )[0]; /* the lead's sign-up of before() */
  const hits = bodies.filter(b => [token, token2, signed, first].some(t => t && b.text.includes(t))).map(b => b.p);
  assert.deepEqual(hits, [], "a body holding the session token");
  assert.ok(
    bodies.length - from >= 5,
    `${bodies.length - from} bodies of this test (sign-in, get-session, list-sessions, sign-in, sign-out), ${bodies.length} searched`
  );
  assert.ok(
    bodies.some(b => b.p === "/api/auth/sign-up/email"),
    "the sign-up body of before() is among those searched"
  );
});

test("H6 withdraw: the code dies; remove: the sessions stop at the next request, the sign-in is refused, the records stay; only a team lead of that team; never the last administrator", async () => {
  fresh();
  const w = await invite("with.drawn@example.com", "With Drawn");
  const wid = w.body.changes[0].id;
  /* the undo of add-member is the withdrawal of its invitation: undoId is the pending member id */
  assert.equal(w.body.undoId, wid, "add-member's undoId names the invitation to withdraw");
  const wd = await call("POST", "/api/actions/withdraw-invitation", {
    cookie: lead,
    body: { memberId: w.body.undoId }
  });
  assert.equal(wd.status, 200, JSON.stringify(wd.body));
  assert.deepEqual(
    Object.keys(wd.body).sort(),
    SHAPE,
    "withdraw-invitation answers the shape of every team action, with no once part"
  );
  assert.equal(
    (
      await raw.query(
        "select count(*)::int as n from verification where identifier = 'moonshine-invite:with.drawn@example.com'"
      )
    ).rows[0].n,
    0,
    "the withdrawn code is deleted"
  );
  assert.deepEqual(
    [
      (await signUp("with.drawn@example.com", "With Drawn", codeOf(w))).status,
      await accounts("with.drawn@example.com")
    ],
    [403, 0]
  );
  fresh();
  const r = await invite("rex.recruiter@example.com", "Rex Recruiter");
  const rid = r.body.changes[0].id;
  const up = await signUp("rex.recruiter@example.com", "Rex Recruiter", codeOf(r));
  const rex = sessionPair(up.setCookie);
  assert.equal((await call("GET", "/api/screens/settings", { cookie: rex })).status, 200, "Rex is in");
  /* a recruiter may not withdraw or remove */
  fresh();
  const p = await invite("pia.pending@example.com", "Pia Pending");
  for (const [a, id] of [
    ["withdraw-invitation", p.body.changes[0].id],
    ["remove-member", rid]
  ]) {
    const no = await call("POST", `/api/actions/${a}`, { cookie: rex, body: { memberId: id } });
    assert.equal(no.status, 403, `${a} by a recruiter: ${JSON.stringify(no.body)}`);
  }
  /* a team lead of another team may not either */
  fresh();
  const o = await invite("otto.other@example.com", "Otto Other");
  const ou = await signUp("otto.other@example.com", "Otto Other", codeOf(o));
  const otto = sessionPair(ou.setCookie);
  const oid = o.body.changes[0].id;
  await raw.query(
    "insert into team (id, name, entity_id, partner_id, sample) values ('team-other-1', 'Other Invented Team', 'entity-other-1', $1, false)",
    [oid]
  );
  await raw.query(
    "insert into membership (id, member_id, team_id, role, effective_from, sample) values ('mem-other-1', $1, 'team-other-1', 'partner', current_date, false)",
    [oid]
  );
  for (const [a, id] of [
    ["withdraw-invitation", p.body.changes[0].id],
    ["remove-member", rid]
  ]) {
    const no = await call("POST", `/api/actions/${a}`, { cookie: otto, body: { memberId: id } });
    assert.equal(no.status, 403, `${a} by another team's lead: ${JSON.stringify(no.body)}`);
  }
  /* the team lead removes Rex */
  const rexSessions = (
    await raw.query(
      'select count(*)::int as n from session s join member b on b.identity = s."userId" where b.id = $1',
      [rid]
    )
  ).rows[0].n;
  assert.equal(rexSessions, 1, "Rex holds one open session before the removal");
  const rm = await call("POST", "/api/actions/remove-member", { cookie: lead, body: { memberId: rid } });
  assert.equal(rm.status, 200, JSON.stringify(rm.body));
  assert.deepEqual(Object.keys(rm.body).sort(), SHAPE, "remove-member answers the shape of every team action");
  assert.equal(
    (
      await raw.query(
        'select count(*)::int as n from session s join member b on b.identity = s."userId" where b.id = $1',
        [rid]
      )
    ).rows[0].n,
    0,
    "Rex's sessions ended"
  );
  assert.equal(
    (await call("GET", "/api/screens/settings", { cookie: rex })).status,
    401,
    "Rex's open session at the next request"
  );
  fresh();
  const back = await signIn("rex.recruiter@example.com");
  assert.equal(back.status, 401, "Rex's sign-in");
  const kept = (await raw.query("select name, identity_kind from member where id = $1", [rid])).rows;
  assert.deepEqual(kept, [{ name: "Rex Recruiter", identity_kind: "local-removed" }], "the row and the name stay");
  const leadId = (
    await raw.query(
      "select b.id from member b join \"user\" u on u.id = b.identity where u.email = 'lena.lead@example.com'"
    )
  ).rows[0].id;
  const last = await call("POST", "/api/actions/remove-member", { cookie: lead, body: { memberId: leadId } });
  assert.equal(last.status, 409, JSON.stringify(last.body));
  /* a removed person's e-mail can be invited again */
  fresh();
  const re = await invite("rex.recruiter@example.com", "Rex Recruiter");
  assert.equal(re.status, 200, JSON.stringify(re.body));
  assert.equal((await signUp("rex.recruiter@example.com", "Rex Recruiter", codeOf(re))).status, 200);
});

test("H7 the invitation check is asked once per sign-up; 50 sign-ups at the same moment against pools of 5 connections: none hangs", {
  timeout: 120_000
}, async () => {
  const url = await scratch("p");
  /* the app side of the check on a pool of 5 too (the connector's own pool is 5, its check pool 2) */
  const pdb = new pg.Pool({ connectionString: url, max: 5, application_name: "hardening-pool" });
  pdb.transaction = async fn => {
    const cl = await pdb.connect();
    try {
      await cl.query("begin");
      const v = await fn(cl);
      await cl.query("commit");
      return v;
    } catch (e) {
      await cl.query("rollback");
      throw e;
    } finally {
      cl.release();
    }
  };
  const real = invitationCheck(pdb, { env: {} });
  let asked = 0;
  const counted = Object.assign(
    async (...a: Parameters<typeof real>) => {
      asked += 1;
      return real(...a);
    },
    { first: real.first, release: real.release, done: real.done }
  );
  const c = createLocal({ settings: null, env: { DATABASE_URL: url, PORT: "4998" }, mayJoin: counted, now });
  try {
    assert.equal((await c.signUp({ email: "pool.lead@example.com", password: PASSWORD, name: "Pool Lead" })).ok, true);
    const codes: string[] = [];
    const { issueInvitationCode } = invitations;
    assert.equal(typeof issueInvitationCode, "function", "the invitation code is issued by identity/invitations.ts");
    for (let i = 0; i < 50; i++) {
      await pdb.query(
        "insert into member (id, identity, identity_kind, name, unit, sample) values ($1, $2, 'local-pending', $3, null, false)",
        [`member-pool-${i}`, `pool.${i}@example.com`, `Pool Person ${i}`]
      );
      codes.push(await pdb.transaction(tx => issueInvitationCode(tx, `pool.${i}@example.com`)));
    }
    asked = 0;
    const t0 = Date.now();
    const all = await Promise.all(
      codes.map((code, i) =>
        Promise.race([
          c.signUp({ email: `pool.${i}@example.com`, password: PASSWORD, name: `Pool Person ${i}`, code }),
          new Promise<{ ok: false; reason: string }>(ok => setTimeout(() => ok({ ok: false, reason: "hung" }), 60_000))
        ])
      )
    );
    const ms = Date.now() - t0;
    console.log(
      `[H7] 50 sign-ups in ${ms} ms; asked ${asked}; made ${all.filter(r => r.ok).length}; hung ${all.filter(r => r.reason === "hung").length}`
    );
    assert.deepEqual(
      all.filter(r => !r.ok),
      [],
      "a sign-up refused or hung"
    );
    assert.equal(asked, 50, "the invitation check is asked once per sign-up");
    assert.equal((await pdb.query('select count(*)::int as n from "user"')).rows[0].n, 51);
  } finally {
    await c.close();
    await pdb.end();
  }
});

test("H8 the Team read marks an invitation nobody has signed up with (invited), so the screen offers Withdraw on it and Remove on the others", async () => {
  fresh();
  const iv = await invite("ivy.invited@example.com", "Ivy Invited");
  const ivId = iv.body.changes[0].id;
  fresh();
  const sv = await invite("sam.signed@example.com", "Sam Signed");
  const svId = sv.body.changes[0].id;
  const up = await signUp("sam.signed@example.com", "Sam Signed", codeOf(sv));
  await call("GET", "/api/screens/settings", {
    cookie: sessionPair(up.setCookie)
  }); /* the first request binds the account to the row */
  const read = await call("GET", "/api/screens/team", { cookie: lead });
  assert.equal(read.status, 200, JSON.stringify(read.body).slice(0, 300));
  const by = Object.fromEntries(read.body.data.members.map(m => [m.memberId, m.invited]));
  assert.deepEqual([by[ivId], by[svId]], [true, false], JSON.stringify(by));
});

test("once: only add-member with an e-mail passes a part shown once; the code is in that answer and nowhere it could be read again (changes, any stored row, a log line)", async () => {
  fresh();
  const said: string[] = [];
  const keep = { log: console.log, error: console.error, warn: console.warn, info: console.info };
  for (const k of Object.keys(keep))
    console[k] = (...a) => {
      said.push(a.map(String).join(" "));
      keep[k](...a);
    };
  let r, up;
  try {
    r = await invite("once.only@example.com", "Once Only");
    up = await signUp("once.only@example.com", "Once Only", codeOf(r));
    await signUp("once.only@example.com", "Once Only", codeOf(r));
  } finally {
    Object.assign(console, keep);
  }
  const code = codeOf(r);
  const forms = [code, code.replace(/-/g, ""), code.toLowerCase()];
  assert.equal(up.status, 200, JSON.stringify(up.body));
  assert.deepEqual(
    Object.keys(r.body).sort(),
    [...SHAPE, "once"].sort(),
    "add-member: the team action's shape plus once"
  );
  assert.deepEqual(Object.keys(r.body.once).sort(), ["code", "days"]);
  assert.equal(
    forms.some(f => JSON.stringify(r.body.changes).includes(f)),
    false,
    "the code in the action's changes"
  );
  /* every row of every table of the app's database, as text (history, undo or any other record included) */
  const tables = (
    await raw.query(
      "select table_name from information_schema.tables where table_schema = 'public' and table_type = 'BASE TABLE'"
    )
  ).rows.map(t => t.table_name);
  const hits: string[] = [];
  for (const t of tables) {
    const n = (
      await raw.query(`select count(*)::int as n from "${t}" x where x::text ilike any ($1)`, [
        forms.map(f => `%${f}%`)
      ])
    ).rows[0].n;
    if (n) hits.push(`${t} ${n}`);
  }
  assert.ok(tables.length > 40, `${tables.length} tables searched`);
  assert.deepEqual(hits, [], "a stored row holding the code");
  assert.equal(said.filter(l => forms.some(f => l.includes(f))).length, 0, "a log line holding the code");
  /* another team action: no once part, add-member without an e-mail neither */
  const nexus = await call("POST", "/api/actions/add-member", {
    cookie: lead,
    body: { name: "Nexus Person", nexusIdentity: "nexus-invented-4410", teamId, industries: [] }
  });
  assert.equal(nexus.status, 200, JSON.stringify(nexus.body));
  assert.deepEqual(Object.keys(nexus.body).sort(), SHAPE, "add-member without an e-mail");
});

test("round 2: a failure after remove-member's commit is logged and answered in words (503), never a silent success; asked again, the sessions end", async () => {
  fresh();
  const f = await invite("fay.fail@example.com", "Fay Fail");
  const fid = f.body.changes[0].id;
  const up = await signUp("fay.fail@example.com", "Fay Fail", codeOf(f));
  const fay = sessionPair(up.setCookie);
  assert.equal((await call("GET", "/api/screens/settings", { cookie: fay })).status, 200);
  const failing = new Proxy(local, {
    get: (t, k) =>
      k === "endAccount"
        ? async () => {
            throw Object.assign(new Error("invented outage"), { code: "invented-down" });
          }
        : Reflect.get(t, k, t)
  });
  const said: string[] = [];
  const keepErr = console.error;
  console.error = (...a) => {
    said.push(a.map(String).join(" "));
    keepErr(...a);
  };
  let r;
  try {
    useSignIn(failing, "local");
    r = await call("POST", "/api/actions/remove-member", { cookie: lead, body: { memberId: fid } });
  } finally {
    useSignIn(local, "local");
    console.error = keepErr;
  }
  assert.deepEqual(
    [r.status, r.body.error?.code, r.body.error?.message],
    [503, "unavailable", "The member is removed, but their open sessions could not be ended: try again."]
  );
  assert.ok(
    said.some(l => l.includes("remove-member") && l.includes("invented-down")),
    said.join(" | ")
  );
  assert.equal(
    (await raw.query("select identity_kind from member where id = $1", [fid])).rows[0].identity_kind,
    "local-removed",
    "the row is closed"
  );
  const again = await call("POST", "/api/actions/remove-member", { cookie: lead, body: { memberId: fid } });
  assert.equal(again.status, 200, JSON.stringify(again.body));
  assert.equal(
    (await call("GET", "/api/screens/settings", { cookie: fay })).status,
    401,
    "her session ended at the second ask"
  );
});

test("round 2: one account is the member of one team only (one member row per account: the unique index on identity_kind and identity)", async () => {
  const acc = (
    await raw.query(
      "select b.identity from member b join \"user\" u on u.id = b.identity where u.email = 'lena.lead@example.com'"
    )
  ).rows[0].identity;
  await assert.rejects(
    raw.query(
      "insert into member (id, identity, identity_kind, name, unit, sample) values ('member-second-row', $1, 'nexus', 'Lena Twice', null, false)",
      [acc]
    ),
    (e: { code?: string; constraint?: string; message: string }) =>
      e.code === "23505" && /member_identity_key/.test(e.constraint ?? e.message)
  );
  /* a person moves teams through membership rows of their one member row; the membership in force is the latest one */
  const inForce = (
    await raw.query(
      "select count(distinct m.member_id)::int as n from membership m join member b on b.id = m.member_id where b.identity = $1",
      [acc]
    )
  ).rows[0].n;
  assert.equal(inForce, 1);
});

test("round 2: a stranger who knows a colleague's e-mail closes it for the stranger's own address only, for 15 minutes; the colleague signs in from another address; the closed answer is the refusal itself", async () => {
  /* a second door on every interface: the stranger comes from ::1, the colleague from 127.0.0.1 (two socket addresses) */
  const wide = http.createServer((req, res) => handleApi?.(req, res, new URL(req.url ?? "/", "http://x")));
  await new Promise(ok => wide.listen(0, "::", () => ok(undefined)));
  const port = portOf(wide);
  const hostOf = new URL(base).host;
  const from = (host, body) =>
    new Promise<Wire>((ok, no) => {
      const data = JSON.stringify(body);
      const q = http.request(
        {
          host,
          port,
          method: "POST",
          path: "/api/auth/sign-in/email",
          headers: {
            host: hostOf,
            origin: base,
            "content-type": "application/json",
            "content-length": Buffer.byteLength(data)
          }
        },
        res => {
          let t = "";
          res.on("data", d => {
            t += d;
          });
          res.on("end", () => ok({ status: res.statusCode, text: t }));
        }
      );
      q.on("error", no);
      q.end(data);
    });
  try {
    fresh();
    const wrong: Wire[] = [];
    for (let i = 0; i < 5; i++) {
      tick(1000);
      wrong.push(await from("::1", { email: "lena.lead@example.com", password: "Wrong-pass-3333!" }));
    }
    assert.deepEqual(
      wrong.map(w => w.status),
      [401, 401, 401, 401, 401]
    );
    tick(1000);
    const shut = await from("::1", { email: "lena.lead@example.com", password: PASSWORD });
    assert.deepEqual(
      [shut.status, shut.text],
      [wrong[0].status, wrong[0].text],
      "the closed answer is the refusal itself, word for word"
    );
    const colleague = await from("127.0.0.1", { email: "lena.lead@example.com", password: PASSWORD });
    assert.equal(colleague.status, 200, `the real person from another address: ${colleague.text}`);
    tick(LIMITS.perMail.closedMs - 5000);
    assert.equal(
      (await from("::1", { email: "lena.lead@example.com", password: PASSWORD })).status,
      401,
      "still closed for the stranger's address before 15 minutes"
    );
    tick(6000);
    assert.equal(
      (await from("::1", { email: "lena.lead@example.com", password: PASSWORD })).status,
      200,
      "open again 15 minutes after the last refusal"
    );
  } finally {
    await new Promise(ok => {
      wide.closeAllConnections?.();
      wide.close(() => ok(undefined));
    });
  }
});

test("round 2: spread over many addresses, 30 refusals of one e-mail in 15 minutes slow its answers by 1 s; they never close it", () => {
  let t = 0;
  const m = authLib.mailLimit(() => t);
  assert.equal(typeof m.slowed, "function", "the by-e-mail count has a slow-down across addresses");
  for (let i = 0; i < 29; i++) {
    t += 1000;
    m.fail("spread@example.com", `198.51.100.${i}`);
  }
  assert.equal(m.slowed("spread@example.com"), false);
  t += 1000;
  m.fail("spread@example.com", "198.51.100.29");
  assert.equal(m.slowed("spread@example.com"), true);
  assert.equal(m.slowMs, 1000);
  assert.equal(m.closed("spread@example.com", "203.0.113.7"), false, "a fresh address is not closed");
  t += 15 * 60_000;
  assert.equal(m.slowed("spread@example.com"), false, "15 minutes later");
});

test("round 2: GET /api/welcome gives the sign-in connector's own label, and no other connector's name or label", async () => {
  const r = await call("GET", "/api/welcome");
  assert.equal(r.status, 200);
  assert.deepEqual(Object.keys(r.body.signIn).sort(), ["label", "start", "way"]);
  assert.equal(r.body.signIn.label, local.label);
  assert.equal(r.body.signIn.label, "Accounts of this app");
  const { loadSettings } = await import("../../../settings/load.ts");
  const { currentConnectors } = await import("../../../connectors/registry.ts");
  const all = await currentConnectors(loadSettings());
  const others = Object.entries(all).filter(([k]) => k !== "sign-in");
  const { KINDS } = await import("../../../connectors/kinds.ts");
  assert.deepEqual(Object.keys(all).sort(), [...KINDS].sort());
  /* the answer's values, without its field names: the field "sample" is a word of this route, not the connector of that name */
  const text = JSON.stringify(r.body).replace(/"\w+":/g, "");
  const leaks = others.flatMap(([k, c]) =>
    [c.label, c.name]
      .filter(w => typeof w === "string" && w.length > 3 && text.includes(`"${w}"`))
      .map(w => `${k}: ${w}`)
  );
  assert.deepEqual(leaks, []);
  for (const c of [all["sign-in"]?.connector]) if (c && "close" in c && typeof c.close === "function") await c.close();
});

test("round 3: with MOONSHINE_TRUSTED_PROXIES naming the proxy, two people behind it do not lock each other; without it, a forged X-Forwarded-For changes nothing", async () => {
  const signInVia = (b, xff, password) =>
    new Promise<Wire>((ok, no) => {
      const u = new URL(b);
      const data = JSON.stringify({ email: "lena.lead@example.com", password });
      const q = http.request(
        {
          host: "127.0.0.1",
          port: u.port,
          method: "POST",
          path: "/api/auth/sign-in/email",
          headers: {
            origin: b,
            "content-type": "application/json",
            "content-length": Buffer.byteLength(data),
            "x-forwarded-for": xff
          }
        },
        res => {
          let t = "";
          res.on("data", d => {
            t += d;
          });
          res.on("end", () => ok({ status: res.statusCode, text: t }));
        }
      );
      q.on("error", no);
      q.end(data);
    });
  /* with the setting: a second door to the same accounts, its connector trusting 127.0.0.1 as the proxy */
  let proxied: ReturnType<typeof createLocal> | null = null;
  const door = http.createServer((req, res) => proxied?.handler(req, res));
  try {
    await new Promise(ok => door.listen(0, "127.0.0.1", () => ok(undefined)));
    const b2 = `http://127.0.0.1:${portOf(door)}`;
    proxied = createLocal({
      settings: null,
      env: { DATABASE_URL: dbUrl, PORT: String(portOf(door)), MOONSHINE_TRUSTED_PROXIES: "127.0.0.1" },
      mayJoin: invitationCheck(db, { env: {} }),
      now
    });
    fresh();
    for (let i = 0; i < 5; i++) {
      tick(1000);
      assert.equal((await signInVia(b2, "198.51.100.7", "Wrong-pass-4444!")).status, 401);
    }
    tick(1000);
    const colleague = await signInVia(b2, "198.51.100.8", PASSWORD);
    assert.equal(colleague.status, 200, `the colleague behind the same proxy: ${colleague.text}`);
    const stranger = await signInVia(b2, "198.51.100.7", PASSWORD);
    assert.equal(stranger.status, 401, "the stranger's own address is closed");
  } finally {
    await new Promise(ok => {
      door.closeAllConnections?.();
      door.close(() => ok(undefined));
    });
    await proxied?.close?.();
  }
  /* without the setting (the default door of this file): the forged header changes nothing, both are 127.0.0.1 */
  fresh();
  for (let i = 0; i < 5; i++) {
    tick(1000);
    assert.equal((await signInVia(base, "198.51.100.7", "Wrong-pass-5555!")).status, 401);
  }
  tick(1000);
  const forged = await signInVia(base, "198.51.100.8", PASSWORD);
  assert.equal(
    forged.status,
    401,
    "a forged X-Forwarded-For from a caller that is not a trusted proxy changes nothing"
  );
  tick(LIMITS.perMail.closedMs + 1000);
  const back = await signIn("lena.lead@example.com");
  assert.equal(back.status, 200, JSON.stringify(back.body));
  lead = sessionPair(back.setCookie);
});
