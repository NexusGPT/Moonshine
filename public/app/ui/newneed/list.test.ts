/* The weight of a criterion added to a new need. Run: node --test public/app/ui/newneed/list.test.ts */
import assert from "node:assert/strict";
import { test } from "node:test";
import { host } from "./list.ts";
import { S, quietly } from "./state.ts";

/* nothing is stored and nothing is drawn here */
S.created = true;
const add = (c: { name: string; w: number }, saved: boolean) =>
  quietly(() => assert.equal(host.add({ ...c, desc: c.name, must: false }, saved), ""));

test("ready-made criteria added one after the other share the weight equally; one that was weighed keeps its weight", () => {
  const ready = (name: string) => add({ name, w: 15 }, true),
    weights = () => S.ac.map(c => S.w[c.id]);
  ready("Rigour");
  assert.deepEqual(weights(), [100]);
  ready("Autonomy");
  assert.deepEqual(weights(), [50, 50]);
  ready("Leadership");
  ready("Analytical");
  assert.ok(
    weights().every(w => Math.abs(w - 25) <= 1),
    "whole numbers: one point of rounding"
  );
  add({ name: "Dutch (invented)", w: 40 }, false);
  assert.equal(weights().at(-1), 40);
});
