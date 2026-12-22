#!/usr/bin/env node
/* node scripts/check-lint.mjs [--update]
   Biome's lint (biome.json: the recommended rules) on every file. The findings each file held when the lint came in
   are listed per rule in scripts/lint-baseline.json; a count may only shrink and a file not listed must hold none
   (scripts/lib/ratchet.mjs). The formatting is checked whole by `biome format .`, with no baseline. */
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
/** @import { Counts } from "./lib/ratchet.mjs" */
import { ratchet } from "./lib/ratchet.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const BIOME = path.join(ROOT, "node_modules/@biomejs/biome/bin/biome");

const r = spawnSync(process.execPath, [BIOME, "lint", "--reporter=json", "--max-diagnostics=none", "."], {
  cwd: ROOT,
  encoding: "utf8",
  maxBuffer: 1 << 28
});
let report;
try {
  report = JSON.parse(r.stdout);
} catch {
  console.log(r.stdout, r.stderr);
  console.log("FAIL lint: Biome gave no report (see its output above)");
  process.exit(1);
}
if (report.summary?.diagnosticsNotPrinted) {
  console.log(`FAIL lint: Biome left ${report.summary.diagnosticsNotPrinted} findings out of its report`);
  process.exit(1);
}
/** @type {Counts} */
const counts = {};
for (const d of report.diagnostics ?? []) {
  const file = typeof d.location?.path === "string" ? d.location.path : d.location?.path?.file;
  if (!file || d.severity === "info" || d.severity === "information") continue;
  const group = d.category ?? "lint";
  counts[group] ??= {};
  counts[group][file] = (counts[group][file] ?? 0) + 1;
}
process.exit(
  ratchet({
    counts,
    file: path.join(ROOT, "scripts/lint-baseline.json"),
    command: "node scripts/check-lint.mjs",
    update: process.argv.includes("--update")
  })
);
