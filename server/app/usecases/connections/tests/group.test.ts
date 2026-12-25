/* Which people of the CRM the copy reads, chosen in its Connect window: the core answers the window's calls "groups" and "group"
   itself (windowCall, POST /api/v3/connections/crm/<name>/<fn>) and keeps the choice beside the key. The connector is
   tests/group-crm (invented), the database a fake in memory.
   Run: node --test server/app/usecases/connections/tests/group.test.ts */
import assert from "node:assert/strict";
import path from "node:path";
import { beforeEach, test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { loadConnector } from "../../../../connectors/registry.ts";
import { ConnectorError } from "../../../../connectors/errors.ts";
import { crm } from "./group-crm/index.ts";

const here = path.dirname(fileURLToPath(import.meta.url));
const load = (file: string) => import(pathToFileURL(path.join(here, file)).href);
const { fakeDb, SECRET_A } = await load("../../../adapters/providers/fixtures/fakes.ts");
const { cardOf, groupIn, readDoc, windowCall } = await load("../connector-keys.ts");
const NAME = path.join(here, "group-crm");
const env = { APP_KEYS_SECRET: SECRET_A };
const CANDIDATES = { id: "7", label: "Candidates", people: 180 };

async function agency(folder = NAME) {
  const db = fakeDb();
  const connectors = { crm: await loadConnector("crm", folder, { db, env }) };
  const call = (fn: string, body: object = {}) =>
    windowCall({ db, connectors, kind: "crm", name: folder, fn, body, by: "noor@example.com", env, admin: true });
  const kept = async () => groupIn(await readDoc(db), "crm", folder);
  return { db, connectors, call, kept };
}
beforeEach(() => {
  Object.assign(crm, { account: "Example Talent", groups: [CANDIDATES], fails: null });
});

test("the choice is kept with the CRM's own name for it, shows on the card, and everybody is the choice of null", async () => {
  const { db, connectors, call, kept } = await agency();
  await call("test", { key: "invented-key-0001" });
  assert.deepEqual(await call("groups"), { state: "connected", groups: [CANDIDATES], group: null });
  assert.equal(await kept(), null);

  const chosen = { id: "7", label: "Candidates" };
  assert.deepEqual(await call("group", { id: "7", label: "Anything" }), { state: "connected", group: chosen });
  assert.deepEqual(await kept(), chosen);
  assert.deepEqual((await call("groups")).group, chosen);
  const card = await cardOf(connectors.crm, await readDoc(db), { env });
  assert.deepEqual([card.state, "group" in card && card.group], ["connected", chosen]);

  assert.deepEqual(await call("group", { id: null }), { state: "connected", group: null });
  assert.equal(await kept(), null);
});

test("a test and a new key of the same account keep the choice; a key of another account drops it", async () => {
  const { call, kept } = await agency();
  await call("test", { key: "invented-key-0001" });
  await call("group", { id: "7" });
  assert.equal((await call("test")).group?.label, "Candidates");
  assert.equal((await call("test", { key: "invented-key-0002" })).group?.label, "Candidates");
  assert.equal((await kept())?.id, "7");
  crm.account = "Another Agency";
  assert.equal((await call("test", { key: "invented-key-0003" })).group, undefined);
  assert.equal(await kept(), null, "its list number 7 holds other people");
});

test("a group the CRM does not have is refused, and the choice stays", async () => {
  const { call, kept } = await agency();
  await call("group", { id: "7" });
  await assert.rejects(call("group", { id: "8" }), { code: "not-found" });
  await assert.rejects(call("group", { id: 7 }), { code: "invalid" });
  await assert.rejects(call("group", {}), { code: "invalid" });
  assert.equal((await kept())?.id, "7");
});

test("a CRM that does not give its groups says why, in the words of a failed test, and nothing changes", async () => {
  const { call, kept } = await agency();
  await call("group", { id: "7" });
  crm.fails = Object.assign(new ConnectorError("refused", "a sentence of the service"), { missing: ["lists.read"] });
  const refused = { state: "failed", code: "refused", missing: ["lists.read"] };
  for (const [fn, body] of [
    ["groups", {}],
    ["group", { id: "8" }]
  ] as const) {
    const { reason, ...answer } = await call(fn, body);
    assert.deepEqual(answer, refused, fn);
    assert.ok(!reason?.includes("sentence of the service"));
  }
  assert.deepEqual(await call("group", { id: null }), { state: "connected", group: null }, "everybody needs no list");
  assert.equal(await kept(), null);
});

test("a CRM with no groups has neither call", async () => {
  const { call } = await agency(path.join(NAME, "../key-echo"));
  for (const fn of ["groups", "group"]) await assert.rejects(call(fn, { id: null }), { code: "forbidden" });
});
