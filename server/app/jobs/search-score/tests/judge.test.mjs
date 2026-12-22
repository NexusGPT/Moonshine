/* The judge of the search job runs the AI step judge-profile (ai-steps/judge-profile/) through server/ai/step.mjs
   runStep, the way the AI routes do: the canned runner replays the step's own case, and a sample answer carries
   sample: true onto the evaluation. No database, no outside call. Every need and profile is invented.
   Run: node --test server/app/jobs/search-score/tests/judge.test.mjs */

import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runStep, promptText } from "../../../../ai/step.mjs";
import { judgeProfile, JudgeError, JUDGE_STEP } from "../judge.mjs";

const CASE = JSON.parse(
  readFileSync(
    new URL("../../../../../ai-steps/judge-profile/cases/07-sparse-profile-all-open.json", import.meta.url),
    "utf8"
  )
);
const CTX = { needTitle: CASE.input.needTitle, criteria: CASE.input.criteria };
const PERSON = { headline: "Compliance consultant, open to new missions" };
const ASOF = CASE.input.asOf;
const canned = (step, input) => runStep(step, input, { settings: null, runner: "canned" });

test("the step is judge-profile, the folder ai-steps/judge-profile/", () => {
  assert.equal(JUDGE_STEP, "judge-profile");
});

test("through the canned runner, the case's own need and profile answer the case's output, sample false", async () => {
  const ev = await judgeProfile({ runStep: canned, ctx: CTX, person: PERSON, asOf: ASOF });
  assert.deepEqual({ ...ev, sample: undefined }, { ...CASE.expected, sample: undefined });
  assert.equal(ev.sample, false);
});

test("the runner gets the step's folder: its prompt and output schema", async () => {
  /** @type {import("../../../../connectors/contracts/ai-steps.mjs").RunInput | undefined} */
  let req;
  const connector = {
    run: async r => {
      req = r;
      return { output: CASE.expected, sample: true };
    }
  };
  const ev = await judgeProfile({
    runStep: (s, i) => runStep(s, i, { settings: null, connector }),
    ctx: CTX,
    person: PERSON,
    asOf: ASOF
  });
  assert.ok(req);
  assert.equal(req.step, "judge-profile");
  assert.equal(
    req.prompt,
    promptText(readFileSync(new URL("../../../../../ai-steps/judge-profile/prompt.md", import.meta.url), "utf8"))
  );
  assert.deepEqual(req.input, CASE.input);
  assert.equal(ev.sample, true, "a sample answer carries sample: true");
});

test("the canned runner's sample answer for another profile marks other criteria: the profile is not scored", async () => {
  await assert.rejects(
    judgeProfile({ runStep: canned, ctx: CTX, person: { headline: "Invented planner" }, asOf: ASOF }),
    e => e instanceof JudgeError && /did not mark every criterion/.test(e.message)
  );
});

test("an answer outside the output schema is refused with the reason", async () => {
  await assert.rejects(
    judgeProfile({
      runStep: async () => ({ output: { marks: "none" }, sample: false }),
      ctx: CTX,
      person: PERSON,
      asOf: ASOF
    }),
    e => e instanceof JudgeError && /the judge step failed/.test(e.message)
  );
});

test("a runner that fails is the reason of the profile not scored", async () => {
  await assert.rejects(
    judgeProfile({
      runStep: async () => {
        throw new Error("the AI step judge-profile could not be reached");
      },
      ctx: CTX,
      person: PERSON,
      asOf: ASOF
    }),
    /the judge step failed: the AI step judge-profile could not be reached/
  );
});
