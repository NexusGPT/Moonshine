// Moonshine contracts: the input and output shapes of the two AI tasks of step 1.
// Names are the ruling's; do not rename.
// Every task output is external input: parse it with these schemas before storing (never coerce).
import { z } from "zod";
import { idSchema, isoDateSchema, filledTextSchema, factorSchema, CRITERION_PRIORITIES, LANGUAGES } from "./base.ts";
import { markSchema, traitSchema, factorMarksSchema } from "./records.ts";

const words = (s: string) => s.trim().split(/\s+/).filter(Boolean).length;

/* Length limits of the AI tasks' free text. TARGET = what the task's prompt asks and what its eval scores
  . REFUSE = what this contract refuses at run time: twice the target, a guard against a runaway
   answer only. A strict limit at the target made "Read the need" fail on the hosted app for a correct answer. */
export const AI_TEXT_LIMITS = Object.freeze({
  criterionWords: { target: 9, refuse: 18 },
  traitWords: { target: 4, refuse: 8 },
  reasonLineWords: { target: 20, refuse: 40 }
});

// ---- app-read-need ----

/** needText: the client's text as pasted (English, French or Dutch). today: the day of the call. */
export const readNeedInputSchema = z.object({ needText: filledTextSchema, today: isoDateSchema }).strict();

/* crit-clear C1: `what` = one sentence, what counts on a CV for this criterion. Optional while the live task does not write it;
   absent, empty or null is fine; at most 240 characters. */
const criterionBase = {
  text: filledTextSchema.refine(t => words(t) <= AI_TEXT_LIMITS.criterionWords.refuse, { message: "at most 18 words" }),
  what: z.string().max(240, { message: "what is at most 240 characters" }).nullable().optional()
};
/** A stated criterion quotes needText; an assumed one has no quote and is a nice-to-have. */
export const readNeedCriterionSchema = z.union([
  z
    .object({
      ...criterionBase,
      priority: z.enum(CRITERION_PRIORITIES),
      factor: factorSchema,
      origin: z.literal("stated"),
      quote: filledTextSchema
    })
    .strict(),
  z
    .object({
      ...criterionBase,
      priority: z.literal("nice-to-have"),
      factor: factorSchema,
      origin: z.literal("assumed"),
      quote: z.null()
    })
    .strict()
]);
/** A deadline may carry its date; any other condition carries none. */
export const readNeedConditionSchema = z.union([
  z
    .object({
      text: filledTextSchema,
      kind: z.literal("deadline"),
      date: isoDateSchema.nullable(),
      quote: filledTextSchema
    })
    .strict(),
  z.object({ text: filledTextSchema, kind: z.literal("other"), date: z.null(), quote: filledTextSchema }).strict()
]);
export const readNeedOutputSchema = z
  .object({
    noNeed: z.boolean(),
    title: filledTextSchema.nullable(),
    criteria: z.array(readNeedCriterionSchema),
    conditions: z.array(readNeedConditionSchema),
    questions: z.array(filledTextSchema)
  })
  .strict()
  .refine(o => !o.noNeed || (o.title === null && o.criteria.length === 0 && o.conditions.length === 0), {
    message: "no need: title null, criteria and conditions empty",
    path: ["noNeed"]
  })
  .refine(o => o.noNeed || o.title !== null, { message: "a need has a title", path: ["title"] })
  .refine(o => o.criteria.filter(c => c.origin === "assumed").length <= 3, {
    message: "at most 3 assumed criteria",
    path: ["criteria"]
  });

// ---- app-judge-profile ----

/** asOf: the day of the call. profileLines: one fact per line, each starting with its part ("experience: …"). */
export const judgeProfileInputSchema = z
  .object({
    asOf: isoDateSchema,
    needTitle: filledTextSchema,
    criteria: z.array(
      z
        .object({
          id: idSchema,
          text: filledTextSchema,
          priority: z.enum(CRITERION_PRIORITIES),
          factor: factorSchema.nullable()
        })
        .strict()
    ),
    profileLines: z.array(z.string())
  })
  .strict();
export const judgeProfileOutputSchema = z
  .object({
    marks: z.array(markSchema),
    traits: z
      .array(
        traitSchema.refine(t => words(t.trait) <= AI_TEXT_LIMITS.traitWords.refuse, {
          message: "a trait is at most 8 words",
          path: ["trait"]
        })
      )
      .max(5),
    factorMarks: factorMarksSchema,
    reasonLine: filledTextSchema.refine(t => words(t) <= AI_TEXT_LIMITS.reasonLineWords.refuse, {
      message: "at most 40 words"
    })
  })
  .strict();

/** The check a schema alone cannot make: every input criterion id is marked exactly once, and no other id. */
export const marksCoverCriteria = (
  input: { criteria: { id: string }[] },
  output: { marks: { criterionId: string }[] }
) => {
  const want = input.criteria.map(c => c.id).sort();
  const have = output.marks.map(m => m.criterionId).sort();
  return want.length === have.length && want.every((id, i) => id === have[i]);
};

/** What the write-message task answers: its text, without the signature. */
export const writeMessageOutputSchema = z
  .object({ language: z.enum(LANGUAGES), subject: z.string().nullable(), text: filledTextSchema })
  .strict();
