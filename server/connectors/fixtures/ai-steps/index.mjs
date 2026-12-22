/* The fixture AI runner (invented test connector): a runner of the "direct" kind. It sends the step's prompt and
   input to a chat interface and reads the answer as JSON. The chat is the stub of server/ai/fixtures/chat-stub.mjs
   unless the create function is given another one ({ chat }); it never calls an outside service. */

/** @import { AiStepsConnector } from "../../contracts/ai-steps.mjs" */
import { createChatStub } from "../../../ai/fixtures/chat-stub.mjs";

/** @param {{ chat?: ReturnType<typeof createChatStub> }} [opts] @returns {AiStepsConnector} */
export function createFixtureRunner({ chat = createChatStub() } = {}) {
  return {
    label: "Fixture AI runner",
    connect: { test: async () => ({ state: "connected" }) },
    run: async ({ step, prompt, input, model }) => {
      const answer = await chat.complete({
        model: model ?? "fixture-model",
        messages: [
          { role: "system", content: prompt },
          { role: "user", content: JSON.stringify({ step, input }) }
        ]
      });
      return { output: JSON.parse(answer.content), sample: false };
    }
  };
}

export default createFixtureRunner();
