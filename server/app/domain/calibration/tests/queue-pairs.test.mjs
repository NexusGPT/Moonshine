import { test } from "node:test";
import assert from "node:assert/strict";
import { buildQueue, rankPairs, choosePairs, MAX_EXTRA_PAIRS } from "../index.mjs";
import { fixturePeople } from "./helpers.mjs";

const key = p => `${p.personAId}|${p.personBId}`;
const answer = (pair, pick, n, at = "2026-12-03T08:00:00Z") => ({
  id: `ans-${n}`,
  personAId: pair.personAId,
  personBId: pair.personBId,
  pick,
  at
});

test("CAL-8 one unsure answer adds the next 2 pairs by distance", () => {
  const people = fixturePeople();
  const base = choosePairs(people).pairs;
  const baseKeys = new Set(base.map(key));
  const next = rankPairs(people)
    .filter(p => !baseKeys.has(key(p)))
    .slice(0, 2);
  const q = buildQueue({ people, answers: [answer(base[3], "unsure", 1), answer(base[0], "a", 2)] });
  assert.equal(q.pairs.length, 12);
  assert.deepEqual(q.pairs.slice(10).map(key), next.map(key));
  assert.equal(q.unsureCount, 1);
  assert.equal(q.extraCount, 2);
});

test("CAL-9 unsure answers add at most 6 pairs", () => {
  const people = fixturePeople();
  const base = choosePairs(people).pairs;
  const q = buildQueue({ people, answers: base.slice(0, 4).map((p, i) => answer(p, "unsure", i)) });
  assert.equal(q.extraCount, MAX_EXTRA_PAIRS);
  assert.equal(q.pairs.length, 16);
  assert.equal(q.extraLimitReached, true);
});

test("CAL-10 an unsure on an added pair adds 2 more; a later answer replaces an earlier unsure", () => {
  const people = fixturePeople();
  const base = choosePairs(people).pairs;
  const first = buildQueue({ people, answers: [answer(base[0], "unsure", 1)] });
  const second = buildQueue({ people, answers: [answer(base[0], "unsure", 1), answer(first.pairs[10], "unsure", 2)] });
  assert.equal(second.extraCount, 4);
  const replaced = buildQueue({
    people,
    answers: [answer(base[0], "unsure", 1), answer(base[0], "b", 2, "2026-12-03T08:01:00Z")]
  });
  assert.equal(replaced.extraCount, 0);
  assert.equal(replaced.unsureCount, 0);
});
