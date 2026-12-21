// Invented values only.
import { test } from "node:test";
import assert from "node:assert/strict";
import { positionsOf } from "../map-person.mjs";

const edges = r => {
  const [p] = positionsOf({ references: [{ title: "t", ...r }] });
  return [p.from, p.to];
};

test("positionsOf dates: the ISO day, else YYYY-MM for a month 1 to 12, else YYYY, else null", () => {
  assert.deepEqual(edges({ startDate: "2021-02-03T00:00:00+0100", endDate: "2022-01-31" }), [
    "2021-02-03",
    "2022-01-31"
  ]);
  assert.deepEqual(edges({ startDate: "", startYear: "2018", startMonth: "3", endYear: 2019, endMonth: 12 }), [
    "2018-03",
    "2019-12"
  ]);
  assert.deepEqual(edges({ startYear: "2018", startMonth: "03", endYear: "2019", endMonth: "1" }), [
    "2018-03",
    "2019-01"
  ]);
  assert.deepEqual(
    edges({ startYear: "2016", startMonth: "0", endYear: "2017", endMonth: "13" }),
    ["2016", "2017"],
    "a month outside 1 to 12 keeps the year"
  );
  assert.deepEqual(edges({ startYear: "2016", startMonth: "", endYear: " 2017 ", endMonth: null }), ["2016", "2017"]);
  assert.deepEqual(edges({ startYear: "2016", startMonth: "3.5", endYear: "2017", endMonth: "x" }), ["2016", "2017"]);
  assert.deepEqual(edges({ startMonth: "5", endMonth: 6 }), [null, null], "a month with no year is null");
  assert.deepEqual(edges({ startYear: "19", startMonth: "5", endYear: "", endMonth: "6" }), [null, null]);
  assert.deepEqual(edges({ startYear: {}, endYear: ["2019"] }), [null, null]);
  assert.deepEqual(edges({}), [null, null]);
});

test("positionsOf order: newest start first, a job with no start last; the same start: the ongoing one first", () => {
  const got = positionsOf({
    references: [
      { title: "none" },
      { title: "y2012", startYear: "2012" },
      { title: "m2018", startYear: "2018", startMonth: "3" },
      { title: "d2021", startDate: "2021-02-03" },
      { title: "y2018", startYear: "2018" },
      { title: "m2018-ended", startYear: "2018", startMonth: "3", endYear: "2019" }
    ]
  }).map(p => p.title);
  assert.deepEqual(got, ["d2021", "m2018", "m2018-ended", "y2018", "y2012", "none"]);
  assert.deepEqual(positionsOf({}), []);
  assert.deepEqual(positionsOf({ references: "x" }), []);
});
