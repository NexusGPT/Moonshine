/* A person's own accounts (x.connections) are that person's alone: two invented people on one scratch database.
   Ana connects her messaging account, the hourly check finds it stopped; Bo's page then reads no own document at all
   (nothing connected, no stop), an older shared row under the bare key is never answered, and the Team screen's route gives
   each member two states and no e-mail, from the member's connection rows. The handlers of routes/v3/state.ts, routes/v3/connections.ts and the job of
   schedule/connections-check.ts run against a real Postgres database of the test's own (ms_scratch_ownacc_<pid>_<hex>),
   dropped at the end. Run: node --test server/app/routes/v3/state-own.test.ts */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import pg from "pg";
import { IncomingMessage, ServerResponse } from "node:http";
import { Socket } from "node:net";
import { createDatabase } from "../../db/index.ts";
import { ensureState } from "../../crm-copy/schema.ts";
import { routes as stateRoutes } from "./state.ts";
import { routes as connRoutes } from "./connections.ts";
import { runConnectionsCheck } from "../../schedule/connections-check.ts";
import { readTeamAccounts } from "../../usecases/connections/team-accounts.ts";
import { TEST_SERVER } from "../../db/test-server.ts";

const SERVER = TEST_SERVER;
const NAME = `ms_scratch_ownacc_${process.pid}_${randomBytes(3).toString("hex")}`;
let db;

function pick<R extends { method: string; path: string }>(list: R[], method: string, path?: string): R {
  const found = list.find(r => r.method === method && (path === undefined || r.path === path));
  assert.ok(found);
  return found;
}
const GET = pick(stateRoutes, "GET", "/api/v3/state").handler;
const GET1 = pick(stateRoutes, "GET", "/api/v3/state/:key").handler;
const PUT = pick(stateRoutes, "PUT").handler;
const TEAM = pick(connRoutes, "GET", "/api/v3/connections/team-accounts").handler;

/* invented people */
const ANA = { id: "u-ana-invented", email: "ana.invented@example.com" };
const BO = { id: "u-bo-invented", email: "bo.invented@example.com" };

import type { Ctx } from "../../router.ts";
import { ConnectorError } from "../../../connectors/errors.ts";
function ctxOf(who: { id: string; email: string }, { key = "", body }: { key?: string; body?: unknown } = {}): Ctx {
  const req = Object.assign(new IncomingMessage(new Socket()), {
    method: body ? "PUT" : "GET",
    headers: { "x-vibe-auth-via": "session", "x-vibe-user-id": who.id, "x-vibe-user-email": who.email }
  });
  return {
    requestId: "own-test",
    twin: false,
    db,
    query: new URLSearchParams(),
    params: { key },
    req,
    res: new ServerResponse(req),
    url: new URL("http://x/"),
    readJson: async () => body,
    json: (status, b) => {
      throw Object.assign(new Error("json " + status), { sent: { status, body: b } });
    },
    fail: (code, message) => {
      throw Object.assign(new Error(message), { code });
    }
  };
}
const acc = (kind, state) => ({
  kind,
  state,
  real: false,
  paused: false,
  lim: [80, 150, 150],
  rules: { spread: true, wait: true }
});
const innerOf = stored => stored.d;
const docWith = li => ({
  v: 1,
  d: {
    accounts: { li: acc("linkedin", li), ol: acc("outlook", "off"), bd: acc("crm", "ok"), pd: acc("people", "off") },
    log: [],
    range: "7 days",
    team: ""
  }
});
/* a messaging connector whose test fails: the account stopped */
const STOPPED = {
  messaging: {
    name: "stand-in",
    connector: { connect: { test: async () => ({ state: "failed", reason: "invented: the account stopped" }) } }
  }
};

before(async () => {
  const a = new pg.Client({ connectionString: `${SERVER}/postgres` });
  await a.connect();
  await a.query(`create database "${NAME}"`);
  await a.end();
  db = createDatabase({ connectionString: `${SERVER}/${NAME}`, applicationName: "state-own-test" });
  await ensureState(db);
  /* the team read of the CRM copy, as far as the route reads it: two invented members with the people's e-mails */
  await db.query("create table crm_person (id text primary key, kind text, removed_at timestamptz, emails jsonb)");
  await db.query(
    "insert into crm_person values ('resource:1', 'resource', null, $1::jsonb), ('resource:2', 'resource', null, $2::jsonb)",
    [JSON.stringify([ANA.email.toUpperCase()]), JSON.stringify([BO.email])]
  );
  /* the app's own members, as far as the route reads them: each bound to the person's user id */
  await db.query("create table member (id text primary key, identity text)");
  await db.query("insert into member values ('member-ana', $1), ('member-bo', $2)", [ANA.id, BO.id]);
  /* the members' own accounts, as far as the route reads them: their connection rows */
  await db.query(
    "create table connection (id text primary key, member_id text, product text, state text, sample boolean, provider_account_id text)"
  );
});
after(async () => {
  await db?.close?.();
  const a = new pg.Client({ connectionString: `${SERVER}/postgres` });
  await a.connect();
  await a.query(`drop database if exists "${NAME}" with (force)`);
  await a.end();
});

test("two people: the first connects an account and it stops; the second sees nothing connected and no stop", async () => {
  /* an older shared row under the bare key, connected: never answered to anyone */
  await db.query("insert into app_state (key, value, updated_by) values ('x.connections', $1::jsonb, 'older')", [
    JSON.stringify(docWith("ok"))
  ]);

  const put = await PUT(ctxOf(ANA, { key: "x.connections", body: { value: docWith("ok"), base: null, gen: 2 } }));
  assert.ok(put && "ok" in put);
  assert.equal(put.ok, true);

  const team1 = await TEAM(ctxOf(BO));
  assert.deepEqual(
    team1.people,
    { "resource:1": { network: true, email: false } },
    "Ana's network account is connected; Bo has no own document"
  );
  assert.deepEqual(team1.members, {}, "the members of the app are read from their connection rows: none yet");
  assert.ok(!JSON.stringify(team1).includes("@"), "the Team route answers no e-mail");

  for (const test of [
    async () => ({ state: "failed", code: "rate-limited", reason: "asks to wait" }),
    async () => {
      throw new ConnectorError("unavailable");
    }
  ]) {
    const busy = await runConnectionsCheck({
      db,
      connectors: { messaging: { name: "x", connector: { connect: { test } } } }
    });
    assert.equal(busy.note, "1 account of 1 person checked");
    const kept = await GET(ctxOf(ANA));
    assert.ok(kept && "docs" in kept && kept.docs["x.connections"]);
    const { accounts, log } = innerOf(kept.docs["x.connections"]);
    assert.deepEqual([accounts.li.state, log], ["ok", []], "a service that is out for a while stops no account");
  }

  const out = await runConnectionsCheck({ db, connectors: STOPPED, now: new Date("2026-12-09T10:00:00Z") });
  assert.equal(out.note, "1 account of 1 person checked; stopped: 1");

  const ana = await GET(ctxOf(ANA));
  assert.ok(ana && "docs" in ana);
  assert.ok(ana.docs["x.connections"]);
  const mine = innerOf(ana.docs["x.connections"]);
  assert.equal(mine.accounts.li.state, "down", "Ana's own account stopped");
  assert.ok(
    mine.log.some(l => l.ev === "stop"),
    "Ana's log holds the stop"
  );

  const bo = await GET(ctxOf(BO));
  assert.ok(bo && "docs" in bo);
  assert.equal(bo.docs["x.connections"], undefined, "Bo reads no own document: nothing connected, no stop");
  assert.ok(!JSON.stringify(bo).includes("invented: the account stopped"), "Bo's answer holds nothing of Ana's stop");
  await assert.rejects(GET1(ctxOf(BO, { key: "x.connections" })), (e: { code?: string }) => e.code === "not-found");

  await PUT(ctxOf(BO, { key: "x.connections", body: { value: docWith("off"), base: null, gen: 2 } }));
  const boAgain = await GET(ctxOf(BO));
  assert.ok(boAgain && "docs" in boAgain && boAgain.docs["x.connections"]);
  const bo2 = innerOf(boAgain.docs["x.connections"]);
  assert.equal(bo2.accounts.li.state, "off");
  assert.deepEqual(bo2.log, []);
  const anaAgain = await GET(ctxOf(ANA));
  assert.ok(anaAgain && "docs" in anaAgain && anaAgain.docs["x.connections"]);
  assert.equal(
    innerOf(anaAgain.docs["x.connections"]).accounts.li.state,
    "down",
    "Bo's save leaves Ana's document as it was"
  );

  const team2 = await TEAM(ctxOf(ANA));
  assert.deepEqual(team2.people, {
    "resource:1": { network: false, email: false },
    "resource:2": { network: false, email: false }
  });
});

test("a member signed in through the messaging connector (a connection row, no own document) is connected on the Team screen; a sample row never is", async () => {
  await db.query("insert into member values ('member-cy', 'u-cy-invented')");
  await db.query(
    "insert into connection values ('conn-cy-li', 'member-cy', 'LinkedIn', 'connected', false), ('conn-cy-ol', 'member-cy', 'Outlook', 'stopped', false), ('conn-bo-ol', 'member-bo', 'Outlook', 'connected', true)"
  );
  const team = await TEAM(ctxOf(BO));
  assert.deepEqual(
    team.members["member-cy"],
    { network: true, email: false, week: [0, 0, 0, 0, 0, 0, 0], today: { inv: 0, msg: 0, inm: 0, mail: 0 } },
    "Cy has no own document: the row is the record"
  );
  assert.equal(team.members["member-bo"], undefined, "Bo's only row is a sample: Bo is not named, so not connected");
  assert.ok(!JSON.stringify(team).includes("@"), "no e-mail");
});

test("the sends of this week are counted from the account each record names, whoever the sequence belongs to now; a dry run is none", async () => {
  await db.query("update connection set provider_account_id = 'acc-' || id");
  const now = new Date("2026-12-23T10:00:00Z") /* a Wednesday */,
    sent = (on: string, more: object) => ({
      ch: "msg",
      on,
      by: "timer",
      account: "acc-conn-cy-li",
      dry: false,
      ...more
    });
  const steps = [
    sent("2026-12-20T22:59:00Z", {}) /* Sunday 23:59 in Brussels: last week */,
    sent("2026-12-20T23:30:00Z", { ch: "inv" }) /* Monday 00:30 in Brussels */,
    sent("2026-12-23T09:00:00Z", {}),
    sent("2026-12-23T09:00:00Z", { ch: "out", account: "acc-conn-cy-ol" }),
    sent("2026-12-23T09:00:00Z", { dry: true }),
    sent("2026-12-23T09:00:00Z", { failed: "refused" }),
    sent("2026-12-23T09:00:00Z", { already: "connected" }),
    sent("2026-12-23T09:00:00Z", { account: "acc-of-nobody" })
  ];
  const campaign = {
    "@campaign": { account: "acc-conn-cy-li" },
    "olga-invented": { steps: { 0: { ch: "inv", on: "2026-12-22T09:00:00Z", by: "campaign", dry: false } } }
  };
  await db.query("insert into app_state (key, value, updated_by) values ('x.sequences', $1::jsonb, 'schedule')", [
    JSON.stringify({ v: 1, d: { list: [], enrolled: {}, runs: { s1: { "ilse-invented": { steps } }, s2: campaign } } })
  ]);
  const { members } = await readTeamAccounts(db, now);
  assert.deepEqual(members["member-cy"], {
    network: true,
    email: false,
    week: [1, 1, 2, 0, 0, 0, 0],
    today: { inv: 0, msg: 1, inm: 0, mail: 1 }
  });
  await db.query("delete from app_state where key = 'x.sequences'");
});

test("a new need being written is its writer's alone", async () => {
  const draft = (title: string) => ({ value: { v: 1, d: { d: { title } } }, base: null, gen: 2 });
  await PUT(ctxOf(ANA, { key: "ui.newneed", body: draft("Ana's need") }));
  const bo = await GET(ctxOf(BO));
  assert.ok(bo && "docs" in bo);
  assert.equal(bo.docs["ui.newneed"], undefined, "Bo never reads Ana's draft");
  await PUT(ctxOf(BO, { key: "ui.newneed", body: draft("Bo's need") }));
  const ana = await GET(ctxOf(ANA));
  assert.ok(ana && "docs" in ana);
  assert.deepEqual(ana.docs["ui.newneed"], draft("Ana's need").value, "Bo's draft leaves Ana's as it was");
});

test("the filters, the ticked people, the views and the search being written are each person's own", async () => {
  for (const key of ["ui.needs", "ui.home", "ui.table", "ui.search"]) {
    const of = (who: string) => ({ value: { v: 1, d: { who } }, base: null, gen: 2 });
    await PUT(ctxOf(ANA, { key, body: of("Ana") }));
    const before = await GET(ctxOf(BO));
    assert.ok(before && "docs" in before);
    assert.equal(before.docs[key], undefined, `${key}: Bo never reads Ana's`);
    await PUT(ctxOf(BO, { key, body: of("Bo") }));
    const ana = await GET(ctxOf(ANA));
    assert.ok(ana && "docs" in ana);
    assert.deepEqual(ana.docs[key], of("Ana").value, `${key}: Bo's leaves Ana's as it was`);
  }
});
