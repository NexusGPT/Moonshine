/* GET /api/v3/boot/app on the real start (node server/server.ts, the shipped settings: local sign-in, the fixture CRM and
   messaging connectors), with the test opening on (MOONSHINE_TEST_HOOKS=1) so its journal shows every connector call.
   - With no session: the settings' words, brand and the connectors' own names and labels; no view, no channel; 5 requests
     make 0 connector calls.
   - With a session: whether each part is ready, what the agency does without, whether the caller is the administrator; the
     channels are there, and the views once the CRM is ready; 5 requests make the describing calls once per connector (kept a
     short time in the server's memory, boot.ts DESCRIBE_KEEP_MS).
   A free port of its own; a scratch database ms_scratch_copysrv_b<pid>_<hex> made from DATABASE_URL (the start applies its
   steps), dropped at the end. Invented e-mail at example.com. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import net from "node:net";
import path from "node:path";
import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import { portOf } from "../../../port-of.ts";
import { MARK } from "../../usecases/setup/start.ts";

const pg = createRequire(import.meta.url)("pg");
const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "../../../..");
const SERVER = path.join(ROOT, "server/server.ts");
let name,
  child,
  base,
  port,
  out = "",
  cookie,
  scratch;

const freePort = () =>
  new Promise(ok => {
    const s = net.createServer();
    s.listen(0, "127.0.0.1", () => {
      const p = portOf(s);
      s.close(() => ok(p));
    });
  });
const get = async (p, headers = {}) => {
  const r = await fetch(base + p, { headers });
  return { status: r.status, body: await r.json() };
};
const describing = async since =>
  (await get(`/api/test-hooks/journal?since=${since}`)).body.calls.filter(c => c.fn === "views" || c.fn === "channels");
const seqNow = async () => (await get("/api/test-hooks")).body.seq;

/** An invented person's account, and the cookie of their session. code: of their invitation. */
async function signUp(person, code = "") {
  const up = await fetch(`${base}/api/auth/sign-up/email`, {
    method: "POST",
    headers: { origin: base, "content-type": "application/json" },
    body: JSON.stringify({
      email: `${person.toLowerCase().replace(" ", ".")}@example.com`,
      password: "Invented-pass-8820!",
      name: person,
      ...(code ? { code } : {})
    })
  });
  assert.equal(up.status, 200, await up.text());
  return up.headers
    .getSetCookie()
    .map(s => s.split(";")[0])
    .find(p => /session_token=/.test(p));
}

before(async () => {
  assert.ok(process.env.DATABASE_URL, "DATABASE_URL is not set: this test needs the local Postgres");
  name = `ms_scratch_copysrv_b${process.pid}_${randomBytes(3).toString("hex")}`;
  const admin = new pg.Client({ connectionString: process.env.DATABASE_URL });
  await admin.connect();
  await admin.query(`create database "${name}"`);
  await admin.end();
  const u = new URL(process.env.DATABASE_URL);
  u.pathname = `/${name}`;
  port = await freePort();
  base = `http://127.0.0.1:${port}`;
  const env = { ...process.env, PORT: String(port), DATABASE_URL: u.toString(), MOONSHINE_TEST_HOOKS: "1" };
  for (const k of ["APP_TWIN", "MOONSHINE_LISTEN", "MOONSHINE_SETTINGS", "NODE_ENV", "BETTER_AUTH_URL", "CRM_MODE"])
    delete env[k];
  child = spawn(process.execPath, [SERVER], { cwd: ROOT, env });
  child.stdout.on("data", d => {
    out += d;
  });
  child.stderr.on("data", d => {
    out += d;
  });
  const t0 = Date.now();
  while (!out.includes(` on :${port}`) && Date.now() - t0 < 60_000 && child.exitCode === null)
    await new Promise(r => setTimeout(r, 200));
  assert.ok(out.includes(` on :${port}`), out.slice(-2000));
  scratch = new pg.Client({ connectionString: u.toString() });
  await scratch.connect();
  cookie = await signUp("Lena Boot");
});

after(async () => {
  await scratch?.end();
  if (child && child.exitCode === null) {
    child.kill("SIGTERM");
    await new Promise(r => {
      child.once("exit", r);
      setTimeout(r, 5000);
    });
  }
  const admin = new pg.Client({ connectionString: process.env.DATABASE_URL });
  await admin.connect();
  await admin.query(`drop database if exists "${name}" with (force)`);
  await admin.end();
});

test("with no session, boot/app answers the settings' words and brand only, with no connector call", async () => {
  const since = await seqNow();
  let last;
  for (let i = 0; i < 5; i++) {
    last = await get("/api/v3/boot/app");
    assert.equal(last.status, 200);
  }
  assert.ok(last);
  assert.deepEqual(await describing(since), [], "connector calls with no session");
  /* F3: the words and the brand only; which CRM, messaging and AI services the installation uses comes only with a session. */
  assert.deepEqual(Object.keys(last.body).sort(), ["brand", "words"], JSON.stringify(last.body).slice(0, 300));
});

const FOUR = ["crm", "people-search", "messaging", "ai-steps"];
const app = async (as = cookie) => {
  const r = await get("/api/v3/boot/app", { cookie: as });
  assert.equal(r.status, 200);
  return r.body;
};
/** A write of the administrator. */
const write = async (method, p, body) => {
  const headers = { origin: base, "content-type": "application/json", cookie };
  const r = await fetch(base + p, { method, headers, body: JSON.stringify(body) });
  const answer = await r.json();
  assert.equal(r.status, 200, JSON.stringify(answer));
  return answer;
};

test("own data: the four parts are not connected, none is called a sample, and the sample's views are not offered", async () => {
  const since = await seqNow();
  const body = await app();
  for (const kind of FOUR) {
    assert.equal(body.connectors[kind].state, "none", kind);
    assert.ok(!("sample" in body.connectors[kind]), kind);
    assert.ok(body.connectors[kind].label, kind);
  }
  assert.equal(body.connectors["file-reading"].state, "ready");
  assert.deepEqual(body.crm, { views: [] });
  assert.deepEqual([body.skipped, body.admin], [[], true]);
  assert.deepEqual(
    (await describing(since)).filter(c => c.fn === "views"),
    [],
    "a CRM that is not ready is not asked for its views"
  );
  const whole = await get("/api/v3/boot?with=app", { cookie });
  assert.deepEqual(whole.body.app, body, "the start read carries the same part");
});

test("a part the agency does without is named, to the administrator and to a member, who is not one", async () => {
  await write("PUT", "/api/v3/setup/skip", { part: "crm" });
  const { teamId } = await write("POST", "/api/welcome/first-team", { teamName: "Invented Team" });
  const invited = { name: "Noor Boot", email: "noor.boot@example.com", teamId, industries: [] };
  const member = await signUp("Noor Boot", (await write("POST", "/api/actions/add-member", invited)).once.code);
  const [mine, theirs] = [await app(), await app(member)];
  assert.deepEqual([mine.skipped, mine.admin], [["crm"], true]);
  assert.deepEqual([theirs.skipped, theirs.admin], [["crm"], false]);
  assert.equal(theirs.connectors.crm.state, "none");
});

test("the sample agency: the four parts are ready and marked, and 5 requests make each describing call once", async () => {
  await scratch.query("insert into app_state (key, value, updated_by) values ($1, '{}'::jsonb, 'u1')", [MARK]);
  const since = await seqNow();
  let body;
  for (let i = 0; i < 5; i++) body = await app();
  for (const kind of FOUR) {
    assert.equal(body.connectors[kind].state, "ready", kind);
    assert.equal(body.connectors[kind].sample, true, kind);
  }
  assert.ok(!("sample" in body.connectors["file-reading"]));
  assert.ok(body.crm.views.length > 0, "the views count at once, not a minute later");
  assert.ok(Array.isArray(body.messaging?.channels));
  assert.deepEqual(
    (await describing(since)).map(c => `${c.kind}.${c.fn}`),
    ["crm.views"],
    "the channels were kept from the reads above"
  );
  assert.deepEqual(body.sending, { start: "09:00", end: "17:00", zone: "Europe/Brussels", place: "Brussels" });
});
