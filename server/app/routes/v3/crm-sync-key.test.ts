/* "Copy now", or the schedule, over a CRM that has no key: nothing starts, nothing is written, no call leaves the machine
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
import { wireCrmSyncConnector } from "../../crm-copy/engine.ts";
import { routes } from "./crm-sync.ts";

const here = path.dirname(fileURLToPath(import.meta.url));
const { fakeDb } = await import(pathToFileURL(path.join(here, "../../adapters/providers/fixtures/fakes.ts")).href);
const BASE = "/api/v3/crm-sync";
const TICK_SECRET = "invented-tick-secret";

test("a CRM that waits for its key: no copy starts, by hand or by the schedule, and nothing is written", async t => {
  const outside: string[] = [],
    realFetch = globalThis.fetch,
    mode = process.env.CRM_MODE,
    tickSecret = process.env.APP_TICK_SECRET;
  globalThis.fetch = async url => {
    outside.push(String(url));
    throw new Error("a test asked an outside address");
  };
  delete process.env.CRM_MODE;
  process.env.APP_TICK_SECRET = TICK_SECRET;
  t.after(() => {
    globalThis.fetch = realFetch;
    if (mode !== undefined) process.env.CRM_MODE = mode;
    if (tickSecret === undefined) delete process.env.APP_TICK_SECRET;
    else process.env.APP_TICK_SECRET = tickSecret;
    wireCrmSyncConnector(null);
  });
  const db = fakeDb();
  const crm = await loadConnector("crm", "hubspot", { settings: loadSettings(), db, env: {} });
  wireCrmSyncConnector(async () => ({ name: crm.name, connector: async () => crm.connector, refused: crm.refused }));

  const post = async (path: string, headers: { [name: string]: string }, body: object) => {
    const route = routes.find(r => r.method === "POST" && r.path === BASE + path);
    assert.ok(route);
    const req = Object.assign(new IncomingMessage(new Socket()), { method: "POST", headers });
    const ctx: Ctx = {
      req,
      url: new URL(`http://x${BASE}${path}`),
      res: new ServerResponse(req),
      requestId: "t",
      twin: false,
      params: {},
      query: new URLSearchParams(),
      db,
      readJson: async () => body,
      json: () => {},
      fail: (code, message) => {
        throw new Error(`${code}: ${message}`);
      }
    };
    return route.handler(ctx);
  };
  const byHand = { "x-vibe-auth-via": "session", "x-vibe-user-id": "u-invented" };
  const bySchedule = { "x-vibe-auth-via": "app-token", "x-app-tick-secret": TICK_SECRET };
  assert.deepEqual(await post("/start", byHand, { kind: "first" }), { started: false, reason: "not-connected" });
  assert.deepEqual(await post("/tick", bySchedule, { nightly: true }), { resumed: null, started: null });
  assert.deepEqual(
    db.statements.filter(s => /^(insert|update|create)\b/i.test(s)),
    [],
    "no line and no table of the copy"
  );
  await assert.rejects(crm.connector.listPeople({}), { code: "not-connected" });
  assert.deepEqual(outside, []);
});
