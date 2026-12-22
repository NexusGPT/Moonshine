/* A stand-in of the provider on 127.0.0.1 (port 0: the port it got is read back) serving the recorded replies of replay.mjs.
   Test use only; nothing leaves this machine.
     S.base      the address to give the connector (…/api/data/v1)
     S.calls     every request { path, q, key }
     S.script    answers to give instead, in order, one per request: { status, file } or { status, body }
     /moved/…    answers 302 to the same route under S.base (the redirect a key must never follow) */

import http from "node:http";
import { reply, recorded } from "./replay.mjs";

/** @typedef {{ status: number, file?: string, body?: unknown }} Scripted */
export async function startStandIn() {
  const S = {
    /** @type {{ path: string, q: Record<string, string>, key: string | string[] | null }[]} */
    calls: [],
    /** @type {Scripted[]} */
    script: [],
    recorded,
    base: "",
    stop: () => Promise.resolve()
  };
  /** @param {http.ServerResponse} res @param {number} status @param {unknown} body @param {Record<string, string>} [headers] */
  const send = (res, status, body, headers = {}) => {
    res.writeHead(status, { "content-type": "application/json", ...headers });
    res.end(typeof body === "string" ? body : JSON.stringify(body));
  };
  const server = http.createServer((req, res) => {
    const u = new URL(req.url ?? "/", "http://127.0.0.1"),
      q = Object.fromEntries(u.searchParams);
    S.calls.push({ path: u.pathname, q, key: req.headers["x-renidly-apikey"] || null });
    if (u.pathname.startsWith("/moved/"))
      return send(res, 302, "", { location: S.base + u.pathname.slice("/moved".length) + u.search });
    const s = S.script.shift();
    if (s) return send(res, s.status, s.file ? recorded(s.file) : s.body);
    const PREFIX = "/api/data/v1";
    if (!u.pathname.startsWith(PREFIX)) return send(res, 404, { success: false, message: "no route" });
    const r = reply(u.pathname.slice(PREFIX.length), q);
    return send(res, r.status, r.body);
  });
  await new Promise(ok => server.listen(0, "127.0.0.1", () => ok(null)));
  const at = server.address();
  S.base = `http://127.0.0.1:${typeof at === "object" && at ? at.port : 0}/api/data/v1`;
  S.stop = () =>
    new Promise(ok => {
      server.closeAllConnections();
      server.close(() => ok());
    });
  return S;
}
