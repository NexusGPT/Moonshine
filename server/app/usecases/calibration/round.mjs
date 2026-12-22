// Where the member stands in the round of questions of one need. Pure: no database.
import { buildQueue, latestAnswers, pairKey } from "../../domain/calibration/index.mjs";
import { MIN_PEOPLE_TO_CALIBRATE } from "./constants.mjs";

/**
 * @typedef {{ personAId: string, personBId: string }} Pair
 * @typedef {Pair & { number: number, pick: 'a' | 'b' | 'unsure' | null, extra: boolean }} RoundPair
 */

/**
 * In: the people of the need (personId + factorMarks) and the need's answers.
 * Computation:
 * - fewer than MIN_PEOPLE_TO_CALIBRATE people: state `few`, no question.
 * - queue = buildQueue (the 10 chosen pairs, then 2 more by distance per `unsure`, at most 6 more).
 * - needed = the queue's base count (10, or every pair when the domain returns fewer).
 * - answered = queue pairs whose latest answer is `a` or `b`; asked = queue pairs with any latest answer.
 * - total shown = min(queue length, needed + unsure count): each `unsure` asks one more question,
 *   so "of 12" after two `unsure` (J23.1). The domain may queue more pairs than are asked.
 * - done when answered >= needed, or when no queue pair is left without an answer.
 * - current = the first queue pair (queue order) with no answer, while not done.
 * Out: `{ state: 'few' | 'question' | 'done', peopleCount, needed, answered, asked, unsureCount, total, number, current, pairs }`;
 * `pairs` = the asked pairs and the current one, in queue order, each with its number, pick and whether it is an extra.
 * @param {{ people: { personId: string, factorMarks: unknown }[], answers: import('./read-need-data.mjs').AnswerRow[],
 *   queue?: { pairs: { personAId: string, personBId: string }[], baseCount: number } | null }} input
 *   `queue`: a fixed queue (the practice round's pairs) in place of the chosen pairs.
 * @returns {{ state: 'few' | 'question' | 'done', peopleCount: number, needed: number, answered: number, asked: number, unsureCount: number,
 *   total: number, number: number, current: Pair | null, pairs: RoundPair[] }}
 */
export function roundOf({ people, answers, queue: fixed = null }) {
  const peopleCount = people.length;
  if (peopleCount < MIN_PEOPLE_TO_CALIBRATE) {
    return {
      state: "few",
      peopleCount,
      needed: 0,
      answered: 0,
      asked: 0,
      unsureCount: 0,
      total: 0,
      number: 0,
      current: null,
      pairs: []
    };
  }
  const queue = fixed ?? buildQueue({ people, answers });
  const latest = latestAnswers(answers);
  const needed = queue.baseCount;
  /** @type {RoundPair[]} */
  const pairs = [];
  let answered = 0;
  let asked = 0;
  /** @type {null | { personAId: string, personBId: string }} */
  let firstOpen = null;
  for (const [i, p] of queue.pairs.entries()) {
    const a = latest.get(pairKey(p.personAId, p.personBId));
    if (!a) {
      if (!firstOpen) firstOpen = { personAId: p.personAId, personBId: p.personBId };
      continue;
    }
    asked += 1;
    if (a.pick !== "unsure") answered += 1;
    // The stored pick names the stored person A; turn it to the queue's A and B.
    const pick = a.pick === "unsure" || a.personAId === p.personAId ? a.pick : a.pick === "a" ? "b" : "a";
    pairs.push({
      number: pairs.length + 1,
      personAId: p.personAId,
      personBId: p.personBId,
      pick,
      extra: i >= queue.baseCount
    });
  }
  const unsureCount = pairs.filter(p => p.pick === "unsure").length;
  const total = Math.min(queue.pairs.length, needed + unsureCount);
  const done = answered >= needed || firstOpen === null;
  const current = done ? null : firstOpen;
  if (current)
    pairs.push({
      number: asked + 1,
      ...current,
      pick: null,
      extra:
        queue.pairs.findIndex(p => p.personAId === current.personAId && p.personBId === current.personBId) >=
        queue.baseCount
    });
  return {
    state: done ? "done" : "question",
    peopleCount,
    needed,
    answered,
    asked,
    unsureCount,
    total,
    number: done ? asked : asked + 1,
    current,
    pairs
  };
}

/** True when the pair (either order) is one of the round's asked or current pairs. */
export function isRoundPair(
  /** @type {ReturnType<typeof roundOf>} */ round,
  /** @type {string} */ x,
  /** @type {string} */ y
) {
  const key = pairKey(x, y);
  return round.pairs.some(p => pairKey(p.personAId, p.personBId) === key);
}
