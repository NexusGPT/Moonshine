/* The canned AI runner: it calls no model. For an input equal to the input of one of the step's own cases
   (cases/*.json of the step folder) it answers that case's expected output; for any other input it answers the
   first case's expected output with sample: true, and the screen shows the sample-answer line (public/app/ui/ai-badge.js).
   A step with no case answers {} with sample: true. It needs no key: a stranger's first start runs on it. */

import { isDeepStrictEqual } from "node:util";

export const CANNED_SENTENCE =
  "the canned runner replays the cases' own answers; set the Nexus or the direct runner to test a prompt";

/** @param {{ input: unknown, cases?: import("../../../server/connectors/contracts/ai-steps.mjs").RunInput["cases"] }} given */
export function cannedAnswer({ input, cases = [] }) {
  const hit = cases.find(c => isDeepStrictEqual(c.input, input));
  if (hit) return { output: hit.expected, sample: false };
  return { output: cases[0]?.expected ?? {}, sample: true };
}

export default {
  label: "Canned answers (no AI)",
  sample: true,
  connect: { test: async () => ({ state: "connected" }) },
  run: async (/** @type {import("../../../server/connectors/contracts/ai-steps.mjs").RunInput} */ req) =>
    cannedAnswer(req)
};
