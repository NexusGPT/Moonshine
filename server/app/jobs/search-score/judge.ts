/* One profile through the AI step judge-profile (ai-steps/judge-profile/), run by server/ai/step.ts runStep with
   the runner the settings name for the step. The answer is checked against judgeProfileOutputSchema and against
   marksCoverCriteria (every criterion marked once, no other) BEFORE any row is written. Any failure (refusal,
   time-out, outside the schema, a mark missing) throws with the real reason: the job keeps that profile as
   "not scored" with this reason. The evaluation carries sample: true when the runner's answer is a sample. */

import { judgeProfileOutputSchema, marksCoverCriteria } from "../../../../src/contracts/index.ts";
import { runStep as stepRunner } from "../../../ai/step.ts";
import type { NeedContext } from "./need-context.ts";
import type { Mark, Trait, FactorMark } from "../../../../src/contracts/types.ts";
import { profileLines } from "./profile-lines.ts";
import { JUDGE_TIMEOUT_MS } from "./constants.ts";

/** The AI step of the judge. */
export const JUDGE_STEP = "judge-profile";

export class JudgeError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "JudgeError";
  }
}

/** The runner of a step: answers { output, sample }. */
export type RunStep = (name: string, input: JudgeInput) => Promise<{ output: unknown; sample?: boolean }>;
export type JudgeInput = {
  asOf: string;
  needTitle: string;
  criteria: { id: string; text: string; priority: string; factor: string | null }[];
  profileLines: string[];
};

/** runStep(step, input) within `timeoutMs`: { output, sample }, or throws when late. */
async function within(runStep: RunStep, input: JudgeInput, timeoutMs: number) {
  let timer;
  const late = new Promise<never>((_, reject) => {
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

export async function judgeProfile({
  runStep = stepRunner,
  runTask,
  ctx,
  person,
  asOf
}: {
  runStep?: RunStep;
  runTask?: (step: string, input: JudgeInput, options: { schema: unknown; timeoutMs: number }) => Promise<unknown>;
  ctx: Pick<NeedContext, "needTitle" | "criteria">;
  person: Parameters<typeof profileLines>[0];
  asOf: string;
}): Promise<{ marks: Mark[]; traits: Trait[]; factorMarks: FactorMark[]; reasonLine: string; sample: boolean }> {
  /* A port runTask(step, input, { schema, timeoutMs }) answers the output itself. */
  if (runTask)
    runStep = async (step, input) => ({
      output: await runTask(step, input, { schema: judgeProfileOutputSchema, timeoutMs: JUDGE_TIMEOUT_MS }),
      sample: false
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
    const p = judgeProfileOutputSchema.safeParse(got?.output);
    if (!p.success)
      throw new Error(`the answer is outside the output schema: ${p.error.issues[0]?.message ?? "invalid"}`);
    out = p.data;
    sample = got.sample === true;
  } catch (e) {
    throw new JudgeError(
      e instanceof Error && e.message ? `the judge step failed: ${e.message}` : "the judge step failed"
    );
  }
  if (!marksCoverCriteria(input, out)) throw new JudgeError("the judge step did not mark every criterion exactly once");
  return { ...out, sample };
}
