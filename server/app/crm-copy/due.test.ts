/* When a copy asks the CRM again (due.ts). No database, no clock. Run: node --test server/app/crm-copy/due.test.ts */
import assert from "node:assert/strict";
import { test } from "node:test";
import { IN_PLACE, nextTry } from "./due.ts";

test("three waits within the page, then minutes, up to an hour", () => {
  assert.deepEqual(
    [1, 2, 3, 4, 5, 6, 7, 8, 50].map(tries => nextTry(tries)),
    [2, 10, 30, 300, 900, 1800, 3600, 3600, 3600]
  );
  assert.ok(nextTry(3) <= IN_PLACE && nextTry(4) > IN_PLACE);
});

test("never sooner than the service asks, in whole seconds", () => {
  assert.equal(nextTry(1, 20), 20);
  assert.equal(nextTry(3, 20), 30);
  assert.equal(nextTry(4, 20), 300);
  assert.equal(nextTry(4, 7200), 7200);
  assert.equal(nextTry(1, 1.2), 2);
  assert.ok(nextTry(1, 60) <= IN_PLACE && nextTry(1, 60.2) > IN_PLACE);
});
