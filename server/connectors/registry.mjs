/* The connector registry: the one place that loads a connector.
   A connector is the folder connectors/<kind>/<name>/ (the fixture of a kind: server/connectors/fixtures/<kind>/)
   with an index.mjs whose default export is the connector object, or a function create({ settings, env, db, mayJoin })
   that answers it. The object has: label (words for the screens), connect.test({ key? }), and the functions of its
   kind's contract (server/connectors/contracts/<kind>.mjs). Beside index.mjs: connect-window.js (docs/connectors/connect-window.md).

   loadConnector(kind, name, deps) -> { kind, name, dir, label, connector }   or throws ConnectorLoadError
   loadConnectors(settings, deps)   -> the ten, in the order of KINDS (a kind the settings leave out: OPTIONAL_KINDS); the first that fails throws
   reloadConnector(kind, name, { key, connectors }) -> the connector made again with a key typed on Connections (no restart)
   ConnectorLoadError's message is one line: "connector <kind>/<name> did not load: <reason>".

   What create() receives: { settings, own, env, db, mayJoin, key, typedKey }.
     settings  the whole settings file (null when loaded with no settings: the contract tests)
     own       the connector's own settings, connector_settings.<kind>.<name> of the settings file, or {} (never a secret)
     key       the key in use: the key typed on Connections (it wins), else the environment's MOONSHINE_KEY_<KIND>_<NAME>, else null
     env       the environment, with MOONSHINE_KEY_<KIND>_<NAME> set to the typed key when one is kept
     typedKey  a function answering the key typed on Connections, or null
   The typed key is read from the app's database (deps.db) at start; a new key accepted by the Connect window's Test makes the
   connector again at once (usecases/connections/connector-keys.mjs windowCall). A key is never logged. */

/** @import { Settings } from "../settings/schema.mjs" */
/** @import { Env } from "./contracts/_shapes.mjs" */
/** @import { CrmConnector } from "./contracts/crm.mjs" */
/** @import { PeopleSearchConnector } from "./contracts/people-search.mjs" */
/** @import { MessagingConnector } from "./contracts/messaging.mjs" */
/** @import { FileReadingConnector } from "./contracts/file-reading.mjs" */
/** @import { TypingSuggestionsConnector } from "./contracts/typing-suggestions.mjs" */
/** @import { CompanyLogosConnector } from "./contracts/company-logos.mjs" */
/** @import { SignInConnector } from "./contracts/sign-in.mjs" */
/** @import { ScheduledJobsConnector } from "./contracts/scheduled-jobs.mjs" */
/** @import { AiStepsConnector } from "./contracts/ai-steps.mjs" */
/** @import { EmailConnector } from "./contracts/email.mjs" */
/** @import { Database } from "../app/db/database.mjs" */
import { existsSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { KINDS, OPTIONAL_KINDS } from "./kinds.mjs";
import { ConnectorLoadError, messageOf } from "./errors.mjs";
import { connectorDir } from "../settings/load.mjs";
import { journaled } from "../app/test-hooks/hooks.mjs";
import { typedKeyOf, envName } from "../app/usecases/connections/connector-keys.mjs";

/** What loadConnector hands a connector's create(); a test gives a part of it. mayJoin is only passed on.
    @typedef {{ settings?: Settings | null, env?: Env, db?: Database | null, key?: string | null, mayJoin?: unknown }} Deps */
export const contractOf = async (/** @type {string} */ kind) => (await import(`./contracts/${kind}.mjs`)).default;

export async function loadConnector(
  /** @type {string} */ kind,
  /** @type {string} */ name,
  /** @type {Deps} */ deps = {}
) {
  if (!KINDS.includes(kind))
    throw new ConnectorLoadError(kind, name, `${kind} is not a kind of connector (${KINDS.join(", ")})`);
  const dir = connectorDir(kind, name);
  const file = path.join(dir, "index.mjs");
  if (!existsSync(file))
    throw new ConnectorLoadError(kind, name, `no index.mjs in ${path.relative(process.cwd(), dir) || dir}`);
  let mod;
  try {
    mod = await import(pathToFileURL(file).href);
  } catch (e) {
    throw new ConnectorLoadError(kind, name, messageOf(e).split("\n")[0]);
  }
  let connector = mod.default;
  try {
    if (typeof connector === "function") {
      const env0 = deps.env ?? process.env,
        envVar = envName(kind, name);
      const typed =
        deps.key !== undefined ? deps.key || null : await typedKeyOf(deps.db ?? null, kind, name, { env: env0 });
      const env = typed ? { ...env0, [envVar]: typed } : env0;
      const key = typed || (typeof env0[envVar] === "string" && env0[envVar].trim() ? env0[envVar].trim() : null);
      const own =
        (deps.settings &&
          deps.settings.connector_settings &&
          deps.settings.connector_settings[kind] &&
          deps.settings.connector_settings[kind][name]) ||
        {};
      connector = await connector({
        settings: deps.settings ?? null,
        own: { ...own },
        env,
        db: deps.db ?? null,
        mayJoin: deps.mayJoin ?? null,
        key,
        typedKey: typed ? () => typed : null
      });
    }
  } catch (e) {
    throw new ConnectorLoadError(kind, name, messageOf(e).split("\n")[0]);
  }
  if (!connector || typeof connector !== "object")
    throw new ConnectorLoadError(
      kind,
      name,
      "index.mjs has no default export (the connector object or its create function)"
    );
  const contract = await contractOf(kind);
  const missing = Object.entries(contract.functions)
    .filter(([fn, c]) => c.required && typeof connector[fn] !== "function")
    .map(([fn]) => fn);
  if (missing.length)
    throw new ConnectorLoadError(kind, name, `no function ${missing.join(", ")} (the ${kind} contract)`);
  if (typeof connector.label !== "string" || !connector.label.trim())
    throw new ConnectorLoadError(kind, name, "no label");
  return { kind, name, dir, label: connector.label, connector: journaled(kind, name, connector) };
}

export async function loadConnectors(/** @type {Settings} */ settings, /** @type {Deps} */ deps = {}) {
  /** @type {LoadedMap} */
  const out = Object.create(Object.prototype); /* one entry per kind is added here, none is left out */
  for (const kind of KINDS)
    out[kind] = await loadConnector(kind, settings.connectors[kind] ?? OPTIONAL_KINDS[kind], { ...deps, settings });
  return out;
}

/** The file the server serves at /connectors/<kind>/<name>/connect-window.js: the window of the connector the settings
    chose for that kind, or null (another name, another path, a kind that is not one of the ten). */
export function connectWindowFile(
  /** @type {LoadedMap | null | undefined} */ connectors,
  /** @type {string} */ urlPath
) {
  const m = /^\/connectors\/([a-z-]+)\/([a-z0-9][a-z0-9_-]*)\/connect-window\.js$/.exec(String(urlPath));
  if (!m || !KINDS.includes(m[1])) return null;
  const c = connectors?.[m[1]];
  if (!c || c.name !== m[2]) return null;
  const file = path.join(c.dir, "connect-window.js");
  return existsSync(file) ? file : null;
}

/** The connector of each kind, as its contract types it.
    @typedef {{ crm: CrmConnector, "people-search": PeopleSearchConnector, messaging: MessagingConnector, "file-reading": FileReadingConnector,
      "typing-suggestions": TypingSuggestionsConnector, "company-logos": CompanyLogosConnector, "sign-in": SignInConnector,
      "scheduled-jobs": ScheduledJobsConnector, "ai-steps": AiStepsConnector, email: EmailConnector }} ConnectorTypes */
/** @template {keyof ConnectorTypes} K @typedef {{ kind: string, name: string, dir: string, label: string, connector: ConnectorTypes[K] }} LoadedOf */
/** A connector loaded, of any kind. @typedef {LoadedOf<keyof ConnectorTypes>} Loaded */
/** Every kind with its connector. @typedef {{ [K in keyof ConnectorTypes]: LoadedOf<K> } & { [kind: string]: Loaded }} LoadedMap */
/** @type {Promise<LoadedMap> | null} */
let loaded = null;
/** @type {Deps | null} */
let loadedWith = null;
/** The connectors of the settings of this process, loaded once. */
export async function currentConnectors(/** @type {Settings} */ settings, /** @type {Deps} */ deps = {}) {
  if (!loaded) {
    loadedWith = { ...deps, settings };
    loaded = loadConnectors(settings, deps).catch(e => {
      loaded = null;
      throw e;
    });
  }
  return loaded;
}
/** A connector loaded beside the ones in use: { loaded, label } or, when it does not load, { problem } in one line. It
    gets what the connectors of this process got (the invitation check, the environment), with the deps given on top.
    @param {string} kind @param {string} name @param {Deps} [deps]
    @returns {Promise<{ loaded?: Loaded, label?: string, problem?: string }>} */
export async function tryConnector(kind, name, deps = {}) {
  try {
    const c = await loadConnector(kind, name, { ...(loadedWith || {}), ...deps });
    return { loaded: c, label: c.label };
  } catch (e) {
    return { problem: messageOf(e).split("\n")[0] };
  }
}
/** Puts a loaded connector in the place of its kind, for every caller of this process from its next call on. @param {Loaded} c */
export async function useConnector(c) {
  const map = loaded ? await loaded : null;
  if (map) map[c.kind] = c;
}
/** The connector in use of a kind when it is the one named (it holds the key typed on Connections), else null.
    @param {string} kind @param {string} name */
export async function inUse(kind, name) {
  const c = loaded ? (await loaded)[kind] : null;
  return c?.name === name ? c : null;
}
/** Tests only. */
export const forgetConnectors = () => {
  loaded = null;
  loadedWith = null;
};

/** A key typed on Connections and accepted by the connector's Test: the connector of that kind is made again with it, and put in
    place in the map given (or the map of this process), so every function sees the key from the next call on. A connector that
    does not load again stays as it was (one line in the log, never the key).
    @param {string} kind @param {string} name @param {{ key?: string | null, connectors?: LoadedMap | null }} [with_] */
export async function reloadConnector(kind, name, { key, connectors = null } = {}) {
  const map = connectors || (loaded ? await loaded : null);
  if (!map || !map[kind] || map[kind].name !== name) return null;
  try {
    const fresh = await loadConnector(kind, name, { ...(loadedWith || {}), key: key || null });
    map[kind] = fresh;
    return fresh;
  } catch (e) {
    console.log(`connector ${kind}/${name}: the new key did not reach it (${messageOf(e).split("\n")[0]})`);
    return null;
  }
}
