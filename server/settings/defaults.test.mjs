/* The shipped settings file: a new installation starts on the connectors that need no key, and each connector line
   names, in its comment, the other connectors of that kind in connectors/<kind>/ (read from the folder here). The CRM
   connector other than sample is named by its kind only ("the example CRM connector"): its product word stays in
   its own folder (scripts/scan-markers.mjs, class "CRM product word"). */

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, existsSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { readSettings } from "./load.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const CHOSEN = {
  crm: "sample",
  "people-search": "sample",
  messaging: "dry-run",
  "file-reading": "builtin",
  "typing-suggestions": "off",
  "company-logos": "site",
  "sign-in": "local",
  "scheduled-jobs": "timer",
  "ai-steps": "canned",
  email: "off"
};
const text = readFileSync(path.join(ROOT, "moonshine.settings.yaml"), "utf8");
const folders = kind =>
  readdirSync(path.join(ROOT, "connectors", kind)).filter(
    n =>
      existsSync(path.join(ROOT, "connectors", kind, n, "index.mjs")) &&
      statSync(path.join(ROOT, "connectors", kind, n)).isDirectory()
  );

test("the shipped settings choose the ten connectors that need no key, each a folder with its index.mjs", () => {
  const { settings, problems } = readSettings("moonshine.settings.yaml");
  assert.deepEqual(problems, []);
  assert.ok(settings);
  assert.deepEqual(settings.connectors, CHOSEN);
  for (const [kind, name] of Object.entries(CHOSEN))
    assert.ok(folders(kind).includes(name), `connectors/${kind}/${name}/index.mjs`);
});

test("each connector line's comment names the other connectors of its kind in the folder", () => {
  for (const [kind, name] of Object.entries(CHOSEN)) {
    const line = text.split("\n").find(l => new RegExp(`^  ${kind}: ${name}\\s+#`).test(l));
    assert.ok(line, `a commented line "${kind}: ${name}"`);
    const comment = line.slice(line.indexOf("#"));
    for (const other of folders(kind).filter(n => n !== name)) {
      if (kind === "crm")
        assert.match(comment, /the example CRM connector/, "crm: the other CRM connector, by its kind");
      else assert.match(comment, new RegExp(`\\b${other}\\b`), `${kind}: the comment names ${other}`);
    }
  }
});
