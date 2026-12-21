/* The root scripts of the contracts, run as a person runs them: scripts/check-invented.mjs (the invented names) and
   scripts/verify-index.mjs (the indexes of the shared folders). The planted record is invented test data. */

import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync, readdirSync, existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const run = (...args) => {
  const r = spawnSync(process.execPath, args, { cwd: ROOT, encoding: "utf8" });
  return { code: r.status, out: (r.stdout + r.stderr).trim() };
};

test("check-invented: the planted record's name is not in the list: exit 1 naming it", () => {
  const r = run("scripts/check-invented.mjs", "scripts/fixtures/check-invented/planted-name");
  assert.equal(r.code, 1);
  assert.equal(
    r.out,
    "scripts/fixtures/check-invented/planted-name/record.json: person.name = Zorvanth Pellucid is not in sample/invented-names.json"
  );
});

test("check-invented: sample/ holds only invented names: exit 0", () => {
  const r = run("scripts/check-invented.mjs", "sample");
  assert.equal(r.code, 0, r.out);
  assert.match(r.out, /^check-invented: ok, \d+ files, \d+ names read$/);
});

test("the roster: 10 invented people, each from the list, each e-mail on example.test", () => {
  const list = JSON.parse(readFileSync(path.join(ROOT, "sample/invented-names.json"), "utf8"));
  const roster = JSON.parse(readFileSync(path.join(ROOT, "sample/roster.json"), "utf8"));
  assert.equal(roster.people.length, 10);
  for (const p of roster.people) {
    assert.ok(list.people.includes(p.name), p.name);
    assert.ok(list.names.includes(p.company), p.company);
    assert.match(p.email, /@example\.test$/);
  }
});

/* a public copy holds neither docs/verify nor docs/surfaces: no index to check there */
test("verify-index: each index lists every .md of its folder, and --check finds them up to date", {
  skip: !existsSync(path.join(ROOT, "docs/verify"))
}, () => {
  assert.equal(
    run("scripts/verify-index.mjs", "--check").code,
    0,
    "the indexes are up to date (--check writes nothing, so no other test sees a file change)"
  );
  for (const folder of ["docs/verify", "docs/surfaces"]) {
    const files = readdirSync(path.join(ROOT, folder)).filter(f => f.endsWith(".md") && f !== "INDEX.md");
    const index = readFileSync(path.join(ROOT, folder, "INDEX.md"), "utf8");
    for (const f of files) assert.ok(index.includes(`- [${f}](${f}): `), `${folder}/INDEX.md lists ${f}`);
  }
  const c = run("scripts/verify-index.mjs", "--check");
  assert.equal(c.code, 0, c.out);
});
