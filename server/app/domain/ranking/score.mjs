// The score of one person for one need, from the AI's factor marks and the need's factor levels.
import { FACTORS, LEVELS } from '../../../../src/contracts/index.mjs';
import { LEVEL_WEIGHTS, UNSET_FACTOR_LEVEL, FACTOR_MARK_MAX } from './constants.mjs';

/**
 * @typedef {{ factor: string, mark: number | null }} FactorMark
 * @typedef {{ factor: string, importance: string, weight: number, setBy: 'model' | 'member' }} FactorLevel
 */

/**
 * The weight one factor counts with.
 * In: the need's factor-level row for that factor, or undefined when there is none.
 * Computation: no row → the default weight of UNSET_FACTOR_LEVEL. `Ignored` → 0. A row set by the model
 * (`setBy: 'model'`, the calibration) → its own `weight`. A row set by a member by hand → the default weight of its level.
 * Out: `{ level, weight }`.
 * @param {FactorLevel | undefined} row
 * @returns {{ level: string, weight: number }}
 */
export const factorWeight = (row) => {
  if (row === undefined) return { level: UNSET_FACTOR_LEVEL, weight: LEVEL_WEIGHTS[UNSET_FACTOR_LEVEL] };
  if (!LEVELS.includes(/** @type {any} */ (row.importance))) throw new TypeError(`unknown level "${row.importance}" for factor ${row.factor}`);
  if (row.importance === 'Ignored') return { level: 'Ignored', weight: 0 };
  if (row.setBy === 'model') return { level: row.importance, weight: row.weight };
  return { level: row.importance, weight: LEVEL_WEIGHTS[/** @type {keyof typeof LEVEL_WEIGHTS} */ (row.importance)] };
};

/**
 * In: the person's 8 factor marks (0 to 4, or null = no fact) and the need's factor-level rows.
 * Computation: over the factors whose level is not `Ignored` and whose mark is a number,
 *   score = round(100 × Σ(weight × mark / 4) / Σ(weight)).
 * A factor with mark null is left out of both sums. No such factor, or a zero weight sum: score null.
 * Out: `{ value: 0..100 | null, factors: [{ factor, level, weight, mark }] }` (all 8 factors, the effective weight each).
 * @param {{ factorMarks: FactorMark[], factorLevels: FactorLevel[] }} input
 */
export const scorePerson = ({ factorMarks, factorLevels }) => {
  const levelOf = new Map(factorLevels.map((r) => [r.factor, r]));
  const markOf = new Map(factorMarks.map((m) => [m.factor, m.mark]));
  let num = 0;
  let den = 0;
  const factors = FACTORS.map((factor) => {
    const { level, weight } = factorWeight(levelOf.get(factor));
    const mark = markOf.has(factor) ? /** @type {number | null} */ (markOf.get(factor)) : null;
    if (level !== 'Ignored' && typeof mark === 'number') {
      num += weight * (mark / FACTOR_MARK_MAX);
      den += weight;
    }
    return { factor, level, weight, mark };
  });
  const value = den > 0 ? Math.round((100 * num) / den) : null;
  return { value, factors };
};
