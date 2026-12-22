// Test helpers: invented people, the ranking's score formula, answers generated from known weights.
import { readFileSync } from "node:fs";
import { FACTORS } from "../../../../../src/contracts/index.mjs";

/** The 12 invented scored people (ids of journeys/fixtures/app/people-search-contract-manager.json). */
export function fixturePeople() {
  return JSON.parse(readFileSync(new URL("./fixtures/scored-people.json", import.meta.url), "utf8")).people;
}

/**
 * An invented person from 8 marks (number 0..4 or null).
 * @param {string} personId
 * @param {(number | null)[]} marks
 */
export function person(personId, marks) {
  return {
    personId,
    factorMarks: FACTORS.map((factor, i) =>
      marks[i] === null
        ? { factor, mark: null, basisLine: null }
        : { factor, mark: marks[i], basisLine: `Invented line: ${factor} ${marks[i]}.` }
    )
  };
}

/** A fixed-seed generator (test data only; the rules under test use none). */
export function seeded(seed) {
  let a = seed >>> 0;
  return () => {
    // mulberry32
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Invented people with marks from the seeded generator; `nullShare` of marks become null.
 * @param {number} count @param {number} seed @param {number} nullShare
 */
export function generatedPeople(count, seed, nullShare = 0) {
  const rnd = seeded(seed);
  return Array.from({ length: count }, (_, i) =>
    person(
      `gen-${String(i).padStart(3, "0")}`,
      FACTORS.map(() => {
        const m = Math.floor(rnd() * 5);
        return rnd() < nullShare ? null : m;
      })
    )
  );
}

/**
 * @param {{ factorMarks: { mark: number | null }[] }} p @param {number[]} weights
 */
export function scoreOf(p, weights) {
  let top = 0;
  let bottom = 0;
  p.factorMarks.forEach((m, i) => {
    if (m.mark !== null) {
      top += (weights[i] * m.mark) / 4;
      bottom += weights[i];
    }
  });
  return bottom === 0 ? 0 : (100 * top) / bottom;
}

/**
 * The answers a member with these weights gives: picks the person with the higher score; equal scores are skipped.
 * @param {{ personAId: string, personBId: string }[]} pairs
 * @returns {import("../answers.mjs").Answer[]}
 */
export function answersFrom(pairs, people, weights) {
  const byId = new Map(people.map(p => [p.personId, p]));
  return pairs.flatMap((pair, k) => {
    const sa = scoreOf(byId.get(pair.personAId), weights);
    const sb = scoreOf(byId.get(pair.personBId), weights);
    if (sa === sb) return [];
    return [
      {
        id: `ans-${String(k).padStart(4, "0")}`,
        personAId: pair.personAId,
        personBId: pair.personBId,
        pick: sa > sb ? "a" : "b",
        at: "2026-12-03T08:00:00Z"
      }
    ];
  });
}

/** Every pair of the people, ids ascending inside each pair. */
export function allPairs(people) {
  const ids = people.map(p => p.personId).sort();
  const out = [];
  for (let i = 0; i < ids.length; i += 1)
    for (let j = i + 1; j < ids.length; j += 1) out.push({ personAId: ids[i], personBId: ids[j] });
  return out;
}

/** Factor names ordered by weight, largest first; equal weights by FACTORS order. */
export function orderOf(weights) {
  return FACTORS.map((f, i) => [f, weights[i], i])
    .sort((x, y) => y[1] - x[1] || x[2] - y[2])
    .map(x => x[0]);
}
