// Done-when 3: the same marks and levels always give the same order.
import { test } from "node:test";
import assert from "node:assert/strict";
import { rankNeed } from "../rank-need.mjs";
import { orderPeople, compareRows } from "../order.mjs";
import { plainPerson, factorMarks, factorLevels, mark } from "../../hard-rules/test/fixtures.mjs";

/** @type {import("../../hard-rules/must-have-contradicted.mjs").Criterion[]} */
const criteria = [
  { id: "c-a", priority: "must-have" },
  { id: "c-b", priority: "nice-to-have" }
];
const levels = factorLevels({ experience: "Critical", studies: "Minor", languages: "Important" });
// Invented people; p-c, p-d and p-e tie on score and marks, so only the id decides between them.
const people = [
  plainPerson("p-e", { factorMarks: factorMarks({ experience: 2 }) }),
  plainPerson("p-a", { factorMarks: factorMarks({ experience: 4, studies: 3 }), marks: [mark("c-a", "met")] }),
  plainPerson("p-c", { factorMarks: factorMarks({ experience: 2 }) }),
  plainPerson("p-null", { factorMarks: factorMarks({}) }),
  plainPerson("p-d", { factorMarks: factorMarks({ experience: 2 }) }),
  plainPerson("p-b", { factorMarks: factorMarks({ experience: 3, languages: 1 }), marks: [mark("c-a", "likely")] })
];
const base = {
  criteria,
  factorLevels: levels,
  clients: [],
  broughtBack: [],
  viewerMemberId: "member-me",
  now: "2026-12-03T09:00:00Z",
  timeZone: "Europe/Brussels"
};
const ids = (/** @type {import("../rank-need.mjs").PersonInput[]} */ peopleIn) =>
  rankNeed({ ...base, people: peopleIn }).ranked.map(r => r.personId);

test("T3 the same marks and levels always give the same order, whatever the input order", () => {
  const expected = ["p-a", "p-b", "p-c", "p-d", "p-e", "p-null"];
  assert.deepEqual(ids(people), expected);
  assert.deepEqual(ids(people), expected);
  assert.deepEqual(ids([...people].reverse()), expected);
  for (let seed = 1; seed <= 20; seed += 1) {
    const shuffled = [...people].sort((x, y) => ((x.id.charCodeAt(2) * seed) % 7) - ((y.id.charCodeAt(2) * seed) % 7));
    assert.deepEqual(ids(shuffled), expected, `shuffle ${seed}`);
  }
  assert.deepEqual(
    rankNeed({ ...base, people }).ranked.map(r => r.rank),
    [1, 2, 3, 4, 5, 6]
  );
});

test("T3b ties go to must-haves met, then likely, then person id; a null score is last", () => {
  const rows = [
    { personId: "z", score: null, mustHavesMet: 9, likely: 9 },
    { personId: "y", score: 50, mustHavesMet: 0, likely: 2 },
    { personId: "x", score: 50, mustHavesMet: 1, likely: 0 },
    { personId: "w", score: 50, mustHavesMet: 0, likely: 2 },
    { personId: "v", score: 50, mustHavesMet: 0, likely: 1 },
    { personId: "u", score: 0, mustHavesMet: 3, likely: 3 }
  ];
  assert.deepEqual(
    orderPeople(rows).map(r => r.personId),
    ["x", "w", "y", "v", "u", "z"]
  );
  // The comparison answers the same whichever side the null score stands on.
  const [nullRow, zeroRow] = [rows[0], rows[5]];
  assert.ok(compareRows(nullRow, zeroRow) > 0 && compareRows(zeroRow, nullRow) < 0);
});
