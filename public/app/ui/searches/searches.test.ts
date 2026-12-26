/* The searches of a need: how a schedule is written and read back, and what a change of the criteria keeps.
   Run: node --test public/app/ui/searches/searches.test.ts */
import { test } from "node:test";
import assert from "node:assert/strict";
import { shared } from "../shared.ts";
import { start } from "../words.ts";
import { editCrit } from "./edit.ts";
import { nextOfNeed, nextRuns, readSched, schedText, withRep } from "./schedule.ts";

start(); /* the sending hours, whose zone the runs are read in */
/* the few parts of a page's object that a test needs */
const part = v => v;
test("a schedule reads back from its own words", () => {
  for (const f of [
    { rep: "week", n: 1, days: [0, 1, 2, 3, 4], at: "07:00" },
    { rep: "week", n: 2, days: [0, 3], at: "07:00" },
    { rep: "day", n: 3, at: "08:00" },
    { rep: "month", n: 3, dom: 1, at: "12:00" }
  ])
    assert.deepEqual(readSched(schedText(f)), f, schedText(f));
  assert.equal(readSched("soon"), null, "words that name no time to run at");
});

test("another way to repeat brings what it needs, and drops the days that window does not show", () => {
  const f = withRep({ rep: "day", n: 1, at: "07:00", only: [1] }, { rep: "week" });
  assert.deepEqual([f.days, "only" in f], [[0], false]);
});

test("a paused, an archived and an unfinished search have no next run", () => {
  const f = part({ rep: "day", n: 1, at: "07:00" });
  assert.equal(
    nextOfNeed([part({ f, paused: true }), part({ f, archived: true }), part({ f, draft: true })], null),
    "None"
  );
  assert.notEqual(nextOfNeed([part({ f })], null), "None");
});

test("the next run is said in the hour that was chosen, whatever the clock of the browser", () => {
  const f = { rep: "day", n: 1, at: "07:00" };
  for (const zone of ["Asia/Tokyo", "America/New_York"]) {
    process.env.TZ = zone;
    assert.ok(
      nextRuns(f, 0).every(t => t.endsWith("07:00")),
      zone
    );
  }
});

test("a change of the criteria is kept with the search once, and nothing runs by itself", () => {
  let asked = 0,
    drawn = 0;
  Object.defineProperty(globalThis, "fetch", { value: () => asked++, configurable: true });
  const X = part({ groups: [{ id: "titles", l: "Job titles", ic: "briefcase" }], searches: [{}], save() {} }),
    S = part({ at: 0, crit: [] }),
    K = part({ redraw: () => drawn++ });
  Object.assign(shared, { O01: () => X });
  editCrit(K, X, S, { add: ["titles", ["Planner", "planner"]] });
  assert.deepEqual(S.crit[0].inc, ["Planner"]);
  assert.deepEqual(X.searches[0].fields.titles.inc, ["Planner"]);
  editCrit(K, X, S, { del: ["titles", "Planner"] });
  assert.deepEqual(S.crit, [], "a field with nothing left goes");
  assert.deepEqual([asked, drawn], [0, 2]);
});
