/* What an administrator changes from "Get set up" (setup.ts): a part skipped, the sample agency added and cleared; and that nobody else can.
   The router with a stand-in sign-in of two invented accounts, on a scratch database made from DATABASE_URL and dropped at the
   end. The settings are the repository's own (the sample CRM, no key) unless a test names others. Invented data only.
   Run: DATABASE_URL=... node --test server/app/routes/v3/setup-writes.test.ts */
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import http from "node:http";
import path from "node:path";
import { after, before, beforeEach, test } from "node:test";
import { fileURLToPath } from "node:url";
import pg from "pg";
import { currentConnectors, forgetConnectors } from "../../../connectors/registry.ts";
import { portOf } from "../../../port-of.ts";
import { forgetSettings, loadSettings } from "../../../settings/load.ts";
import { createDatabase } from "../../db/index.ts";
import { testDatabaseUrl } from "../../db/test-server.ts";
import { useSignIn } from "../../identity/signin.ts";
import { up as applyDatabaseSteps } from "../../migrations/runner.ts";
import { createAppRouter } from "../../router.ts";
import { KEYS_DOC } from "../../usecases/connections/connector-keys.ts";
import { MARK, SETUP_KEY } from "../../usecases/setup/start.ts";

const NAME = `ms_scratch_setup_writes_t${process.pid}_${randomBytes(3).toString("hex")}`;
const admin = new pg.Client({ connectionString: testDatabaseUrl("postgres") });
const raw = new pg.Client({ connectionString: testDatabaseUrl(NAME) });
const db = createDatabase({ connectionString: testDatabaseUrl(NAME), applicationName: "setup-writes-test" });
const saved = {
  settings: process.env.MOONSHINE_SETTINGS,
  admins: process.env.APP_ADMIN_USERS,
  mode: process.env.CRM_MODE
};

const ACCOUNTS = new Map([
  [
    "inv-administrator",
    { id: "acc-inv-1", email: null, name: "Invented Administrator", role: "lead", administrator: true }
  ],
  [
    "inv-recruiter",
    { id: "acc-inv-2", email: null, name: "Invented Recruiter", role: "recruiter", administrator: false }
  ]
]);
const signIn = {
  personOf: async () => null,
  sessionOf: async (headers: { cookie?: string }) =>
    ACCOUNTS.get(/(?:^|;\s*)inv_session=([a-z-]+)/.exec(headers.cookie ?? "")?.[1] ?? "") ?? null
};

let server: http.Server, base: string;
/** Starts the next calls on a settings file, the repository's own when none is named, with its connectors loaded as the server does. */
async function useSettings(file?: string) {
  if (file) process.env.MOONSHINE_SETTINGS = file;
  else delete process.env.MOONSHINE_SETTINGS;
  forgetSettings();
  forgetConnectors();
  await currentConnectors(loadSettings(), { db });
}

before(async () => {
  assert.ok(process.env.DATABASE_URL, "DATABASE_URL is not set: this test needs the local Postgres");
  delete process.env.APP_ADMIN_USERS;
  delete process.env.CRM_MODE;
  await admin.connect();
  await admin.query(`create database ${NAME}`);
  await applyDatabaseSteps({ connectionString: testDatabaseUrl(NAME) });
  await raw.connect();
  await useSettings();
  useSignIn(signIn, "stand-in");
  const router = await createAppRouter({ db, twin: false, roots: [path.dirname(fileURLToPath(import.meta.url))] });
  server = http.createServer((req, res) => router.handle(req, res, new URL(req.url ?? "/", "http://127.0.0.1")));
  await new Promise<void>(ok => server.listen(0, "127.0.0.1", () => ok()));
  base = `http://127.0.0.1:${portOf(server)}`;
});
after(async () => {
  useSignIn(null);
  forgetSettings();
  forgetConnectors();
  for (const [name, was] of [
    ["MOONSHINE_SETTINGS", saved.settings],
    ["APP_ADMIN_USERS", saved.admins],
    ["CRM_MODE", saved.mode]
  ] as const)
    if (was === undefined) delete process.env[name];
    else process.env[name] = was;
  await new Promise<void>(ok => server.close(() => ok()));
  await raw.end();
  await db.close();
  await admin.query(`drop database if exists ${NAME} with (force)`);
  await admin.end();
});
beforeEach(async () => {
  await raw.query("truncate app_state, crm_person, crm_company, crm_contact, crm_opportunity, crm_sync_run cascade");
});

async function call(method: string, p: string, { as, body }: { as?: string; body?: object } = {}) {
  const r = await fetch(base + p, {
    method,
    headers: {
      ...(as ? { cookie: `inv_session=${as}` } : {}),
      ...(body ? { "content-type": "application/json" } : {})
    },
    body: body ? JSON.stringify(body) : undefined
  });
  return { status: r.status, body: await r.json() };
}
const ADMIN = "inv-administrator";
const SKIP = "/api/v3/setup/skip",
  SAMPLE = "/api/v3/setup/sample",
  CLEAR = "/api/v3/setup/clear-sample";
const read = async (as = ADMIN) => (await call("GET", "/api/v3/setup", { as })).body;
/** every row the two addresses could write */
async function rows() {
  const { rows: held } = await raw.query(
    `select key as id from app_state union all select id from crm_person union all select crm_id from crm_company
     union all select crm_id from crm_contact union all select crm_id from crm_opportunity order by 1`
  );
  return held.map(r => r.id);
}
const put = (key: string, value: object) =>
  raw.query("insert into app_state (key, value, updated_by) values ($1, $2::jsonb, 'u1')", [
    key,
    JSON.stringify(value)
  ]);
const OWN_NEED = { v: 1, d: [{ need: "Own need", i: 0, seed: "" }] };

test("the CRM skipped, then AI: each answer and the next read hold them, with who skipped", async t => {
  const log = t.mock.method(console, "log", () => {});
  assert.deepEqual(await call("PUT", SKIP, { as: ADMIN, body: { part: "crm" } }), {
    status: 200,
    body: { ok: true, skipped: ["crm"] }
  });
  assert.deepEqual((await read()).skipped, ["crm"]);
  const second = await call("PUT", SKIP, { as: ADMIN, body: { part: "ai-steps" } });
  assert.deepEqual(second.body.skipped, ["crm", "ai-steps"]);
  assert.deepEqual((await read()).skipped, ["crm", "ai-steps"]);
  const row = await raw.query("select value, updated_by from app_state where key = $1", [SETUP_KEY]);
  assert.deepEqual([row.rows[0].value.skipped.crm.by, row.rows[0].updated_by], ["acc-inv-1", "acc-inv-1"]);
  const lines = log.mock.calls.map(c => c.arguments.join(" ")).filter(l => l.startsWith("[app:setup]"));
  assert.equal(lines.length, 2);
  assert.match(lines[0], /^\[app:setup\] req=\S+ user=acc-inv-1 skipped crm$/);
});

test("another part, a field too many or no body is refused, and nothing is written", async () => {
  for (const body of [
    { part: "messaging" },
    { part: "people-search" },
    { part: "crm", by: "someone" },
    {},
    [],
    undefined
  ]) {
    const r = await call("PUT", SKIP, { as: ADMIN, body });
    assert.equal(r.status, 400, JSON.stringify(body));
    assert.equal(r.body.error.code, "invalid");
  }
  assert.deepEqual(await rows(), []);
});

test("the sample agency added to an empty installation: its records are there at the next read, and it is not offered again", async t => {
  t.mock.method(console, "log", () => {});
  const before = await read();
  assert.deepEqual([before.sample, before.mayAddSample, before.steps.need], [false, true, false]);
  const r = await call("POST", SAMPLE, { as: ADMIN });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.ok, true);
  assert.ok(r.body.wrote > 0);
  const now = await read();
  assert.deepEqual([now.sample, now.mayAddSample, now.steps.need], [true, false, false]);
  assert.deepEqual([now.steps.crm, now.copy], [false, null], "the sample's CRM is no connected CRM");
  assert.ok((await rows()).includes(MARK));
});

/** What the AI reads in one reason a recruiter gave: the sample's answer while the sample agency is there. */
const reasons = async () => {
  const need = { title: "Invented need", criteria: [{ id: "c1", name: "Claims", kind: "must", text: "", levels: [] }] };
  const body = { need, reasons: [{ kind: "yes", good: ["c1"], weak: [], new: [], text: "led two claims" }] };
  return (await call("POST", "/api/v3/ai-reasons", { as: ADMIN, body })).body;
};
test("the sample cleared: the next read finds an empty installation, its services refuse at once, and it is offered again", async t => {
  t.mock.method(console, "log", () => {});
  await call("PUT", SKIP, { as: ADMIN, body: { part: "ai-steps" } });
  assert.equal((await call("POST", SAMPLE, { as: ADMIN })).status, 200);
  const { crm } = await currentConnectors(loadSettings());
  assert.ok((await crm.connector.listPeople({})).items.length > 0);
  assert.equal((await reasons()).sample, true);
  assert.equal((await call("POST", CLEAR, { as: "inv-recruiter" })).status, 403);
  assert.ok((await rows()).includes(MARK));

  const r = await call("POST", CLEAR, { as: ADMIN });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.deepEqual(await rows(), [SETUP_KEY], "what was skipped is theirs");
  await assert.rejects(crm.connector.listPeople({}), { code: "not-connected" });
  const asked = await reasons();
  assert.deepEqual([asked.available, asked.sample], [false, false], "the answer to the same question was not kept");
  const now = await read();
  assert.deepEqual([now.sample, now.mayAddSample, now.steps.need, now.skipped], [false, true, false, ["ai-steps"]]);
});

const TOO_LATE = {
  status: 409,
  body: {
    error: { code: "conflict", message: "This installation already holds records of its own.", field: null }
  }
};
test("the sample agency beside a need of their own is refused, and nothing is written", async () => {
  await put("x.needs", OWN_NEED);
  assert.equal((await read()).mayAddSample, false);
  assert.deepEqual(await call("POST", SAMPLE, { as: ADMIN }), TOO_LATE);
  assert.deepEqual(await rows(), ["x.needs"]);
});

test("the sample agency asked for twice at once: one writes it, the other is refused", async t => {
  t.mock.method(console, "log", () => {});
  const both = await Promise.all([call("POST", SAMPLE, { as: ADMIN }), call("POST", SAMPLE, { as: ADMIN })]);
  const [wrote, refused] = both.sort((a, b) => a.status - b.status);
  assert.equal(wrote.status, 200, JSON.stringify(wrote.body));
  assert.deepEqual(refused, TOO_LATE);
});

test("a member can do neither and reads nothing of the services; without a session it is 401; no row is written", async () => {
  for (const [as, status] of [
    ["inv-recruiter", 403],
    [undefined, 401]
  ] as const) {
    assert.equal((await call("PUT", SKIP, { as, body: { part: "crm" } })).status, status);
    assert.equal(
      (await call("PUT", SKIP, { as, body: { part: "messaging" } })).status,
      status,
      "before the body is read"
    );
    assert.equal((await call("POST", SAMPLE, { as })).status, status);
  }
  assert.deepEqual(await rows(), []);
  assert.deepEqual(await call("GET", "/api/v3/setup", { as: "inv-recruiter" }), {
    status: 200,
    body: { admin: false }
  });
});

test("with another CRM in the settings: no sample, and its step is done when its first copy is whole", async t => {
  t.mock.method(console, "log", () => {});
  await useSettings("server/connectors/fixtures/settings.yaml");
  try {
    assert.equal((await read()).mayAddSample, false);
    const r = await call("POST", SAMPLE, { as: ADMIN });
    assert.deepEqual([r.status, r.body.error.code], [422, "refused"]);
    assert.deepEqual(await rows(), []);

    await call("PUT", SKIP, { as: ADMIN, body: { part: "crm" } });
    assert.deepEqual((await read()).skipped, ["crm"]);
    await put(KEYS_DOC, {
      "crm/fixture": { test: { state: "connected", account: "Invented Agency", at: "2026-03-02T09:00:00.000Z" } }
    });
    const connected = await read();
    assert.deepEqual(connected.skipped, [], "connected: the skip counts no more, and nobody undid it");
    assert.deepEqual([connected.steps.crm, connected.parts.crm.account], [false, "Invented Agency"]);
    assert.deepEqual(connected.copy, { state: "none", people: 0, at: null });

    const started = await call("POST", "/api/v3/crm-sync/start", { as: ADMIN, body: { kind: "first" } });
    assert.equal(started.body.started, true, JSON.stringify(started.body));
    let now = await read();
    for (let i = 0; i < 200 && now.copy.state === "copying"; i++) {
      await new Promise(ok => setTimeout(ok, 25));
      now = await read();
    }
    assert.deepEqual([now.copy.state, now.steps.crm], ["whole", true]);
    const sync = await call("GET", "/api/v3/crm-sync", { as: ADMIN });
    assert.deepEqual(sync.body.copy, now.copy, "both addresses say the same");

    await raw.query(
      `insert into crm_sync_run (id, kind, state, started_at, ended_at, progress)
       select 'later', 'manual', 'stopped', now(), now(), progress from crm_sync_run`
    );
    const later = await read();
    assert.deepEqual([later.copy.state, later.steps.crm], ["stopped", true], "a later copy takes nothing back");
  } finally {
    await useSettings();
  }
});
