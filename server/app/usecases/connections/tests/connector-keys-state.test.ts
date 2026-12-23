/* The key document of the connectors (@server/connector-keys) is never answered by the state route: a GET of it answers
   403 forbidden, whichever way it is named. Every value is invented; the database is a fake in memory. */
import { test, after } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const { fakeDb } = await import(pathToFileURL(path.join(here, "../../../adapters/providers/fixtures/fakes.ts")).href);
const { createAppRouter } = await import(pathToFileURL(path.join(here, "../../../router.ts")).href);
const { KEYS_DOC } = await import(pathToFileURL(path.join(here, "../connector-keys.ts")).href);

const servers: http.Server[] = [];
after(async () => {
  for (const s of servers) await new Promise(ok => s.close(ok));
});

test("the state route answers 403 for the key document of the connectors, and never its value", async () => {
  assert.equal(KEYS_DOC, "@server/connector-keys");
  const rows = new Map([
    [
      KEYS_DOC,
      {
        "crm/fixture": {
          box: { n: "inv", t: "inv", c: "inv-sealed" },
          last4: "5521",
          by: "u-inv-admin",
          at: "2026-12-09T10:00:00.000Z"
        }
      }
    ]
  ]);
  const router = await createAppRouter({
    db: fakeDb(rows),
    twin: false,
    roots: [path.join(here, "../../../routes/v3")]
  });
  const s = http.createServer((req, res) => router.handle(req, res, new URL(req.url ?? "/", "http://127.0.0.1")));
  await new Promise(ok => s.listen(0, "127.0.0.1", () => ok(undefined)));
  servers.push(s);
  const address = s.address();
  const base = `http://127.0.0.1:${typeof address === "object" && address ? address.port : 0}`;
  const h = { "x-vibe-auth-via": "session", "x-vibe-user-id": "u-inv-admin" };
  for (const p of ["/api/v3/state/connector-keys?scope=server", "/api/v3/state/" + encodeURIComponent(KEYS_DOC)]) {
    const r = await fetch(base + p, { headers: h });
    const text = await r.text();
    assert.ok(!text.includes("inv-sealed"), p + ": the document is never answered");
    assert.equal(r.status, 403, p + " answers " + r.status + ": " + text);
  }
});
