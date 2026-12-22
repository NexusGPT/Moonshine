/* The ports the need actions use: the AI step runner (server/ai/step.ts runStep, the step's folder ai-steps/<step>/
   and the runner the settings name for it) and the live stream's publish. The tests swap the runner (useStepRunner). */

import { runStep as stepRunner } from "../../../ai/step.ts";

export { publish } from "../../stream/index.ts";

const RUNNER = { run: stepRunner };
/** One AI step for one input: { output, sample }. */
export const runStep = (step: Parameters<typeof stepRunner>[0], input: Parameters<typeof stepRunner>[1]) =>
  RUNNER.run(step, input);
/** Tests only: answer every step through `fn(step, input)`; no argument puts runStep back. */
export function useStepRunner(fn?: typeof stepRunner | null) {
  RUNNER.run = fn || stepRunner;
}
