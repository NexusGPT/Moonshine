/* Check of the runner (red on purpose): a failure outside any named step.
   Expected print: FAIL SELF (no named step): <the test's title>, then the assertion. */

import { test, expect } from "../journey.mjs";

test("failure kind: an assertion outside any step", async () => {
  expect(2 + 2, "failure kind: arithmetic outside a step").toBe(5);
});
