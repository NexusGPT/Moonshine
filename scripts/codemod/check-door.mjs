#!/usr/bin/env node
// check-door: every name a file imports from src/contracts/crm-connector.mjs is exported there and defined.
//   node scripts/codemod/check-door.mjs        prints one line per problem, then "door: names N, problems M"; exit 1 on a problem
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const door = await import(pathToFileURL(join(REPO, "src/contracts/crm-connector.mjs")).href);
const files = execFileSync("git", ["-C", REPO, "grep", "-l", "crm-connector.mjs", "--", "*.mjs", "*.js"], {
  encoding: "utf8"
})
  .split("\n")
  .filter(Boolean);
const names = new Set();
let problems = 0;
for (const f of files) {
  const src = readFileSync(join(REPO, f), "utf8");
  for (const m of src.matchAll(/import\s*\{([^}]*)\}\s*from\s*["'][^"']*crm-connector\.mjs["']/g)) {
    for (const part of m[1]
      .split(",")
      .map(s => s.trim())
      .filter(Boolean))
      names.add([part.split(/\s+as\s+/)[0], f]);
  }
}
const seen = new Set();
for (const [n, f] of names) {
  if (n in door && door[n] !== undefined) {
    seen.add(n);
    continue;
  }
  problems++;
  console.log(`missing: ${n} (imported by ${f})`);
}
console.log(`door: names ${seen.size}, problems ${problems}`);
process.exitCode = problems ? 1 : 0;
