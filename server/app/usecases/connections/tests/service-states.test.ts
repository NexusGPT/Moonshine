/* Whether each part of the app is ready, waits for its key or is not connected (service-states.ts): the repository's own
   connectors, loaded as the server loads them, with a database in memory. What it says is held against the refusal every call
   meets (server/connectors/gate.ts). No call leaves the machine. Invented data only.
   Run: node --test server/app/usecases/connections/tests/service-states.test.ts */
import assert from "node:assert/strict";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { type LoadedMap, loadConnector, loadConnectors } from "../../../../connectors/registry.ts";
import { loadSettings } from "../../../../settings/load.ts";
import { seal } from "../../../adapters/providers/store.ts";
import { MARK } from "../../setup/start.ts";
import { envName, KEYS_DOC } from "../connector-keys.ts";
import { serviceStates } from "../service-states.ts";

const here = path.dirname(fileURLToPath(import.meta.url));
const { fakeDb, SECRET_A, SECRET_B } = await import(
  pathToFileURL(path.join(here, "../../../adapters/providers/fixtures/fakes.ts")).href
);
const settings = loadSettings();
const FOUR = ["crm", "people-search", "messaging", "ai-steps"];
const KEY = "invented-key-4417";

/** A database in memory whose table app_state is there; marked: the sample agency was written on it. */
function database({ marked = false, keys }: { marked?: boolean; keys?: object } = {}) {
  const rows = new Map<string, unknown>();
  if (marked) rows.set(MARK, { at: "2026-12-08" });
  if (keys) rows.set(KEYS_DOC, keys);
  const db = fakeDb(rows),
    ask = db.query;
  db.query = (sql: string, params?: unknown[]) =>
    /to_regclass/.test(sql) ? Promise.resolve({ rows: [{ t: "app_state" }], rowCount: 1 }) : ask(sql, params);
  return db;
}
type Given = Parameters<typeof database>[0] & { crm?: string; env?: { [name: string]: string } };
/** The connectors of the settings, another CRM picked when one is named, and what is said of them. */
async function states({ crm, env = {}, ...given }: Given = {}) {
  const db = database(given);
  const connectors: LoadedMap = await loadConnectors(settings, { db, env });
  if (crm) connectors.crm = await loadConnector("crm", crm, { settings, db, env });
  return { said: await serviceStates({ db, connectors }), connectors };
}

test("own data and nothing picked: the four parts are not connected and no service is called a sample", async () => {
  const { said } = await states();
  for (const kind of FOUR) assert.deepEqual(said[kind], { state: "none", sample: false }, kind);
  assert.deepEqual(said["file-reading"], { state: "ready", sample: false });
});

test("the sample agency: the four parts are ready, and each is a sample", async () => {
  const { said } = await states({ marked: true });
  for (const kind of FOUR) assert.deepEqual(said[kind], { state: "ready", sample: true }, kind);
  assert.deepEqual(said["file-reading"], { state: "ready", sample: false });
});

test("a picked CRM: with no key it waits, with one it is ready, whatever its last test said", async () => {
  const id = "crm/hubspot";
  assert.deepEqual((await states({ crm: "hubspot" })).said.crm, { state: "waiting", sample: false });
  assert.equal((await states({ crm: "hubspot", marked: true })).said.crm.state, "waiting");
  const env = { [envName("crm", "hubspot")]: KEY };
  assert.equal((await states({ crm: "hubspot", env })).said.crm.state, "ready");
  const failed = { [id]: { test: { state: "failed", reason: "invented", at: "2026-12-08T10:00:00.000Z" } } };
  assert.deepEqual((await states({ crm: "hubspot", env, keys: failed })).said.crm, { state: "ready", sample: false });
});

test("a key that cannot be opened on this server: it waits, even when the environment holds another one", async () => {
  const id = "crm/hubspot",
    keys = { [id]: { box: seal(Buffer.from(SECRET_A, "base64"), id, KEY), last4: KEY.slice(-4) } };
  const open = { APP_KEYS_SECRET: SECRET_A },
    closed = { APP_KEYS_SECRET: SECRET_B, [envName("crm", "hubspot")]: "invented-other-key" };
  assert.equal((await states({ crm: "hubspot", env: open, keys })).said.crm.state, "ready");
  assert.equal((await states({ crm: "hubspot", env: closed, keys })).said.crm.state, "waiting");
});

test("a service that does nothing is not connected, with either start", async () => {
  for (const marked of [false, true]) {
    const { said } = await states({ marked });
    for (const kind of ["email", "typing-suggestions"])
      assert.deepEqual(said[kind], { state: "none", sample: false }, kind);
  }
});

test("a part that is ready is never refused, and one that is refused is never ready", async () => {
  for (const given of [{}, { marked: true }, { crm: "hubspot" }, { crm: "salesforce", marked: true }]) {
    const { said, connectors } = await states(given);
    assert.deepEqual(Object.keys(said).sort(), Object.keys(connectors).sort());
    for (const kind of Object.keys(said)) {
      const refused = (await connectors[kind].refused?.()) ?? null;
      if (refused) assert.notEqual(said[kind].state, "ready", kind);
      else assert.notEqual(said[kind].state, "waiting", kind);
    }
  }
});

test("with no database nothing was chosen: a sample service is not connected", async () => {
  const connectors = await loadConnectors(settings, { db: null, env: {} });
  assert.deepEqual((await serviceStates({ db: null, connectors })).crm, { state: "none", sample: false });
});
