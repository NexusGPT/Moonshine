/*

   Kept in the app's key-value table app_state (routes/v3/state.mjs); no table and no column is added:
     "@server/person-linkedin.<kind>:<crmId>"   { url, from: "<fileId>", name: "<file name>", at: "<yyyy-mm-dd>" }
   One link per person: a new one replaces the old one, in ONE statement with its check of the person. CRM's own link stays in
   crm_person.linkedin_url (the import's column, never written here).

   Read by the copy's read routes only (POST /copy/people, GET /copy/person, POST /copy/doubles: read/people.mjs, read/person.mjs,
   doubles.mjs through withFileLink, and read/person-line.mjs through linkedinOf): the link answered is CRM's own when CRM has one, else the
   stored file link, with `linkedinFrom` "crm" | "file" | null. CRM's link wins when both exist and differ. A log line holds a route, a code and counts: never a name or a link. This file reaches no network. */

import { ensureState, stateIsMade } from "./schema.mjs";

export const PREFIX = "@server/person-linkedin.";
export const URL_RULE = /^https:\/\/www\.linkedin\.com\/(in|pub)\/[^/?#\s]{3,100}$/;
/** The longest file name kept with a link. */
export const MAX_NAME = 300;
const PERSON = /^(candidate|resource):[0-9]{1,18}$/;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const FROM = /^[0-9a-f]{16}$/;

/* ONE statement: the person checked (in the copy, not removed); the record written only when the kept url differs. */
const SAVE_SQL = `with held as (select 1 from crm_person where id = $1 and removed_at is null),
  cur as (select value->>'url' as url from app_state where key = $2),
  put as (insert into app_state (key, value, updated_by) select $2, $3::jsonb, 'person-linkedin'
    where exists (select 1 from held) and not exists (select 1 from cur where url = $4)
    on conflict (key) do update set value = excluded.value, updated_at = now(), updated_by = excluded.updated_by returning 1)
  select (select count(*) from held)::int as held, (select url from cur) as old, (select count(*) from put)::int as written`;
const DRY_SQL = `select exists (select 1 from crm_person where id = $1 and removed_at is null) as held, (select value->>'url' from app_state where key = $2) as old`;
const TABLES_SQL =
  "select to_regclass('crm_person') is not null as copy, to_regclass('app_state') is not null as state";
const DRY_NO_STATE_SQL =
  "select exists (select 1 from crm_person where id = $1 and removed_at is null) as held, null::text as old";

/** True when `s` is a real calendar day YYYY-MM-DD: "2026-02-31" is not (Date.parse rolls it over to 3 March). @param {unknown} s */
export const isRealDay = s => {
  if (typeof s !== "string" || !DAY.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
};

/** @import { HeldRow, Saved } from "./schema.mjs" */

/**
 * Keeps the LinkedIn link of `person` read from one of their files: { ok: true, stored: true } (the first), { ok: true, already: true } (the same
 * url kept before: nothing written), { ok: true, replaced: true } (another url was kept), or { ok: false, reason }: "no-person" (not in the copy,
 * or removed), "url" (not URL_RULE), "from" (not a file id), "name" (not a file name of 1 to MAX_NAME characters), "at" (not a real calendar day YYYY-MM-DD).
 * `dry`: every check, the person's one included, and no write, on any database: without app_state it answers as a first save (one more
 * statement reads which tables exist, only on a database object where app_state was not made). ONE statement (after the table's own check,
 * once per database object).
 * @param {import("../db/database.mjs").Queryable} db
 * @param {{ person?: unknown, url?: unknown, from?: unknown, name?: unknown, at?: unknown }} [link]
 * @param {{ dry?: boolean }} [options]
 * @returns {Promise<Saved>}
 */
export async function savePersonLinkedin(db, { person, url, from, name, at } = {}, { dry = false } = {}) {
  if (typeof person !== "string" || !PERSON.test(person)) return { ok: false, reason: "no-person" };
  if (typeof url !== "string" || !URL_RULE.test(url)) return { ok: false, reason: "url" };
  if (typeof from !== "string" || !FROM.test(from)) return { ok: false, reason: "from" };
  if (typeof name !== "string" || !name.trim() || name.length > MAX_NAME) return { ok: false, reason: "name" };
  if (!isRealDay(at)) return { ok: false, reason: "at" };
  const key = PREFIX + person;
  if (dry) {
    let state = stateIsMade(db);
    if (!state) {
      /* never throws on a database without app_state (or without the copy): no table, no link kept */
      /** @type {import("../db/database.mjs").Rows<{ copy: boolean, state: boolean }>} */
      const {
        rows: [t]
      } = await db.query(TABLES_SQL);
      if (!t.copy) return { ok: false, reason: "no-person" };
      state = t.state;
    }
    /** @type {import("../db/database.mjs").Rows<HeldRow>} */
    const {
      rows: [r]
    } = await db.query(state ? DRY_SQL : DRY_NO_STATE_SQL, state ? [person, key] : [person]);
    if (!r.held) return { ok: false, reason: "no-person" };
    return r.old === url
      ? { ok: true, already: true }
      : r.old
        ? { ok: true, replaced: true }
        : { ok: true, stored: true };
  }
  await ensureState(
    db
  ); /* the table, once per database object (the save is the loader's, which may run before any server start) */
  /** @type {import("../db/database.mjs").Rows<HeldRow>} */
  const {
    rows: [r]
  } = await db.query(SAVE_SQL, [person, key, JSON.stringify({ url, from, name, at }), url]);
  if (!r.held) return { ok: false, reason: "no-person" };
  if (r.old === url) return { ok: true, already: true };
  return r.old ? { ok: true, replaced: true } : { ok: true, stored: true };
}

/**
 * The statement `sql` (a select of rows of crm_person whose id column is `id`, with its own order, limit and offset) with one more column,
 * `linkedin_file`: the stored file link of each row it answers, read by its key (app_state's primary key), AFTER the page is cut, so only
 * the lines answered are looked up and app_state is never scanned. The rows keep the order of `sql` (the outer select only projects).
 * `state` false (app_state not made on this database object, schema.mjs stateIsMade): `sql` unchanged, no lookup (a missing table would fail it).
 * @param {string} sql
 * @param {boolean} state
 */
export function withFileLink(sql, state) {
  if (!state) return sql;
  return `select q.*, (select lf.value->>'url' from app_state lf where lf.key = '${PREFIX}' || q.id) as linkedin_file from (${sql}) q`;
}

/** CRM's link wins when both exist and differ. A scalar
 * subquery: evaluated only for a row with no CRM link, inside the caller's ONE statement. The caller's database must hold app_state.
 * Used by the doubles check (doubles.mjs) and the contact rule of the similar search (routes/v3/similar.mjs): a refusal or a match, never
 * the input of a score, a search or an AI task.
 * @param {string} crmCol
 * @param {string} idCol
 */
export const matchLinkSql = (crmCol, idCol) =>
  `coalesce(nullif(btrim(${crmCol}), ''), (select lf.value->>'url' from app_state lf where lf.key = '${PREFIX}' || ${idCol}))`;

/* The bounds of the kept links' keys on app_state's primary key: "@server/person-linkedin" <= key < "@server/person-linkedio". Both bounds
   end on a LETTER, so the range holds every key starting with PREFIX under any collation: the C order, and a linguistic one (fr_BE.UTF-8 on this
   Mac) that skips the punctuation "@", "/", "-" and "." at its first level; `left(key, 24) = PREFIX` then keeps the exact ones. */
const KEY_FROM = PREFIX.replace(/[^a-z]+$/, "");
const KEY_TO = KEY_FROM.slice(0, -1) + String.fromCharCode(KEY_FROM.charCodeAt(KEY_FROM.length - 1) + 1);
/**
 * SQL of every kept link, rows { id: "<kind>:<crmId>", url }: ONE range read on app_state's primary key (the kept links only, never a scan of
 * the table), for a match over the whole copy (the doubles check, doubles.mjs). The caller's database must hold app_state.
 */
export const keptLinksSql =
  () => `select substr(lf.key, ${PREFIX.length + 1}) as id, lf.value->>'url' as url from app_state lf
  where lf.key >= '${KEY_FROM}' and lf.key < '${KEY_TO}' and left(lf.key, ${PREFIX.length}) = '${PREFIX}'`;

/** The link a copy route answers: CRM's own when CRM has one, else the stored file link. { linkedin, linkedinFrom: "crm" | "file" | null }.
    @param {string | null} crmUrl @param {unknown} fileUrl @returns {{ linkedin: string | null, linkedinFrom: "crm" | "file" | null }} */
export function linkedinOf(crmUrl, fileUrl) {
  if (crmUrl) return { linkedin: crmUrl, linkedinFrom: "crm" };
  if (typeof fileUrl === "string" && URL_RULE.test(fileUrl)) return { linkedin: fileUrl, linkedinFrom: "file" };
  return { linkedin: null, linkedinFrom: null };
}
