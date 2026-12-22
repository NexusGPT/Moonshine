/*

   Kept in the app's key-value table app_state (routes/v3/state.mjs); no table and no column is added:
     "@server/person-file-text.<fileId>"   { file, person, at, format, characters, ocr, cut, text }
   `text` is the service's markdown, kept up to MAX_CHARS characters (Unicode code points, as the service counts them); `cut` is true when
   it was cut; `characters` is the service's own count of the whole text; `at` is when it was kept (ISO time). Saved in ONE statement, and
   only while the file's own record ("@server/person-file.<fileId>", person-files.mjs) still names the same person.

   fileText(db, id, { parse, ready }) answers POST /api/v3/copy/person/file/text { id: <fileId> } (routes/v3/crm-copy.mjs):
     1. ONE statement reads the file's record and the kept text. No record: refused "not-found". A hidden record (person-files.mjs
        isShownPerson false, e.g. "hold:..."): refused "hidden", answered as an unknown file. A kept text: answered, no call.
     2. `ready` false (a setting of the service missing): { available: false, reason: "not-set" }, no call.
     3. ONE statement reads the file's bytes (person-files.mjs readPersonFile, as the file route reads them); broken: refused "broken".
     4. `parse` is asked (readerParse below: the file-reading connector of the settings, settingsReaderOptions); a failure:
        { available: false, reason: <its code> }, nothing kept.
     5. ONE statement keeps the text; the answer { available: true, text, format, characters, ocr, cut, at }.
   Callers that ask for the same file at once share one run of these steps: ONE call to the service (a flight per database object and id). A log line holds a route, a code and counts: never a file name, a person or a piece of text. */

/** @import { Database, Rows } from "../db/database.mjs" */
/** @import { FileReadingConnector } from "../../connectors/contracts/file-reading.mjs" */
/** What a parse answers: the text of the file, or why not.
    @typedef {{ ok: true, text: string, format: string, characters: number, ocr: boolean } | { ok: false, code: string }} Parsed */
/** What a parse is given: the file's bytes, its name, and whether it may read by sight. @typedef {{ bytes: Buffer<ArrayBuffer>, name?: string | null, ocr?: string }} ToParse */
/** What fileText is given. @typedef {{ parse: (file: ToParse) => Promise<Parsed>, ready: boolean, now?: () => Date }} TextOptions */
import { PREFIX as FILE_PREFIX, readPersonFile, isShownPerson, hasSignature } from "./person-files.mjs";
import { loadSettings } from "../../settings/load.mjs";
import { currentConnectors, contractOf } from "../../connectors/registry.mjs";
import { ERROR_CODES } from "../../connectors/errors.mjs";
import { faultOf } from "../db/database.mjs";

/* The file-reading connector (server/connectors/contracts/file-reading.mjs) as the `parse` of fileText:
     read({ name: "file.<type>", type, base64 }) with the kept file's own bytes (they come from this server, never from an address);
     the file's own name never leaves, only its type. A kept type the contract does not read (doc, pptx): "unsupported", no call.
     A ConnectorError answers its word; any other throw "unavailable"; an answer outside the contract "malformed".
     The answer { ok: true, text, format: <type>, characters: <code points of text>, ocr: false }. */
export const READ_TYPES = Object.freeze(["pdf", "docx"]);
const codeOf = (/** @type {unknown} */ error) => {
  const e = faultOf(error);
  return typeof e.code === "string" && Object.hasOwn(ERROR_CODES, e.code) ? e.code : "unavailable";
};
/** @param {string} t @returns {t is "pdf" | "docx"} */
const isReadType = t => READ_TYPES.includes(t);

/** Reads bytes of `type` through the connector: { ok: true, text } or { ok: false, code }. */
/** @param {Pick<FileReadingConnector, "read">} connector @param {"pdf" | "docx"} type @param {Buffer} bytes @returns {Promise<{ ok: true, text: string } | { ok: false, code: string }>} */
async function readThrough(connector, type, bytes) {
  let r;
  try {
    r = await connector.read({ name: `file.${type}`, type, base64: bytes.toString("base64") });
  } catch (e) {
    return { ok: false, code: codeOf(e) };
  }
  const out = (await contractOf("file-reading")).functions.read.output.safeParse(r);
  return out.success ? { ok: true, text: out.data.text } : { ok: false, code: "malformed" };
}

/** The `parse` of fileText for a file-reading connector. */
/** @param {Pick<FileReadingConnector, "read">} connector @returns {TextOptions["parse"]} */
export function readerParse(connector) {
  return async ({ bytes, name }) => {
    const type = (/\.([A-Za-z0-9]{1,5})$/.exec(String(name ?? "")) ?? [])[1]?.toLowerCase();
    if (!type || !isReadType(type)) return { ok: false, code: "unsupported" };
    const r = await readThrough(connector, type, bytes);
    return r.ok ? { ok: true, text: r.text, format: type, characters: [...r.text].length, ocr: false } : r;
  };
}
/** The options of fileText for a file-reading connector: { parse, ready: true }. */
export const readerOptions = (/** @type {Pick<FileReadingConnector, "read">} */ connector) => ({
  parse: readerParse(connector),
  ready: true
});
/** The options of fileText for the file-reading connector of the settings (registry.mjs, as the server's start loaded it). */
export async function settingsReaderOptions() {
  return readerOptions((await currentConnectors(loadSettings()))["file-reading"].connector);
}

/** The text of a Word file (.docx) given as base64, through the connector: the text view of the need-file viewer.
    { ok: true, text } or { ok: false, code }: "unsupported" for another type or bytes that are not a Word file (no call). */
/** @param {Pick<FileReadingConnector, "read">} connector @param {{ name?: string, base64?: string }} [file] */
export async function wordText(connector, { name, base64 } = {}) {
  const bytes = typeof base64 === "string" ? Buffer.from(base64, "base64") : null;
  if (!/\.docx$/i.test(String(name ?? "")) || !bytes || !hasSignature("docx", bytes))
    return { ok: false, code: "unsupported" };
  return readThrough(connector, "docx", bytes);
}

export const PREFIX = "@server/person-file-text.";
export const MAX_CHARS = 200000;
const NO_TABLE = "42P01";
const LOG = "[person-file-text]";

/** A line of the log: a route, a code and numbers. */
export function textLog(/** @type {string} */ code, /** @type {{ [name: string]: number }} */ counts = {}) {
  const extra = Object.entries(counts)
    .filter(([k, v]) => /^[a-zA-Z]+$/.test(k) && typeof v === "number" && Number.isFinite(v))
    .map(([k, v]) => ` ${k}=${Math.round(v)}`)
    .join("");
  console.log(`${LOG} text: ${/^[a-z-]{1,20}$/.test(code) ? code : "ok"}${extra}`);
}

/** A text cut to `max` code points (a pair of UTF-16 halves is never split): { text, cut }. */
export function cutText(/** @type {unknown} */ text, max = MAX_CHARS) {
  const s = String(text);
  if (s.length <= max) return { text: s, cut: false };
  let i = 0;
  for (let n = 0; n < max && i < s.length; n++) i += (s.codePointAt(i) ?? 0) > 0xffff ? 2 : 1;
  return i >= s.length ? { text: s, cut: false } : { text: s.slice(0, i), cut: true };
}

/** The answer of a kept value, or null when the value is not a whole kept text (it is then read again). */
/** @param {{ [k: string]: unknown } | null | undefined} v */
function keptAnswer(v) {
  if (!v || typeof v !== "object" || Array.isArray(v)) return null;
  const { text, format, characters, ocr, cut, at } = v;
  if (
    typeof text !== "string" ||
    typeof format !== "string" ||
    !Number.isInteger(characters) ||
    typeof ocr !== "boolean" ||
    typeof cut !== "boolean" ||
    typeof at !== "string"
  )
    return null;
  return { available: true, text, format, characters, ocr, cut, at };
}

/* ONE statement, by keys only: the file's record (its person) and the kept text. */
const STATE_SQL = `select exists (select 1 from app_state where key = $1) as held,
  (select value->>'person' from app_state where key = $1) as person,
  (select value from app_state where key = $2) as kept`;

/** { held, person, kept } of a file id; held false when no record or no table. ONE statement. */
export async function readTextState(/** @type {Database} */ db, /** @type {string} */ id) {
  try {
    /** @type {Rows<{ held: boolean, person: string | null, kept: { [k: string]: unknown } | null }>} */
    const answer = await db.query(STATE_SQL, [FILE_PREFIX + id, PREFIX + id]);
    const [r] = answer.rows;
    return { held: r.held === true, person: r.person ?? null, kept: r.kept ?? null };
  } catch (e) {
    const f = faultOf(e);
    if (f.pgCode === NO_TABLE || f.code === NO_TABLE) return { held: false, person: null, kept: null };
    throw e;
  }
}

/* ONE statement: the text written only while the file's record names `person`; a text kept before is replaced. */
const SAVE_SQL = `insert into app_state (key, value, updated_by) select $1, $2::jsonb, 'person-file-text'
  where exists (select 1 from app_state where key = $3 and value->>'person' = $4)
  on conflict (key) do update set value = excluded.value, updated_at = now(), updated_by = excluded.updated_by returning 1`;

/** Keeps the text of file `file` of `person`: true when written, false when the file's record is gone or names another person. ONE statement. */
export async function saveFileText(
  /** @type {Database} */ db,
  /** @type {{ file: string, person: string | null, at: string, format: string, characters: number, ocr: boolean, cut: boolean, text: string }} */ {
    file,
    person,
    at,
    format,
    characters,
    ocr,
    cut,
    text
  }
) {
  const value = { file, person, at, format, characters, ocr, cut, text };
  const { rows } = await db.query(SAVE_SQL, [PREFIX + file, JSON.stringify(value), FILE_PREFIX + file, person]);
  return rows.length === 1;
}

/* The runs in flight: per database object, per file id. */
/** @type {WeakMap<Database, Map<string, ReturnType<typeof run>>>} */
const flights = new WeakMap();

/** @param {Database} db @param {string} id @param {Required<TextOptions>} options
    @returns {Promise<{ refused: "not-found" | "hidden" | "broken", code?: undefined, answer?: undefined, counts?: undefined } | { refused?: undefined, code: string, answer: { [field: string]: unknown }, counts?: { [name: string]: unknown } }>} */
async function run(db, id, { parse, ready, now }) {
  const s = await readTextState(db, id);
  if (!s.held) return { refused: "not-found" };
  if (!isShownPerson(s.person)) return { refused: "hidden" }; /* the file route's own rule (person-files.mjs) */
  const kept = keptAnswer(s.kept);
  if (kept) return { code: "kept", answer: kept, counts: { characters: kept.characters } };
  if (!ready) return { code: "not-set", answer: { available: false, reason: "not-set" } };
  const file = await readPersonFile(db, id);
  if (!file) return { refused: "not-found" };
  if (file.broken) return { refused: "broken" };
  const r = await parse({ bytes: file.body, name: file.name, ocr: "off" });
  if (!r || r.ok !== true) {
    const reason = r && typeof r.code === "string" ? r.code : "malformed";
    return { code: reason, answer: { available: false, reason }, counts: { calls: 1 } };
  }
  const { text, cut } = cutText(r.text);
  const at = now().toISOString();
  const saved = await saveFileText(db, {
    file: id,
    person: s.person,
    at,
    format: r.format,
    characters: r.characters,
    ocr: r.ocr,
    cut,
    text
  });
  if (!saved) return { refused: "not-found" }; /* the file was removed or hidden while it was read */
  return {
    code: "parsed",
    answer: { available: true, text, format: r.format, characters: r.characters, ocr: r.ocr, cut, at },
    counts: { calls: 1, characters: r.characters, cut: cut ? 1 : 0 }
  };
}

/**
 * The text of the kept file `id` (16 hex characters, checked by the caller): { refused: "not-found" | "hidden" | "broken" } or
 * { code, answer, counts }. `parse` is the adapter's parseFile; `ready` says both of its settings are there; `now` gives the time.
 * Two callers of the same id at once share ONE run.
 */
/** @param {Database} db @param {string} id @param {TextOptions} options */
export function fileText(db, id, { parse, ready, now = () => new Date() }) {
  let byId = flights.get(db);
  if (!byId) {
    byId = new Map();
    flights.set(db, byId);
  }
  const current = byId.get(id);
  if (current) return current;
  const p = run(db, id, { parse, ready, now }).finally(() => byId.delete(id));
  byId.set(id, p);
  return p;
}
