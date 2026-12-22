/* One profile through the AI step judge-profile (ai-steps/judge-profile/), run by server/ai/step.mjs runStep with
   the runner the settings name for the step. The answer is checked against judgeProfileOutputSchema and against
   marksCoverCriteria (every criterion marked once, no other) BEFORE any row is written. Any failure (refusal,
   time-out, outside the schema, a mark missing) throws with the real reason: the job keeps that profile as
   "not scored" with this reason. The evaluation carries sample: true when the runner's answer is a sample. */

import { judgeProfileOutputSchema, marksCoverCriteria } from "../../../../src/contracts/index.mjs";
import { runStep as stepRunner } from "../../../ai/step.mjs";
/** @import { NeedContext } from "./need-context.mjs" */
/** @import { SearchPerson } from "./sources.mjs" */
/** @import { Mark, Trait, FactorMark } from "../../../../src/contracts/types.ts" */
import { profileLines } from "./profile-lines.mjs";
import { JUDGE_TIMEOUT_MS } from "./constants.mjs";

/** The AI step of the judge. */
export const JUDGE_STEP = "judge-profile";

export class JudgeError extends Error {
  /** @param {string} message */
  constructor(message) {
    super(message);
    this.name = "JudgeError";
  }
}

/** The runner of a step: answers { output, sample }, with `checked` when the output was already checked against its schema.
    @typedef {(name: string, input: JudgeInput) => Promise<{ output: unknown, sample?: boolean, checked?: boolean }>} RunStep
    What the judge step is asked.
    @typedef {{ asOf: string, needTitle: string, criteria: { id: string, text: string, priority: string, factor: string | null }[], profileLines: string[] }} JudgeInput */

/** runStep(step, input) within `timeoutMs`: { output, sample }, or throws when late.
    @param {RunStep} runStep @param {JudgeInput} input */
async function within(runStep, input, /** @type {number} */ timeoutMs) {
  let timer;
  const late = new Promise((_, reject) => {
    timer = setTimeout(
      () => reject(new Error(`the AI step "${JUDGE_STEP}" timed out after ${timeoutMs} ms`)),
      timeoutMs
    );
    timer.unref?.();
  });
  try {
    return await Promise.race([Promise.resolve().then(() => runStep(JUDGE_STEP, input)), late]);
  } finally {
    clearTimeout(timer);
  }
}

/** @param {{ runStep?: RunStep, runTask?: (step: string, input: JudgeInput, options: { schema: unknown, timeoutMs: number }) => Promise<unknown>,
      ctx: Pick<NeedContext, "needTitle" | "criteria">, person: Parameters<typeof profileLines>[0], asOf: string }} args
    @returns {Promise<{ marks: Mark[], traits: Trait[], factorMarks: FactorMark[], reasonLine: string, sample: boolean }>} */
export async function judgeProfile({ runStep = stepRunner, runTask, ctx, person, asOf }) {
  /* A port runTask(step, input, { schema, timeoutMs }) answers the output itself, checked against the schema it is given. */
  if (runTask)
    runStep = async (step, input) => ({
      output: await runTask(step, input, { schema: judgeProfileOutputSchema, timeoutMs: JUDGE_TIMEOUT_MS }),
      sample: false,
      checked: true
    });
  const input = {
    asOf,
    needTitle: ctx.needTitle,
    criteria: ctx.criteria.map(c => ({ id: c.id, text: c.text, priority: c.priority, factor: c.factor ?? null })),
    profileLines: profileLines(person)
  };
  let out, sample;
  try {
    const got = await within(runStep, input, JUDGE_TIMEOUT_MS);
    if (got?.checked === true) out = got.output;
    else {
      const p = judgeProfileOutputSchema.safeParse(got?.output);
      if (!p.success)
        throw new Error(`the answer is outside the output schema: ${p.error.issues[0]?.message ?? "invalid"}`);
      out = p.data;
    }
    sample = got.sample === true;
  } catch (e) {
    throw new JudgeError(
      e instanceof Error && e.message ? `the judge step failed: ${e.message}` : "the judge step failed"
    );
  }
  if (!marksCoverCriteria(input, out)) throw new JudgeError("the judge step did not mark every criterion exactly once");
  return { ...out, sample };
}
