/* The folder of the step "check a rule": the formats are valid, every case fits them, the cases follow the prompt's rules.
   Run: node --test ai-steps/check-rule/cases/folder.test.mjs  (reads files only, calls nothing) */
import test from "node:test";
import assert from "node:assert/strict";
import { readStep } from "../../../server/ai/step.mjs";

/** A small checker of the JSON-schema words these two formats use. Returns a list of faults. */
function check(schema, v, at = "$", root = schema) {
  if (schema.$ref) return check(root.$defs[schema.$ref.split("/").pop()], v, at, root);
  const bad = [];
  const types = [].concat(schema.type ?? []);
  const kind = x => (x === null ? "null" : Array.isArray(x) ? "array" : Number.isInteger(x) ? "integer" : typeof x);
  if (types.length && !types.some(t => t === kind(v) || (t === "number" && kind(v) === "integer")))
    return [`${at}: is ${kind(v)}, not ${types.join("|")}`];
  if (schema.enum && !schema.enum.includes(v)) bad.push(`${at}: not one of ${schema.enum.join(", ")}`);
  if (typeof v === "string") {
    if (schema.minLength != null && v.length < schema.minLength) bad.push(`${at}: too short`);
    if (schema.maxLength != null && v.length > schema.maxLength) bad.push(`${at}: too long`);
    if (schema.pattern && !new RegExp(schema.pattern).test(v)) bad.push(`${at}: pattern`);
  }
  if (Array.isArray(v)) {
    if (schema.maxItems != null && v.length > schema.maxItems) bad.push(`${at}: more than ${schema.maxItems} items`);
    if (schema.items) v.forEach((x, i) => bad.push(...check(schema.items, x, `${at}[${i}]`, root)));
  }
  if (kind(v) === "object") {
    for (const k of schema.required ?? []) if (!(k in v)) bad.push(`${at}: no ${k}`);
    for (const [k, x] of Object.entries(v)) {
      if (schema.properties?.[k]) bad.push(...check(schema.properties[k], x, `${at}.${k}`, root));
      else if (schema.additionalProperties === false) bad.push(`${at}: key ${k} is not in the format`);
    }
  }
  return bad;
}

const step = readStep("check-rule");

test("the formats read, and the folder holds at least 6 cases", () => {
  assert.equal(step.inputSchema.type, "object");
  assert.equal(step.outputSchema.type, "object");
  assert.ok(step.cases.length >= 6, `${step.cases.length} cases`);
});

test("every case fits the input and the output format", () => {
  for (const c of step.cases) {
    assert.deepEqual(check(step.inputSchema, c.input), [], `input of ${c.name}`);
    assert.deepEqual(check(step.outputSchema, c.expected), [], `expected of ${c.name}`);
  }
});

test("a format refuses a wrong shape", () => {
  assert.notDeepEqual(check(step.inputSchema, { text: "x", kind: "maybe", name: "", today: "2026-12-09" }), []);
  assert.notDeepEqual(check(step.inputSchema, { text: "x", kind: null, name: "", today: "2026-12-09", age: 30 }), []);
  assert.notDeepEqual(check(step.outputSchema, { must_match: [], must_not_match: [], reasoning: "x" }), []);
  assert.notDeepEqual(
    check(step.outputSchema, { must_match: [{ label: "a", profile: { name: "x" } }], must_not_match: [] }),
    []
  );
});

test("the cases follow the prompt: unique labels, at most 12 a list, no later year than today, no protected key", () => {
  for (const c of step.cases) {
    const year = Number(c.input.today.slice(0, 4));
    const all = [...c.expected.must_match, ...c.expected.must_not_match];
    const labels = all.map(x => x.label);
    assert.equal(new Set(labels).size, labels.length, `labels of ${c.name}`);
    for (const x of all)
      for (const p of x.profile.positions) {
        assert.ok(p.from <= year && p.to <= year, `${c.name}: a year after today in "${x.label}"`);
        assert.ok(p.from <= p.to, `${c.name}: from after to`);
      }
    for (const x of all)
      assert.ok(
        x.profile.education.every(e => e.school === null),
        `${c.name}: a school is named`
      );
  }
});

test("the cases span the shapes the screens send", () => {
  const has = f => step.cases.some(f);
  assert.ok(has(c => c.input.kind === "must"));
  assert.ok(has(c => c.input.kind === "nice"));
  assert.ok(has(c => c.input.kind === null));
  assert.ok(
    has(c => c.expected.must_match.length === 0 && c.expected.must_not_match.length === 0),
    "a text with nothing showable"
  );
  assert.ok(
    has(c => c.expected.must_not_match.length === 0 && c.expected.must_match.length > 0),
    "a judgement"
  );
  assert.ok(
    has(c => c.input.name === ""),
    "an empty name"
  );
});
