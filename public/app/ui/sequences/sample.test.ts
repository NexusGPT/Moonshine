/* The sample's sequences: the record of the first one says the figures its line says. Invented data only.
   Run: node --test public/app/ui/sequences/sample.test.ts */
import assert from "node:assert/strict";
import { test } from "node:test";
import { stepCounts } from "../sequence-figures.ts";
import { sampleRuns, sampleSequences } from "./sample.ts";

const PEOPLE = Array.from({ length: 10 }, (_, i) => ({
  id: `p${i}`,
  stage: ["Kept", "replied", "Interview"][Math.max(0, i - 7)]
}));

test("the first sequence's steps add up to the messages sent and the replies of its line, all in the last 30 days, none on a weekend", () => {
  const [line] = sampleSequences("e-mail"),
    steps = [{ d: 0 }, { d: 3, cond: "accepted" }, { d: 4 }, { d: 7 }];
  for (const day of [20, 21, 22, 23, 24, 25, 26]) {
    const now = new Date(`2026-12-${day}T10:00:00Z`),
      runs = sampleRuns(PEOPLE, "replied", now),
      counts = stepCounts({ id: line.id, steps }, runs),
      total = (k: "sent" | "replied") => counts.reduce((a, c) => a + c[k], 0);
    assert.deepEqual([total("sent"), total("replied")], [line.sent, line.replied], `on 2026-12-${day}`);
    for (const r of Object.values(runs)) {
      const days = Object.values(r.steps ?? {}).map(x => String(x.on));
      assert.deepEqual(days, days.toSorted(), "each step after the one before it");
      for (const d of days) {
        assert.ok(![0, 6].includes(new Date(d).getUTCDay()), `${d} is a weekday`);
        assert.ok(now.getTime() - Date.parse(d) < 30 * 864e5 && Date.parse(d) < now.getTime());
      }
    }
    assert.deepEqual(
      PEOPLE.filter(p => runs[p.id].stopped === "replied").map(p => p.id),
      ["p0", "p8", "p9"],
      "the people whose stage says so first, then one more"
    );
  }
});
