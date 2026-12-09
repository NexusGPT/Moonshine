/* A stub of the Nexus task API, with invented answers, for the Nexus runner lane. It listens on 127.0.0.1 only.

     const api = await startTaskApiStub({ answers: { "<task id>": { echo: "invented" } } });
     api.url          the base address (http://127.0.0.1:<port>)
     api.calls        every request: { method, path, body }
     await api.close()

   POST <url>/v1/tasks/<id>/run  { input }  -> 200 { output: answers[id] }      (an unknown id: 404 { error: { code: "not-found" } })
   A request without the header "authorization: Bearer <any text>" answers 401 { error: { code: "refused" } }. */

import http from "node:http";

export async function startTaskApiStub({ answers = {} } = {}) {
  const calls = [];
  const server = http.createServer((req, res) => {
    let raw = "";
    req.on("data", (c) => { raw += c; });
    req.on("end", () => {
      let body = null;
      try { body = raw ? JSON.parse(raw) : null; } catch { body = raw; }
      calls.push({ method: req.method, path: req.url, body });
      const send = (code, obj) => { res.writeHead(code, { "content-type": "application/json" }); res.end(JSON.stringify(obj)); };
      if (!/^Bearer \S+/.test(req.headers.authorization || "")) return send(401, { error: { code: "refused" } });
      const m = /^\/v1\/tasks\/([^/]+)\/run$/.exec(req.url || "");
      if (req.method !== "POST" || !m) return send(404, { error: { code: "not-found" } });
      if (!Object.hasOwn(answers, m[1])) return send(404, { error: { code: "not-found" } });
      return send(200, { output: answers[m[1]] });
    });
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  return {
    url: `http://127.0.0.1:${server.address().port}`,
    calls,
    close: () => new Promise((r) => { server.closeAllConnections(); server.close(r); }),
  };
}
