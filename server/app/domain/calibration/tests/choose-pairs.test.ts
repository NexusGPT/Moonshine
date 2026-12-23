import { test } from "node:test";
import assert from "node:assert/strict";
import { choosePairs, rankPairs, distance, toVector, MAX_PAIRS_PER_PERSON, PAIR_COUNT } from "../index.ts";
import { fixturePeople, person } from "./helpers.ts";

/** The oracle: distances computed here by factor name, independently of the rules' code. */
function oracleRanked(people) {
  const ids = people.map(p => p.personId).sort();
  const byId = new Map<string, Map<string, number | null>>(
    people.map(p => [p.personId, new Map(p.factorMarks.map(m => [m.factor, m.mark]))])
  );
  const at = (id: string | undefined) =>
    (id === undefined ? undefined : byId.get(id)) ?? assert.fail(`no person ${id}`);
  const out: string[] = [];
  for (let i = 0; i < ids.length; i += 1) {
    for (let j = i + 1; j < ids.length; j += 1) {
      let d = 0;
      for (const [factor, ma] of at(ids[i])) {
        const mb = at(ids[j]).get(factor);
        if (ma !== null && mb !== null && mb !== undefined) d += Math.abs(ma - mb);
      }
      out.push(`${ids[i]}|${ids[j]}|${d}`);
    }
  }
  return out.sort((x, y) => Number(y.split("|")[2]) - Number(x.split("|")[2]) || (x < y ? -1 : 1));
}
const label = p => `${p.personAId}|${p.personBId}|${p.distance}`;

test("CAL-1 from the 12 scored people, the 10 pairs chosen are the 10 with the largest distance", () => {
  const people = fixturePeople();
  const result = choosePairs(people);
  const oracle = oracleRanked(people);
  assert.equal(result.pairs.length, PAIR_COUNT);
  assert.deepEqual(result.pairs.map(label), oracle.slice(0, PAIR_COUNT));
  const smallestChosen = Math.min(...result.pairs.map(p => p.distance));
  const largestLeft = Math.max(...oracle.slice(PAIR_COUNT).map(s => Number(s.split("|")[2])));
  assert.ok(smallestChosen >= largestLeft, `chosen ${smallestChosen} < left ${largestLeft}`);
  assert.equal(result.allPairs, false);
  assert.equal(result.capRelaxed, false);
});

test("CAL-2 a tie at the cut is broken by the two person ids, ascending", () => {
  const result = choosePairs(fixturePeople());
  const keys = result.pairs.map(p => `${p.personAId.slice(-2)}-${p.personBId.slice(-2)}`);
  // 02-12, 03-11, 05-11, 06-07 and 09-12 all have distance 16; only one place is left at 16.
  assert.ok(keys.includes("02-12"));
  for (const later of ["03-11", "05-11", "06-07", "09-12"]) assert.ok(!keys.includes(later), later);
});

test("CAL-3 a null mark on either side adds 0 to the distance", () => {
  const a = toVector(person("x-a", [4, null, 0, 2, 2, 2, 2, 2]));
  const b = toVector(person("x-b", [0, 4, null, 2, 2, 2, 2, 3]));
  assert.equal(distance(a, b), 5);
});

test("CAL-4 no person appears in more than 4 of the 10 pairs when enough people exist", () => {
  // One invented person far from everyone: without the limit they would be in 8 of the 10 widest pairs.
  const people = [person("hub", [4, 4, 4, 4, 4, 4, 4, 4])];
  for (let i = 0; i < 8; i += 1) people.push(person(`low-${i}`, [0, 0, 0, 0, 0, 0, i % 2, Math.floor(i / 2)]));
  const result = choosePairs(people);
  assert.equal(result.pairs.length, PAIR_COUNT);
  const uses = new Map();
  for (const p of result.pairs) for (const id of [p.personAId, p.personBId]) uses.set(id, (uses.get(id) ?? 0) + 1);
  assert.equal(uses.get("hub"), MAX_PAIRS_PER_PERSON);
  for (const [id, n] of uses) assert.ok(n <= MAX_PAIRS_PER_PERSON, `${id} in ${n} pairs`);
  assert.equal(result.capRelaxed, false);
});

test("CAL-5 fewer than 5 people: every pair, and the result says so", () => {
  const people = fixturePeople().slice(0, 4);
  const result = choosePairs(people);
  assert.equal(result.allPairs, true);
  assert.equal(result.pairs.length, 6);
  assert.equal(result.peopleCount, 4);
  const five = choosePairs(fixturePeople().slice(0, 5));
  assert.equal(five.allPairs, false);
});

test("CAL-6 the choice does not depend on the order the people arrive in", () => {
  const people = fixturePeople();
  const reversed = [...people].reverse();
  assert.deepEqual(choosePairs(reversed), choosePairs(people));
  assert.deepEqual(rankPairs(reversed), rankPairs(people));
});

test("CAL-7 a person with a malformed factorMarks is refused, never guessed", () => {
  const bad = { personId: "x-bad", factorMarks: [{ factor: "experience", mark: 5, basisLine: "x" }] };
  assert.throws(() => choosePairs([...fixturePeople(), bad]), { name: "CalibrationInputError" });
});
