#!/usr/bin/env node
/* node scripts/check-types.mjs [--update]
   The type check of every file, JavaScript included (tsconfig.json: checkJs, strict). The files that held type errors
   when the check came in are listed in scripts/types-baseline.json with their number of errors; a number may only
   shrink and a file not listed must hold none (scripts/lib/ratchet.mjs).
   A test file is checked with tsconfig.tests.json: the same rules, but a parameter needs no written type. The old
   drives of journeys/seed-drives are not checked; each goes away once a journey covers it. */
import { spawn } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { readFileSync } from "node:fs";
import { compare, ratchet } from "./lib/ratchet.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const TSC = path.join(ROOT, "node_modules/typescript/bin/tsc");

const TEST = /\.(test|spec)\.(m?js|ts)$|(^|\/)tests?\/|^journeys\//;

/** Runs the type check with one settings file.
    @param {string} config
    @returns {Promise<{ config: string, code: number | null, out: string }>} */
const tsc = config =>
  new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [TSC, "-p", config, "--pretty", "false"], { cwd: ROOT });
    let out = "";
    for (const stream of [child.stdout, child.stderr]) stream.setEncoding("utf8").on("data", d => (out += d));
    child.on("error", reject);
    child.on("close", code => resolve({ config, code, out }));
  });

/** @type {{ types: Record<string, number> }} */
const counts = { types: {} };
/** @type {Map<string, string[]>} */
const errorsOf = new Map(); // file -> its error lines
for (const r of await Promise.all([tsc("tsconfig.json"), tsc("tsconfig.tests.json")])) {
  let placed = 0;
  let unplaced = 0;
  for (const line of r.out.split("\n")) {
    const m = /^(.+?)\(\d+,\d+\): error TS\d+:/.exec(line);
    if (m) {
      placed += 1;
      if (TEST.test(m[1]) !== (r.config === "tsconfig.tests.json")) continue;
      counts.types[m[1]] = (counts.types[m[1]] ?? 0) + 1;
      errorsOf.set(m[1], [...(errorsOf.get(m[1]) ?? []), line]);
    } else if (/^error TS\d+:/.test(line)) unplaced += 1;
  }
  if (unplaced || (r.code !== 0 && !placed)) {
    console.log(r.out);
    console.log(`FAIL types: the type check of ${r.config} did not run on the files (see its output above)`);
    process.exit(1);
  }
}
// a file over its allowance: its errors, so the fix needs no second run
const BASELINE = path.join(ROOT, "scripts/types-baseline.json");
if (!process.argv.includes("--update")) {
  let baseline = null;
  try {
    baseline = JSON.parse(readFileSync(BASELINE, "utf8"));
  } catch {}
  if (baseline)
    for (const [, file] of compare(counts, baseline).grew)
      for (const l of errorsOf.get(file) ?? []) console.log(`  ${l}`);
}
const says = { types: "every file passes the type check of tsconfig.json; the files listed may only lose errors" };
// not process.exit: it cuts a long list short when the output is a pipe
process.exitCode = ratchet({
  counts,
  file: BASELINE,
  command: "node scripts/check-types.mjs",
  update: process.argv.includes("--update"),
  says
});
