// The 8 factors with their level now: the stored row, or the ranking's level for a factor with no row.
import { FACTORS } from "../../../../src/contracts/index.mjs";
import { UNSET_FACTOR_LEVEL } from "../../domain/ranking/constants.mjs";

/**
 * In: the need's factor-level rows. Out: 8 `{ factor, importance, setBy }` in FACTORS order;
 * a factor with no row reads UNSET_FACTOR_LEVEL with setBy null.
 * @param {import('./read-need-data.mjs').LevelRow[]} levels
 */
export const levelsNow = levels =>
  FACTORS.map(factor => {
    const row = levels.find(l => l.factor === factor);
    return row
      ? { factor, importance: row.importance, setBy: row.setBy }
      : { factor, importance: UNSET_FACTOR_LEVEL, setBy: null };
  });

/** Agreement of a fit: `{ agrees, of }`, or null when there is no fit. */
export const agreementOf = (/** @type {import('../../domain/calibration/fit-weights.mjs').Fit} */ fit) =>
  fit.status === "fitted" ? { agrees: fit.agreement, of: fit.usableAnswers } : null;
