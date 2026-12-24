/* "Copy now" over a CRM that has no key: nothing starts, nothing is written, no call leaves the machine
   (crm-sync.ts, server/connectors/gate.ts). The connector is a real one of this installation, loaded as the server loads it, with
   the settings, a database in memory and an empty environment. Invented data only.
   Run: node --test server/app/routes/v3/crm-sync-key.test.ts */
import assert from "node:assert/strict";
import { IncomingMessage, ServerResponse } from "node:http";
import { Socket } from "node:net";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { loadConnector } from "../../../connectors/registry.ts";
import { loadSettings } from "../../../settings/load.ts";
import type { Ctx } from "../../router.ts";
import { routes, wireCrmSyncConnector } from "./crm-sync.ts";

const here = path.dirname(fileURLToPath(import.meta.url));
const { fakeDb } = await import(pathToFileURL(path.join(here, "../../adapters/providers/fixtures/fakes.ts")).href);
const START = "/api/v3/crm-sync/start";

test("a CRM that waits for its key: a copy does not start, says why, and writes nothing", async t => {
  const outside: string[] = [],
    realFetch = globalThis.fetch,
    mode = process.env.CRM_MODE;
  globalThis.fetch = async url => {
    outside.push(String(url));
    throw new Error("a test asked an outside address");
  };
  delete process.env.CRM_MODE;
  t.after(() => {
    globalThis.fetch = realFetch;
    if (mode !== undefined) process.env.CRM_MODE = mode;
    wireCrmSyncConnector(null);
  });
  const db = fakeDb();
  const crm = await loadConnector("crm", "hubspot", { settings: loadSettings(), db, env: {} });
  wireCrmSyncConnector(async () => ({ name: crm.name, connector: async () => crm.connector, refused: crm.refused }));

  const start = routes.find(r => r.method === "POST" && r.path === START);
  assert.ok(start);
  const req = Object.assign(new IncomingMessage(new Socket()), {
    method: "POST",
    headers: { "x-vibe-auth-via": "session", "x-vibe-user-id": "u-invented" }
  });
  const ctx: Ctx = {
    req,
    url: new URL(`http://x${START}`),
    res: new ServerResponse(req),
    requestId: "t",
    twin: false,
    params: {},
    query: new URLSearchParams(),
    db,
    readJson: async () => ({ kind: "first" }),
    json: () => {},
    fail: (code, message) => {
      throw new Error(`${code}: ${message}`);
    }
  };
  assert.deepEqual(await start.handler(ctx), { started: false, reason: "not-connected" });
  assert.deepEqual(
    db.statements.filter(s => /^(insert|update|create)\b/i.test(s)),
    [],
    "no line and no table of the copy"
  );
  await assert.rejects(crm.connector.listPeople({}), { code: "not-connected" });
  assert.deepEqual(outside, []);
});
