/* node --test ai-steps/read-reply/cases/cases.test.ts
   The folder's formats and cases hold the prompt's closed lists: every input fits input.schema.json, every
   expected output fits output.schema.json and the kind -> action table of prompt.md, and the cases are invented. */

import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { readStep } from "../../../server/ai/step.ts";

const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const people = JSON.parse(readFileSync(path.join(dir, "../../sample/invented-names.json"), "utf8")).people;
const companies = JSON.parse(readFileSync(path.join(dir, "../../sample/invented-names.json"), "utf8")).names;

const KINDS = [
  "stop",
  "auto_reply",
  "first_contact",
  "wrong_person",
  "question",
  "interested",
  "not_now",
  "not_interested",
  "unclear"
];
const ALLOWED = {
  stop: ["stop"],
  auto_reply: ["wait", "fix_record"],
  first_contact: ["answer", "propose_call", "send_details", "add_to_need"],
  wrong_person: ["fix_record"],
  question: ["answer"],
  interested: ["review_cv", "prepare_meeting", "propose_call", "send_details"],
  not_now: ["wait"],
  not_interested: ["close"],
  unclear: ["read_yourself"]
};
const NULL_DATE = ["stop", "close", "read_yourself", "fix_record", "add_to_need"];

/* a small checker for the subset of JSON schema these two files use */
function check(schema, v, at, errs) {
  if (schema.enum && !schema.enum.includes(v)) errs.push(`${at}: ${JSON.stringify(v)} is not in the enum`);
  const types: string[] = [].concat(schema.type ?? []);
  if (types.length) {
    const t = v === null ? "null" : Array.isArray(v) ? "array" : typeof v;
    if (!types.includes(t)) {
      errs.push(`${at}: ${t} is not ${types.join("|")}`);
      return;
    }
  }
  if (typeof v === "string") {
    if (schema.maxLength != null && v.length > schema.maxLength) errs.push(`${at}: longer than ${schema.maxLength}`);
    if (schema.pattern && !new RegExp(schema.pattern).test(v)) errs.push(`${at}: does not match ${schema.pattern}`);
  }
  if (Array.isArray(v) && schema.items) v.forEach((x, i) => check(schema.items, x, `${at}[${i}]`, errs));
  if (v && typeof v === "object" && !Array.isArray(v) && schema.properties) {
    for (const k of schema.required ?? []) if (!(k in v)) errs.push(`${at}.${k}: missing`);
    for (const [k, x] of Object.entries(v)) {
      if (schema.properties[k]) check(schema.properties[k], x, `${at}.${k}`, errs);
      else if (schema.additionalProperties === false) errs.push(`${at}.${k}: not allowed`);
    }
  }
}

let step;
test("the folder reads", () => {
  step = readStep("read-reply");
  assert.ok(step.cases.length >= 6, "at least 6 cases");
});

test("every input fits input.schema.json and every expected fits output.schema.json", () => {
  for (const c of step.cases) {
    const errs = [];
    check(step.inputSchema, c.input, "input", errs);
    check(step.outputSchema, c.expected, "expected", errs);
    assert.deepEqual(errs, [], c.name);
  }
});

test("each expected reading follows the kind -> action table, the need, the date and the text rules", () => {
  for (const c of step.cases) {
    const { kind, need_id, next_step: n, language } = c.expected;
    assert.ok(ALLOWED[kind]?.includes(n.action), `${c.name}: ${n.action} is not allowed for ${kind}`);
    assert.ok(need_id === null || c.input.needs.some(x => x.id === need_id), `${c.name}: need_id is not in needs`);
    if (!c.input.needs.length) assert.equal(need_id, null, c.name);
    assert.ok(
      n.text.length <= 120 && /^[A-Z][a-z]+[ :]/.test(n.text),
      `${c.name}: text is verb-first and at most 120 characters`
    );
    if (NULL_DATE.includes(n.action)) assert.equal(n.date, null, c.name);
    if (n.date !== null) assert.ok(n.date >= c.input.today, `${c.name}: date is on or after today`);
    for (const need of c.input.needs)
      assert.ok(!n.text.includes(need.client) && !n.text.includes(need.id), `${c.name}: text names a client or an id`);
    if (c.input.thread.every(m => m.from !== "us") && kind !== "stop" && kind !== "auto_reply")
      assert.equal(kind, "first_contact", c.name);
    assert.ok(["fr", "nl", "en", "other", null].includes(language), c.name);
  }
});

test("the cases cover every kind and use invented people and companies only", () => {
  const kinds = new Set(step.cases.map(c => c.expected.kind));
  for (const k of KINDS) assert.ok(kinds.has(k), `no case for ${k}`);
  const texts = readdirSync(path.join(dir, "cases"))
    .filter(f => f.endsWith(".json"))
    .map(f => readFileSync(path.join(dir, "cases", f), "utf8"))
    .join("\n");
  for (const m of texts.matchAll(/"client":\s*"([^"]+)"/g))
    assert.ok(companies.includes(m[1]), `${m[1]} is not an invented company`);
  for (const m of texts.matchAll(/\b[A-Z][a-z]+ [A-Z][a-z]+(?= *(?:\\n|"))/g))
    if (people.some(p => p.split(" ")[0] === m[0].split(" ")[0]))
      assert.ok(people.includes(m[0]), `${m[0]} is not an invented person`);
  assert.ok(!/@(?!example\.invalid)/.test(texts), "an address that is not on example.invalid");
});

test("no case input carries a protected field or a picture", () => {
  for (const c of step.cases)
    assert.deepEqual(Object.keys(c.input).sort(), ["channel", "files", "needs", "reply", "thread", "today"], c.name);
});
