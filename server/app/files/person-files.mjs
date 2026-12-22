/*
   The CV and competence files of the firm's people, loaded from a folder by scripts/load-person-files.mjs and linked to ONE person of the
   CRM copy.

   Kept in the app's key-value table app_state (routes/v3/state.mjs); no table and no column is added:
     "@server/person-file.<fileId>"        { person: "<kind>:<crmId>", name, type, size, sha, at, pieces }
     "@server/person-file.<fileId>.p<k>"   { d: <piece k of the file's base64, PIECE_CHARS characters> }, k = 0 .. pieces - 1
   fileId is the first 16 hex characters of the file's sha256; `type` is "pdf" | "docx" | "doc" | "pptx"; `name` is the file's own name (the
   firm's files are named cv_<n>_<k> or cf_<n>_<k>: no person's name); `at` is the file's own date (YYYY-MM-DD).
   The pieces and the file's record are written by ONE statement, so a reader never sees a record without its pieces.

   Read by two routes of routes/v3/crm-copy.mjs, each ONE statement:
     GET /api/v3/copy/person/files?person=<kind>:<crmId>  { files: [{ id, name, type, size, at, label }] }, newest first
     GET /api/v3/copy/person/file?id=<fileId>               the bytes, their content type, inline, cache-control CACHE; a hidden file
                                                                  (its person not "<kind>:<crmId>", e.g. "hold:...") answers as an unknown one
   A log line holds a route, a code and numbers: never a person's name, a file name or bytes. This file reaches no network. */

/** @import { Ctx } from "../router.mjs" */
/** @import { Database, Queryable, Rows } from "../db/database.mjs" */
/** A person of the CRM copy, as the match index reads it. @typedef {{ id: string, firstName?: unknown, lastName?: unknown, emails?: unknown, linkedinUrl?: unknown }} CopyPerson */
/** @typedef {Map<string, Set<string>>} Keyed */
import { createHash } from "node:crypto";
import { statementCount } from "../db/sql-log.mjs";
import { faultOf } from "../db/database.mjs";

export const PREFIX = "@server/person-file.";
/** Base64 characters a piece: the need document's own piece size (public/app/ui/need-doc.js CHUNK), a stored row stays under 1 MB. */
export const PIECE_CHARS = 600000;
export const MAX_BYTES = 15 * 1024 * 1024;
export const CACHE = "private, max-age=86400";
/** The kept types and the content type each is answered with. */
/** @type {Readonly<{ [type: string]: string }>} */
export const TYPES = Object.freeze({
  pdf: "application/pdf",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  doc: "application/msword",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation"
});
export const PDF_PAGES = 3;
export const NAME_WORDS = 60;
export const MIN_NAME_LETTERS = 7;
/** The longest name looked for, in words (first name and last name together). */
const MAX_NAME_WORDS = 8;
const MAX_PIECES = Math.ceil((Math.ceil(MAX_BYTES / 3) * 4) / PIECE_CHARS);
const FILE_ID = /^[0-9a-f]{16}$/;
const PERSON = /^(candidate|resource):[0-9]{1,18}$/;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const NO_TABLE = "42P01";
const LOG = "[person-files]";

/** A line of the log: a route, a code and numbers. */
export function filesLog(
  /** @type {string} */ route,
  /** @type {string} */ code,
  /** @type {{ [name: string]: number }} */ counts = {}
) {
  const extra = Object.entries(counts)
    .filter(([k, v]) => /^[a-zA-Z]+$/.test(k) && typeof v === "number" && Number.isFinite(v))
    .map(([k, v]) => ` ${k}=${Math.round(v)}`)
    .join("");
  console.log(
    `${LOG} ${route === "files" || route === "file" ? route : "?"}: ${/^[a-z-]{1,20}$/.test(code) ? code : "ok"}${extra}`
  );
}

/** The kept type of a file name ("pdf" | "docx" | "doc" | "pptx"), from its ending; else null. */
/** @param {unknown} name */
export function typeOfName(name) {
  const m = /\.([A-Za-z0-9]{1,5})$/.exec(String(name ?? ""));
  const t = m ? m[1].toLowerCase() : null;
  return t && Object.hasOwn(TYPES, t) ? t : null;
}

/** True when the bytes are of `type`: "%PDF-" in the first 1,024 bytes; a zip (docx, pptx); an OLE compound file (doc). */
export function hasSignature(/** @type {string} */ type, /** @type {unknown} */ b) {
  if (!Buffer.isBuffer(b)) return false;
  if (type === "pdf") return b.subarray(0, 1024).includes("%PDF-", 0, "latin1");
  if (type === "docx" || type === "pptx")
    return b.length >= 4 && b[0] === 0x50 && b[1] === 0x4b && b[2] === 0x03 && b[3] === 0x04;
  if (type === "doc")
    return b.length >= 8 && b.subarray(0, 8).equals(Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]));
  return false;
}

/** The label of a file for the screen, from its own name: "CV" for cv_..., "Competence file" for cf_..., else "File". */
export const labelOf = (/** @type {unknown} */ name) =>
  /^cv_/i.test(String(name ?? "")) ? "CV" : /^cf_/i.test(String(name ?? "")) ? "Competence file" : "File";

/** The words of a text: lower case, accents removed, split on everything that is not a letter. */
export const wordsOf = (/** @type {unknown} */ text) =>
  String(text ?? "")
    .normalize("NFD")
    .replace(/\p{M}+/gu, "")
    .toLowerCase()
    .split(/[^\p{L}]+/u)
    .filter(Boolean);
const EMAIL = /[a-z0-9._%+-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,}/gi;
const LINKEDIN = /linkedin\.com\/in\/([a-z0-9%_-]+)/gi;
/** The handle of a LinkedIn address ("linkedin.com/in/<handle>"), lower case and decoded; else null. */
/** @param {unknown} url */
export function handleOf(url) {
  const m = /linkedin\.com\/in\/([a-z0-9%_-]+)/i.exec(String(url ?? ""));
  if (!m) return null;
  try {
    return decodeURIComponent(m[1]).toLowerCase();
  } catch {
    return m[1].toLowerCase();
  }
}

/**
 * The index of the people of the copy: rows { id: "<kind>:<crmId>", firstName, lastName, emails: [text], linkedinUrl }.
 * Names, addresses and handles stay in memory only.
 */
export function matchIndex(/** @type {CopyPerson[]} */ people) {
  /** @type {Keyed} */
  const byEmail = new Map();
  /** @type {Keyed} */
  const byHandle = new Map();
  /** @type {Keyed} */
  const byName = new Map();
  const add = (/** @type {Keyed} */ map, /** @type {string | null} */ k, /** @type {string} */ id) => {
    if (!k) return;
    const set = map.get(k) ?? new Set();
    set.add(id);
    map.set(k, set);
  };
  for (const p of people) {
    for (const e of Array.isArray(p.emails) ? p.emails : [])
      if (typeof e === "string") add(byEmail, e.trim().toLowerCase(), p.id);
    add(byHandle, handleOf(p.linkedinUrl), p.id);
    const first = wordsOf(p.firstName),
      last = wordsOf(p.lastName);
    if (
      !first.length ||
      !last.length ||
      first.length + last.length > MAX_NAME_WORDS ||
      [...first, ...last].join("").length < MIN_NAME_LETTERS
    )
      continue;
    add(byName, [...first, ...last].join(" "), p.id);
    add(byName, [...last, ...first].join(" "), p.id);
  }
  return { byEmail, byHandle, byName };
}

/**
 * The person of a file's text: { person, by: "email" | "linkedin" | "name" } or { reason: "no-text" | "no-person" | "several" }.
 * 1. the email addresses written in the text, when they belong to exactly ONE person; 2. else a linkedin.com/in/<handle> of exactly ONE
 * person; 3. else a first name and last name (either order, next to each other) in the first NAME_WORDS words, of exactly ONE person (a name
 * of fewer than MIN_NAME_LETTERS letters is never used). Else unmatched: "several" when a step found more than one person, else "no-person".
 */
/** @param {unknown} text @param {ReturnType<typeof matchIndex>} index
    @returns {{ reason: "no-text" | "no-person" | "several", person?: undefined, by?: undefined } | { person: string, by: "email" | "linkedin" | "name", reason?: undefined }} */
export function matchText(text, index) {
  if (typeof text !== "string" || !text.trim()) return { reason: "no-text" };
  let several = false;
  const one = (/** @type {Iterable<string>} */ keys, /** @type {Keyed} */ map) => {
    /** @type {Set<string>} */
    const found = new Set();
    for (const k of keys) for (const id of map.get(k) ?? []) found.add(id);
    if (found.size > 1) several = true;
    return found.size === 1 ? [...found][0] : null;
  };
  const byEmail = one(new Set((text.match(EMAIL) ?? []).map(e => e.toLowerCase())), index.byEmail);
  if (byEmail) return { person: byEmail, by: "email" };
  /** @type {Set<string>} */
  const handles = new Set();
  for (const m of text.matchAll(LINKEDIN)) {
    const h = handleOf(m[0]);
    if (h) handles.add(h);
  }
  const byHandle = one(handles, index.byHandle);
  if (byHandle) return { person: byHandle, by: "linkedin" };
  const words = wordsOf(text).slice(0, NAME_WORDS);
  /** @type {Set<string>} */
  const grams = new Set();
  for (let i = 0; i < words.length; i++)
    for (let n = 2; n <= MAX_NAME_WORDS && i + n <= words.length; n++) grams.add(words.slice(i, i + n).join(" "));
  const byName = one(grams, index.byName);
  if (byName) return { person: byName, by: "name" };
  return { reason: several ? "several" : "no-person" };
}

/** The checks of a file before any statement: { reason } or { id, sha, rows: [[key, json], ...] }. */
/** @param {{ person?: unknown, name?: unknown, bytes?: unknown, at?: unknown }} [file]
    @returns {{ reason: "no-person" | "type" | "too-big" | "at" } | { reason?: undefined, id: string, sha: string, rows: string[][] }} */
export function checkPersonFile({ person, name, bytes, at } = {}) {
  if (typeof person !== "string" || !PERSON.test(person)) return { reason: "no-person" };
  const type = typeOfName(name);
  if (!type || typeof name !== "string" || name.length > 255) return { reason: "type" };
  if (!Buffer.isBuffer(bytes)) return { reason: "type" };
  if (bytes.length > MAX_BYTES) return { reason: "too-big" };
  if (!hasSignature(type, bytes)) return { reason: "type" };
  if (typeof at !== "string" || !DAY.test(at) || Number.isNaN(Date.parse(at))) return { reason: "at" };
  const sha = createHash("sha256").update(bytes).digest("hex"),
    id = sha.slice(0, 16);
  const b64 = bytes.toString("base64"),
    pieces = Math.max(1, Math.ceil(b64.length / PIECE_CHARS));
  const rows = [[PREFIX + id, JSON.stringify({ person, name, type, size: bytes.length, sha, at, pieces })]];
  for (let k = 0; k < pieces; k++)
    rows.push([`${PREFIX}${id}.p${k}`, JSON.stringify({ d: b64.slice(k * PIECE_CHARS, (k + 1) * PIECE_CHARS) })]);
  return { id, sha, rows };
}

/* ONE statement: the person checked (held, not removed); the record and its pieces written only when no record of that id is kept. */
const SAVE_SQL = `with held as (select 1 from crm_person where id = $3 and removed_at is null),
  kept as (select 1 from app_state where key = $4),
  put as (insert into app_state (key, value, updated_by) select t.k, t.v::jsonb, 'person-files' from unnest($1::text[], $2::text[]) as t(k, v)
    where exists (select 1 from held) and not exists (select 1 from kept) on conflict (key) do nothing returning 1)
  select (select count(*) from held)::int as held, (select count(*) from kept)::int as kept, (select count(*) from put)::int as written`;
const DRY_SQL = `select exists (select 1 from crm_person where id = $1 and removed_at is null) as held,
  exists (select 1 from app_state where key = $2) as kept`;

/**
 * Keeps one file for `person`: { ok: true, id, stored: true } (written now), { ok: true, id, already: true } (the same file was kept before),
 * or { ok: false, reason } ("no-person" | "type" | "too-big" | "at"). `dry`: every check and no write (stored then means "would be").
 */
export async function savePersonFile(
  /** @type {Queryable} */ db,
  /** @type {{ person?: unknown, name?: unknown, bytes?: unknown, at?: unknown }} */ file,
  { dry = false } = {}
) {
  const c = checkPersonFile(file);
  if (c.reason) return { ok: false, reason: c.reason };
  if (dry) {
    /** @type {Rows<{ held: boolean, kept: boolean }>} */
    const dryAnswer = await db.query(DRY_SQL, [file.person, PREFIX + c.id]);
    const [r] = dryAnswer.rows;
    if (!r.held) return { ok: false, reason: "no-person" };
    return r.kept ? { ok: true, id: c.id, already: true } : { ok: true, id: c.id, stored: true };
  }
  /** @type {Rows<{ held: number, kept: number, written: number }>} */
  const saveAnswer = await db.query(SAVE_SQL, [
    c.rows.map(x => x[0]),
    c.rows.map(x => x[1]),
    file.person,
    PREFIX + c.id
  ]);
  const [r] = saveAnswer.rows;
  if (!r.held) return { ok: false, reason: "no-person" };
  if (r.kept || r.written === 0)
    return {
      ok: true,
      id: c.id,
      already: true
    }; /* written 0: the same file was written meanwhile by another statement */
  return { ok: true, id: c.id, stored: true };
}

const noTable = (/** @type {unknown} */ e) => faultOf(e).pgCode === NO_TABLE || faultOf(e).code === NO_TABLE;

/** "<kind>:<crmId>" of a request, or null. */
export const parsePersonOfFiles = (/** @type {unknown} */ v) => (typeof v === "string" && PERSON.test(v) ? v : null);
/** A file id of a request, or null. */
export const parseFileId = (/** @type {unknown} */ v) => (typeof v === "string" && FILE_ID.test(v) ? v : null);

/* ONE statement. A record's key is exactly PREFIX + 16 characters; the CASE makes sure a piece's value is never opened by the filter. */
const LIST_SQL = `select substr(key, ${PREFIX.length + 1}) as id, value->>'name' as name, value->>'type' as type, (value->>'size')::int as size, value->>'at' as at
  from app_state where case when length(key) = ${PREFIX.length + 16} and left(key, ${PREFIX.length}) = '${PREFIX}' then value->>'person' = $1 else false end
  order by value->>'at' desc, value->>'name', key`;

/** The files of a person, newest first: [{ id, name, type, size, at, label }]; [] when none or no table. ONE statement. */
export async function listPersonFiles(/** @type {Database} */ db, /** @type {string | null} */ person) {
  try {
    /** @type {Rows<{ id: string, name: string, type: string, size: number, at: string }>} */
    const answer = await db.query(LIST_SQL, [person]);
    return answer.rows.map(r => ({
      id: r.id,
      name: r.name,
      type: r.type,
      size: r.size,
      at: r.at,
      label: labelOf(r.name)
    }));
  } catch (e) {
    if (noTable(e)) return [];
    throw e;
  }
}

/**
 * True when a file's record names a person of the copy ("<kind>:<crmId>"): the file is SHOWN.
 * The one home of the rule: the read statement below uses the same pattern, and person-file-text.mjs calls this function.
 */
export const isShownPerson = (/** @type {unknown} */ v) => typeof v === "string" && PERSON.test(v);

/* ONE statement: the record, only when it is shown, and its pieces joined in order (by their keys, at most MAX_PIECES). A hidden record
   gives no row, so no piece of it is read: it answers as an unknown file. */
const READ_SQL = `with m as (select value from app_state where key = $1 and value->>'person' ~ '${PERSON.source}')
  select m.value->>'name' as name, m.value->>'type' as type, (m.value->>'size')::int as size, m.value->>'sha' as sha,
    (select string_agg(p.value->>'d', '' order by g.k) from generate_series(0, least(greatest(coalesce((m.value->>'pieces')::int, 1), 1), ${MAX_PIECES}) - 1) as g(k)
      join app_state p on p.key = $1 || '.p' || g.k) as data
  from m`;

/** A kept, shown file: { name, type, body } or null (none, hidden, or no table); { broken: true } when its pieces do not give back its bytes. ONE statement. */
/** @param {Database} db @param {string} id
    @returns {Promise<{ name: string, type: string, body: Buffer<ArrayBuffer>, broken?: undefined } | { broken: true, name?: undefined, type?: undefined, body?: undefined } | null>} */
export async function readPersonFile(db, id) {
  /** @type {Rows<{ name: string, type: string, size: number, sha: string, data: string | null }>["rows"][number] | undefined} */
  let row;
  try {
    /** @type {Rows<{ name: string, type: string, size: number, sha: string, data: string | null }>} */
    const answer = await db.query(READ_SQL, [PREFIX + id]);
    row = answer.rows[0];
  } catch (e) {
    if (noTable(e)) return null;
    throw e;
  }
  if (!row) return null;
  const body = typeof row.data === "string" ? Buffer.from(row.data, "base64") : Buffer.alloc(0);
  if (
    !Object.hasOwn(TYPES, row.type) ||
    body.length !== row.size ||
    createHash("sha256").update(body).digest("hex") !== row.sha
  )
    return { broken: true };
  return { name: row.name, type: row.type, body };
}

/** The content-disposition line: inline, the name (letters outside plain ASCII, quotes and backslashes made "_"), and its UTF-8 form. */
export function dispositionOf(/** @type {unknown} */ name) {
  const plain = String(name)
    .normalize("NFD")
    .replace(/\p{M}+/gu, "")
    .replace(/[^\x20-\x7e]|["\\]/g, "_");
  const utf8 = encodeURIComponent(String(name)).replace(
    /['()*]/g,
    c => `%${c.charCodeAt(0).toString(16).toUpperCase()}`
  );
  return `inline; filename="${plain}"; filename*=UTF-8''${utf8}`;
}

/** Answers the file: its bytes, its content type, inline with its name, the cache line. */
export function sendPersonFile(
  /** @type {Ctx} */ ctx,
  /** @type {{ type: string, body: Buffer, name: string }} */ file
) {
  ctx.res.writeHead(200, {
    "content-type": TYPES[file.type],
    "content-length": String(file.body.length),
    "content-disposition": dispositionOf(file.name),
    "cache-control": CACHE,
    "x-content-type-options": "nosniff",
    "x-app-request-id": ctx.requestId,
    "x-app-sql": String(statementCount())
  });
  ctx.res.end(file.body);
}
