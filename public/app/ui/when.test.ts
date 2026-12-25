/* An hour in words (when.ts). Run: node --test public/app/ui/when.test.ts */
import assert from "node:assert/strict";
import { test } from "node:test";
import { when } from "./when.ts";

test("the hour today, yesterday with its hour, then the day alone", () => {
  const now = new Date(2026, 11, 14, 9, 30);
  const at = (...[y, m, d, h, min]: [number, number, number, number, number]) =>
    when(new Date(y, m, d, h, min).toISOString(), now);
  assert.equal(at(2026, 11, 14, 6, 10), "06:10");
  assert.equal(at(2026, 11, 13, 6, 10), "yesterday 06:10");
  assert.equal(at(2026, 11, 13, 0, 5), "yesterday 00:05");
  assert.equal(at(2026, 11, 12, 23, 59), "12 December");
  assert.equal(at(2025, 11, 12, 6, 10), "12 December 2025");
  assert.deepEqual([when(null, now), when("", now), when("soon", now)], ["", "", ""]);
});
