/* The keys of the connectors of the settings, their cards, and the calls of their Connect windows.

   One row of app_state, key KEYS_DOC ("@server/connector-keys"); the screens cannot read it (the state route refuses the scope
   "server"). Value: { "<kind>/<name>": Entry }, Entry = { box?: { n, t, c }, last4?, by?, at?, test?, group? } (entrySchema
   below); test is what the last test answered (connectTestOutput of connectors/contracts/_shapes.ts) and when.
   The key is sealed with AES-256-GCM under the keys secret APP_KEYS_SECRET (adapters/providers/store.ts seal/open), with
   "<kind>/<name>" as additional data: a box cannot be moved to another connector. A key is never logged, never answered.

   Key precedence (docs/CONTRACT.md "Key precedence", server/connectors/keys.ts keyFor): the key typed in the Connect window wins
   over the environment's copy ENV_PREFIX<KIND>_<NAME> (upper case, every other sign "_"); the card names the source: "typed",
   "environment" or null. A typed key that does not open on this server (its secret is another one) still wins: the service
   refuses until the key is typed again, because the environment's copy may be the key of another account.

   The state of a card in words: "connected"; "not connected" (a CRM nobody tested yet, so nobody knows whether its key works,
   or a sample service on an installation that did not choose the sample agency); "waits for its key" (a connector whose window
   has a key box and that has no key); "failed" with what its last test answered, or because it has a key and still
   waits; "switched off" (a connector that declares off: true does nothing, so it is never "connected"). A GET runs no test and
   makes no outside call: the state comes from the last test.
   noAccount: true on a card whose connector declares it (the sample people search, the dry run): it reaches no outside
   account, so a person has none of their own to connect on the page. */

import { PAID_SWITCH, switchedOn } from "../../../../connectors/_lib/paid-switch.ts";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { z } from "zod";
import {
  type AnyConnector,
  type ConnectTestOutput,
  connectTestFailed,
  connectTestOutput,
  connectTestPassed
} from "../../../connectors/contracts/_shapes.ts";
import { group as groupShape } from "../../../connectors/contracts/crm.ts";
import type { Database, Queryable, Rows } from "../../db/database.ts";
import type { ErrorCode } from "../../router.ts";

/** The facts of a failure, one by one: one that does not hold is dropped and the others stay. */
const FAILED = connectTestFailed.shape;
const factsSchema = z.object({
  code: FAILED.code.catch(undefined),
  missing: FAILED.missing.catch(undefined),
  read: FAILED.read.catch(undefined),
  retryAfter: FAILED.retryAfter.catch(undefined),
  mark: FAILED.mark.catch(undefined)
});
const maybe = z.string().nullish().catch(undefined);
const groupsShape = z.array(groupShape);
/** What is kept of one connector's key and its last test (the row's value, one entry per "<kind>/<name>"). A part that does not
    hold is dropped, but a damaged box stays one that does not open: it must never read as "no key typed". */
const entrySchema = z.object({
  box: z.object({ n: z.string(), t: z.string(), c: z.string() }).catch({ n: "", t: "", c: "" }).optional(),
  last4: maybe,
  by: maybe,
  at: z.string().optional().catch(undefined),
  test: factsSchema
    .extend({
      state: z.enum(["connected", "failed"]),
      reason: z.string().optional(),
      at: z.string().optional(),
      account: z.string().nullable().optional(),
      testAccount: z.boolean().optional(),
      hidden: connectTestPassed.shape.hidden.catch(undefined)
    })
    .optional()
    .catch(undefined),
  /** the only people a CRM's copy reads; absent: everybody. A group's number means nothing in another account than its own */
  group: z
    .object({ id: z.string(), label: z.string(), account: maybe, by: maybe, at: z.string() })
    .optional()
    .catch(undefined),
  /** the administrator who connected it since a key is enough to spend: scheduled runs wait for one */
  paid: z.object({ by: z.string().nullable(), at: z.string() }).optional().catch(undefined)
});
const docSchema = z
  .record(
    z.string(),
    entrySchema.catch(() => ({}))
  )
  .catch(() => ({}));
export type Entry = z.infer<typeof entrySchema>;
export type Doc = { [id: string]: Entry };
export type ConnectorObject = {
  connect?: {
    needsKey?: boolean | (() => Promise<boolean>);
    test?: AnyConnector["connect"]["test"];
  } & { [fn: string]: unknown };
  noAccount?: boolean;
  sample?: boolean;
  logo?: import("../../../connectors/contracts/_shapes.ts").WindowLogo;
  example?: boolean;
  off?: boolean;
  /** the groups of people a CRM can copy instead of everybody */
  groups?: (input: Record<string, never>) => Promise<unknown>;
};
export type Connector = { kind: string; name: string; dir: string; label: string; connector: ConnectorObject };
export type Connectors = { [kind: string]: Connector | undefined };
import { KINDS, KIND_WORDS } from "../../../connectors/kinds.ts";
import { keyFor, last4 } from "../../../connectors/keys.ts";
import { ConnectorError, ERROR_CODES, codeOf } from "../../../connectors/errors.ts";
import { masterSecret, seal, open } from "../../adapters/providers/store.ts";
import { sampleChosen } from "../setup/start.ts";

/** The words of the error codes, looked up by a code of unknown value. */
const WORDS: { [code: string]: string | undefined } = ERROR_CODES;
export const KEYS_DOC = "@server/connector-keys";
export const ENV_PREFIX = "MOONSHINE_KEY_";
export const STATE_WORDS = Object.freeze({
  connected: "connected",
  none: "not connected",
  waits: "waits for its key",
  failed: "failed",
  off: "switched off"
});
/** Another test by a member within this time is answered with the one before it: a test may cost money. */
const MEMBER_REST_MS = 60_000;
/** Longest key accepted (a pasted page is refused). */
export const KEY_MAX = 512;
/** A window calls a path of its own connector: the kit's own rule (public/app/_kit/connect-kit.js). */
export const FN = /^[a-z0-9-]{1,40}$/;

export class ConnectionRefusal extends Error {
  code: ErrorCode;
  field: string | null;
  /** @param field | null} [field] */
  constructor(code: ErrorCode, message: string, field: string | null = null) {
    super(message);
    this.code = code;
    this.field = field;
  }
}

const idOf = (kind: string, name: string) => `${kind}/${name}`;
const groupOf = (e: Entry | undefined) => (e?.group ? { id: e.group.id, label: e.group.label } : null);
/** The group of people the copy of this CRM reads; null for everybody. */
export const groupIn = (doc: Doc, kind: string, name: string) => groupOf(doc[idOf(kind, name)]);
/** The name of the environment's copy of a connector's key. */
export const envName = (kind: string, name: string) =>
  ENV_PREFIX + `${kind}_${name}`.toUpperCase().replace(/[^A-Z0-9]/g, "_");

/** The parts of a test that were said, and only those: nothing is written or answered empty. */
const said = <T extends object>(facts: T): Partial<T> => {
  const out: Partial<T> = { ...facts };
  for (const name in out) if (out[name] === undefined) delete out[name];
  return out;
};
/** What a failed test of a saved key that does not open says beside its reason: the window marks the key to type again. */
const UNREADABLE = { code: "refused", mark: "saved-key" } as const;

export async function readDoc(db: Queryable): Promise<Doc> {
  const { rows }: Rows<{ value: unknown }> = await db.query("select value from app_state where key = $1", [KEYS_DOC]);
  return docSchema.parse(rows[0]?.value);
}
async function writeEntry(db: Queryable, id: string, entry: Entry, by: string | null | undefined) {
  await db.query(
    `insert into app_state (key, value, updated_by) values ($1, $2::jsonb, $4)
     on conflict (key) do update set value = (app_state.value || excluded.value) - $3::text[], updated_at = now(), updated_by = excluded.updated_by`,
    [KEYS_DOC, JSON.stringify({ [id]: entrySchema.parse(entry) }), [], by == null ? null : String(by)]
  );
}

/** Does the connector wait for a key: it says so (connect.needsKey: true or false, or a function that answers it with no outside
    call, for a connector that also reads a key of its own), else its window draws a key box. A function that throws: it waits. */
export async function needsKey(c: Connector) {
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
  return existsSync(file) && /\.(keyBox|fields)\(/.test(readFileSync(file, "utf8"));
}

/** The typed key of a connector: { key } | { key: null } | { error } (the box does not open with this server's secret). */
function typedOf(entry: Entry | undefined, id: string, env: NodeJS.Dict<string>) {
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
export async function connectorKey(
  db: Database | null,
  kind: string,
  name: string,
  { env = process.env, doc }: { env?: NodeJS.Dict<string>; doc?: Doc } = {}
) {
  const id = idOf(kind, name);
  const d = doc ?? (db ? await readDoc(db) : {});
  const t = typedOf(d[id], id, env);
  if (t.error) return { key: null, source: null, error: t.error };
  const k = keyFor({ typed: t.key, env: env[envName(kind, name)] });
  return { key: k.key, source: k.source === "connections" ? "typed" : k.source };
}

/** The key typed on Connections for a connector: opened, none (none typed, no table yet), or not readable: its box does not open on
    this server, or the database does not answer and nobody knows whether there is one. For the registry, which hands it to the connector's create() at start and after a new key is typed. Never logged. */
export async function typedKeyState(
  db: Database | null,
  kind: string,
  name: string,
  { env = process.env }: { env?: NodeJS.Dict<string> } = {}
): Promise<{ key: string; unreadable?: undefined } | { key: null; unreadable?: true }> {
  if (!db) return { key: null };
  try {
    /* the first start reads the keys before the database steps made the table: asked for first, so no failed query is logged */
    const there = await db.query("select to_regclass('app_state') as t");
    if (there && there.rows && there.rows[0] && there.rows[0].t === null) return { key: null };
    const doc = await readDoc(db);
    const t = typedOf(doc[idOf(kind, name)], idOf(kind, name), env);
    if (t.error) return { key: null, unreadable: true };
    return { key: t.key || null };
  } catch {
    return { key: null, unreadable: true };
  }
}
/** The opened key only, for a connector that reads it again at each call: one that does not open never gets that far (gate.ts). */
export const typedKeyOf = async (...asked: Parameters<typeof typedKeyState>) => (await typedKeyState(...asked)).key;

/** May this people search run on a schedule, with nobody there? One that costs money: once an administrator connected it, or
    where the server's old setting already let it spend. */
export const mayRunAlone = (name: string, entry: Entry | undefined, env: NodeJS.Dict<string> = process.env) =>
  !PAID_SWITCH[name] || !!entry?.paid || switchedOn(env, PAID_SWITCH[name]);

/** One card of a loaded connector (registry.ts loadConnector's answer), never a key. sampleChosen: whether this installation
    chose the sample agency (setup/start.ts); not said, it did not. */
export async function cardOf(
  c: Connector,
  doc: Doc,
  {
    env = process.env,
    can = [],
    sampleChosen = false
  }: { env?: NodeJS.Dict<string>; can?: string[]; sampleChosen?: boolean } = {}
) {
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
    noAccount: c.connector?.noAccount === true,
    sample: c.connector?.sample === true,
    logo: c.connector?.logo,
    ...(e.group ? { group: groupOf(e) } : {})
  };
  /* nothing to test and no key to type: the connector does nothing */
  if (c.connector?.off === true) return { ...base, state: STATE_WORDS.off, can: [] };
  if (k.error) return { ...base, state: STATE_WORDS.failed, reason: k.error, ...UNREADABLE, can };
  const test = e.test ?? null;
  if (test?.state === "failed")
    return {
      ...base,
      state: STATE_WORDS.failed,
      reason: test.reason || "the last test failed",
      ...said({ ...factsSchema.parse(test), account: test.account }),
      testedAt: test.at ?? null,
      can
    };
  /* its window draws a key box, and its test passed without one: it works on a setting of the server */
  const works = test?.state === "connected" && c.connector?.connect?.needsKey === undefined;
  if (!k.key && !works && (await needsKey(c))) return { ...base, state: STATE_WORDS.waits, can };
  /* it has a key and still waits, and no failed test says why: it may be the key or a setting, so the key is not blamed */
  if (k.key && typeof c.connector?.connect?.needsKey === "function" && (await needsKey(c)))
    return {
      ...base,
      state: STATE_WORDS.failed,
      reason: "waits for its settings",
      code: "not-connected" as const,
      can
    };
  if (base.sample ? !sampleChosen : c.kind === "crm" && !test)
    return { ...base, sample: false, state: STATE_WORDS.none, can };
  return {
    ...base,
    state: STATE_WORDS.connected,
    ...(test
      ? {
          testedAt: test.at ?? null,
          account: test.account ?? null,
          ...said({ testAccount: test.testAccount, hidden: test.hidden })
        }
      : {}),
    ...(c.kind === "people-search" && !mayRunAlone(c.name, e, env) ? { held: true } : {}),
    can
  };
}

/** The cards of the nine connectors of the settings, in the order of KINDS. */
export async function readCards({
  db,
  connectors,
  env = process.env,
  can = []
}: {
  db: Database | null;
  connectors: Connectors;
  env?: NodeJS.Dict<string>;
  can?: string[];
}) {
  const doc = db ? await readDoc(db) : {};
  const given = { env, can, sampleChosen: db ? await sampleChosen(db) : false };
  const out: Awaited<ReturnType<typeof cardOf>>[] = [];
  for (const kind of KINDS) if (connectors[kind]) out.push(await cardOf(connectors[kind], doc, given));
  return out;
}

/** The two calls the core answers itself, for a CRM that offers groups of people: "groups" lists them, "group" keeps the choice. */
const offersGroups = (c: Connector, fn: string) =>
  c.kind === "crm" && (fn === "groups" || fn === "group") && typeof c.connector.groups === "function";
/** What the window sends to choose: a group by its number, or null for everybody. */
export const groupBodySchema = z.object({ id: z.string().min(1).max(200).nullable() });
/** The groups the CRM offers now, or the failure as a test tells it. */
async function groupsOf(c: Connector) {
  try {
    return { groups: groupsShape.parse(await c.connector.groups?.({})) };
  } catch (e) {
    return { failure: failureOf(e) };
  }
}
/** Keeps the choice beside the key. The name is the CRM's own, never what the window sent. */
async function chooseGroup(db: Database, c: Connector, body: unknown, by: string | null | undefined, now: Date) {
  const asked = groupBodySchema.safeParse(body);
  if (!asked.success) throw new ConnectionRefusal("invalid", "send { id }: the number of a group, or null", "id");
  let label = "";
  if (asked.data.id !== null) {
    const { groups, failure } = await groupsOf(c);
    if (failure) return failure;
    const found = groups.find(g => g.id === asked.data.id);
    if (!found) throw new ConnectionRefusal("not-found", "the CRM has no such group", "id");
    label = found.label;
  }
  const id = idOf(c.kind, c.name);
  return db.transaction(async tx => {
    await tx.query("select pg_advisory_xact_lock(hashtext($1))", [KEYS_DOC]);
    const entry = (await readDoc(tx))[id];
    const group =
      asked.data.id === null
        ? undefined
        : { id: asked.data.id, label, account: entry?.test?.account, by, at: now.toISOString() };
    await writeEntry(tx, id, { ...entry, group }, by);
    return { state: "connected", group: group ? { id: group.id, label } : null };
  });
}

/** The loaded connector a window may call: the one of the settings for that kind, named so; else a refusal (forbidden). */
export function windowTarget(
  connectors: Connectors,
  kind: string,
  name: string,
  fn: string,
  from: string | null | undefined
) {
  const c = KINDS.includes(kind) ? connectors[kind] : null;
  if (!c || c.name !== name)
    throw new ConnectionRefusal(
      "forbidden",
      `a Connect window may call only the connector the settings chose for its kind: ${kind}/${name} is not one`,
      "name"
    );
  if (from != null && from !== idOf(kind, name))
    throw new ConnectionRefusal("forbidden", "a Connect window may call only its own connector", "name");
  if (offersGroups(c, fn)) return c;
  const connect = c.connector.connect || {};
  if (!FN.test(fn) || !Object.prototype.hasOwnProperty.call(connect, fn) || typeof connect[fn] !== "function")
    throw new ConnectionRefusal("forbidden", `${fn} is not a connect function of this connector`, "path");
  return c;
}

const NO_END = "the test of the connector did not end";
/** The connector's test, always as an answer of the contract's shape: a throw keeps its error word and the facts it holds, never
    its sentence; an answer of another shape is dropped whole. */
async function testOf(
  connect: NonNullable<ConnectorObject["connect"]>,
  key: string | null
): Promise<ConnectTestOutput> {
  try {
    if (!connect.test) throw new TypeError("test is not a function");
    const answer = connectTestOutput.safeParse(await connect.test({ ...(key ? { key } : {}) }));
    return answer.success ? answer.data : { state: "failed", reason: NO_END };
  } catch (e) {
    return failureOf(e);
  }
}
/** What a throw of a connector says to its window. */
function failureOf(e: unknown) {
  const word = codeOf(e);
  const reason = (typeof word === "string" ? WORDS[word] : undefined) ?? NO_END;
  return { state: "failed" as const, reason, ...said(factsSchema.catch({}).parse(e)) };
}

/** What a connector that waits says is missing: its own test, asked with no key, so it has nothing to call its service with. Null
    when it cannot say: its test passes on recorded replies, or does not end. */
export async function whyItWaits(c: Connector) {
  const answer = await testOf(c.connector.connect || {}, null);
  if (answer.state !== "failed" || answer.reason === NO_END) return null;
  return { ...answer, code: answer.code ?? ("not-connected" as const) };
}

/**
 * A call of a Connect window, forwarded to connect[fn] of its own connector.
 * test with a typed key: the connector judges it; a key it accepts is kept sealed (source "typed"); a refused key is not kept, and
 * the state on the card stays the one of the key the server uses. Of two keys typed at once, the one typed last stays.
 * test without a key: the key the server uses now (typed, else the environment's copy).
 * A saved key that does not open is a failed test of that key: the server's own key is not tried in its place.
 * What the test answered is kept so the card says it. -> the connector's answer, with { source, last4 } for a test; never a key.
 */
export async function windowCall({
  db,
  connectors,
  kind,
  name,
  fn,
  body,
  by,
  from,
  trial = false,
  admin = false,
  env = process.env,
  now = () => new Date()
}: {
  db: Database;
  connectors: import("../../../connectors/registry.ts").LoadedMap;
  kind: string;
  name: string;
  fn: string;
  body: unknown;
  by?: string | null;
  from?: string | null;
  /** a service that is not in use: a test that fails is told, not kept */
  trial?: boolean;
  /** an administrator asks: the service may then run on a schedule, and a test is always made anew */
  admin?: boolean;
  env?: NodeJS.Dict<string>;
  now?: () => Date;
}) {
  const c = windowTarget(connectors, kind, name, fn, from);
  const id = idOf(kind, name);
  const connect: NonNullable<ConnectorObject["connect"]> = c.connector.connect || {};
  const b: { [name: string]: unknown } =
    body && typeof body === "object" && !Array.isArray(body) ? Object.fromEntries(Object.entries(body)) : {};
  if (fn !== "test") {
    const { key: _drop, ...rest } = b;
    const k = await connectorKey(db, kind, name, { env });
    if (k.error) throw new ConnectionRefusal("refused", k.error);
    if (offersGroups(c, fn)) {
      if (fn === "group") return chooseGroup(db, c, b, by, now());
      const { groups, failure } = await groupsOf(c);
      return failure ?? { state: "connected", groups, group: groupIn(await readDoc(db), kind, name) };
    }
    const call = connect[fn];
    if (typeof call !== "function")
      throw new ConnectionRefusal("forbidden", `${fn} is not a connect function of this connector`, "path");
    try {
      return await call.call(connect, { ...rest, ...(k.key ? { key: k.key } : {}) });
    } catch (e) {
      /* the connector's own words, as its test answers them: they never hold a key */
      if (e instanceof ConnectorError) throw new ConnectionRefusal("refused", e.message);
      throw e;
    }
  }
  const typed = typeof b.key === "string" ? b.key.trim() : "";
  if (typed && (typed.length > KEY_MAX || /\s/.test(typed)))
    throw new ConnectionRefusal("invalid", `a key is one word of at most ${KEY_MAX} characters`, "key");
  const typedAt = now().toISOString();
  let secret = null;
  if (typed) {
    const m = masterSecret(env);
    if (!m.secret) throw new ConnectionRefusal("unavailable", m.error);
    secret = m.secret;
  }
  const doc = await readDoc(db);
  const k: Awaited<ReturnType<typeof connectorKey>> = typed
    ? { key: typed, source: "typed" }
    : await connectorKey(db, kind, name, { env, doc });
  if (k.error) return { state: "failed", reason: k.error, ...UNREADABLE, source: null, last4: null };
  const lately = doc[id]?.test;
  if (!admin && !typed && lately?.at && now().getTime() - Date.parse(lately.at) < MEMBER_REST_MS)
    return { ...lately, source: k.source, last4: k.source === "typed" ? (doc[id]?.last4 ?? null) : null };
  const answer = await testOf(connect, k.key);
  const passed = answer.state === "connected";
  const at = now().toISOString();
  /* one test at a time reads the entry again and writes it: another key accepted while this test ran stays, unless this one
     was typed after it */
  let group: ReturnType<typeof groupOf> = null;
  const replaced = await db.transaction(async tx => {
    await tx.query("select pg_advisory_xact_lock(hashtext($1))", [KEYS_DOC]);
    const before = (await readDoc(tx))[id];
    const changed = before?.box?.n !== doc[id]?.box?.n;
    if (changed && (!typed || (before?.at ?? "") > typedAt)) return true;
    /* a service that is out for a while is still the account this key reached before */
    const waits = answer.state === "failed" && (answer.code === "unavailable" || answer.code === "rate-limited");
    const account = waits ? before?.test?.account : undefined;
    const entry: Entry = { ...before, test: { ...said({ account }), ...answer, at } };
    if (typed && secret && passed) {
      Object.assign(entry, { box: seal(secret, id, typed), last4: last4(typed), by, at: typedAt });
      if ((entry.group?.account ?? null) !== (answer.account ?? null)) delete entry.group;
    }
    group = groupOf(entry);
    if (admin && passed) entry.paid = { by: by ?? null, at };
    if ((!typed && !trial) || passed) await writeEntry(tx, id, entry, by);
    return false;
  });
  /* the accepted key reaches every function of the connector now, with no restart: the registry makes it again with that key
     (a dynamic import: the registry reads typedKeyState above at start) */
  if (typed && passed && !replaced) {
    const { reloadConnector } = await import("../../../connectors/registry.ts");
    await reloadConnector(kind, name, { key: typed, connectors });
  }
  const kept = typed
    ? passed && !replaced
      ? { source: "typed", last4: last4(typed) }
      : await shownKey(db, kind, name, env)
    : { source: k.source, last4: k.source === "typed" ? (doc[id]?.last4 ?? null) : null };
  return { ...answer, ...kept, ...(passed && group ? { group } : {}) };
}
async function shownKey(db: Database, kind: string, name: string, env: NodeJS.Dict<string>) {
  const doc = await readDoc(db),
    k = await connectorKey(db, kind, name, { env, doc });
  return { source: k.source, last4: k.source === "typed" ? (doc[idOf(kind, name)]?.last4 ?? null) : null };
}
