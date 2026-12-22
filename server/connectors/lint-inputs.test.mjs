/* The protected-attribute lint on output formats: a protected name in an output is allowed only as a closed list of
   fixed words (where a criterion comes from, say); an open field is still flagged; inputs are linted as before. */

import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { lintJsonSchema } from "./lint-inputs.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const withOrigin = origin => ({
  type: "object",
  properties: { criteria: { type: "array", items: { type: "object", properties: { origin }, required: ["origin"] } } }
});

test("inputs: origin is flagged, even as a closed list of words", () => {
  assert.deepEqual(lintJsonSchema(withOrigin({ type: "string", enum: ["stated", "assumed"] })), ["criteria.origin"]);
  assert.deepEqual(lintJsonSchema(withOrigin({ type: "string" })), ["criteria.origin"]);
});

test("outputs: a closed list of fixed words passes, an open field or a number is flagged", () => {
  const out = s => lintJsonSchema(s, [], { output: true });
  assert.deepEqual(out(withOrigin({ type: "string", enum: ["stated", "assumed"] })), []);
  assert.deepEqual(out(withOrigin({ enum: ["said", "added"] })), []);
  assert.deepEqual(out(withOrigin({ type: "string" })), ["criteria.origin"]);
  assert.deepEqual(out({ properties: { age: { type: "integer" } } }), ["age"]);
  assert.deepEqual(out({ properties: { age: { enum: [30, 40] } } }), ["age"]);
  assert.deepEqual(out({ properties: { gender: { type: "string" } }, required: ["gender"] }), ["gender"]);
  assert.deepEqual(out({ required: ["birthdate"] }), ["birthdate"]);
});

test("node server/connectors/lint-inputs.mjs ai-steps passes", () => {
  const r = spawnSync(process.execPath, ["server/connectors/lint-inputs.mjs", "ai-steps"], {
    cwd: ROOT,
    encoding: "utf8"
  });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stdout.trim(), /^lint-inputs: ok, 18 schema files and \d+ contracts read$/);
});

test("the planted input field gender is still caught", () => {
  const r = spawnSync(
    process.execPath,
    ["server/connectors/lint-inputs.mjs", "server/connectors/fixtures/lint-planted"],
    { cwd: ROOT, encoding: "utf8" }
  );
  assert.equal(r.status, 1);
  assert.match(r.stdout, /person\.gender is a protected field/);
});
