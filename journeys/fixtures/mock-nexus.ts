/* Invented data only: every answer below is made up for tests; no real person, company, key or address. */
/* A double of the Nexus platform's tool route, for the tests of the Nexus client:
     POST /api/public/v1/tools/:id/execute
       - action `mock-upstream-error`    -> success envelope carrying result.os[] error
       - action `mock-pipedream-failure` -> success envelope with the failure as a string
       - tool id starting `refuse-`      -> 400 with a real-shaped error body
       - tool id starting `echo-key-`    -> 400 whose message echoes the received key
       - any other action                -> result [ { action, input, echo: true }, ... ]
   Every request is recorded in `calls` ({ method, path, apiKeyMatches, body }); the key itself is never stored or logged.
   Envelopes mirror production: tool -> {success,data:{success,toolId,action,result}}, error -> {success:false,error:{code,message}}. */

import http from "node:http";
import { portOf } from "../../server/port-of.ts";

type Body = { action?: string; input?: unknown };

export function startMockNexus({ port = 0, apiKey }: { port?: number; apiKey: string }) {
  const calls: { method: string | undefined; path: string; apiKeyMatches: boolean; body: Body }[] = [];

  const server = http.createServer(async (req, res) => {
    const chunks: Buffer[] = [];
    for await (const c of req) chunks.push(c);
    const raw = Buffer.concat(chunks).toString("utf8");
    let body: Body = {};
    try {
      body = raw ? JSON.parse(raw) : {};
    } catch {
      body = {};
    }
    const url = new URL(req.url ?? "", "http://x");
    const send = (status: number, o: unknown) => {
      res.writeHead(status, { "content-type": "application/json" });
      res.end(JSON.stringify(o));
    };
    const refuse = (status: number, code: string, message: string) =>
      send(status, { success: false, error: { code, message } });

    const headerKey = req.headers["api-key"];
    calls.push({ method: req.method, path: url.pathname, apiKeyMatches: headerKey === apiKey, body });

    // the real 401 shape
    if (headerKey !== apiKey) return refuse(401, "UNAUTHORIZED", "Invalid or missing API key");

    const toolId = url.pathname.match(/\/tools\/([^/]+)\/execute$/)?.[1];
    if (!toolId) return send(200, { success: true, data: {} });
    const { action, input } = body;
    const answer = (result: unknown) => send(200, { success: true, data: { success: true, toolId, action, result } });
    if (toolId.startsWith("refuse-")) return refuse(400, "TOOL_NOT_FOUND", "No tool with this id in the organisation");
    // adversarial: an error body that echoes the key it received (a client must scrub it)
    if (toolId.startsWith("echo-key-"))
      return refuse(400, "BAD_KEY_FORMAT", `The key ${headerKey ?? ""} is not valid for this tool`);
    if (action === "mock-upstream-error")
      return answer({
        os: [{ k: "error", err: { name: "UNAUTHORIZED", message: "The connected account token has expired" } }]
      });
    if (action === "mock-pipedream-failure") return answer("Pipedream action failed: profile_id is required");
    return answer([{ action, input: input ?? null, echo: true }, { second: true }]);
  });

  return new Promise<{ port: number; calls: typeof calls; close: () => void }>((resolve, reject) => {
    server.once("error", reject);
    server.listen(port, "127.0.0.1", () => resolve({ port: portOf(server), calls, close: () => void server.close() }));
  });
}
