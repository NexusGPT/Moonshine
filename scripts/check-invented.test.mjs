/* scripts/check-invented.mjs tells a person's or a company's name from a value's name by where it sits:
   a `name` in an object under a list of values (languages, skills, factors, searches, sequences) is the value's
   own name and is not checked; a `name` anywhere else is a person or a company and must be in the list.
   The records below are invented test data, written to a temporary folder at run time. */

import { test, after } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, readFileSync, realpathSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const LIST = JSON.parse(readFileSync(path.join(ROOT, "sample/invented-names.json"), "utf8"));
const PERSON = LIST.people[0],
  COMPANY = LIST.names[0];
// the real path: on macOS the temp folder is a link, and the check prints paths from the folder it runs in
const TMP = realpathSync(mkdtempSync(path.join(os.tmpdir(), "check-invented-")));
after(() => rmSync(TMP, { recursive: true, force: true }));

let n = 0;
function check(record) {
  const dir = path.join(TMP, `case-${++n}`);
  mkdirSync(dir);
  writeFileSync(path.join(dir, "reply.json"), JSON.stringify({ note: "Invented test data.", ...record }, null, 2));
  const r = spawnSync(process.execPath, [path.join(ROOT, "scripts/check-invented.mjs"), dir], {
    cwd: dir,
    encoding: "utf8"
  });
  return { code: r.status, out: (r.stdout + r.stderr).trim() };
}

test("a recorded reply with languages and skills called by their names passes", () => {
  const r = check({
    person: {
      name: PERSON,
      company: COMPANY,
      languages: [{ name: "Dutch", proficiency: "native" }, { name: "English" }],
      skills: [{ name: "Payroll" }, { name: "Excel" }]
    }
  });
  assert.equal(r.code, 0, r.out);
  assert.match(r.out, /^check-invented: ok, 1 files, \d+ names read$/);
});

test("the names of factors, searches and sequences are values' names and pass", () => {
  const r = check({
    factors: [{ name: "Years in the role" }],
    searches: [{ name: "Finance leads in the north" }],
    sequences: [{ name: "First contact, three steps" }]
  });
  assert.equal(r.code, 0, r.out);
});

test("a real-looking person name in a recorded reply still fails, beside languages that pass", () => {
  const r = check({ person: { name: "Hendrik Vos", languages: [{ name: "Dutch" }] } });
  assert.equal(r.code, 1);
  assert.equal(r.out, "reply.json: person.name = Hendrik Vos is not in sample/invented-names.json");
});

test("a person's name in a list of people, and a company under a skill, still fail", () => {
  const r = check({ people: [{ name: "Hendrik Vos", skills: [{ name: "Payroll", company: "Vos Holding" }] }] });
  assert.equal(r.code, 1);
  assert.deepEqual(r.out.split("\n"), [
    "reply.json: people.0.name = Hendrik Vos is not in sample/invented-names.json",
    "reply.json: people.0.skills.0.company = Vos Holding is not in sample/invented-names.json"
  ]);
});

test("a name directly under a values key that is not a list of objects is still checked", () => {
  const r = check({ languages: { name: "Hendrik Vos" } });
  assert.equal(r.code, 1);
  assert.equal(r.out, "reply.json: languages.name = Hendrik Vos is not in sample/invented-names.json");
});
