/* When the search of a new need stops, for a signed-in person. Run: node --test public/app/ui/newneed/schedule.test.ts */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { stripTypeScriptTypes } from "node:module";
import { test } from "node:test";
import vm from "node:vm";
import { dayAhead, dayWords } from "../need-dates.ts";
import { APPSENDING, plural, start } from "../words.ts";
import { nextDates, onClock } from "../searches/schedule.ts";

start();
type Page = {
  schedule(): { until?: string };
  scheduleSaid(): string;
  runs(): Date[];
  untilClosing(): { until: string; closes: string };
};
test("a search stops at the closing date only when there is one; choosing it with none starts from a month ahead", () => {
  const S = {
      first: "now",
      rep: true,
      n: 1,
      unit: "day",
      days: new Set([1, 2, 3, 4, 5]),
      time: "07:00",
      until: "close",
      closes: ""
    },
    /* the file reads the page's own mode and draft: here it gets a signed-in person's */
    code = stripTypeScriptTypes(readFileSync(new URL("./schedule.ts", import.meta.url), "utf8"))
      .replace(/^import .*\n/gm, "")
      .replace(/^export /gm, ""),
    page: Page = vm.runInNewContext(`${code}\n({ schedule, scheduleSaid, runs, untilClosing })`, {
      S,
      real: () => true,
      dayAhead,
      dayWords,
      nextDates,
      onClock,
      APPSENDING,
      plural
    });
  assert.equal(page.schedule().until, undefined);
  assert.match(page.scheduleSaid(), /07:00$/, "no end is said when there is none");
  Object.assign(S, page.untilClosing());
  assert.equal(S.closes, dayAhead(30, 0, 0, onClock()).toLocaleDateString("en-CA"));
  assert.equal(page.schedule().until, "close");
  assert.ok(page.scheduleSaid().endsWith(`until ${dayWords(dayAhead(30, 0, 0, onClock()))}`));
  assert.ok(page.runs().every(d => d < dayAhead(31, 0, 0, onClock())));
});
