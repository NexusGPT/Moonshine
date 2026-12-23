/* Contract tests of the need part, over real HTTP on the real router, on a scratch database
   `zz_api_need_<pid>_<hex>` this file creates, migrates (6 scripts), loads with seed state J4 and drops.
   The AI step read-need runs through server/ai/step.ts runStep with an invented fixture runner (the fixed rule
   mockReadNeed of the journeys' fixtures) or the canned runner; no outside address is called.
   Run: DATABASE_URL="postgres://app@127.0.0.1:54329/app_test" node --test 'server/app/routes/need/**\/*.test.ts' */

import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import pg from "pg";
import { createDatabase } from "../../db/index.ts";
import { createAppRouter } from "../../router.ts";
import { loadState } from "../../seed/index.ts";
import { mockReadNeed } from "../../../../journeys/fixtures/mock-nexus.ts";
import { runStep, StepError, promptText } from "../../../ai/step.ts";
import { useStepRunner } from "./_deps.ts";
import {
  needReadSchema,
  needCriteriaReadSchema,
  needsReadSchema,
  needPageReadSchema,
  clientReadSchema
} from "../../../../src/contracts/screens/api-need.ts";
import { actionResultSchema } from "../../../../src/contracts/index.ts";
import { portOf } from "../../../port-of.ts";
const HERE = path.dirname(fileURLToPath(import.meta.url));
const MIGRATE = path.resolve(HERE, "../../migrations/run.ts");
const NEED_TEXT = readFileSync(path.resolve(HERE, "../../../../journeys/fixtures/app/need-hollisant.txt"), "utf8");
const NOW = new Date("2026-12-03T10:00:00Z");
const LENA = { "x-app-test-person": "member-lena" };
const JORIS = { "x-app-test-person": "member-joris" };
const ELIA_NEED = "need-hollisant";
const ELIA_CLIENT = "client-hollisant";
const seen: { step: string; prompt: string; input: { [field: string]: unknown } }[] = [];
const fixtureRunner = {
  run: async req => {
    seen.push(req);
    return { output: mockReadNeed(req.input), sample: false };
  }
};
const useFixture = () =>
  useStepRunner((step, input) => runStep(step, input, { settings: null, connector: fixtureRunner }));

let scratchName;
let adminUrl;
let db;
let server;
let base;

async function call(
  method: string,
  pathname: string,
  { headers = LENA, body }: { headers?: { [name: string]: string }; body?: unknown } = {}
) {
  const res = await fetch(`${base}${pathname}`, {
    method,
    headers: { ...(body === undefined ? {} : { "content-type": "application/json" }), ...headers },
    body: body === undefined ? undefined : JSON.stringify(body)
  });
  const text = await res.text();
  return { status: res.status, body: text ? JSON.parse(text) : null, sql: Number(res.headers.get("x-app-sql")) };
}
const rows = async (sql: string, params: unknown[] = []) => (await db.query(sql, params)).rows;

describe("api-need", () => {
  before(async () => {
    adminUrl = process.env.DATABASE_URL;
    assert.ok(adminUrl, "DATABASE_URL is not set: these tests need the local Postgres");
    assert.ok(["127.0.0.1", "localhost"].includes(new URL(adminUrl).hostname), "local Postgres only");
    scratchName = `zz_api_need_${process.pid}_${randomBytes(3).toString("hex")}`;
    const admin = new pg.Client({ connectionString: adminUrl });
    await admin.connect();
    await admin.query(`create database "${scratchName}"`);
    await admin.end();
    const u = new URL(adminUrl);
    u.pathname = `/${scratchName}`;
    const m = spawnSync(process.execPath, [MIGRATE, "up"], {
      env: { ...process.env, DATABASE_URL: u.toString() },
      encoding: "utf8"
    });
    assert.equal(m.status, 0, `migrations failed: ${m.stderr}`);
    db = createDatabase({ connectionString: u.toString(), applicationName: "app-api-need-test" });
    await loadState("J4", { db, now: NOW, env: { APP_TWIN: "1" } });
    useFixture();
    const router = await createAppRouter({ db, twin: true, roots: [HERE] });
    assert.deepEqual(router.report().failed, [], "every need route file loads");
    server = http.createServer((req, res) => router.handle(req, res, new URL(req.url ?? "/", "http://127.0.0.1")));
    await new Promise(r => server.listen(0, "127.0.0.1", () => r(undefined)));
    base = `http://127.0.0.1:${portOf(server)}`;
  });

  after(async () => {
    if (server)
      await new Promise(r => {
        server.closeAllConnections();
        server.close(() => r(undefined));
      });
    useStepRunner(null);
    if (db) await db.close();
    if (!scratchName) return;
    const admin = new pg.Client({ connectionString: adminUrl });
    await admin.connect();
    await admin.query(`drop database if exists "${scratchName}" with (force)`);
    const left = await admin.query("select count(*)::int as n from pg_database where datname = $1", [scratchName]);
    await admin.end();
    assert.equal(left.rows[0].n, 0, "no scratch database is left");
  });

  it("needs: the Hollisant card with its title and deadline, in one data statement", async () => {
    const r = await call("GET", "/api/screens/needs?scope=team");
    assert.equal(r.status, 200, JSON.stringify(r.body));
    assert.ok(needsReadSchema.safeParse(r.body).success);
    const card = r.body.data.needs.find(n => n.id === ELIA_NEED);
    assert.equal(card.title, "Contract & Claim Manager, Hollisant");
    assert.equal(card.deadline, "2026-12-11");
    assert.equal(card.found, 12);
    assert.equal(card.kept, 2);
    assert.equal(card.stageCounts.Sourced, 2);
    assert.equal(card.mine, true);
    assert.equal(r.sql, 2, "identity statement + one read statement");
  });

  it("needs: scope me of another member holds no Hollisant card", async () => {
    const r = await call("GET", "/api/screens/needs?scope=me", { headers: JORIS });
    assert.equal(r.status, 200);
    assert.equal(
      r.body.data.needs.some(n => n.id === ELIA_NEED),
      false
    );
  });

  it("need-page: funnel, deadline, limit, criteria with met counts, best people, in one data statement", async () => {
    const r = await call("GET", `/api/screens/need-page?needId=${ELIA_NEED}`);
    assert.equal(r.status, 200, JSON.stringify(r.body));
    assert.ok(needPageReadSchema.safeParse(r.body).success);
    const d = r.body.data;
    assert.equal(d.need.deadline, "2026-12-11");
    assert.equal(d.need.limit, "Two profiles at most");
    assert.equal(d.need.client.name, "Hollisant");
    assert.equal(d.found, 12);
    assert.equal(d.kept, 2);
    assert.equal(d.criteria.length, 4);
    assert.equal(d.criteria[0].priority, "must-have");
    assert.ok(d.criteria.some(c => c.metCount > 0));
    assert.equal(d.bestPeople.length, 5);
    assert.equal(d.owners[0].name, "Lena Marivaux");
    assert.equal(r.sql, 2);
  });

  it("need-criteria: the criteria and the client's history, in one data statement", async () => {
    const r = await call("GET", `/api/screens/need-criteria?needId=${ELIA_NEED}`);
    assert.equal(r.status, 200, JSON.stringify(r.body));
    assert.ok(needCriteriaReadSchema.safeParse(r.body).success);
    assert.equal(r.body.data.criteria.length, 4);
    assert.equal(r.body.data.need.clientText.includes("Contract & Claim Manager"), true);
    assert.equal(r.sql, 2);
  });

  it("client: the client, its needs and notes, in one data statement", async () => {
    const r = await call("GET", `/api/screens/client?clientId=${ELIA_CLIENT}`);
    assert.equal(r.status, 200, JSON.stringify(r.body));
    assert.ok(clientReadSchema.safeParse(r.body).success);
    assert.equal(r.body.data.client.name, "Hollisant");
    assert.deepEqual(
      r.body.data.needs.map(n => n.title),
      ["Contract & Claim Manager, Hollisant"]
    );
    assert.equal(r.sql, 2);
  });

  it("need: past needs of the team and the clients, in one data statement", async () => {
    const r = await call("GET", `/api/screens/need?clientId=${ELIA_CLIENT}`);
    assert.equal(r.status, 200, JSON.stringify(r.body));
    assert.ok(needReadSchema.safeParse(r.body).success);
    assert.equal(r.body.data.client.name, "Hollisant");
    assert.equal(r.body.data.pastNeeds[0].id, ELIA_NEED);
    assert.ok(r.body.data.clients.some(c => c.id === ELIA_CLIENT));
    assert.equal(r.sql, 2);
  });

  it("screen reads: unknown need 404 with its field; no identity 401", async () => {
    const r = await call("GET", "/api/screens/need-page?needId=need-none");
    assert.equal(r.status, 404);
    assert.equal(r.body.error.field, "needId");
    const anon = await call("GET", "/api/screens/needs", { headers: {} });
    assert.equal(anon.status, 401);
  });

  it("need-criteria and need-page without a need id: the caller's own latest open need before a teammate's newer one; another team's need never; none is not-found", async () => {
    const add = (id, owner, status, createdAt) =>
      db.query(
        `insert into need (id, client_text, client_id, unit, owner_member_id, deadline, status, decider, created_at, sample)
       values ($1, 'Invented role for the absent-id test', null, null, $2, null, $3, null, $4, true)`,
        [id, owner, status, createdAt]
      );
    await add("zz-need-old-lena", "member-lena", "open", "2026-01-01T09:00:00Z");
    await add("zz-need-won-lena", "member-lena", "won", "2027-01-02T09:00:00Z");
    await add("zz-need-new-ruben", "member-ruben", "open", "2027-01-03T09:00:00Z");
    try {
      for (const id of ["need-criteria", "need-page"]) {
        const absent = await call("GET", `/api/screens/${id}`);
        assert.equal(absent.status, 200, JSON.stringify(absent.body));
        assert.equal(
          absent.body.data.need.id,
          ELIA_NEED,
          `${id}: Lena's latest open need, not teammate Ruben's newer one, not her won one`
        );
        assert.equal(absent.sql, 2, `${id}: still one data statement`);
        const present = await call("GET", `/api/screens/${id}?needId=zz-need-old-lena`);
        assert.equal(present.status, 200);
        assert.equal(present.body.data.need.id, "zz-need-old-lena", `${id}: an id asked for is served as asked`);
        const none = await call("GET", `/api/screens/${id}`, { headers: JORIS });
        assert.equal(none.status, 404, JSON.stringify(none.body));
        assert.equal(none.body.error.code, "not-found");
        assert.equal(none.body.error.field, "needId");
      }
    } finally {
      await db.query("delete from need where id like 'zz-need-%'");
    }
  });

  it("create-need refuses the same text for the same client (conflict, field clientText)", async () => {
    const [{ clientText }] = await rows("select client_text from need where id = $1", [ELIA_NEED]);
    const r = await call("POST", "/api/actions/create-need", { body: { clientText, clientId: ELIA_CLIENT } });
    assert.equal(r.status, 409, JSON.stringify(r.body));
    assert.equal(r.body.ok, false);
    assert.equal(r.body.error.field, "clientText");
  });

  it("read-need writes one need and its criteria from the AI task output", async t => {
    t.mock.timers.enable({ apis: ["Date"], now: NOW.getTime() });
    const created = await call("POST", "/api/actions/create-need", { body: { clientText: NEED_TEXT, clientId: null } });
    assert.equal(created.status, 200, JSON.stringify(created.body));
    assert.ok(actionResultSchema.safeParse(created.body).success);
    const needId = created.body.changes[0].id;
    assert.equal((await rows("select count(*)::int as n from need where id = $1", [needId]))[0].n, 1);

    const read = await call("POST", "/api/actions/read-need", { body: { needId } });
    assert.equal(read.status, 200, JSON.stringify(read.body));
    assert.ok(actionResultSchema.safeParse(read.body).success);
    const crit = await rows(
      "select text, priority, factor, origin, quote from criterion where need_id = $1 order by text",
      [needId]
    );
    assert.deepEqual(
      crit.map(c => [c.text, c.priority, c.origin]),
      [
        ["5 years in contract or claim management", "must-have", "stated"],
        ["Master, technical, commercial or legal, or equivalent", "must-have", "stated"]
      ]
    );
    assert.ok(
      crit.every(c => NEED_TEXT.includes(c.quote)),
      "each quote is word for word from the text"
    );
    assert.equal((await rows("select deadline from need where id = $1", [needId]))[0].deadline, "2026-12-11");
    const stepCalls = seen.filter(r => r.step === "read-need");
    assert.equal(stepCalls.length, 1, "one run of the step read-need");
    assert.equal(
      stepCalls[0].prompt,
      promptText(readFileSync(path.resolve(HERE, "../../../../ai-steps/read-need/prompt.md"), "utf8")),
      "the step's own folder"
    );
    assert.deepEqual(Object.keys(stepCalls[0].input).sort(), ["needText", "today"]);
    assert.equal(
      (await rows("select count(*)::int as n from criterion where need_id = $1 and sample", [needId]))[0].n,
      0,
      "the runner's own answer is no sample"
    );

    const again = await call("POST", "/api/actions/read-need", { body: { needId } });
    assert.equal(again.status, 200);
    assert.equal(
      (await rows("select count(*)::int as n from criterion where need_id = $1", [needId]))[0].n,
      2,
      "a second read replaces, never doubles"
    );
  });

  it("a criterion with no text is refused with its field name, and nothing is written", async () => {
    const before = (await rows("select count(*)::int as n from criterion where need_id = $1", [ELIA_NEED]))[0].n;
    const add = await call("POST", "/api/actions/add-criterion", {
      body: { needId: ELIA_NEED, text: "   ", priority: "nice-to-have" }
    });
    assert.equal(add.status, 400, JSON.stringify(add.body));
    assert.equal(add.body.error.code, "invalid");
    assert.equal(add.body.error.field, "text");
    const [{ id }] = await rows("select id from criterion where need_id = $1 order by id limit 1", [ELIA_NEED]);
    const upd = await call("POST", "/api/actions/update-criterion", { body: { criterionId: id, text: "" } });
    assert.equal(upd.status, 400);
    assert.equal(upd.body.error.field, "text");
    assert.equal((await rows("select count(*)::int as n from criterion where need_id = $1", [ELIA_NEED]))[0].n, before);
  });

  it("add, switch and remove a criterion; another team's member is refused", async () => {
    const add = await call("POST", "/api/actions/add-criterion", {
      body: { needId: ELIA_NEED, text: "infrastructure projects", priority: "nice-to-have" }
    });
    assert.equal(add.status, 200, JSON.stringify(add.body));
    const id = add.body.changes[0].id;
    const [row] = await rows("select origin, factor from criterion where id = $1", [id]);
    assert.deepEqual(row, { origin: "added", factor: null });
    const sw = await call("POST", "/api/actions/update-criterion", {
      body: { criterionId: id, priority: "must-have" }
    });
    assert.equal(sw.status, 200);
    assert.deepEqual(sw.body.changes, [
      { record: "criterion", id, field: "priority", before: "nice-to-have", after: "must-have" }
    ]);
    const other = await call("POST", "/api/actions/remove-criterion", { headers: JORIS, body: { criterionId: id } });
    assert.equal(other.status, 403, JSON.stringify(other.body));
    const rm = await call("POST", "/api/actions/remove-criterion", { body: { criterionId: id } });
    assert.equal(rm.status, 200);
    assert.equal((await rows("select count(*)::int as n from criterion where id = $1", [id]))[0].n, 0);
  });

  it("read-need through the canned runner: the sample answer writes its criteria marked sample", async () => {
    const created = await call("POST", "/api/actions/create-need", {
      body: { clientText: `${NEED_TEXT}\nInvented canned run.`, clientId: null }
    });
    assert.equal(created.status, 200, JSON.stringify(created.body));
    const needId = created.body.changes[0].id;
    useStepRunner((step, input) => runStep(step, input, { settings: null, runner: "canned" }));
    try {
      const read = await call("POST", "/api/actions/read-need", { body: { needId } });
      assert.equal(read.status, 200, JSON.stringify(read.body));
      assert.ok(actionResultSchema.safeParse(read.body).success);
    } finally {
      useFixture();
    }
    const crit = await rows("select sample from criterion where need_id = $1", [needId]);
    assert.ok(crit.length > 0, "the canned answer's criteria are written");
    assert.ok(
      crit.every(c => c.sample === true),
      "every criterion of a sample answer is marked sample"
    );
  });

  it("read-need when the step is not ready answers unavailable naming the step, and writes nothing", async () => {
    const before = (await rows("select count(*)::int as n from criterion where need_id = $1", [ELIA_NEED]))[0].n;
    useStepRunner(async () => {
      throw new StepError("read-need", "no folder ai-steps/read-need/");
    });
    try {
      const r = await call("POST", "/api/actions/read-need", { body: { needId: ELIA_NEED } });
      assert.equal(r.status, 503, JSON.stringify(r.body));
      assert.equal(r.body.error.code, "unavailable");
      assert.match(r.body.error.message, /the AI step read-need/);
    } finally {
      useFixture();
    }
    assert.equal((await rows("select count(*)::int as n from criterion where need_id = $1", [ELIA_NEED]))[0].n, before);
  });
});
