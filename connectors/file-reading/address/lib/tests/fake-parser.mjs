/* A FAKE file parser service for the tests (lane parser-connect): a local HTTP server on 127.0.0.1 that keeps every request it receives
   (method, path, query, headers, body) and answers with `reply`. Like the Nexus edge, it refuses a call whose X-Vibe-App-Token is not the
   invented token (401 with a body that is not the service's envelope). Nothing reaches a network but the loopback. */

import http from "node:http";

/** The invented token the fake accepts: never a real one. */
export const FAKE_TOKEN = "invented-parser-token-7f3a";

/** The service's 11 refusals and their statuses (parser-service/docs/CONTRACT.md section 1). */
export const SERVICE_ERRORS = Object.freeze({
  empty: 400,
  "bad-request": 400,
  "not-found": 404,
  "too-big": 413,
  unsupported: 415,
  "needs-ocr": 422,
  unreadable: 422,
  busy: 429,
  internal: 500,
  "ocr-failed": 502,
  timeout: 504
});

/** A good answer of the service for `markdown`: its ParseResult. */
export const resultOf = (/** @type {string} */ markdown, format = "pdf") => ({
  markdown,
  format,
  characters: [...markdown].length,
  milliseconds: 12,
  ocr: false
});

/**
 * Starts the fake. `reply(req)` gives { status, json } or { status, raw, type } or { delayMs, ... }; the default answers "Invented text.".
 * Returns { url, requests, setReply, close }.
 */
/** @typedef {{ method: string | undefined, path: string, query: [string, string][], headers: import("node:http").IncomingHttpHeaders, body: Buffer }} Got */
/** @typedef {{ status: number, json?: unknown, raw?: string, type?: string, delayMs?: number }} Reply */
export async function startFakeParser() {
  /** @type {Got[]} */
  const requests = [];
  /** @type {(got: Got) => Reply | Promise<Reply>} */
  let reply = () => ({ status: 200, json: resultOf("Invented text.") });
  const server = http.createServer((req, res) => {
    /** @type {Buffer[]} */
    const chunks = [];
    req.on("data", (/** @type {Buffer} */ c) => chunks.push(c));
    req.on("end", async () => {
      const u = new URL(req.url ?? "", "http://fake");
      const got = {
        method: req.method,
        path: u.pathname,
        query: [...u.searchParams.entries()],
        headers: req.headers,
        body: Buffer.concat(chunks)
      };
      requests.push(got);
      if (req.headers["x-vibe-app-token"] !== FAKE_TOKEN) {
        res.writeHead(401, { "content-type": "text/html" });
        res.end("<html>edge: unauthorized</html>");
        return;
      }
      const r = await reply(got);
      if (r.delayMs) await new Promise(ok => setTimeout(ok, r.delayMs));
      if (res.destroyed) return;
      if (r.raw !== undefined) {
        res.writeHead(r.status, { "content-type": r.type ?? "text/plain" });
        res.end(r.raw);
        return;
      }
      res.writeHead(r.status, { "content-type": "application/json" });
      res.end(JSON.stringify(r.json));
    });
  });
  /** @type {Promise<void>} */
  const listening = new Promise(ok => server.listen(0, "127.0.0.1", ok));
  await listening;
  const address = server.address();
  return {
    url: `http://127.0.0.1:${address && typeof address === "object" ? address.port : 0}`,
    requests,
    setReply(/** @type {(got: Got) => Reply | Promise<Reply>} */ fn) {
      reply = fn;
    },
    close: () =>
      new Promise(ok => {
        server.closeAllConnections();
        server.close(ok);
      })
  };
}

/** An address where nothing listens: a port taken and freed at once. */
export async function deadAddress() {
  const s = http.createServer();
  /** @type {Promise<void>} */
  const listening = new Promise(ok => s.listen(0, "127.0.0.1", ok));
  await listening;
  const address = s.address();
  const port = address && typeof address === "object" ? address.port : 0;
  await new Promise(ok => s.close(ok));
  return `http://127.0.0.1:${port}`;
}
