/* The folder of the step "write-message": both formats are valid, no protected field, every case validates
   against its formats and keeps the prompt's own rules (language unchanged, no brace, subject by channel, length). */
import test from "node:test";
import assert from "node:assert/strict";
import { readStep } from "../../../server/ai/step.ts";

/* A small JSON-schema check: type (or list of types), enum, required, properties, additionalProperties:false,
   items, minLength, minimum, pattern. Returns a list of problems. */
function check(schema, v, at = "$") {
  const bad: string[] = [];
  const types = schema.type === undefined ? null : [].concat(schema.type);
  const typeOf = x => (x === null ? "null" : Array.isArray(x) ? "array" : Number.isInteger(x) ? "integer" : typeof x);
  if (types && !types.some(t => t === typeOf(v) || (t === "number" && typeof v === "number")))
    return [`${at}: type ${typeOf(v)}`];
  if (schema.enum && !schema.enum.includes(v)) bad.push(`${at}: not in enum`);
  if (typeof v === "string") {
    if (schema.minLength !== undefined && v.length < schema.minLength) bad.push(`${at}: too short`);
    if (schema.pattern && !new RegExp(schema.pattern).test(v)) bad.push(`${at}: pattern`);
  }
  if (typeof v === "number" && schema.minimum !== undefined && v < schema.minimum) bad.push(`${at}: below minimum`);
  if (Array.isArray(v) && schema.items) v.forEach((x, i) => bad.push(...check(schema.items, x, `${at}[${i}]`)));
  if (v && typeof v === "object" && !Array.isArray(v)) {
    for (const k of schema.required ?? []) if (!(k in v)) bad.push(`${at}.${k}: required`);
    for (const [k, x] of Object.entries(v)) {
      if (schema.properties?.[k]) bad.push(...check(schema.properties[k], x, `${at}.${k}`));
      else if (schema.additionalProperties === false) bad.push(`${at}.${k}: not allowed`);
    }
  }
  return bad;
}

const step = readStep("write-message");
const words = t => t.split(/\s+/).filter(Boolean).length;

test("the folder reads: prompt, two formats, at least 6 cases", () => {
  assert.ok(step.prompt.length > 1000);
  assert.equal(step.inputSchema.type, "object");
  assert.equal(step.outputSchema.type, "object");
  assert.ok(step.cases.length >= 6, `${step.cases.length} cases`);
});

test("the formats name the fields of the prompt", () => {
  for (const k of [
    "template",
    "step",
    "language",
    "channel",
    "person",
    "role",
    "sector",
    "criteria",
    "signature",
    "today"
  ])
    assert.ok(step.inputSchema.properties?.[k], `input.${k}`);
  assert.deepEqual([...step.outputSchema.required].sort(), ["language", "subject", "text"]);
});

test("the cases span the languages, channels, steps and template cases the screens send", () => {
  const ins = step.cases.map(c => c.input);
  for (const l of ["nl", "en", "fr"])
    assert.ok(
      ins.some(i => i.language === l),
      `language ${l}`
    );
  for (const ch of ["LinkedIn", "InMail", "email"])
    assert.ok(
      ins.some(i => i.channel === ch),
      `channel ${ch}`
    );
  assert.ok(ins.some(i => i.step === 1) && ins.some(i => i.step >= 2), "first message and follow-up");
  assert.ok(new Set(ins.map(i => i.template.case)).size >= 3, "three template cases");
});

for (const c of step.cases) {
  test(`case ${c.name}: formats and the prompt's rules`, () => {
    assert.deepEqual(check(step.inputSchema, c.input), []);
    assert.deepEqual(check(step.outputSchema, c.expected), []);
    const { input: i, expected: e } = c;
    assert.equal(e.language, i.language);
    assert.ok(!/[{}]/.test(e.text) && !/[{}]/.test(e.subject ?? ""), "no brace");
    if (i.signature) assert.ok(!e.text.includes(i.signature.split("\n")[0]), "no signature in the text");
    if (i.channel === "LinkedIn") assert.equal(e.subject, null);
    else {
      const n = words(e.subject ?? "");
      assert.ok(n >= 3 && n <= 9, `subject of ${n} words`);
    }
    const limit = i.step === 1 ? (i.channel === "email" ? 120 : 90) : 50;
    assert.ok(words(e.text) <= limit, `${words(e.text)} words over ${limit}`);
  });
}
