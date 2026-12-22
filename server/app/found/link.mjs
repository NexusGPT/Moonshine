/* found-store D5: the same person in the CRM copy. linkCrm(db) sets crm_person_id and crm_link_basis on every found person whose
   handle equals the LinkedIn handle of a CRM person (crm_person), by the SAME comparison the find-similar route uses for its "do not
   contact" refusal: the expression is cut out of similar.mjs ALLOWED_SQL (with matchLinkSql of crm-copy/person-linkedin.mjs inside it),
   not written again here. The CALLER passes those two functions in: this file imports neither, because the guard L9 of
   crm-copy/person-linkedin.test.mjs (lines 219 to 248) refuses any module outside its list that reaches person-linkedin.mjs or imports
   ALLOWED_SQL (a test file is outside its scan). A "do not contact" CRM person is linked too and is named in the answer with doNotContact: true.
   Basis: "crm-link" (the CRM's own link) or "file-link" (the link kept from the person's files, @server/person-linkedin.*). The mark is written ON the found record, crm_do_not_contact:
   true when ANY CRM person with the handle is marked, false when none is, set again on every run (both ways). The linked CRM person: the
   lowest id among the marked ones when one is marked, else the lowest id, so that a reader who follows crm_person_id also meets the mark.
   Writes only found_person (under the store's lock). Never logs. */

/** @import { Queryable, Rows } from "../db/database.mjs" */
/** @import { FoundDb } from "./schema.mjs" */
/** The two functions the caller hands in (either may be missing: the call refuses then).
    @typedef {{ ALLOWED_SQL?: (all: boolean, withState: boolean) => string, matchLinkSql?: (column: string, id: string) => string }} Rule */
/** A CRM person's line: its link text, id, whether the link is its own, and its mark. @typedef {{ link: string, id: string, own: boolean, dnc: boolean }} CrmLine */
/** What the write answers, a line per linked found person.
    @typedef {{ key: string, crm_person_id: string, crm_link_basis: string, dnc: boolean, changed: boolean }} LinkedRow */
import { ensureFoundSchema } from "./schema.mjs";
import { handleOfValue, handleSql } from "./identity.mjs";
import { STORE_LOCK, LOCK_WAIT_MS } from "./store.mjs";

/** The handle expression of the CRM person `b`, cut out of ALLOWED_SQL (similar.mjs) with matchLinkSql (person-linkedin.mjs) inside.
    Throws when ALLOWED_SQL no longer holds it (the two must stay one comparison). */
/** @param {Rule} rule @param {boolean} [withState] */
export function crmHandleSql({ ALLOWED_SQL, matchLinkSql }, withState = true) {
  if (typeof ALLOWED_SQL !== "function" || typeof matchLinkSql !== "function")
    throw new TypeError("linkCrm needs ALLOWED_SQL of similar.mjs and matchLinkSql of person-linkedin.mjs");
  const all = ALLOWED_SQL(true, withState);
  const inner = withState ? matchLinkSql("b.linkedin_url", "b.id") : "b.linkedin_url";
  const want = handleSql(inner);
  if (!all.includes(want)) throw new Error("the CRM link comparison of similar.mjs ALLOWED_SQL was not found");
  return want;
}

/** The CRM link of person `b`, by matchLinkSql, checked to be the one inside ALLOWED_SQL (the find-similar route's basis). */
/** @param {Rule} rule @param {boolean} [withState] */
export function crmLinkSql({ ALLOWED_SQL, matchLinkSql }, withState = true) {
  crmHandleSql({ ALLOWED_SQL, matchLinkSql }, withState);
  return withState && matchLinkSql ? matchLinkSql("b.linkedin_url", "b.id") : "b.linkedin_url";
}

/** One line per handle of the CRM: { h, id, basis, dnc } (pure; the rule of the linked id above). */
/** @param {CrmLine[]} rows */
export function crmByHandle(rows) {
  /** @type {Map<string, CrmLine[]>} */
  const by = new Map();
  for (const r of rows) {
    const h = handleOfValue(r.link);
    if (!h) continue;
    const same = by.get(h) ?? [];
    by.set(h, same);
    same.push(r);
  }
  return [...by].map(([h, list]) => {
    const sorted = list.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)),
      marked = sorted.filter(x => x.dnc === true);
    const pick = marked[0] || sorted[0];
    return { h, id: pick.id, basis: pick.own ? "crm-link" : "file-link", dnc: marked.length > 0 };
  });
}

const WRITE_SQL = `with x as (select * from jsonb_to_recordset($1::jsonb) as x(h text, id text, basis text, dnc boolean)),
up as (
  update found_person f set crm_person_id = x.id, crm_link_basis = x.basis, crm_do_not_contact = x.dnc
  from x where f.handle = x.h and (f.crm_person_id, f.crm_link_basis, f.crm_do_not_contact) is distinct from (x.id, x.basis, x.dnc)
  returning f.key
)
select f.key, x.id as crm_person_id, x.basis as crm_link_basis, x.dnc, (f.key in (select key from up)) as changed
from found_person f join x on f.handle = x.h`;
/* G3 (N4b): a row whose CRM person no longer holds its handle loses the link and the mark; every row is marked checked at this run */
const CLEAR_SQL = `update found_person f set crm_person_id = null, crm_link_basis = null, crm_do_not_contact = null
  where f.crm_person_id is not null and not (coalesce(f.handle, '') = any($1::text[])) returning f.key`;
const CHECKED_SQL = "update found_person set crm_checked_at = $1::timestamptz";

/** linkCrm(db, { ALLOWED_SQL, matchLinkSql }) -> { linked, changed, doNotContact, people: [{ key, crmPersonId, basis, doNotContact, changed }] };
    { skipped: "no-crm-copy" } with no crm_person. db: a pg client or the app's database (with transaction). */
/** @param {FoundDb} db @param {Rule} rule */
export async function linkCrm(db, rule) {
  crmHandleSql(rule || {}); /* refuses before any statement when the comparison is not given */
  /** @type {Rows<{ crm: boolean, state: boolean }>} */
  const t = await db.query(
    "select to_regclass('public.crm_person') is not null as crm, to_regclass('public.app_state') is not null as state"
  );
  if (!t.rows[0] || !t.rows[0].crm)
    return { linked: 0, changed: 0, doNotContact: 0, people: [], skipped: "no-crm-copy" };
  await ensureFoundSchema(db);
  const link = crmLinkSql(rule, t.rows[0].state === true);
  /** @type {Rows<CrmLine>} */
  const crmAnswer =
    await db.query(`select b.id, coalesce(b.do_not_contact, false) as dnc, nullif(btrim(b.linkedin_url), '') is not null as own, ${link} as link
    from crm_person b where ${link} is not null`);
  const lines = crmByHandle(crmAnswer.rows);
  const run = async (/** @type {Queryable} */ tx) => {
    await tx.query("select set_config('lock_timeout', $1, true), pg_advisory_xact_lock($2)", [
      `${LOCK_WAIT_MS}ms`,
      STORE_LOCK
    ]);
    const cleared = await tx.query(CLEAR_SQL, [lines.map(x => x.h)]);
    /** @type {Rows<LinkedRow> & { cleared?: number }} */
    const w = await tx.query(WRITE_SQL, [JSON.stringify(lines)]);
    await tx.query(CHECKED_SQL, [new Date().toISOString()]);
    w.cleared = cleared.rows.length;
    return w;
  };
  let r;
  if (typeof db.transaction === "function") r = await db.transaction(run);
  else {
    await db.query("begin");
    try {
      r = await run(db);
      await db.query("commit");
    } catch (e) {
      try {
        await db.query("rollback");
      } catch {
        /* first error */
      }
      throw e;
    }
  }
  const people = r.rows.map(x => ({
    key: x.key,
    crmPersonId: x.crm_person_id,
    basis: x.crm_link_basis,
    doNotContact: x.dnc === true,
    changed: x.changed === true
  }));
  return {
    linked: people.length,
    changed: people.filter(p => p.changed).length,
    doNotContact: people.filter(p => p.doNotContact).length,
    cleared: r.cleared || 0,
    people
  };
}
