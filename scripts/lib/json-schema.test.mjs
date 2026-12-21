/* The small JSON Schema validator of scripts/lib/json-schema.mjs: the keywords the step formats use, and an unknown
   keyword refused by name. Every value here is invented. */

import { test } from "node:test";
import assert from "node:assert/strict";
import { schemaFaults, validate, KEYWORDS } from "./json-schema.mjs";

const person = {
  $schema: "https://json-schema.org/draft/2020-12/schema",
  type: "object",
  $defs: { word: { type: "string", minLength: 1, maxLength: 5 } },
  properties: {
    name: { type: "string", pattern: "^[A-Z]" },
    words: { type: "array", items: { $ref: "#/$defs/word" }, minItems: 1, maxItems: 2, uniqueItems: true },
    score: { type: ["integer", "null"], minimum: 0, maximum: 10 },
    kind: { enum: ["a", "b", null] },
    fixed: { const: 1 },
    day: { type: "string", format: "date" }
  },
  required: ["name"],
  additionalProperties: false
};

test("a value in the format has no fault", () => {
  assert.deepEqual(
    validate({ name: "Ilse", words: ["ab", "cd"], score: null, kind: "a", fixed: 1, day: "2026-12-09" }, person),
    []
  );
  assert.deepEqual(schemaFaults(person), []);
});

test("each fault is named with its path", () => {
  const f = v => validate(v, person);
  assert.deepEqual(f({}), ["(root): required name is missing"]);
  assert.deepEqual(f({ name: 3 }), ["name: is integer, the format wants string"]);
  assert.deepEqual(f({ name: "ilse" }), ["name: does not match the pattern ^[A-Z]"]);
  assert.deepEqual(f({ name: "I", other: 1 }), ["other: is not a property of the format"]);
  assert.deepEqual(f({ name: "I", words: [] }), ["words: has 0 items, the format wants at least 1"]);
  assert.deepEqual(f({ name: "I", words: ["a", "b", "c"] }), ["words: has 3 items, the format wants at most 2"]);
  assert.deepEqual(f({ name: "I", words: ["a", "a"] }), ["words: items 0 and 1 are the same"]);
  assert.deepEqual(f({ name: "I", words: ["toolong"] }), ["words.0: is 7 characters long, the format wants at most 5"]);
  assert.deepEqual(f({ name: "I", score: 2.5 }), ["score: is number, the format wants integer or null"]);
  assert.deepEqual(f({ name: "I", score: 11 }), ["score: is 11, the format wants at most 10"]);
  assert.deepEqual(f({ name: "I", kind: "c" }), ['kind: is "c", not one of ["a","b",null]']);
  assert.deepEqual(f({ name: "I", fixed: 2 }), ["fixed: is 2, the format wants 1"]);
  assert.deepEqual(f({ name: "I", day: "2026-13-40" }), ["day: is not a date (YYYY-MM-DD)"]);
});

test("oneOf, anyOf and prefixItems", () => {
  const s = {
    type: "array",
    prefixItems: [
      { oneOf: [{ type: "string" }, { type: "integer" }, { type: "number" }] },
      { anyOf: [{ type: "boolean" }, { type: "null" }] }
    ],
    items: false
  };
  assert.deepEqual(validate(["x", true], s), []);
  assert.deepEqual(validate([1, null], s), ["0: matches 2 of the oneOf formats, the format wants exactly one"]);
  assert.deepEqual(validate(["x", "y"], s), ["1: matches none of the anyOf formats"]);
  assert.deepEqual(validate(["x", true, 3], s), ["2: is past the last item the format allows"]);
});

test("an unknown keyword fails the format by name, it never passes in silence", () => {
  assert.deepEqual(schemaFaults({ type: "object", properties: { a: { type: "string", contentEncoding: "base64" } } }), [
    "properties.a: the keyword contentEncoding is not known to the checker"
  ]);
  assert.deepEqual(schemaFaults({ type: "strin" }), ["(root): type strin is not a JSON Schema type"]);
  assert.deepEqual(schemaFaults({ $ref: "#/$defs/none" }), ["(root): $ref #/$defs/none points at nothing"]);
  assert.deepEqual(schemaFaults({ type: "string", format: "email" }), [
    "(root): format email is not known to the checker"
  ]);
  assert.deepEqual(schemaFaults({ required: "a" }), ["(root): required is not a list of names"]);
  assert.throws(() => validate("x", { type: "string", contentEncoding: "base64" }), /contentEncoding is not known/);
});

test("the keyword list is the one the notes name", () => {
  for (const k of [
    "$schema",
    "$defs",
    "$ref",
    "type",
    "properties",
    "required",
    "additionalProperties",
    "items",
    "prefixItems",
    "enum",
    "const",
    "oneOf",
    "anyOf",
    "minLength",
    "maxLength",
    "pattern",
    "minimum",
    "maximum",
    "minItems",
    "maxItems",
    "uniqueItems",
    "format",
    "title",
    "description"
  ])
    assert.ok(KEYWORDS.has(k), k);
});
