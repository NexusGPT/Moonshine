/* The connector registry: the one place that loads a connector.
   A connector is the folder connectors/<kind>/<name>/ (the fixture of a kind: server/connectors/fixtures/<kind>/)
   with an index.mjs whose default export is the connector object, or a function create({ settings, env, db, mayJoin })
   that answers it. The object has: label (words for the screens), connect.test({ key? }), and the functions of its
   kind's contract (server/connectors/contracts/<kind>.ts). Beside index.mjs: connect-window.js (docs/connectors/connect-window.md).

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
   connector again at once (usecases/connections/connector-keys.ts windowCall). A typed key that does not open on this server
   leaves the connector with no key at all, and refused: the environment's may be of another account. A key is never logged.
   Loaded with the settings and a database, as the server does, a connector an administrator can pick refuses each call while it
   waits for its key, and a sample one while the sample agency was not chosen (gate.ts); refused() answers that refusal, or null. */

import type { Settings } from "../settings/schema.ts";
import type { Env, FunctionSpec } from "./contracts/_shapes.ts";
import type { CrmConnector } from "./contracts/crm.ts";
import type { PeopleSearchConnector } from "./contracts/people-search.ts";
import type { MessagingConnector } from "./contracts/messaging.ts";
import type { FileReadingConnector } from "./contracts/file-reading.ts";
import type { TypingSuggestionsConnector } from "./contracts/typing-suggestions.ts";
import type { CompanyLogosConnector } from "./contracts/company-logos.ts";
import type { SignInConnector } from "./contracts/sign-in.ts";
import type { ScheduledJobsConnector } from "./contracts/scheduled-jobs.ts";
import type { AiStepsConnector } from "./contracts/ai-steps.ts";
import type { EmailConnector } from "./contracts/email.ts";
import type { Database } from "../app/db/database.ts";
import { existsSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { KINDS, NAME, OPTIONAL_KINDS, PICKABLE } from "./kinds.ts";
import { ConnectorLoadError, messageOf, type ConnectorError } from "./errors.ts";
import { gated } from "./gate.ts";
import { connectorDir, ROOT } from "../settings/load.ts";
import { journaled } from "../app/test-hooks/hooks.ts";
import { typedKeyState, envName } from "../app/usecases/connections/connector-keys.ts";
import { sampleChosen } from "../app/usecases/setup/start.ts";

/** What loadConnector hands a connector's create(); a test gives a part of it. mayJoin is only passed on. */
export type Deps = {
  settings?: Settings | null;
  env?: Env;
  db?: Database | null;
  key?: string | null;
  mayJoin?: unknown;
};
export const contractOf = async (kind: string): Promise<{ functions: Record<string, FunctionSpec> }> =>
  (await import(`./contracts/${kind}.ts`)).default;

/** The entry file of a connector's folder: index.ts, or the index.mjs of a connector a firm wrote; undefined when it has none. */
export const entryOf = (dir: string) => ["index.ts", "index.mjs"].map(f => path.join(dir, f)).find(f => existsSync(f));

/** The key in use of a connector, the typed one first, and the environment that holds it. A typed key that does not open:
    no key, in neither place. */
async function keysOf(kind: string, name: string, deps: Deps) {
  const env0 = deps.env ?? process.env,
    envVar = envName(kind, name);
  const { key: typed, unreadable = false } =
    deps.key !== undefined
      ? { key: deps.key || null }
      : await typedKeyState(deps.db ?? null, kind, name, { env: env0 });
  if (unreadable) console.error(`connector ${kind}/${name}: the key typed on Connections cannot be read, so it waits`);
  if (unreadable) return { typed: null, key: null, env: { ...env0, [envVar]: undefined }, unreadable };
  const key = typed || (typeof env0[envVar] === "string" && env0[envVar].trim() ? env0[envVar].trim() : null);
  return { typed, key, env: typed ? { ...env0, [envVar]: typed } : env0, unreadable };
}

export async function loadConnector(kind: string, name: string, deps: Deps = {}) {
  if (!KINDS.includes(kind))
    throw new ConnectorLoadError(kind, name, `${kind} is not a kind of connector (${KINDS.join(", ")})`);
  const dir = connectorDir(kind, name);
  const file = entryOf(dir);
  if (!file) throw new ConnectorLoadError(kind, name, `no index.ts in ${path.relative(process.cwd(), dir) || dir}`);
  let mod;
  try {
    mod = await import(pathToFileURL(file).href);
  } catch (e) {
    throw new ConnectorLoadError(kind, name, messageOf(e).split("\n")[0]);
  }
  let connector = mod.default,
    hasKey = false,
    unreadable = false;
  try {
    /* an object is asked about its key only when it says that it needs one: the question goes to the database */
    if (typeof connector !== "function") {
      if (connector?.connect?.needsKey === true) {
        const held = await keysOf(kind, name, deps);
        hasKey = held.key !== null;
        unreadable = held.unreadable;
      }
    } else {
      const held = await keysOf(kind, name, deps),
        { typed, key, env } = held;
      hasKey = key !== null;
      unreadable = held.unreadable;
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
      `${path.basename(file)} has no default export (the connector object or its create function)`
    );
  const contract = await contractOf(kind);
  const missing = Object.entries(contract.functions)
    .filter(([fn, c]) => c.required && typeof connector[fn] !== "function")
    .map(([fn]) => fn);
  if (missing.length)
    throw new ConnectorLoadError(kind, name, `no function ${missing.join(", ")} (the ${kind} contract)`);
  if (typeof connector.label !== "string" || !connector.label.trim())
    throw new ConnectorLoadError(kind, name, "no label");
  const made = { kind, name, dir, label: connector.label, connector: journaled(kind, name, connector) };
  const db = deps.db;
  /* sign-in and scheduled jobs have no door: a wrong refusal there would lock everybody out */
  const door =
    deps.settings && db && PICKABLE.includes(kind)
      ? gated(made.connector, {
          functions: Object.keys(contract.functions),
          hasKey,
          unreadable,
          sampleChosen: () => sampleChosen(db)
        })
      : { refused: undefined };
  return { ...made, ...door };
}

export async function loadConnectors(settings: Settings, deps: Deps = {}) {
  const out: LoadedMap = Object.create(Object.prototype); /* one entry per kind is added here, none is left out */
  for (const kind of KINDS)
    out[kind] = await loadConnector(kind, settings.connectors[kind] ?? OPTIONAL_KINDS[kind], { ...deps, settings });
  return out;
}

/** Whether an administrator may pick this connector on Connections: a folder of this installation, of a kind that is picked there. */
export const installed = (kind: string, name: string) =>
  PICKABLE.includes(kind) && NAME.test(name) && !!entryOf(path.join(ROOT, "connectors", kind, name));

/** The file the server serves at /connectors/<kind>/<name>/connect-window.js: the window of the connector in use of that
    kind or of one an administrator may pick, or null (another name, another path, a kind that is not one of the ten). */
export function connectWindowFile(connectors: LoadedMap | null | undefined, urlPath: string) {
  const m = /^\/connectors\/([a-z-]+)\/([a-z0-9][a-z0-9_-]*)\/connect-window\.js$/.exec(String(urlPath));
  if (!m || !KINDS.includes(m[1])) return null;
  const c = connectors?.[m[1]];
  const inUse = c?.name === m[2];
  if (!inUse && !installed(m[1], m[2])) return null;
  const file = path.join(c && inUse ? c.dir : connectorDir(m[1], m[2]), "connect-window.js");
  return existsSync(file) ? file : null;
}

/** The connector of each kind, as its contract types it. */
export type ConnectorTypes = {
  crm: CrmConnector;
  "people-search": PeopleSearchConnector;
  messaging: MessagingConnector;
  "file-reading": FileReadingConnector;
  "typing-suggestions": TypingSuggestionsConnector;
  "company-logos": CompanyLogosConnector;
  "sign-in": SignInConnector;
  "scheduled-jobs": ScheduledJobsConnector;
  "ai-steps": AiStepsConnector;
  email: EmailConnector;
};
export type LoadedOf<K extends keyof ConnectorTypes> = {
  kind: string;
  name: string;
  dir: string;
  label: string;
  connector: ConnectorTypes[K];
  /** why it may not answer now (gate.ts), or null; undefined when it was loaded with no settings or no database */
  refused?: () => Promise<ConnectorError | null>;
};
/** A connector loaded, of any kind. */
export type Loaded = LoadedOf<keyof ConnectorTypes>;
/** Every kind with its connector. */
export type LoadedMap = { [K in keyof ConnectorTypes]: LoadedOf<K> } & { [kind: string]: Loaded };
let loaded: Promise<LoadedMap> | null = null;
let loadedWith: Deps | null = null;
/** The connectors of the settings of this process, loaded once. */
export async function currentConnectors(settings: Settings, deps: Deps = {}) {
  if (!loaded) {
    loadedWith = { ...deps, settings };
    loaded = loadConnectors(settings, deps).catch(e => {
      loaded = null;
      throw e;
    });
  }
  return loaded;
}
/**
 * A connector loaded beside the ones in use: { loaded, label } or, when it does not load, { problem } in one line. It
 * gets what the connectors of this process got (the invitation check, the environment), with the deps given on top.
 */
export async function tryConnector(
  kind: string,
  name: string,
  deps: Deps = {}
): Promise<{ loaded?: Loaded; label?: string; problem?: string }> {
  try {
    const c = await loadConnector(kind, name, { ...(loadedWith || {}), ...deps });
    return { loaded: c, label: c.label };
  } catch (e) {
    return { problem: messageOf(e).split("\n")[0] };
  }
}
/** Puts a loaded connector in the place of its kind, for every caller of this process from its next call on. */
export async function useConnector(c: Loaded) {
  const map = loaded ? await loaded : null;
  if (map) map[c.kind] = c;
}
/** The connector in use of a kind when it is the one named (it holds the key typed on Connections), else null. */
export async function inUse(kind: string, name: string) {
  const c = loaded ? (await loaded)[kind] : null;
  return c?.name === name ? c : null;
}
/** Tests only. */
export const forgetConnectors = () => {
  loaded = null;
  loadedWith = null;
};

/**
 * A key typed on Connections and accepted by the connector's Test: the connector of that kind is made again with it, and put in
 * place in the map given (or the map of this process), so every function sees the key from the next call on. A connector that
 * does not load again stays as it was (one line in the log, never the key).
 */
export async function reloadConnector(
  kind: string,
  name: string,
  { key, connectors = null }: { key?: string | null; connectors?: LoadedMap | null } = {}
) {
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
