/* A local double of Unipile for the adapter's tests: it serves the recorded (invented) answers of
   tests/recorded/ and logs every request it receives. It answers a send route with 500 and logs it,
   so a send that slipped through the gate shows up twice: in the adapter's counter and here.
   A test that proves a live send turns acceptSends(true): the send routes then answer the recorded,
   invented answers of recorded/sends.json (still logged and counted by sendHits()).
   Pass port 0 and read the port it got: { port }. */

import http from "node:http";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const rec = (name: string) => JSON.parse(readFileSync(path.join(HERE, "recorded", name), "utf8"));

export const SEND_PATHS = [
  /^POST \/api\/v1\/chats$/,
  /^POST \/api\/v1\/chats\/[^/]+\/messages$/,
  /^POST \/api\/v1\/users\/invite$/,
  /^POST \/api\/v1\/emails$/
];

export async function startDouble({ port = 0, apiKey }: { port?: number; apiKey: string }) {
  const requests: { line: string; query: { [name: string]: string }; keyOk: boolean; body: unknown }[] = [];
  const accounts = rec("accounts.json");
  let accepting = false;
  let accountsPerPage = 50;
  let limited = false;
  let signedOut = false;
  const server = http.createServer((req, res) => {
    let raw = "";
    req.on("data", (c: Buffer) => {
      raw += c;
    });
    req.on("end", () => {
      const url = new URL(req.url ?? "", "http://127.0.0.1");
      const line = `${req.method} ${url.pathname}`;
      let body: unknown = null;
      try {
        body = raw && /json/.test(req.headers["content-type"] ?? "") ? JSON.parse(raw) : raw || null;
      } catch {
        body = raw;
      }
      requests.push({
        line,
        query: Object.fromEntries(url.searchParams),
        keyOk: req.headers["x-api-key"] === apiKey,
        body
      });
      const send = (status: number, obj: unknown) => {
        res.writeHead(status, { "content-type": "application/json" });
        res.end(JSON.stringify(obj));
      };

      if (req.headers["x-api-key"] !== apiKey)
        return send(401, { title: "Unauthorized", type: "errors/missing_credentials", status: 401 });
      if (SEND_PATHS.some(re => re.test(line))) {
        if (!accepting)
          return send(500, { title: "The double refuses every send", type: "errors/double", status: 500 });
        if (limited && line === "POST /api/v1/users/invite")
          return send(422, { title: "Limit reached", type: "errors/cannot_resend_yet", status: 422 });
        const sends = rec("sends.json");
        if (line === "POST /api/v1/emails") return send(201, sends.email);
        if (line === "POST /api/v1/chats") return send(201, sends.chatStarted);
        if (line === "POST /api/v1/users/invite") return send(201, sends.invitation);
        return send(201, sends.message);
      }
      if (line === "POST /api/v1/hosted/accounts/link") return send(200, rec("hosted-link.json"));
      if (line === "GET /api/v1/accounts/acc-echo") {
        return send(500, {
          title: "Internal",
          type: "errors/unexpected_error",
          status: 500,
          detail: `bad key ${req.headers["x-api-key"]} for https://account.unipile.com/LINKCANARY_q7Zk2pWmA9`
        });
      }
      if (line === "GET /api/v1/accounts") {
        const all = Object.values<{ sources: { status: string }[] }>(accounts).map(a =>
            signedOut ? { ...a, sources: [{ status: "CREDENTIALS" }] } : a
          ),
          from = Number(url.searchParams.get("cursor") ?? 0),
          next = from + accountsPerPage;
        return send(200, {
          object: "AccountList",
          items: all.slice(from, next),
          cursor: next < all.length ? String(next) : null
        });
      }
      const acc = line.match(/^GET \/api\/v1\/accounts\/([^/]+)$/);
      if (acc) {
        const id = decodeURIComponent(acc[1]);
        return accounts[id]
          ? send(200, accounts[id])
          : send(404, {
              title: "Not found",
              type: "errors/resource_not_found",
              status: 404,
              detail: `Account ${id} not found`
            });
      }
      const user = line.match(/^GET \/api\/v1\/users\/([^/]+)$/);
      if (user) {
        const u = rec("users.json")[decodeURIComponent(user[1])];
        return u ? send(200, u) : send(404, { title: "Not found", type: "errors/resource_not_found", status: 404 });
      }
      if (line === "GET /api/v1/chats")
        return send(
          200,
          url.searchParams.get("cursor") ? { object: "ChatList", items: [], cursor: null } : rec("chats.json")
        );
      if (line === "GET /api/v1/chats/chat-001/messages") return send(200, rec("messages.json"));
      if (line === "GET /api/v1/chats/chat-002/messages")
        return send(
          200,
          rec(url.searchParams.get("cursor") === "page-2" ? "messages-chat-002-page-2.json" : "messages-chat-002.json")
        );
      if (line === "GET /api/v1/emails") return send(200, rec("emails.json"));
      if (line === "POST /api/v1/linkedin/search") return send(200, rec("search.json"));
      return send(404, { title: "Not found", type: "errors/resource_not_found", status: 404 });
    });
  });
  const listening: Promise<void> = new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(port, "127.0.0.1", resolve);
  });
  await listening;
  const address = server.address();
  return {
    port: address && typeof address === "object" ? address.port : 0,
    requests,
    sendHits: () => requests.filter(r => SEND_PATHS.some(re => re.test(r.line))).length,
    acceptSends: (on: unknown) => {
      accepting = on === true;
    },
    atInvitationLimit: (on: boolean) => {
      limited = on;
    },
    signOutAll: (on: boolean) => {
      signedOut = on;
    },
    pageAccountsBy: (n: number) => {
      accountsPerPage = n;
    },
    close: () => new Promise(resolve => server.close(resolve))
  };
}
