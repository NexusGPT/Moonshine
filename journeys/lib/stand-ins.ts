/* Local stand-ins of outside services, for the journey tests (runner parts L4 and L5).
   Every stand-in listens on 127.0.0.1 only, on a port picked free at run time (never a port of the browsers'
   blocked list), answers from invented data only (given by the test, or made here), and never calls out.
   It keeps the list of what it was asked (calls()), without the key it was given.

     aiStandIn({ key, model, answers })      L4: the common chat interface
        POST /v1/chat/completions   { model, messages, metadata?: { step } }
           -> 200 { object: "chat.completion", model, choices: [{ message: { role: "assistant", content: JSON of the answer } }] }
              the answer is answers[<step>]; the step is metadata.step, else the first name of `answers` that a
              message names; 401 without the key (Authorization: Bearer <key>) when a key was given; 404 for a step
              with no answer.
        GET  /v1/models             -> { object: "list", data: [{ id: model }] }
     serviceStandIn("crm", { key, people, needs, clients })     L5: a CRM that answers only with its key
        GET /people, /people/:id, /needs, /needs/:id, /clients  (Authorization: <key> or Bearer <key>; else 401)
     serviceStandIn("messaging", { accounts })                  L5: a messaging account that can be stopped and started
        GET /status -> { state: "connected", accounts }; POST /messages -> { id, accepted: true }
     Each answers { url, calls(), stop(), start() } (the AI one adds model). stop() closes the listener (the address
     refuses connections); start() opens it again on the same address. */

import { createServer } from "node:http";
import type { Socket } from "node:net";
import type { Json } from "../../server/connectors/contracts/_shapes.ts";

export const BLOCKED_PORTS = new Set([
  1, 7, 9, 11, 13, 15, 17, 19, 20, 21, 22, 23, 25, 37, 42, 43, 53, 69, 77, 79, 87, 95, 101, 102, 103, 104, 109, 110,
  111, 113, 115, 117, 119, 123, 135, 137, 139, 143, 161, 179, 389, 427, 465, 512, 513, 514, 515, 526, 530, 531, 532,
  540, 548, 554, 556, 563, 587, 601, 636, 989, 990, 993, 995, 1719, 1720, 1723, 2049, 3659, 4045, 5060, 5061, 6000,
  6566, 6665, 6666, 6667, 6668, 6669, 6697, 10080
]);

/** Listens `server` on 127.0.0.1: on `port` when given, else on a free port that no browser refuses. */
export async function listenLocal(server, port = 0) {
  for (let i = 0; i < 20; i += 1) {
    await new Promise((resolve, reject) => {
      const onError = e => {
        server.off("listening", onListening);
        reject(e);
      };
      const onListening = () => {
        server.off("error", onError);
        resolve(undefined);
      };
      server.once("error", onError);
      server.once("listening", onListening);
      server.listen(port, "127.0.0.1");
    });
    const got = server.address().port;
    if (port || !BLOCKED_PORTS.has(got)) return got;
    await new Promise(r => server.close(r));
  }
  throw new Error("stand-in: no free port outside the blocked list after 20 tries");
}

function readBody(req) {
  return new Promise<string>(resolve => {
    const parts: Buffer[] = [];
    req.on("data", c => parts.push(c));
    req.on("end", () => resolve(Buffer.concat(parts).toString("utf8")));
  });
}

const send = (res, status, body) => {
  res.writeHead(status, { "content-type": "application/json" });
  res.end(JSON.stringify(body));
};

const keyOf = req => String(req.headers.authorization ?? "").replace(/^Bearer\s+/i, "");

/** One stand-in: a handler (req, body) -> { status, body, note }, a listener that can stop and start. */
async function makeStandIn(kind, handle) {
  const calls: {
    kind: string;
    method?: string;
    path: string;
    status: number;
    at: string;
    step?: string;
    note?: { step?: string };
  }[] = [];
  const sockets = new Set<Socket>();
  const server = createServer(async (req, res) => {
    const raw = await readBody(req);
    let json = null;
    try {
      json = raw ? JSON.parse(raw) : null;
    } catch {
      json = null;
    }
    const url = new URL(req.url ?? "", "http://127.0.0.1");
    const out = await handle({ req, url, json });
    calls.push({
      kind,
      method: req.method,
      path: url.pathname,
      status: out.status,
      at: new Date().toISOString(),
      ...(out.note ?? {})
    });
    send(res, out.status, out.body);
  });
  server.on("connection", s => {
    sockets.add(s);
    s.on("close", () => sockets.delete(s));
  });
  const port = await listenLocal(server);
  let running = true;
  const stop = async () => {
    if (!running) return;
    running = false;
    for (const s of sockets) s.destroy();
    await new Promise(r => server.close(r));
  };
  const start = async () => {
    if (running) return;
    await listenLocal(server, port);
    running = true;
  };
  return {
    url: `http://127.0.0.1:${port}`,
    calls: () => calls.map(c => ({ ...c })),
    stop,
    start,
    running: () => running
  };
}

/** L4: a local AI provider speaking the common chat interface, answering from invented answers: per step an answer, or a function of the step's input. */
export async function aiStandIn({
  key = null,
  model = "invented-model",
  answers = {}
}: {
  key?: string | null;
  model?: string;
  answers?: { [step: string]: Json | ((input: Json) => Json) };
} = {}) {
  const names = Object.keys(answers);
  const s = await makeStandIn("ai", ({ req, url, json }) => {
    if (req.method === "GET" && url.pathname === "/v1/models")
      return { status: 200, body: { object: "list", data: [{ id: model, object: "model" }] } };
    if (req.method !== "POST" || url.pathname !== "/v1/chat/completions")
      return {
        status: 404,
        body: { error: { message: "the stand-in answers POST /v1/chat/completions and GET /v1/models" } }
      };
    const text = (json?.messages ?? [])
      .map(m => (typeof m.content === "string" ? m.content : JSON.stringify(m.content)))
      .join("\n");
    const step =
      json?.metadata?.step ?? names.find(n => text.includes(n)) ?? /AI step ([a-z0-9-]+)/.exec(text)?.[1] ?? null;
    const note = { step, model: json?.model ?? null };
    if (key && keyOf(req) !== key)
      return { status: 401, body: { error: { message: "invalid key", type: "invalid_request_error" } }, note };
    if (!step || !(step in answers))
      return {
        status: 404,
        body: { error: { message: `the stand-in has no invented answer for step ${step ?? "(none named)"}` } },
        note
      };
    const answer = answers[step];
    const content = JSON.stringify(
      typeof answer === "function" ? answer(JSON.parse(json.messages.at(-1).content).input) : answer
    );
    return {
      status: 200,
      note,
      body: {
        id: `chatcmpl-invented-${Date.now()}`,
        object: "chat.completion",
        created: Math.floor(Date.now() / 1000),
        model,
        choices: [{ index: 0, message: { role: "assistant", content }, finish_reason: "stop" }],
        usage: {
          prompt_tokens: text.length,
          completion_tokens: content.length,
          total_tokens: text.length + content.length
        }
      }
    };
  });
  return { ...s, model };
}

const listOf = (items, url, base) => {
  const id = url.pathname.slice(base.length + 1);
  if (!id) return { status: 200, body: { items, next: null } };
  const one = items.find(x => String(x.id) === decodeURIComponent(id));
  return one ? { status: 200, body: one } : { status: 404, body: { error: "not-found" } };
};

export const SERVICE_KINDS = ["crm", "messaging"];

/** L5: a local outside service of a kind, with invented records only. */
type ServiceOptions = {
  key?: string | null;
  people?: object[];
  needs?: object[];
  clients?: object[];
  accounts?: object[];
};

export async function serviceStandIn(kind, options: ServiceOptions = {}) {
  if (kind === "crm") {
    const { key = null, people = [], needs = [], clients = [] } = options;
    return makeStandIn("crm", ({ req, url }) => {
      if (key && keyOf(req) !== key)
        return { status: 401, body: { error: "refused: the key is missing or wrong" }, note: { authorized: false } };
      for (const [base, items] of [
        ["/people", people],
        ["/needs", needs],
        ["/clients", clients]
      ]) {
        if (url.pathname === base || url.pathname.startsWith(`${base}/`))
          return { ...listOf(items, url, base), note: { authorized: true } };
      }
      return { status: 404, body: { error: "not-found" }, note: { authorized: true } };
    });
  }
  if (kind === "messaging") {
    const { accounts = [{ id: "invented-account-1", label: "Invented account", state: "connected" }] } = options;
    let n = 0;
    return makeStandIn("messaging", ({ req, url, json }) => {
      if (req.method === "GET" && url.pathname === "/status")
        return { status: 200, body: { state: "connected", accounts } };
      if (req.method === "POST" && url.pathname === "/messages") {
        n += 1;
        return { status: 200, body: { id: `invented-message-${n}`, accepted: true }, note: { to: json?.to ?? null } };
      }
      return { status: 404, body: { error: "not-found" } };
    });
  }
  throw new Error(`standIn.service: no stand-in of kind "${kind}" (kinds: ${SERVICE_KINDS.join(", ")})`);
}
