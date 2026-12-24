import assert from "node:assert/strict";
import { test } from "node:test";
import { fourLayers } from "./screen-dash.ts";

const c = (name: string, n: number) => ({ name, v: [n, 1] });

test("up to four clients keep a layer each; more keep the three largest, and the others are added up", () => {
  const four = [c("A", 1), c("B", 2), c("C", 3), c("D", 4)];
  assert.deepEqual(fourLayers(four), four);
  assert.deepEqual(fourLayers([...four, c("E", 9)]), [
    c("E", 9),
    c("D", 4),
    c("C", 3),
    { name: "2 other clients", v: [3, 2] }
  ]);
});
