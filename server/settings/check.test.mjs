/* The settings check, run as a person runs it: node server/settings/check.mjs [file].
   The planted files under server/settings/fixtures/ are invented data. */

import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { readSettings } from "./load.mjs";
import { looksLikeKey, settingsSchema } from "./schema.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const check = (/** @type {string[]} */ ...args) => {
  const env = { ...process.env };
  delete env.MOONSHINE_SETTINGS;
  const r = spawnSync(process.execPath, ["server/settings/check.mjs", ...args], { cwd: ROOT, env, encoding: "utf8" });
  return { code: r.status, out: (r.stdout + r.stderr).trim() };
};

test("the sample settings file is ok", () => {
  assert.deepEqual(check(), { code: 0, out: "settings: ok" });
});

test("the fixture settings file is ok", () => {
  assert.deepEqual(check("server/connectors/fixtures/settings.yaml"), { code: 0, out: "settings: ok" });
});

test("crm: nowhere stops with the setting's name", () => {
  assert.deepEqual(check("server/settings/fixtures/crm-nowhere.yaml"), {
    code: 1,
    out: "crm: no connector named nowhere in connectors/crm/"
  });
});

test("a key-shaped value stops with the setting's name and the secret sentence", () => {
  assert.deepEqual(check("server/settings/fixtures/key-shaped.yaml"), {
    code: 1,
    out: "ai_steps.read-need.model: a secret does not go in the settings file: use the environment or Connections"
  });
});

test("the sample file's words: Moonshine, Recruiter and Team lead, six stages, a connector for each of the ten kinds", () => {
  const { settings, problems } = readSettings();
  assert.deepEqual(problems, []);
  assert.ok(settings);
  // the shipped words; a renamed copy has its own product name and role words, and must name all three
  if (settings.product.name === "Moonshine")
    assert.deepEqual(settings.roles, { recruiter: "Recruiter", lead: "Team lead" });
  else
    assert.ok(
      [settings.product.name, settings.roles.recruiter, settings.roles.lead].every(
        w => typeof w === "string" && w.trim()
      ),
      "a renamed copy names its product and its two roles"
    );
  assert.equal(settings.stages.length, 6);
  assert.equal(Object.keys(settings.connectors).length, 10);
});

test("search.defaultPlace: empty in the shipped file (a search with no place looks everywhere); an agency's own place is read; optional", () => {
  const { settings } = readSettings("moonshine.settings.yaml");
  assert.ok(settings);
  assert.deepEqual(settings.search, { defaultPlace: "" }, "no country in the shipped settings");
  const parsed = settingsSchema.parse({ ...settings, search: { defaultPlace: " Invented Region " } });
  assert.ok(parsed.search);
  assert.equal(parsed.search.defaultPlace, "Invented Region");
  const { search: _none, ...without } = settings;
  assert.equal(settingsSchema.safeParse(without).success, true, "a settings file of before, with no search part");
  assert.equal(
    settingsSchema.safeParse({ ...settings, search: { place: "Invented Region" } }).success,
    false,
    "no other setting under search"
  );
});

test("key shapes: a known prefix, a password in an address and a long mixed run are keys; words, colours and names are not", () => {
  /* the key-shaped values are built here, so the repository holds no key-shaped text (scan class "keys and key-shaped strings") */
  const made = [
    "sk" + "-" + "0".repeat(24),
    "AKIA" + "0".repeat(16),
    "AIza" + "0".repeat(35),
    "nak" + "_" + "0".repeat(32),
    "gh" + "p_" + "0".repeat(36)
  ];
  for (const v of [...made, "postgres://u:pw@127.0.0.1/db", "x9Fq2Lm8Rt4Vb7Nc3Kd6Hs1Pw5Zy0Ae"])
    assert.equal(looksLikeKey(v), true, v);
  for (const v of [
    "Moonshine",
    "#5b4bdb",
    "Team lead",
    "public/app/_data/logo.svg",
    "fixture",
    "people-search",
    "a model name 4"
  ])
    assert.equal(looksLikeKey(v), false, v);
});
