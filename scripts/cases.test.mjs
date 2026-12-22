/* node scripts/cases.mjs --check-folder <step>: each of the nine step folders holds (fails by the step's name when
   one breaks), and a planted fault in a scratch copy of a step is caught and names its case. Invented data only. */

import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
import { STEPS } from "./lib/steps.mjs";

/** @param {string[]} args @param {{ [name: string]: string }} [extraEnv] */
const run = (args, extraEnv = {}) => {
  const env = { ...process.env, ...extraEnv };
  delete env.MOONSHINE_SETTINGS;
  const r = spawnSync(process.execPath, ["scripts/cases.mjs", ...args], { cwd: ROOT, env, encoding: "utf8" });
  return { code: r.status, out: (r.stdout + r.stderr).trim(), lines: (r.stdout + r.stderr).trim().split("\n") };
};

for (const step of STEPS) {
  test(`--check-folder ${step}: the folder holds`, () => {
    const r = run(["--check-folder", step]);
    assert.equal(r.code, 0, `step ${step} folder is broken:\n${r.out}`);
    assert.match(r.lines.at(-1) ?? "", new RegExp(`^${step}: folder ok, (\\d+) of \\1 cases hold$`));
  });
}

test("--check-folder of the fixture step: one line per case and the total", () => {
  const r = run(["--check-folder", "fixture-echo"]);
  assert.equal(r.code, 0, r.out);
  assert.deepEqual(r.lines, [
    "prompt.md: present",
    "input.schema.json: a JSON Schema, no protected field",
    "output.schema.json: a JSON Schema",
    "ok    case a-sentence",
    "ok    case empty-text",
    "ok    case one-word",
    "fixture-echo: folder ok, 3 of 3 cases hold"
  ]);
});

test("--check-folder of an unknown step exits 1", () => {
  const r = run(["--check-folder", "no-such-step"]);
  assert.equal(r.code, 1);
  assert.match(r.out, /no folder ai-steps\/no-such-step\//);
});

test("a planted fault in a scratch copy (a wrong type, a missing required field) exits 1 and names the case", () => {
  const dir = mkdtempSync(path.join(tmpdir(), "ms-wire-ai-"));
  try {
    const copy = path.join(dir, "fixture-echo");
    cpSync(path.join(ROOT, "server/ai/fixtures/fixture-echo"), copy, { recursive: true });
    writeFileSync(
      path.join(copy, "cases/one-word.json"),
      JSON.stringify({ input: { text: 7 }, expected: { echo: "x" } })
    );
    const c = JSON.parse(readFileSync(path.join(copy, "cases/empty-text.json"), "utf8"));
    writeFileSync(path.join(copy, "cases/empty-text.json"), JSON.stringify({ input: c.input, expected: {} }));
    const r = run(["--check-folder", copy]);
    assert.equal(r.code, 1, r.out);
    assert.match(r.out, /FAIL  case one-word: input: text: is integer, the format wants string/);
    assert.match(r.out, /FAIL  case empty-text: expected: \(root\): required echo is missing/);
    assert.match(r.lines.at(-1) ?? "", /^fixture-echo: folder broken, 1 of 3 cases hold$/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("an input format with a person's picture (photo) or birth date fails the folder by name", () => {
  for (const field of ["photo", "profilePicture", "birth_date"]) {
    const dir = mkdtempSync(path.join(tmpdir(), "ms-wire-ai-"));
    try {
      const copy = path.join(dir, "fixture-echo");
      cpSync(path.join(ROOT, "server/ai/fixtures/fixture-echo"), copy, { recursive: true });
      const s = JSON.parse(readFileSync(path.join(copy, "input.schema.json"), "utf8"));
      s.properties[field] = { type: "string" };
      writeFileSync(path.join(copy, "input.schema.json"), JSON.stringify(s));
      const r = run(["--check-folder", copy]);
      assert.equal(r.code, 1, r.out);
      assert.match(r.out, new RegExp(`input\\.schema\\.json has a protected field \\(${field}\\)`));
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }
});

test("a format with an unknown keyword fails the folder by name", () => {
  const dir = mkdtempSync(path.join(tmpdir(), "ms-wire-ai-"));
  try {
    const copy = path.join(dir, "fixture-echo");
    cpSync(path.join(ROOT, "server/ai/fixtures/fixture-echo"), copy, { recursive: true });
    const s = JSON.parse(readFileSync(path.join(copy, "output.schema.json"), "utf8"));
    s.dependentRequired = {};
    writeFileSync(path.join(copy, "output.schema.json"), JSON.stringify(s));
    const r = run(["--check-folder", copy]);
    assert.equal(r.code, 1, r.out);
    assert.match(r.out, /output\.schema\.json: \(root\): the keyword dependentRequired is not known to the checker/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
