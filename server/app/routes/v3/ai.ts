/* The three AI routes of the screens under public/app (COMMON.md "AI"; caller: app/ui/store.ts AppStore.ai).

   POST /api/v3/ai/read-need     { text }                              -> { title, criteria, fields }
   POST /api/v3/ai/score-person  { person, criteria }                  -> { scores, total }
   POST /api/v3/ai/write-message { person, need, step, tone }          -> { subject, text }

   Each route runs ONE AI step through the step runner (_ai-map.ts askStep: server/ai/step.ts runStep, the folder
   ai-steps/<step>/ and the runner the settings name for it): read-need -> read-need, score-person -> judge-profile,
   write-message -> write-message. The answer is checked against the step's contract schema and mapped by the pure
   functions of _ai-map.ts; it carries `sample: true` when a step's answer was a canned sample (the screen shows the
   sample-answer line). Who may call: a signed-in person or the app's own token, else 401 (as state.ts).
   Limits: text 20,000 characters; person and criteria 60,000 characters as JSON; else 400. More than TIMEOUT_MS,
   a step folder not ready or any failure of the step: 503 `unavailable` with a plain reason. No request body is logged.
   The search (step write-keywords) never fails the route: the app's language list unreadable, the step failing, silent
   for SEARCH_TIMING.timeoutMs or answering outside its form give `search: null` and title, criteria, fields as before.
   The route writes one line per call: outcome code, counts and time.
   search-groups: read-need also answers `searchFields`, the search as the page's criteria map
   (_ai-search-fields.ts searchToFields; {} when search is null). needSearch is exported for POST /api/v3/ai/write-search
   (ai-write-search.ts), which gives a recruiter's sentence to the same task. Its own limit is CORE_CHECK_TIMING.timeoutMs, inside the caller's limit. It fails open: a failed,
   late or malformed check, or one that would drop every core term, leaves the writer's core whole. read-need and write-search answer
   check { outcome, dropped, added, offered, ignored, ms } (numbers only); the log line gains check=<outcome> dropped=N added=M ms=K.
   No specialty in the writer's plan.mainFunction (absent, null or empty in fr, nl and en): not called, outcome no-specialty.
   Steps of this file: read-need, judge-profile, write-message, write-keywords (the search), check-keywords (the core check). */

import type { Ctx } from "../../router.ts";
import type { RunInput } from "../../../connectors/contracts/ai-steps.ts";
import type { NeedSearch, NeedSearchAnswer } from "./_ai-need-search.ts";
import { createHash } from "node:crypto";
import path from "node:path";
import vm from "node:vm";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { z } from "zod";
import { resolveCaller } from "../../identity/caller.ts";
import { bodyOf, objectOf } from "../_body.ts";
import { mapNeedSearch } from "./_ai-need-search.ts";
import { searchToFields } from "./_ai-search-fields.ts";
import {
  CORE_CHECK_TIMING,
  CORE_CHECK_STEP,
  checkOf,
  coreTerms,
  coreTermsWithLangs,
  hasSpecialty,
  specialtyOf,
  readCheck,
  applyCheck
} from "./_ai-core-check.ts";
import { readNeedOutputSchema, judgeProfileOutputSchema, marksCoverCriteria } from "../../../../src/contracts/index.ts";
import { writeMessageOutputSchema } from "../../../../src/contracts/screens/api-outreach.ts";
import {
  askStep,
  failureOf,
  stepReason,
  needTextSchema,
  screenNeed,
  personFieldSchema,
  criteriaFieldSchema,
  readNeedInput,
  mapReadNeed,
  scorePersonInput,
  mapScorePerson,
  writeMessageInput,
  mapWriteMessage
} from "./_ai-map.ts";
import { productName } from "../../../settings/load.ts";

/** The time one step may take. Tests shorten it. */
export const STEP_TIMING = { timeoutMs: 45000 }; /* writer-wait W6: docs/CONSTANTS.md row 28 */
const WRITE_LANGUAGES = ["en", "fr", "nl"];
const today = () => new Date().toISOString().slice(0, 10);

async function caller(ctx: Ctx) {
  const c = await resolveCaller(ctx);
  if (c.via !== "session" && c.via !== "app-token") ctx.fail("unauthenticated", "sign in to use the AI");
  if (c.inGroup === false) ctx.fail("forbidden", "this person is outside the group of the app");
}

type Ask = (step: string, input: RunInput["input"], timeoutMs: number) => Promise<{ output: object; sample: boolean }>;
/** One step for the route: { output, sample }, the output inside the step's contract schema; else 503 in words. */
async function run<T>(ctx: Ctx, step: string, input: RunInput["input"], schema: z.ZodType<T>, ask: Ask = askStep) {
  let got;
  try {
    got = await ask(step, input, STEP_TIMING.timeoutMs);
  } catch (err) {
    const reason = stepReason(err, step, STEP_TIMING.timeoutMs);
    console.error(`[app:v3-ai] req=${ctx.requestId} ${step}: ${reason}`);
    ctx.fail("unavailable", reason);
  }
  const checked = schema.safeParse(got.output);
  if (!checked.success) {
    const issues = checked.error.issues
      .slice(0, 3)
      .map(i => `${i.path.join(".") || "output"}: ${i.message}`)
      .join("; ");
    console.error(`[app:v3-ai] req=${ctx.requestId} ${step}: the output is outside its schema: ${issues}`);
    ctx.fail("unavailable", `the AI step ${step} answered something ${productName()} cannot read`);
  }
  return { output: checked.data, sample: got.sample };
}

/** The readings of the last KEEP_MS by the hash of their question. A page that reloads asks again before the first answer is
    saved: it gets that answer, not a second paid call. shortcut: one server process, move it to the database when there are more. */
export const READS = new Map<string, ReturnType<Ask>>();
const KEEP_MS = 10 * 60_000;
const askOnce =
  (input: ReturnType<typeof scorePersonInput>): Ask =>
  (step, asked, timeoutMs) => {
    const key = createHash("sha256").update(JSON.stringify(asked)).digest("hex");
    const known = READS.get(key);
    if (known) return known;
    const got = askStep(step, asked, timeoutMs);
    const drop = () => READS.delete(key);
    READS.set(key, got);
    got.then(({ output, sample }) => {
      const read = judgeProfileOutputSchema.safeParse(output);
      if (sample || !read.success || !marksCoverCriteria(input, read.data)) drop();
      else setTimeout(drop, KEEP_MS).unref();
    }, drop);
    return got;
  };

/* ---- the search of read-need ---- */

/** The step that writes the search of a text. */
export const NEED_SEARCH_STEP = "write-keywords";
export const NEED_REQUIRED_GROUPS = 1;
/** The time the search task may take, counted from the start of the route; the same as read-need. Tests shorten it. */
export const SEARCH_TIMING = { timeoutMs: STEP_TIMING.timeoutMs };
const SEARCH_LOG = "[app:v3-ai] need-to-search";
const LISTS_FILE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../../public/app/ui/lists.ts");

/** The app's spoken languages and its five levels, read ONCE at load from the screens' lists file (window.O01LISTS
    `lang` and `lang_level`, the way _ai-read-search.ts loadFields reads it). Unreadable: null, and no search. */
function loadLanguageLists(file: string) {
  const box: { window: { O01LISTS?: { [key: string]: { values?: (string | { v?: string })[] } } } } = { window: {} };
  vm.createContext(box);
  vm.runInContext(readFileSync(file, "utf8"), box, { timeout: 5000 });
  /* Array.from: a list of this realm, not of the lists file's context. */
  const values = (k: string) =>
    Array.from(box.window.O01LISTS?.[k]?.values ?? [], x => (typeof x === "string" ? x : x?.v)).filter(
      (x): x is string => typeof x === "string" && x !== ""
    );
  const lists = { languages: values("lang"), levels: values("lang_level") };
  if (!lists.languages.length || lists.levels.length !== 5) throw new Error("no language list or not five levels");
  return lists;
}
let LANGUAGE_LISTS: { languages: string[]; levels: string[] } | null = null;
try {
  LANGUAGE_LISTS = loadLanguageLists(LISTS_FILE);
} catch (err) {
  console.error(
    `${SEARCH_LOG}: the app's language lists could not be read (${failureOf(err).code ?? failureOf(err).name ?? "error"}); read-need answers search null`
  );
}
export const languageLists = () => LANGUAGE_LISTS;

const SEARCH_TASK = `the AI step ${NEED_SEARCH_STEP}`;
/** The check of a search that was not checked: no-core (no writer search to check). */
export const checkIdle = () => checkOf("no-core");

/**
 * The core check (step check-keywords) of one writer answer: { search, check, sample }. Fails open (the writer's search unchanged),
 * never throws, never waits longer than the smaller of CORE_CHECK_TIMING.timeoutMs and leftMs - CORE_CHECK_TIMING.marginMs; not
 * called with less than minLeftMs left. A search given is a search returned.
 */
async function coreCheck<S extends NeedSearch | null>(
  rawOut: NeedSearchAnswer,
  search: S,
  text: string,
  leftMs: number
) {
  const terms = coreTerms(search);
  if (!search || !terms.length) return { search, check: checkOf("no-core"), sample: false };
  const specialty = specialtyOf(rawOut);
  if (!hasSpecialty(specialty)) return { search, check: checkOf("no-specialty"), sample: false };
  if (leftMs < CORE_CHECK_TIMING.minLeftMs) return { search, check: checkOf("late"), sample: false };
  const limit = Math.min(CORE_CHECK_TIMING.timeoutMs, leftMs - CORE_CHECK_TIMING.marginMs),
    t1 = Date.now();
  const ms = () => Date.now() - t1;
  try {
    const { output, sample } = await askStep<import("./_ai-core-check.ts").CheckAnswer>(
      CORE_CHECK_STEP,
      { text, specialty, terms: coreTermsWithLangs(search) },
      limit
    );
    const reading = readCheck(output, terms, text);
    if (reading.fault !== undefined) return { search, check: checkOf("shape", { ms: ms() }), sample: false };
    const applied = applyCheck(search, terms, reading);
    return { search: applied.search, check: { ...applied.check, ms: ms() }, sample };
  } catch (err) {
    return { search, check: checkOf(failureOf(err).timedOut ? "late" : "failed", { ms: ms() }), sample: false };
  }
}
/** A text with every copy of `text` (as given, trimmed, JSON-escaped) cut out: an error may echo the request. */
function cutText(msg: unknown, text: string) {
  let t = String(msg ?? "");
  const forms = [text, text.trim(), JSON.stringify(text).slice(1, -1), JSON.stringify(text.trim()).slice(1, -1)];
  for (const f of [...new Set(forms)].filter(x => x.length > 0).sort((a, b) => b.length - a.length))
    t = t.split(f).join("[text]");
  return t;
}

/** The search of one text (a job description for read-need, a sentence for write-search):
    { search, reason, outcome, ms, check, sample, line }. search: mapNeedSearch's search, or null; reason: null when the step answered
    in its form (noSearch included), else a plain reason with the text cut out; outcome and line: codes, counts and time only (line = the
    log line); sample: true when the search's step or its check answered a canned sample.
    Never throws, never waits longer than `limitMs` (default SEARCH_TIMING.timeoutMs). */
export async function needSearch(text: string, title: string | null, limitMs = SEARCH_TIMING.timeoutMs) {
  const t0 = Date.now();
  const done = (
    search: NeedSearch | null,
    outcome: string,
    reason: string | null = null,
    check = checkIdle(),
    sample = false
  ) => {
    const ms = Date.now() - t0;
    return {
      search,
      reason,
      outcome,
      ms,
      check,
      sample,
      line: `${SEARCH_LOG}: ${outcome} ms=${ms} check=${check.outcome} dropped=${check.dropped} added=${check.added} ms=${check.ms}`
    };
  };
  if (!LANGUAGE_LISTS)
    return done(null, "skipped lists-unreadable", "the app's language list could not be read on this server");
  let got;
  try {
    got = await askStep<NeedSearchAnswer>(
      NEED_SEARCH_STEP,
      { text, title, languageList: LANGUAGE_LISTS.languages },
      limitMs
    );
  } catch (err) {
    const fail = failureOf(err);
    if (fail.timedOut) return done(null, "failed late", stepReason(err, NEED_SEARCH_STEP, limitMs));
    return done(
      null,
      `failed ${fail.name === "StepError" ? "not-ready" : (fail.code ?? "error")}`,
      fail.name === "StepError" || fail.code === "not-connected"
        ? stepReason(err, NEED_SEARCH_STEP, limitMs)
        : `${SEARCH_TASK} failed: ${cutText(fail.message ?? err, text)}`
    );
  }
  const out = got.output;
  const m = mapNeedSearch(out, text, LANGUAGE_LISTS);
  if (m.fault)
    return done(
      null,
      `failed shape (${m.fault})`,
      `${SEARCH_TASK} answered something that is not its declared form: ${m.fault}`
    );
  const d =
    Object.entries(m.dropped)
      .filter(([, n]) => n > 0)
      .map(([k, n]) => `${k}=${n}`)
      .join(",") || "none";
  if (!m.search) return done(null, `ok noSearch dropped=${d}`, null, checkIdle(), got.sample);
  const c = await coreCheck(out, m.search, text, limitMs - (Date.now() - t0));
  const s = c.search;
  return {
    ...done(
      s,
      `ok location=${s.location.length} languages=${s.languages.length} keywords=${s.keywords.length} years=${s.years ? 1 : 0} dropped=${d}`,
      null,
      c.check,
      got.sample || c.sample
    ),
    writerSample: got.sample
  };
}

/** The body of read-need: the job text (a title may come with it; a title out of form is left out, not refused). */
export const readNeedBodySchema = z.preprocess(objectOf, z.looseObject({ text: needTextSchema }));
export type ReadNeedBody = z.infer<typeof readNeedBodySchema>;

/** The body of score-person: the person and the criteria to score them on. */
export const scorePersonBodySchema = z.preprocess(
  objectOf,
  z.looseObject({ person: personFieldSchema, criteria: criteriaFieldSchema })
);
export type ScorePersonBody = z.infer<typeof scorePersonBodySchema>;

/** The body of write-message: the person, and the need and language the message is written for. */
export const writeMessageBodySchema = z.preprocess(
  objectOf,
  z.looseObject({
    person: personFieldSchema,
    need: screenNeed
      .refine(n => n == null || JSON.stringify(n).length <= 60000, {
        error: "need is at most 60000 characters as JSON"
      })
      .optional(),
    language: z.enum(WRITE_LANGUAGES, { error: 'language is "en", "fr" or "nl"' }).nullish()
  })
);
export type WriteMessageBody = z.infer<typeof writeMessageBodySchema>;

export const routes = [
  {
    method: "POST",
    path: "/api/v3/ai/read-need",
    handler: async (ctx: Ctx) => {
      await caller(ctx);
      const b = await bodyOf(ctx, readNeedBodySchema);
      /* Both steps are asked at once; the search never rejects. */
      const text = b.text.trim();
      const title = typeof b.title === "string" && b.title.trim() && b.title.length <= 200 ? b.title.trim() : null;
      const searching = needSearch(text, title);
      const got = await run(ctx, "read-need", readNeedInput(b, today()), readNeedOutputSchema);
      const answer = mapReadNeed(got.output);
      /* search-groups: the search as the page's criteria map (_ai-search-fields.ts searchToFields), next to `search`. Its
         name is searchFields: `fields` is already read-need's own answer (location, jobTitles, years, ...) and stays as it is. */
      const s = await searching;
      console.error(s.line.replace(`${SEARCH_LOG}:`, `${SEARCH_LOG}: req=${ctx.requestId}`));
      return {
        ...answer,
        search: s.search,
        searchFields: searchToFields(s.search, { required: NEED_REQUIRED_GROUPS }),
        check: s.check,
        sample: got.sample || s.sample,
        criteriaSample: got.sample,
        writerSample: ("writerSample" in s ? s.writerSample : undefined) ?? s.sample,
        searchSample: s.sample
      }; /* searchSample: the search's own step (or its check) answered a canned sample */
    }
  },
  {
    method: "POST",
    path: "/api/v3/ai/score-person",
    handler: async (ctx: Ctx) => {
      await caller(ctx);
      const b = await bodyOf(ctx, scorePersonBodySchema);
      const input = scorePersonInput(b, today());
      if (!input.criteria.length) ctx.fail("invalid", "criteria needs at least one criterion with a name", "criteria");
      const { output, sample } = await run(ctx, "judge-profile", input, judgeProfileOutputSchema, askOnce(input));
      if (!marksCoverCriteria(input, output))
        ctx.fail("unavailable", "the AI step judge-profile did not mark every criterion once");
      return { ...mapScorePerson(output, input, b.criteria), sample };
    }
  },
  {
    method: "POST",
    path: "/api/v3/ai/write-message",
    handler: async (ctx: Ctx) => {
      await caller(ctx);
      const b = await bodyOf(ctx, writeMessageBodySchema);
      const { output, sample } = await run(
        ctx,
        "write-message",
        writeMessageInput(b, today()),
        writeMessageOutputSchema
      );
      return { ...mapWriteMessage(output), sample };
    }
  }
];
