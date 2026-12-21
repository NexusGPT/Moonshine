/* When a scheduled search and a sequence step are due (server/app/schedule/when.mjs). Pure: no database, no clock.
   Run: node --test server/app/schedule/when.test.mjs */

import { test } from "node:test";
import assert from "node:assert/strict";
import { searchDue, stepDue, awaitsAcceptance } from "./when.mjs";

const at = s => new Date(s); /* local time: the screens draw the schedule in the server's local time too */

test("a daily search at 12:00 is due once the tick passes 12:00, not before, not twice", () => {
  const f = { rep: "day", n: 1, at: "12:00" };
  assert.equal(searchDue(f, { since: at("2026-12-09T11:50"), now: at("2026-12-09T11:55") }), null);
  assert.deepEqual(
    searchDue(f, { since: at("2026-12-09T11:55"), now: at("2026-12-09T12:00") }),
    at("2026-12-09T12:00")
  );
  assert.equal(searchDue(f, { since: at("2026-12-09T12:00"), now: at("2026-12-09T12:05") }), null);
});

test("every 3 days counts from the anchor's day", () => {
  const f = { rep: "day", n: 3, at: "07:00" },
    anchor = at("2026-12-01T10:00");
  assert.equal(searchDue(f, { since: at("2026-12-03T00:00"), now: at("2026-12-03T08:00"), anchor }), null);
  assert.deepEqual(
    searchDue(f, { since: at("2026-12-04T00:00"), now: at("2026-12-04T08:00"), anchor }),
    at("2026-12-04T07:00")
  );
});

test("weekly: only the chosen days (0 is Monday), every n weeks from the anchor's week", () => {
  const f = { rep: "week", n: 1, days: [5], at: "12:00" }; /* Saturday */
  assert.equal(searchDue(f, { since: at("2026-12-11T00:00"), now: at("2026-12-11T13:00") }), null); /* a Friday */
  assert.deepEqual(
    searchDue(f, { since: at("2026-12-12T11:00"), now: at("2026-12-12T12:01") }),
    at("2026-12-12T12:00")
  );
  const two = { rep: "week", n: 2, days: [1], at: "09:00" },
    anchor = at("2026-11-30T10:00"); /* the anchor's week starts Monday 30 November */
  assert.deepEqual(
    searchDue(two, { since: at("2026-12-01T08:00"), now: at("2026-12-01T09:30"), anchor }),
    at("2026-12-01T09:00")
  );
  assert.equal(searchDue(two, { since: at("2026-12-08T08:00"), now: at("2026-12-08T09:30"), anchor }), null);
});

test("monthly on a day of the month, every n months from the anchor's month", () => {
  const f = { rep: "month", n: 3, dom: 9, at: "12:00" },
    anchor = at("2026-12-01T10:00");
  assert.deepEqual(
    searchDue(f, { since: at("2026-12-09T11:00"), now: at("2026-12-09T12:00"), anchor }),
    at("2026-12-09T12:00")
  );
  assert.equal(searchDue(f, { since: at("2027-01-09T11:00"), now: at("2027-01-09T12:30"), anchor }), null);
  assert.deepEqual(
    searchDue(f, { since: at("2027-03-09T11:00"), now: at("2027-03-09T12:30"), anchor }),
    at("2027-03-09T12:00")
  );
});

test("hourly runs from the hour of at to 18:00, every n hours", () => {
  const f = { rep: "hour", n: 2, at: "08:30" };
  assert.deepEqual(
    searchDue(f, { since: at("2026-12-09T10:00"), now: at("2026-12-09T10:31") }),
    at("2026-12-09T10:30")
  );
  assert.equal(searchDue(f, { since: at("2026-12-09T11:00"), now: at("2026-12-09T11:59") }), null);
  assert.deepEqual(
    searchDue(f, { since: at("2026-12-09T18:00"), now: at("2026-12-09T20:59") }),
    at("2026-12-09T18:30"),
    "the screen's last hour is 18"
  );
  assert.equal(searchDue(f, { since: at("2026-12-09T18:31"), now: at("2026-12-09T23:59") }), null);
});

test("once: an ISO day or the screen's '1 December' form", () => {
  assert.deepEqual(
    searchDue(
      { rep: "once", date: "2026-12-09", at: "09:00" },
      { since: at("2026-12-09T08:00"), now: at("2026-12-09T09:05") }
    ),
    at("2026-12-09T09:00")
  );
  assert.deepEqual(
    searchDue(
      { rep: "once", date: "9 December", at: "09:00" },
      { since: at("2026-12-09T08:00"), now: at("2026-12-09T09:05") }
    ),
    at("2026-12-09T09:00")
  );
  assert.equal(
    searchDue(
      { rep: "once", date: "9 December", at: "09:00" },
      { since: at("2026-12-09T09:00"), now: at("2026-12-10T09:05") }
    ),
    null
  );
});

test("a schedule the job cannot read is never due", () => {
  for (const f of [
    null,
    {},
    { rep: "day", n: 1 },
    { rep: "year", n: 1, at: "09:00" },
    { rep: "week", n: 1, days: [], at: "09:00" }
  ])
    assert.equal(searchDue(f, { since: at("2026-12-01T00:00"), now: at("2026-12-09T23:00") }), null, JSON.stringify(f));
});

const seq = {
  id: "s1",
  state: "active",
  steps: [
    { ch: "out", d: 0, b: "a" },
    { ch: "out", d: 4, b: "b" },
    { ch: "msg", d: 3, b: "c", cond: "Once the invitation is accepted" }
  ]
};

test("a step is due its d days after the day of the step before, from 09:00", () => {
  const run = { steps: { 0: { ch: "out", at: "15:42", on: at("2026-12-05T15:42").toISOString(), dry: true } } };
  assert.equal(stepDue(seq, run, at("2026-12-09T08:59")), null);
  assert.equal(stepDue(seq, run, at("2026-12-09T09:00")), 1);
  assert.equal(stepDue(seq, run, at("2026-12-08T16:00")), null);
});

test("a person with no step recorded is due step 1 now; stopped, every step done or a condition not met: nothing", () => {
  assert.equal(stepDue(seq, undefined, at("2026-12-09T10:00")), 0);
  assert.equal(stepDue(seq, { steps: {} }, at("2026-12-09T10:00")), 0);
  assert.equal(stepDue(seq, { steps: {}, stopped: true }, at("2026-12-09T10:00")), null);
  const two = {
    steps: { 0: { on: at("2026-11-01T10:00").toISOString() }, 1: { on: at("2026-11-05T10:00").toISOString() } }
  };
  assert.equal(stepDue(seq, two, at("2026-12-09T10:00")), null, "step 3 waits for an accepted invitation");
  assert.equal(
    awaitsAcceptance(seq, two, at("2026-12-09T10:00")),
    2,
    "its day has come: the job asks whether it was accepted"
  );
  assert.equal(awaitsAcceptance(seq, two, at("2026-11-07T10:00")), null, "not before its day");
  assert.equal(stepDue(seq, { ...two, accepted: true }, at("2026-12-09T10:00")), 2, "accepted: it is due");
  assert.equal(stepDue({ ...seq, steps: seq.steps.slice(0, 2) }, two, at("2026-12-09T10:00")), null, "every step done");
});
