/* VERY smart.";
   "should work in any language btw"). The screen falls back to its own reading when `available` is false.

   Request  { sentence: string, 1 to 1,000 characters after trim }   else 400 with the reason (field "sentence")
   Answer   200 { available: true, criteria, set_aside, dropped, ms }
              criteria  [{ field, include: [Value], exclude: [Value], range: { min, max, words, origin } | null }]
                        Value = { value, words, origin: "said" | "added", sure, intended_field }, as the task answered,
                        minus every value that broke a rule (checkAnswer, _ai-read-search.ts)
              set_aside [{ words, kind: "soft_trait" | "protected_trait" | "no_field", label }], the task's, unchanged
              dropped   [{ field, value, why }]: every value, range or criterion left out, and why (value: the value's text,
                        a range's words, or null for a whole criterion)
              ms        the time of the task call, in milliseconds
              sample    true when a call of the step was answered by the canned runner's sample (the screen shows the
                        sample-answer line)
            200 { available: false, reason }   the step's folder not ready (StepError), the lists file unreadable, the
                        step failed, gave no answer within TIMEOUT_MS, or answered something that is not its declared
                        form. `reason` is in plain words (_ai-map.ts stepReason), with the sentence cut out of it.
            400 a wrong request; 401 no caller.

   Step input { sentence (as typed), today (the server's date, YYYY-MM-DD), fields (the 22 fields, built ONCE at load from
   public/app/ui/lists.ts) }. The step read-search runs through the step runner (_ai-map.ts askStep: server/ai/step.ts
   runStep and the runner the settings name). No log line and no error text holds the sentence (a recruiter can type a
   person's name): one line per call, with counts and reasons only. */

import type { Ctx } from "../../router.ts";
import type { Field } from "./_ai-read-search.ts";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { peopleConnector } from "../../found/people-connector.ts";
import { resolveCaller } from "../../identity/caller.ts";
import { askStep, failureOf, stepReason } from "./_ai-map.ts";
import { loadFields, checkAnswer, lostParts, IDS } from "./_ai-read-search.ts";
import { z } from "zod";
import { bodyOf, objectOf } from "../_body.ts";
/** The coverage table and its floor live in the helper (the check uses them); re-exported for tests and readers. */
export { COVERAGE, COVERAGE_FLOOR } from "./_ai-read-search.ts";

/** The AI step this route runs (ai-steps/read-search/). */
export const READ_SEARCH_STEP = "read-search";
/** The time the step may take. One named constant (the step answered in 2.4 to 6.9 seconds on its test lines). */
export const TIMEOUT_MS = 15000;
/** R-again: a second call is started only when at least this much of TIMEOUT_MS is left. */
export const SECOND_CALL_MIN_MS = 4000;
export const SENTENCE_MAX = 1000;
const LOG = "[app:v3-ai]";
const LISTS_FILE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../../public/app/ui/lists.ts");

/* Built once at load. A lists file that cannot be read does not stop the server: the route answers available false. */
let FIELDS: Field[] | null = null;
let FIELDS_FAULT: string | null = null;
/* Through JSON: plain lists of this realm, not of the lists file's context (a runner compares the input to its cases). */
try {
  FIELDS = JSON.parse(JSON.stringify(loadFields(LISTS_FILE)));
} catch (err) {
  FIELDS_FAULT = `the search fields could not be built from the app's lists file (${failureOf(err).code ?? failureOf(err).name ?? "error"})`;
  console.error(`${LOG} read-search: ${FIELDS_FAULT}`);
}

async function caller(ctx: Ctx) {
  const c = await resolveCaller(ctx);
  if (c.via !== "session" && c.via !== "app-token") ctx.fail("unauthenticated", "sign in to use the AI");
  if (c.inGroup === false) ctx.fail("forbidden", "this person is outside the group of the app");
}

/** The sentence, as typed; 400 when it is not 1 to SENTENCE_MAX characters after trim. The message never quotes it. */
/** The body of read-search: the sentence as typed (it is cut out of the answer as typed, trimmed and escaped). */
export const readSearchBodySchema = z.preprocess(
  objectOf,
  z.object({
    sentence: z
      .string({ error: "sentence is required: a text of 1 to 1000 characters" })
      .refine(s => s.trim() !== "", { error: "sentence is required: a text of 1 to 1000 characters" })
      .refine(s => s.trim().length <= SENTENCE_MAX, { error: `sentence is at most ${SENTENCE_MAX} characters` })
  })
);
export type ReadSearchBody = z.infer<typeof readSearchBodySchema>;

/** A text with every copy of the sentence (as typed, trimmed, and JSON-escaped) cut out. */
function cutSentence(text: string, sentence: string) {
  let t = String(text ?? "");
  const forms = [
    sentence,
    sentence.trim(),
    JSON.stringify(sentence).slice(1, -1),
    JSON.stringify(sentence.trim()).slice(1, -1)
  ];
  for (const f of [...new Set(forms)].filter(x => x.length > 0).sort((a, b) => b.length - a.length))
    t = t.split(f).join("[sentence]");
  return t;
}

/** { out, sample } or { reason }, within `limitMs`, through the step runner. Never throws; the reason never holds the sentence. */
async function runReadSearch(input: { sentence: string; today: string; fields: Field[] }, limitMs: number) {
  try {
    const { output, sample } = await askStep<import("./_ai-read-search.ts").Answer>(READ_SEARCH_STEP, input, limitMs);
    return { out: output, sample };
  } catch (err) {
    return { reason: cutSentence(stepReason(err, READ_SEARCH_STEP, limitMs), input.sentence) };
  }
}

/** whether the people search of the settings searches a role by its kind of employer; one that did not load searches nothing */
const employerKinds = (ctx: Ctx) =>
  peopleConnector({ db: ctx.db, check: false }).then(
    c => c.connector.employerKinds === true,
    () => false
  );

const off = (reason: string | null) => ({ available: false, reason });

export const routes = [
  {
    method: "POST",
    path: "/api/v3/ai/read-search",
    handler: async (ctx: Ctx) => {
      await caller(ctx);
      const { sentence } = await bodyOf(ctx, readSearchBodySchema);
      if (!FIELDS) return off(FIELDS_FAULT);

      const input = { sentence, today: new Date().toISOString().slice(0, 10), fields: FIELDS };
      const byEmployer = await employerKinds(ctx);
      const t0 = Date.now();
      const run = await runReadSearch(input, TIMEOUT_MS);
      if (run.reason !== undefined) {
        console.error(`${LOG} req=${ctx.requestId} read-search: ${run.reason}`);
        return off(run.reason);
      }
      let v = checkAnswer(sentence, run.out, FIELDS, byEmployer);
      if (!v.ok) {
        const reason = `the AI step ${READ_SEARCH_STEP} answered something that is not its declared form: ${v.fault}`;
        console.error(`${LOG} req=${ctx.requestId} read-search: ${reason}`);
        return off(reason);
      }
      /* R-again: the task sometimes writes a criterion and loses its content; a second call almost always answers right.
         Once only, with the same input, in the time left of TIMEOUT_MS; the answer that lost fewer wins, the first on a tie. */
      let calls = 1;
      let sample = run.sample;
      const lost1 = lostParts(v.dropped);
      const left = TIMEOUT_MS - (Date.now() - t0);
      if (lost1 > 0 && left >= SECOND_CALL_MIN_MS) {
        calls = 2;
        const again = await runReadSearch(input, left);
        if (again.sample) sample = true;
        const v2 = again.reason !== undefined ? null : checkAnswer(sentence, again.out, FIELDS, byEmployer);
        const lost2 = v2?.ok ? lostParts(v2.dropped) : null;
        const kept = lost2 !== null && lost2 < lost1 ? "second" : "first";
        if (v2?.ok && kept === "second") v = v2;
        const second = again.reason
          ? `failed (${again.reason})`
          : v2 && !v2.ok
            ? `unreadable (${v2.fault})`
            : `lost ${lost2}`;
        console.error(
          `${LOG} req=${ctx.requestId} read-search: second call ran: first lost ${lost1} criteria or ranges, second ${second}; kept the ${kept}`
        );
      }
      const ms = Date.now() - t0;
      if (v.dropped.length) {
        /* A field id the task invented is not echoed: it is text of the task, maybe of the sentence. */
        const whys = v.dropped.map(
          d => `${d.field !== null && IDS.includes(d.field) ? d.field : "unknown field"}: ${d.why}`
        );
        console.error(
          `${LOG} req=${ctx.requestId} read-search: ${v.criteria.length} criteria kept, ${v.dropped.length} dropped (${whys.join("; ")}), ${v.demoted.length} demoted, ${calls} call(s), ${ms} ms`
        );
      } else {
        console.log(
          `${LOG} req=${ctx.requestId} read-search: ${v.criteria.length} criteria kept, none dropped, ${v.demoted.length} demoted, ${calls} call(s), ${ms} ms`
        );
      }
      return {
        available: true,
        criteria: v.criteria,
        set_aside: v.set_aside,
        dropped: v.dropped,
        demoted: v.demoted,
        evaluate: v.evaluate,
        reasons: v.reasons,
        research: v.research,
        shares: v.shares,
        calls,
        ms,
        sample
      };
    }
  }
];
