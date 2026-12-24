/* When the checklist of Home calls a step done (setup.ts). Invented data only.
   Run: node --test server/app/routes/v3/setup.test.ts */
import assert from "node:assert/strict";
import { test } from "node:test";
import { stepDone } from "./setup.ts";

test("a step is done with a real service that is connected", () => {
  assert.equal(stepDone({}, { state: "connected" }), true);
  assert.equal(stepDone({ sample: true }, { state: "connected" }), false);
  assert.equal(stepDone({}, { state: "failed" }), false);
  assert.equal(stepDone({}, undefined), false);
});
