/* Check of the runner (red on purpose): a step that runs out of time. The test's limit is 1.5 s and the
   step waits 5 s. Expected print: FAIL SELF#1 waits longer than the test's time, and the line
   "the test ran out of time". */

import { test, step } from "../journey.mjs";

test("failure kind: a step runs out of time", async ({ page }) => {
  test.setTimeout(1500);
  await step("SELF#1", "waits longer than the test's time", async () => {
    await page.waitForTimeout(5000);
  });
});
