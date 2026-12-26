/* The words of how long people have waited in the Inbox. */
import assert from "node:assert/strict";
import { test } from "node:test";
import { ageOf, asleep, tomorrowAt9, waitsSaid } from "./inbox/times.ts";

test("a wait in words", () => {
  assert.deepEqual([12, 79, 1439, 1440, 2880].map(ageOf), ["12 min", "1 h", "23 h", "1 day", "2 days"]);
});
test("what the waits say together", () => {
  assert.equal(waitsSaid([]), "");
  assert.equal(waitsSaid([79, 210, 1440]), "2 wrote in the last 24 hours, the longest waits 1 day");
  assert.equal(waitsSaid([1440, 4320]), "The longest waits 3 days");
});
test("a snoozed conversation comes back at its time, or when the person writes again", () => {
  const at = Date.parse("2026-03-02T10:00:00Z"),
    c = { snooze: tomorrowAt9(new Date(at)), snoozedAt: at },
    asked = at - 36e5;
  assert.equal(asleep(c, asked, at + 60_000), true, "a minute later it still sleeps");
  assert.equal(asleep(c, at + 36e5, at + 72e5), false, "the person wrote after it was snoozed");
  assert.equal(asleep(c, asked, at + 2 * 864e5), false, "two days later");
  assert.equal(new Date(c.snooze).getHours(), 9, "09:00 on the reader's own clock");
  assert.equal(asleep({ snooze: "tomorrow 09:00" }, asked, at), false, "one stored in words, with no day, is over");
  assert.equal(asleep({ snooze: null }, asked, at), false);
});
