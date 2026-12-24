/* Which connectors answer a running server, and when (gate.ts): one test per folder an administrator can pick, loaded as the
   server loads it, with no key; the same sample services once the sample agency was written; and a few connectors made here, for
   what a firm may write. No call leaves the machine. Invented data only.
   Run: node --test server/connectors/gate.test.ts */
import assert from "node:assert/strict";
import { mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, before, test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { envName } from "../app/usecases/connections/connector-keys.ts";
import { MARK } from "../app/usecases/setup/start.ts";
import { loadSettings, ROOT } from "../settings/load.ts";
import { LEFT_ALONE } from "./gate.ts";
import { PICKABLE } from "./kinds.ts";
import { contractOf, entryOf, loadConnector } from "./registry.ts";

const here = path.dirname(fileURLToPath(import.meta.url));
const { fakeDb } = await import(pathToFileURL(path.join(here, "../app/adapters/providers/fixtures/fakes.ts")).href);
const settings = loadSettings();

/** A database in memory whose table app_state is there; marked: the sample agency was written on it. */
function database(marked = false) {
  const db = fakeDb(new Map(marked ? [[MARK, { at: "2026-12-08" }]] : [])),
    ask = db.query;
  db.query = (sql: string, params?: unknown[]) =>
    /to_regclass/.test(sql) ? { rows: [{ t: "app_state" }], rowCount: 1 } : ask(sql, params);
  return db;
}

const outside: string[] = [],
  realFetch = globalThis.fetch,
  made = mkdtempSync(path.join(tmpdir(), "moonshine-gate-"));
before(() => {
  globalThis.fetch = async url => {
    outside.push(String(url));
    throw new Error("a test asked an outside address");
  };
});
after(() => {
  globalThis.fetch = realFetch;
  rmSync(made, { recursive: true, force: true });
});

const folders = PICKABLE.flatMap(kind =>
  readdirSync(path.join(ROOT, "connectors", kind))
    .filter(name => entryOf(path.join(ROOT, "connectors", kind, name)))
    .map(name => ({ kind, name }))
);
/** The contract's functions this connector has and the door asks about, each with the contract's own example. */
async function asked(kind: string, connector: object) {
  const { functions } = await contractOf(kind);
  return Object.entries(functions)
    .filter(([fn]) => !LEFT_ALONE.includes(fn) && typeof Reflect.get(connector, fn) === "function")
    .map(([fn, spec]) => ({ fn, example: spec.example, required: spec.required }));
}

for (const { kind, name } of folders)
  test(`${kind}/${name}, with no key and no sample agency: it is refused, or has nothing to wait for`, async () => {
    const { connector, refused } = await loadConnector(kind, name, { settings, db: database(), env: {} });
    assert.ok(refused, "the door is there");
    const says = connector.connect.needsKey,
      waits = typeof says === "function" ? await says() : says === true,
      no = await refused();
    if (waits || connector.sample === true) assert.equal(no?.code, "not-connected");
    if (!no) return;
    const functions = await asked(kind, connector);
    assert.ok(functions.length > 0);
    for (const { fn, example } of functions)
      await assert.rejects(connector[fn](example), { name: "ConnectorError", code: "not-connected" }, fn);
    assert.deepEqual(outside, []);
  });

test("a sample service answers once the sample agency was written on this installation", async () => {
  let seen = 0;
  for (const { kind, name } of folders) {
    const { connector, refused } = await loadConnector(kind, name, { settings, db: database(true), env: {} });
    if (connector.sample !== true) continue;
    seen++;
    assert.equal(await refused?.(), null, `${kind}/${name}`);
    const first = (await asked(kind, connector)).find(f => f.required);
    assert.ok(first);
    assert.ok(await connector[first.fn](first.example), `${kind}/${name} ${first.fn}`);
  }
  assert.ok(seen > 0);
  assert.deepEqual(outside, []);
});

test("the sample agency is asked about at each call, so one added later counts at once", async () => {
  const db = database();
  const { connector } = await loadConnector("crm", "sample", { settings, db, env: {} });
  await assert.rejects(connector.listPeople({}), { code: "not-connected" });
  db.rows.set(MARK, {});
  assert.ok((await connector.listPeople({})).items.length > 0);
});

/** A connector folder written here, as a firm writes one, and its path (the loader takes a path for a name). */
function folder(name: string, source: string) {
  const dir = mkdtempSync(path.join(made, `${name}-`));
  writeFileSync(path.join(dir, "index.mjs"), source);
  return dir;
}
const CRM = (needsKey: string) => `{
  label: "Invented CRM",
  connect: { needsKey: ${needsKey}, test: async () => ({ state: "connected" }) },
  listNeeds: async () => ({ items: [], next: null }),
  getNeed: async () => null,
  listPeople: async () => ({ items: [], next: null }),
  getPerson: async () => null,
  listClients: async () => ({ items: [], next: null })
}`;

test("needsKey: true says that a key is needed, not that it is missing: with a key the connector answers", async () => {
  for (const source of [`export default ${CRM("true")};`, `export default () => (${CRM("true")});`]) {
    const name = folder("plain-true", source),
      load = (env: { [name: string]: string }) => loadConnector("crm", name, { settings, db: database(), env });
    const without = await load({});
    await assert.rejects(without.connector.listPeople({}), { code: "not-connected" });
    const withKey = await load({ [envName("crm", name)]: "invented-key" });
    assert.equal(await withKey.refused?.(), null);
    assert.deepEqual(await withKey.connector.listPeople({}), { items: [], next: null });
  }
});

test("a connector that cannot say whether it waits is refused, in the fixed words", async () => {
  const name = folder(
    "broken",
    `export default ${CRM('async () => { throw new Error("invented-secret-of-a-setting"); }')};`
  );
  const { connector } = await loadConnector("crm", name, { settings, db: database(), env: {} });
  await assert.rejects(connector.listPeople({}), {
    code: "not-connected",
    message: "the connector has no key or no sign-in yet: open Connections"
  });
});

test("the door adds no function, keeps each one the same, and hands out none that is not asked about", async () => {
  const { connector } = await loadConnector("messaging", "dry-run", { settings, db: database(), env: {} });
  assert.equal(typeof connector.reply, "undefined");
  assert.equal("reply" in connector, false);
  assert.equal("send" in connector, true);
  assert.equal(connector.send, connector.send);
  assert.equal(Object.getOwnPropertyDescriptor(connector, "send")?.value, connector.send);
  assert.equal({ ...connector }.send, connector.send);
  assert.ok(await connector.channels({}), "what says what the connector is still answers");
});

test("loaded with no settings, or with no database, nothing is refused: the contract tests run on recorded replies", async () => {
  for (const deps of [
    { settings: null, db: database(), env: {} },
    { settings, db: null, env: {} }
  ]) {
    const { connector, refused } = await loadConnector("crm", "sample", deps);
    assert.equal(refused, undefined);
    assert.ok((await connector.listPeople({})).items.length > 0);
  }
});

test("sign-in and scheduled jobs are never refused: nobody is locked out by a key", async () => {
  const name = folder(
    "sign-in",
    `export default {
      label: "Invented sign-in",
      connect: { needsKey: true, test: async () => ({ state: "connected" }) },
      start: async () => ({ kind: "form" }),
      signIn: async () => ({ ok: false, reason: "invented" }),
      personOf: async () => null
    };`
  );
  const { connector, refused } = await loadConnector("sign-in", name, { settings, db: database(), env: {} });
  assert.equal(refused, undefined);
  assert.deepEqual(await connector.start({ returnTo: "/" }), { kind: "form" });
  for (const kind of ["sign-in", "scheduled-jobs"])
    for (const folder of readdirSync(path.join(ROOT, "connectors", kind))) {
      const real = await loadConnector(kind, folder, { settings, db: database(), env: {} });
      assert.equal(real.refused, undefined, `${kind}/${folder}`);
    }
});
