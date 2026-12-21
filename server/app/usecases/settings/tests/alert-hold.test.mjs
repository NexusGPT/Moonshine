/* When an alert reaches the person: held in the quiet hours until the morning hour, in the person's time zone.
   Pure function, no database. Run: node --test 'server/app/usecases/settings/tests/alert-hold.test.mjs' */

import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { heldUntil, arrivesAt, DEFAULT_TIME_ZONE, DEFAULT_QUIET_HOURS } from "../index.mjs";

const NIGHT = { from: "19:00", to: "08:00" };
const BRU = "Europe/Brussels";

describe("an alert raised in the quiet hours is held until the morning hour", () => {
  it("the default zone is Europe/Brussels and the proposed window is 19:00 to 08:00", () => {
    assert.equal(DEFAULT_TIME_ZONE, BRU);
    assert.deepEqual({ ...DEFAULT_QUIET_HOURS }, NIGHT);
  });

  it("late evening in Brussels (22:30, winter) waits until 08:00 the next day", () => {
    assert.equal(
      heldUntil({ at: "2026-12-03T21:30:00Z", kind: "reply", quietHours: NIGHT, timeZone: BRU }),
      "2026-12-04T07:00:00Z"
    );
  });

  it("early morning in Brussels (07:30) waits until 08:00 the same day", () => {
    assert.equal(
      heldUntil({ at: "2026-12-03T06:30:00Z", kind: "new people", quietHours: NIGHT, timeZone: BRU }),
      "2026-12-03T07:00:00Z"
    );
  });

  it("the edges: 19:00 is quiet, 08:00 and 18:59 are not", () => {
    assert.equal(
      heldUntil({ at: "2026-12-03T18:00:00Z", kind: "reply", quietHours: NIGHT, timeZone: BRU }),
      "2026-12-04T07:00:00Z"
    );
    assert.equal(heldUntil({ at: "2026-12-03T07:00:00Z", kind: "reply", quietHours: NIGHT, timeZone: BRU }), null);
    assert.equal(heldUntil({ at: "2026-12-03T17:59:00Z", kind: "reply", quietHours: NIGHT, timeZone: BRU }), null);
  });

  it("the day passes through at once", () => {
    assert.equal(heldUntil({ at: "2026-12-03T12:00:00Z", kind: "reply", quietHours: NIGHT, timeZone: BRU }), null);
    assert.equal(
      arrivesAt({ at: "2026-12-03T12:00:00Z", kind: "reply", quietHours: NIGHT, timeZone: BRU }),
      "2026-12-03T12:00:00Z"
    );
  });

  it("summer time: 23:00 Brussels (21:00 UTC) waits until 08:00 Brussels = 06:00 UTC", () => {
    assert.equal(
      heldUntil({ at: "2026-07-01T21:00:00Z", kind: "reply", quietHours: NIGHT, timeZone: BRU }),
      "2026-07-02T06:00:00Z"
    );
  });

  it("the night the clocks change (25 Oct 2026, 02:00 Brussels): the morning hour is 08:00 winter time", () => {
    assert.equal(
      heldUntil({ at: "2026-10-24T22:00:00Z", kind: "reply", quietHours: NIGHT, timeZone: BRU }),
      "2026-10-25T07:00:00Z"
    );
  });

  it("the zone decides: 21:30 UTC is 16:30 in New York, not quiet; 03:00 UTC is 22:00 there, quiet", () => {
    const NY = "America/New_York";
    assert.equal(heldUntil({ at: "2026-12-03T21:30:00Z", kind: "reply", quietHours: NIGHT, timeZone: NY }), null);
    assert.equal(
      heldUntil({ at: "2026-12-04T03:00:00Z", kind: "reply", quietHours: NIGHT, timeZone: NY }),
      "2026-12-04T13:00:00Z"
    );
  });

  it("a window inside one day (12:00 to 14:00) holds until 14:00", () => {
    assert.equal(
      heldUntil({
        at: "2026-12-03T12:15:00Z",
        kind: "mention",
        quietHours: { from: "12:00", to: "14:00" },
        timeZone: BRU
      }),
      "2026-12-03T13:00:00Z"
    );
  });

  it("no quiet hours, an empty window, or a stopped account: at once", () => {
    assert.equal(heldUntil({ at: "2026-12-03T21:30:00Z", kind: "reply", quietHours: null, timeZone: BRU }), null);
    assert.equal(
      heldUntil({
        at: "2026-12-03T21:30:00Z",
        kind: "reply",
        quietHours: { from: "08:00", to: "08:00" },
        timeZone: BRU
      }),
      null
    );
    assert.equal(
      heldUntil({ at: "2026-12-03T21:30:00Z", kind: "account stopped", quietHours: NIGHT, timeZone: BRU }),
      null
    );
  });
});
