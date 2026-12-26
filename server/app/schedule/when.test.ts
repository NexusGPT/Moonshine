/* When a scheduled search and a sequence step are due (server/app/schedule/when.ts). Pure: no database, no clock.
   Run: node --test server/app/schedule/when.test.ts */

import { test } from "node:test";
import assert from "node:assert/strict";
import { closingPassed, searchDue, stepDue, awaitsAcceptance, zonePlace } from "./when.ts";

import type { Schedule } from "./stored-docs.ts";
const ZONE = "Europe/Brussels";
const at = (s: string) => new Date(`${s}+01:00`); /* Brussels in winter, whatever the clock of this machine */

test("a daily search at 12:00 is due once the tick passes 12:00, not before, not twice", () => {
  const f: Schedule = { rep: "day", n: 1, at: "12:00" };
  assert.equal(searchDue(f, { zone: ZONE, since: at("2026-12-09T11:50"), now: at("2026-12-09T11:55") }), null);
  assert.deepEqual(
    searchDue(f, { zone: ZONE, since: at("2026-12-09T11:55"), now: at("2026-12-09T12:00") }),
    at("2026-12-09T12:00")
  );
  assert.equal(searchDue(f, { zone: ZONE, since: at("2026-12-09T12:00"), now: at("2026-12-09T12:05") }), null);
});

test("a schedule runs at its hour in the zone, before and after the clocks change", () => {
  const f: Schedule = { rep: "day", n: 1, at: "07:00" };
  const ran = (zone: string, day: string) =>
    searchDue(f, { zone, since: new Date(`${day}T00:00Z`), now: new Date(`${day}T23:59Z`) })?.toISOString();
  assert.equal(ran("Europe/Brussels", "2027-03-27"), "2027-03-27T06:00:00.000Z");
  assert.equal(ran("Europe/Brussels", "2027-03-28"), "2027-03-28T05:00:00.000Z", "the day summer time starts");
  assert.equal(ran("America/New_York", "2027-03-28"), "2027-03-28T11:00:00.000Z");
  assert.equal(ran("America/New_York", "2026-11-01"), "2026-11-01T12:00:00.000Z", "the day summer time ends");
  const night = { ...f, at: "02:30" };
  for (const [zone, since, gone] of [
    ["Europe/Brussels", "2027-03-28T00:00Z", "2027-03-28T01:30:00.000Z"],
    ["America/New_York", "2027-03-14T05:00Z", "2027-03-14T07:30:00.000Z"]
  ])
    assert.equal(
      searchDue(night, { zone, since: new Date(since), now: new Date("2027-03-28T04:00Z") })
        ? searchDue(night, { zone, since: new Date(since), now: new Date(gone) })?.toISOString()
        : null,
      gone,
      "an hour the change leaves out is the one after it"
    );
  const monday: Schedule = { rep: "week", n: 1, days: [0], at: "07:00" };
  assert.equal(
    searchDue(monday, {
      zone: "Asia/Tokyo",
      since: new Date("2026-12-13T00:00Z"),
      now: new Date("2026-12-13T22:00Z")
    })?.toISOString(),
    "2026-12-13T22:00:00.000Z",
    "Monday 07:00 in Tokyo is still Sunday elsewhere"
  );
  assert.equal(
    searchDue(
      { rep: "day", n: 1, at: "07:00", first: "2026-12-24T07:00" },
      { zone: "Asia/Tokyo", since: new Date("2026-12-23T00:00Z"), now: new Date("2026-12-23T22:00Z") }
    )?.toISOString(),
    "2026-12-23T22:00:00.000Z",
    "the first run too"
  );
});

test("every 3 days counts from the anchor's day", () => {
  const f: Schedule = { rep: "day", n: 3, at: "07:00" },
    anchor = at("2026-12-01T10:00");
  assert.equal(searchDue(f, { zone: ZONE, since: at("2026-12-03T00:00"), now: at("2026-12-03T08:00"), anchor }), null);
  assert.deepEqual(
    searchDue(f, { zone: ZONE, since: at("2026-12-04T00:00"), now: at("2026-12-04T08:00"), anchor }),
    at("2026-12-04T07:00")
  );
});

test("weekly: only the chosen days (0 is Monday), every n weeks from the anchor's week", () => {
  const f: Schedule = { rep: "week", n: 1, days: [5], at: "12:00" }; /* Saturday */
  assert.equal(
    searchDue(f, { zone: ZONE, since: at("2026-12-11T00:00"), now: at("2026-12-11T13:00") }),
    null
  ); /* a Friday */
  assert.deepEqual(
    searchDue(f, { zone: ZONE, since: at("2026-12-12T11:00"), now: at("2026-12-12T12:01") }),
    at("2026-12-12T12:00")
  );
  const two: Schedule = { rep: "week", n: 2, days: [1], at: "09:00" },
    anchor = at("2026-11-30T10:00"); /* the anchor's week starts Monday 30 November */
  assert.deepEqual(
    searchDue(two, { zone: ZONE, since: at("2026-12-01T08:00"), now: at("2026-12-01T09:30"), anchor }),
    at("2026-12-01T09:00")
  );
  assert.equal(
    searchDue(two, { zone: ZONE, since: at("2026-12-08T08:00"), now: at("2026-12-08T09:30"), anchor }),
    null
  );
});

test("monthly on a day of the month, every n months from the anchor's month", () => {
  const f: Schedule = { rep: "month", n: 3, dom: 9, at: "12:00" },
    anchor = at("2026-12-01T10:00");
  assert.deepEqual(
    searchDue(f, { zone: ZONE, since: at("2026-12-09T11:00"), now: at("2026-12-09T12:00"), anchor }),
    at("2026-12-09T12:00")
  );
  assert.equal(searchDue(f, { zone: ZONE, since: at("2027-01-09T11:00"), now: at("2027-01-09T12:30"), anchor }), null);
  assert.deepEqual(
    searchDue(f, { zone: ZONE, since: at("2027-03-09T11:00"), now: at("2027-03-09T12:30"), anchor }),
    at("2027-03-09T12:00")
  );
});

test("hourly runs from the hour of at to 18:00, every n hours", () => {
  const f: Schedule = { rep: "hour", n: 2, at: "08:30" };
  assert.deepEqual(
    searchDue(f, { zone: ZONE, since: at("2026-12-09T10:00"), now: at("2026-12-09T10:31") }),
    at("2026-12-09T10:30")
  );
  assert.equal(searchDue(f, { zone: ZONE, since: at("2026-12-09T11:00"), now: at("2026-12-09T11:59") }), null);
  assert.deepEqual(
    searchDue(f, { zone: ZONE, since: at("2026-12-09T18:00"), now: at("2026-12-09T20:59") }),
    at("2026-12-09T18:30"),
    "the screen's last hour is 18"
  );
  assert.equal(searchDue(f, { zone: ZONE, since: at("2026-12-09T18:31"), now: at("2026-12-09T23:59") }), null);
});

test("once: an ISO day or the screen's '1 December' form", () => {
  assert.deepEqual(
    searchDue(
      { rep: "once", date: "2026-12-09", at: "09:00" },
      { zone: ZONE, since: at("2026-12-09T08:00"), now: at("2026-12-09T09:05") }
    ),
    at("2026-12-09T09:00")
  );
  assert.deepEqual(
    searchDue(
      { rep: "once", date: "9 December", at: "09:00" },
      { zone: ZONE, since: at("2026-12-09T08:00"), now: at("2026-12-09T09:05") }
    ),
    at("2026-12-09T09:00")
  );
  assert.equal(
    searchDue(
      { rep: "once", date: "9 December", at: "09:00" },
      { zone: ZONE, since: at("2026-12-09T09:00"), now: at("2026-12-10T09:05") }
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
    assert.equal(
      searchDue(JSON.parse(JSON.stringify(f)), {
        zone: ZONE,
        since: at("2026-12-01T00:00"),
        now: at("2026-12-09T23:00")
      }),
      null,
      JSON.stringify(f)
    ); /* as the stored document gives it */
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

const HOURS = { start: "09:00", end: "17:00", time_zone: "Europe/Brussels" };
const bxl = (s: string) => new Date(`${s}+01:00`); /* Brussels in winter */

test("a step is due its d days after the day of the step before, from 09:00", () => {
  const run = { steps: { 0: { ch: "out", at: "15:42", on: bxl("2026-12-05T15:42").toISOString(), dry: true } } };
  assert.equal(stepDue(seq, run, bxl("2026-12-09T08:59"), HOURS), null);
  assert.equal(stepDue(seq, run, bxl("2026-12-09T09:00"), HOURS), 1);
  assert.equal(stepDue(seq, run, bxl("2026-12-08T16:00"), HOURS), null);
});

test("a person with no step recorded is due step 1 now; stopped, every step done or a condition not met: nothing", () => {
  assert.equal(stepDue(seq, undefined, bxl("2026-12-09T10:00"), HOURS), 0);
  assert.equal(stepDue(seq, { steps: {} }, bxl("2026-12-09T10:00"), HOURS), 0);
  assert.equal(stepDue(seq, { steps: {}, stopped: true }, bxl("2026-12-09T10:00"), HOURS), null);
  const two = {
    steps: { 0: { on: bxl("2026-11-01T10:00").toISOString() }, 1: { on: bxl("2026-11-05T10:00").toISOString() } }
  };
  assert.equal(stepDue(seq, two, bxl("2026-12-09T10:00"), HOURS), null, "step 3 waits for an accepted invitation");
  assert.equal(
    awaitsAcceptance(seq, two, bxl("2026-12-09T10:00"), HOURS),
    2,
    "its day has come: the job asks whether it was accepted"
  );
  assert.equal(awaitsAcceptance(seq, two, bxl("2026-11-07T10:00"), HOURS), null, "not before its day");
  assert.equal(stepDue(seq, { ...two, accepted: true }, bxl("2026-12-09T10:00"), HOURS), 2, "accepted: it is due");
  assert.equal(
    stepDue({ ...seq, steps: seq.steps.slice(0, 2) }, two, bxl("2026-12-09T10:00"), HOURS),
    null,
    "every step done"
  );
});

/* step 2 of an e-mail sequence 4 days after step 1: when it is due, on the clock of a zone */
const dueAt = (zone: string, sent: string, now: string, start = "09:00") =>
  stepDue(seq, { steps: { 0: { on: sent } } }, new Date(now), { start, end: "17:00", time_zone: zone });

test("the days are counted in the zone of the sending hours: behind UTC, the evening of the 4th there is the 5th in UTC", () => {
  const sent = "2026-12-05T04:30:00Z"; /* 4 December, 23:30 in New York; the 5th in Brussels */
  assert.equal(dueAt("America/New_York", sent, "2026-12-08T13:59:00Z"), null, "08:59 on the 8th");
  assert.equal(dueAt("America/New_York", sent, "2026-12-08T14:00:00Z"), 1, "09:00 on the 8th");
  assert.equal(dueAt("Europe/Brussels", sent, "2026-12-08T14:00:00Z"), null, "in Brussels its day is the 9th");
});

test("ahead of UTC: 15:30 UTC on the 4th is the 5th in Tokyo", () => {
  const sent = "2026-12-04T15:30:00Z";
  assert.equal(dueAt("Asia/Tokyo", sent, "2026-12-08T23:59:00Z"), null, "08:59 on the 9th");
  assert.equal(dueAt("Asia/Tokyo", sent, "2026-12-09T00:00:00Z"), 1, "09:00 on the 9th");
  assert.equal(dueAt("Asia/Tokyo", sent, "2026-12-08T22:00:00Z", "07:00"), 1, "from the start the settings name");
});

test("across a change to summer or winter time a step is still due at the start of the sending hours on the zone's clock", () => {
  /* Brussels goes to summer time on 29 March 2026 and back on 25 October 2026 */
  assert.equal(dueAt("Europe/Brussels", "2026-03-26T09:00:00Z", "2026-03-30T06:59:00Z"), null);
  assert.equal(dueAt("Europe/Brussels", "2026-03-26T09:00:00Z", "2026-03-30T07:00:00Z"), 1, "09:00 is 07:00 UTC");
  assert.equal(dueAt("Europe/Brussels", "2026-10-22T09:00:00Z", "2026-10-26T07:59:00Z"), null);
  assert.equal(dueAt("Europe/Brussels", "2026-10-22T09:00:00Z", "2026-10-26T08:00:00Z"), 1, "09:00 is 08:00 UTC");
});

test("a zone in words is its place", () => {
  assert.equal(zonePlace("Europe/Brussels"), "Brussels");
  assert.equal(zonePlace("America/Argentina/Buenos_Aires"), "Buenos Aires");
  assert.equal(zonePlace("UTC"), "UTC");
});

test("a closing day written without a year is the one near today", () => {
  const now = new Date(2026, 11, 23, 15, 0);
  assert.equal(closingPassed("2 January", now, ZONE), false);
  assert.equal(closingPassed("23 December", now, ZONE), false);
  assert.equal(closingPassed("22 December", now, ZONE), true);
  assert.equal(closingPassed("22 December 2027", now, ZONE), false);
  assert.equal(closingPassed("", now, ZONE), false);
});
