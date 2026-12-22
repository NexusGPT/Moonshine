/* The sequences job in the settings' sending_hours: the window, the weekday, the daily limits and the time of a record are
   read on the clock of their time zone. Invented data only, no database.
   Run: node --test server/app/schedule/tests/sending-hours.test.mjs */
import { test } from "node:test";
import assert from "node:assert/strict";
import { dueSteps, runSequences, usedOn } from "../sequences.mjs";
import { applyMove } from "../sequence-campaigns.mjs";
import { inHours } from "../when.mjs";

const IN = (/** @type {string} */ time_zone, start = "09:00", end = "17:00") => ({ start, end, time_zone });
/** @returns {Pick<import("../stored-docs.ts").PersonRun, "steps">} */
const record = () => ({ steps: {} });

test("the window is open from start to end on the zone's clock, across a change to summer time", () => {
  const open = (/** @type {string} */ t, /** @type {string} */ zone) => inHours(new Date(t), IN(zone));
  assert.deepEqual(
    ["07:59", "08:00", "16:00", "16:01"].map(t => open(`2026-12-09T${t}:00Z`, "Europe/Brussels")),
    [false, true, true, false]
  );
  /* New York goes to summer time on 8 March 2026: 09:00 is 14:00 UTC the Friday before, 13:00 UTC the Monday after */
  assert.equal(open("2026-03-06T13:30:00Z", "America/New_York"), false);
  assert.equal(open("2026-03-09T13:30:00Z", "America/New_York"), true);
  assert.equal(open("2026-12-08T23:30:00Z", "Asia/Tokyo"), false, "08:30 on the 9th");
  assert.equal(open("2026-12-09T00:30:00Z", "Asia/Tokyo"), true, "09:30 on the 9th");
});

test("a step whose day comes after the window has closed waits for the next day's window", async () => {
  const MORNING = IN("Europe/Brussels", "09:00", "11:00"),
    db = { query: async () => ({ rows: [], rowCount: 0 }) },
    messaging = {
      send: async () => {
        throw new Error("nothing is sent");
      }
    },
    at = (/** @type {string} */ t) => runSequences({ db, messaging, now: new Date(t), hours: MORNING });
  assert.equal(
    (await at("2026-12-09T11:03:00Z")).note,
    "outside the send window (09:00 to 11:00, Brussels time): nothing sent"
  );
  assert.equal((await at("2026-12-10T08:00:00Z")).note, "0 steps due", "the next morning the job looks again");
  const D = {
    list: [{ id: "s1", state: "active", steps: [{ d: 0 }, { d: 4 }] }],
    enrolled: { s1: ["p1"] },
    runs: { s1: { p1: { steps: { 0: { on: "2026-12-05T09:00:00Z", dry: true } } } } }
  };
  assert.equal(dueSteps(D, new Date("2026-12-10T08:00:00Z"), false, MORNING).length, 1, "and the step is still due");
});

test("Weekdays only follows the zone's weekday, behind UTC and ahead of it", () => {
  const D = { list: [{ id: "s1", state: "active", steps: [{ d: 0 }] }], enrolled: { s1: ["p1"] } },
    due = (/** @type {string} */ t, /** @type {string} */ zone) => dueSteps(D, new Date(t), false, IN(zone)).length;
  assert.equal(due("2026-12-12T01:30:00Z", "America/New_York"), 1, "Saturday in UTC, still Friday there");
  assert.equal(due("2026-12-14T01:30:00Z", "America/New_York"), 0, "Monday in UTC, still Sunday there");
  assert.equal(due("2026-12-11T22:00:00Z", "Pacific/Auckland"), 0, "Friday in UTC, already Saturday there");
  assert.equal(due("2026-12-13T22:00:00Z", "Pacific/Auckland"), 1, "Sunday in UTC, already Monday there");
});

test("a daily limit counts the sends of the zone's day", () => {
  const D = { runs: { s1: { p1: { steps: { 0: { ch: "out", on: "2026-12-09T20:00:00Z", dry: false } } } } } },
    mail = (/** @type {string} */ zone) => usedOn(D, new Date("2026-12-10T01:00:00Z"), zone).mail;
  assert.equal(mail("America/New_York"), 1, "still the 9th there");
  assert.equal(mail("Europe/Brussels"), 0, "the 10th there");
  assert.equal(mail("Asia/Tokyo"), 1, "05:00 and 10:00 on the 10th there");
});

test("a campaign's step keeps its time on the zone's clock", () => {
  const r = record();
  applyMove({ steps: [{ ch: "inv" }] }, r, "America/New_York", {
    at: "2026-12-09T14:30:00.000Z",
    done: 1,
    state: "going",
    reason: null
  });
  assert.equal(r.steps[0].at, "09:30");
});

test("a step a campaign's people list shows done, before its event came, keeps a guessed time that the event's own send time then replaces", () => {
  const s = { steps: [{ ch: "inv" }, { ch: "msg" }] },
    r = record();
  applyMove(s, r, "Europe/Brussels", {
    at: "2026-12-20T08:00:00.000Z",
    done: 1,
    state: "going",
    reason: null,
    guessed: true
  });
  assert.equal(r.steps[0].on, "2026-12-20T08:00:00.000Z");
  applyMove(s, r, "Europe/Brussels", { at: "2026-12-20T10:15:00.000Z", done: 1, state: "going", reason: null });
  assert.deepEqual(
    [r.steps[0].on, r.steps[0].guessed],
    ["2026-12-20T10:15:00.000Z", undefined],
    "the send's own time, no longer a guess"
  );
  applyMove(s, r, "Europe/Brussels", {
    at: "2026-12-21T08:00:00.000Z",
    done: 1,
    state: "going",
    reason: null,
    guessed: true
  });
  assert.equal(r.steps[0].on, "2026-12-20T10:15:00.000Z", "a guess never replaces a known time");
});
