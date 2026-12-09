/* What a journey test imports.

     import { test, expect, step } from "../lib/journey.mjs";

   test    Playwright's test, with these fixtures added:
             app        { url, databaseUrl, runDir }: the running app and its scratch database, and the
                        runner's parts (journeys/lib/parts.mjs): restart, startCopy, standIn.ai,
                        standIn.service, olderTab; clock and journal when the server offers them
             ids        the allocator of this file's range of record numbers (journeys/ids.json)
             plant      sets a step's starting state on the scratch database (journeys/lib/plant.mjs)
             repoCopy   () => path of a fresh temporary copy of the repository, for a terminal step
   expect  Playwright's expect.
   step    step("J3#4", async () => { ... })              the words come from the "does" column of docs/JOURNEYS.md
           step("J3#4", "runs git push", async () => {})  the words given here win
           A step is a named block of the test. When it throws, the runner prints the journey number,
           the step number and the step's words (journeys/lib/reporter.mjs). */

import { test as base, expect } from "@playwright/test";
import { mkdirSync, rmSync, readFileSync, existsSync } from "node:fs";
import path from "node:path";
import { allocator, keyOfSpec } from "./ids.mjs";
import { makeRepoCopy, REPO } from "./repo-copy.mjs";
import { plantFor } from "./plant.mjs";
import { buildApp } from "./parts.mjs";

export { expect };

/** "J3#4" -> { journey: "J3", number: 4 }; throws on any other shape. */
export function parseStepId(id) {
  const m = /^([A-Za-z][A-Za-z0-9-]*)#(\d+)$/.exec(String(id));
  if (!m) throw new Error(`step id "${id}" is not <journey>#<number>, for example J3#4`);
  return { journey: m[1], number: Number(m[2]) };
}

let wordsCache = null;
/** The "does" words of every step of docs/JOURNEYS.md, keyed "J3#4". Empty when the file is absent. */
export function signedWords(file = path.join(REPO, "docs", "JOURNEYS.md")) {
  if (wordsCache?.file === file) return wordsCache.map;
  const map = new Map();
  if (existsSync(file)) {
    for (const line of readFileSync(file, "utf8").split("\n")) {
      const m = /^\| (J\d+)\.(\d+) \|/.exec(line);
      if (!m) continue;
      const cells = line.split(" | ");
      const does = (cells[5] ?? "").replace(/\s*\?Q\d+/g, "").replace(/`/g, "").trim();
      if (does) map.set(`${m[1]}#${m[2]}`, does);
    }
  }
  wordsCache = { file, map };
  return map;
}

/** The title Playwright shows (and the reporter reads): "J3#4 runs git push". */
export function stepTitle(id, words) {
  parseStepId(id);
  const w = words ?? signedWords().get(id);
  if (!w) throw new Error(`step ${id}: no words. Give them: step("${id}", "what the step does", async () => {...}), or write the step in docs/JOURNEYS.md`);
  return `${id} ${w}`;
}

export function step(id, wordsOrBody, maybeBody) {
  const body = typeof wordsOrBody === "function" ? wordsOrBody : maybeBody;
  const words = typeof wordsOrBody === "string" ? wordsOrBody : undefined;
  if (typeof body !== "function") throw new Error(`step ${id}: the last argument must be the function of the step`);
  return test.step(stepTitle(id, words), body);
}

export const test = base.extend({
  // The runner's parts hang off `app` (journeys/lib/parts.mjs); what they started is stopped when the test ends, passed or failed.
  app: async ({ context, browser }, use, testInfo) => {
    const { app, teardown } = await buildApp({ env: process.env, context, browser, testInfo });
    // rule T3: a test starts with none of the page documents (app_state keys the page reads) another test planted
    if (app.databaseUrl) { const p = plantFor(app.databaseUrl); try { await p.resetPageDocs(); } finally { await p.close(); } }
    await use(app);
    await teardown();
  },
  ids: async ({}, use, testInfo) => {
    await use(allocator(keyOfSpec(testInfo.file)));
  },
  plant: async ({ app }, use) => {
    const p = plantFor(app.databaseUrl);
    await use(p);
    await p.close();
  },
  repoCopy: async ({ app }, use, testInfo) => {
    const made = [];
    await use(() => {
      const dest = path.join(app.runDir ?? REPO, "copies", `${testInfo.workerIndex}-${testInfo.testId}-${made.length}`);
      mkdirSync(path.dirname(dest), { recursive: true });
      made.push(makeRepoCopy(dest).root);
      return dest;
    });
    if (process.env.JOURNEYS_KEEP !== "1") for (const d of made) rmSync(d, { recursive: true, force: true });
  },
});
