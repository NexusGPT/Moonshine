/* The keys of the connectors of the settings, their cards, and the calls of their Connect windows.

   One row of app_state, key KEYS_DOC ("@server/connector-keys"); the screens cannot read it (the state route refuses the scope
   "server"). Value: { "<kind>/<name>": Entry }, Entry = { box?: { n, t, c }, last4?, by?, at?, test?: { state, reason?, at } }.
   The key is sealed with AES-256-GCM under the keys secret APP_KEYS_SECRET (adapters/providers/store.mjs seal/open), with
   "<kind>/<name>" as additional data: a box cannot be moved to another connector. A key is never logged, never answered.

   Key precedence (docs/CONTRACT.md "Key precedence", server/connectors/keys.mjs keyFor): the key typed in the Connect window wins
   over the environment's copy ENV_PREFIX<KIND>_<NAME> (upper case, every other sign "_"); the card names the source: "typed",
   "environment" or null.

   The state of a card in words: "connected", "waits for its key" (a connector whose window has a key box and that has no key),
   "failed" with the reason of its last test, or "switched off" (a connector that declares off: true does nothing, so it
   is never "connected"). A GET makes no call to a connector: the state comes from the last test.
   noAccount: true on a card whose connector declares it (the sample people search, the dry run): it reaches no outside
   account, so a person has none of their own to connect on the page. */

/** @import { Database, Rows } from "../../db/database.mjs" */
/** @import { ErrorCode } from "../../router.mjs" */
/** What is kept of one connector's key and its last test (the row's value, one entry per "<kind>/<name>").
    @typedef {{ box?: { n: string, t: string, c: string }, last4?: string | null, by?: string | null, at?: string,
      test?: { state: string, reason?: string, at?: string } }} Entry
    @typedef {{ [id: string]: Entry }} Doc
    A loaded connector as the window and the cards use it (registry.mjs loadConnector's answer).
    @typedef {{ connect?: { needsKey?: boolean | (() => Promise<boolean>), test?: (input: { key?: string }) => Promise<{ state?: string, reason?: string } | null | undefined> } & { [fn: string]: unknown }, noAccount?: boolean, off?: boolean }} ConnectorObject
    @typedef {{ kind: string, name: string, dir: string, label: string, connector: ConnectorObject }} Connector
    @typedef {{ [kind: string]: Connector | undefined }} Connectors */
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { KINDS, KIND_WORDS } from "../../../connectors/kinds.mjs";
import { keyFor, last4 } from "../../../connectors/keys.mjs";
import { ERROR_CODES, codeOf } from "../../../connectors/errors.mjs";
import { masterSecret, seal, open } from "../../adapters/providers/store.mjs";

/** The words of the error codes, looked up by a code of unknown value. @type {{ [code: string]: string | undefined }} */
const WORDS = ERROR_CODES;
export const KEYS_DOC = "@server/connector-keys";
export const ENV_PREFIX = "MOONSHINE_KEY_";
export const STATE_WORDS = Object.freeze({
  connected: "connected",
  waits: "waits for its key",
  failed: "failed",
  off: "switched off"
});
/** Longest key accepted (a pasted page is refused). */
export const KEY_MAX = 512;
/** A window calls a path of its own connector: the kit's own rule (public/app/_kit/connect-kit.js). */
export const FN = /^[a-z0-9-]{1,40}$/;

export class ConnectionRefusal extends Error {
  /** @param {ErrorCode} code @param {string} message @param {string | null} [field]| null} [field] */
  constructor(code, message, field = null) {
    super(message);
    this.code = code;
    this.field = field;
  }
}

const idOf = (/** @type {string} */ kind, /** @type {string} */ name) => `${kind}/${name}`;
/** The name of the environment's copy of a connector's key. */
export const envName = (/** @type {string} */ kind, /** @type {string} */ name) =>
  ENV_PREFIX + `${kind}_${name}`.toUpperCase().replace(/[^A-Z0-9]/g, "_");

/** @param {Database} db @returns {Promise<Doc>} */
export async function readDoc(db) {
  /** @type {Rows<{ value: Doc | null }>} */
  const { rows } = await db.query("select value from app_state where key = $1", [KEYS_DOC]);
  return rows[0] && rows[0].value && typeof rows[0].value === "object" ? rows[0].value : {};
}
/** @param {Database} db @param {string} id @param {Entry} entry @param {string | null | undefined} by */
async function writeEntry(db, id, entry, by) {
  await db.query(
    `insert into app_state (key, value, updated_by) values ($1, $2::jsonb, $4)
     on conflict (key) do update set value = (app_state.value || excluded.value) - $3::text[], updated_at = now(), updated_by = excluded.updated_by`,
    [KEYS_DOC, JSON.stringify({ [id]: entry }), [], by == null ? null : String(by)]
  );
}

/** Does the connector wait for a key: it says so (connect.needsKey: true or false, or a function that answers it with no outside
    call, for a connector that also reads a key of its own), else its window draws a key box. A function that throws: it waits. */
/** @param {Connector} c */
export async function needsKey(c) {
  const said = c.connector && c.connector.connect && c.connector.connect.needsKey;
  if (typeof said === "function") {
    try {
      return (await said.call(c.connector.connect)) !== false;
    } catch {
      return true;
    }
  }
  if (typeof said === "boolean") return said;
  const file = path.join(c.dir, "connect-window.js");
  return existsSync(file) && /\.keyBox\(/.test(readFileSync(file, "utf8"));
}

/** The typed key of a connector: { key } | { key: null } | { error } (the box does not open with this server's secret). */
/** @param {Entry | undefined} entry @param {string} id @param {NodeJS.Dict<string>} env */
function typedOf(entry, id, env) {
  if (!entry || !entry.box) return { key: null };
  const m = masterSecret(env);
  if (!m.secret) return { error: m.error };
  const k = open(m.secret, id, entry.box);
  return k === null
    ? {
        error:
          "the key typed here cannot be read on this server: its setting APP_KEYS_SECRET is not the one the key was kept with"
      }
    : { key: k };
}

/** The key the server uses for a connector now: { key, source: "typed" | "environment" | null } or { error }. */
/** @param {Database | null} db @param {string} kind @param {string} name @param {{ env?: NodeJS.Dict<string>, doc?: Doc }} [options] */
export async function connectorKey(db, kind, name, { env = process.env, doc } = {}) {
  const id = idOf(kind, name);
  const d = doc ?? (db ? await readDoc(db) : {});
  const t = typedOf(d[id], id, env);
  if (t.error) return { key: null, source: null, error: t.error };
  const k = keyFor({ typed: t.key, env: env[envName(kind, name)] });
  return { key: k.key, source: k.source === "connections" ? "typed" : k.source };
}

/** The key typed on Connections for a connector, opened, or null (none typed, no database yet, no keys secret, a box that does
    not open). For the registry, which hands it to the connector's create() at start and after a new key is typed. Never logged. */
/** @param {Database | null} db @param {string} kind @param {string} name @param {{ env?: NodeJS.Dict<string> }} [options] */
export async function typedKeyOf(db, kind, name, { env = process.env } = {}) {
  if (!db) return null;
  try {
    /* the first start reads the keys before the database steps made the table: asked for first, so no failed query is logged */
    const there = await db.query("select to_regclass('app_state') as t");
    if (there && there.rows && there.rows[0] && there.rows[0].t === null) return null;
    const doc = await readDoc(db);
    const t = typedOf(doc[idOf(kind, name)], idOf(kind, name), env);
    return t.key || null;
  } catch {
    return null;
  } /* a database that does not answer: no typed key */
}

/** One card of a loaded connector (registry.mjs loadConnector's answer), never a key. */
/** @param {Connector} c @param {Doc} doc @param {{ env?: NodeJS.Dict<string>, can?: string[] }} [options] */
export async function cardOf(c, doc, { env = process.env, can = [] } = {}) {
  const id = idOf(c.kind, c.name),
    e = doc[id] || {};
  const k = await connectorKey(null, c.kind, c.name, { env, doc });
  const base = {
    kind: c.kind,
    kindWords: KIND_WORDS[c.kind],
    name: c.name,
    label: c.label,
    source: k.source,
    last4: k.source === "typed" ? (e.last4 ?? null) : null,
    typedBy: k.source === "typed" ? (e.by ?? null) : null,
    typedAt: k.source === "typed" ? (e.at ?? null) : null,
    noAccount: c.connector?.noAccount === true
  };
  /* nothing to test and no key to type: the connector does nothing */
  if (c.connector?.off === true) return { ...base, state: STATE_WORDS.off, can: [] };
  if (k.error) return { ...base, state: STATE_WORDS.failed, reason: k.error, can };
  const test = e.test && typeof e.test === "object" ? e.test : null;
  if (test && test.state === "failed")
    return {
      ...base,
      state: STATE_WORDS.failed,
      reason: test.reason || "the last test failed",
      testedAt: test.at ?? null,
      can
    };
  if (!k.key && (await needsKey(c))) return { ...base, state: STATE_WORDS.waits, can };
  return { ...base, state: STATE_WORDS.connected, ...(test ? { testedAt: test.at ?? null } : {}), can };
}

/** The cards of the nine connectors of the settings, in the order of KINDS. */
/** @param {{ db: Database | null, connectors: Connectors, env?: NodeJS.Dict<string>, can?: string[] }} args */
export async function readCards({ db, connectors, env = process.env, can = [] }) {
  const doc = db ? await readDoc(db) : {};
  /** @type {Awaited<ReturnType<typeof cardOf>>[]} */
  const out = [];
  for (const kind of KINDS) if (connectors[kind]) out.push(await cardOf(connectors[kind], doc, { env, can }));
  return out;
}

/** The loaded connector a window may call: the one of the settings for that kind, named so; else a refusal (forbidden). */
/** @param {Connectors} connectors @param {string} kind @param {string} name @param {string} fn @param {string | null | undefined} from */
export function windowTarget(connectors, kind, name, fn, from) {
  const c = KINDS.includes(kind) ? connectors[kind] : null;
  if (!c || c.name !== name)
    throw new ConnectionRefusal(
      "forbidden",
      `a Connect window may call only the connector the settings chose for its kind: ${kind}/${name} is not one`,
      "name"
    );
  if (from != null && from !== idOf(kind, name))
    throw new ConnectionRefusal("forbidden", "a Connect window may call only its own connector", "name");
  const connect = c.connector.connect || {};
  if (!FN.test(fn) || !Object.prototype.hasOwnProperty.call(connect, fn) || typeof connect[fn] !== "function")
    throw new ConnectionRefusal("forbidden", `${fn} is not a connect function of this connector`, "path");
  return c;
}

/**
 * A call of a Connect window, forwarded to connect[fn] of its own connector.
 * test with a typed key: the connector judges it; a key it accepts is kept sealed (source "typed"), a refused key is not kept.
 * test without a key: the key the server uses now (typed, else the environment's copy).
 * The test's state is kept so the card says it. -> the connector's answer, with { source, last4 } for a test; never a key.
 */
/** @param {{ db: Database, connectors: import("../../../connectors/registry.mjs").LoadedMap, kind: string, name: string, fn: string, body: unknown, by?: string | null, from?: string | null, env?: NodeJS.Dict<string>, now?: () => Date }} args */
export async function windowCall({
  db,
  connectors,
  kind,
  name,
  fn,
  body,
  by,
  from,
  env = process.env,
  now = () => new Date()
}) {
  const c = windowTarget(connectors, kind, name, fn, from);
  const id = idOf(kind, name);
  /** @type {NonNullable<ConnectorObject["connect"]>} */
  const connect = c.connector.connect || {};
  /** @type {{ [name: string]: unknown }} */
  const b = body && typeof body === "object" && !Array.isArray(body) ? Object.fromEntries(Object.entries(body)) : {};
  if (fn !== "test") {
    const { key: _drop, ...rest } = b;
    const k = await connectorKey(db, kind, name, { env });
    const call = connect[fn];
    if (typeof call !== "function")
      throw new ConnectionRefusal("forbidden", `${fn} is not a connect function of this connector`, "path");
    return call.call(connect, { ...rest, ...(k.key ? { key: k.key } : {}) });
  }
  const typed = typeof b.key === "string" ? b.key.trim() : "";
  if (typed && (typed.length > KEY_MAX || /\s/.test(typed)))
    throw new ConnectionRefusal("invalid", `a key is one word of at most ${KEY_MAX} characters`, "key");
  let secret = null;
  if (typed) {
    const m = masterSecret(env);
    if (!m.secret) throw new ConnectionRefusal("unavailable", m.error);
    secret = m.secret;
  }
  const doc = await readDoc(db);
  /** @type {Awaited<ReturnType<typeof connectorKey>>} */
  const k = typed ? { key: typed, source: "typed" } : await connectorKey(db, kind, name, { env, doc });
  if (k.error) throw new ConnectionRefusal("unavailable", k.error);
  let r;
  try {
    if (!connect.test) throw new TypeError("test is not a function");
    r = (await connect.test({ ...(k.key ? { key: k.key } : {}) })) || {};
  } catch (e) {
    const code = codeOf(e);
    r = {
      state: "failed",
      reason: (typeof code === "string" ? WORDS[code] : undefined) ?? "the test of the connector did not end"
    };
  }
  const state = r.state === "connected" ? "connected" : "failed";
  const reason = state === "failed" ? String(r.reason || "the connector did not accept the key") : null;
  const at = now().toISOString();
  const entry = { ...(doc[id] || {}), test: { state, ...(reason ? { reason } : {}), at } };
  if (typed && secret && state === "connected")
    Object.assign(entry, { box: seal(secret, id, typed), last4: last4(typed), by, at });
  await writeEntry(db, id, entry, by);
  /* the accepted key reaches every function of the connector now, with no restart: the registry makes it again with that key
     (a dynamic import: the registry reads typedKeyOf above at start) */
  if (typed && state === "connected") {
    const { reloadConnector } = await import("../../../connectors/registry.mjs");
    await reloadConnector(kind, name, { key: typed, connectors });
  }
  const kept = typed
    ? state === "connected"
      ? { source: "typed", last4: last4(typed) }
      : await shownKey(db, kind, name, env)
    : { source: k.source, last4: k.source === "typed" ? (doc[id]?.last4 ?? null) : null };
  return { state, ...(reason ? { reason } : {}), ...kept };
}
/** @param {Database} db @param {string} kind @param {string} name @param {NodeJS.Dict<string>} env */
async function shownKey(db, kind, name, env) {
  const doc = await readDoc(db),
    k = await connectorKey(db, kind, name, { env, doc });
  return { source: k.source, last4: k.source === "typed" ? (doc[idOf(kind, name)]?.last4 ?? null) : null };
}
