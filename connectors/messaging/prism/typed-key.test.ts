/* Which key the messaging connector "prism" uses: the one typed for the people search wins over the server's own, and is never
   replaced by it when it cannot be read. Invented data only; nothing leaves this machine.
   Run: node --test connectors/messaging/prism/typed-key.test.ts */
import assert from "node:assert/strict";
import { test } from "node:test";
import create from "./index.ts";

const env = {
  APP_PRISM_API_KEY: ["invented", "prism", "server", "key"].join("-"),
  APP_PRISM_BASE: "http://127.0.0.1:9/api/v1",
  APP_PRISM_KEY_FILE: new URL("./no-such-prism-key-file", import.meta.url).pathname
};

test("a key typed for the people search that cannot be read is not replaced by the server's own", async t => {
  let calls = 0;
  t.mock.method(globalThis, "fetch", async () => {
    calls++;
    return Response.json({ data: [] });
  });
  const { fakeDb } = await import(
    new URL("../../../server/app/adapters/providers/fixtures/fakes.ts", import.meta.url).href
  );
  const db = fakeDb();
  const c = create({ settings: {}, env, db });
  assert.equal((await c.connect.test({})).state, "connected", "no key typed: the server's own is used");
  calls = 0;
  db.broken = true;
  await assert.rejects(c.listPeople({ campaignId: "cmp_1" }), { code: "not-connected" });
  assert.equal(calls, 0, "nothing is asked with a key that may open another account");
});
