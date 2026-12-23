import assert from "node:assert/strict";
import { test } from "node:test";
import { closesIn, daysLeft, lastRunAt } from "./need-dates.ts";
import type { Search } from "../../../src/screen-types.ts";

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

test("a day that has passed says so", () => {
  assert.equal(closesIn(10), "Closes in 10 days");
  assert.equal(closesIn(1), "Closes in 1 day");
  assert.equal(closesIn(0), "Closes today");
  assert.equal(closesIn(-3), "Closed 3 days ago");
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
