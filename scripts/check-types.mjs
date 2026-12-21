#!/usr/bin/env node
/* node scripts/check-types.mjs [--update]
   The type check of every file, JavaScript included (tsconfig.json: checkJs, strict). The files that held type errors
   when the check came in are listed in scripts/types-baseline.json with their number of errors; a number may only
   shrink and a file not listed must hold none (scripts/lib/ratchet.mjs). */
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { ratchet } from "./lib/ratchet.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const TSC = path.join(ROOT, "node_modules/typescript/bin/tsc");

const r = spawnSync(process.execPath, [TSC, "-p", "tsconfig.json", "--pretty", "false"], {
  cwd: ROOT,
  encoding: "utf8",
  maxBuffer: 1 << 28,
});
const counts = { types: {} };
let unplaced = 0;
for (const line of r.stdout.split("\n")) {
  const m = /^(.+?)\(\d+,\d+\): error TS\d+:/.exec(line);
  if (m) counts.types[m[1]] = (counts.types[m[1]] ?? 0) + 1;
  else if (/^error TS\d+:/.test(line)) unplaced += 1;
}
if (r.error || unplaced || (r.status !== 0 && !Object.keys(counts.types).length)) {
  console.log(r.stdout, r.stderr, r.error ?? "");
  console.log("FAIL types: the type check did not run on the files (see its output above)");
  process.exit(1);
}
const says = { types: "every file passes the type check of tsconfig.json; the files listed may only lose errors" };
process.exit(
  ratchet({
    counts,
    file: path.join(ROOT, "scripts/types-baseline.json"),
    command: "node scripts/check-types.mjs",
    update: process.argv.includes("--update"),
    says,
  }),
);
