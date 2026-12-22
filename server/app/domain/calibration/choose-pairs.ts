// Choose the pairs of people a member compares: the widest pairs first.
import { PAIR_COUNT, MAX_PAIRS_PER_PERSON, MIN_PEOPLE_FOR_CHOICE } from "./constants.ts";
import { toVectors, distance, compareIds } from "./vector.ts";

/** personAId sorts before personBId in plain id order. */
export type Pair = { personAId: string; personBId: string; distance: number };

/** Every pair of the people, widest first; ties by personAId then personBId, ascending. */
export function rankPairs(people: { personId: string; factorMarks: unknown }[]): Pair[] {
  const vectors = toVectors(people);
  const pairs: Pair[] = [];
  for (let i = 0; i < vectors.length; i += 1) {
    for (let j = i + 1; j < vectors.length; j += 1) {
      pairs.push({
        personAId: vectors[i].personId,
        personBId: vectors[j].personId,
        distance: distance(vectors[i].vector, vectors[j].vector)
      });
    }
  }
  return pairs.sort(
    (x, y) => y.distance - x.distance || compareIds(x.personAId, y.personAId) || compareIds(x.personBId, y.personBId)
  );
}

/**
 * The pairs of one calibration round.
 * - Fewer than MIN_PEOPLE_FOR_CHOICE people: every pair, `allPairs: true`.
 * - Else: walk the ranked pairs and take each one whose two people are both in fewer than
 * MAX_PAIRS_PER_PERSON taken pairs, until PAIR_COUNT. If that walk ends short, the rest is
 * filled from the skipped pairs in rank order and `capRelaxed` is true.
 */
export function choosePairs(people: { personId: string; factorMarks: unknown }[]): {
  pairs: Pair[];
  allPairs: boolean;
  capRelaxed: boolean;
  peopleCount: number;
} {
  const ranked = rankPairs(people);
  const peopleCount = people.length;
  if (peopleCount < MIN_PEOPLE_FOR_CHOICE) {
    return { pairs: ranked, allPairs: true, capRelaxed: false, peopleCount };
  }
  const uses: Map<string, number> = new Map();
  const taken: Pair[] = [];
  const skipped: Pair[] = [];
  for (const pair of ranked) {
    if (taken.length === PAIR_COUNT) break;
    const ua = uses.get(pair.personAId) ?? 0;
    const ub = uses.get(pair.personBId) ?? 0;
    if (ua < MAX_PAIRS_PER_PERSON && ub < MAX_PAIRS_PER_PERSON) {
      taken.push(pair);
      uses.set(pair.personAId, ua + 1);
      uses.set(pair.personBId, ub + 1);
    } else {
      skipped.push(pair);
    }
  }
  let capRelaxed = false;
  for (const pair of skipped) {
    if (taken.length === PAIR_COUNT) break;
    taken.push(pair);
    capRelaxed = true;
  }
  return { pairs: taken, allPairs: false, capRelaxed, peopleCount };
}
