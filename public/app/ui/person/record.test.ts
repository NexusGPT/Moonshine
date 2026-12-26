/* "Sync now" on a person's page: a copy the server did not start is said, never shown as synced. Run: node --test public/app/ui/person/record.test.ts */
import assert from "node:assert/strict";
import { test } from "node:test";
import { O01COPY, start } from "../copy.ts";
import { sync, syncNow } from "./record.ts";

/* the few parts of a page's object that a test needs */
const part = v => v;

test("a sync the server did not start says so; one that already runs is followed", async t => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  Object.assign(globalThis, { document: { body: { dataset: {} } } });
  start();
  const pressed = async (answer: object | null) => {
    Object.assign(O01COPY, { mode: "real", sync: { start: async () => answer } });
    const done = syncNow(part({}), part({}));
    for (let i = 0; i < 5; i++) await Promise.resolve();
    const waits = sync.on;
    t.mock.timers.tick(4000);
    await done;
    return { waits, failed: sync.failed };
  };
  assert.deepEqual(await pressed({ started: false, reason: "not-connected" }), { waits: false, failed: true });
  assert.deepEqual(await pressed(null), { waits: false, failed: true });
  assert.deepEqual(await pressed({ started: false, reason: "already-running" }), { waits: true, failed: false });
  assert.deepEqual(await pressed({ started: true, id: "run-1" }), { waits: true, failed: false });
});
