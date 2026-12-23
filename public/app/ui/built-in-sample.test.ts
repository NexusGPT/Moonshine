/* Who leaves the people list when a signed-in page loads. Invented people only. Run: node --test public/app/ui/built-in-sample.test.ts */
import { test } from "node:test";
import assert from "node:assert/strict";
import { builtInSample } from "./data.ts";

test("a found person and the seeded agency's person stay, with their marks; the built-in sample people leave", () => {
  assert.equal(builtInSample({ id: "sample-2", xf: 1 }), false, "found by a search");
  assert.equal(builtInSample({ id: "sample-2", roster: "roster-2" }), false, "seeded");
  assert.equal(builtInSample({ id: "sample-2" }), true);
  assert.equal(builtInSample({ id: "candidate-7001" }), false);
});
