/*

   Kept in the app's key-value table app_state (routes/v3/state.mjs), beside the person files; no table and no column is added:
     "@server/person-photo.<kind>:<crmId>"     { type: "jpeg" | "png", size, sha, at, from }   (sha: sha256 of the bytes; from: a file id or null)
     "@server/person-photo.<kind>:<crmId>.d"   { d: <base64 of the bytes> }
   One picture per person: a new one replaces the old one, in ONE statement with its check of the person. No score, no search and no
   AI task reads it or gets it: this file is imported only by the copy's routes and the copy's people read, and the `photo` they answer is a
   version stamp (8 characters of the sha), never the bytes.

   Read by:
     GET /api/v3/copy/person/photo?person=<kind>:<crmId>  the bytes, image/jpeg or image/png, etag, cache-control CACHE (ONE statement)
     photoStamps(db)  Map "<kind>:<crmId>" -> 8 characters of the sha, for the People rows and the person detail: ONE statement over the
                      small records only (the key's shape is checked before any value is opened), kept in memory, read again at most once
                      a minute (STAMPS_MS) and right after a save through this process.
   A log line holds a route, a code and numbers: never a name. This file reaches no network. */

import { createHash } from "node:crypto";
import { faultOf } from "../db/database.mjs";
import { statementCount } from "../db/sql-log.mjs";
import { ensureState, stateIsMade } from "./schema.mjs";

export const PREFIX = "@server/person-photo.";
export const MAX_BYTES = 200000;
export const STAMPS_MS = 60000;
export const CACHE = "private, max-age=86400";
/** @typedef {"jpeg" | "png"} PhotoType */
export const TYPES = Object.freeze({ jpeg: "image/jpeg", png: "image/png" });
const PERSON = /^(candidate|resource):[0-9]{1,18}$/;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const FROM = /^[0-9a-f]{16}$/;
const NO_TABLE = "42P01";
const LOG = "[person-photos]";

/** A line of the log: a route, a code and numbers.
    @param {string} route @param {string} code @param {Record<string, unknown>} [counts] */
export function photosLog(route, code, counts = {}) {
  const extra = Object.entries(counts)
    .filter(([k, v]) => /^[a-zA-Z]+$/.test(k) && typeof v === "number" && Number.isFinite(v))
    .map(([k, v]) => ` ${k}=${Math.round(Number(v))}`)
    .join("");
  console.log(`${LOG} ${route === "photo" ? route : "?"}: ${/^[a-z-]{1,20}$/.test(code) ? code : "ok"}${extra}`);
}

/** "jpeg" | "png" by the first bytes, else null. @param {unknown} b @returns {PhotoType | null} */
export function typeOfBytes(b) {
  if (!Buffer.isBuffer(b)) return null;
  if (b.length >= 8 && b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])))
    return "png";
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "jpeg";
  return null;
}

/** "<kind>:<crmId>" of a request, or null. @param {unknown} v */
export const parsePhotoPerson = v => (typeof v === "string" && PERSON.test(v) ? v : null);

/* ONE statement: the person checked (in the copy, not removed); both records written only when the kept sha differs. */
const SAVE_SQL = `with held as (select 1 from crm_person where id = $1 and removed_at is null),
  cur as (select value->>'sha' as sha from app_state where key = $2),
  put as (insert into app_state (key, value, updated_by) select t.k, t.v::jsonb, 'person-photos' from unnest($3::text[], $4::text[]) as t(k, v)
    where exists (select 1 from held) and not exists (select 1 from cur where sha = $5)
    on conflict (key) do update set value = excluded.value, updated_at = now(), updated_by = excluded.updated_by returning 1)
  select (select count(*) from held)::int as held, (select sha from cur) as old, (select count(*) from put)::int as written`;
const DRY_SQL = `select exists (select 1 from crm_person where id = $1 and removed_at is null) as held, (select value->>'sha' from app_state where key = $2) as old`;

/** @typedef {import("../db/database.mjs").Queryable} Queryable */
/** @type {WeakMap<object, { at: number, map: Map<string, string>, pending: Promise<Map<string, string>> | null }>} */
const stamps = new WeakMap(); /* db -> { at, map, pending } */
/** Forgets the kept set of a database object: the next read asks again. @param {object} db */
export const forgetStamps = db => {
  stamps.delete(db);
};

/**
 * Keeps the picture of `person`: { ok: true, stored: true } (the first), { ok: true, already: true } (the same sha kept before),
 * { ok: true, replaced: true } (another picture was kept), or { ok: false, reason }: "no-person" (not in the copy, or removed),
 * "type" (not a PNG or a JPEG by its first bytes), "too-big" (over MAX_BYTES), "at" (not YYYY-MM-DD), "from" (not a file id or null).
 * `dry`: every check, the person's one included, and no write.
 * @param {Queryable} db
 * @param {{ person?: unknown, bytes?: unknown, from?: unknown, at?: unknown }} [photo]
 * @param {{ dry?: boolean }} [options]
 * @returns {Promise<import("./schema.mjs").Saved>}
 */
export async function savePersonPhoto(db, { person, bytes, from = null, at } = {}, { dry = false } = {}) {
  if (typeof person !== "string" || !PERSON.test(person)) return { ok: false, reason: "no-person" };
  const type = typeOfBytes(bytes);
  if (!type || !Buffer.isBuffer(bytes)) return { ok: false, reason: "type" };
  if (bytes.length > MAX_BYTES) return { ok: false, reason: "too-big" };
  if (typeof at !== "string" || !DAY.test(at) || Number.isNaN(Date.parse(at))) return { ok: false, reason: "at" };
  if (from !== null && (typeof from !== "string" || !FROM.test(from))) return { ok: false, reason: "from" };
  const sha = createHash("sha256").update(bytes).digest("hex"),
    key = PREFIX + person;
  if (dry) {
    /** @type {import("../db/database.mjs").Rows<import("./schema.mjs").HeldRow>} */
    const {
      rows: [r]
    } = await db.query(DRY_SQL, [person, key]);
    if (!r.held) return { ok: false, reason: "no-person" };
    return r.old === sha
      ? { ok: true, already: true }
      : r.old
        ? { ok: true, replaced: true }
        : { ok: true, stored: true };
  }
  await ensureState(
    db
  ); /* the table, once per database object (the save is the loader's, which may run before any server start) */
  const meta = JSON.stringify({ type, size: bytes.length, sha, at, from });
  /** @type {import("../db/database.mjs").Rows<import("./schema.mjs").HeldRow>} */
  const {
    rows: [r]
  } = await db.query(SAVE_SQL, [
    person,
    key,
    [key, `${key}.d`],
    [meta, JSON.stringify({ d: bytes.toString("base64") })],
    sha
  ]);
  if (!r.held) return { ok: false, reason: "no-person" };
  if (r.old === sha) return { ok: true, already: true };
  forgetStamps(db);
  return r.old ? { ok: true, replaced: true } : { ok: true, stored: true };
}

/** @param {unknown} e */
const noTable = e => faultOf(e).pgCode === NO_TABLE || faultOf(e).code === NO_TABLE;

/* ONE statement over the small records only: the WHERE reads the key alone (a person key ends with digits, a ".d" key never does), so a
   picture's value is never opened; `value` is read in the select list for the rows kept. */
export const STAMPS_SQL = `select substr(key, ${PREFIX.length + 1}) as person, left(value->>'sha', 8) as photo from app_state
  where left(key, ${PREFIX.length}) = '${PREFIX}' and key ~ '^@server/person-photo\\.(candidate|resource):[0-9]+$'`;

/**
 * Map "<kind>:<crmId>" -> 8 characters of the sha, for every person with a picture. Kept STAMPS_MS.
 * Before the server's start made app_state on this database object (schema.mjs stateIsMade): an empty map, NO statement and nothing kept,
 * so a read inside a caller's transaction never fails on a missing table (a failed statement would void that transaction).
 * @param {Queryable} db
 * @param {number} [now]
 * @returns {Promise<Map<string, string>>}
 */
export function photoStamps(db, now = Date.now()) {
  if (!stateIsMade(db)) return Promise.resolve(new Map());
  const kept = stamps.get(db);
  if (kept?.pending) return kept.pending;
  if (kept && now - kept.at < STAMPS_MS) return Promise.resolve(kept.map);
  const pending = (async () => {
    /** @type {import("../db/database.mjs").Rows<{ person: string, photo: string | null }>} */
    let answer = { rows: [], rowCount: 0 };
    try {
      answer = await db.query(STAMPS_SQL);
    } catch (e) {
      if (!noTable(e)) {
        stamps.delete(db);
        throw e;
      }
    }
    const map = new Map();
    for (const r of answer.rows) if (typeof r.photo === "string" && r.photo.length === 8) map.set(r.person, r.photo);
    stamps.set(db, { at: now, map, pending: null });
    return map;
  })();
  stamps.set(db, { at: kept?.at ?? 0, map: kept?.map ?? new Map(), pending });
  return pending;
}

/* ONE statement: the small record and the bytes' record, by their keys. */
const READ_SQL = `select m.value->>'type' as type, (m.value->>'size')::int as size, m.value->>'sha' as sha, d.value->>'d' as data
  from app_state m left join app_state d on d.key = $1 || '.d' where m.key = $1`;

/** @typedef {{ type: PhotoType, sha: string, body: Buffer }} Photo */
/** A kept picture: { type, sha, body } or null (none, or no table); { broken: true } when its bytes do not match its sha. ONE statement.
    @param {Queryable} db @param {string} person
    @returns {Promise<(Photo & { broken?: undefined }) | { broken: true, type?: undefined, sha?: undefined, body?: undefined } | null>} */
export async function readPersonPhoto(db, person) {
  /** @type {import("../db/database.mjs").Rows<{ type: string | null, size: number | null, sha: string | null, data: string | null }>} */
  let kept;
  try {
    kept = await db.query(READ_SQL, [PREFIX + person]);
  } catch (e) {
    if (noTable(e)) return null;
    throw e;
  }
  const [row] = kept.rows;
  if (!row) return null;
  const body = typeof row.data === "string" ? Buffer.from(row.data, "base64") : Buffer.alloc(0);
  if (
    (row.type !== "jpeg" && row.type !== "png") ||
    body.length !== row.size ||
    createHash("sha256").update(body).digest("hex") !== row.sha
  )
    return { broken: true };
  return { type: row.type, sha: row.sha, body };
}

/** Answers the picture: its bytes, its content type, the etag (the sha, quoted as HTTP writes it) and the cache line; 304 when the page has it.
    @param {import("../router.mjs").Ctx} ctx @param {Photo} pic */
export function sendPersonPhoto(ctx, pic) {
  const etag = `"${pic.sha}"`;
  const head = {
    etag,
    "cache-control": CACHE,
    "x-content-type-options": "nosniff",
    "x-app-request-id": ctx.requestId,
    "x-app-sql": String(statementCount())
  };
  const asked = String(ctx.req?.headers?.["if-none-match"] ?? "");
  if (
    asked &&
    asked
      .split(",")
      .map(s => s.trim())
      .includes(etag)
  ) {
    ctx.res.writeHead(304, head);
    ctx.res.end();
    return;
  }
  ctx.res.writeHead(200, { ...head, "content-type": TYPES[pic.type], "content-length": String(pic.body.length) });
  ctx.res.end(pic.body);
}
