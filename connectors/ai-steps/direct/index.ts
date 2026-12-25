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
/* the shape of the OpenAI logo, from Simple Icons (CC0) */
const LOGO = {
  box: "0 0 24 24",
  paths: [
    [
      "currentColor",
      "M22.2819 9.8211a5.9847 5.9847 0 0 0-.5157-4.9108 6.0462 6.0462 0 0 0-6.5098-2.9A6.0651 6.0651 0 0 0 4.9807 4.1818a5.9847 5.9847 0 0 0-3.9977 2.9 6.0462 6.0462 0 0 0 .7427 7.0966 5.98 5.98 0 0 0 .511 4.9107 6.051 6.051 0 0 0 6.5146 2.9001A5.9847 5.9847 0 0 0 13.2599 24a6.0557 6.0557 0 0 0 5.7718-4.2058 5.9894 5.9894 0 0 0 3.9977-2.9001 6.0557 6.0557 0 0 0-.7475-7.0729zm-9.022 12.6081a4.4755 4.4755 0 0 1-2.8764-1.0408l.1419-.0804 4.7783-2.7582a.7948.7948 0 0 0 .3927-.6813v-6.7369l2.02 1.1686a.071.071 0 0 1 .038.052v5.5826a4.504 4.504 0 0 1-4.4945 4.4944zm-9.6607-4.1254a4.4708 4.4708 0 0 1-.5346-3.0137l.142.0852 4.783 2.7582a.7712.7712 0 0 0 .7806 0l5.8428-3.3685v2.3324a.0804.0804 0 0 1-.0332.0615L9.74 19.9502a4.4992 4.4992 0 0 1-6.1408-1.6464zM2.3408 7.8956a4.485 4.485 0 0 1 2.3655-1.9728V11.6a.7664.7664 0 0 0 .3879.6765l5.8144 3.3543-2.0201 1.1685a.0757.0757 0 0 1-.071 0l-4.8303-2.7865A4.504 4.504 0 0 1 2.3408 7.872zm16.5963 3.8558L13.1038 8.364 15.1192 7.2a.0757.0757 0 0 1 .071 0l4.8303 2.7913a4.4944 4.4944 0 0 1-.6765 8.1042v-5.6772a.79.79 0 0 0-.407-.667zm2.0107-3.0231l-.142-.0852-4.7735-2.7818a.7759.7759 0 0 0-.7854 0L9.409 9.2297V6.8974a.0662.0662 0 0 1 .0284-.0615l4.8303-2.7866a4.4992 4.4992 0 0 1 6.6802 4.66zM8.3065 12.863l-2.02-1.1638a.0804.0804 0 0 1-.038-.0567V6.0742a4.4992 4.4992 0 0 1 7.3757-3.4537l-.142.0805L8.704 5.459a.7948.7948 0 0 0-.3927.6813zm1.0976-2.3654l2.602-1.4998 2.6069 1.4998v2.9994l-2.5974 1.4997-2.6067-1.4997Z"
    ]
  ]
};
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

/** The JSON object of a model's text, from its first brace to its last (words or a code fence around it cost no second ask), or
    undefined. */
export function readAnswer(text: unknown) {
  const all = String(text);
  try {
    const v = JSON.parse(all.trimStart().startsWith("[") ? all : all.slice(all.indexOf("{"), all.lastIndexOf("}") + 1));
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
    logo: LOGO,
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
