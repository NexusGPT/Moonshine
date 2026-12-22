/* The step runner of the search job's tests: server/ai/step.mjs runStep with the folder ai-steps/judge-profile/ and,
   as its runner, an invented judge that answers every profile by a fixed rule over its lines (mockJudgeProfile of the
   journeys' fixtures), after `delayMs`. No model, no outside call. */

import { runStep } from "../../../../ai/step.mjs";
import { mockJudgeProfile } from "../../../../../journeys/fixtures/mock-nexus.mjs";

const wait = ms => new Promise(ok => setTimeout(ok, ms));

/** A connector of the ai-steps kind that judges by the fixed rule; `sample` is the flag it answers. */
export const fixtureJudge = ({ delayMs = 0, sample = false } = {}) => ({
  run: async ({ input }) => {
    if (delayMs) await wait(delayMs);
    return { output: mockJudgeProfile(input), sample };
  }
});

/** runStep(step, input) -> { output, sample } through the fixture judge. */
export const judgeStep = opts => {
  const connector = fixtureJudge(opts);
  return (step, input) => runStep(step, input, { settings: null, connector });
};
