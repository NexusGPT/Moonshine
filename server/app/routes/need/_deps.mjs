/* The ports the need actions use: the AI step runner (server/ai/step.mjs runStep, the step's folder ai-steps/<step>/
   and the runner the settings name for it) and the live stream's publish. The tests swap the runner (useStepRunner). */

import { runStep as stepRunner } from "../../../ai/step.mjs";

export { publish } from "../../stream/index.mjs";

const RUNNER = { run: stepRunner };
/** One AI step for one input: { output, sample }. */
/** @param {Parameters<typeof stepRunner>[0]} step @param {Parameters<typeof stepRunner>[1]} input */
export const runStep = (step, input) => RUNNER.run(step, input);
/** Tests only: answer every step through `fn(step, input)`; no argument puts runStep back. */
/** @param {typeof stepRunner | null} [fn] */
export function useStepRunner(fn) {
  RUNNER.run = fn || stepRunner;
}
