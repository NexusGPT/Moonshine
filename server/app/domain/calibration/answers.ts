// The member's pair answers, one per pair: a later answer on the same pair replaces the earlier one.
import { PAIR_PICKS } from "../../../../src/contracts/index.ts";
import { CalibrationInputError, compareIds } from "./vector.ts";

/** the fields of a `pair-answer` row these rules read */
export type Answer = { id: string; personAId: string; personBId: string; pick: "a" | "b" | "unsure"; at: string };

/** The key of a pair, the same whichever person is A. */
export function pairKey(x: string, y: string) {
  return compareIds(x, y) <= 0 ? `${x}\u0000${y}` : `${y}\u0000${x}`;
}

/**
 * One answer per pair: the one with the latest `at`; equal `at`, the larger `id`.
 * @returns keyed by pairKey
 */
export function latestAnswers(answers: Answer[]): Map<string, Answer> {
  if (!Array.isArray(answers)) throw new CalibrationInputError("answers must be an array");
  const byPair: Map<string, Answer> = new Map();
  for (const a of answers) {
    if (!PAIR_PICKS.includes(a?.pick))
      throw new CalibrationInputError(`answer ${String(a?.id)}: pick must be one of ${PAIR_PICKS.join(", ")}`);
    if (typeof a.personAId !== "string" || typeof a.personBId !== "string" || a.personAId === a.personBId) {
      throw new CalibrationInputError(`answer ${String(a.id)}: a pair needs two different people`);
    }
    const key = pairKey(a.personAId, a.personBId);
    const prev = byPair.get(key);
    if (!prev || a.at > prev.at || (a.at === prev.at && compareIds(a.id, prev.id) > 0)) byPair.set(key, a);
  }
  return byPair;
}
