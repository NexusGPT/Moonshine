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
 * (no key when there is no fit or the factor is uninformed), whatever the member set by hand.
 * @param {{ people: import('./read-need-data.mjs').PersonRow[], answers: import('./read-need-data.mjs').AnswerRow[], levels: import('./read-need-data.mjs').LevelRow[] }} data
 */
export function fitLevels({ people, answers, levels }) {
  const fit = fitWeights({ people: domainPeople(people), answers });
  const current = levels.map(({ factor, importance, weight, setBy }) => ({ factor, importance, weight, setBy }));
  const mapped = mapLevels({ fit, currentLevels: current });
  /** @type {{ [F in import('./read-need-data.mjs').Level['factor']]?: import('./read-need-data.mjs').Level['importance'] }} */
  const answersSaid = {};
  if (fit.status === "fitted") {
    const { weights, informedFactors } = fit;
    const largest = Math.max(...weights);
    if (largest > 0) {
      FACTORS.forEach((f, i) => {
        if (informedFactors.includes(f)) answersSaid[f] = levelForWeight(weights[i] / largest);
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
    .flatMap(({ personAId, personBId, pick }) => {
      const ma = marks.get(personAId);
      const mb = marks.get(personBId);
      if (pick === "unsure" || !ma || !mb) return [];
      const z = weights.reduce((s, w, i) => {
        const a = ma[i];
        const b = mb[i];
        return a === null || b === null ? s : s + w * (a - b);
      }, 0);
      return (pick === "a" && z > 0) || (pick === "b" && z < 0) ? [] : [{ personAId, personBId, pick }];
    });
}
