/* What costs money waits for an administrator: scheduled searches on a paid people search run once one connected it, or where the
   server's old setting already let it spend; the old setting still stops it. The services are invented, the database is in memory. */
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { test } from "node:test";
import { refuseWhenOff } from "../../../../../connectors/_lib/paid-switch.ts";
import { withTyped } from "../config.ts";
import { mayRunAlone } from "../connector-keys.ts";

const load = (file: string) => import(new URL(file, import.meta.url).href);
const { fakeDb } = await load("../../../adapters/providers/fixtures/fakes.ts");
const { KEYS_DOC, readCards, windowCall } = await load("../connector-keys.ts");

const env = { APP_KEYS_SECRET: randomBytes(32).toString("base64") };
let tests = 0;
const service = (answer: { state: string; reason?: string; account?: string | null } = { state: "connected" }) => {
  const connect = {
    test: async () => {
      tests++;
      return answer;
    }
  };
  const connector = { label: "Prism", connect };
  return { "people-search": { kind: "people-search", name: "prism", dir: "/nowhere", label: "Prism", connector } };
};
const ask = (
  db: ReturnType<typeof fakeDb>,
  more: { admin?: boolean; body?: object; at?: string; answer?: { state: string } }
) =>
  windowCall({
    db,
    connectors: service(more.answer),
    kind: "people-search",
    name: "prism",
    fn: "test",
    body: more.body ?? {},
    by: "u-1",
    env,
    admin: more.admin,
    now: () => new Date(more.at ?? "2026-12-25T10:00:00Z")
  });
const entryOf = (db: ReturnType<typeof fakeDb>) => db.rows.get(KEYS_DOC)?.["people-search/prism"];

test("a scheduled search waits until an administrator connects the service", async () => {
  const db = fakeDb();
  assert.equal(mayRunAlone("prism", undefined, {}), false, "a key on the server is not a yes");
  assert.equal(mayRunAlone("prism", undefined, { APP_PRISM_LIVE: "1" }), true, "the old setting was one");
  assert.equal(mayRunAlone("sample", undefined, {}), true, "what costs nothing never waits");
  await ask(db, { admin: false });
  assert.equal(mayRunAlone("prism", entryOf(db), {}), false, "a member's test is not a yes");
  assert.equal((await readCards({ db, connectors: service(), env }))[0].held, true);
  await ask(db, { admin: true, answer: { state: "failed" } });
  assert.equal(mayRunAlone("prism", entryOf(db), {}), false, "nor is a test that failed");
  await ask(db, { admin: true });
  assert.equal(mayRunAlone("prism", entryOf(db), {}), true);
  assert.equal((await readCards({ db, connectors: service(), env }))[0].held, undefined);
});

test("the old setting still stops a paid call: any value but 1", () => {
  for (const off of ["0", "off", "false"])
    assert.throws(() => refuseWhenOff({ APP_PDL_LIVE: off }, "APP_PDL_LIVE"), /switched off on this server/);
  for (const on of [undefined, "", "1"]) refuseWhenOff({ APP_PDL_LIVE: on }, "APP_PDL_LIVE");
});

test("a member's second test within a minute is answered with the first", async () => {
  const db = fakeDb();
  tests = 0;
  await ask(db, {});
  assert.equal((await ask(db, { at: "2026-12-25T10:00:30Z" })).state, "connected");
  assert.equal(tests, 1);
  await ask(db, { admin: true, at: "2026-12-25T10:00:30Z" });
  await ask(db, { at: "2026-12-25T10:02:00Z" });
  assert.equal(tests, 3);
});

test("a later test of a typed key is kept", async () => {
  const db = fakeDb();
  await ask(db, { admin: true, body: { key: "invented-key-0001" } });
  await ask(db, { admin: true, at: "2026-12-25T11:00:00Z" });
  assert.equal(entryOf(db)?.test.at, "2026-12-25T11:00:00.000Z");
  assert.equal(entryOf(db)?.last4, "0001");
});

test("nothing typed for the messaging service: the server's own settings stay", async () => {
  assert.equal(await withTyped(fakeDb(), env), env);
});
