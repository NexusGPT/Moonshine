// Done-when 4: changing one level from Minor to Critical changes the order of a known fixture.
// Plus the score formula: 100 × Σ(weight × mark / 4) / Σ(weight), rounded.
import { test } from "node:test";
import assert from "node:assert/strict";
import { rankNeed } from "../rank-need.mjs";
import { scorePerson } from "../score.mjs";
import { plainPerson, factorMarks, factorLevels } from "../../hard-rules/test/fixtures.mjs";

// Known fixture: the lawyer is strong on studies, the engineer on experience.
const lawyer = plainPerson("p-lawyer", { factorMarks: factorMarks({ experience: 1, studies: 4 }) });
const engineer = plainPerson("p-engineer", { factorMarks: factorMarks({ experience: 4, studies: 0 }) });
const others = {
  location: "Ignored",
  languages: "Ignored",
  certifications: "Ignored",
  sector: "Ignored",
  seniority: "Ignored",
  availability: "Ignored"
};
const rank = (/** @type {string} */ studies) =>
  rankNeed({
    people: [lawyer, engineer],
    criteria: [],
    clients: [],
    broughtBack: [],
    viewerMemberId: "member-me",
    now: "2026-12-03T09:00:00Z",
    timeZone: "Europe/Brussels",
    factorLevels: factorLevels({ ...others, experience: "Important", studies })
  }).ranked.map(r => [r.personId, r.score]);

test('T4 changing "studies" from Minor to Critical changes the order of a known fixture', () => {
  // Minor: engineer (2×1 + 1×0)/3 = 67, lawyer (2×0.25 + 1×1)/3 = 50.
  assert.deepEqual(rank("Minor"), [
    ["p-engineer", 67],
    ["p-lawyer", 50]
  ]);
  // Critical: lawyer (2×0.25 + 4×1)/6 = 75, engineer (2×1 + 4×0)/6 = 33.
  assert.deepEqual(rank("Critical"), [
    ["p-lawyer", 75],
    ["p-engineer", 33]
  ]);
});

test("T4b a factor with no fact (null) is left out of both sums; no fact at all gives null", () => {
  const levels = factorLevels({ experience: "Critical", studies: "Critical" });
  assert.equal(scorePerson({ factorMarks: factorMarks({ experience: 4 }), factorLevels: levels }).value, 100);
  assert.equal(scorePerson({ factorMarks: factorMarks({}), factorLevels: levels }).value, null);
});

test("T4c an Ignored factor counts for nothing, even with a mark", () => {
  const levels = factorLevels({ experience: "Important", studies: "Ignored" });
  assert.equal(
    scorePerson({ factorMarks: factorMarks({ experience: 2, studies: 0 }), factorLevels: levels }).value,
    50
  );
  const only = factorLevels({ ...others, experience: "Ignored", studies: "Ignored" });
  assert.equal(
    scorePerson({ factorMarks: factorMarks({ experience: 2, studies: 0 }), factorLevels: only }).value,
    null
  );
});

test("T4d a calibrated weight (set by the model) replaces the default; a hand-set level uses the default", () => {
  const marks = factorMarks({ experience: 4, studies: 0 });
  // Model weights 1 and 3: 100 × (1×1 + 3×0) / 4 = 25. Defaults for Important and Important would give 50.
  const model = factorLevels({ ...others, experience: "Important", studies: "Important" }, "model", {
    experience: 1,
    studies: 3
  });
  assert.equal(scorePerson({ factorMarks: marks, factorLevels: model }).value, 25);
  const hand = factorLevels({ ...others, experience: "Important", studies: "Important" }, "member", {
    experience: 1,
    studies: 3
  });
  assert.equal(scorePerson({ factorMarks: marks, factorLevels: hand }).value, 50);
});

test("T4e no factor-level row yet: every factor counts with the same default weight", () => {
  const s = scorePerson({ factorMarks: factorMarks({ experience: 4, studies: 2, languages: 0 }), factorLevels: [] });
  assert.equal(s.value, 50);
  assert.equal(new Set(s.factors.map(f => f.weight)).size, 1);
});

test("T4f an unknown level word is refused", () => {
  assert.throws(
    () =>
      scorePerson({ factorMarks: factorMarks({ experience: 4 }), factorLevels: factorLevels({ experience: "Vital" }) }),
    /unknown level/
  );
});
