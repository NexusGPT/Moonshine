/* A stand-in of the service on 127.0.0.1 (the port given, else port 0: the port it got is read back) serving the recorded replies of replay.mjs.
   Test use only; nothing leaves this machine.
     S.base      the address to give the connector (…/api/v1)
     S.calls     every request { method, path, body, auth, idem }
     S.script    answers to give instead, in order, one per request: { status, file } or { status, body }, optional headers;
                 { drop: true } closes the connection with no answer; truncate: true sends the status, then closes the
                 connection after a part of the body; { status, reply: (request body) => answer } answers from what was asked
     /moved/…    answers 302 to the same route under S.base (the redirect a key must never follow) */

import http from "node:http";
import { reply, recorded } from "./replay.mjs";

export async function startStandIn({ port = 0 } = {}) {
  const S = { calls: [], script: [], recorded };
  const send = (res, status, body, headers = {}) => { res.writeHead(status, { "content-type": "application/json", ...headers }); res.end(typeof body === "string" ? body : JSON.stringify(body)); };
  const server = http.createServer((req, res) => {
    let raw = "";
    req.on("data", (c) => { raw += c; });
    req.on("end", () => {
      const u = new URL(req.url, "http://127.0.0.1");
      let body = null;
      try { body = raw ? JSON.parse(raw) : null; } catch { body = null; }
      S.calls.push({ method: req.method, path: u.pathname, body, auth: req.headers.authorization || null, idem: req.headers["idempotency-key"] || null });
      if (u.pathname.startsWith("/moved/")) return send(res, 302, "", { location: S.base + u.pathname.slice("/moved".length) });
      const s = S.script.shift();
      if (s?.drop) return req.socket.destroy();
      if (s?.truncate) { res.writeHead(s.status, { "content-type": "application/json", "content-length": "4000" }); return res.write('{"error":{"co', () => req.socket.destroy()); }
      if (s) return send(res, s.status, s.reply ? s.reply(body) : s.file ? recorded(s.file) : s.body, s.headers);
      const PREFIX = "/api/v1";
      if (!u.pathname.startsWith(PREFIX)) return send(res, 404, recorded("error-404.json"));
      const r = reply(req.method, u.pathname.slice(PREFIX.length), body);
      return send(res, r.status, r.body);
    });
  });
  await new Promise((ok) => server.listen(port, "127.0.0.1", ok));
  S.base = `http://127.0.0.1:${server.address().port}/api/v1`;
  S.stop = () => new Promise((ok) => { server.closeAllConnections(); server.close(ok); });
  return S;
}
