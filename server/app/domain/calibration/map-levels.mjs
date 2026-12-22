// Map each factor's fitted weight to one of the four levels; a level set by the member stays.
import { FACTORS, LEVELS } from "../../../../src/contracts/index.mjs";
import { CRITICAL_FROM, IMPORTANT_FROM, MINOR_FROM } from "./constants.mjs";
import { CalibrationInputError } from "./vector.mjs";

/**
 * @typedef {{ factor: typeof FACTORS[number], importance: typeof LEVELS[number], weight: number, setBy: 'model' | 'member' }} Level
 *   the fields of a `factor-level` row these rules read and write
 */

/**
 * The level of one scaled weight (largest weight = 1).
 * @param {number} scaled
 * @returns {typeof LEVELS[number]}
 */
export function levelForWeight(scaled) {
  if (!Number.isFinite(scaled) || scaled < 0)
    throw new CalibrationInputError(`a scaled weight must be a number >= 0, got ${String(scaled)}`);
  if (scaled >= CRITICAL_FROM) return "Critical";
  if (scaled >= IMPORTANT_FROM) return "Important";
  if (scaled >= MINOR_FROM) return "Minor";
  return "Ignored";
}

/**
 * Inputs: the result of fitWeights and the need's current factor levels (0 to 8 rows).
 * Computation:
 * - No fit (status not `fitted`): the current levels, unchanged; status passed through.
 * - Largest weight 0: `status: 'no-signal'`, the current levels unchanged.
 * - Else scaled[f] = weight[f] / largest weight. Per factor in FACTORS order: a current row with
 *   setBy `member` is returned as it is; a factor absent from fit.informedFactors returns its current
 *   row, or is left out when it has none; any other factor gets { importance: levelForWeight(scaled),
 *   weight: scaled, setBy: 'model' }.
 * Output: `{ status, levels, changedFactors }`; `levels` in FACTORS order (after a fit: every
 * informed factor plus every factor with a current row),
 * `changedFactors` the factors whose importance differs from the current row (or had no row).
 * @param {{ fit: import('./fit-weights.mjs').Fit, currentLevels: Level[] }} input
 * @returns {{ status: import('./fit-weights.mjs').Fit["status"] | 'no-signal', levels: Level[], changedFactors: Level["factor"][] }}
 */
export function mapLevels({ fit, currentLevels }) {
  if (!Array.isArray(currentLevels)) throw new CalibrationInputError("currentLevels must be an array");
  /** @type {Map<string, Level>} */
  const current = new Map();
  for (const row of currentLevels) {
    if (!FACTORS.includes(row?.factor)) throw new CalibrationInputError(`unknown factor ${String(row?.factor)}`);
    if (current.has(row.factor)) throw new CalibrationInputError(`factor ${row.factor} has two level rows`);
    current.set(row.factor, row);
  }
  const unchanged = FACTORS.map(f => current.get(f)).filter(l => l !== undefined);

  if (fit.status !== "fitted") {
    return { status: fit.status, levels: unchanged, changedFactors: [] };
  }
  const { weights, informedFactors } = fit;
  const largest = Math.max(...weights);
  if (!(largest > 0)) {
    return { status: "no-signal", levels: unchanged, changedFactors: [] };
  }
  /** @param {typeof FACTORS[number]} factor @param {number} f @returns {Level | null} */
  const levelOf = (factor, f) => {
    const row = current.get(factor);
    if (row && row.setBy === "member") return row;
    if (!informedFactors.includes(factor)) return row ?? null;
    const scaled = weights[f] / largest;
    return { factor, importance: levelForWeight(scaled), weight: scaled, setBy: "model" };
  };
  const levels = FACTORS.map(levelOf).filter(l => l !== null);
  const changedFactors = levels.filter(l => current.get(l.factor)?.importance !== l.importance).map(l => l.factor);
  return { status: "fitted", levels, changedFactors };
}
