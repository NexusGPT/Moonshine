/* What a figure of a need is held against (angles.ts). Invented data only. Run: node --test public/app/ui/needs/angles.test.ts */
import assert from "node:assert/strict";
import { test } from "node:test";
import { addedByWeek, byWeek, lags, pace, shares, size, weekdays } from "./angles.ts";

const NOW = Date.parse("2026-12-25T10:00:00Z");
const added = (daysAgo: number, s = 0) => ({
  who: `id:${daysAgo}`,
  s,
  at: new Date(NOW - daysAgo * 864e5).toISOString()
});

test("people are counted in the week they were added, the newest week last", () => {
  const n = { added: [added(0), added(6), added(8, 1), added(200), "id:old", { who: "id:x", at: "no date" }] };
  assert.deepEqual(addedByWeek(n, NOW), [0, 0, 0, 0, 0, 0, 1, 2]);
  assert.deepEqual(addedByWeek({}, NOW, 2), [0, 0]);
});

test("the direction is this week against the last one, and a silence is said", () => {
  assert.equal(pace([0, 0, 0]), null);
  assert.deepEqual(pace([0, 3, 7]), { icon: "trending-up", now: 7, said: "+7 this week, +3 last" });
  assert.equal(pace([0, 7, 3])?.icon, "trending-down");
  assert.equal(pace([0, 3, 3])?.icon, "arrow-right");
  assert.equal(pace([0, 3, 0])?.said, "0 this week, +3 last");
  assert.equal(pace([0, 42, 36], "Nothing sent", "")?.said, "36 this week, 42 last", "sent, not added: no plus");
  assert.deepEqual(pace([3, 0, 0, 0]), { icon: "trending-down", now: 0, said: "Nobody added for 3 weeks" });
});

test("a size keeps orders of magnitude apart, and the biggest fills the scale", () => {
  assert.equal(size(0, 1000), 0);
  assert.equal(size(1000, 1000), 1);
  assert.ok(size(1, 1000) >= 0.1 && size(10, 1000) > 3 * size(1, 1000) && size(10, 1000) < 0.4);
});

test("a step lags under half of the usual share, never by a handful of people", () => {
  assert.deepEqual(shares([10, 5, 0, 0]), [null, 0.5, 0, null]);
  assert.equal(lags(4 / 31, 29 / 95, 31), true);
  assert.equal(lags(0.2, 0.3, 31), false);
  assert.equal(lags(0, 0.5, 4), false);
  assert.equal(lags(null, 0.5, 40), false);
});

test("a sample's week falls on its working days, and nothing is lost", () => {
  const days = ["2026-12-18", "2026-12-19", "2026-12-20", "2026-12-21", "2026-12-22", "2026-12-23", "2026-12-24"];
  assert.deepEqual(weekdays(12, days), [2, 0, 0, 2, 2, 3, 3]);
});

test("a week is seven days of the calendar, whatever the hour", () => {
  const evening = new Date(2026, 11, 25, 20).getTime(),
    early = (day: number) => new Date(2026, 11, day, 6).toISOString();
  assert.deepEqual(byWeek([early(25), early(19), early(18)], evening, 2), [1, 2]);
  assert.deepEqual(byWeek([new Date(2026, 11, 18, 23).toISOString()], new Date(2026, 11, 25, 1).getTime(), 2), [1, 0]);
});
