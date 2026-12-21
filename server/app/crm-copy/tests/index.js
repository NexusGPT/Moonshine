// `node --test server/app/crm-copy/tests/` : since Node 22 a directory given to --test is loaded as a module (its index.js), not searched.
// This file runs each *.test.mjs of the folder in its OWN process (each makes its own scratch database, named by its process id) and
// passes when every one passes. Running one file alone works too: `node --test server/app/crm-copy/tests/small.test.mjs`.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const here = path.dirname(fileURLToPath(import.meta.url));
const files = readdirSync(here)
  .filter(f => f.endsWith(".test.mjs"))
  .sort();

for (const file of files) {
  test(`file ${file}`, async () => {
    const env = { ...process.env };
    delete env.NODE_TEST_CONTEXT; /* else the child's own `--test` is skipped as "recursive" and passes with nothing run */
    const child = spawn(process.execPath, ["--test", path.join(here, file)], {
      stdio: ["ignore", "pipe", "pipe"],
      env
    });
    let out = "";
    child.stdout.on("data", d => {
      out += d;
    });
    child.stderr.on("data", d => {
      out += d;
    });
    const code = await new Promise(resolve => child.on("close", resolve));
    process.stdout.write(
      out
        .split("\n")
        .map(l => `    | ${l}`)
        .join("\n") + "\n"
    );
    assert.equal(code, 0, `${file} failed (exit ${code})`);
    const ran = /^ℹ tests (\d+)$/m.exec(out),
      failed = /^ℹ fail (\d+)$/m.exec(out);
    assert.ok(
      ran && Number(ran[1]) > 0 && failed && Number(failed[1]) === 0,
      `${file}: the child ran ${ran ? ran[1] : "no"} tests`
    );
  });
}
