/* What a journey test imports.

     import { test, expect, step } from "../lib/journey.ts";

   test    Playwright's test, with these fixtures added:
             app        { url, databaseUrl, runDir }: the running app and its scratch database, and the
                        runner's parts (journeys/lib/parts.ts): restart, startCopy, standIn.ai,
                        standIn.service, olderTab; clock and journal when the server offers them
             ids        the allocator of this file's range of record numbers (journeys/ids.json)
             plant      sets a step's starting state on the scratch database (journeys/lib/plant.ts)
             repoCopy   () => path of a fresh temporary copy of the repository, for a terminal step
   expect  Playwright's expect.
   step    step("J3#4", async () => { ... })              the words come from the "does" column of docs/JOURNEYS.md (or journeys/steps.json)
           step("J3#4", "runs git push", async () => {})  the words given here win
           A step is a named block of the test. When it throws, the runner prints the journey number,
           the step number and the step's words (journeys/lib/reporter.ts). In a survey run
           (JOURNEYS_SURVEY_FILE) a failed step is written down and the journey goes on. */

import { test as base, expect } from "@playwright/test";
import { appendFileSync, mkdirSync, rmSync } from "node:fs";
import { readJourneySource } from "../../scripts/journey-steps.ts";
import path from "node:path";
import { allocator, keyOfSpec } from "./ids.ts";
import { makeRepoCopy, REPO } from "./repo-copy.ts";
import { plantFor } from "./plant.ts";
import { buildApp } from "./parts.ts";

export { expect };

/** "J3#4" -> { journey: "J3", number: 4 }; throws on any other shape. */
export function parseStepId(id) {
  const m = /^([A-Za-z][A-Za-z0-9-]*)#(\d+)$/.exec(String(id));
  if (!m) throw new Error(`step id "${id}" is not <journey>#<number>, for example J3#4`);
  return { journey: m[1], number: Number(m[2]) };
}

let wordsCache: { file: string; json: string; map: Map<string, unknown> } | null = null;
/** The "does" words of every step, keyed "J3#4": from docs/JOURNEYS.md when it is there, else from journeys/steps.json
    (made from it by node scripts/journey-steps.ts; a public copy holds only that file). Empty when neither is there. */
export function signedWords(
  file = path.join(REPO, "docs", "JOURNEYS.md"),
  json = path.join(REPO, "journeys", "steps.json")
) {
  if (wordsCache?.file === file && wordsCache?.json === json) return wordsCache.map;
  const source = readJourneySource({ md: file, json });
  const map = new Map(Object.entries(source?.steps ?? {}));
  wordsCache = { file, json, map };
  return map;
}

/** The title Playwright shows (and the reporter reads): "J3#4 runs git push". */
export function stepTitle(id, words?) {
  parseStepId(id);
  const w = words ?? signedWords().get(id);
  if (!w)
    throw new Error(
      `step ${id}: no words. Give them: step("${id}", "what the step does", async () => {...}), or write the step in docs/JOURNEYS.md and run node scripts/journey-steps.ts`
    );
  return `${id} ${w}`;
}

/* The survey (node journeys/run.ts --survey sets JOURNEYS_SURVEY_FILE): every step is written to that file as it ends,
   { journey, step, hold, message? }, and a failed step does not end the journey: the next step runs. */
function surveyLine(id, hold, error?) {
  const file = process.env.JOURNEYS_SURVEY_FILE;
  if (!file) return;
  const { journey, number } = parseStepId(id);
  const message = error
    ? (String(error.message ?? error)
        .replace(/\u001b\[[0-9;]*m/g, "")
        .split("\n")
        .find(l => l.trim()) ?? "")
    : undefined;
  appendFileSync(
    file,
    `${JSON.stringify({ journey, step: number, hold, ...(message !== undefined ? { message } : {}) })}\n`
  );
}

/* The forbidden word (JOURNEYS_FORBID_TEXT, for example the old product name on a renamed copy): when it is set, every
   step ends with a look at each open page of the test's browser; the visible text of the page and its tips (title,
   aria-label and the data-tip attributes of a drawn element) must not hold the word. Unset: no look, no fixture. */
const FORBID = process.env.JOURNEYS_FORBID_TEXT || "";
const watched = { browser: null };

/** Each place of an open page that shows the word: { url, where, around } (around: the text about the word). */
async function forbiddenOnPages(browser, word) {
  const pages = browser ? browser.contexts().flatMap(c => c.pages()) : [];
  const found: { url: string; where: string; around: string }[] = [];
  for (const page of pages) {
    if (page.isClosed() || !/^https?:/.test(page.url())) continue;
    const look = () =>
      page.evaluate(w => {
        const near = s => {
          const i = s.indexOf(w);
          return s
            .slice(Math.max(0, i - 60), i + w.length + 60)
            .replace(/\s+/g, " ")
            .trim();
        };
        const out: { where: string; around: string }[] = [];
        const text = document.body ? document.body.innerText : "";
        if (text.includes(w)) out.push({ where: "text", around: near(text) });
        for (const el of document.querySelectorAll(
          "[title], [aria-label], [data-tip], [data-tip-r], [data-tip-l], [data-tip-b]"
        )) {
          if (!el.getClientRects().length) continue;
          for (const a of el.getAttributeNames()) {
            if (a !== "title" && a !== "aria-label" && !a.startsWith("data-tip")) continue;
            const v = el.getAttribute(a) || "";
            if (v.includes(w)) out.push({ where: `tip ${a}`, around: near(v) });
          }
        }
        return out;
      }, word);
    let hits;
    try {
      hits = await look();
    } catch {
      // a page that was moving to another address: look once more when it has loaded; a page closed meanwhile is skipped
      try {
        await page.waitForLoadState("domcontentloaded", { timeout: 5000 });
        hits = await look();
      } catch {
        hits = [];
      }
    }
    for (const h of hits) found.push({ url: page.url(), ...h });
  }
  return found;
}

async function forbidCheck(id) {
  if (!FORBID) return;
  const found = await forbiddenOnPages(watched.browser, FORBID);
  if (!found.length) return;
  const { journey, number } = parseStepId(id);
  // one line: the runner's report prints the first line of an assertion
  const places = found.map(f => `${f.where} of ${new URL(f.url).pathname}${new URL(f.url).hash}: "${f.around}"`);
  throw new Error(
    `${journey} step ${number} (${id}): the page shows the forbidden word "${FORBID}" (JOURNEYS_FORBID_TEXT): ${places.join(" | ")}`
  );
}

/* What the browser did, for the report of a failed step: each page's console lines, page errors, failed requests and
   answers of 400 and over, the last 40 kept. A step that fails prints them with each open page's address and the start
   of its visible text, so a failure seen only on the public checks' machines says what the page was doing. */
const seen: { context: import("@playwright/test").BrowserContext | null; lines: string[] } = {
  context: null,
  lines: []
};
const note = (line: string) => {
  seen.lines.push(line.slice(0, 300));
  if (seen.lines.length > 40) seen.lines.shift();
};
/** the console levels a report keeps (the browser's verbose rendering notes are left out) */
const REPORTED = new Set(["error", "warning", "log", "info"]);
function watchPage(page: import("@playwright/test").Page) {
  page.on("console", m => {
    if (REPORTED.has(m.type())) note(`console ${m.type()}: ${m.text()}`);
  });
  page.on("pageerror", e => note(`page error: ${e.message}`));
  page.on("requestfailed", r => note(`request failed: ${r.method()} ${r.url()} ${r.failure()?.errorText ?? ""}`));
  page.on("response", r => {
    if (r.status() >= 400) note(`answer ${r.status()}: ${r.request().method()} ${r.url()}`);
  });
}
function watchContext(context: import("@playwright/test").BrowserContext) {
  seen.context = context;
  seen.lines = [];
  for (const page of context.pages()) watchPage(page);
  context.on("page", watchPage);
}
/* An empty value drawn as text ("null" where a score goes): no step may end on a page that shows one. */
const BROKEN = /^(null|NaN)$|\bundefined\b|\bNaN (of|days|years|%)|\[object \w+\]/;
async function brokenTextCheck(id: string) {
  for (const page of seen.context?.pages() ?? []) {
    if (page.isClosed() || !/^https?:/.test(page.url())) continue;
    const text = await page.evaluate(() => document.body?.innerText ?? "").catch(() => ""); // a page on its way to another address
    const line = text.split("\n").find(l => BROKEN.test(l.trim()));
    if (line === undefined) continue;
    const { journey, number } = parseStepId(id);
    throw new Error(`${journey} step ${number} (${id}): the page ${page.url()} shows a broken value: "${line.trim()}"`);
  }
}

async function reportFailure(id: string) {
  const out = [`  | ${id} failed; what the browser did:`];
  for (const page of seen.context ? seen.context.pages() : []) {
    if (page.isClosed()) continue;
    const text = await page
      .evaluate(
        () => (document.getElementById("view") ?? document.body)?.innerText.replace(/\s+/g, " ").slice(0, 400) ?? ""
      )
      .catch(() => "(the page did not answer)");
    out.push(`  | page ${page.url()}: ${text}`);
  }
  for (const line of seen.lines) out.push(`  | ${line}`);
  console.log(out.join("\n"));
}

export function step(id, wordsOrBody, maybeBody?) {
  const given = typeof wordsOrBody === "function" ? wordsOrBody : maybeBody;
  const words = typeof wordsOrBody === "string" ? wordsOrBody : undefined;
  if (typeof given !== "function") throw new Error(`step ${id}: the last argument must be the function of the step`);
  const body = async () => {
    const r = await given();
    await brokenTextCheck(id);
    await forbidCheck(id);
    return r;
  };
  const reported = async () => {
    try {
      return await body();
    } catch (e) {
      await reportFailure(id);
      throw e;
    }
  };
  if (!process.env.JOURNEYS_SURVEY_FILE) return test.step(stepTitle(id, words), reported);
  return test.step(stepTitle(id, words), async () => {
    try {
      await body();
      surveyLine(id, true);
    } catch (e) {
      surveyLine(id, false, e);
    }
  });
}

export type JourneyFixtures = {
  app: Awaited<ReturnType<typeof buildApp>>["app"];
  ids: ReturnType<typeof allocator>;
  plant: ReturnType<typeof plantFor>;
  repoCopy: () => string;
};

const fixtures: import("@playwright/test").Fixtures<
  JourneyFixtures,
  object,
  import("@playwright/test").PlaywrightTestArgs & import("@playwright/test").PlaywrightTestOptions,
  import("@playwright/test").PlaywrightWorkerArgs & import("@playwright/test").PlaywrightWorkerOptions
> = {
  // The runner's parts hang off `app` (journeys/lib/parts.ts); what they started is stopped when the test ends, passed or failed.
  app: async ({ context, browser }, use, testInfo) => {
    // a survey runs every step, failed ones too: the journey gets four times its usual time
    if (process.env.JOURNEYS_SURVEY_FILE) testInfo.setTimeout(testInfo.timeout * 4);
    watchContext(context);
    const { app, teardown } = await buildApp({ env: process.env, context, browser, testInfo });
    // rule T3: a test starts with none of the page documents (app_state keys the page reads) another test planted
    if (app.databaseUrl) {
      const p = plantFor(app.databaseUrl);
      try {
        await p.resetPageDocs();
      } finally {
        await p.close();
      }
    }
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
    const made: string[] = [];
    await use(() => {
      const dest = path.join(app.runDir ?? REPO, "copies", `${testInfo.workerIndex}-${testInfo.testId}-${made.length}`);
      mkdirSync(path.dirname(dest), { recursive: true });
      made.push(makeRepoCopy(dest).root);
      return dest;
    });
    if (process.env.JOURNEYS_KEEP !== "1") for (const d of made) rmSync(d, { recursive: true, force: true });
  },
  // with JOURNEYS_FORBID_TEXT set: the browser whose pages the end of each step looks at
  ...(FORBID
    ? {
        forbidWatch: [
          async ({ browser }, use) => {
            watched.browser = browser;
            await use(browser);
            watched.browser = null;
          },
          { auto: true }
        ]
      }
    : {})
};

export const test = base.extend(fixtures);
