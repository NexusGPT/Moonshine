/* The AI runner contract: run() answers one AI step for one input. The step folder (prompt.md,
   input.schema.json, output.schema.json, cases/*.json) is read by the core (server/ai/step.mjs) and handed over;
   the runner never reads a step folder itself. sample: true when the answer is not the model's own (the canned
   runner's answer for an input that is not one of the step's cases). Guide: docs/ai-steps.md. */

import { z } from "zod";
import { contract } from "./_shapes.mjs";

export const runInput = z
  .object({
    step: z.string().regex(/^[a-z0-9-]{1,40}$/),
    prompt: z.string(),
    input: z.record(z.string(), z.unknown()),
    inputSchema: z.record(z.string(), z.unknown()),
    outputSchema: z.record(z.string(), z.unknown()),
    cases: z.array(
      z
        .object({
          name: z.string(),
          input: z.record(z.string(), z.unknown()),
          expected: z.record(z.string(), z.unknown())
        })
        .strict()
    ),
    model: z.string().optional()
  })
  .strict();

export const runOutput = z.object({ output: z.record(z.string(), z.unknown()), sample: z.boolean() }).strict();

const spec = contract({
  kind: "ai-steps",
  functions: {
    run: {
      required: true,
      input: runInput,
      output: runOutput,
      example: {
        step: "contract-test",
        prompt: "Invented prompt: repeat the text.",
        input: { text: "invented" },
        inputSchema: { type: "object" },
        outputSchema: { type: "object" },
        cases: [{ name: "one", input: { text: "invented" }, expected: { echo: "invented" } }]
      },
      words: "the output of one step for one input; sample true when the answer is not the model's own"
    }
  }
});
export default spec;

/** @typedef {z.infer<typeof runInput>} RunInput */
/** @typedef {z.infer<typeof runOutput>} RunOutput */

/** @typedef {import("./_shapes.mjs").ConnectorOf<typeof spec>} AiStepsConnector */
