/* The direct AI runner: it answers an AI step with a model called through the common chat interface (lib/chat-http.ts),
   any provider that answers it. Contract: server/connectors/contracts/ai-steps.ts; guide: docs/connectors/ai-steps.md.

   Everything is typed in its Connect window and kept sealed as one key: the address, the model and the key
   (_lib/packed-key.ts). They go together: a typed address never gets the environment's key. A key alone, typed before the
   window asked for the rest, goes with the environment's address and model.

   Where the rest comes from (no value is ever written to a log or an error):
     the address   the environment, MOONSHINE_AI_DIRECT_ADDRESS (http or https, the part before /chat/completions)
     the key       a key typed on Connections, else the environment's MOONSHINE_AI_DIRECT_KEY (keyFor, server/connectors/keys.ts)
     the model     the step's own model of the settings (ai_steps.<step>.model, handed to run() as model), else the
                   environment's MOONSHINE_AI_DIRECT_MODEL

   run(): the request is checked against the contract and the input against the step's input format (a protected field,
   server/connectors/protected.ts, is refused); the model gets the step's prompt and output format as the system message
   and { step, input } as JSON in the user message. Its answer (JSON, a fenced block too) is checked against the step's
   output format; an answer outside it is asked again once, with what was wrong, then refused (ConnectorError invalid).
   The answer is the model's own: sample false.

   createDirectRunner({ chat, model }) is the same runner over any chat object ({ complete({ model, messages }) -> { content } },
   server/ai/fixtures/chat-stub.ts for one). The default export create({ env, typedKey?, timeoutMs? }) answers the
   runner over HTTP; typedKey() answers the key typed on Connections, or nothing. */

import { isDeepStrictEqual } from "node:util";
import { runInput } from "../../../server/connectors/contracts/ai-steps.ts";
import { ConnectorError } from "../../../server/connectors/errors.ts";
import { keyFor } from "../../../server/connectors/keys.ts";
import { protectedPaths } from "../../../server/connectors/protected.ts";
import { unpack } from "../../_lib/packed-key.ts";
import { schemaIssues } from "./lib/json-schema.ts";
import { httpChat } from "./lib/chat-http.ts";

import type { Given } from "../../../server/connectors/contracts/_shapes.ts";
import type { RunInput } from "../../../server/connectors/contracts/ai-steps.ts";
import type { Chat, Message } from "./lib/chat-http.ts";

export const ENV = Object.freeze({
  address: "MOONSHINE_AI_DIRECT_ADDRESS",
  key: "MOONSHINE_AI_DIRECT_KEY",
  model: "MOONSHINE_AI_DIRECT_MODEL"
});
export const LABEL = "OpenAI or another provider";
const ASKS = 2;

/** The request, checked: the contract's shape, the input's format, no protected field. Throws ConnectorError invalid. */
function checkRequest(req: unknown) {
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
export function readAnswer(text: unknown) {
  const m = /^\s*```[a-z]*\s*\n?([\s\S]*?)\n?\s*```\s*$/i.exec(String(text));
  try {
    const v = JSON.parse(m ? m[1] : String(text));
    return v && typeof v === "object" && !Array.isArray(v) ? v : undefined;
  } catch {
    return undefined;
  }
}

async function answer(
  chat: Chat | undefined,
  model: string | undefined,
  { step, prompt, input, outputSchema }: RunInput
) {
  const messages: Message[] = [
    {
      role: "system",
      content: `${prompt.trim()}\n\nAnswer with one JSON object and nothing else. Its output format (JSON Schema):\n${JSON.stringify(outputSchema)}`
    },
    { role: "user", content: JSON.stringify({ step, input }) }
  ];
  let issues: string[] = [];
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

export function createDirectRunner({ chat, model: defaultModel }: { chat?: Chat; model?: string } = {}) {
  return {
    label: LABEL,
    connect: { test: async () => ({ state: "connected" }) },
    run: async (req: unknown) => {
      const r = checkRequest(req);
      return answer(chat, r.model || defaultModel, r);
    }
  };
}

const textOf = (v: unknown) => (typeof v === "string" ? v.trim() : "");

/** An address, checked, or the words of what is wrong with it (never its value). name: the setting it came from, if any. */
function addressOf(raw: string, name: string): { problem: string } | { address: string } {
  if (!raw)
    return { problem: `no address of the AI service: type it on Connections, or set ${ENV.address} on the server` };
  let u;
  try {
    u = new URL(raw);
  } catch {
    return {
      problem: `${name} is not an address: write http:// or https:// and the part before /chat/completions`
    };
  }
  if (u.protocol !== "http:" && u.protocol !== "https:")
    return { problem: `${name} must start with http:// or https://` };
  if (u.username || u.password)
    return {
      problem: `${name} must not hold a name or a password: the key has a place of its own`
    };
  return { address: raw };
}

/** Loaded with no settings (the kind's contract tests: pnpm run test:connector ai-steps <name>), the runner answers
    from the request's own cases, the first one when none has this input, and no call leaves the machine. */
function recordedAnswer({ input, cases }: RunInput) {
  const hit = cases.find(c => isDeepStrictEqual(c.input, input)) ?? cases[0];
  return { output: hit ? hit.expected : {}, sample: true };
}

export default function create({
  settings,
  env = process.env,
  typedKey,
  timeoutMs
}: Given & { timeoutMs?: number } = {}) {
  const recorded = settings === null;
  /** Where to call, with what: the three values typed together, else a key with the environment's address and model. */
  const connection = async (given?: unknown) => {
    const typed = textOf(given) || textOf(typedKey ? await typedKey() : null);
    const parts = unpack(typed, 3)?.map(textOf);
    const a = parts ? addressOf(parts[0], "the address") : addressOf(textOf(env[ENV.address]), ENV.address);
    if ("problem" in a) return a;
    const key = parts ? parts[2] : keyFor({ typed, env: env[ENV.key] }).key;
    if (!key) return { problem: `no key of the AI service: type it on Connections, or set ${ENV.key} on the server` };
    return {
      chat: httpChat({ address: a.address, key, timeoutMs }),
      model: parts ? parts[1] : textOf(env[ENV.model]),
      whole: !!parts
    };
  };
  return {
    label: LABEL,
    connect: {
      needsKey: async () => !(textOf(typedKey ? await typedKey() : null) || textOf(env[ENV.key])),
      /* a key can read the list of models and still name a wrong one, or have no credit for it: with everything typed, the
         model itself is asked for one word */
      test: async ({ key }: { key?: string } = {}) => {
        const c = await connection(key);
        if ("problem" in c) return { state: "failed", reason: c.problem };
        if (c.whole && !c.model) return { state: "failed", reason: "no model: type its name" };
        try {
          if (c.whole)
            await c.chat.complete({
              model: c.model,
              messages: [{ role: "user", content: "Answer with the word ok." }]
            });
          else await c.chat.models();
          return { state: "connected" };
        } catch (e) {
          return {
            state: "failed",
            reason: e instanceof ConnectorError ? e.message : "the AI service could not be reached"
          };
        }
      }
    },
    run: async (req: unknown) => {
      const r = checkRequest(req);
      if (recorded) return recordedAnswer(r);
      const c = await connection();
      if ("problem" in c) throw new ConnectorError("not-connected", c.problem);
      const model = r.model || c.model;
      if (!model)
        throw new ConnectorError(
          "not-connected",
          `no model: type it on Connections, name it for the step in the settings file (ai_steps.${r.step}.model) or set ${ENV.model} on the server`
        );
      return answer(c.chat, model, r);
    }
  };
}
