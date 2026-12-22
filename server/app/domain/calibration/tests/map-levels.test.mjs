import { test } from "node:test";
import assert from "node:assert/strict";
import { LEVELS, FACTORS } from "../../../../../src/contracts/index.mjs";
import { mapLevels, levelForWeight, fitWeights } from "../index.mjs";
import { generatedPeople, answersFrom, allPairs } from "./helpers.mjs";

/** @param {number[]} weights @returns {import("../fit-weights.mjs").Fitted} */
const fitted = weights => ({
  status: "fitted",
  weights,
  informedFactors: [...FACTORS],
  agreement: 0,
  usableAnswers: 10,
  unsureAnswers: 0,
  unknownPersonAnswers: 0
});
/** @param {import("../map-levels.mjs").Level["factor"]} factor @param {import("../map-levels.mjs").Level["importance"]} importance @param {number} weight @param {import("../map-levels.mjs").Level["setBy"]} setBy @returns {import("../map-levels.mjs").Level} */
const row = (factor, importance, weight, setBy) => ({ factor, importance, weight, setBy });

/** @param {import("../map-levels.mjs").Level[]} levels @param {import("../map-levels.mjs").Level["factor"]} factor */
const levelOf = (levels, factor) => {
  const found = levels.find(l => l.factor === factor);
  assert.ok(found);
  return found;
};

test("CAL-17 each factor maps to one of the four levels, at the stated thresholds", () => {
  // largest 8: scaled 1, 0.75, 0.4, 0.39875, 0.1, 0.09875, 0, 0.75
  const result = mapLevels({ fit: fitted([8, 6, 3.2, 3.19, 0.8, 0.79, 0, 6]), currentLevels: [] });
  assert.equal(result.status, "fitted");
  assert.equal(result.levels.length, 8);
  assert.deepEqual(
    result.levels.map(l => l.factor),
    [...FACTORS]
  );
  for (const l of result.levels) assert.ok(LEVELS.includes(l.importance), l.importance);
  assert.deepEqual(
    result.levels.map(l => l.importance),
    ["Critical", "Critical", "Important", "Minor", "Minor", "Ignored", "Ignored", "Critical"]
  );
  assert.equal(result.levels[0].weight, 1);
  for (const l of result.levels) assert.equal(l.setBy, "model");
  assert.equal(levelForWeight(0.75), "Critical");
  assert.equal(levelForWeight(0.7499), "Important");
  assert.equal(levelForWeight(0.4), "Important");
  assert.equal(levelForWeight(0.1), "Minor");
  assert.equal(levelForWeight(0.0999), "Ignored");
});

test("CAL-18 a level the member set by hand is never changed by a fit", () => {
  const current = [row("studies", "Minor", 0.2, "member"), row("experience", "Ignored", 0, "model")];
  const result = mapLevels({ fit: fitted([1, 9, 1, 1, 1, 1, 1, 1]), currentLevels: current });
  const studies = result.levels.find(l => l.factor === "studies");
  assert.deepEqual(studies, current[0]);
  const experience = levelOf(result.levels, "experience");
  assert.equal(experience.importance, "Minor");
  assert.equal(experience.setBy, "model");
  assert.ok(result.changedFactors.includes("experience"));
  assert.ok(!result.changedFactors.includes("studies"));
});

test("CAL-19 no fit or no signal: the levels stay as they are", () => {
  const current = FACTORS.map(f => row(f, "Important", 0.5, "model"));
  const none = mapLevels({
    fit: {
      status: "not-enough-answers",
      weights: null,
      informedFactors: [],
      agreement: null,
      usableAnswers: 0,
      unsureAnswers: 0,
      unknownPersonAnswers: 0
    },
    currentLevels: current
  });
  assert.equal(none.status, "not-enough-answers");
  assert.deepEqual(none.levels, current);
  const zero = mapLevels({ fit: fitted([0, 0, 0, 0, 0, 0, 0, 0]), currentLevels: current });
  assert.equal(zero.status, "no-signal");
  assert.deepEqual(zero.levels, current);
});

test("CAL-20 fit then map, from answers of a member with known weights: the top factor is Critical, the bottom one not", () => {
  const people = generatedPeople(40, 13, 0);
  const known = [5, 1, 3, 8, 2, 6, 4, 7];
  const fit = fitWeights({ people, answers: answersFrom(allPairs(people), people, known) });
  const { levels } = mapLevels({ fit, currentLevels: [] });
  assert.equal(levelOf(levels, "location").importance, "Critical");
  assert.notEqual(levelOf(levels, "studies").importance, "Critical");
  assert.ok(levels.every(l => l.weight >= 0 && l.weight <= 1));
});

test("CAL-21 a factor no usable answer separates keeps its current row, and is never listed as changed", () => {
  const current = [row("location", "Critical", 1, "model"), row("studies", "Minor", 0.2, "model")];
  const fit = { ...fitted([2, 0, 3, 0, 1, 1, 1, 4]), informedFactors: FACTORS.filter(f => f !== "location") };
  const result = mapLevels({ fit, currentLevels: current });
  assert.deepEqual(
    result.levels.find(l => l.factor === "location"),
    current[0]
  );
  assert.ok(!result.changedFactors.includes("location"));
  assert.equal(levelOf(result.levels, "studies").importance, "Ignored");
});

test("CAL-22 an uninformed factor with no current row is left out of the levels", () => {
  const fit = {
    ...fitted([2, 0, 3, 0, 1, 1, 1, 4]),
    informedFactors: FACTORS.filter(f => f !== "location" && f !== "sector")
  };
  const result = mapLevels({ fit, currentLevels: [] });
  assert.deepEqual(
    result.levels.map(l => l.factor),
    FACTORS.filter(f => f !== "location" && f !== "sector")
  );
  assert.ok(!result.changedFactors.includes("location"));
  assert.ok(!result.changedFactors.includes("sector"));
});
