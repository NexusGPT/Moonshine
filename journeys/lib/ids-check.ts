#!/usr/bin/env node
/* Checks journeys/ids.json: every range is two whole numbers with from <= to, no key is written
   twice, no two ranges overlap (the duplicates), every journey of docs/JOURNEYS.md (or of journeys/steps.json where that
   file is absent) has its range.
   With --used <file> (written by the allocator when JOURNEYS_IDS_USED is set), also checks that no
   number was handed out twice and that each lies in the range of its key.
   The last line is "ids-check: <n> ranges, <d> duplicates". Exit 0 when d is 0 and nothing else is wrong, else 1. */

import { readFileSync } from "node:fs";
import { readJourneySource } from "../../scripts/journey-steps.ts";
import path from "node:path";
import { IDS_FILE, loadRanges } from "./ids.ts";

const args = process.argv.slice(2);
const file = args.includes("--file") ? args[args.indexOf("--file") + 1] : IDS_FILE;
const usedFile = args.includes("--used") ? args[args.indexOf("--used") + 1] : null;

const problems: string[] = [];
let duplicates = 0;

const raw = readFileSync(file, "utf8");
const doc = JSON.parse(raw);

// a key written twice in the same object is silently merged by JSON.parse: count those from the text
for (const section of ["ranges", "seams"]) {
  const body = doc[section] ? raw.slice(raw.indexOf(`"${section}"`)) : "";
  const keys = [...body.matchAll(/^\s{4}"([^"]+)":\s*\{/gm)].map(m => m[1]);
  const seen = new Set();
  for (const k of keys) {
    if (seen.has(k)) {
      duplicates += 1;
      problems.push(`duplicate key "${k}" in ${section}`);
    }
    seen.add(k);
  }
}

const ranges = loadRanges(file);
for (const r of ranges) {
  if (!Number.isInteger(r.from) || !Number.isInteger(r.to) || r.from > r.to)
    problems.push(`range ${r.key}: from ${r.from} to ${r.to} is not a range`);
}
const sorted = [...ranges].sort((a, b) => a.from - b.from);
for (let i = 1; i < sorted.length; i += 1) {
  if (sorted[i].from <= sorted[i - 1].to) {
    duplicates += 1;
    problems.push(
      `ranges ${sorted[i - 1].key} (${sorted[i - 1].from}..${sorted[i - 1].to}) and ${sorted[i].key} (${sorted[i].from}..${sorted[i].to}) overlap`
    );
  }
}

// every journey of the journey list has its range: docs/JOURNEYS.md when it is there, else journeys/steps.json
const root = path.resolve(path.dirname(file), "..");
const source = readJourneySource({
  md: path.join(root, "docs", "JOURNEYS.md"),
  json: path.join(root, "journeys", "steps.json")
});
if (source) {
  const keys = new Set(ranges.map(r => r.key));
  const where = path.relative(root, source.from);
  for (const h of source.heads) if (!keys.has(h)) problems.push(`journey ${h} of ${where} has no range`);
  console.log(`ids-check: ${source.heads.length} journeys in ${where}, each needs a range`);
}

if (usedFile) {
  const byKey = new Map(ranges.map(r => [r.key, r]));
  const seen = new Map();
  let lines = 0;
  for (const line of readFileSync(usedFile, "utf8").split("\n").filter(Boolean)) {
    lines += 1;
    const { key, n } = JSON.parse(line);
    const r = byKey.get(key);
    if (!r || n < r.from || n > r.to) problems.push(`number ${n} handed out for ${key} lies outside its range`);
    if (seen.has(n)) {
      duplicates += 1;
      problems.push(`number ${n} handed out twice (${seen.get(n)} and ${key})`);
    }
    seen.set(n, key);
  }
  console.log(`ids-check: ${lines} handed-out numbers read from ${usedFile}`);
}

for (const p of problems) console.log(`ids-check: PROBLEM ${p}`);
console.log(`ids-check: ${ranges.length} ranges, ${duplicates} duplicates`);
process.exit(problems.length ? 1 : 0);
