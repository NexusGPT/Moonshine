// Fit one weight per factor from the member's pair answers: a logistic fit on the mark differences.
import { FACTORS } from "../../../../src/contracts/index.mjs";
import { MIN_ANSWERS_TO_FIT, MARK_MAX, FIT_STEPS, FIT_RATE, FIT_L2 } from "./constants.mjs";
import { toVectors, compareIds } from "./vector.mjs";
import { latestAnswers } from "./answers.mjs";

/**
 * @param {number} z
 */
function sigmoid(z) {
  return z >= 0 ? 1 / (1 + Math.exp(-z)) : Math.exp(z) / (1 + Math.exp(z));
}

/**
 * Inputs: the people of the need (personId + factorMarks) and the pair answers.
 * Computation:
 * 1. One answer per pair (latestAnswers). Usable = pick `a` or `b`, both people known.
 *    `unsure` answers and answers naming an unknown person are left out (counted).
 * 2. Fewer than MIN_ANSWERS_TO_FIT usable answers: no fit (`status: 'not-enough-answers'`).
 * 3. For usable answer i and factor f: d[i][f] = (mark of A - mark of B) / MARK_MAX, or 0 when
 *    either mark is null. y[i] = 1 when the member picked A, else 0.
 * 4. w starts at 0 for every factor. FIT_STEPS times:
 *    p[i] = sigmoid(sum_f w[f] d[i][f]);
 *    g[f] = (1/N) sum_i (p[i] - y[i]) d[i][f] + FIT_L2 w[f];
 *    w[f] = max(0, w[f] - FIT_RATE g[f])   (weights never go below 0).
 * 5. agreement = answers where the fitted model prefers the person the member picked
 *    (sum_f w[f] d[i][f] > 0 for A, < 0 for B; exactly 0 is not agreement).
 * Output: `{ status: 'fitted', weights, informedFactors, agreement, usableAnswers, ... }`,
 * `weights` one number >= 0 per factor in FACTORS order. A factor is informed when some usable
 * answer has a non-zero difference on it; an uninformed factor keeps weight 0.
 * @typedef {{ usableAnswers: number, unsureAnswers: number, unknownPersonAnswers: number }} Counts
 * @typedef {Counts & { status: 'fitted', weights: number[], informedFactors: typeof FACTORS[number][], agreement: number }} Fitted
 * @typedef {Counts & { status: 'not-enough-answers', weights: null, informedFactors: never[], agreement: null }} NotFitted
 * @typedef {Fitted | NotFitted} Fit
 * @param {{ people: { personId: string, factorMarks: unknown }[], answers: import('./answers.mjs').Answer[] }} input
 * @returns {Fit}
 */
export function fitWeights({ people, answers }) {
  const vectors = new Map(toVectors(people).map(v => [v.personId, v.vector]));
  // Rows in pair-key order, so the floating-point sums do not depend on the order answers arrive in.
  const latest = [...latestAnswers(answers).entries()].sort((x, y) => compareIds(x[0], y[0])).map(([, a]) => a);
  let unsureAnswers = 0;
  let unknownPersonAnswers = 0;
  /** @type {{ d: number[], y: number }[]} */
  const rows = [];
  for (const a of latest) {
    if (a.pick === "unsure") {
      unsureAnswers += 1;
      continue;
    }
    const va = vectors.get(a.personAId);
    const vb = vectors.get(a.personBId);
    if (!va || !vb) {
      unknownPersonAnswers += 1;
      continue;
    }
    const d = FACTORS.map((_, f) => (va[f] !== null && vb[f] !== null ? (va[f] - vb[f]) / MARK_MAX : 0));
    rows.push({ d, y: a.pick === "a" ? 1 : 0 });
  }
  const counts = { usableAnswers: rows.length, unsureAnswers, unknownPersonAnswers };
  if (rows.length < MIN_ANSWERS_TO_FIT) {
    return {
      status: "not-enough-answers",
      ...counts,
      weights: null,
      informedFactors: [],
      agreement: null
    };
  }

  const n = rows.length;
  const w = FACTORS.map(() => 0);
  for (let step = 0; step < FIT_STEPS; step += 1) {
    const g = FACTORS.map((_, f) => FIT_L2 * w[f]);
    for (const row of rows) {
      let z = 0;
      for (let f = 0; f < FACTORS.length; f += 1) z += w[f] * row.d[f];
      const err = sigmoid(z) - row.y;
      for (let f = 0; f < FACTORS.length; f += 1) g[f] += (err * row.d[f]) / n;
    }
    for (let f = 0; f < FACTORS.length; f += 1) w[f] = Math.max(0, w[f] - FIT_RATE * g[f]);
  }

  let agreement = 0;
  for (const row of rows) {
    let z = 0;
    for (let f = 0; f < FACTORS.length; f += 1) z += w[f] * row.d[f];
    if ((row.y === 1 && z > 0) || (row.y === 0 && z < 0)) agreement += 1;
  }
  const informedFactors = FACTORS.filter((_, f) => rows.some(row => row.d[f] !== 0));
  return { status: "fitted", ...counts, weights: w, informedFactors, agreement };
}
