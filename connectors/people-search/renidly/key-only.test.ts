/* The two people searches that take a key alone, on a stand-in of their service on 127.0.0.1 that counts every request it
   receives: a key is all they need, none calls nothing, and each reads the server's key from the file its key-file setting names.
   Key-shaped values are invented; no request leaves 127.0.0.1. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import createRenidly, { KEY_FILE_VAR as RENIDLY_KEY_FILE } from "./index.ts";
import createPdl, { KEY_FILE_VAR as PDL_KEY_FILE, settingKey as pdlSettingKey } from "../pdl/index.ts";
import { ConnectorError } from "../../../server/connectors/errors.ts";
import { portOf } from "../../../server/port-of.ts";

let server,
  base,
  requests = 0,
  dir;
const NO_FILE = name => path.join(dir, `no-such-${name}`);

before(async () => {
  dir = mkdtempSync(path.join(os.tmpdir(), "key-only-"));
  server = http.createServer((_req, res) => {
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

/* each of the two, given the server's settings: its key setting and its key-file setting */
const SERVICES = [
  {
    name: "renidly",
    key: "APP_RENIDLY_API_KEY",
    file: RENIDLY_KEY_FILE,
    make: (env: Record<string, string>) => createRenidly({ settings: {}, env: { ...env, APP_RENIDLY_BASE: base } })
  },
  {
    name: "pdl",
    key: "APP_PDL_KEY",
    file: PDL_KEY_FILE,
    make: async (env: Record<string, string>) => createPdl({ settings: {}, env: { ...env, APP_PDL_BASE: base } })
  }
];
const ASK = { sections: {}, keywords: "invented planner" };

test("a key is all a search needs: it reaches the service, with no other setting on the server", async () => {
  for (const s of SERVICES) {
    const c = await s.make({ [s.key]: `invented-${s.name}-key-0001`, [s.file]: NO_FILE(s.name) });
    const before = requests;
    assert.deepEqual((await c.search(ASK)).people, [], s.name);
    assert.equal(requests - before, 1, s.name);
    assert.doesNotMatch(c.label, /recorded/, s.name);
  }
});

test("with no key nothing is called, and nobody invented is answered", async () => {
  for (const s of SERVICES) {
    const c = await s.make({ [s.file]: NO_FILE(s.name) });
    const before = requests;
    await assert.rejects(c.search(ASK), e => e instanceof ConnectorError && e.code === "not-connected", s.name);
    assert.equal(requests - before, 0, s.name);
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
  const { settingKey: renidlySettingKey } = await import("./index.ts");
  const renFile = path.join(dir, "renidly.key");
  writeFileSync(renFile, "invented-renidly-file-key-0002\n");
  assert.equal(
    renidlySettingKey({ [RENIDLY_KEY_FILE]: renFile, APP_RENIDLY_API_KEY: "invented-renidly-key-0001" }),
    "invented-renidly-file-key-0002"
  );
});
