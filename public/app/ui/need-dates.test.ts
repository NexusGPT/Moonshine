import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import { searchDue } from "../../../server/app/schedule/when.ts";
import {
  closesIn,
  closingSaid,
  dayNth,
  daysLeft,
  dueOf,
  lastRunAt,
  nextDay,
  storedRun,
  timeWords
} from "./need-dates.ts";
import { nextDates } from "./searches/schedule.ts";
import type { Search } from "../../../src/screen-types.ts";
import type { Sched } from "../../../src/screen-types-search.ts";
import type { Schedule } from "../../../server/app/schedule/stored-docs.ts";

const NOW = new Date(2026, 11, 23, 15, 0);

test("the days left are counted from today, not from a fixed day", () => {
  assert.equal(daysLeft("2 January", NOW), 10);
  assert.equal(daysLeft("23 December", NOW), 0);
  assert.equal(daysLeft("20 December", NOW), -3);
  assert.equal(daysLeft("2 January", new Date(2027, 0, 3)), -1);
  assert.equal(daysLeft("20 December", new Date(2027, 11, 18)), 2);
});

test("a written year and an ISO day are read as written", () => {
  assert.equal(daysLeft("23 December 2027", NOW), 365);
  assert.equal(daysLeft("2026-12-25", NOW), 2);
  assert.equal(daysLeft("soon", NOW), null);
  assert.equal(daysLeft("", NOW), null);
});

test("the header of an open need says how late it is", () => {
  assert.equal(closingSaid("2026-12-11", true, NOW), "was due 11 December 2026, 12 days late");
  assert.equal(closingSaid("2026-12-23", true, NOW), "closes 23 December 2026");
  assert.equal(closingSaid("2026-12-11", false, NOW), "closes 11 December 2026", "a closed need is not late");
  assert.equal(closingSaid("spring", true, NOW), "closes spring");
});

test("a day that has passed says so", () => {
  assert.equal(closesIn(10), "Closes in 10 days");
  assert.equal(closesIn(1), "Closes in 1 day");
  assert.equal(closesIn(0), "Closes today");
  assert.equal(closesIn(-3), "3 days late");
});

test("the last run of a need is the latest time its searches stored", () => {
  const s = (last: string, at?: string): Search => ({
    name: "",
    src: "",
    ic: "",
    sched: "",
    found: 0,
    fresh: 0,
    state: "",
    last,
    run: at ? { at } : null
  });
  assert.equal(lastRunAt([s("Today 07:00")], []), null);
  assert.equal(
    lastRunAt([s("", "2026-12-21T07:00:00.000Z"), s("2026-12-20T07:00:00.000Z")], []),
    "2026-12-21T07:00:00.000Z"
  );
  assert.equal(lastRunAt([s("")], ["2026-12-22T07:00:00.000Z", null]), "2026-12-22T07:00:00.000Z");
});

test("a stored time is said as the day it is read, never Today for ever", () => {
  const at = new Date(2026, 11, 23, 14, 5).toISOString();
  assert.equal(timeWords(at, new Date(2026, 11, 23, 18)), "Today 14:05");
  assert.equal(timeWords(at, new Date(2026, 11, 24, 1)), "Yesterday 14:05");
  assert.equal(timeWords(at, new Date(2026, 11, 30)), "23 December 14:05");
  assert.equal(
    timeWords("2026-12-23 07:00", new Date(2026, 11, 30)),
    "23 December 07:00",
    "as the job wrote it before"
  );
  assert.equal(timeWords("2026-12-28", new Date(2026, 11, 28)), "28 December");
  assert.equal(timeWords("Not run yet"), "Not run yet");
});

test("an older page stored Today and a time: the run's own time, else Earlier", () => {
  const at = "2026-12-20T09:00:00.000Z";
  assert.equal(storedRun({ last: "Today 14:05", run: { at } }), at);
  assert.equal(storedRun({ last: "Today 14:05" }), "Earlier");
  assert.equal(storedRun({ last: at }), at);
  assert.equal(storedRun({}), "");
});

test("the day a search run once is set to is a day the searches job runs it on", () => {
  const now = new Date(2026, 11, 25, 9); /* a Friday */
  assert.deepEqual([nextDay(1, now), nextDay(5, now)], [new Date(2026, 11, 28), new Date(2027, 0, 1)]);
  const f = { rep: "once" as const, date: nextDay(1, now).toLocaleDateString("en-CA"), at: "07:00" };
  assert.deepEqual(
    searchDue(f, { since: now, now: new Date("2026-12-28T12:00Z"), zone: "Europe/Brussels" }),
    new Date("2026-12-28T06:00Z")
  );
});

test("a day of the month in words", () => {
  assert.deepEqual(
    [1, 2, 3, 4, 11, 12, 13, 21, 22, 23, 31].map(dayNth).join(" "),
    "1st 2nd 3rd 4th 11th 12th 13th 21st 22nd 23rd 31st"
  );
});

test("no screen takes a fixed day for today", () => {
  const dir = path.dirname(fileURLToPath(import.meta.url));
  for (const f of fs.readdirSync(dir).filter(f => /(?<!\.test)\.ts$/.test(f)))
    assert.doesNotMatch(fs.readFileSync(path.join(dir, f), "utf8"), /new Date\(20\d\d,/, f);
});

test("the runs the screens list are the runs the server makes", () => {
  const made = new Date("2027-03-12T09:20Z") /* the clocks change on the 14th in New York, on the 28th in Brussels */,
    all: (Sched & Schedule)[] = [
      { rep: "week", n: 1, at: "07:00", days: [0, 1, 2, 3, 4] },
      { rep: "week", n: 2, at: "12:00", days: [2, 6] },
      { rep: "day", n: 1, at: "18:00" },
      { rep: "day", n: 3, at: "07:00", only: [0, 2, 4] },
      { rep: "hour", n: 4, at: "07:00", only: [0, 1, 2, 3, 4] },
      { rep: "month", n: 1, at: "07:00", dom: 23 },
      { rep: "week", n: 1, at: "07:00", days: [0], first: "2027-03-13T07:00" },
      { rep: "hour", n: 5, at: "07:00", first: "2027-03-13T07:00" }
    ];
  for (const zone of ["Europe/Brussels", "America/New_York", "Asia/Tokyo"])
    for (const f of all) {
      const ran: Date[] = [];
      for (let t = +made, since = made; ran.length < 6; t += 30 * 6e4) {
        const due = searchDue(f, { since, now: new Date(t), anchor: made, zone });
        if (!due) continue;
        since = due;
        ran.push(due);
      }
      assert.deepEqual(nextDates(f, 6, made, zone, made).map(String), ran.map(String), `${zone} ${JSON.stringify(f)}`);
    }
});

test("a reminder is worded by the day it is read: tomorrow, then today, then the day it has waited since", () => {
  const one = { t: "Follow up", s: "", due: "Tomorrow", on: "2026-12-24", tone: "mute", ic: "bell", go: "o01-need" },
    said = (day: number) => dueOf(one, new Date(2026, 11, day, 9)).said;
  assert.deepEqual([23, 24, 26].map(said), ["Tomorrow", "Today", "Since 24 December"]);
  assert.equal(dueOf({ ...one, on: undefined }, NOW).said, "Reminder", "one added before its day was kept");
  assert.equal(dueOf({ ...one, on: undefined, ic: "reply", due: "Blocked" }, NOW).said, "Blocked");
});
