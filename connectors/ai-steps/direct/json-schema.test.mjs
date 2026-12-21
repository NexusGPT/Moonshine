/* The output-format check of the direct AI runner (lib/json-schema.mjs). Every value here is invented test data.
   Run: node --test connectors/ai-steps/direct/json-schema.test.mjs */

import { test } from "node:test";
import assert from "node:assert/strict";
import { schemaIssues } from "./lib/json-schema.mjs";

const keywords = {
  type: "object",
  properties: {
    keywords: { type: "array", minItems: 1, maxItems: 3, items: { type: "string", minLength: 2, maxLength: 20 } },
    level: { enum: ["junior", "senior"] },
    years: { type: ["integer", "null"], minimum: 0, maximum: 50 },
    note: { type: "string", pattern: "^[a-z ]*$" },
    kind: { const: "search" },
    either: { anyOf: [{ type: "string" }, { type: "number" }] },
    both: { allOf: [{ type: "number" }, { minimum: 1 }] }
  },
  required: ["keywords"],
  additionalProperties: false
};

test("a value in the format has no issue", () => {
  assert.deepEqual(
    schemaIssues(
      { keywords: ["invented"], level: "senior", years: null, note: "plain words", kind: "search", either: 3, both: 2 },
      keywords
    ),
    []
  );
  assert.deepEqual(schemaIssues({ anything: [1, { a: 2 }] }, { type: "object" }), []);
  assert.deepEqual(schemaIssues("words", { description: "a schema with annotations only", title: "t" }), []);
});

test("each broken rule is named with its place", () => {
  const cases = [
    [{}, "keywords: is required"],
    [{ keywords: "invented" }, "keywords: must be array"],
    [{ keywords: [] }, "keywords: at least 1 item"],
    [{ keywords: ["a1", "b2", "c3", "d4"] }, "keywords: at most 3 items"],
    [{ keywords: ["x"] }, "keywords.0: at least 2 characters"],
    [{ keywords: [7] }, "keywords.0: must be string"],
    [{ keywords: ["ok"], level: "lead" }, 'level: must be one of ["junior","senior"]'],
    [{ keywords: ["ok"], years: 2.5 }, "years: must be integer or null"],
    [{ keywords: ["ok"], years: 51 }, "years: at most 50"],
    [{ keywords: ["ok"], note: "Upper" }, "note: must match ^[a-z ]*$"],
    [{ keywords: ["ok"], kind: "other" }, 'kind: must be "search"'],
    [{ keywords: ["ok"], either: true }, "either: matches none of its 2 forms"],
    [{ keywords: ["ok"], both: 0 }, "both: at least 1"],
    [{ keywords: ["ok"], extra: 1 }, "extra: is not allowed"]
  ];
  for (const [value, issue] of cases) assert.deepEqual(schemaIssues(value, keywords), [issue], JSON.stringify(value));
});

test("additionalProperties as a format, integers, numbers and booleans", () => {
  const s = { type: "object", additionalProperties: { type: "boolean" } };
  assert.deepEqual(schemaIssues({ a: true }, s), []);
  assert.deepEqual(schemaIssues({ a: 1 }, s), ["a: must be boolean"]);
  assert.deepEqual(schemaIssues(1, { type: "integer" }), []);
  assert.deepEqual(schemaIssues(1.5, { type: "number" }), []);
  assert.deepEqual(schemaIssues([1], { type: "object" }), ["(the answer): must be object"]);
  assert.deepEqual(schemaIssues(null, { type: "object" }), ["(the answer): must be object"]);
});
