/* The words of how long people have waited in the Inbox. */
import assert from "node:assert/strict";
import { test } from "node:test";
import { ageOf, waitsSaid } from "./inbox/times.ts";

test("a wait in words", () => {
  assert.deepEqual([12, 79, 1439, 1440, 2880].map(ageOf), ["12 min", "1 h", "23 h", "1 day", "2 days"]);
});
test("what the waits say together", () => {
  assert.equal(waitsSaid([]), "");
  assert.equal(waitsSaid([79, 210, 1440]), "2 wrote in the last 24 hours, the longest waits 1 day");
  assert.equal(waitsSaid([1440, 4320]), "The longest waits 3 days");
});
