#!/usr/bin/env node
/* node scripts/verify-index.mjs [--check]
   Writes docs/verify/INDEX.md and docs/surfaces/INDEX.md: one line per .md file of the folder (INDEX.md itself left
   out), sorted by name, with the file's last line that is not empty. The two folders are shared: any lane adds a file
   there; this script is what lists them. --check writes nothing and exits 1 when an index is not what it would write. */

import { readdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const FOLDERS = [
  ["docs/verify", "The proofs of the verify lanes: one file per lane, its last line is its result."],
  ["docs/surfaces", "The surfaces of the app: one file per screen, its last line is its state."]
];

export function indexOf(/** @type {string} */ folder, /** @type {string} */ words) {
  const dir = path.join(ROOT, folder);
  const files = existsSync(dir)
    ? readdirSync(dir)
        .filter(f => f.endsWith(".md") && f !== "INDEX.md")
        .sort()
    : [];
  const lines = files.map(f => {
    const last =
      readFileSync(path.join(dir, f), "utf8")
        .split("\n")
        .map(l => l.trim())
        .filter(Boolean)
        .at(-1) ?? "(empty)";
    return `- [${f}](${f}): ${last}`;
  });
  return {
    files,
    text: `# ${folder}/INDEX.md\n\nWritten by scripts/verify-index.mjs; do not edit by hand. ${words}\n\n${lines.join("\n")}\n`
  };
}

const check = process.argv.includes("--check");
let stale = 0;
for (const [folder, words] of FOLDERS) {
  const { files, text } = indexOf(folder, words);
  const target = path.join(ROOT, folder, "INDEX.md");
  if (check) {
    const same = existsSync(target) && readFileSync(target, "utf8") === text;
    if (!same) stale++;
    console.log(`${folder}/INDEX.md: ${same ? "up to date" : "not up to date"} (${files.length} files)`);
  } else {
    writeFileSync(target, text);
    console.log(`wrote ${folder}/INDEX.md: ${files.length} files`);
  }
}
if (stale) process.exit(1);
