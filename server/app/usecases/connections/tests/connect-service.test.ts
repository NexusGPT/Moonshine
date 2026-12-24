/* A service is tested before it takes the place of the one in use (connect-service.ts), on a scratch database of the server
   DATABASE_URL names, made and dropped here; skipped, with the reason, when it is not set. The people search it connects asks a
   stand-in on 127.0.0.1 that takes one key. Invented data only.
   Run: DATABASE_URL=... node --test server/app/usecases/connections/tests/connect-service.test.ts */
import assert from "node:assert/strict";
import http from "node:http";
import path from "node:path";
import { after, before, test } from "node:test";
import { currentConnectors, forgetConnectors } from "../../../../connectors/registry.ts";
import { loadSettings, readSettings, ROOT } from "../../../../settings/load.ts";
import { STATE_SQL } from "../../../crm-copy/schema.ts";
import { createDatabase } from "../../../db/database.ts";
import { testDatabaseUrl } from "../../../db/test-server.ts";
import { forgetPeopleConnector, peopleConnector } from "../../../found/people-connector.ts";
import { connectService } from "../connect-service.ts";
import { applyChoices, choicesOf, choose, readChoices } from "../connector-choice.ts";
import { readCards, readDoc, typedKeyOf, windowCall } from "../connector-keys.ts";
import { unipileStatus, withTyped } from "../config.ts";

const SCRATCH = `ms_scratch_connect_service_t${process.pid}`;
const skip = process.env.DATABASE_URL ? false : "DATABASE_URL is not set";
const admin = skip ? null : createDatabase({ connectionString: testDatabaseUrl("postgres") });
const db = createDatabase({ connectionString: skip ? undefined : testDatabaseUrl(SCRATCH) });
const GOOD = "invented-good-key-4d2e";
const by = "u-inv";
const SIGN_IN = "https://sign-in.example.com/invented";
const asked: string[] = [];
const service = http.createServer((req, res) => {
  if (req.url?.startsWith("/api/v1/hosted/")) {
    res.writeHead(201, { "content-type": "application/json" });
    return res.end(JSON.stringify({ object: "HostedAuthUrl", url: SIGN_IN }));
  }
  if (req.url?.startsWith("/api/v1/accounts")) {
    res.writeHead(200, { "content-type": "application/json" });
    return res.end(JSON.stringify({ items: [] }));
  }
  if (req.url?.includes("/tools/")) {
    asked.push(String(req.headers["api-key"]));
    res.writeHead(200, { "content-type": "application/json" });
    const result = { success: false, statusCode: 404, message: "none", errors: null, data: null };
    return res.end(JSON.stringify({ success: true, data: { success: true, result } }));
  }
  /* each people search sends its key in a header of its own */
  const key = req.headers["x-renidly-apikey"] ?? req.headers["x-api-key"];
  if (key) {
    asked.push(`${req.url?.split("?")[0]} ${key === GOOD}`);
    res.writeHead(200, { "content-type": "application/json" });
    return res.end(JSON.stringify({ success: true, data: [], total: 0, pagination: { has_more: false } }));
  }
  const ok = req.headers.authorization === `Bearer ${GOOD}`;
  res.writeHead(ok ? 200 : 401, { "content-type": "application/json" });
  res.end(JSON.stringify(ok ? { balance: 5 } : { error: { code: "unauthorized", message: "invented refusal" } }));
});
const fresh = () => {
  const { settings, problems } = readSettings();
  assert.ok(settings, String(problems));
  return settings;
};
const cardOf = async (connectors: Awaited<ReturnType<typeof currentConnectors>>, kind: string) =>
  (await readCards({ db, connectors })).find(c => c.kind === kind);

before(async () => {
  if (!admin) return;
  await new Promise(r => service.listen(0, "127.0.0.1", () => r(undefined)));
  const at = service.address();
  process.env.APP_PRISM_BASE = `http://127.0.0.1:${at && typeof at === "object" ? at.port : 0}`;
  process.env.APP_UNIPILE_DSN = process.env.APP_PRISM_BASE;
  process.env.APP_RENIDLY_BASE = process.env.APP_PRISM_BASE;
  process.env.APP_PDL_BASE = process.env.APP_PRISM_BASE;
  process.env.APP_UNIPILE_API_KEY = "invented-unipile-key";
  process.env.APP_KEYS_SECRET = Buffer.alloc(32, 7).toString("base64");
  await admin.query(`create database ${SCRATCH}`);
  await db.query(STATE_SQL);
});
after(async () => {
  forgetConnectors();
  service.close();
  if (!admin) return;
  await db.close();
  await admin.query(`drop database if exists ${SCRATCH}`);
  await admin.close();
});

test("a service whose test fails changes nothing: the one in use, its card and the pick stay", { skip }, async () => {
  forgetConnectors();
  const settings = fresh();
  const connectors = await currentConnectors(settings, { db });
  const was = await cardOf(connectors, "people-search");
  const r = await connectService({
    db,
    settings,
    connectors,
    kind: "people-search",
    name: "prism",
    body: { key: "invented-wrong-key" },
    by
  });
  assert.equal(r.state, "failed");
  assert.ok(r.reason);
  assert.equal(connectors["people-search"].name, "sample");
  assert.equal(settings.connectors["people-search"], "sample");
  assert.deepEqual(await readChoices(db), {});
  assert.deepEqual(await readDoc(db), {}, "no key and no failed test is kept");
  assert.deepEqual(await cardOf(connectors, "people-search"), was);
});

test("a service tried with an empty box leaves nothing behind when its test fails", { skip }, async () => {
  forgetConnectors();
  const settings = fresh();
  const connectors = await currentConnectors(settings, { db });
  const r = await connectService({ db, settings, connectors, kind: "email", name: "smtp", body: {}, by });
  assert.equal(r.state, "failed");
  assert.deepEqual(await readDoc(db), {}, "put in use later, its row must not open on an old failure");
});

test("a service whose test passes is in use at once with its key sealed, and at the next start", { skip }, async () => {
  forgetConnectors();
  const settings = fresh();
  const connectors = await currentConnectors(settings, { db });
  const r = await connectService({
    db,
    settings,
    connectors,
    kind: "people-search",
    name: "prism",
    body: { key: GOOD },
    by
  });
  assert.deepEqual([r.state, r.source, r.last4], ["connected", "typed", GOOD.slice(-4)]);
  assert.equal(connectors["people-search"].name, "prism");
  const doc = await readDoc(db);
  assert.ok(doc["people-search/prism"].box);
  assert.ok(!JSON.stringify(doc).includes(GOOD));
  forgetConnectors();
  const next = fresh();
  await applyChoices(next, db);
  assert.equal(next.connectors["people-search"], "prism");
  const card = await cardOf(await currentConnectors(next, { db }), "people-search");
  assert.deepEqual([card?.name, card?.state, card?.last4], ["prism", "connected", GOOD.slice(-4)]);
});

test("a wrong key typed over a working one is refused, and the card still says connected", { skip }, async () => {
  forgetConnectors();
  const settings = fresh();
  await applyChoices(settings, db);
  const connectors = await currentConnectors(settings, { db });
  const kind = "people-search",
    name = "prism";
  const r = await windowCall({ db, connectors, kind, name, fn: "test", body: { key: "invented-wrong-key" }, by });
  assert.deepEqual([r.state, r.last4], ["failed", GOOD.slice(-4)], "the answer names the key still in use");
  const card = await cardOf(connectors, kind);
  assert.deepEqual([card?.state, card?.last4], ["connected", GOOD.slice(-4)]);
});

test("a service that answers invented replies without its key is not put in use before a key is typed", {
  skip
}, async () => {
  forgetConnectors();
  const settings = fresh();
  const connectors = await currentConnectors(settings, { db });
  const r = await connectService({ db, settings, connectors, kind: "crm", name: "hubspot", body: {}, by });
  assert.deepEqual([r.state, r.reason], ["failed", "type its key first"]);
  assert.equal(connectors.crm.name, "sample");
});

test("a service that a key alone would not connect says what is missing; one that needs only its key asks for it", {
  skip
}, async () => {
  const ids = { APP_LINKDAPI_TOOL_ID: "invented-tool", APP_LINKDAPI_CREDENTIAL_ID: "invented-sign-in" };
  const base = { NEXUS_BASE_URL: process.env.APP_PRISM_BASE };
  const ask = async () => {
    forgetConnectors();
    const settings = fresh();
    const connectors = await currentConnectors(settings, { db });
    asked.length = 0;
    const r = await connectService({
      db,
      settings,
      connectors,
      kind: "people-search",
      name: "nexus-similar",
      body: {},
      by
    });
    assert.equal(r.state, "failed");
    assert.notEqual(connectors["people-search"].name, "nexus-similar");
    assert.equal((await readDoc(db))["people-search/nexus-similar"], undefined, "nothing is kept");
    assert.deepEqual(asked, [], "nobody is asked");
    return r.reason;
  };
  try {
    assert.match((await ask()) ?? "", /APP_LINKDAPI_TOOL_ID and APP_LINKDAPI_CREDENTIAL_ID/);
    Object.assign(process.env, ids, base);
    assert.equal(await ask(), "type its key first");
  } finally {
    for (const k of Object.keys({ ...ids, ...base })) delete process.env[k];
  }
});

test("a CRM whose key is on the server is not connected before a test; connecting it tests that key at once", {
  skip
}, async () => {
  const env = { MOONSHINE_FOLIO_URL: process.env.APP_PRISM_BASE, MOONSHINE_KEY_CRM_FOLIO: GOOD };
  Object.assign(process.env, env);
  try {
    forgetConnectors();
    const settings = fresh();
    settings.connectors.crm = "folio";
    const connectors = await currentConnectors(settings, { db });
    const before = await cardOf(connectors, "crm");
    assert.deepEqual([before?.state, before?.source], ["not connected", "environment"]);
    const r = await windowCall({ db, connectors, kind: "crm", name: "folio", fn: "test", body: {}, by });
    assert.deepEqual([r.state, r.source], ["connected", "environment"]);
    assert.equal((await cardOf(connectors, "crm"))?.state, "connected");
  } finally {
    for (const k of Object.keys(env)) delete process.env[k];
  }
});

test("a service that works without a key is put in use without one", { skip }, async () => {
  forgetConnectors();
  /* the invented connector of the fixtures says needsKey: false, as a firm's own connector may */
  process.env.MOONSHINE_SETTINGS = path.join(ROOT, "server/connectors/fixtures/settings.yaml");
  try {
    const settings = fresh();
    await choose({ db, settings, kind: "messaging", name: "dry-run", by });
    const connectors = await currentConnectors(settings, { db });
    assert.equal(connectors.messaging.name, "dry-run");
    const r = await connectService({ db, settings, connectors, kind: "messaging", name: "fixture", body: {}, by });
    assert.equal(r.state, "connected", JSON.stringify(r));
    assert.equal(connectors.messaging.name, "fixture");
  } finally {
    delete process.env.MOONSHINE_SETTINGS;
  }
});

test("a service not in use answers what its test needs first, a sign-in link, and is not in use for that", {
  skip
}, async () => {
  forgetConnectors();
  const settings = fresh();
  const connectors = await currentConnectors(settings, { db });
  const was = connectors.messaging.name;
  const r = await connectService({
    db,
    settings,
    connectors,
    kind: "messaging",
    name: "unipile",
    fn: "link",
    body: {},
    by
  });
  assert.equal("url" in r && r.url, SIGN_IN);
  assert.equal(connectors.messaging.name, was);
});

test("the choices say which service does nothing real: a sample or off", async () => {
  const c = await choicesOf(fresh());
  const idle = (kind: string) => c[kind].options.filter(o => o.idle).map(o => o.name);
  assert.deepEqual(idle("crm"), ["sample"]);
  assert.deepEqual(idle("email"), ["off"]);
  assert.deepEqual(idle("messaging"), ["dry-run"]);
  assert.deepEqual(idle("file-reading"), []);
});

test("the services a firm may really use come before the examples", async () => {
  const options: { name: string; example: boolean }[] = (await choicesOf(fresh())).crm.options;
  const names = options.map(o => o.name);
  const examples = options.filter(o => o.example).map(o => o.name);
  assert.ok(examples.includes("folio"), "the screen is told which ones only show how a connector is written");
  assert.ok(!examples.includes("salesforce") && !examples.includes("sample"), examples.join(", "));
  assert.equal(names[0], "sample", "the one in use is first");
  assert.ok(names.indexOf("salesforce") < names.indexOf("folio"), names.join(", "));
});

test("the choices say which service the server can test as it is, whoever set its key", { skip }, async () => {
  const keyed = async (kind: string, name: string) =>
    (await choicesOf(fresh(), db))[kind].options.find(o => o.name === name)?.keyed;
  assert.equal(await keyed("email", "smtp"), false);
  assert.equal(await keyed("ai-steps", "direct"), false);
  process.env.MOONSHINE_KEY_EMAIL_SMTP = "invented-mail-password";
  process.env.MOONSHINE_AI_DIRECT_KEY = "invented-ai-key";
  try {
    assert.equal(await keyed("email", "smtp"), true, "in the environment under the name of the connector");
    assert.equal(await keyed("ai-steps", "direct"), true, "in a setting of its own");
  } finally {
    delete process.env.MOONSHINE_KEY_EMAIL_SMTP;
    delete process.env.MOONSHINE_AI_DIRECT_KEY;
  }
  assert.equal(await keyed("people-search", "prism"), true, "typed here before, and left since");
});

test("the key typed in a people search's window is the key its searches use, at once and after a restart", {
  skip
}, async () => {
  for (const name of ["renidly", "pdl"]) {
    forgetConnectors();
    const settings = fresh();
    await applyChoices(settings, db);
    const connectors = await currentConnectors(settings, { db });
    const kind = "people-search";
    const r = await connectService({ db, settings, connectors, kind, name, body: { key: GOOD }, by });
    assert.equal(r.state, "connected", `${name}: ${r.reason}`);
    const search = async () => {
      asked.length = 0;
      const { connector } = await peopleConnector({ settings, db });
      await connector.search({ sections: {}, keywords: "invented planner" });
      return asked;
    };
    assert.deepEqual(await search(), [name === "pdl" ? "/person/search true" : "/people/search true"], name);
    forgetPeopleConnector();
    assert.equal((await search()).length, 1, `${name}, after a restart`);
  }
});

test("members' own accounts read the typed address and key only while the service is in use", { skip }, async () => {
  forgetConnectors();
  const settings = loadSettings();
  const connectors = await currentConnectors(settings, { db });
  const kind = "messaging";
  const env = { APP_KEYS_SECRET: process.env.APP_KEYS_SECRET };
  const key = [process.env.APP_PRISM_BASE, "invented-token-0001"].map(v => encodeURIComponent(v ?? "")).join("|");
  const r = await connectService({ db, settings, connectors, kind, name: "unipile", body: { key }, by });
  assert.equal(r.state, "connected", r.reason);
  assert.equal(unipileStatus(await withTyped(db, env)).ok, true);
  await choose({ db, settings, kind, name: "dry-run", by });
  assert.equal(unipileStatus(await withTyped(db, env)).ok, false, "stopped: nothing goes to it");
});

test("several values kept together show none of their characters", { skip }, async () => {
  forgetConnectors();
  const settings = fresh();
  const connectors = await currentConnectors(settings, { db });
  const key = [process.env.APP_PRISM_BASE, "ab12"].map(v => encodeURIComponent(v ?? "")).join("|");
  const r = await connectService({ db, settings, connectors, kind: "messaging", name: "unipile", body: { key }, by });
  assert.equal(r.last4, "····");
  assert.equal((await cardOf(connectors, "messaging"))?.last4, "····");
});

test("a service that works on the server's own key reads Connected", { skip }, async () => {
  forgetConnectors();
  forgetPeopleConnector();
  const settings = fresh();
  const connectors = await currentConnectors(settings, { db });
  await db.query("delete from app_state where key = '@server/connector-keys'");
  process.env.APP_PDL_KEY = GOOD;
  try {
    const kind = "people-search";
    const r = await connectService({ db, settings, connectors, kind, name: "pdl", body: {}, by });
    assert.equal(r.state, "connected", r.reason);
    assert.equal((await cardOf(connectors, kind))?.state, "connected");
  } finally {
    delete process.env.APP_PDL_KEY;
  }
});

test("a slow test of the old key never puts it back over a new one", { skip }, async () => {
  const name = "prism",
    kind = "people-search";
  let end = () => {};
  const slow = new Promise<void>(ok => (end = ok));
  const real = await currentConnectors(fresh(), { db });
  const answering = (test: () => Promise<{ state: "connected" }>) => ({
    ...real,
    [kind]: { ...real[kind], name, connector: { ...real[kind].connector, connect: { test } } }
  });
  const quick = () => answering(async () => ({ state: "connected" }));
  const call = (connectors: ReturnType<typeof answering>, body: object) =>
    windowCall({ db, connectors, kind, name, fn: "test", body, by });
  await call(quick(), { key: "invented-old-key-0001" });
  const old = call(
    answering(async () => {
      await slow;
      return { state: "connected" };
    }),
    {}
  );
  await new Promise(ok => setTimeout(ok, 50));
  await call(quick(), { key: "invented-new-key-0002" });
  end();
  await old;
  assert.equal(await typedKeyOf(db, kind, name), "invented-new-key-0002");
});

test("a key changed for the similar people is the one the next search sends", { skip }, async () => {
  const env = {
    NEXUS_BASE_URL: process.env.APP_PRISM_BASE,
    APP_LINKDAPI_TOOL_ID: "invented-tool",
    APP_LINKDAPI_CREDENTIAL_ID: "invented-sign-in"
  };
  Object.assign(process.env, env);
  try {
    forgetConnectors();
    forgetPeopleConnector();
    const settings = fresh();
    const connectors = await currentConnectors(settings, { db });
    const kind = "people-search",
      name = "nexus-similar";
    const search = async () => {
      const { connector } = await peopleConnector({ settings, db });
      asked.length = 0;
      await connector.search({ sections: {}, keywords: "invented planner" }).catch(() => {});
      return asked[0];
    };
    await connectService({ db, settings, connectors, kind, name, body: { key: "invented-key-one" }, by });
    assert.equal(await search(), "invented-key-one");
    await windowCall({ db, connectors, kind, name, fn: "test", body: { key: "invented-key-two" }, by });
    assert.equal(await search(), "invented-key-two");
  } finally {
    for (const k of Object.keys(env)) delete process.env[k];
  }
});
