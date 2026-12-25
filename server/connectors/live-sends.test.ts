/* Who decides that messages really leave: the server's setting when it holds a value, else what an administrator chose, else nobody.
   Run: node --test server/connectors/live-sends.test.ts */
import assert from "node:assert/strict";
import { test } from "node:test";
import { memoryDb } from "../app/schedule/tests/_memory-db.ts";
import { LIVE_KEY, liveSends } from "./live-sends.ts";

const chosen = (on: unknown) => memoryDb({ [LIVE_KEY]: { on } });

test("nobody chose: off, and the screen may change it", async () => {
  assert.deepEqual(await liveSends({ env: {}, db: memoryDb({}) }), { on: false, by: "screen" });
  assert.deepEqual(await liveSends({ env: { APP_LIVE_SENDS: "" } }), { on: false, by: "screen" });
});

test("an administrator's choice counts, and only a true one is on", async () => {
  assert.deepEqual(await liveSends({ env: {}, db: chosen(true) }), { on: true, by: "screen" });
  for (const odd of [false, "on", 1, null]) assert.equal((await liveSends({ env: {}, db: chosen(odd) })).on, false);
});

test("the server's setting wins over the screen, both ways", async () => {
  assert.deepEqual(await liveSends({ env: { APP_LIVE_SENDS: "off" }, db: chosen(true) }), { on: false, by: "server" });
  assert.deepEqual(await liveSends({ env: { APP_LIVE_SENDS: "on" }, db: chosen(false) }), { on: true, by: "server" });
});
