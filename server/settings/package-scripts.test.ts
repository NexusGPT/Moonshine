/* The script lines of package.json: `pnpm run up` is the one-command start (scripts/up.ts); `pnpm test` runs the tests of
   the brand, the sample data and the root scripts too; every file a script line names exists. */

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const { scripts }: { scripts: { [name: string]: string } } = JSON.parse(
  readFileSync(path.join(ROOT, "package.json"), "utf8")
);

test("pnpm run up runs the one-command start", () => {
  assert.equal(scripts.up, "node scripts/up.ts");
});

test("pnpm test runs the brand's, the sample data's and the root scripts' tests", () => {
  for (const glob of ["'brand/**/*.test.ts'", "'sample/**/*.test.ts'", "'scripts/*.test.ts'"])
    assert.ok(scripts.test.includes(glob), glob);
});

test("every file a script line names exists", () => {
  for (const [name, line] of Object.entries(scripts)) {
    for (const f of line.split(/\s+/).filter(w => /^[\w./-]+\.(ts|mjs|js)$/.test(w)))
      assert.ok(existsSync(path.join(ROOT, f)), `${name}: ${f}`);
  }
});
