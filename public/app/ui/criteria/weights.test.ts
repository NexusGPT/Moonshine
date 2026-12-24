/* The weights of a need's scored criteria: whatever is changed, they total 100 and none is below zero. */
import assert from "node:assert/strict";
import { test } from "node:test";
import type { Criterion } from "../../../../src/screen-types.ts";
import { type Weighed, drop, setKind, setWeight, share, spread, total } from "./weights.ts";

const crit = (id: string, must = false): Criterion => ({
  id,
  name: id,
  def: id,
  type: "",
  ic: "",
  ...(must ? { must: true } : {})
});
function model(w: { [id: string]: number }, musts: string[] = []): Weighed {
  const scored = Object.keys(w).map(id => crit(id)),
    hard = musts.map(id => crit(id, true));
  return { S: { neutral: 50, from: "", w: { ...w } }, crit: [...hard, ...scored], scored, musts: hard };
}

test("one weight set: the others share the rest in proportion", () => {
  const m = model({ a: 50, b: 30, c: 20 });
  setWeight(m, m.scored[0], 75);
  assert.deepEqual(m.S.w, { a: 75, b: 15, c: 10 });
  assert.equal(m.S.from, "hand");
});
test("thirds and zeros still total 100", () => {
  const w = { a: 0, b: 0, c: 0 };
  spread(w, [{ id: "a" }, { id: "b" }, { id: "c" }], 100);
  assert.deepEqual(w, { a: 33, b: 33, c: 34 });
  const m = model({ a: 100, b: 0, c: 0 });
  setWeight(m, m.scored[0], 100);
  assert.equal(total(m), 100);
  setWeight(m, m.scored[1], 5);
  assert.deepEqual(m.S.w, { a: 95, b: 5, c: 0 });
});
test("a criterion taken out gives its weight to the others; a must-have has none", () => {
  const m = model({ a: 50, b: 30, c: 20 }, ["x"]);
  drop(m, m.musts[0]);
  assert.deepEqual(m.S.w, { a: 50, b: 30, c: 20 });
  drop(m, m.scored[0]);
  assert.equal(m.scored.length, 2);
  assert.equal(total(m), 100);
  assert.equal(share(m, m.scored[0]), 60);
});
test("scored to must-have and back", () => {
  const m = model({ a: 50, b: 50 }),
    a = m.scored[0];
  setKind(m, a, true, 0);
  assert.deepEqual([m.scored.map(c => c.id), m.musts.map(c => c.id), a.must], [["b"], ["a"], true]);
  assert.equal(m.S.w.b, 100);
  setKind(m, a, false, 20);
  assert.deepEqual([m.S.w, a.must], [{ a: 20, b: 80 }, undefined]);
});
