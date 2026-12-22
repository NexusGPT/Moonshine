/*

   One row of the app's key-value table app_state, key STORE_KEY ("@server/provider-keys"). The screens cannot read or write it: the state
   route refuses the scope "server" on every read and write (routes/v3/state.mjs scopeOf), its normal list leaves out every "@" row, and a
   normal key cannot start with "@" (state.mjs KEY). Value:
     { renidly: Entry, pdl: Entry, unipile: Entry, people: { provider: "renidly" | "pdl", by, at } }   (each part optional)
     Entry = { box: { n, t, c } (base64: nonce, tag, cipher text), last4, by, at }
   The key is sealed with AES-256-GCM under the setting APP_KEYS_SECRET (32 bytes in base64), a fresh NONCE_BYTES nonce for each write,
   the provider's name as additional data (a box cannot be moved to another provider); on reading the nonce is 12 bytes and the tag TAG_BYTES.

   Reading (V2): providerKey(name, fallback) gives the stored key when one exists, else fallback() (today's setting or key file, unchanged);
   peopleDefault() gives the stored default of the people search, else APP_PEOPLE_VENDOR, else renidly. The row is read again after
   KEEP_MS (V5: a key typed on another server works here within that time); only the sealed row is kept in memory, never an opened key.
   A key that cannot be opened (another server's APP_KEYS_SECRET) is a fault { error }: no call is made with it, no setting replaces it.
   A key is never logged and never put in an error text. */

/** @import { Database, Rows } from "../../db/database.mjs" */
/** A sealed key: nonce, tag and cipher text in base64. @typedef {{ n: string, t: string, c: string }} Box */
/** One part of the row: a provider's typed key (box, last4), or the people default (provider). @typedef {{ box?: Box, last4?: string, by?: string | null, at?: string, provider?: string }} Part */
/** The stored row, by part name. @typedef {{ [part: string]: Part | undefined }} Row */
import { faultOf } from "../../db/database.mjs";
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { createDatabase } from "../../db/index.mjs";

export const STORE_KEY = "@server/provider-keys";
export const SECRET_VAR = "APP_KEYS_SECRET";
export const VENDOR_VAR = "APP_PEOPLE_VENDOR";
/** docs/CONSTANTS.md: the longest time a stored row is kept in memory before it is read again. */
export const KEEP_MS = 30_000;
/** docs/CONSTANTS.md: the size of a fresh AES-256-GCM nonce, and of the master secret. */
export const NONCE_BYTES = 12;
export const SECRET_BYTES = 32;
export const TAG_BYTES = 16;
export const KEYED = Object.freeze(["renidly", "pdl", "unipile"]);
export const PEOPLE = Object.freeze(["renidly", "pdl"]);
const LOG = "[app:provider-keys]";

/** The master secret: { secret: Buffer } | { error } | { none: true } (unset). Never logged.
    @param {{ [name: string]: string | undefined }} [env]
    @returns {{ none: true, error: string, secret?: undefined } | { error: string, none?: undefined, secret?: undefined } | { secret: Buffer, error?: undefined, none?: undefined }} */
export function masterSecret(env = process.env) {
  const raw = typeof env[SECRET_VAR] === "string" ? env[SECRET_VAR].trim() : "";
  if (!raw)
    return { none: true, error: `the keys cannot be kept on this server: the setting ${SECRET_VAR} is not set` };
  const b = /^[A-Za-z0-9+/]+={0,2}$/.test(raw) ? Buffer.from(raw, "base64") : null;
  if (!b || b.length !== SECRET_BYTES)
    return {
      error: `the keys cannot be kept on this server: the setting ${SECRET_VAR} is not ${SECRET_BYTES} bytes written in base64`
    };
  return { secret: b };
}

/** @param {Buffer} secret @param {string} provider @param {unknown} key */
export function seal(secret, provider, key) {
  const n = randomBytes(NONCE_BYTES),
    c = createCipheriv("aes-256-gcm", secret, n);
  c.setAAD(Buffer.from(provider));
  const body = Buffer.concat([c.update(String(key), "utf8"), c.final()]);
  return { n: n.toString("base64"), t: c.getAuthTag().toString("base64"), c: body.toString("base64") };
}
/** The opened key, or null when the box does not open with this secret. */
/** @param {Buffer} secret @param {string} provider @param {Box} box */
export function open(secret, provider, box) {
  try {
    const n = Buffer.from(String(box.n), "base64"),
      t = Buffer.from(String(box.t), "base64");
    if (n.length !== NONCE_BYTES || t.length !== TAG_BYTES) return null;
    const d = createDecipheriv("aes-256-gcm", secret, n, { authTagLength: TAG_BYTES });
    d.setAAD(Buffer.from(provider));
    d.setAuthTag(t);
    return Buffer.concat([d.update(Buffer.from(box.c, "base64")), d.final()]).toString("utf8");
  } catch {
    return null;
  }
}

/* ---- the database: the one the server's routes give; a caller with no database at hand (a job, the renidly page) uses the last one given
   (one per server); before any request gave one, the store opens its own on DATABASE_URL (only when APP_KEYS_SECRET is set). */
/** @type {Database | null} */
let lastDb = null;
/** @type {Database | null} */
let ownDb = null;
const useDb = (/** @type {Database | null | undefined} */ db) => {
  if (db && typeof db.query === "function") {
    lastDb = db;
    return db;
  }
  if (lastDb) return lastDb;
  if (!ownDb && process.env.DATABASE_URL) ownDb = createDatabase({ connectionString: process.env.DATABASE_URL });
  return ownDb;
};
/** @param {Database | null | undefined} db @returns {db is Database} */
const usable = db => !!db && typeof db.query === "function" && db.configured !== false;
/* the sealed row, per database object: { at, value } */
/** @type {WeakMap<Database, { at: number, value: Row }>} */
const kept = new WeakMap();
const now = () => Date.now();

/** Forget the kept row (tests; a write on this server does it itself). */
export function forget(/** @type {Database} */ db) {
  if (db) kept.delete(db);
  else lastDb = null;
}

/** The stored row ({} when none), read again after KEEP_MS. Throws on a database fault (the caller decides). */
export async function readRow(/** @type {Database} */ db, { fresh = false } = {}) {
  const k = kept.get(db);
  if (!fresh && k && now() - k.at < KEEP_MS) return k.value;
  /** @type {Rows<{ value: Row | null }>} */
  const answer = await db.query("select value from app_state where key = $1", [STORE_KEY]);
  const { rows } = answer;
  const value = rows[0] && rows[0].value && typeof rows[0].value === "object" ? rows[0].value : {};
  kept.set(db, { at: now(), value });
  return value;
}

/** Writes some top-level parts of the row (null deletes a part), in one statement; another part written at the same time is kept. */
/** @param {Database} db @param {{ [part: string]: Part | null }} parts @param {string | null | undefined} by */
export async function writeParts(db, parts, by) {
  /** @type {Row} */
  const set = {};
  /** @type {string[]} */
  const drop = [];
  for (const [k, v] of Object.entries(parts)) v === null ? drop.push(k) : (set[k] = v);
  await db.query(
    `insert into app_state (key, value, updated_by) values ($1, $2::jsonb, $4)
     on conflict (key) do update set value = (app_state.value || excluded.value) - $3::text[], updated_at = now(), updated_by = excluded.updated_by`,
    [STORE_KEY, JSON.stringify(set), drop, by == null ? null : String(by)]
  );
  kept.delete(db);
}

/** What the store holds for one provider, without the key: { typed: false } | { typed: true, last4, by, at }. */
/** @param {Row | null | undefined} row @param {string} provider */
export function entryOf(row, provider) {
  const e = row && row[provider];
  if (!e || typeof e !== "object" || !e.box) return { typed: false };
  return { typed: true, last4: e.last4 ?? null, by: e.by ?? null, at: e.at ?? null };
}

/**
 * V2: a provider's key for the server's own callers.
 *   from "typed": the key typed on the Connections page; "setting": fallback() gave it; "none": neither (key "").
 * @param {string} provider @param {() => string | Promise<string>} [fallback] @param {Database | null} [db]
 * @returns {Promise<{ key: string, from: string, error?: undefined } | { key?: undefined, from: string, error: string }>}
 */
export async function providerKey(provider, fallback = async () => "", db) {
  const base = async () => {
    const key = String((await fallback()) || "").trim();
    return { key, from: key ? "setting" : "none" };
  };
  const m = masterSecret();
  if (!m.secret) return base();
  db = useDb(db);
  if (!usable(db)) return base();
  let row;
  try {
    row = await readRow(db);
  } catch (err) {
    console.error(
      `${LOG} the stored keys could not be read (${faultOf(err).code ?? "fault"}): the server's settings are used`
    );
    return base();
  }
  const e = row[provider];
  if (!e || !e.box) return base();
  const key = open(m.secret, provider, e.box);
  if (key === null) {
    console.error(`${LOG} the stored key of ${provider} does not open with this server's ${SECRET_VAR}`);
    return {
      from: "typed",
      error: `the key of ${provider} typed on the Connections page cannot be opened on this server: its setting ${SECRET_VAR} is not the one the key was kept with. Nothing was sent.`
    };
  }
  return { key, from: "typed" };
}

/** The setting's provider of the people search (today's rule): "renidly" when absent or empty, "pdl", or null for any other value. */
/** @param {{ [name: string]: string | undefined }} [env] */
export function settingPeople(env = process.env) {
  const v = String(env[VENDOR_VAR] ?? "")
    .trim()
    .toLowerCase();
  if (!v || v === "renidly") return "renidly";
  return v === "pdl" ? "pdl" : null;
}

/** V2: the default provider of the people search: the stored default, else APP_PEOPLE_VENDOR, else renidly (null: a setting of another value). */
export async function peopleDefault(/** @type {Database | null} */ db, { asAbsent = false } = {}) {
  const setting = () => (asAbsent ? "renidly" : settingPeople());
  const m = masterSecret();
  if (!m.secret) {
    if (db && typeof db.query === "function") lastDb = db;
    return setting();
  }
  db = useDb(db);
  if (!usable(db)) return setting();
  let row;
  try {
    row = await readRow(db);
  } catch (err) {
    console.error(`${LOG} the stored default could not be read (${faultOf(err).code ?? "fault"}): the setting is used`);
    return setting();
  }
  const p = row.people,
    chosen = p && PEOPLE.some(x => x === p.provider) ? p.provider : setting();
  /* When neither has a usable key the choice stays, and the search answers the fault of its key (the list says the same). */
  if (chosen && unreadable(m.secret, row, chosen)) {
    const other = PEOPLE.find(x => x !== chosen);
    if (await usableKey(m.secret, row, other)) return other;
  }
  return chosen;
}
/** @type {{ [provider: string]: (() => string | Promise<string>) | undefined }} */
const SETTING_KEYS = {};
export function registerSettingKey(/** @type {string} */ provider, /** @type {() => string | Promise<string>} */ fn) {
  if (typeof fn === "function") SETTING_KEYS[provider] = fn;
}
/** True when a search with this provider would have a key here: its typed key opens, or it has no typed key and its setting gives one.
    @param {Buffer | null | undefined} secret @param {Row | null | undefined} row @param {string} [provider] */
export async function usableKey(secret, row, provider) {
  const part = row && provider ? row[provider] : undefined;
  const box = part?.box;
  if (box && provider) return !!(secret && open(secret, provider, box) !== null);
  try {
    return !!String((await ((provider && SETTING_KEYS[provider]) || (async () => ""))()) || "").trim();
  } catch {
    return false;
  }
}
export const BAD_VENDOR = `the setting ${VENDOR_VAR} is not a provider (it must be renidly, pdl or empty): the default is shown as with no setting, and a search answers a fault until the setting is fixed or a default is chosen here`;
export async function listDefault(/** @type {Database | null} */ db) {
  const people = await peopleDefault(db);
  if (people) return { people, note: null };
  return { people: await peopleDefault(db, { asAbsent: true }), note: BAD_VENDOR };
}
/** True when the row holds a typed key of the provider that does not open with this secret. */
/** @param {Buffer | null | undefined} secret @param {Row | null | undefined} row @param {string} provider */
export function unreadable(secret, row, provider) {
  const box = row?.[provider]?.box;
  return !!(secret && box && open(secret, provider, box) === null);
}
/** The stored default part ({ provider, by, at }) or null, without the setting. */
export async function storedDefault(/** @type {Database} */ db) {
  if (masterSecret().error || !usable(db)) return null;
  const p = (await readRow(db)).people;
  return p && PEOPLE.some(x => x === p.provider) ? p : null;
}

/** Keeps a key (after its test). { ok } | { error }. */
export async function keepKey(
  /** @type {Database} */ db,
  /** @type {string} */ provider,
  /** @type {string} */ key,
  /** @type {string} */ by
) {
  const m = masterSecret();
  if (!m.secret) return { error: m.error };
  const k = String(key);
  await writeParts(
    db,
    {
      [provider]: { box: seal(m.secret, provider, k), last4: k.slice(-4), by: by ?? null, at: new Date().toISOString() }
    },
    by
  );
  return { ok: true };
}
export async function dropKey(/** @type {Database} */ db, /** @type {string} */ provider, /** @type {string} */ by) {
  await writeParts(db, { [provider]: null }, by);
}
/** @param {Database} db @param {string | undefined} provider @param {string} by */
export async function keepDefault(db, provider, by) {
  await writeParts(db, { people: { provider, by: by ?? null, at: new Date().toISOString() } }, by);
}
