#!/usr/bin/env node
/* node scripts/journey-steps.mjs [--check]
   Writes journeys/steps.json from docs/JOURNEYS.md: the words of each step (the "does" column, keyed by the step id,
   for example "J3#4") and the list of journey heads ("J1", "J2", ...). The journey runner reads docs/JOURNEYS.md when
   it is there and journeys/steps.json when it is not (a public copy holds only the second).
     (no flag)  writes journeys/steps.json; prints "journey-steps: wrote <n> steps of <m> journeys"
     --check    writes nothing; exit 0 when journeys/steps.json equals what docs/JOURNEYS.md gives, else exit 1 with
                "journey-steps: journeys/steps.json is stale: run node scripts/journey-steps.mjs".
                Without docs/JOURNEYS.md it prints "journey-steps: no docs/JOURNEYS.md here: nothing to check" (exit 0). */

import { existsSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
export const JOURNEYS_MD = path.join(ROOT, "docs", "JOURNEYS.md");
export const STEPS_JSON = path.join(ROOT, "journeys", "steps.json");

/** The "does" words of every step row of a JOURNEYS.md text, keyed "J3#4" (in file order). */
export function stepsOfText(/** @type {string} */ text) {
  /** @type {{ [id: string]: string }} */
  const steps = {};
  for (const line of String(text).split("\n")) {
    const m = /^\| (J\d+)\.(\d+) \|/.exec(line);
    if (!m) continue;
    const cells = line.split(" | ");
    const does = (cells[5] ?? "")
      .replace(/\s*\?Q\d+/g, "")
      .replace(/`/g, "")
      .trim();
    if (does) steps[`${m[1]}#${m[2]}`] = does;
  }
  return steps;
}

/** The journey heads ("## J3: ...") of a JOURNEYS.md text, in file order. */
export function headsOfText(/** @type {string} */ text) {
  return [...String(text).matchAll(/^## (J\d+):/gm)].map(m => m[1]);
}

/** The content of journeys/steps.json for a JOURNEYS.md text. */
export function stepsFileOf(/** @type {string} */ text) {
  const doc = {
    note: "The words of each journey step and the list of journeys, made from the journey list by node scripts/journey-steps.mjs. Do not edit by hand.",
    heads: headsOfText(text),
    steps: stepsOfText(text)
  };
  return `${JSON.stringify(doc, null, 2)}\n`;
}

/** Where the words come from: docs/JOURNEYS.md when it exists, else journeys/steps.json; null when neither does. */
export function readJourneySource({ md = JOURNEYS_MD, json = STEPS_JSON } = {}) {
  if (existsSync(md)) {
    const text = readFileSync(md, "utf8");
    return { from: md, heads: headsOfText(text), steps: stepsOfText(text) };
  }
  if (existsSync(json)) {
    const doc = JSON.parse(readFileSync(json, "utf8"));
    return { from: json, heads: doc.heads ?? [], steps: doc.steps ?? {} };
  }
  return null;
}

function main(/** @type {string[]} */ args) {
  if (!existsSync(JOURNEYS_MD)) {
    console.log("journey-steps: no docs/JOURNEYS.md here: nothing to check");
    return args.includes("--check") ? 0 : 1;
  }
  const want = stepsFileOf(readFileSync(JOURNEYS_MD, "utf8"));
  const doc = JSON.parse(want);
  if (args.includes("--check")) {
    const have = existsSync(STEPS_JSON) ? readFileSync(STEPS_JSON, "utf8") : "";
    if (have !== want) {
      console.log("journey-steps: journeys/steps.json is stale: run node scripts/journey-steps.mjs");
      return 1;
    }
    console.log(
      `journey-steps: journeys/steps.json is up to date (${Object.keys(doc.steps).length} steps of ${doc.heads.length} journeys)`
    );
    return 0;
  }
  writeFileSync(STEPS_JSON, want);
  console.log(`journey-steps: wrote ${Object.keys(doc.steps).length} steps of ${doc.heads.length} journeys`);
  return 0;
}

if (process.argv[1] && realpathSync(path.resolve(process.argv[1])) === realpathSync(fileURLToPath(import.meta.url)))
  process.exit(main(process.argv.slice(2)));
