/* The direct AI runner: it answers an AI step with a model called through the common chat interface (lib/chat-http.mjs),
   any provider that answers it. Contract: server/connectors/contracts/ai-steps.mjs; guide: docs/connectors/ai-steps.md.

   Where its settings come from (no value is ever written to a log or an error):
     the address   the environment, MOONSHINE_AI_DIRECT_ADDRESS (http or https, the part before /chat/completions)
     the key       a key typed on Connections, else the environment's MOONSHINE_AI_DIRECT_KEY (keyFor, server/connectors/keys.mjs)
     the model     the step's own model of the settings (ai_steps.<step>.model, handed to run() as model), else the
                   environment's MOONSHINE_AI_DIRECT_MODEL

   run(): the request is checked against the contract and the input against the step's input format (a protected field,
   server/connectors/protected.mjs, is refused); the model gets the step's prompt and output format as the system message
   and { step, input } as JSON in the user message. Its answer (JSON, a fenced block too) is checked against the step's
   output format; an answer outside it is asked again once, with what was wrong, then refused (ConnectorError invalid).
   The answer is the model's own: sample false.

   createDirectRunner({ chat, model }) is the same runner over any chat object ({ complete({ model, messages }) -> { content } },
   server/ai/fixtures/chat-stub.mjs for one). The default export create({ env, typedKey?, timeoutMs? }) answers the
   runner over HTTP; typedKey() answers the key typed on Connections, or nothing. */

import { isDeepStrictEqual } from "node:util";
import { runInput } from "../../../server/connectors/contracts/ai-steps.mjs";
import { ConnectorError } from "../../../server/connectors/errors.mjs";
import { keyFor } from "../../../server/connectors/keys.mjs";
import { protectedPaths } from "../../../server/connectors/protected.mjs";
import { schemaIssues } from "./lib/json-schema.mjs";
import { httpChat } from "./lib/chat-http.mjs";

/** @import { Given, Env } from "../../../server/connectors/contracts/_shapes.mjs" */
/** @import { RunInput } from "../../../server/connectors/contracts/ai-steps.mjs" */
/** @import { Chat, Message } from "./lib/chat-http.mjs" */

export const ENV = Object.freeze({
  address: "MOONSHINE_AI_DIRECT_ADDRESS",
  key: "MOONSHINE_AI_DIRECT_KEY",
  model: "MOONSHINE_AI_DIRECT_MODEL"
});
export const LABEL = "A model through the common chat interface";
const ASKS = 2;

/** The request, checked: the contract's shape, the input's format, no protected field. Throws ConnectorError invalid. */
function checkRequest(/** @type {unknown} */ req) {
  const p = runInput.safeParse(req);
  if (!p.success)
    throw new ConnectorError(
      "invalid",
      `the request does not have the ai-steps contract's shape: ${p.error.issues[0].path.join(".") || "request"}: ${p.error.issues[0].message}`
    );
  const leak = protectedPaths(p.data.input);
  if (leak.length)
    throw new ConnectorError(
      "invalid",
      `the input has a protected field (${leak.join(", ")}): no AI input carries age, gender, origin, religion, health or family situation`
    );
  const issues = schemaIssues(p.data.input, p.data.inputSchema);
  if (issues.length)
    throw new ConnectorError(
      "invalid",
      `the input is not in the step's input format: ${issues.slice(0, 5).join("; ")}`
    );
  return p.data;
}

/** The JSON object of a model's text (a fenced code block too), or undefined. */
export function readAnswer(/** @type {unknown} */ text) {
  const m = /^\s*```[a-z]*\s*\n?([\s\S]*?)\n?\s*```\s*$/i.exec(String(text));
  try {
    const v = JSON.parse(m ? m[1] : String(text));
    return v && typeof v === "object" && !Array.isArray(v) ? v : undefined;
  } catch {
    return undefined;
  }
}

async function answer(
  /** @type {Chat | undefined} */ chat,
  /** @type {string | undefined} */ model,
  /** @type {RunInput} */ { step, prompt, input, outputSchema }
) {
  /** @type {Message[]} */
  const messages = [
    {
      role: "system",
      content: `${prompt.trim()}\n\nAnswer with one JSON object and nothing else. Its output format (JSON Schema):\n${JSON.stringify(outputSchema)}`
    },
    { role: "user", content: JSON.stringify({ step, input }) }
  ];
  /** @type {string[]} */
  let issues = [];
  for (let ask = 1; ask <= ASKS; ask++) {
    if (!chat) throw new TypeError("no chat is set");
    const { content } = await chat.complete({ model, messages });
    const out = readAnswer(content);
    issues = out === undefined ? ["(the answer): is not one JSON object"] : schemaIssues(out, outputSchema);
    if (!issues.length) return { output: out, sample: false };
    messages.push(
      { role: "assistant", content: String(content) },
      {
        role: "user",
        content: `That answer is not in the output format: ${issues.slice(0, 5).join("; ")}. Answer again with one JSON object in the output format, and nothing else.`
      }
    );
  }
  throw new ConnectorError(
    "invalid",
    `the model's answer is not in the step's output format after ${ASKS} asks: ${issues.slice(0, 5).join("; ")}`
  );
}

/** @param {{ chat?: Chat, model?: string }} [given] */
export function createDirectRunner({ chat, model: defaultModel } = {}) {
  return {
    label: LABEL,
    connect: { test: async () => ({ state: "connected" }) },
    run: async (/** @type {unknown} */ req) => {
      const r = checkRequest(req);
      return answer(chat, r.model || defaultModel, r);
    }
  };
}

/** The address of the environment, or the words of what is wrong with it (never its value). */
/** @param {Env} env @returns {{ problem: string } | { address: string }} */
function addressOf(env) {
  const typed = env[ENV.address];
  const raw = typeof typed === "string" ? typed.trim() : "";
  if (!raw) return { problem: `no address of the chat service: set ${ENV.address} in the server's environment` };
  let u;
  try {
    u = new URL(raw);
  } catch {
    return {
      problem: `${ENV.address} is not an address: write http:// or https:// and the part before /chat/completions`
    };
  }
  if (u.protocol !== "http:" && u.protocol !== "https:")
    return { problem: `${ENV.address} must start with http:// or https://` };
  if (u.username || u.password)
    return {
      problem: `${ENV.address} must not hold a name or a password: the key goes in ${ENV.key} or on Connections`
    };
  return { address: raw };
}

/** Loaded with no settings (the kind's contract tests: pnpm run test:connector ai-steps <name>), the runner answers
    from the request's own cases, the first one when none has this input, and no call leaves the machine. */
function recordedAnswer(/** @type {RunInput} */ { input, cases }) {
  const hit = cases.find(c => isDeepStrictEqual(c.input, input)) ?? cases[0];
  return { output: hit ? hit.expected : {}, sample: true };
}

/** @param {Given & { timeoutMs?: number }} [given] */
export default function create({ settings, env = process.env, typedKey, timeoutMs } = {}) {
  const recorded = settings === null;
  /** @param {unknown} [given] */
  const keyNow = async given => {
    const typed = typeof given === "string" && given.trim() ? given : typedKey ? await typedKey() : null;
    return keyFor({ typed, env: env[ENV.key] }).key;
  };
  const noKey = `no key of the chat service: type it on Connections or set ${ENV.key} in the server's environment`;
  return {
    label: LABEL,
    connect: {
      test: async (/** @type {{ key?: string }} */ { key } = {}) => {
        const a = addressOf(env);
        if ("problem" in a) return { state: "failed", reason: a.problem };
        const k = await keyNow(key);
        if (!k) return { state: "failed", reason: noKey };
        try {
          await httpChat({ address: a.address, key: k, timeoutMs }).models();
          return { state: "connected" };
        } catch (e) {
          return {
            state: "failed",
            reason: e instanceof ConnectorError ? e.message : "the chat service could not be reached"
          };
        }
      }
    },
    run: async (/** @type {unknown} */ req) => {
      const r = checkRequest(req);
      if (recorded) return recordedAnswer(r);
      const a = addressOf(env);
      if ("problem" in a) throw new ConnectorError("not-connected", a.problem);
      const k = await keyNow();
      if (!k) throw new ConnectorError("not-connected", noKey);
      const named = env[ENV.model];
      const model = r.model || (typeof named === "string" ? named.trim() : "");
      if (!model)
        throw new ConnectorError(
          "not-connected",
          `no model: name it for the step in the settings file (ai_steps.${r.step}.model) or set ${ENV.model} in the server's environment`
        );
      return answer(httpChat({ address: a.address, key: k, timeoutMs }), model, r);
    }
  };
}
