/* The settings loader. readSettings(file) reads moonshine.settings.yaml (or the file MOONSHINE_SETTINGS
   names), refuses any value shaped like a key, checks the schema (server/settings/schema.mjs) and that the
   connector of each kind has a folder, and answers { settings, problems }. Each problem is one line that
   starts with the setting's name. loadSettings() is the same and throws SettingsError on the first problem;
   the server calls it once at start (restart to apply). */

import { existsSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import YAML from "yaml";
import { settingsSchema, looksLikeKey, SECRET_SENTENCE } from "./schema.mjs";
import { KINDS, FIXTURE } from "../connectors/kinds.mjs";

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
export const DEFAULT_FILE = "moonshine.settings.yaml";
export const SETTINGS_VAR = "MOONSHINE_SETTINGS";

export class SettingsError extends Error {
  constructor(/** @type {string[]} */ problems) {
    super(problems.join("\n"));
    this.name = "SettingsError";
    this.problems = problems;
  }
}

/** The settings file in use: the argument, else MOONSHINE_SETTINGS, else moonshine.settings.yaml at the root. @param {string} [file] */
export function settingsFile(file, env = process.env) {
  const f = file || env[SETTINGS_VAR] || DEFAULT_FILE;
  return path.isAbsolute(f) ? f : path.resolve(ROOT, f);
}

/** The folder of a connector: "fixture" is server/connectors/fixtures/<kind>/; "fixture-<x>" is the planted test
    connector server/connectors/fixtures/planted/<x>/ (names starting "fixture" are kept for test connectors); a name
    with a slash is a folder from the root (a copy under test); any other name is connectors/<kind>/<name>/. */
export function connectorDir(/** @type {string} */ kind, /** @type {string} */ name) {
  if (name === FIXTURE) return path.join(ROOT, "server/connectors/fixtures", kind);
  if (name.startsWith(FIXTURE + "-"))
    return path.join(ROOT, "server/connectors/fixtures/planted", name.slice(FIXTURE.length + 1));
  if (name.includes("/")) return path.isAbsolute(name) ? name : path.resolve(ROOT, name);
  return path.join(ROOT, "connectors", kind, name);
}
const isDir = (/** @type {string} */ p) => existsSync(p) && statSync(p).isDirectory();

/* Every value of the parsed file shaped like a key, with its setting name (dotted). */
/** @param {unknown} node @param {string[]} [at] @returns {string[]} */
function keyShaped(node, at = []) {
  if (typeof node === "string") return looksLikeKey(node) ? [at.join(".")] : [];
  if (Array.isArray(node)) return node.flatMap((v, i) => keyShaped(v, [...at, String(i)]));
  if (node && typeof node === "object")
    return Object.entries(node).flatMap(([k, v]) => [
      ...(looksLikeKey(k) ? [[...at, k].join(".")] : []),
      ...keyShaped(v, [...at, k])
    ]);
  return [];
}

/** @param {string} [file] */
export function readSettings(file) {
  const where = settingsFile(file);
  if (!existsSync(where))
    return { file: where, settings: null, problems: [`settings: no file at ${path.relative(ROOT, where) || where}`] };
  let doc;
  try {
    doc = YAML.parse(readFileSync(where, "utf8"));
  } catch (e) {
    return {
      file: where,
      settings: null,
      problems: [`settings: the file is not plain YAML: ${String(e instanceof Error ? e.message : e).split("\n")[0]}`]
    };
  }
  const secrets = keyShaped(doc);
  if (secrets.length) return { file: where, settings: null, problems: secrets.map(s => `${s}: ${SECRET_SENTENCE}`) };
  const parsed = settingsSchema.safeParse(doc ?? {});
  if (!parsed.success) {
    return {
      file: where,
      settings: null,
      problems: parsed.error.issues.map(i => {
        const name = i.path.join(".") || "settings";
        return i.code === "unrecognized_keys"
          ? `${name}: no setting named ${i.keys.join(", ")}`
          : `${name}: ${i.message}`;
      })
    };
  }
  const s = parsed.data,
    problems = [];
  for (const kind of KINDS) {
    const name = s.connectors[kind];
    if (!isDir(connectorDir(kind, name)))
      problems.push(
        name === FIXTURE
          ? `${kind}: no fixture connector in server/connectors/fixtures/${kind}/`
          : `${kind}: no connector named ${name} in ${name.startsWith(FIXTURE + "-") ? "server/connectors/fixtures/planted/" : `connectors/${kind}/`}`
      );
  }
  if (s.product.logo && !existsSync(path.join(ROOT, s.product.logo)))
    problems.push(`product.logo: no file ${s.product.logo}`);
  return { file: where, settings: problems.length ? null : s, problems };
}

/** @type {import("./schema.mjs").Settings | null} */
let current = null;
/** The settings of this process, read once (restart to apply). Throws SettingsError. @param {string} [file] */
export function loadSettings(file) {
  if (current && !file) return current;
  const r = readSettings(file);
  if (r.problems.length || !r.settings) throw new SettingsError(r.problems);
  if (!file) current = r.settings;
  return r.settings;
}
/** The product's name of the settings (product.name): the name every message a person reads gives the app. Settings
    with a problem elsewhere (a module read by a check that names a missing connector) still give the file's name;
    no readable name at all gives "the app". Before the server's start has loaded the settings, it reads the file without
    keeping it, so a message written early does not fix which settings loadSettings() answers later. */
export function productName() {
  if (current) return current.product.name;
  try {
    const r = readSettings();
    if (r.problems.length || !r.settings) throw new SettingsError(r.problems);
    return r.settings.product.name;
  } catch {
    try {
      const name = YAML.parse(readFileSync(settingsFile(), "utf8"))?.product?.name;
      if (typeof name === "string" && name.trim()) return name.trim();
    } catch {
      /* no file or no YAML: the plain words below */
    }
    return "the app";
  }
}
/** Tests only: forget the settings read, so the next loadSettings() reads the file again. */
export const forgetSettings = () => {
  current = null;
};
