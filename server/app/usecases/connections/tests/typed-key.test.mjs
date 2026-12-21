/* A key typed on Connections reaches every function of the connector: through the window's Test (windowCall, the use case of
   POST /api/v3/connections/<kind>/<name>/test) at once, with no restart; and again when the registry loads the connector anew
   (a restart), from the sealed key kept in app_state. The connector is tests/key-echo (invented), the database a fake in memory,
   the keys secret made for this test. A key is never printed. */
import { test } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { randomBytes } from "node:crypto";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const { fakeDb } = await import(pathToFileURL(path.join(here, "../../../adapters/providers/fixtures/fakes.mjs")).href);
const { windowCall, KEYS_DOC } = await import(pathToFileURL(path.join(here, "../connector-keys.mjs")).href);
const { loadConnector } = await import(pathToFileURL(path.join(here, "../../../../connectors/registry.mjs")).href);

const NAME = path.join(here, "key-echo");
const KEY = "invented-typed-key-4471";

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
