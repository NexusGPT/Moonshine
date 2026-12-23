// node --test journeys/seed-drives/tests-md.test.ts
// docs/TESTS.md holds one line per carried script (every .mjs and .ts of this folder and of _vendor-live, but this file and the runner) and
// each line ends in exactly one outcome: "green", "dropped: <reason>" or "todo: <todo id>". No line says red.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const SELF = new Set(["run-sample.mjs", "tests-md.test.ts"]);
const scripts = [
  ...fs.readdirSync(here).filter(f => /\.(mjs|ts)$/.test(f) && !SELF.has(f)),
  ...fs
    .readdirSync(path.join(here, "_vendor-live"))
    .filter(f => f.endsWith(".mjs"))
    .map(f => "_vendor-live/" + f)
].sort();
const lines = fs.existsSync(path.join(here, "../../docs/TESTS.md"))
  ? fs.readFileSync(path.join(here, "../../docs/TESTS.md"), "utf8").split("\n").filter(Boolean)
  : [];
const parse = l => /^(\S+) \| (green|dropped: .+|todo: [a-z0-9-]+)$/.exec(l);

test("docs/TESTS.md has one line per carried script", () => {
  assert.ok(lines.length > 0, "docs/TESTS.md is missing or empty");
  // The public copy keeps explanations for scripts retired in favour of journeys.
  const inventory = lines.map(l => parse(l)?.[1]);
  assert.equal(new Set(inventory).size, inventory.length, "duplicate script");
  const carried = lines.filter((line, i) => scripts.includes(inventory[i]) || !line.includes(" | dropped: "));
  assert.deepEqual(
    carried.map(line => parse(line)?.[1]),
    scripts
  );
});

test("every line has exactly one of the three outcomes", () => {
  for (const l of lines) assert.ok(parse(l), "no outcome in: " + l);
});

test("no line says red", () => {
  assert.equal(lines.filter(l => /\bred\b/i.test(l)).length, 0);
});

test("every todo id of a line is described in the lane notes", () => {
  const notes = fs.readFileSync(path.join(here, "../../docs/guides/seed-drives.md"), "utf8");
  for (const l of lines) {
    const m = /todo: ([a-z0-9-]+)$/.exec(l);
    if (m) assert.ok(notes.includes("`" + m[1] + "`"), m[1] + " is not described in docs/guides/seed-drives.md");
  }
});
