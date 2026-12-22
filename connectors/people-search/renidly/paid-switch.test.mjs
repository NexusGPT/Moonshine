/* The paid switches of the two paid people searches, with a key set and a stand-in of the provider on 127.0.0.1 that
   counts every request it receives:
   - renidly: APP_RENIDLY_LIVE off (absent, "0", "false", empty): search() and getProfile() answer the typed not-connected
     error that names the switch, and the stand-in receives 0 requests; "1" lets the same search reach the stand-in;
   - pdl: APP_PDL_LIVE "0", "false" and empty all mean off: search() answers its recorded replies and the stand-in receives
     0 requests;
   - both read the server's key from the file named by their key-file setting.
   Key-shaped values are invented; no request leaves 127.0.0.1. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import createRenidly, { LIVE_VAR as RENIDLY_LIVE, KEY_FILE_VAR as RENIDLY_KEY_FILE } from "./index.mjs";
import createPdl, {
  LIVE_VAR as PDL_LIVE,
  KEY_FILE_VAR as PDL_KEY_FILE,
  settingKey as pdlSettingKey
} from "../pdl/index.mjs";
import { ConnectorError } from "../../../server/connectors/errors.mjs";
import { portOf } from "../../../server/port-of.mjs";

let server,
  base,
  requests = 0,
  dir;
const NO_FILE = name => path.join(dir, `no-such-${name}`);

before(async () => {
  dir = mkdtempSync(path.join(os.tmpdir(), "paid-switch-"));
  server = http.createServer((req, res) => {
    requests += 1;
    res.writeHead(200, { "content-type": "application/json" });
    res.end(JSON.stringify({ success: true, data: [], pagination: { has_more: false } }));
  });
  await new Promise(ok => server.listen(0, "127.0.0.1", () => ok(undefined)));
  base = `http://127.0.0.1:${portOf(server)}`;
});

after(async () => {
  await new Promise(ok => server.close(ok));
  rmSync(dir, { recursive: true, force: true });
});

test("renidly: with a key set and the paid switch off, search and getProfile answer not-connected naming the switch, and no request leaves", async () => {
  for (const off of [undefined, "0", "false", ""]) {
    const env = {
      APP_RENIDLY_API_KEY: "invented-renidly-key-0001",
      APP_RENIDLY_BASE: base,
      [RENIDLY_KEY_FILE]: NO_FILE("renidly.key"),
      ...(off === undefined ? {} : { [RENIDLY_LIVE]: off })
    };
    const c = await createRenidly({ settings: {}, env });
    const before = requests;
    await assert.rejects(
      c.search(JSON.parse('{ "keywords": "invented planner" }')),
      e => e instanceof ConnectorError && e.code === "not-connected" && e.message.includes(RENIDLY_LIVE),
      `switch ${JSON.stringify(off)}`
    );
    await assert.rejects(
      c.getProfile({ id: "invented-person-1" }),
      e => e instanceof ConnectorError && e.code === "not-connected"
    );
    assert.equal(requests - before, 0, `requests sent with the switch ${JSON.stringify(off)}`);
  }
  /* on: the same search reaches the provider (here the stand-in), once */
  const on = await createRenidly({
    settings: {},
    env: {
      APP_RENIDLY_API_KEY: "invented-renidly-key-0001",
      APP_RENIDLY_BASE: base,
      [RENIDLY_KEY_FILE]: NO_FILE("renidly.key"),
      [RENIDLY_LIVE]: "1"
    }
  });
  const before = requests;
  const r = await on.search(JSON.parse('{ "keywords": "invented planner" }'));
  assert.deepEqual(r.people, []);
  assert.equal(requests - before, 1);
});

test('pdl: the paid switch set to "0", "false" or empty means off: recorded replies and no request', async () => {
  for (const off of ["0", "false", ""]) {
    const c = createPdl({
      env: {
        APP_PDL_KEY: "invented-pdl-key-0001",
        APP_PDL_BASE: base,
        [PDL_KEY_FILE]: NO_FILE("pdl.key"),
        [PDL_LIVE]: off
      }
    });
    const before = requests;
    const r = await c.search({ keywords: "invented planner" });
    assert.ok(Array.isArray(r.people), `switch ${JSON.stringify(off)}: the recorded replies`);
    assert.equal(requests - before, 0, `requests sent with the switch ${JSON.stringify(off)}`);
  }
});

test("both read the server's key from their key file before the key setting", async () => {
  const pdlFile = path.join(dir, "pdl.key");
  writeFileSync(pdlFile, "invented-pdl-file-key-0002\n");
  assert.equal(
    pdlSettingKey({ [PDL_KEY_FILE]: pdlFile, APP_PDL_KEY: "invented-pdl-key-0001" }),
    "invented-pdl-file-key-0002"
  );
  assert.equal(
    pdlSettingKey({ [PDL_KEY_FILE]: NO_FILE("pdl.key"), APP_PDL_KEY: "invented-pdl-key-0001" }),
    "invented-pdl-key-0001"
  );
  const { settingKey: renidlySettingKey } = await import("./index.mjs");
  const renFile = path.join(dir, "renidly.key");
  writeFileSync(renFile, "invented-renidly-file-key-0002\n");
  assert.equal(
    renidlySettingKey({ [RENIDLY_KEY_FILE]: renFile, APP_RENIDLY_API_KEY: "invented-renidly-key-0001" }),
    "invented-renidly-file-key-0002"
  );
});
