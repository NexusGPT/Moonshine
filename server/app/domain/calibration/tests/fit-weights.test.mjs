import { test } from "node:test";
import assert from "node:assert/strict";
import { fitWeights, choosePairs } from "../index.mjs";
import { generatedPeople, answersFrom, allPairs, orderOf, fixturePeople, person } from "./helpers.mjs";

const KNOWN = [
  [5, 1, 3, 8, 2, 6, 4, 7],
  [2, 8, 1, 4, 7, 3, 6, 5],
  [8, 7, 6, 5, 4, 3, 2, 1]
];
const SEEDS = [7, 11, 13, 17, 19];

test("CAL-11 a fit on answers generated from known weights returns the same order of factors", () => {
  // 40 invented people, all 780 pairs answered by the score formula with known weights.
  for (const weights of KNOWN) {
    for (const seed of SEEDS) {
      const people = generatedPeople(40, seed, 0);
      const fit = fitWeights({ people, answers: answersFrom(allPairs(people), people, weights) });
      assert.equal(fit.status, "fitted");
      assert.deepEqual(orderOf(fit.weights), orderOf(weights), `weights ${weights} seed ${seed}`);
    }
  }
});

test("CAL-12 weights are never negative, even for a factor the member holds against a person", () => {
  const people = generatedPeople(20, 7, 0);
  const signed = [5, -3, 3, 8, 2, 6, 4, 7];
  const byId = new Map(people.map(p => [p.personId, p]));
  const lin = p => p.factorMarks.reduce((s, m, i) => s + signed[i] * m.mark, 0);
  /** @type {import("../answers.mjs").Answer[]} */
  const answers = allPairs(people).flatMap((pair, k) => {
    const a = lin(byId.get(pair.personAId));
    const b = lin(byId.get(pair.personBId));
    return a === b ? [] : [{ id: `n-${k}`, ...pair, pick: a > b ? "a" : "b", at: "2026-12-03T08:00:00Z" }];
  });
  const fit = fitWeights({ people, answers });
  assert.equal(fit.status, "fitted");
  for (const w of fit.weights) assert.ok(w >= 0, `weight ${w}`);
  assert.equal(fit.weights[1], 0);
});

test("CAL-13 unsure answers are left out of the fit", () => {
  const people = fixturePeople();
  const pairs = choosePairs(people).pairs;
  const answers = answersFrom(pairs, people, KNOWN[0]);
  /** @type {import("../answers.mjs").Answer[]} */
  const older = pairs.slice(0, 3).map((p, i) => ({
    id: `u-${i}`,
    ...p,
    personAId: p.personBId,
    personBId: p.personAId,
    pick: "unsure",
    at: "2026-12-03T07:00:00Z"
  }));
  const withUnsure = answers.concat(older);
  // The unsure rows are older answers on 3 pairs; they lose to the later a/b answers on those pairs.
  /** @type {import("../answers.mjs").Answer[]} */
  const freshUnsure = [
    { id: "u-x", personAId: "test-person-04", personBId: "test-person-07", pick: "unsure", at: "2026-12-03T08:00:00Z" }
  ];
  const base = fitWeights({ people, answers });
  assert.deepEqual(fitWeights({ people, answers: withUnsure }).weights, base.weights);
  const plus = fitWeights({ people, answers: answers.concat(freshUnsure) });
  assert.deepEqual(plus.weights, base.weights);
  assert.equal(plus.unsureAnswers, 1);
  assert.equal(plus.usableAnswers, base.usableAnswers);
});

test("CAL-14 fewer than 4 usable answers: no fit, and the result says so", () => {
  const people = fixturePeople();
  const pairs = choosePairs(people).pairs;
  const three = answersFrom(pairs.slice(0, 3), people, KNOWN[0]);
  /** @type {import("../answers.mjs").Answer[]} */
  const unsure = [{ id: "u-1", ...pairs[5], pick: "unsure", at: "2026-12-03T08:00:00Z" }];
  const fit = fitWeights({ people, answers: three.concat(unsure) });
  assert.equal(fit.status, "not-enough-answers");
  assert.equal(fit.weights, null);
  assert.equal(fit.usableAnswers, 3);
  const four = fitWeights({ people, answers: answersFrom(pairs.slice(0, 4), people, KNOWN[0]) });
  assert.equal(four.status, "fitted");
});

test("CAL-15 the fit is deterministic and counts how many answers it agrees with", () => {
  const people = fixturePeople();
  const answers = answersFrom(choosePairs(people).pairs, people, KNOWN[0]);
  const one = fitWeights({ people, answers });
  const two = fitWeights({ people, answers: [...answers].reverse() });
  assert.deepEqual(one, two);
  assert.equal(one.usableAnswers, 10);
  assert.equal(one.agreement, 10);
});

test("CAL-16 a factor no usable answer separates is reported as uninformed and keeps weight 0", () => {
  const people = [0, 1, 2, 3, 4, 5].map(i =>
    person(`same-${i}`, [i % 5, (i * 2) % 5, (i * 3) % 5, 2, (i + 1) % 5, (i * 4) % 5, i % 3, null])
  );
  const fit = fitWeights({ people, answers: answersFrom(allPairs(people), people, [1, 2, 3, 4, 5, 6, 7, 8]) });
  assert.equal(fit.status, "fitted");
  assert.ok(!fit.informedFactors.includes("location"));
  assert.ok(!fit.informedFactors.includes("availability"));
  assert.equal(fit.weights[3], 0);
  assert.equal(fit.weights[7], 0);
});
