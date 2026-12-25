/* When a copy asks the CRM again (due.ts). No database, no clock. Run: node --test server/app/crm-copy/due.test.ts */
import assert from "node:assert/strict";
import { test } from "node:test";
import { IN_PLACE, isLate, lastNightly, nextTry } from "./due.ts";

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

test("late: more than 26 hours after the last whole copy, unless one runs or none ever was whole", () => {
  const whole = "2026-12-06T04:10:00.000Z",
    after = (hours: number, ms = 0) => new Date(Date.parse(whole) + hours * 3_600_000 + ms);
  assert.equal(isLate(whole, false, after(26)), false);
  assert.equal(isLate(whole, false, after(26, 1)), true);
  assert.equal(isLate(whole, true, after(48)), false);
  assert.equal(isLate(null, false, after(48)), false);
});

const nightOf = (now: string, zone = "Europe/Brussels") => lastNightly(new Date(now), zone).toISOString();
test("the night's copy is due at 05:00 of the agency's time, today's once it passed, else yesterday's", () => {
  assert.equal(nightOf("2026-12-09T03:59:59Z"), "2026-12-08T04:00:00.000Z");
  assert.equal(nightOf("2026-12-09T04:00:00Z"), "2026-12-09T04:00:00.000Z");
  assert.equal(nightOf("2027-01-01T00:30:00Z"), "2026-12-31T04:00:00.000Z", "across a year");
  /* the day of the zone, not of UTC */
  assert.equal(nightOf("2026-12-09T23:30:00Z", "Pacific/Auckland"), "2026-12-09T16:00:00.000Z");
  assert.equal(nightOf("2026-12-09T09:59:00Z", "America/New_York"), "2026-12-08T10:00:00.000Z");
  assert.equal(nightOf("2026-12-09T00:00:00Z", "Asia/Kolkata"), "2026-12-08T23:30:00.000Z");
});

test("a change of the clock makes one night of each day: every five minutes of both weekends, 05:00 comes once a day", () => {
  for (const [zone, from, days] of [
    ["Europe/Brussels", "2026-03-28T00:00:00Z", ["28T04", "29T03", "30T03"]],
    ["Europe/Brussels", "2026-10-24T00:00:00Z", ["24T03", "25T04", "26T04"]],
    ["America/New_York", "2026-03-07T06:00:00Z", ["07T10", "08T09", "09T09"]],
    ["America/New_York", "2026-10-31T06:00:00Z", ["31T09", "01T10", "02T10"]]
  ] as const) {
    const nights: string[] = [];
    let before = "";
    for (let t = Date.parse(from); t < Date.parse(from) + 3 * 86_400_000; t += 300_000) {
      const night = lastNightly(new Date(t), zone).toISOString();
      if (before && night !== before) {
        assert.equal(Date.parse(night), t, "at its hour, neither before nor after");
        nights.push(night.slice(8, 13));
      }
      before = night;
    }
    assert.deepEqual(nights, days, zone);
  }
});
