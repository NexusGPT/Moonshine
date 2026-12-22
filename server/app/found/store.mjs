/*
   - savePage(db, { runId, vendor, userId, searchKey, needId, people, at, sighting }) : a page of short lines (a sighting per person and run).
   - saveFull(db, { vendor, personId, handle, record, parts, at }) : a full profile (the mapped full person) and/or its email and phone parts.
   Every write is ONE transaction that first takes the store's advisory lock (STORE_LOCK), waiting at most LOCK_WAIT (2 s; then error 55P03,
   which the hooks count as a miss), and then reads the rows it touches: two writers never act on the same old picture (F4 case E, F5). A contact part (email, phone) is replaced only by a part with a
   later or equal `at` AND an address or a number; a part with neither is kept only where nothing was asked before.
   Identity (F4, F8 b): a find is matched by any of its vendor ids (vendor_ids holds a LIST per vendor) or by its handle. When a handle arrives
   for a person kept without one, its row joins the handle row (key li:<handle>): vendor ids, short, full, contact by the rules above, its
   source rows moved, the row removed, in the same transaction. A row that already holds ANOTHER handle is never joined. Never by name.
   The seen count (F5) is counted from the source rows themselves after the write: a run is one row, whatever the number of writers.
   No picture address and no search's fit is kept (clean). search_text from searchTextOf: never a birth date, a birth year, a gender or a picture address.
   Nothing is logged here; a failure is thrown to the caller (hooks.mjs counts it). */

/** @import { Database, Queryable, Rows } from "../db/database.mjs" */
/** @import { FoundDb } from "./schema.mjs" */
/** What a record holds: a value read from JSON.
    @typedef {string | number | boolean | null | JsonArray | { [k: string]: Json | undefined }} Json */
/** @typedef {(Json | undefined)[]} JsonArray */
/** A kept person's record (the mapped person of a connector, or an older shape): the fields this file reads, and any other.
    @typedef {{ [k: string]: Json | undefined, id?: string | null, handle?: string | null, name?: string | null, headline?: string | null, title?: string | null,
      company?: string | null, location?: string | null, place?: { name?: string | null, country?: string | null } | null, linkedin?: string | null, summary?: string | null,
      skills?: (string | null | { name?: string | null })[], experience?: { title?: string | null, company?: string | null, summary?: string | null }[],
      positions?: { title?: string | null, company?: string | null, description?: string | null }[] }} FoundRecord */
/** An email or a phone part: its time `at` and what was asked. @typedef {{ [k: string]: Json | undefined }} Part */
/** @typedef {{ email?: Part, phone?: Part }} Contact */
/** A found_person row as the store holds it while it works (a new row has only its key, handle, vendor_ids and seen_count).
    @typedef {{ key: string, handle?: string | null, linkedin_url?: string | null, vendor_ids: { [vendor: string]: Json | undefined },
      short?: FoundRecord | null, short_at?: string | null, full?: FoundRecord | null, full_at?: string | null, full_vendor?: string | null,
      contact?: Contact | null, first_seen_at?: string | null, last_seen_at?: string | null, seen_count?: number,
      crm_person_id?: string | null, crm_link_basis?: string | null, crm_do_not_contact?: boolean | null,
      gone?: Row, fresh?: boolean }} Row */
/** Where a find came from (a run's page). @typedef {{ runId: string, searchKey?: string | null, needId?: string | null,
      byUser?: string | null, place?: number | null, ifNone?: boolean }} Source */
/** One person found: ids, a short and/or full record, contact parts, the time.
    @typedef {{ vendor: string | null, vendorId: string | null, handle: string | null, linkedin?: string | null, short?: FoundRecord | null,
      full?: FoundRecord | null, parts?: Contact, at: string | null, source?: Source | null }} Find */
import { withoutPictures } from "../../../connectors/people-search/renidly/lib/map.mjs";
import { identityOf, handleOfValue, VENDOR } from "./identity.mjs";
import { ensureFoundSchema } from "./schema.mjs";
import { camelKey } from "../db/names.mjs";

export const TABLES = ["found_person", "found_person_source"];
/** G3: whether a found person may be contacted, by the CRM's mark. EVERY reader uses this, never the column alone: false when a CRM person
    with the handle is marked do not contact (true), and false when the row was never checked by a link run (crm_checked_at null): not
    checked yet. True when the mark is false, or when a link run checked the row and no CRM person holds its handle (mark null, checked). */
/** @param {{ handle?: string | null, crm_do_not_contact?: boolean | null, crm_checked_at?: string | Date | null } | null | undefined} row */
export function mayContact(row) {
  if (!row || typeof row !== "object") return false;
  if (!row.handle) return false;
  if (row.crm_do_not_contact === true) return false;
  if (row.crm_do_not_contact === false) return true;
  return row.crm_checked_at != null;
}
/** The store's write lock (one key for every write: a page is small, a write takes milliseconds) and the longest wait for it. */
export const STORE_LOCK = 726650078;
export const LOCK_WAIT_MS = 2000;
/** A picture address written inside a longer text (a summary that quotes one): the PICTURE_ADDRESS rule of renidly/map.mjs, not anchored. */
export const PICTURE_IN_TEXT = /https?:\/\/(?:[^\s/?#]*licdn[^\s]*|[^\s?#]*\.(?:jpe?g|png|webp|gif)(?:[?#][^\s]*)?)/gi;
/** The record as stored: withoutPictures (keys and whole values), then every picture address inside a text removed. A search's fit
    (people-search contract) is not kept: it judges the person against that one search, and a record holds the person across searches. */
/** @overload @param {FoundRecord} v @returns {FoundRecord} */
/** @param {Json | undefined} v @returns {Json | undefined} */
export function clean(v) {
  /** @param {Json | undefined} x @returns {Json | undefined} */
  const inner = x =>
    typeof x === "string"
      ? x.replace(PICTURE_IN_TEXT, "")
      : Array.isArray(x)
        ? x.map(inner)
        : x && typeof x === "object"
          ? Object.fromEntries(Object.entries(x).map(([k, y]) => [k, inner(y)]))
          : x;
  const top =
    v && typeof v === "object" && !Array.isArray(v)
      ? Object.fromEntries(Object.entries(v).filter(([k]) => k !== "fit"))
      : v;
  return inner(withoutPictures(top));
}
/** @param {unknown} v */
const s = v => (typeof v === "string" && v.trim() ? v.trim() : null);
/** @overload @param {T[] | null | undefined} v @returns {T[]} @template T */
/** @overload @param {Json | undefined} v @returns {Json[]} */
/** @param {Json[] | Json | undefined} v */
function list(v) {
  return Array.isArray(v) ? v : [];
}

/** The words a person is searched by (D1): name, headline, job title, company, skills, summary, the experience's titles, companies and texts.
    Read from named fields only: a birth date, a birth year, a gender or a picture address is never read. */
/** @param {FoundRecord | null | undefined} p */
export function searchTextOf(p) {
  if (!p || typeof p !== "object") return "";
  const out = [
    s(p.name),
    s(p.headline),
    s(p.title),
    s(p.company),
    ...list(p.skills).map(x => (typeof x === "string" ? s(x) : s(x && x.name))),
    s(p.summary)
  ];
  for (const e of list(p.experience)) if (e && typeof e === "object") out.push(s(e.title), s(e.company), s(e.summary));
  for (const e of list(p.positions))
    if (e && typeof e === "object") out.push(s(e.title), s(e.company), s(e.description));
  /* a URL inside a free text (a summary) is not a word to search by: removed, so no picture address can reach the index */
  return out
    .filter(Boolean)
    .join(" \n ")
    .replace(/\bhttps?:\/\/\S+/gi, " ")
    .slice(0, 200000);
}
/** @param {FoundRecord | null | undefined} p */
const placeOf = p => s(p && p.location) ?? s(p && p.place && p.place.name) ?? null;
/** @param {FoundRecord | null | undefined} p */
const headlineOf = p => s(p && p.headline) ?? s(p && p.title) ?? null;
/** @param {FoundRecord | null | undefined} p */
const linkOf = p => {
  const l = s(p && p.linkedin);
  return l && /^https:\/\/[^/]*linkedin\.com\/in\//i.test(l) ? l : null;
};
/** @param {string | number | Date | null | undefined} at */
const iso = at => {
  const d = at ? new Date(at) : new Date();
  return Number.isNaN(d.getTime()) ? new Date().toISOString() : d.toISOString();
};
/** @param {string | number | Date | null | undefined} v */
const isoOrNull = v => (v == null ? null : new Date(v).toISOString());

/** @param {unknown} v @returns {v is { [k: string]: Json | undefined }} */
const isObj = v => !!v && typeof v === "object" && !Array.isArray(v);
/** An empty value never replaces a kept one. */
/** @param {Json | undefined} v @returns {boolean} */
export const isEmpty = v =>
  v == null ||
  (typeof v === "string" && !v.trim()) ||
  (Array.isArray(v) && !v.length) ||
  (isObj(v) && Object.values(v).every(isEmpty));
/** G1: an object laid over another field by field, at every depth: a nested object is merged, never replaced whole; a list or a text is
    replaced by a non-empty value when `newer`, else only where nothing is kept. */
/** @param {Json | undefined} base @param {{ [k: string]: Json | undefined }} add @param {boolean} newer @returns {{ [k: string]: Json | undefined }} */
function mergeObject(base, add, newer) {
  const out = isObj(base) ? { ...base } : {};
  for (const [k, v] of Object.entries(add)) {
    if (isEmpty(v)) continue;
    if (isObj(v) && isObj(out[k])) out[k] = mergeObject(out[k], v, newer);
    else if (newer || isEmpty(out[k])) out[k] = v;
  }
  return out;
}
/** F1, F2: `add` laid over `base` field by field. A non-empty value replaces when it is NEWER (a later time), or where base holds nothing;
    at the same time it only fills (so two records of one moment never take turns). */
/** @param {FoundRecord | null | undefined} base @param {string | null | undefined} baseAt @param {FoundRecord | null | undefined} add @param {string | null | undefined} addAt @returns {FoundRecord | null} */
export function mergeRecord(base, baseAt, add, addAt) {
  if (!add || typeof add !== "object") return base || null;
  const newer = !baseAt || !addAt || addAt > baseAt;
  const out = mergeObject(base, add, newer);
  return Object.keys(out).length ? out : base || null;
}
/** @type {("email" | "phone")[]} */
const PARTS = ["email", "phone"];
const partHasValue = (/** @type {"email" | "phone"} */ k, /** @type {Part} */ p) =>
  k === "email" ? !isEmpty(p.workEmail) : !isEmpty(p.phoneNumbers) || !isEmpty(p.phones);
/** F3: a part replaces the kept one only when it is at least as new AND holds an address or a number (or nothing was kept). */
/** @param {Contact | null | undefined} base @param {Contact | null | undefined} add @returns {Contact | null} */
export function mergeContact(base, add) {
  const out = base && typeof base === "object" ? { ...base } : {};
  for (const k of PARTS) {
    const p = add && add[k];
    if (!p || typeof p !== "object" || !p.at) continue;
    const cur = out[k];
    if (!cur) {
      out[k] = p;
      continue;
    }
    if (!partHasValue(k, p)) continue;
    if (!partHasValue(k, cur) || String(p.at) >= String(cur.at)) out[k] = p;
  }
  return Object.keys(out).length ? out : base || null;
}
/** The email and phone parts as stored: { email?, phone? }, each an object with its time `at`; another key is not kept. */
/** @param {Contact | null | undefined} parts @returns {Contact} */
export function partsOf(parts) {
  /** @type {Contact} */
  const out = {};
  if (parts && typeof parts === "object")
    for (const k of PARTS)
      if (parts[k] && typeof parts[k] === "object" && !Array.isArray(parts[k]) && parts[k].at) out[k] = clean(parts[k]);
  return out;
}
/** A run id (a uuid) or, for the older paths the backfill reads, the key of the document that held the person (x.people-raw.<id>, x.found.<k>). */
export const RUN_ID = /^[a-z0-9][a-z0-9._-]{0,99}$/;

/* ---- the rows ---- */
/** @type {Exclude<keyof Row, "gone" | "fresh">[]} */
const COLS = [
  "key",
  "handle",
  "linkedin_url",
  "vendor_ids",
  "short",
  "short_at",
  "full",
  "full_at",
  "full_vendor",
  "contact",
  "first_seen_at",
  "last_seen_at",
  "seen_count",
  "crm_person_id",
  "crm_link_basis",
  "crm_do_not_contact"
];
/** @param {Json | undefined} v @returns {string} */
const stable = v =>
  Array.isArray(v)
    ? `[${v.map(stable).join(",")}]`
    : v && typeof v === "object"
      ? `{${Object.keys(v)
          .sort()
          .map(k => `${JSON.stringify(k)}:${stable(v[k])}`)
          .join(",")}}`
      : JSON.stringify(v ?? null);
/* A column of a row read back, by its own name: a plain client keeps it (first_seen_at), the app's database gives it in camelCase
   (firstSeenAt, server/app/db/names.mjs). Read by the snake name alone, a row the store already held came back with no first_seen_at, and
   saving that person again (any vendor, the second time they were found) broke on the column's not-null rule. */
/** @param {Record<string, unknown>} r @param {string} k @returns {unknown} */
const col = (r, k) => (r[k] !== undefined ? r[k] : r[camelKey(k)]);
/** The column as text, or null. @param {Record<string, unknown>} r @param {string} k */
const colText = (r, k) => {
  const v = col(r, k);
  return typeof v === "string" ? v : null;
};
/** The column as an ISO time, or null. @param {Record<string, unknown>} r @param {string} k */
const colTime = (r, k) => {
  const v = col(r, k);
  return typeof v === "string" || typeof v === "number" || v instanceof Date ? isoOrNull(v) : null;
};
/** The column as a JSON object, or null. @param {Record<string, unknown>} r @param {string} k */
const colObj = (r, k) => {
  const v = col(r, k);
  return isObj(v) ? v : null;
};
/** @param {Record<string, unknown>} r @returns {Row} */
const fromDb = r => ({
  key: colText(r, "key") ?? "",
  handle: colText(r, "handle"),
  linkedin_url: colText(r, "linkedin_url"),
  vendor_ids: colObj(r, "vendor_ids") || {},
  short: colObj(r, "short"),
  short_at: colTime(r, "short_at"),
  full: colObj(r, "full"),
  full_at: colTime(r, "full_at"),
  full_vendor: colText(r, "full_vendor"),
  contact: colObj(r, "contact"),
  first_seen_at: colTime(r, "first_seen_at"),
  last_seen_at: colTime(r, "last_seen_at"),
  seen_count: typeof col(r, "seen_count") === "number" ? Number(col(r, "seen_count")) : 0,
  crm_person_id: colText(r, "crm_person_id"),
  crm_link_basis: colText(r, "crm_link_basis"),
  crm_do_not_contact:
    col(r, "crm_do_not_contact") === true ? true : col(r, "crm_do_not_contact") === false ? false : null
});
/** @param {Row} r */
const sig = r => stable(COLS.map(c => r[c]));
/** @param {Row} r @param {string} v */
const idsOf = (r, v) => list(r.vendor_ids && r.vendor_ids[v]);
/** @param {Row} r @param {string | null | undefined} v @param {Json} id */
const addId = (r, v, id) => {
  if (!v || !id) return;
  const cur = idsOf(r, v);
  if (!cur.includes(id)) r.vendor_ids = { ...r.vendor_ids, [v]: [...cur, id] };
};
/** @param {string | null | undefined} a @param {string | null | undefined} b */
const minIso = (a, b) => (!a ? b : !b ? a : a < b ? a : b);
/** @param {string | null | undefined} a @param {string | null | undefined} b */
const maxIso = (a, b) => (!a ? b : !b ? a : a > b ? a : b);

/** Joins row `b` into row `a` (F4): ids, records and parts by the rules above, seen dates, CRM link. */
/** @param {Row} a @param {Row} b */
function join(a, b) {
  for (const [v, ids] of Object.entries(b.vendor_ids || {})) for (const id of list(ids)) addId(a, v, id);
  a.linkedin_url = a.linkedin_url || b.linkedin_url;
  const [o1, o2] =
    (a.short_at || "") >= (b.short_at || "") ? [b, a] : [a, b]; /* the older first, the newer laid over it */
  a.short = mergeRecord(mergeRecord(null, null, o1.short, o1.short_at), o1.short_at, o2.short, o2.short_at);
  a.short_at = maxIso(a.short_at, b.short_at);
  const [f1, f2] = (a.full_at || "") >= (b.full_at || "") ? [b, a] : [a, b];
  const vendor = f2.full ? f2.full_vendor : f1.full_vendor;
  a.full = mergeRecord(mergeRecord(null, null, f1.full, f1.full_at), f1.full_at, f2.full, f2.full_at);
  a.full_at = maxIso(a.full_at, b.full_at);
  a.full_vendor = a.full ? vendor : null;
  a.contact = mergeContact(mergeContact(null, b.contact), a.contact);
  a.first_seen_at = minIso(a.first_seen_at, b.first_seen_at);
  a.last_seen_at = maxIso(a.last_seen_at, b.last_seen_at);
  if (!a.crm_person_id && b.crm_person_id) {
    a.crm_person_id = b.crm_person_id;
    a.crm_link_basis = b.crm_link_basis;
    a.crm_do_not_contact = b.crm_do_not_contact;
  }
}

const LOAD_SQL = `select key, handle, linkedin_url, vendor_ids, short, short_at, "full", full_at, full_vendor, contact, first_seen_at, last_seen_at, seen_count,
  crm_person_id, crm_link_basis, crm_do_not_contact from found_person
  where key = any($1::text[]) or handle = any($2::text[]) or key in (select g.key from unnest($3::jsonb[]) p join found_person g on g.vendor_ids @> p)`;
const UPSERT_SQL = `insert into found_person as f (key, handle, linkedin_url, vendor_ids, name, headline, place, short, short_at, "full", full_at, full_vendor, contact,
  first_seen_at, last_seen_at, seen_count, crm_person_id, crm_link_basis, crm_do_not_contact, search_text)
select x.key, x.handle, x.linkedin_url, x.vendor_ids, x.name, x.headline, x.place, x.short, x.short_at, x."full", x.full_at, x.full_vendor, x.contact,
  x.first_seen_at, x.last_seen_at, x.seen_count, x.crm_person_id, x.crm_link_basis, x.crm_do_not_contact, to_tsvector('simple', coalesce(x.txt, ''))
from jsonb_to_recordset($1::jsonb) as x(key text, handle text, linkedin_url text, vendor_ids jsonb, name text, headline text, place text, short jsonb, short_at timestamptz,
  "full" jsonb, full_at timestamptz, full_vendor text, contact jsonb, first_seen_at timestamptz, last_seen_at timestamptz, seen_count int, crm_person_id text,
  crm_link_basis text, crm_do_not_contact boolean, txt text)
on conflict (key) do update set handle = excluded.handle, linkedin_url = excluded.linkedin_url, vendor_ids = excluded.vendor_ids, name = excluded.name,
  headline = excluded.headline, place = excluded.place, short = excluded.short, short_at = excluded.short_at, "full" = excluded."full", full_at = excluded.full_at,
  full_vendor = excluded.full_vendor, contact = excluded.contact, first_seen_at = excluded.first_seen_at, last_seen_at = excluded.last_seen_at,
  crm_person_id = excluded.crm_person_id, crm_link_basis = excluded.crm_link_basis, crm_do_not_contact = excluded.crm_do_not_contact,
  search_text = excluded.search_text`;
const MOVE_SQL = `with m as (select * from unnest($1::text[], $2::text[]) as m(from_key, to_key)),
  ins as (insert into found_person_source (person_key, run_id, vendor, search_key, need_id, by_user, found_at, place_in_run)
    select m.to_key, s.run_id, s.vendor, s.search_key, s.need_id, s.by_user, s.found_at, s.place_in_run from found_person_source s join m on s.person_key = m.from_key
    on conflict (person_key, run_id) do nothing returning 1)
  select count(*)::int as n from ins`;
const SOURCE_SQL = `insert into found_person_source (person_key, run_id, vendor, search_key, need_id, by_user, found_at, place_in_run)
  select x.person_key, x.run_id, x.vendor, x.search_key, x.need_id, x.by_user, x.found_at, x.place_in_run
  from jsonb_to_recordset($1::jsonb) as x(person_key text, run_id text, vendor text, search_key text, need_id text, by_user text, found_at timestamptz, place_in_run int, if_none boolean)
  where not (x.if_none and exists (select 1 from found_person_source o where o.person_key = x.person_key))
  on conflict (person_key, run_id) do nothing returning person_key`;
const RECOUNT_SQL = `update found_person f set seen_count = c.n, first_seen_at = c.fa, last_seen_at = c.la
  from (select person_key, count(*)::int as n, min(found_at) as fa, max(found_at) as la from found_person_source where person_key = any($1::text[]) group by person_key) c
  where f.key = c.person_key and (f.seen_count, f.first_seen_at, f.last_seen_at) is distinct from (c.n, c.fa, c.la) returning f.key`;

/** Runs fn(tx) under the store's lock: in its own transaction, or in the caller's (inTransaction). */
/** @template T @param {FoundDb} db @param {boolean} inTransaction @param {(tx: Queryable) => Promise<T>} fn @returns {Promise<T>} */
async function locked(db, inTransaction, fn) {
  const take = async (/** @type {Queryable} */ tx) => {
    await tx.query("select set_config('lock_timeout', $1, true), pg_advisory_xact_lock($2)", [
      `${LOCK_WAIT_MS}ms`,
      STORE_LOCK
    ]);
    return fn(tx);
  };
  if (inTransaction) return take(db);
  if (typeof db.transaction === "function") return db.transaction(take);
  await db.query("begin");
  try {
    const r = await take(db);
    await db.query("commit");
    return r;
  } catch (e) {
    try {
      await db.query("rollback");
    } catch {
      /* the first error is the one */
    }
    throw e;
  }
}

/** finds: [{ vendor|null, vendorId|null, handle|null, linkedin|null, short?, full?, parts?, at, source?: { runId, searchKey, needId, byUser, place, ifNone } }]. */
/** @param {FoundDb} db @param {Find[]} finds @param {{ inTransaction?: boolean }} opts */
async function writeFinds(db, finds, opts) {
  return locked(db, opts.inTransaction === true, async tx => {
    const keys = new Set(),
      handles = new Set(),
      probes = [];
    for (const f of finds) {
      if (f.handle) {
        keys.add(`li:${f.handle}`);
        handles.add(f.handle);
      }
      if (f.vendor && f.vendorId) {
        keys.add(`${f.vendor}:${f.vendorId}`);
        probes.push(JSON.stringify({ [f.vendor]: [f.vendorId] }));
      }
    }
    const loaded = (await tx.query(LOAD_SQL, [[...keys], [...handles], probes])).rows.map(fromDb);
    const rows = new Map(loaded.map(r => [r.key, r])),
      before = new Map(loaded.map(r => [r.key, sig(r)]));
    const alive = () => [...rows.values()].filter(r => !r.gone);
    /** @type {[string, Row][]} */
    const moves = [];
    /** @type {(Source & { row: Row, vendor: string, at: string | null })[]} */
    const pending = [];
    /** @param {Row} r @returns {Row} */
    const resolve = r => {
      while (r.gone) r = r.gone;
      return r;
    };
    /* a run that already brought the person: its own time stands (the same run twice is the same sighting, not a newer one) */
    const runs = [...new Set(finds.flatMap(f => (f.source ? [f.source.runId] : [])))];
    const seenRun = new Map(
      runs.length && rows.size
        ? (
            await tx.query(
              "select person_key, run_id, found_at from found_person_source where person_key = any($1::text[]) and run_id = any($2::text[])",
              [[...rows.keys()], runs]
            )
          ).rows.map(x => [`${col(x, "person_key")} ${col(x, "run_id")}`, colTime(x, "found_at")])
        : []
    );
    for (const f0 of finds) {
      let f = f0;
      const { vendor, vendorId } = f;
      const byId =
        vendor && vendorId
          ? alive()
              .filter(r => idsOf(r, vendor).includes(vendorId))
              .sort((a, b) => (a.key < b.key ? -1 : 1))
          : [];
      let t;
      if (f.handle) {
        t = alive().find(r => r.handle === f.handle) || null;
        if (!t) {
          t = { key: `li:${f.handle}`, handle: f.handle, vendor_ids: {}, seen_count: 0, fresh: true };
          rows.set(t.key, t);
        }
        for (const o of byId)
          if (o !== t && !o.handle) {
            join(t, o);
            o.gone = t;
            if (!o.fresh) moves.push([o.key, t]);
          }
      } else {
        t = byId[0] || null;
        if (!t) {
          t = { key: `${f.vendor}:${f.vendorId}`, handle: null, vendor_ids: {}, seen_count: 0, fresh: true };
          rows.set(t.key, t);
        }
      }
      const was = f.source && seenRun.get(`${t.key} ${f.source.runId}`);
      if (was) f = { ...f, at: was };
      addId(t, f.vendor, f.vendorId);
      t.linkedin_url = t.linkedin_url || f.linkedin || null;
      /* a value's time moves only when the value changed; the seen dates only with a sighting (or a new row) */
      if (f.short) {
        const was = stable(t.short);
        t.short = mergeRecord(t.short, t.short_at, f.short, f.at);
        if (stable(t.short) !== was) t.short_at = maxIso(t.short_at, f.at);
      }
      if (f.full) {
        const was = stable(t.full);
        t.full = mergeRecord(t.full, t.full_at, f.full, f.at);
        if (stable(t.full) !== was) {
          if (!t.full_at || (f.at != null && f.at >= t.full_at)) t.full_vendor = f.vendor || t.full_vendor;
          t.full_at = maxIso(t.full_at, f.at);
        }
      }
      if (f.parts && Object.keys(f.parts).length) t.contact = mergeContact(t.contact, f.parts);
      /*
         Before, a need add with no new source row moved them here and the count put them back: "people updated 1" on a second backfill */
      if (t.fresh) {
        t.first_seen_at = minIso(t.first_seen_at, f.at);
        t.last_seen_at = maxIso(t.last_seen_at, f.at);
      }
      if (f.source) pending.push({ row: t, ...f.source, vendor: f.vendor || "unknown", at: f.at });
    }
    /* write: the rows that changed, then the moved source rows, the removed rows, the new source rows, the counts */
    const out = alive().filter(r => r.fresh || sig(r) !== before.get(r.key));
    const recs = out.map(r => {
      const rec = r.full || r.short || {};
      const base = r.full ? { ...(r.short || {}), ...r.full } : rec;
      return {
        ...Object.fromEntries(COLS.map(c => [c, r[c] ?? null])),
        seen_count: r.seen_count ?? 0,
        name: s(base.name),
        headline: headlineOf(base),
        place: placeOf(base),
        txt: searchTextOf(base)
      };
    });
    if (recs.length) await tx.query(UPSERT_SQL, [JSON.stringify(recs)]);
    const touched = new Set(out.map(r => r.key));
    if (moves.length) {
      const from = moves.map(([k]) => k),
        to = moves.map(([, t]) => resolve(t).key);
      await tx.query(MOVE_SQL, [from, to]);
      await tx.query("delete from found_person_source where person_key = any($1::text[])", [from]);
      await tx.query("delete from found_person where key = any($1::text[])", [from]);
      to.forEach(k => touched.add(k));
    }
    let sources = 0;
    if (pending.length) {
      const src = pending.map(p => ({
        person_key: resolve(p.row).key,
        run_id: p.runId,
        vendor: p.vendor,
        search_key: p.searchKey ?? null,
        need_id: p.needId ?? null,
        by_user: p.byUser ?? null,
        found_at: p.at,
        place_in_run: Number.isInteger(p.place) ? p.place : null,
        if_none: p.ifNone === true
      }));
      const r = await tx.query(SOURCE_SQL, [JSON.stringify(src)]);
      sources = r.rows.length;
      for (const x of r.rows) touched.add(colText(x, "person_key") ?? "");
    }
    /** @type {Rows<{ key: string }>} */
    const recountAnswer = touched.size ? await tx.query(RECOUNT_SQL, [[...touched]]) : { rows: [], rowCount: 0 };
    const recounted = recountAnswer.rows.map(x => x.key);
    const inserted = out.filter(r => r.fresh).map(r => r.key);
    const updated = new Set([
      ...out.filter(r => !r.fresh).map(r => r.key),
      ...recounted.filter(k => !inserted.includes(k)),
      ...moves.map(([, t]) => resolve(t).key).filter(k => !inserted.includes(k))
    ]);
    return {
      inserted: inserted.length,
      updated: updated.size,
      sources,
      people: new Set(finds.map((f, i) => i)).size,
      removed: moves.length
    };
  });
}

/** What savePage is given: the run's page. @typedef {{ runId: string, vendor: string | null, people: Json[], places?: (number | null)[] | null,
      at?: string | number | Date | null, searchKey?: string | null, needId?: string | null, userId?: string | number | null,
      sighting?: string, schemaReady?: boolean, inTransaction?: boolean }} PageArgs */
/** What saveFull is given: a full profile and/or its parts. @typedef {{ vendor: string, personId?: string | null, handle?: string | null,
      record?: FoundRecord | null, parts?: Contact | null, at?: string | number | Date | null, schemaReady?: boolean, inTransaction?: boolean }} FullArgs */
/** @param {PageArgs} a */
function checkPage(a) {
  if (!a || typeof a !== "object") throw new TypeError("savePage needs { runId, vendor, people }");
  if (typeof a.runId !== "string" || !RUN_ID.test(a.runId))
    throw new TypeError("savePage: runId is a run id or a document key (a to z, 0 to 9, dot, dash, underscore)");
  if (a.vendor !== null && (typeof a.vendor !== "string" || !VENDOR.test(a.vendor)))
    throw new TypeError("savePage: vendor is a to z, 0 to 9, dash (or null: no vendor named)");
}

/** The finds of a page, and the people left out (no identity). vendor null: a person kept by its handle only, no vendor id filed (F8 c). */
/** @param {string | null} vendor @param {Json[]} people @param {(number | null)[] | null} [places] @param {string | null} [at] @param {Omit<Source, "place"> | null} [source] */
export function pageFinds(vendor, people, places = null, at = null, source = null) {
  /** @type {Find[]} */
  const finds = [];
  const skipped = { "no-identity": 0, "not-a-person": 0 };
  list(people).forEach((p, i) => {
    if (!p || typeof p !== "object" || Array.isArray(p)) {
      skipped["not-a-person"] += 1;
      return;
    }
    const id = vendor
      ? identityOf(vendor, p)
      : { handle: handleOfValue(p.handle) ?? handleOfValue(p.linkedin) ?? null, vendor: null, vendorId: null };
    if (!id.handle && !(id.vendor && id.vendorId)) {
      skipped["no-identity"] += 1;
      return;
    }
    const c = clean(p);
    finds.push({
      vendor: id.vendor,
      vendorId: id.vendorId,
      handle: id.handle,
      linkedin: linkOf(c),
      short: c,
      at,
      source: source ? { ...source, place: places ? places[i] : i } : null
    });
  });
  return { finds, skipped };
}

/** A page of found people. -> { people, inserted, updated, sources, skipped: { code: n } }. Throws on a database failure.
    a.sighting: "always" (default: a source row per person and run) or "if-none" (a source row only for a person with none: a need add). */
/** @param {FoundDb} db @param {PageArgs} a */
export async function savePage(db, a) {
  checkPage(a);
  const at = iso(a.at);
  const { finds, skipped } = pageFinds(a.vendor, a.people, a.places || null, at, {
    runId: a.runId,
    searchKey: a.searchKey ?? null,
    needId: a.needId ?? null,
    byUser: a.userId == null ? null : String(a.userId),
    ifNone: a.sighting === "if-none"
  });
  if (!finds.length) return { people: 0, inserted: 0, updated: 0, sources: 0, skipped };
  if (!a.schemaReady) await ensureFoundSchema(db); /* once per database object; no statement after the first success */
  const r = await writeFinds(db, finds, a);
  return { people: finds.length, inserted: r.inserted, updated: r.updated, sources: r.sources, skipped };
}

/** A full profile (record: the mapped full person) and/or its parts. -> { saved, inserted, updated } or { saved: 0, skipped: <code> }. */
/** @param {FoundDb} db @param {FullArgs} a */
export async function saveFull(db, a) {
  if (!a || typeof a !== "object") throw new TypeError("saveFull needs { vendor, personId, record?, parts? }");
  if (typeof a.vendor !== "string" || !VENDOR.test(a.vendor))
    throw new TypeError("saveFull: vendor is a to z, 0 to 9, dash");
  const rec = a.record && typeof a.record === "object" && !Array.isArray(a.record) ? clean(a.record) : null;
  const parts = partsOf(a.parts);
  if (!rec && !Object.keys(parts).length) return { saved: 0, inserted: 0, updated: 0, skipped: "nothing-to-store" };
  const id = identityOf(a.vendor, rec || {}, { id: a.personId ?? (rec && rec.id), handle: a.handle });
  if (!id.key) return { saved: 0, inserted: 0, updated: 0, skipped: "no-identity" };
  if (!a.schemaReady) await ensureFoundSchema(db);
  const r = await writeFinds(
    db,
    [
      {
        vendor: id.vendor,
        vendorId: id.vendorId,
        handle: id.handle,
        linkedin: rec ? linkOf(rec) : null,
        full: rec,
        parts,
        at: iso(a.at)
      }
    ],
    a
  );
  return { saved: r.inserted + r.updated ? 1 : 0, inserted: r.inserted, updated: r.updated ? 1 : 0 };
}

/** Throws on a failure (55P03 when the wait gave up). */
export async function holdsFull(/** @type {Database} */ db, /** @type {string} */ key) {
  const read = async (/** @type {Queryable} */ tx) => {
    await tx.query("select set_config('lock_timeout', $1, true)", [`${LOCK_WAIT_MS}ms`]);
    const t = await tx.query("select to_regclass('public.found_person') is not null as t");
    if (!t.rows[0].t) return false;
    return (await tx.query('select 1 from found_person where key = $1 and "full" is not null', [key])).rows.length > 0;
  };
  if (typeof db.transaction === "function") return db.transaction(read);
  await db.query("begin");
  try {
    const r = await read(db);
    await db.query("commit");
    return r;
  } catch (e) {
    try {
      await db.query("rollback");
    } catch {
      /* the first error is the one */
    }
    throw e;
  }
}

/** Whether both tables of the found store exist on this database. */
export async function tablesExist(/** @type {Database} */ db) {
  const r = await db.query(
    "select to_regclass('public.found_person') is not null as a, to_regclass('public.found_person_source') is not null as b"
  );
  return !!(r.rows[0] && r.rows[0].a && r.rows[0].b);
}
