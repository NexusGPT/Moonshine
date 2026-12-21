// A person as a vector of the 8 factor marks, and the distance of two people.
import { FACTORS, factorMarksSchema } from "../../../../src/contracts/index.mjs";

/** Raised when a caller hands the calibration rules a person or answer of the wrong shape. */
export class CalibrationInputError extends Error {
  /** @param {string} message */
  constructor(message) {
    super(message);
    this.name = "CalibrationInputError";
  }
}

/**
 * The 8 marks of one person, in the order of FACTORS; `null` = no fact.
 * @param {{ personId: string, factorMarks: unknown }} person  the `personId` and `factorMarks` of an evaluation row
 * @returns {(number | null)[]}
 */
export function toVector(person) {
  const parsed = factorMarksSchema.safeParse(person?.factorMarks);
  if (!parsed.success) {
    throw new CalibrationInputError(
      `person ${String(person?.personId)}: factorMarks refused: ${parsed.error.issues[0]?.message ?? "invalid"}`
    );
  }
  return FACTORS.map(factor => parsed.data.find(m => m.factor === factor)?.mark ?? null);
}

/**
 * Sum over the 8 factors of |mark A - mark B|; a factor with `null` on either side adds 0.
 * @param {(number | null)[]} a
 * @param {(number | null)[]} b
 * @returns {number}
 */
export function distance(a, b) {
  let sum = 0;
  for (let i = 0; i < FACTORS.length; i += 1) {
    const ma = a[i];
    const mb = b[i];
    if (ma !== null && mb !== null) sum += Math.abs(ma - mb);
  }
  return sum;
}

/**
 * The people as `{ personId, vector }`, in id order; refuses a duplicate id.
 * @param {{ personId: string, factorMarks: unknown }[]} people
 * @returns {{ personId: string, vector: (number | null)[] }[]}
 */
export function toVectors(people) {
  if (!Array.isArray(people)) throw new CalibrationInputError("people must be an array");
  const seen = new Set();
  const out = people.map(p => {
    if (typeof p?.personId !== "string" || p.personId.length === 0)
      throw new CalibrationInputError("a person needs a personId");
    if (seen.has(p.personId)) throw new CalibrationInputError(`person ${p.personId} appears twice`);
    seen.add(p.personId);
    return { personId: p.personId, vector: toVector(p) };
  });
  return out.sort((x, y) => compareIds(x.personId, y.personId));
}

/**
 * Plain code-unit order of two ids (never locale order), so the result is the same on every machine.
 * @param {string} a
 * @param {string} b
 */
export function compareIds(a, b) {
  if (a < b) return -1;
  if (a > b) return 1;
  return 0;
}
