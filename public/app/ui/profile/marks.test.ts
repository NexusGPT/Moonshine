import { test } from "node:test";
import assert from "node:assert/strict";
import { quoteOf, sentences } from "./marks.ts";

test("a quote is found as whole words, in any case, with the end of the last word", () => {
  const q = quoteOf("Built data pipelines; cloud platform.");
  assert.ok(q);
  assert.deepEqual(q.cut("She BUILT DATA PIPELINES on a cloud platforms team."), [
    ["She ", false],
    ["BUILT DATA PIPELINES", true],
    [" on a ", false],
    ["cloud platforms", true],
    [" team.", false]
  ]);
  assert.equal(q.has("Rebuilt data pipelines"), false);
  assert.equal(q.has("nothing here"), false);
});

test("signs of a pattern in a quote are plain signs; a quote of nothing marks nothing", () => {
  assert.equal(quoteOf("C++ (expert)")?.has("Wrote C++ (expert) for years"), true);
  assert.equal(quoteOf("C++ (expert)")?.has("Wrote Cxx expert"), false);
  assert.equal(quoteOf(" ; .. a"), null);
});

test("sentences", () => {
  assert.deepEqual(sentences("One. Two? Three"), ["One.", "Two?", "Three"]);
});
