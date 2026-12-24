/* The canned AI runner: it calls no model. For an input equal to the input of one of the step's own cases
   (cases/*.json of the step folder) it answers that case's expected output; for any other input it answers the
   first case's expected output with sample: true, and the screen shows the sample-answer line (public/app/ui/ai-badge.ts).
   A step with no case answers {} with sample: true. It needs no key: a stranger's first start runs on it. */

import { isDeepStrictEqual } from "node:util";
import { z } from "zod";

export const CANNED_SENTENCE =
  "the canned runner replays the cases' own answers; set the Nexus or the direct runner to test a prompt";

/* the first name of the person an input is about, when it is about one */
const Asked = z.object({ person: z.object({ firstName: z.string().min(1) }) });
const firstName = (input: unknown) => Asked.safeParse(input).data?.person.firstName;
/** the sample answer greets the person who was asked about, not the one of the case */
function greeting(output: unknown, from: string | undefined, to: string | undefined): unknown {
  if (!from || !to) return output;
  return JSON.parse(JSON.stringify(output), (_, v) => (typeof v === "string" ? v.replaceAll(from, to) : v));
}

export function cannedAnswer({
  input,
  cases = []
}: {
  input: unknown;
  cases?: import("../../../server/connectors/contracts/ai-steps.ts").RunInput["cases"];
}) {
  const hit = cases.find(c => isDeepStrictEqual(c.input, input));
  if (hit) return { output: hit.expected, sample: false };
  return {
    output: greeting(cases[0]?.expected ?? {}, firstName(cases[0]?.input), firstName(input)),
    sample: true
  };
}

export default {
  label: "Sample answers, no AI yet",
  sample: true,
  connect: { test: async () => ({ state: "connected" }) },
  run: async (req: import("../../../server/connectors/contracts/ai-steps.ts").RunInput) => cannedAnswer(req)
};
