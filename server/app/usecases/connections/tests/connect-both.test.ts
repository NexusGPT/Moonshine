/* One key for two parts of the app (connect-both.ts): it is typed once, follows a change only where both parts had the same key, and
   never takes the place of a service in use. On a scratch database of the server DATABASE_URL names, made and dropped here.
   Run: DATABASE_URL=... node --test server/app/usecases/connections/tests/connect-both.test.ts */
import assert from "node:assert/strict";
import http from "node:http";
import { after, before, beforeEach, test } from "node:test";
import { currentConnectors, forgetConnectors } from "../../../../connectors/registry.ts";
import { readSettings } from "../../../../settings/load.ts";
import { STATE_SQL } from "../../../crm-copy/schema.ts";
import { createDatabase } from "../../../db/database.ts";
import { testDatabaseUrl } from "../../../db/test-server.ts";
import { connectOthers, followKey, keysBefore } from "../connect-both.ts";
import { connectService } from "../connect-service.ts";
import { connectorKey, windowCall } from "../connector-keys.ts";

const SCRATCH = `ms_scratch_connect_both_t${process.pid}`;
const skip = process.env.DATABASE_URL ? false : "DATABASE_URL is not set";
const admin = skip ? null : createDatabase({ connectionString: testDatabaseUrl("postgres") });
const db = createDatabase({ connectionString: skip ? undefined : testDatabaseUrl(SCRATCH) });
const [ONE, TWO, OTHER] = ["invented-key-one-1a1a", "invented-key-two-2b2b", "invented-key-other-3c3c"];
const by = "u-inv";
const service = http.createServer((req, res) => {
  const ok = [ONE, TWO, OTHER].some(k => req.headers.authorization === `Bearer ${k}`);
  res.writeHead(ok ? 200 : 401, { "content-type": "application/json" });
  res.end(JSON.stringify(ok ? { available_credits: 5 } : { error: { code: "unauthorized", message: "no" } }));
});

before(async () => {
  if (!admin) return;
  await new Promise<void>(r => service.listen(0, "127.0.0.1", () => r()));
  const at = service.address();
  process.env.APP_PRISM_BASE = `http://127.0.0.1:${at && typeof at === "object" ? at.port : 0}`;
  process.env.APP_PRISM_KEY_FILE = "/nonexistent";
  process.env.APP_KEYS_SECRET = Buffer.alloc(32, 7).toString("base64");
  await admin.query(`create database ${SCRATCH}`);
  await db.query(STATE_SQL);
});
beforeEach(async () => {
  forgetConnectors();
  if (admin) await db.query("delete from app_state");
});
after(async () => {
  forgetConnectors();
  service.close();
  if (!admin) return;
  await db.close();
  await admin.query(`drop database if exists ${SCRATCH}`);
  await admin.close();
});

async function connected() {
  const { settings } = readSettings();
  assert.ok(settings);
  const connectors = await currentConnectors(settings, { db });
  const x = { db, settings, connectors, kind: "people-search", name: "prism", by };
  assert.equal((await connectService({ ...x, body: { key: ONE } })).state, "connected");
  return x;
}
const keyOf = async (kind: string) => (await connectorKey(db, kind, "prism")).key;

test("a key typed for the people search connects the messages too", { skip }, async () => {
  const x = await connected();
  assert.deepEqual(await connectOthers({ ...x, key: ONE }), ["messaging"]);
  assert.equal(x.connectors.messaging?.name, "prism");
  assert.equal(await keyOf("messaging"), ONE);
  assert.deepEqual(await connectOthers({ ...x, key: ONE }), [], "a part with a service in use is left alone");
});

test("a changed key follows where the key was the same, and not where it was another", { skip }, async () => {
  const x = await connected();
  await connectOthers({ ...x, key: ONE });
  const change = async (key: string) => {
    const same = await keysBefore(x);
    await windowCall({ ...x, fn: "test", body: { key }, from: null, admin: true });
    await followKey({ ...x, same, key });
  };
  await change(TWO);
  assert.equal(await keyOf("messaging"), TWO);
  await windowCall({ ...x, kind: "messaging", fn: "test", body: { key: OTHER }, from: null, admin: true });
  await change(ONE);
  assert.equal(await keyOf("messaging"), OTHER);
  assert.equal(await keyOf("people-search"), ONE);
});
