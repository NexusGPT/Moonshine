/* The port `writeMessage(input)` of the outreach and sequences use cases: the AI step write-message
   (ai-steps/write-message/) run by server/ai/step.mjs runStep with the runner the settings name for the step.
   It answers { language, subject, text, sample }: sample is true when the runner's answer is a sample (the canned
   runner). A step that is not ready, a runner that fails or an answer outside writeMessageOutputSchema throws an
   OutreachError with a plain reason (never the input, never a setting's value). The tests swap the runner. */

import { runStep as stepRunner } from "../../../ai/step.mjs";
import { writeMessageOutputSchema } from "../../../../src/contracts/screens/api-outreach.mjs";
import { OutreachError } from "./errors.mjs";
import { faultOf } from "../../db/database.mjs";
import { WRITE_STEP } from "./constants.mjs";

/** The port the outreach and sequences use cases write messages through.
    @typedef {import("zod").input<typeof import("../../../../src/contracts/screens/api-outreach.mjs").writeMessageInputSchema>} WriteMessageInput
    @typedef {(input: WriteMessageInput) => Promise<{ language: string, subject: string | null, text: string, sample?: boolean }>} WriteMessage */

const RUNNER = { run: stepRunner };
/** Tests only: answer every step through `fn(step, input)` -> { output, sample }; no argument puts runStep back. */
/** @param {typeof stepRunner} [fn] */
export function useStepRunner(fn) {
  RUNNER.run = fn || stepRunner;
}

/** @param {Parameters<typeof stepRunner>[1]} input */
export async function writeMessageStep(input) {
  let got;
  try {
    got = await RUNNER.run(WRITE_STEP, input);
  } catch (e) {
    const fault = faultOf(e);
    if (fault.name === "StepError")
      throw new OutreachError(
        "unavailable",
        `The AI step "${WRITE_STEP}" is not ready on this server: ${String(fault.message).replace(/^AI step [a-z0-9-]+: /, "")}`,
        null
      );
    if (fault.code === "refused")
      throw new OutreachError("refused", `The AI step "${WRITE_STEP}" refused the request`, null);
    throw new OutreachError("unavailable", `The AI step "${WRITE_STEP}" could not be reached`, null);
  }
  const p = writeMessageOutputSchema.safeParse(got?.output);
  if (!p.success) throw new OutreachError("internal", `The AI step "${WRITE_STEP}" answered outside its schema`, null);
  return { ...p.data, sample: got.sample === true };
}
