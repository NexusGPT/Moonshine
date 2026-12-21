// Fit the factor levels of one need from its answers. Pure: the calibration domain, used as built.
import { fitWeights, mapLevels, levelForWeight, latestAnswers } from "../../domain/calibration/index.mjs";
import { FACTORS } from "../../../../src/contracts/index.mjs";

/** The people as the calibration domain reads them. */
export const domainPeople = (/** @type {import('./read-need-data.mjs').PersonRow[]} */ people) =>
  people.map(p => ({ personId: p.person.id, factorMarks: p.factorMarks }));

/**
 * In: the need's people, answers and current factor-level rows.
 * Computation: fitWeights on every answer of the need, then mapLevels with the current rows
 * (a row set by the member stays; an uninformed factor keeps its row).
 * Out: `{ fit, mapped, answersSaid }`; `answersSaid[factor]` = the level the answers give that factor
 * (null when there is no fit or the factor is uninformed), whatever the member set by hand.
 * @param {{ people: import('./read-need-data.mjs').PersonRow[], answers: import('./read-need-data.mjs').AnswerRow[], levels: import('./read-need-data.mjs').LevelRow[] }} data
 */
export function fitLevels({ people, answers, levels }) {
  const fit = fitWeights({ people: domainPeople(people), answers });
  const current = levels.map(({ factor, importance, weight, setBy }) => ({ factor, importance, weight, setBy }));
  const mapped = mapLevels({ fit: /** @type {any} */ (fit), currentLevels: /** @type {any} */ (current) });
  /** @type {Record<string, string | null>} */
  const answersSaid = Object.fromEntries(FACTORS.map(f => [f, null]));
  if (fit.status === "fitted" && fit.weights) {
    const largest = Math.max(...fit.weights);
    if (largest > 0) {
      FACTORS.forEach((f, i) => {
        if (fit.informedFactors.includes(f))
          answersSaid[f] = levelForWeight(/** @type {number[]} */ (fit.weights)[i] / largest);
      });
    }
  }
  return { fit, mapped, answersSaid };
}

/**
 * The answers the fitted model reads the other way: usable answers where the weighted mark difference
 * does not favour the person the member picked. Out: `[{ personAId, personBId, pick }]` in pair-key order.
 * @param {{ people: import('./read-need-data.mjs').PersonRow[], answers: import('./read-need-data.mjs').AnswerRow[], weights: number[] | null }} input
 */
export function readDifferently({ people, answers, weights }) {
  if (!weights) return [];
  const marks = new Map(
    people.map(p => [p.person.id, FACTORS.map(f => p.factorMarks.find(m => m.factor === f)?.mark ?? null)])
  );
  return [...latestAnswers(answers).entries()]
    .sort(([x], [y]) => (x < y ? -1 : x > y ? 1 : 0))
    .map(([, a]) => a)
    .filter(a => a.pick !== "unsure" && marks.has(a.personAId) && marks.has(a.personBId))
    .filter(a => {
      const ma = /** @type {(number | null)[]} */ (marks.get(a.personAId));
      const mb = /** @type {(number | null)[]} */ (marks.get(a.personBId));
      const z = weights.reduce(
        (s, w, i) =>
          s +
          (ma[i] === null || mb[i] === null ? 0 : w * /** @type {number} */ ((ma[i]) - /** @type {number} */ (mb[i]))),
        0
      );
      return !((a.pick === "a" && z > 0) || (a.pick === "b" && z < 0));
    })
    .map(({ personAId, personBId, pick }) => ({ personAId, personBId, pick }));
}
