/* connector_settings: a connector's own settings (for example its address), by kind and name, handed to its create() as `own`;
   no secret goes there: a setting named like a key, a token, a secret or a password is refused with the secret sentence.
   The two files are written for this test under the system's temporary folder (invented values). */
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, writeFileSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { readSettings } from "./load.mjs";
import { SECRET_SENTENCE } from "./schema.mjs";
import { loadConnector } from "../connectors/registry.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const base = readFileSync(path.join(ROOT, "moonshine.settings.yaml"), "utf8");

test("connector_settings: plain settings are kept and handed to create() as own; a name like a secret is refused", async () => {
  const dir = mkdtempSync(path.join(os.tmpdir(), "ms-connector-settings-"));
  try {
    const good = path.join(dir, "good.yaml"),
      bad = path.join(dir, "bad.yaml");
    writeFileSync(
      good,
      base +
        "\nconnector_settings:\n  crm:\n    folio:\n      address: https://folio.example.test\n      page_size: 50\n"
    );
    writeFileSync(
      bad,
      base + "\nconnector_settings:\n  crm:\n    folio:\n      api_key: plain-words\n      password: plain-words\n"
    );
    const g = readSettings(good);
    assert.deepEqual(g.problems, []);
    assert.deepEqual(g.settings?.connector_settings, {
      crm: { folio: { address: "https://folio.example.test", page_size: 50 } }
    });
    const b = readSettings(bad);
    assert.equal(b.settings, null);
    assert.deepEqual(b.problems.sort(), [
      `connector_settings.crm.folio.api_key: ${SECRET_SENTENCE}`,
      `connector_settings.crm.folio.password: ${SECRET_SENTENCE}`
    ]);
    const echo = path.join(ROOT, "server/app/usecases/connections/tests/key-echo");
    const s = { ...g.settings, connector_settings: { crm: { [echo]: { address: "https://folio.example.test" } } } };
    const c = await loadConnector("crm", echo, { settings: s, env: {}, key: null });
    assert.deepEqual(c.connector.seen().own, { address: "https://folio.example.test" });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
