/* really important").

   Kept in the app's existing key-value table app_state (routes/v3/state.mjs), one row per client; no table and no column is added:
     key    "client-logo.<crm_company.crm_id>"
     value  { t: "png" | "jpg" | "gif" | "webp" | "ico", b: <base64 of the bytes>, w: <width in pixels>, via: "page" | "site" | "renidly", at: "YYYY-MM-DD" }
   Written ONLY by the loader (scripts/load-client-logos.mjs, through saveClientLogo); the state route refuses to read or write such a key and
   its answers (and the boot's) never carry one. `at` is the stamp the screen puts in the picture's address, so a new picture gets a new
   address; saving the SAME picture again (same t, b, w, via) keeps the row as it is, with its first `at`, so an address stays valid.

   Read by two routes of routes/v3/crm-copy.mjs, each ONE statement:
     GET /api/v3/copy/logo?client=company:<n>   the picture, cache-control CACHE (the `at` in the screen's address makes it new)
     GET /api/v3/copy/logos/kept                { mode, available, kept: [["company:<n>", at, name], ...] }
   A client's name goes only in the kept answer. A log line holds a route, a code and numbers: never a name, an id or bytes.
   This file reaches no network: its only import is the statement counter of the database layer. */

/** @import { Ctx } from "../router.mjs" */
/** @import { Database, Queryable, Rows } from "../db/database.mjs" */
import { statementCount } from "../db/sql-log.mjs";

export const PREFIX = "client-logo.";
export const MAX_BYTES = 60000;
export const MIN_WIDTH = 32;
export const CACHE = "private, max-age=2592000, immutable";
/** The kept types and the content type each is answered with. */
/** @type {Readonly<{ [type: string]: string }>} */
export const TYPES = Object.freeze({
  png: "image/png",
  jpg: "image/jpeg",
  gif: "image/gif",
  webp: "image/webp",
  ico: "image/x-icon"
});
/** Every reason saveClientLogo can refuse with. */
export const REASONS = Object.freeze([
  "bad-id",
  "type",
  "via",
  "at",
  "too-big",
  "signature",
  "no-width",
  "too-narrow",
  "no-client"
]);
const ID = /^[0-9]{1,18}$/;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
/** @type {Set<unknown>} */
const VIA = new Set(["page", "site", "renidly"]);
const NO_TABLE = "42P01";
const LOG = "[client-logos]";

/** A line of the log: a route, a code and numbers. */
export function logoLog(
  /** @type {string} */ route,
  /** @type {string} */ code,
  /** @type {{ [name: string]: number }} */ counts = {}
) {
  const extra = Object.entries(counts)
    .filter(([k, v]) => /^[a-zA-Z]+$/.test(k) && typeof v === "number" && Number.isFinite(v))
    .map(([k, v]) => ` ${k}=${Math.round(v)}`)
    .join("");
  console.log(
    `${LOG} ${route === "logo" || route === "kept" ? route : "?"}: ${/^[a-z-]{1,20}$/.test(code) ? code : "ok"}${extra}`
  );
}

const latin = (/** @type {Buffer} */ b, /** @type {number} */ from, /** @type {number} */ to) =>
  b.toString("latin1", from, to);
/** True when the bytes start with the signature of `type`. */
export function hasSignature(/** @type {string} */ type, /** @type {Buffer} */ b) {
  switch (type) {
    case "png":
      return b.length >= 8 && b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
    case "jpg":
      return b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff;
    case "gif":
      return b.length >= 6 && (latin(b, 0, 6) === "GIF87a" || latin(b, 0, 6) === "GIF89a");
    case "webp":
      return b.length >= 12 && latin(b, 0, 4) === "RIFF" && latin(b, 8, 12) === "WEBP";
    case "ico":
      return b.length >= 4 && b[0] === 0 && b[1] === 0 && b[2] === 1 && b[3] === 0;
    default:
      return false;
  }
}

/* The width of a JPEG: the first start-of-frame segment (SOF0 to SOF15, not DHT C4, JPG C8, DAC CC). */
/** @param {Buffer} b */
function jpegWidth(b) {
  let i = 2;
  while (i + 3 < b.length) {
    if (b[i] !== 0xff) return null;
    const m = b[i + 1];
    if (m === 0xff) {
      i++;
      continue;
    } /* fill byte */
    if (m === 0xd8 || m === 0x01 || (m >= 0xd0 && m <= 0xd7)) {
      i += 2;
      continue;
    } /* no length */
    if (m === 0xd9 || m === 0xda) return null; /* the end, or the image data, before any frame */
    const len = b.readUInt16BE(i + 2);
    if (len < 2) return null;
    if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc)
      return i + 9 <= b.length ? b.readUInt16BE(i + 7) : null;
    i += 2 + len;
  }
  return null;
}

/** The width in pixels read from the picture's own header (ico: its widest image; 0 there means 256), or null when the header does not say. */
/** @param {string} type @param {Buffer} b */
export function widthOf(type, b) {
  switch (type) {
    case "png":
      return b.length >= 24 && latin(b, 12, 16) === "IHDR" ? b.readUInt32BE(16) : null;
    case "gif":
      return b.length >= 10 ? b.readUInt16LE(6) : null;
    case "webp": {
      if (b.length < 30) return null;
      const chunk = latin(b, 12, 16);
      if (chunk === "VP8 ")
        return b[23] === 0x9d && b[24] === 0x01 && b[25] === 0x2a ? b.readUInt16LE(26) & 0x3fff : null;
      if (chunk === "VP8L") return b[20] === 0x2f ? 1 + (((b[22] & 0x3f) << 8) | b[21]) : null;
      if (chunk === "VP8X") return 1 + b.readUIntLE(24, 3);
      return null;
    }
    case "jpg":
      return jpegWidth(b);
    case "ico": {
      if (b.length < 6) return null;
      const n = Math.min(b.readUInt16LE(4), Math.floor((b.length - 6) / 16));
      /** @type {number | null} */
      let w = null;
      for (let k = 0; k < n; k++) {
        const x = b[6 + 16 * k] || 256;
        w = w === null ? x : Math.max(w, x);
      }
      return w;
    }
    default:
      return null;
  }
}

/** The checks of a picture before any statement: { reason } or { key, value }. `clientId` is crm_company.crm_id. */
/** @param {unknown} clientId @param {{ type?: unknown, bytes?: unknown, via?: unknown, at?: unknown }} [picture]
    @returns {{ reason: "bad-id" | "type" | "via" | "at" | "too-big" | "signature" | "no-width" | "too-narrow" }
      | { reason?: undefined, key: string, value: { t: string, b: string, w: number, via: unknown, at: string } }} */
export function checkClientLogo(clientId, { type, bytes, via, at } = {}) {
  if (typeof clientId !== "string" || !ID.test(clientId)) return { reason: "bad-id" };
  if (typeof type !== "string" || !Object.hasOwn(TYPES, type)) return { reason: "type" };
  if (!VIA.has(via)) return { reason: "via" };
  if (typeof at !== "string" || !DAY.test(at) || Number.isNaN(Date.parse(at))) return { reason: "at" };
  if (!Buffer.isBuffer(bytes)) return { reason: "signature" };
  if (bytes.length > MAX_BYTES) return { reason: "too-big" };
  if (!hasSignature(type, bytes)) return { reason: "signature" };
  const w = widthOf(type, bytes);
  if (w === null || !Number.isFinite(w) || w <= 0) return { reason: "no-width" };
  if (w < MIN_WIDTH) return { reason: "too-narrow" };
  return { key: PREFIX + clientId, value: { t: type, b: bytes.toString("base64"), w, via, at } };
}

/* ONE statement: the client is checked (held, not removed) and the row written in the same statement. A row whose picture is the same
   (every field but `at`) is left as it is. */
const SAVE_SQL = `with held as (select 1 from crm_company where crm_id = $3 and removed_at is null),
  put as (insert into app_state (key, value, updated_by) select $1, $2::jsonb, 'client-logos' from held
    on conflict (key) do update set value = excluded.value, updated_at = now(), updated_by = excluded.updated_by
    where (app_state.value - 'at') is distinct from (excluded.value - 'at') returning 1)
  select (select count(*) from held)::int as held, (select count(*) from put)::int as written`;
const HELD_SQL = "select exists (select 1 from crm_company where crm_id = $1 and removed_at is null) as held";

/**
 * Keeps one picture for the client `clientId` (crm_company.crm_id): { ok: true, changed } or { ok: false, reason } (reason: REASONS).
 * A refused picture writes nothing. `dry`: every check, the client's one included, and no write (changed is then null).
 */
/** @returns {Promise<{ ok: true, changed: boolean | null } | { ok: false, reason: string }>} */
export async function saveClientLogo(
  /** @type {Queryable} */ db,
  /** @type {unknown} */ clientId,
  /** @type {{ type?: unknown, bytes?: unknown, via?: unknown, at?: unknown }} */ picture,
  { dry = false } = {}
) {
  const c = checkClientLogo(clientId, picture);
  if (c.reason) return { ok: false, reason: c.reason };
  if (dry) {
    /** @type {Rows<{ held: boolean }>} */
    const heldAnswer = await db.query(HELD_SQL, [clientId]);
    const [r] = heldAnswer.rows;
    return r.held ? { ok: true, changed: null } : { ok: false, reason: "no-client" };
  }
  /** @type {Rows<{ held: number, written: number }>} */
  const saveAnswer = await db.query(SAVE_SQL, [c.key, JSON.stringify(c.value), clientId]);
  const [r] = saveAnswer.rows;
  if (!r.held) return { ok: false, reason: "no-client" };
  return { ok: true, changed: r.written > 0 };
}

const noTable = (/** @type {unknown} */ e) =>
  typeof e === "object" &&
  e !== null &&
  (("pgCode" in e && e.pgCode === NO_TABLE) || ("code" in e && e.code === NO_TABLE));

/** `company:<n>` (the id of a client line of the clients list) -> "<n>" (crm_company.crm_id), or null. */
/** @param {unknown} v */
export function parseClientId(v) {
  const m = typeof v === "string" ? /^company:([0-9]{1,18})$/.exec(v) : null;
  return m ? m[1] : null;
}

/** The kept picture of a client: { type, body } or null (none, or no table yet). ONE statement, by the primary key, no join. */
export async function readClientLogo(/** @type {Database} */ db, /** @type {string | null} */ crmId) {
  /** @type {{ t: string, b: string | null } | undefined} */
  let row;
  try {
    /** @type {Rows<{ t: string, b: string | null }>} */
    const answer = await db.query("select value->>'t' as t, value->>'b' as b from app_state where key = $1", [
      PREFIX + crmId
    ]);
    row = answer.rows[0];
  } catch (e) {
    if (noTable(e)) return null;
    throw e;
  }
  if (!row || !Object.hasOwn(TYPES, row.t) || typeof row.b !== "string") return null;
  return { type: TYPES[row.t], body: Buffer.from(row.b, "base64") };
}

/** [["company:<n>", at, name], ...] for every client not removed that has a kept picture; [] while a table does not exist. ONE statement. */
export async function readKeptLogos(/** @type {Database} */ db) {
  try {
    /** @type {Rows<{ id: string, at: string, name: string }>} */
    const answer = await db.query(`select c.crm_id as id, s.value->>'at' as at, c.name from crm_company c
      join app_state s on s.key = '${PREFIX}' || c.crm_id where c.removed_at is null order by length(c.crm_id), c.crm_id`);
    return answer.rows.map(r => [`company:${r.id}`, r.at, r.name]);
  } catch (e) {
    if (noTable(e)) return [];
    throw e;
  }
}

/** Answers the picture: its bytes with their content type and the long cache line. */
export function sendLogo(/** @type {Ctx} */ ctx, /** @type {{ type: string, body: Buffer }} */ pic) {
  ctx.res.writeHead(200, {
    "content-type": pic.type,
    "content-length": String(pic.body.length),
    "cache-control": CACHE,
    "x-content-type-options": "nosniff",
    "content-security-policy": "default-src 'none'",
    "x-app-request-id": ctx.requestId,
    "x-app-sql": String(statementCount())
  });
  ctx.res.end(pic.body);
}
