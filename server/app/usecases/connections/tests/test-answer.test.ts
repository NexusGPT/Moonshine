/* What a connector's test answers is parsed, kept and put on the card (connector-keys.ts): which failure it is, the permissions
   that are missing, the wait, the account. The connectors are small and invented, the database is a fake in memory, the keys and
   both keys secrets are made for this test.
   Run: node --test server/app/usecases/connections/tests/test-answer.test.ts */
import assert from "node:assert/strict";
import path from "node:path";
import { mock, test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import type { ConnectTestOutput } from "../../../../connectors/contracts/_shapes.ts";
import { ConnectorError } from "../../../../connectors/errors.ts";
import { loadConnector, loadConnectors } from "../../../../connectors/registry.ts";
import { readSettings } from "../../../../settings/load.ts";
import { connectService } from "../connect-service.ts";
import { cardOf, connectorKey, KEYS_DOC, readDoc, windowCall } from "../connector-keys.ts";

const here = path.dirname(fileURLToPath(import.meta.url));
const FX = await import(pathToFileURL(path.join(here, "../../../adapters/providers/fixtures/fakes.ts")).href);
const { fakeDb, SECRET_A, SECRET_B, sealForTest } = FX;
const NAME = path.join(here, "key-echo");
const ID = `crm/${NAME}`;
const KEY = "invented-typed-key-4471";
const SERVER_KEY = "invented-server-key-9035";
const ENV_NAME = `MOONSHINE_KEY_CRM_${NAME.toUpperCase().replace(/[^A-Z0-9]/g, "_")}`;
const DID_NOT_END = "the test of the connector did not end";
const env = { APP_KEYS_SECRET: SECRET_A };
const { settings } = readSettings();
assert.ok(settings);
const inUse = await loadConnectors(settings, { env });
const loaded = await loadConnector("crm", NAME, { env });

type Answer = (input: { key?: string }) => Promise<ConnectTestOutput>;
/** The invented CRM, its test answering what the case needs. */
const crm = (answer: Answer) => ({
  ...loaded,
  connector: { ...loaded.connector, connect: { needsKey: true, test: answer } }
});
/** An answer as it comes from a connector no type check has seen (a firm's own, in JavaScript). */
const untyped =
  (text: string): Answer =>
  async () =>
    JSON.parse(text);
const sealed = (key: string, secret = SECRET_A) => ({ box: sealForTest(secret, ID, key), last4: key.slice(-4) });

function setUp(entry: object = sealed(KEY)) {
  const db = fakeDb(new Map([[KEYS_DOC, { [ID]: entry }]]));
  let ms = Date.UTC(2026, 11, 24, 9);
  const now = () => {
    ms += 1000;
    return new Date(ms);
  };
  const ask = (answer: Answer, body: { key?: string } = {}, given: { env?: NodeJS.Dict<string> } = {}) =>
    windowCall({
      db,
      connectors: { ...inUse, crm: crm(answer) },
      kind: "crm",
      name: NAME,
      fn: "test",
      body,
      by: "u-invented",
      /* a member is answered with the test of a moment ago */
      admin: true,
      env,
      now,
      ...given
    });
  const kept = async () => (await readDoc(db))[ID];
  const card = async () => cardOf(crm(untyped("{}")), await readDoc(db), { env });
  return { db, ask, kept, card };
}
/** The parts of an object that a case is about. */
const part = (whole: object | undefined, ...names: string[]) =>
  Object.fromEntries(Object.entries(whole ?? {}).filter(([name]) => names.includes(name)));
const FACTS = ["state", "code", "missing", "read", "retryAfter", "mark", "account", "testAccount", "hidden"];

test("a connector that throws keeps its error word and the wait the service asked for", async () => {
  const { ask, kept, card } = setUp();
  const r = await ask(async () => {
    throw Object.assign(new ConnectorError("rate-limited"), { retryAfter: 42 });
  });
  const told = { state: "failed", code: "rate-limited", retryAfter: 42 };
  assert.deepEqual(part(r, ...FACTS), told);
  assert.match(String(r.reason), /asks to wait/);
  assert.deepEqual(part((await kept()).test, ...FACTS), told);
  assert.equal((await kept()).test?.reason, r.reason);
  assert.deepEqual(part(await card(), ...FACTS), told);
});

test("a thrown error keeps only the facts that hold in the shape", async () => {
  const { ask } = setUp();
  const r = await ask(async () => {
    throw Object.assign(new ConnectorError("refused"), { retryAfter: -1, missing: ["b.read"], mark: "Two words" });
  });
  assert.deepEqual(part(r, ...FACTS), { state: "failed", code: "refused", missing: ["b.read"] });
  const other = await ask(async () => {
    throw new ConnectorError("busy");
  });
  assert.deepEqual(part(other, ...FACTS), { state: "failed" }, "busy is a wait of a search, not the end of a test");
});

test("a failed answer names the permissions that are missing and those that were read", async () => {
  const { ask, kept, card } = setUp();
  const answer = { state: "failed", code: "refused", missing: ["b.read"], read: ["a.read"], mark: "rights" } as const;
  const r = await ask(async () => ({ ...answer, missing: ["b.read"], read: ["a.read"], reason: "a right is missing" }));
  assert.deepEqual(part(r, ...FACTS), answer);
  assert.deepEqual(part((await kept()).test, ...FACTS), answer);
  assert.deepEqual(part(await card(), ...FACTS, "reason"), { ...answer, reason: "a right is missing" });
});

test("a failed answer with no code, or with an empty list, names no permission", async () => {
  const { ask, card } = setUp();
  assert.deepEqual(part(await ask(async () => ({ state: "failed", reason: "no" })), ...FACTS), { state: "failed" });
  assert.deepEqual(part(await card(), ...FACTS), { state: "failed" });
  const r = await ask(async () => ({ state: "failed", reason: "no", missing: [] }));
  assert.deepEqual(part(r, ...FACTS), { state: "failed", missing: [] });
});

test("a service that does not answer, or asks to wait, is still the account that was reached before; a refused key is not", async () => {
  const { ask, kept, card } = setUp();
  await ask(async () => ({ state: "connected", account: "Invented agency", testAccount: true }));
  for (const code of ["unavailable", "rate-limited"] as const) {
    const r = await ask(async () => ({ state: "failed", code, reason: "invented" }));
    assert.equal("account" in r, false, "this test reached nobody");
    assert.deepEqual(part((await kept()).test, ...FACTS), { state: "failed", code, account: "Invented agency" });
    assert.deepEqual(part(await card(), ...FACTS), { state: "failed", code, account: "Invented agency" });
  }
  await ask(async () => ({ state: "failed", code: "refused", reason: "invented" }));
  assert.deepEqual(part(await card(), "account"), {});
  await ask(async () => ({ state: "failed", code: "unavailable", reason: "invented" }));
  assert.deepEqual(part(await card(), "account"), {}, "nor is it said again later");
});

test("a test that passed says whose account answered, and that it is a test account", async () => {
  const { ask, kept, card } = setUp();
  await ask(async () => ({ state: "failed", code: "refused", missing: ["b.read"], reason: "a right is missing" }));
  const answer = { state: "connected", account: "Invented agency", testAccount: true } as const;
  assert.deepEqual(part(await ask(async () => answer), ...FACTS), answer);
  assert.deepEqual(part((await kept()).test, ...FACTS), answer, "nothing of the failure before is left");
  assert.deepEqual(part(await card(), ...FACTS), answer);
  await ask(async () => ({ state: "connected" }));
  assert.deepEqual(part(await card(), ...FACTS), { state: "connected", account: null }, "nothing is claimed");
});

test("what the service keeps from the key is told, and stays on the card until a test says nothing of it", async () => {
  const { ask, kept, card } = setUp();
  const answer = { state: "connected", account: "Invented agency", hidden: ["Opt-out"] } as const;
  const told = await ask(async () => ({ ...answer, hidden: ["Opt-out"] }));
  assert.deepEqual(part(told, ...FACTS), answer);
  assert.deepEqual(part((await kept()).test, ...FACTS), answer);
  assert.deepEqual(part(await card(), ...FACTS), answer);
  await ask(async () => ({ state: "connected", account: "Invented agency" }));
  assert.deepEqual(part(await card(), "hidden"), {});
});

test("an answer outside the shape is a test that did not end, and nothing of it is kept", async () => {
  const wrong = [
    '{"state":"connected","account":"Invented agency","owner":"Tobiah Quellmar"}',
    `{"state":"connected","account":"${"x".repeat(121)}"}`,
    '{"state":"failed","reason":"raw words","code":"no-permission"}',
    '{"state":"half"}',
    "null"
  ];
  for (const text of wrong) {
    const { ask, kept } = setUp();
    const r = await ask(untyped(text));
    assert.deepEqual(part(r, ...FACTS, "reason"), { state: "failed", reason: DID_NOT_END }, text);
    assert.deepEqual(part((await kept()).test, ...FACTS, "reason"), { state: "failed", reason: DID_NOT_END }, text);
  }
  const { ask, kept } = setUp();
  await ask(untyped(wrong[0]), { key: "invented-other-key-7788" });
  assert.equal((await kept()).last4, "4471", "a typed key whose answer is not understood is not kept");
});

test("a saved key that does not open is a failed test of that key, and no other key is tested", async () => {
  const { ask, card, db } = setUp(sealed(KEY, SECRET_B));
  let asked = 0;
  const r = await ask(
    async () => {
      asked += 1;
      return { state: "connected" };
    },
    {},
    { env: { ...env, [ENV_NAME]: SERVER_KEY } }
  );
  assert.equal(asked, 0);
  const told = { state: "failed", code: "refused", mark: "saved-key" };
  assert.deepEqual(part(r, ...FACTS), told);
  assert.match(String(r.reason), /cannot be read on this server/);
  assert.deepEqual(part(await card(), ...FACTS), told, "the card says the same");
  assert.ok(
    !db.statements.some((s: string) => s.startsWith("insert")),
    "the state of a key that opens elsewhere is not written"
  );
});

test("a service that is not in use says the same of its saved key, before it asks for a new one", async () => {
  const kind = "people-search",
    name = "prism",
    id = `${kind}/${name}`;
  const db = fakeDb(new Map([[KEYS_DOC, { [id]: { box: sealForTest(SECRET_B, id, KEY), last4: "4471" } }]]));
  const before = process.env.APP_KEYS_SECRET;
  process.env.APP_KEYS_SECRET = SECRET_A;
  try {
    const r = await connectService({ db, settings, connectors: inUse, kind, name, body: {}, by: "u-invented" });
    assert.deepEqual(part(r, ...FACTS), { state: "failed", code: "refused", mark: "saved-key" });
  } finally {
    if (before === undefined) delete process.env.APP_KEYS_SECRET;
    else process.env.APP_KEYS_SECRET = before;
  }
});

test("of two keys typed at once, the one typed last stays, whichever test ends last", async () => {
  const { ask, kept, db } = setUp({});
  let end = () => {};
  const slow = new Promise<void>(ok => {
    end = ok;
  });
  const first = ask(
    async () => {
      await slow;
      return { state: "connected", account: "The account of the first key" };
    },
    { key: "invented-first-key-0001" }
  );
  await ask(async () => ({ state: "connected", account: "Invented agency" }), { key: "invented-last-key-0002" });
  end();
  const late = await first;
  const stored = await connectorKey(null, "crm", NAME, { env, doc: await readDoc(db) });
  assert.equal(stored.key, "invented-last-key-0002");
  assert.equal((await kept()).test?.account, "Invented agency");
  assert.equal(late.last4, "0002", "the window of the first key shows the key that is kept");
});

test("a test stored before this change gives the card it gave", async () => {
  const at = "2026-12-01T08:00:00.000Z";
  const { card } = setUp({ ...sealed(KEY), test: { state: "failed", reason: "the key was refused", at } });
  const c = await card();
  assert.deepEqual(part(c, ...FACTS, "reason", "testedAt"), {
    state: "failed",
    reason: "the key was refused",
    testedAt: at
  });
});

test("a stored part that does not hold is dropped, and a damaged key is never taken for no key", async () => {
  const { card } = setUp({ ...sealed(KEY), test: { state: "failed", reason: 7, code: "raw words" } });
  assert.deepEqual(
    part(await card(), ...FACTS),
    { state: "not connected" },
    "a test that does not hold counts for none"
  );
  const damaged = setUp({ box: { n: "invented" }, last4: "4471" });
  const k = await connectorKey(damaged.db, "crm", NAME, { env: { ...env, [ENV_NAME]: SERVER_KEY } });
  assert.deepEqual([k.key, k.source], [null, null], "the server's own key does not take its place");
  assert.deepEqual(await readDoc(fakeDb(new Map([[KEYS_DOC, "no document"]]))), {});
});

test("no key is in an answer, in the stored row or in a log line, whatever the test says", async () => {
  const lines: unknown[][] = [];
  const spies = (["log", "info", "warn", "error"] as const).map(level =>
    mock.method(console, level, (...line: unknown[]) => void lines.push(line))
  );
  const seen: unknown[] = [];
  try {
    const answers: Answer[] = [
      async ({ key }) => {
        const facts = { missing: ["b.read"], read: ["a.read"], retryAfter: 42, mark: "rights", accepted: true };
        throw Object.assign(new ConnectorError("refused", `the service said: ${key} is wrong`), facts);
      },
      async ({ key }) => {
        throw new Error(`no answer for ${key}`);
      },
      async () => ({
        state: "failed",
        code: "rate-limited",
        missing: ["b.read"],
        read: ["a.read"],
        retryAfter: 42,
        mark: "rights",
        reason: "wait"
      }),
      async () => ({ state: "connected", account: "Invented agency", testAccount: true })
    ];
    for (const answer of answers)
      for (const body of [{}, { key: KEY }]) {
        const { db, ask, card } = setUp();
        seen.push(await ask(answer, body), await card(), db.rows.get(KEYS_DOC), db.calls);
      }
  } finally {
    for (const spy of spies) spy.mock.restore();
  }
  assert.ok(JSON.stringify(seen).includes("Invented agency"));
  assert.ok(!JSON.stringify([seen, lines]).includes(KEY));
});
