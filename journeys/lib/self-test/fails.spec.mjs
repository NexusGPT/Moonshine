/* Self-test of the runner: this spec must FAIL, at the assertion named below, and the runner must
   print that assertion with the journey, the step number and the step's words. */

import { test, expect, step } from "../journey.mjs";

test("self-test: a step that fails at a named assertion", async () => {
  await step("SELF#1", "adds one and one the right way", async () => {
    expect(1 + 1, "self-test: this step must pass").toBe(2);
  });
  await step("SELF#2", "expects two and gets one", async () => {
    const got = 1;
    expect(got, "self-test: expected 2 got 1").toBe(2);
  });
});
