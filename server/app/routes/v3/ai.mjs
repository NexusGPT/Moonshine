/* The three AI routes of the screens under public/app (COMMON.md "AI"; caller: app/ui/store.js AppStore.ai).

   POST /api/v3/ai/read-need     { text }                              -> { title, criteria, fields }
   POST /api/v3/ai/score-person  { person, criteria }                  -> { scores, total }
   POST /api/v3/ai/write-message { person, need, step, tone }          -> { subject, text }

   Each route runs ONE AI step through the step runner (_ai-map.mjs askStep: server/ai/step.mjs runStep, the folder
   ai-steps/<step>/ and the runner the settings name for it): read-need -> read-need, score-person -> judge-profile,
   write-message -> write-message. The answer is checked against the step's contract schema and mapped by the pure
   functions of _ai-map.mjs; it carries `sample: true` when a step's answer was a canned sample (the screen shows the
   sample-answer line). Who may call: a signed-in person or the app's own token, else 401 (as state.mjs).
   Limits: text 20,000 characters; person and criteria 60,000 characters as JSON; else 400. More than TIMEOUT_MS,
   a step folder not ready or any failure of the step: 503 `unavailable` with a plain reason. No request body is logged.
   The search (step write-keywords) never fails the route: the app's language list unreadable, the step failing, silent
   for SEARCH_TIMING.timeoutMs or answering outside its form give `search: null` and title, criteria, fields as before.
   The route writes one line per call: outcome code, counts and time.
   search-groups: read-need also answers `searchFields`, the search as the page's criteria map
   (_ai-search-fields.mjs searchToFields; {} when search is null). needSearch is exported for POST /api/v3/ai/write-search
   (ai-write-search.mjs), which gives a recruiter's sentence to the same task. Its own limit is CORE_CHECK_TIMING.timeoutMs, inside the caller's limit. It fails open: a failed,
   late or malformed check, or one that would drop every core term, leaves the writer's core whole. read-need and write-search answer
   check { outcome, dropped, added, offered, ignored, ms } (numbers only); the log line gains check=<outcome> dropped=N added=M ms=K.
   No specialty in the writer's plan.mainFunction (absent, null or empty in fr, nl and en): not called, outcome no-specialty.
   Steps of this file: read-need, judge-profile, write-message, write-keywords (the search), check-keywords (the core check). */

/** @import { Ctx } from "../../router.mjs" */
/** @import { RunInput } from "../../../connectors/contracts/ai-steps.mjs" */
/** @import { NeedSearch, NeedSearchAnswer } from "./_ai-need-search.mjs" */
import path from "node:path";
import vm from "node:vm";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { z } from "zod";
import { resolveCaller } from "../../identity/caller.mjs";
import { bodyOf, objectOf } from "../_body.mjs";
import { mapNeedSearch } from "./_ai-need-search.mjs";
import { searchToFields } from "./_ai-search-fields.mjs";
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
} from "./_ai-core-check.mjs";
import {
  readNeedOutputSchema,
  judgeProfileOutputSchema,
  marksCoverCriteria
} from "../../../../src/contracts/index.mjs";
import { writeMessageOutputSchema } from "../../../../src/contracts/screens/api-outreach.mjs";
import {
  askStep,
  failureOf,
  stepReason,
  needTextSchema,
  jsonFieldSchema,
  readNeedInput,
  mapReadNeed,
  scorePersonInput,
  mapScorePerson,
  writeMessageInput,
  mapWriteMessage
} from "./_ai-map.mjs";
import { productName } from "../../../settings/load.mjs";

/** The time one step may take. Tests shorten it. */
export const STEP_TIMING = { timeoutMs: 45000 }; /* writer-wait W6: docs/CONSTANTS.md row 28 */
const WRITE_LANGUAGES = ["en", "fr", "nl"];
const today = () => new Date().toISOString().slice(0, 10);

async function caller(/** @type {Ctx} */ ctx) {
  const c = await resolveCaller(ctx);
  if (c.via !== "session" && c.via !== "app-token") ctx.fail("unauthenticated", "sign in to use the AI");
  if (c.inGroup === false) ctx.fail("forbidden", "this person is outside the group of the app");
}

/** One step for the route: { output, sample }, the output inside the step's contract schema; else 503 in words. */
/** @template T @param {Ctx} ctx @param {string} step @param {RunInput["input"]} input @param {z.ZodType<T>} schema */
async function run(ctx, step, input, schema) {
  let got;
  try {
    got = await askStep(step, input, STEP_TIMING.timeoutMs);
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

/* ---- the search of read-need ---- */

/** The step that writes the search of a text. */
export const NEED_SEARCH_STEP = "write-keywords";
export const NEED_REQUIRED_GROUPS = 1;
/** The time the search task may take, counted from the start of the route; the same as read-need. Tests shorten it. */
export const SEARCH_TIMING = { timeoutMs: STEP_TIMING.timeoutMs };
const SEARCH_LOG = "[app:v3-ai] need-to-search";
const LISTS_FILE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../../public/app/ui/lists.js");

/** The app's spoken languages and its five levels, read ONCE at load from the screens' lists file (window.O01LISTS
    `lang` and `lang_level`, the way _ai-read-search.mjs loadFields reads it). Unreadable: null, and no search. */
function loadLanguageLists(/** @type {string} */ file) {
  /** @type {{ window: { O01LISTS?: { [key: string]: { values?: (string | { v?: string })[] } } } }} */
  const box = { window: {} };
  vm.createContext(box);
  vm.runInContext(readFileSync(file, "utf8"), box, { timeout: 5000 });
  /* Array.from: a list of this realm, not of the lists file's context. */
  const values = (/** @type {string} */ k) =>
    Array.from(box.window.O01LISTS?.[k]?.values ?? [], x => (typeof x === "string" ? x : x?.v)).filter(
      /** @returns {x is string} */ x => typeof x === "string" && x !== ""
    );
  const lists = { languages: values("lang"), levels: values("lang_level") };
  if (!lists.languages.length || lists.levels.length !== 5) throw new Error("no language list or not five levels");
  return lists;
}
/** @type {{ languages: string[], levels: string[] } | null} */
let LANGUAGE_LISTS = null;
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

/** The core check (step check-keywords) of one writer answer: { search, check, sample }. Fails open (the writer's search unchanged),
    never throws, never waits longer than the smaller of CORE_CHECK_TIMING.timeoutMs and leftMs - CORE_CHECK_TIMING.marginMs; not
    called with less than minLeftMs left. A search given is a search returned.
    @template {NeedSearch | null} S */
async function coreCheck(
  /** @type {NeedSearchAnswer} */ rawOut,
  /** @type {S} */ search,
  /** @type {string} */ text,
  /** @type {number} */ leftMs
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
    const { output, sample } = await askStep(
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
function cutText(/** @type {unknown} */ msg, /** @type {string} */ text) {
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
export async function needSearch(
  /** @type {string} */ text,
  /** @type {string | null} */ title,
  limitMs = SEARCH_TIMING.timeoutMs
) {
  const t0 = Date.now();
  const done = (
    /** @type {NeedSearch | null} */ search,
    /** @type {string} */ outcome,
    /** @type {string | null} */ reason = null,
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
    got = await askStep(NEED_SEARCH_STEP, { text, title, languageList: LANGUAGE_LISTS.languages }, limitMs);
  } catch (err) {
    const fail = failureOf(err);
    if (fail.timedOut) return done(null, "failed late", stepReason(err, NEED_SEARCH_STEP, limitMs));
    return done(
      null,
      `failed ${fail.name === "StepError" ? "not-ready" : (fail.code ?? "error")}`,
      fail.name === "StepError"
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
/** @typedef {z.infer<typeof readNeedBodySchema>} ReadNeedBody */

/** The body of score-person: the person and the criteria to score them on. */
export const scorePersonBodySchema = z.preprocess(
  objectOf,
  z.looseObject({ person: jsonFieldSchema("person", "object"), criteria: jsonFieldSchema("criteria", "array") })
);
/** @typedef {z.infer<typeof scorePersonBodySchema>} ScorePersonBody */

/** The body of write-message: the person, and the need and language the message is written for. */
export const writeMessageBodySchema = z.preprocess(
  objectOf,
  z.looseObject({
    person: jsonFieldSchema("person", "object"),
    need: z
      .unknown()
      .refine(n => n == null || JSON.stringify(n).length <= 60000, {
        error: "need is at most 60000 characters as JSON"
      })
      .optional(),
    language: z.enum(WRITE_LANGUAGES, { error: 'language is "en", "fr" or "nl"' }).nullish()
  })
);
/** @typedef {z.infer<typeof writeMessageBodySchema>} WriteMessageBody */

export const routes = [
  {
    method: "POST",
    path: "/api/v3/ai/read-need",
    handler: async (/** @type {Ctx} */ ctx) => {
      await caller(ctx);
      const b = await bodyOf(ctx, readNeedBodySchema);
      /* Both steps are asked at once; the search never rejects. */
      const text = b.text.trim();
      const title = typeof b.title === "string" && b.title.trim() && b.title.length <= 200 ? b.title.trim() : null;
      const searching = needSearch(text, title);
      const got = await run(ctx, "read-need", readNeedInput(b, today()), readNeedOutputSchema);
      const answer = mapReadNeed(got.output);
      /* search-groups: the search as the page's criteria map (_ai-search-fields.mjs searchToFields), next to `search`. Its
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
    handler: async (/** @type {Ctx} */ ctx) => {
      await caller(ctx);
      const b = await bodyOf(ctx, scorePersonBodySchema);
      const input = scorePersonInput(b, today());
      if (!input.criteria.length) ctx.fail("invalid", "criteria needs at least one criterion with a name", "criteria");
      const { output, sample } = await run(ctx, "judge-profile", input, judgeProfileOutputSchema);
      if (!marksCoverCriteria(input, output))
        ctx.fail("unavailable", "the AI step judge-profile did not mark every criterion once");
      return { ...mapScorePerson(output, input, b.criteria), sample };
    }
  },
  {
    method: "POST",
    path: "/api/v3/ai/write-message",
    handler: async (/** @type {Ctx} */ ctx) => {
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
