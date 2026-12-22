#!/usr/bin/env node
/* The common chat interface, as a stub with invented answers (for the runner lanes, the contract tests and pnpm run cases).
   chat.complete({ model, messages: [{ role, content }] }) -> { content: <text> }
   The stub reads the last user message as JSON { step, input } and answers:
     step "fixture-echo": {"echo": input.text}
     any other step: the expected answer of that step's case whose input it was sent (ai-steps/<step>/cases/), and for
     an input no case holds (or a step it cannot read) UNKNOWN_CASE, a plainly wrong answer, so a missing case fails.
   It counts its calls (chat.calls) and never calls an outside service.

   startChatStubServer({ port = 0, host = "127.0.0.1" }) -> { url, port, close() }: the same stub over HTTP, the way the
   direct runner calls a model (POST /chat/completions, GET /models; a request without "authorization: Bearer ..." gets
   401). Run as a script it listens and prints its address:
     node server/ai/fixtures/chat-stub.mjs --port 6800
     MOONSHINE_AI_DIRECT_ADDRESS=http://127.0.0.1:6800 MOONSHINE_AI_DIRECT_KEY=invented MOONSHINE_AI_DIRECT_MODEL=stub \
       pnpm run cases <step> --runner direct */

import { createServer } from "node:http";
import path from "node:path";
import { isDeepStrictEqual } from "node:util";
import { pathToFileURL } from "node:url";
import { readStep } from "../step.mjs";

/** The common chat interface: one call, a text back. @typedef {{ calls: number, complete: (request: { model?: string, messages: { role: string, content: string }[] }) => Promise<{ content: string }> }} Chat */

export const UNKNOWN_CASE = Object.freeze({ answer: "the chat stub holds no case with this input" });

function answerOf(/** @type {string | undefined} */ step, /** @type {{ [key: string]: unknown } | undefined} */ input) {
  if (step === undefined) return UNKNOWN_CASE;
  if (step === "fixture-echo") return { echo: input?.text ?? "" };
  let cases = [];
  try {
    cases = readStep(step).cases;
  } catch {
    return UNKNOWN_CASE;
  }
  return cases.find(c => isDeepStrictEqual(c.input, input))?.expected ?? UNKNOWN_CASE;
}

/** @returns {Chat} */
export function createChatStub() {
  /** @type {Chat} */
  const chat = {
    calls: 0,
    async complete({ messages }) {
      chat.calls++;
      const last = [...messages].reverse().find(m => m.role === "user");
      /** @type {{ step?: string, input?: { [key: string]: unknown } }} */
      let asked = {};
      try {
        asked = JSON.parse(last?.content ?? "{}");
      } catch {
        asked = {};
      }
      return { content: JSON.stringify(answerOf(asked?.step, asked?.input)) };
    }
  };
  return chat;
}

/** @param {{ port?: number, host?: string, chat?: Chat }} [opts] */
export async function startChatStubServer({ port = 0, host = "127.0.0.1", chat = createChatStub() } = {}) {
  const send = (
    /** @type {import("node:http").ServerResponse} */ res,
    /** @type {number} */ status,
    /** @type {unknown} */ body
  ) => {
    res.writeHead(status, { "content-type": "application/json" });
    res.end(JSON.stringify(body));
  };
  const server = createServer(async (req, res) => {
    if (!/^Bearer \S+/.test(req.headers.authorization ?? "")) return send(res, 401, { error: { message: "no key" } });
    if (req.method === "GET" && req.url === "/models") return send(res, 200, { data: [{ id: "stub" }] });
    if (req.method !== "POST" || req.url !== "/chat/completions")
      return send(res, 404, { error: { message: "not found" } });
    let raw = "";
    for await (const part of req) raw += part;
    let body;
    try {
      body = JSON.parse(raw);
    } catch {
      return send(res, 400, { error: { message: "not JSON" } });
    }
    if (!Array.isArray(body?.messages)) return send(res, 400, { error: { message: "no messages" } });
    const { content } = await chat.complete({ model: body.model, messages: body.messages });
    send(res, 200, { choices: [{ index: 0, message: { role: "assistant", content }, finish_reason: "stop" }] });
  });
  await new Promise((ok, fail) => {
    server.once("error", fail);
    server.listen(port, host, () => ok(undefined));
  });
  const address = server.address();
  const at = typeof address === "object" && address ? address.port : 0;
  return {
    url: `http://${host}:${at}`,
    port: at,
    chat,
    close: () => new Promise(ok => server.close(() => ok(undefined)))
  };
}

export default createChatStub();

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const pi = process.argv.indexOf("--port");
  const srv = await startChatStubServer({ port: pi >= 0 ? Number(process.argv[pi + 1]) : 0 });
  console.log(`chat stub listening on ${srv.url} (pid ${process.pid})`);
}
