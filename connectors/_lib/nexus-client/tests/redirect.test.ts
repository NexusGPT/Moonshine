/* A redirect of a service that gets a key, a token or a file is refused: none of them follows it to another address.
   Two servers of this machine: one redirects, the other must hear nothing.
   Run: node --test connectors/_lib/nexus-client/tests/redirect.test.ts */
import { test } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { portOf } from "../../../../server/port-of.ts";
import { callTasks } from "../../../ai-steps/nexus/client.ts";
import { parseFile, TOKEN_VAR, URL_VAR } from "../../../file-reading/address/lib/index.ts";
import { callNexusWith } from "../client.ts";

const listen = async (handler: http.RequestListener) => {
  const server = http.createServer(handler);
  await new Promise<void>(ok => server.listen(0, "127.0.0.1", () => ok()));
  return { server, url: `http://127.0.0.1:${portOf(server)}` };
};

test("a redirect is refused by the Nexus tools, the Nexus tasks and the file reader; the other address hears nothing", async () => {
  const heard: string[] = [];
  const other = await listen((q, s) => {
    heard.push(String(q.url));
    s.writeHead(200, { "content-type": "application/json" }).end("{}");
  });
  const from = await listen((q, s) => void s.writeHead(307, { location: other.url + q.url }).end());
  try {
    await assert.rejects(callNexusWith({ key: "invented-key", base: from.url, env: {} }, "/x", { quiet: true }), {
      code: "unavailable"
    });
    await assert.rejects(callTasks({ base: from.url, key: "invented-key" }, "POST", "/skills/tasks", {}), {
      code: "unavailable"
    });
    const read = await parseFile(
      { bytes: Buffer.from("invented"), name: "cv.pdf" },
      { env: { [URL_VAR]: from.url, [TOKEN_VAR]: "invented-token" } }
    );
    assert.equal(read.ok, false);
    assert.deepEqual(heard, []);
  } finally {
    for (const { server } of [from, other]) {
      server.closeAllConnections();
      server.close();
    }
  }
});
