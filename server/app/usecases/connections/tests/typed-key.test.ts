/* A key typed on Connections reaches every function of the connector: through the window's Test (windowCall, the use case of
   POST /api/v3/connections/<kind>/<name>/test) at once, with no restart; and again when the registry loads the connector anew
   (a restart), from the sealed key kept in app_state. The connector is tests/key-echo (invented), the database a fake in memory,
   the keys secret made for this test. A key is never printed. */
import { mock, test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { randomBytes } from "node:crypto";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const { fakeDb, SECRET_A, SECRET_B, sealForTest } = await import(
  pathToFileURL(path.join(here, "../../../adapters/providers/fixtures/fakes.ts")).href
);
const { windowCall, KEYS_DOC, envName, typedKeyState } = await import(
  pathToFileURL(path.join(here, "../connector-keys.ts")).href
);
const { loadConnector } = await import(pathToFileURL(path.join(here, "../../../../connectors/registry.ts")).href);

const { forgetSettings, readSettings, ROOT } = await import(
  pathToFileURL(path.join(here, "../../../../settings/load.ts")).href
);
const { withTyped } = await import(pathToFileURL(path.join(here, "../config.ts")).href);

const NAME = path.join(here, "key-echo");
const KEY = "invented-typed-key-4471";
const SERVER_KEY = "invented-env-key-0000";

test("a key typed on Connections reaches a contract function at once, and again after a restart", async () => {
  const env = { APP_KEYS_SECRET: randomBytes(32).toString("base64") };
  const db = fakeDb();
  const connectors = { crm: await loadConnector("crm", NAME, { db, env }) };
  assert.equal(connectors.crm.connector.seen().key, null, "no key before one is typed");

  const r = await windowCall({
    db,
    connectors,
    kind: "crm",
    name: NAME,
    fn: "test",
    body: { key: KEY },
    by: "u-invented",
    from: null,
    env
  });
  assert.equal(r.state, "connected");
  assert.equal(r.last4, "4471");
  await connectors.crm.connector.listPeople({});
  assert.equal(connectors.crm.connector.seen().key, KEY, "the contract functions see the typed key, with no restart");
  const kept = JSON.stringify(db.rows.get(KEYS_DOC));
  assert.ok(!kept.includes(KEY), "the key is kept sealed, never in clear");

  /* a restart: the registry loads the connector anew and reads the sealed key */
  const again = await loadConnector("crm", NAME, { db, env });
  assert.equal(again.connector.seen().key, KEY, "after a restart the connector still sees the typed key");

  /* the typed key wins over the environment's copy */
  const both = await loadConnector("crm", NAME, {
    db,
    env: { ...env, ["MOONSHINE_KEY_CRM_" + NAME.toUpperCase().replace(/[^A-Z0-9]/g, "_")]: "invented-env-key-0000" }
  });
  assert.equal(both.connector.seen().key, KEY, "the typed key wins over the environment");
});

/** A database that holds a key sealed on another server, with the secret A. */
const keptElsewhere = (id: string, key = KEY) =>
  fakeDb(new Map([[KEYS_DOC, { [id]: { box: sealForTest(SECRET_A, id, key), last4: key.slice(-4) } }]]));

test("a saved key that does not open on this server: the service refuses, and the server's own key does not take its place", async () => {
  const lines: unknown[][] = [];
  const spies = (["log", "info", "warn", "error"] as const).map(level =>
    mock.method(console, level, (...line: unknown[]) => void lines.push(line))
  );
  try {
    const { settings } = readSettings();
    const db = keptElsewhere(`crm/${NAME}`);
    const env = { APP_KEYS_SECRET: SECRET_B, [envName("crm", NAME)]: SERVER_KEY };
    const crm = await loadConnector("crm", NAME, { settings, db, env });
    const seen = crm.connector.seen();
    assert.equal(seen.key, null, "no key is handed over");
    assert.equal(seen.env[envName("crm", NAME)], undefined, "nor in the environment");
    assert.equal((await crm.refused())?.code, "not-connected");
    for (const [fn, input] of Object.entries({
      listPeople: {},
      listClients: {},
      listNeeds: {},
      getPerson: { id: "p-1" },
      getNeed: { id: "n-1" }
    }))
      await assert.rejects(crm.connector[fn](input), { name: "ConnectorError", code: "not-connected" }, fn);

    const connectors = { crm };
    const r = await windowCall({
      db,
      connectors,
      kind: "crm",
      name: NAME,
      fn: "test",
      body: { key: "invented-again-key-5582" },
      by: "u-invented",
      from: null,
      env
    });
    assert.equal(r.state, "connected");
    const again = await loadConnector("crm", NAME, { settings, db, env });
    assert.equal(await again.refused(), null, "typed again on this server, it opens");
    for (const c of [connectors.crm, again]) {
      assert.equal(c.connector.seen().key, "invented-again-key-5582");
      assert.equal((await c.connector.listPeople({})).items.length, 1);
    }

    const none = await loadConnector("crm", NAME, { settings, db: fakeDb(), env });
    assert.equal(none.connector.seen().key, SERVER_KEY, "no key typed: the server's own is used");
    assert.equal(await none.refused(), null);
  } finally {
    for (const spy of spies) spy.mock.restore();
  }
  const printed = JSON.stringify(lines);
  for (const secret of [KEY, SERVER_KEY, "invented-again-key-5582", SECRET_A, SECRET_B])
    assert.ok(!printed.includes(secret), "no key and no secret in a log line");
});

test("a database that does not answer: nobody knows whether a key was typed, so the server's own key does not take its place", async () => {
  const { settings } = readSettings();
  const env = { APP_KEYS_SECRET: SECRET_A, [envName("crm", NAME)]: SERVER_KEY };
  const db = keptElsewhere(`crm/${NAME}`);
  db.broken = true;
  const lines = mock.method(console, "error", () => {});
  try {
    assert.deepEqual(await typedKeyState(db, "crm", NAME, { env }), { key: null, unreadable: true });
    const crm = await loadConnector("crm", NAME, { settings, db, env });
    assert.equal(crm.connector.seen().key, null, "no key is handed over");
    assert.equal(crm.connector.seen().env[envName("crm", NAME)], undefined, "nor in the environment");
    assert.equal((await crm.refused())?.code, "not-connected");
    assert.match(
      String(lines.mock.calls[0]?.arguments[0]),
      /^connector crm\/.* the key typed on Connections cannot be read/
    );
  } finally {
    lines.mock.restore();
  }
  /* before the first start made the table there is no key, and the server's own is the one to use */
  const empty = { ...fakeDb(), query: async () => ({ rows: [{ t: null }] }) };
  assert.deepEqual(await typedKeyState(empty, "crm", NAME, { env }), { key: null });
});

test("a window's other calls are refused too while the saved key does not open", async () => {
  const kind = "messaging",
    name = "invented";
  let calls = 0;
  const connect = {
    test: async () => ({ state: "connected" }),
    link: async () => {
      calls++;
      return { url: "https://sign-in.example.com/invented" };
    }
  };
  const call = (env: { [name: string]: string }) =>
    windowCall({
      db: keptElsewhere(`${kind}/${name}`),
      connectors: { messaging: { kind, name, dir: here, label: "Invented", connector: { connect } } },
      kind,
      name,
      fn: "link",
      body: {},
      by: "u-invented",
      env
    });
  await assert.rejects(call({ APP_KEYS_SECRET: SECRET_B }), { code: "refused" });
  assert.equal(calls, 0);
  assert.ok((await call({ APP_KEYS_SECRET: SECRET_A })).url);
});

test("members' own accounts never go to the server's own service while the typed one does not open", async () => {
  const before = process.env.MOONSHINE_SETTINGS;
  const dir = mkdtempSync(path.join(tmpdir(), "ms-typed-key-"));
  const file = path.join(dir, "settings.yaml");
  const text = readFileSync(path.join(ROOT, "moonshine.settings.yaml"), "utf8");
  writeFileSync(file, text.replace(/^( {2}messaging:).*$/m, "$1 unipile"));
  process.env.MOONSHINE_SETTINGS = file;
  forgetSettings();
  try {
    const typed = [encodeURIComponent("https://typed.example.com"), "invented-token-0001"].join("|");
    const db = keptElsewhere("messaging/unipile", typed);
    const own = { APP_UNIPILE_DSN: "https://server.example.com", APP_UNIPILE_API_KEY: SERVER_KEY };
    const opened = await withTyped(db, { ...own, APP_KEYS_SECRET: SECRET_A });
    assert.equal(opened.APP_UNIPILE_DSN, "https://typed.example.com");
    const closed = await withTyped(db, { ...own, APP_KEYS_SECRET: SECRET_B });
    assert.deepEqual([closed.APP_UNIPILE_DSN, closed.APP_UNIPILE_API_KEY], [undefined, undefined]);
  } finally {
    if (before === undefined) delete process.env.MOONSHINE_SETTINGS;
    else process.env.MOONSHINE_SETTINGS = before;
    forgetSettings();
    rmSync(dir, { recursive: true, force: true });
  }
});
