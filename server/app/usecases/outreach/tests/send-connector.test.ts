/* The send route against the messaging connector the settings name: the contracts' fixture connector
   (server/connectors/fixtures/messaging/, MOONSHINE_SETTINGS=server/connectors/fixtures/settings.yaml), the REAL
   router over HTTP on port 0, a scratch database `ms_scratch_core_messaging_send_<pid>_<hex>` (created, migrated,
   seeded with state J22, dropped). Invented data only (the seed's invented people and drafts).
   The network guard is on for the whole file: every socket this process opens to a host other than this machine's
   loopback is counted and refused before any packet; the count must stay 0.
   Run: DATABASE_URL="postgres://app@127.0.0.1:54329/app_test" node --test server/app/usecases/outreach/tests/send-connector.test.ts */

import { describe, it, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import net from "node:net";
import path from "node:path";
import { readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { fileURLToPath } from "node:url";
import pg from "pg";
import { createDatabase } from "../../../db/index.ts";
import { createAppRouter } from "../../../router.ts";
import { loadState } from "../../../seed/index.ts";
import { loadSettings, forgetSettings } from "../../../../settings/load.ts";
import { currentConnectors, forgetConnectors } from "../../../../connectors/registry.ts";
import { ConnectorError } from "../../../../connectors/errors.ts";
import messagingContract from "../../../../connectors/contracts/messaging.ts";

/* The network guard: on before anything connects. */
const LOOPBACK = new Set(["127.0.0.1", "localhost", "::1"]);
const outsideSockets: string[] = [];
const realConnect = net.Socket.prototype.connect;
net.Socket.prototype.connect = function guarded(...args) {
  const a = Array.isArray(args[0]) ? args[0] : args;
  const o = a[0] && typeof a[0] === "object" ? a[0] : null;
  const host = o
    ? o.path
      ? null
      : (o.host ?? o.hostname ?? "localhost")
    : typeof a[0] === "string" && !/^\d+$/.test(a[0])
      ? null
      : typeof a[1] === "string"
        ? a[1]
        : "localhost";
  if (host !== null && !LOOPBACK.has(host)) {
    outsideSockets.push(`${host}:${o ? o.port : a[0]}`);
    process.nextTick(() =>
      this.destroy(Object.assign(new Error("a test opened a socket outside this machine"), { code: "ECONNREFUSED" }))
    );
    return this;
  }
  return Reflect.apply(realConnect, this, args);
};

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROUTES = path.resolve(HERE, "../../../routes/outreach");
const MIGRATE = path.resolve(HERE, "../../../migrations/run.ts");
const FIXTURE_SETTINGS = path.resolve(HERE, "../../../../connectors/fixtures/settings.yaml");
const LENA = "member-lena";
const DRAFTS = ["draft-matheo", "draft-ines", "draft-pieter-jan"];
const DRY = /^Not sent: dry run\. Would go from your LinkedIn at \d{2}:\d{2}$/;

let adminUrl;
let scratch;
let db;
let server;
let base;
let messaging;
let realSend;
const sends: { channel: string; text: string }[] = [];

async function call(method, route, body?) {
  const res = await fetch(`${base}${route}`, {
    method,
    headers: { "x-app-test-person": LENA, ...(body === undefined ? {} : { "content-type": "application/json" }) },
    body: body === undefined ? undefined : JSON.stringify(body)
  });
  return { status: res.status, body: await res.json() };
}
const one = async (sql, params: string[] = []) => (await db.query(sql, params)).rows[0];
const count = async (sql, params: string[] = []) => Number((await one(sql, params)).n);
const confirm = () => ({ confirmed: true, by: LENA, at: new Date().toISOString().replace(/\.\d{3}Z$/, "Z") });
const approve = async ids =>
  assert.equal((await call("POST", "/api/actions/approve-message-draft", { draftIds: ids })).status, 200);
const send = ids =>
  call("POST", "/api/actions/send-message", { draftIds: ids, sendMode: "dry run", confirm: confirm() });
const lenaMessages = () =>
  db.query(
    "select m.send_mode, m.provider_message_id as message_ref from message m join thread t on t.id = m.thread_id where t.owner_member_id = $1 order by m.id",
    [LENA]
  );
/** The fixture's send answers, one per call, in turn; the default is the fixture's own send. */
const answers = (...fns) => {
  let i = 0;
  messaging.send = async input => {
    sends.push(input);
    const fn = fns[i++] ?? realSend;
    return fn(input);
  };
};

describe("send-message through the messaging connector of the settings", () => {
  before(async () => {
    adminUrl = process.env.DATABASE_URL;
    assert.ok(adminUrl && LOOPBACK.has(new URL(adminUrl).hostname), "local Postgres only");
    scratch = `ms_scratch_core_messaging_send_${process.pid}_${randomBytes(3).toString("hex")}`;
    const u = new URL(adminUrl);
    u.pathname = `/${scratch}`;
    const admin = new pg.Client({ connectionString: adminUrl });
    await admin.connect();
    await admin.query(`create database "${scratch}"`);
    await admin.end();
    const m = spawnSync(process.execPath, [MIGRATE, "up"], {
      env: { ...process.env, DATABASE_URL: u.toString() },
      encoding: "utf8"
    });
    assert.equal(m.status, 0, m.stderr);
    process.env.MOONSHINE_SETTINGS = FIXTURE_SETTINGS;
    forgetSettings();
    forgetConnectors();
    const connectors = await currentConnectors(loadSettings());
    assert.equal(connectors.messaging.name, "fixture");
    messaging = connectors.messaging.connector;
    realSend = messaging.send;
    db = createDatabase({ connectionString: u.toString(), applicationName: "app-outreach-send-test" });
    const router = await createAppRouter({ db, twin: true, roots: [ROUTES] });
    assert.equal(router.report().failed.length, 0, JSON.stringify(router.report().failed));
    server = http.createServer((req, res) => router.handle(req, res, new URL(req.url ?? "/", "http://127.0.0.1")));
    await new Promise(r => server.listen(0, "127.0.0.1", () => r(undefined)));
    const address = server.address();
    base = `http://127.0.0.1:${typeof address === "object" && address ? address.port : 0}`;
  });

  beforeEach(async () => {
    await loadState("J22", { db, now: new Date(), env: { APP_TWIN: "1" } });
    sends.length = 0;
    answers();
  });

  after(async () => {
    if (messaging) messaging.send = realSend;
    if (server)
      await new Promise(r => {
        server.closeAllConnections();
        server.close(r);
      });
    if (db) await db.close();
    const admin = new pg.Client({ connectionString: adminUrl });
    await admin.connect();
    await admin.query(`drop database if exists "${scratch}" with (force)`);
    const left = await admin.query("select count(*)::int as n from pg_database where datname = $1", [scratch]);
    await admin.end();
    net.Socket.prototype.connect = realConnect;
    assert.equal(left.rows[0].n, 0, "a scratch database is left");
    assert.deepEqual(outsideSockets, [], "the network guard counted a socket outside this machine");
  });

  it("the send route names no vendor's connector: it reaches messaging through the registry", () => {
    const route = readFileSync(path.join(ROUTES, "actions.ts"), "utf8");
    const usecase = readFileSync(path.resolve(HERE, "../send-drafts.ts"), "utf8");
    assert.doesNotMatch(route, /connectors\/messaging\//, "actions.ts imports a messaging connector's own files");
    assert.match(route, /connectors\/registry\.ts/, "actions.ts loads the connector through the registry");
    assert.doesNotMatch(usecase, /unipile/i);
  });

  it("sends each draft once through the connector's send() with the contract's input, and answers a dry-run record; 0 sockets outside", async () => {
    await approve(DRAFTS);
    const r = await send(DRAFTS);
    assert.equal(r.status, 200, JSON.stringify(r.body));
    assert.equal(sends.length, 3, "one send() per draft");
    for (const input of sends) {
      assert.deepEqual(Object.keys(messagingContract.functions.send.input.parse(input)).sort(), [
        "channel",
        "text",
        "to"
      ]);
      assert.equal(input.channel, "LinkedIn");
    }
    assert.ok(sends.some(s => s.text.startsWith("Hello Mathéo,")));
    const records = r.body.changes.filter(c => c.record === "message");
    assert.equal(records.length, 3);
    for (const c of records)
      assert.deepEqual({ field: c.field, after: c.after }, { field: "sendMode", after: "dry run" });
    const msgs = (await lenaMessages()).rows;
    assert.equal(msgs.length, 3);
    for (const m of msgs) {
      assert.equal(m.sendMode, "dry run");
      assert.equal(m.messageRef, null);
    }
    const after = await call("GET", "/api/screens/outreach-send");
    for (const x of after.body.data.recipients)
      assert.match(x.sent.line, DRY, "the screen's dry-run line is unchanged");
    assert.deepEqual(outsideSockets, []);
  });

  it("a connector that answers 'sent' is recorded as a live message with the connector's id", async () => {
    answers(async () => ({ id: "fixture-message-live-1", state: "sent" }));
    await approve(["draft-matheo"]);
    const r = await send(["draft-matheo"]);
    assert.equal(r.status, 200, JSON.stringify(r.body));
    const msgs = (await lenaMessages()).rows;
    assert.deepEqual(
      msgs.map(m => [m.sendMode, m.messageRef]),
      [["live", "fixture-message-live-1"]]
    );
    assert.deepEqual(
      r.body.changes.filter(c => c.record === "message").map(c => c.after),
      ["live"]
    );
  });

  it("a connector not set up refuses the send in the core's words, never the connector's, and writes nothing", async () => {
    answers(async () => {
      throw new ConnectorError("not-connected", "invented raw words of a connector");
    });
    await approve(DRAFTS);
    const r = await send(DRAFTS);
    assert.equal(r.status, 422, JSON.stringify(r.body));
    assert.equal(r.body.error.code, "refused");
    assert.doesNotMatch(r.body.error.message, /invented raw words/);
    assert.match(r.body.error.message, /Connections/);
    assert.equal((await lenaMessages()).rows.length, 0);
    assert.equal(await count("select count(*) as n from message_draft where status = 'approved'"), 3);
  });

  it("a connector that stops answering after one message: the one answered is recorded, the rest stay approved, the route answers unavailable", async () => {
    answers(realSend, async () => {
      throw new ConnectorError("unavailable");
    });
    await approve(DRAFTS);
    const r = await send(DRAFTS);
    assert.equal(r.status, 503, JSON.stringify(r.body));
    assert.equal(r.body.error.code, "unavailable");
    assert.equal(sends.length, 2, "no send after the failure");
    assert.equal((await lenaMessages()).rows.length, 1);
    assert.equal(await count("select count(*) as n from message_draft where status = 'sent'"), 1);
    assert.equal(await count("select count(*) as n from message_draft where status = 'approved'"), 2);
  });

  it("an answer outside the contract is refused as internal and nothing is written", async () => {
    answers(async () => ({ id: "fixture-message-odd", state: "queued" }));
    await approve(["draft-matheo"]);
    const r = await send(["draft-matheo"]);
    assert.equal(r.status, 500, JSON.stringify(r.body));
    assert.equal(r.body.error.code, "internal");
    assert.equal((await lenaMessages()).rows.length, 0);
    assert.equal((await one("select status from message_draft where id = 'draft-matheo'")).status, "approved");
  });
});
