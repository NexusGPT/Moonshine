/* Check of the runner (red on purpose): a step that throws a plain error, not an assertion.
   Expected print: FAIL SELF#1 throws a plain error, then the text "boom: not an assertion". */

import { test, step } from "../journey.mjs";

test("failure kind: a step throws", async () => {
  await step("SELF#1", "throws a plain error", async () => {
    throw new Error("boom: not an assertion");
  });
});
