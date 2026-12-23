/* A stand-in of the common chat interface on 127.0.0.1, over the chat stub of server/ai/fixtures/chat-stub.ts
   (invented answers; it never calls an outside service). The direct runner's tests and the cases run of the notes use it.

     const s = await startChatStandIn({ port: 0 });   port 0: the system gives one; s.url is http://127.0.0.1:<port>/v1
     s.calls            every request: { method, path, auth: true|false, last4 (of the key sent, or null), body }
     s.answerWith(fn)   fn(req) -> { status, body } | null answers in place of the stub (a refused key, a wait, a bad answer)
     await s.close()

   POST <url>/chat/completions { model, messages }  -> 200 { choices: [{ message: { role: "assistant", content } }] }
   GET  <url>/models                                -> 200 { data: [{ id: "invented-model" }] }
   A request without "authorization: Bearer <any text>" answers 401.

   Run alone: node connectors/ai-steps/direct/tests/chat-stand-in.ts <port>   prints its address, runs until stopped. */

import http from "node:http";
import { pathToFileURL } from "node:url";
import { createChatStub } from "../../../../server/ai/fixtures/chat-stub.ts";

export type StandInRequest = { method?: string; path: string; body: unknown };
export async function startChatStandIn({
  port = 0,
  chat = createChatStub()
}: {
  port?: number;
  chat?: import("../lib/chat-http.ts").Chat;
} = {}) {
  const calls: { method: string | undefined; path: string; auth: boolean; last4: string | null; body: unknown }[] = [];
  let override:
    | ((
        req: StandInRequest
      ) => Promise<{ status: number; body: unknown } | null> | { status: number; body: unknown } | null)
    | null = null;
  const server = http.createServer((req, res) => {
    let raw = "";
    req.on("data", (c: Buffer) => {
      raw += c;
    });
    req.on("end", async () => {
      let body: { model?: string; messages?: { role: string; content: string }[] } | string | null = null;
      try {
        body = raw ? JSON.parse(raw) : null;
      } catch {
        body = raw;
      }
      const auth = /^Bearer \S+/.test(req.headers.authorization || "");
      const path = (req.url || "").replace(/^\/v1/, "");
      calls.push({
        method: req.method,
        path,
        auth,
        last4: auth ? (req.headers.authorization?.slice(-4) ?? null) : null,
        body
      });
      const send = (code: number, obj: unknown) => {
        res.writeHead(code, { "content-type": "application/json" });
        res.end(JSON.stringify(obj));
      };
      const o = override ? await override({ method: req.method, path, body }) : null;
      if (o) return send(o.status, o.body);
      if (!auth) return send(401, { error: { message: "invented: no key" } });
      if (req.method === "GET" && path === "/models") return send(200, { data: [{ id: "invented-model" }] });
      if (req.method === "POST" && path === "/chat/completions") {
        const a = await chat.complete({
          model: typeof body === "object" ? body?.model : undefined,
          messages: typeof body === "object" ? (body?.messages ?? []) : []
        });
        return send(200, { choices: [{ index: 0, message: { role: "assistant", content: a.content } }] });
      }
      return send(404, { error: { message: "invented: no such path" } });
    });
  });
  const listening: Promise<void> = new Promise(r => server.listen(port, "127.0.0.1", r));
  await listening;
  const address = server.address();
  return {
    url: `http://127.0.0.1:${address && typeof address === "object" ? address.port : 0}/v1`,
    calls,
    chat,
    answerWith: (fn: NonNullable<typeof override>) => {
      override = fn;
    },
    close: () =>
      new Promise(r => {
        server.closeAllConnections();
        server.close(r);
      })
  };
}

if (import.meta.url === pathToFileURL(process.argv[1] || "").href) {
  const s = await startChatStandIn({ port: Number(process.argv[2] || 0) });
  console.log(`chat stand-in at ${s.url}`);
}
