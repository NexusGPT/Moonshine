/* The connector loader of the server's start: node server/server.ts --check, run as a person runs it.
   The settings and connectors here are invented test data (server/connectors/fixtures/, server/settings/fixtures/). */

import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { KINDS } from "./kinds.ts";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const check = settingsFile => {
  const env: NodeJS.ProcessEnv = { ...process.env, MOONSHINE_SETTINGS: settingsFile };
  delete env.DATABASE_URL;
  const r = spawnSync(process.execPath, ["server/server.ts", "--check"], {
    cwd: ROOT,
    env,
    encoding: "utf8",
    timeout: 60_000
  });
  return { code: r.status, lines: (r.stdout + r.stderr).trim().split("\n") };
};

test("the fixture settings: one line per loaded fixture connector, ten, exit 0", () => {
  const r = check("server/connectors/fixtures/settings.yaml");
  assert.equal(r.code, 0, r.lines.join("\n"));
  assert.deepEqual(
    r.lines.filter(l => l.startsWith("connector ")).map(l => l.split(" ")[1]),
    KINDS.map(k => `${k}/fixture`)
  );
  assert.equal(r.lines.at(-1), "10 connectors loaded from server/connectors/fixtures/settings.yaml");
});

test("a CRM connector whose index.mjs throws: one line naming it and the reason, exit 1", () => {
  const r = check("server/settings/fixtures/crm-throws.yaml");
  assert.equal(r.code, 1);
  assert.deepEqual(r.lines, [
    "connector crm/fixture-crm-throws did not load: invented failure: the CRM address is not set"
  ]);
});

test("the server serves the Connect window of the connector in use and of each one an administrator may pick, and no other file", async () => {
  const { loadConnectors, connectWindowFile } = await import("./registry.ts");
  const { loadSettings } = await import("../settings/load.ts");
  const cs = await loadConnectors(loadSettings("server/connectors/fixtures/settings.yaml"));
  assert.equal(
    connectWindowFile(cs, "/connectors/crm/fixture/connect-window.js"),
    path.join(ROOT, "server/connectors/fixtures/crm/connect-window.js")
  );
  assert.equal(
    connectWindowFile(cs, "/connectors/crm/hubspot/connect-window.js"),
    path.join(ROOT, "connectors/crm/hubspot/connect-window.js")
  );
  for (const p of [
    "/connectors/crm/other/connect-window.js",
    "/connectors/sign-in/nexus/connect-window.js",
    "/connectors/scheduled-jobs/caller/connect-window.js",
    "/connectors/crm/fixture/index.mjs",
    "/connectors/crm/../crm/fixture/connect-window.js",
    "/connectors/nokind/fixture/connect-window.js"
  ]) {
    assert.equal(connectWindowFile(cs, p), null, p);
  }
});

test("a settings file naming a CRM with no folder stops the start with the setting's name", () => {
  const r = check("server/settings/fixtures/crm-nowhere.yaml");
  assert.equal(r.code, 1);
  assert.deepEqual(r.lines, ["crm: no connector named nowhere in connectors/crm/"]);
});
