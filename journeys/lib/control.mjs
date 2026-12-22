/* The runner's control address (runner part L1). journeys/run.mjs owns the app's process; a test runs in a
   Playwright worker, another process. The runner listens on 127.0.0.1 (a free port outside the browsers'
   blocked list) and hands the address to the tests as JOURNEYS_CONTROL_URL:
     POST /restart   stops the app and starts it again on the same port and scratch database; answers
                     { url, pid } once the app answers /api/healthz again, or 500 { error } when it does not.
     GET  /stand-ins/<kind>         a stand-in service the runner started before the app: { url, running, calls }
     POST /stand-ins/<kind>/stop    stops it (the app's connector then finds it gone); answers { running: false }
     POST /stand-ins/<kind>/start   starts it again on the same port; answers { running: true }
   One restart at a time: a second request waits for the first. */

import { createServer } from "node:http";
import { listenLocal } from "./stand-ins.mjs";

export async function startControl({ restart, standIns = {} }) {
  let queue = Promise.resolve();
  const server = createServer((req, res) => {
    const answer = (status, body) => {
      res.writeHead(status, { "content-type": "application/json" });
      res.end(JSON.stringify(body));
    };
    req.resume();
    if (req.method === "POST" && req.url === "/restart") {
      queue = queue.then(async () => {
        try {
          answer(200, await restart());
        } catch (e) {
          answer(500, { error: String(e?.message ?? e) });
        }
      });
      return;
    }
    const m = /^\/stand-ins\/([a-z-]+)(\/stop|\/start)?$/.exec(req.url ?? "");
    const s = m ? standIns[m[1]] : null;
    if (m && !s)
      return answer(404, {
        error: `no stand-in "${m[1]}" in this run (stand-ins: ${Object.keys(standIns).join(", ") || "none"})`
      });
    if (m && s && req.method === "GET" && !m[2])
      return answer(200, { url: s.url, running: s.running(), calls: s.calls() });
    if (m && s && req.method === "POST" && m[2]) {
      (m[2] === "/stop" ? s.stop() : s.start()).then(
        () => answer(200, { running: s.running() }),
        e => answer(500, { error: String(e?.message ?? e) })
      );
      return;
    }
    answer(404, {
      error: "the control address answers POST /restart, GET /stand-ins/<kind>, POST /stand-ins/<kind>/stop and /start"
    });
  });
  const port = await listenLocal(server);
  return { url: `http://127.0.0.1:${port}`, close: () => new Promise(r => server.close(r)) };
}
