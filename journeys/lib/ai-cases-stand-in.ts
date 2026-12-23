/* A local AI provider on 127.0.0.1 that answers an AI step's cases right: the common chat interface, as aiStandIn
   (journeys/lib/stand-ins.ts), for a test that runs `pnpm run cases` through a real runner.

     aiCasesStandIn({ key, model, cases, answers })
        POST /v1/chat/completions   { model, messages }: the direct runner's user message is JSON { step, input }
           (connectors/ai-steps/direct/index.ts); the answer is the `expected` of the case of that step whose input
           equals that input, else answers[step]; 401 without the key (Authorization: Bearer <key>) when a key was given;
           404 for a step with neither
        GET  /v1/models             -> { object: "list", data: [{ id: model }] }
     cases: { <step>: [{ input, expected }] } (ai-steps/<step>/cases/*.json); answers: { <step>: <answer> }.
   Answers { url, model, calls(), stop() }. The listener does not keep the process alive. Invented answers only. */

import { createServer } from "node:http";
import type { Socket } from "node:net";
import type { Json } from "../../server/connectors/contracts/_shapes.ts";
import { isDeepStrictEqual } from "node:util";
import { listenLocal } from "./stand-ins.ts";

const keyOf = req => String(req.headers.authorization ?? "").replace(/^Bearer\s+/i, "");

/** The { step, input } of the last user message that holds one, or null. */
function askOf(json) {
  for (const m of [...(json?.messages ?? [])].reverse()) {
    if (m?.role !== "user" || typeof m.content !== "string") continue;
    try {
      const j = JSON.parse(m.content);
      if (j && typeof j.step === "string") return j;
    } catch {
      /* a plain text message */
    }
  }
  return null;
}

type Reply = { status: number; body: object; note?: { step: string; case: string } };

export async function aiCasesStandIn({
  key = null,
  model = "invented-model",
  cases = {},
  answers = {}
}: {
  key?: string | null;
  model?: string;
  cases?: { [step: string]: { input: Json; expected: Json }[] };
  answers?: { [step: string]: Json };
} = {}) {
  const calls: { kind: string; method?: string; path: string; status: number; model: string | null }[] = [];
  const sockets = new Set<Socket>();
  const answer = (req, json): Reply => {
    if (key && keyOf(req) !== key)
      return { status: 401, body: { error: { message: "invalid key", type: "invalid_request_error" } } };
    const ask = askOf(json);
    const hit = ask ? (cases[ask.step] ?? []).find(c => isDeepStrictEqual(c.input, ask.input)) : null;
    const out = hit ? hit.expected : ask && ask.step in answers ? answers[ask.step] : undefined;
    if (out === undefined)
      return {
        status: 404,
        body: { error: { message: `the stand-in has no invented answer for step ${ask?.step ?? "(none named)"}` } }
      };
    const content = JSON.stringify(out);
    return {
      status: 200,
      body: {
        id: `chatcmpl-invented-${Date.now()}`,
        object: "chat.completion",
        created: Math.floor(Date.now() / 1000),
        model,
        choices: [{ index: 0, message: { role: "assistant", content }, finish_reason: "stop" }]
      },
      note: { step: ask.step, case: hit ? "case" : "answer" }
    };
  };
  const server = createServer((req, res) => {
    const parts: Buffer[] = [];
    req.on("data", c => parts.push(c));
    req.on("end", () => {
      let json;
      try {
        json = JSON.parse(Buffer.concat(parts).toString("utf8") || "null");
      } catch {
        json = null;
      }
      const path = new URL(req.url ?? "", "http://127.0.0.1").pathname;
      const out =
        req.method === "GET" && path === "/v1/models"
          ? { status: 200, body: { object: "list", data: [{ id: model, object: "model" }] } }
          : req.method === "POST" && path === "/v1/chat/completions"
            ? answer(req, json)
            : {
                status: 404,
                body: { error: { message: "the stand-in answers POST /v1/chat/completions and GET /v1/models" } }
              };
      calls.push({
        kind: "ai",
        method: req.method,
        path,
        status: out.status,
        model: json?.model ?? null,
        ...(out.note ?? {})
      });
      res.writeHead(out.status, { "content-type": "application/json" });
      res.end(JSON.stringify(out.body));
    });
  });
  server.on("connection", s => {
    sockets.add(s);
    s.on("close", () => sockets.delete(s));
  });
  const port = await listenLocal(server);
  server.unref();
  let running = true;
  const stop = async () => {
    if (!running) return;
    running = false;
    for (const s of sockets) s.destroy();
    await new Promise(r => server.close(r));
  };
  return { url: `http://127.0.0.1:${port}`, model, calls: () => calls.map(c => ({ ...c })), stop };
}
