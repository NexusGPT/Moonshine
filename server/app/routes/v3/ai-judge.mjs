/* The rules (decide.js) count; the decision model judges.

   Request  { kind: "must" | "nice", question: string (1 to 400), levels?: [{ s, t }] (nice: at least 2),
              lines: [string] (the chosen sections of one profile; with "only" set, the screen sends only the lines of the
              roles a computed part matched) }
   Answer   200 { available: true,  stated: true,  kind, answer: boolean | null, level: 1..10 | null, reading: 0..10, reason: null, sample }
            200 { available: true,  stated: false, ..., reading: null, reason: "no line to read", sample: false }   no line left: no call
            200 { available: false, stated: false, ..., reason, sample: false }   the step is not ready on this server (its folder)
            400 a wrong request; 401 no caller; 503 the step failed, took over 25 s, or answered outside its type or range.
   ONE AI step, judge-criterion (ai-steps/judge-criterion/), answers { answer: boolean, level: 1..10 } for every kind; the
   route keeps `answer` for a must-have and `level` for a nice-to-have. Level texts have s from 1 to 10.
   `reading` is what decide.js reads for the part (ctx.readings[key], 0 to 10): answer true -> 10, false -> 0; level -> level.

   The step gets ONLY { kind, question, levels, lines } with each line numbered "1. …": no other field of the request
   is sent. It runs through the step runner (_ai-map.mjs askStep: server/ai/step.mjs runStep and the runner the settings
   name); `sample` is true when the canned runner answered with a sample. No body is logged. */

import { resolveCaller } from "../../identity/caller.mjs";
import { z } from "zod";
import { bodyOf } from "../_body.mjs";
import { askStep, stepReason } from "./_ai-map.mjs";

const STEP = "judge-criterion";
export const JUDGE_LIMITS = Object.freeze({
  questionChars: 400,
  levels: 11,
  levelTextChars: 200,
  lines: 300,
  lineChars: 1000,
  jsonChars: 60000
});
/** The time the step may take. Tests shorten it. */
export const JUDGE_TIMING = { timeoutMs: 25000 };
const LOG = "[app:v3-ai]";

async function caller(ctx) {
  const c = await resolveCaller(ctx);
  if (c.via !== "session" && c.via !== "app-token") ctx.fail("unauthenticated", "sign in to use the AI");
  if (c.inGroup === false) ctx.fail("forbidden", "this person is outside the group of the app");
}

/** The request, checked; or { field, message } for a 400. */
const LEVEL_FAULT =
  "levels: each level has s, a whole number from 1 to 10 (the decision model scores 2 to 10 levels; 0 is refused)";
const LEVEL_TEXT = `each level has t, a text of 1 to ${JUDGE_LIMITS.levelTextChars} characters`;
const LINE = `each line is a text of at most ${JUDGE_LIMITS.lineChars} characters`;

/** The body of the judge route: a criterion (must or nice, with its levels), and the lines of one person to read. */
export const judgeBodySchema = z
  .object(
    {
      kind: z.enum(["must", "nice"], { error: 'kind is "must" or "nice"' }),
      question: z
        .string({ error: "question is required" })
        .refine(q => q.trim() !== "", { error: "question is required" })
        .max(JUDGE_LIMITS.questionChars, { error: `question is at most ${JUDGE_LIMITS.questionChars} characters` }),
      levels: z
        .array(
          z.object(
            {
              s: z.int({ error: LEVEL_FAULT }).min(1, { error: LEVEL_FAULT }).max(10, { error: LEVEL_FAULT }),
              t: z
                .string({ error: LEVEL_TEXT })
                .refine(t => t.trim() !== "", { error: LEVEL_TEXT })
                .max(JUDGE_LIMITS.levelTextChars, { error: LEVEL_TEXT })
            },
            { error: LEVEL_FAULT }
          ),
          { error: "levels is a list of { s, t }" }
        )
        .max(JUDGE_LIMITS.levels, { error: `at most ${JUDGE_LIMITS.levels} levels` })
        .nullish()
        .transform(l => l ?? []),
      lines: z
        .array(z.string({ error: LINE }).max(JUDGE_LIMITS.lineChars, { error: LINE }), {
          error: "lines is a list of texts"
        })
        .max(JUDGE_LIMITS.lines, { error: `at most ${JUDGE_LIMITS.lines} lines` })
        .refine(l => JSON.stringify(l).length <= JUDGE_LIMITS.jsonChars, {
          error: `lines is at most ${JUDGE_LIMITS.jsonChars} characters as JSON`
        })
    },
    { error: "the body is an object" }
  )
  // a nice-to-have is read on its levels: it needs two of them
  .superRefine((b, zc) => {
    if (b.kind === "nice" && b.levels.length < 2)
      zc.addIssue({ code: "custom", message: "a nice-to-have needs at least 2 level texts", path: ["levels"] });
  });
/** @typedef {z.infer<typeof judgeBodySchema>} JudgeBody */

/** The task input: only these four fields, the lines numbered. */
export function judgeInput(b) {
  const lines = b.lines
    .map(x => x.trim())
    .filter(Boolean)
    .map((x, i) => `${i + 1}. ${x}`);
  return {
    kind: b.kind,
    question: b.question.trim(),
    levels: b.levels.map(l => ({ s: l.s, t: l.t.trim() })),
    lines
  };
}

/** The decision task's answer, checked: { ok, answer, level, reading } or { ok: false, fault }.
    ONE judge task answers with exactly two fields: `answer` (boolean) and `level` (whole number 1 to 10).
    A must-have uses `answer` (reading 10 or 0, level null); a nice-to-have uses `level` (reading = level, answer null). */
export function checkJudgeAnswer(kind, out) {
  if (!out || typeof out !== "object" || Array.isArray(out)) return { ok: false, fault: "the answer is not an object" };
  const keys = Object.keys(out).sort();
  if (keys.length !== 2 || keys[0] !== "answer" || keys[1] !== "level")
    return { ok: false, fault: 'the answer holds exactly two fields, "answer" and "level"' };
  if (typeof out.answer !== "boolean") return { ok: false, fault: "answer must be true or false" };
  if (!Number.isInteger(out.level) || out.level < 1 || out.level > 10)
    return { ok: false, fault: "level must be a whole number from 1 to 10" };
  if (kind === "must") return { ok: true, answer: out.answer, level: null, reading: out.answer ? 10 : 0 };
  return { ok: true, answer: null, level: out.level, reading: out.level };
}

async function runJudge(ctx, input) {
  try {
    return await askStep(STEP, input, JUDGE_TIMING.timeoutMs);
  } catch (err) {
    const reason = stepReason(err, STEP, JUDGE_TIMING.timeoutMs);
    console.error(`${LOG} req=${ctx.requestId} judge: ${reason}`);
    if (err?.name === "StepError") return { notReady: reason };
    ctx.fail("unavailable", reason);
  }
}

const empty = (kind, extra) => ({
  available: true,
  stated: false,
  kind,
  answer: null,
  level: null,
  reading: null,
  reason: null,
  sample: false,
  ...extra
});

export const routes = [
  {
    method: "POST",
    path: "/api/v3/ai/judge",
    handler: async ctx => {
      await caller(ctx);
      const b = await bodyOf(ctx, judgeBodySchema);
      const input = judgeInput(b);
      if (!input.lines.length) return empty(b.kind, { reason: "no line to read: not stated" });
      const got = await runJudge(ctx, input);
      if (got.notReady) return empty(b.kind, { available: false, reason: got.notReady });
      const v = checkJudgeAnswer(b.kind, got.output);
      if (!v.ok) {
        console.error(`${LOG} req=${ctx.requestId} judge: refused, ${v.fault}`);
        ctx.fail("unavailable", `the AI judge answered outside its type or range: ${v.fault}`, "answer");
      }
      return {
        available: true,
        stated: true,
        kind: b.kind,
        answer: v.answer,
        level: v.level,
        reading: v.reading,
        reason: null,
        sample: got.sample
      };
    }
  }
];
