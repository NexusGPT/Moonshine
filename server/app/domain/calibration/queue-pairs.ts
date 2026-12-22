// The question queue of a round: the chosen pairs, plus the next widest pairs for each `unsure`.
import { EXTRA_PAIRS_PER_UNSURE, MAX_EXTRA_PAIRS } from "./constants.ts";
import { choosePairs, rankPairs } from "./choose-pairs.ts";
import { latestAnswers, pairKey } from "./answers.ts";

/**
 * The pairs to ask, in order.
 * 1. base = choosePairs(people).pairs.
 * 2. unsure = the latest answers whose pick is `unsure` on a pair of the queue.
 * 3. extra = min(EXTRA_PAIRS_PER_UNSURE x unsure, MAX_EXTRA_PAIRS) pairs: the next pairs of
 * rankPairs(people) that are not in base, in rank order (no per-person limit).
 * Steps 2 and 3 repeat until the queue stops growing, so an `unsure` on an extra pair counts too.
 */
export function buildQueue({
  people,
  answers
}: {
  people: { personId: string; factorMarks: unknown }[];
  answers: import("./answers.ts").Answer[];
}): {
  pairs: import("./choose-pairs.ts").Pair[];
  baseCount: number;
  extraCount: number;
  unsureCount: number;
  extraLimitReached: boolean;
  allPairs: boolean;
  capRelaxed: boolean;
  peopleCount: number;
} {
  const chosen = choosePairs(people);
  const base = chosen.pairs;
  const baseKeys = new Set(base.map(p => pairKey(p.personAId, p.personBId)));
  const rest = rankPairs(people).filter(p => !baseKeys.has(pairKey(p.personAId, p.personBId)));
  const latest = latestAnswers(answers);

  let pairs = base;
  let unsureCount = 0;
  let wanted = 0;
  for (;;) {
    const keys = new Set(pairs.map(p => pairKey(p.personAId, p.personBId)));
    unsureCount = [...latest.entries()].filter(([key, a]) => a.pick === "unsure" && keys.has(key)).length;
    wanted = EXTRA_PAIRS_PER_UNSURE * unsureCount;
    const next = base.concat(rest.slice(0, Math.min(wanted, MAX_EXTRA_PAIRS)));
    if (next.length === pairs.length) break;
    pairs = next;
  }
  return {
    pairs,
    baseCount: base.length,
    extraCount: pairs.length - base.length,
    unsureCount,
    extraLimitReached: wanted > MAX_EXTRA_PAIRS,
    allPairs: chosen.allPairs,
    capRelaxed: chosen.capRelaxed,
    peopleCount: chosen.peopleCount
  };
}
