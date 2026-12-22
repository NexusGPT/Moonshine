/* if not exists`, read by its statementsOf, under one advisory lock). They are in
   no migration. ensureFoundSchema(db) runs the statements once per database object, before the first write of savePage or saveFull
   (store.mjs) and by the backfill; a failure is not remembered, so the next call tries again. A failure is thrown to the caller: the hooks
   (hooks.mjs) catch it, log it without person data and count it, so a run or a paid read never fails by it.
   To undo by hand: server/app/found/drop.sql (never run by code). Additive only: nothing existing is altered, renamed or dropped.
   Never stored: a picture address anywhere; a birth date, a birth year or a gender outside `short` and `full` (where the mapped record
   carries them as today). `search_text` never holds any of the four. */

/** @import { Database, Queryable } from "../db/database.mjs" */
/** What the found store writes through: a database (it has `transaction`), or a pg client (it has not: the store sends begin and commit itself).
    @typedef {Queryable & Partial<Pick<Database, "transaction">>} FoundDb */
import { statementsOf } from "../crm-copy/schema.mjs";

export const FOUND_TABLES = ["found_person", "found_person_source"];

export const FOUND_SQL = `-- The found store: two new tables. Nothing existing is changed or dropped.
create table if not exists found_person (
  key              text primary key,
  handle           text,
  linkedin_url     text,
  vendor_ids       jsonb not null default '{}'::jsonb,
  name             text,
  headline         text,
  place            text,
  short            jsonb,
  short_at         timestamptz,
  "full"           jsonb,
  full_at          timestamptz,
  full_vendor      text,
  contact          jsonb,
  first_seen_at    timestamptz not null default now(),
  last_seen_at     timestamptz not null default now(),
  seen_count       integer not null default 0,
  crm_person_id  text,
  crm_link_basis text,
  -- round 3 (F6): true when ANY CRM person with this handle is marked "do not contact", false when one holds it and none is marked.
  -- round 4 (G3): null means NOT CHECKED YET when crm_checked_at is null, and "no CRM person holds the handle" after a check.
  -- Read it only through store.mjs mayContact(row), which answers false for true and for not checked.
  crm_do_not_contact boolean,
  -- round 4 (G3): when a link run last checked this row against the CRM copy; null: never checked
  crm_checked_at timestamptz,
  search_text      tsvector not null default ''::tsvector,
  -- the app's convention for its tables: id (here the key) and sample (true for an invented row)
  id               text generated always as (key) stored,
  sample           boolean not null default false,
  constraint found_person_key_shape check (key ~ '^[a-z][a-z0-9-]{0,19}:.+$'),
  constraint found_person_handle_lower check (handle is null or handle = lower(handle)),
  constraint found_person_li_key check (left(key, 3) <> 'li:' or handle is not null),
  constraint found_person_seen_count check (seen_count >= 0),
  constraint found_person_vendor_ids_object check (jsonb_typeof(vendor_ids) = 'object'),
  constraint found_person_crm_basis check ((crm_person_id is null) = (crm_link_basis is null)),
  constraint found_person_crm_mark check ((crm_person_id is null) = (crm_do_not_contact is null))
);
create index if not exists found_person_handle on found_person (handle);
create index if not exists found_person_search_text on found_person using gin (search_text);
create index if not exists found_person_last_seen_at on found_person (last_seen_at);
create index if not exists found_person_crm_person_id on found_person (crm_person_id);
-- the identity rule looks a person up by a vendor's id first (D2): vendor_ids @> {"<vendor>": "<id>"}
create index if not exists found_person_vendor_ids on found_person using gin (vendor_ids jsonb_path_ops);
create table if not exists found_person_source (
  person_key   text not null references found_person (key),
  run_id       text not null,
  vendor       text not null,
  search_key   text,
  need_id      text,
  by_user      text,
  found_at     timestamptz not null default now(),
  place_in_run integer,
  id           text generated always as (person_key || ' ' || run_id) stored,
  sample       boolean not null default false,
  primary key (person_key, run_id)
);
create index if not exists found_person_source_run_id on found_person_source (run_id);
-- round 4 (G2): the columns added after round 2, for a table an earlier round made (additive only)
alter table found_person add column if not exists crm_do_not_contact boolean;
alter table found_person add column if not exists crm_checked_at timestamptz;
`;

const LOCK_KEY = 726650077; /* one advisory lock: two processes never create the tables at the same time */

/** Runs the statements on one open client or transaction, under the lock (the caller holds the transaction). No memory. */
export async function applyFoundSchema(/** @type {Queryable} */ tx) {
  await tx.query("select pg_advisory_xact_lock($1)", [LOCK_KEY]);
  for (const statement of statementsOf(FOUND_SQL)) await tx.query(statement);
}

/** @type {WeakMap<FoundDb, Promise<void>>} */
const ready = new WeakMap();
/** F8 a: a writer waits at most 2 s for the schema's lock (the backfill holds it for its whole transaction): then 55P03, a counted miss. */
const WAIT_SQL = "select set_config('lock_timeout', '2000ms', true)";
/** Makes the two tables when absent. Once per database object (an app database with `transaction`, or a pg client); a failure is not
    remembered, so the next call tries again. */
export function ensureFoundSchema(/** @type {FoundDb} */ db) {
  let p = ready.get(db);
  if (!p) {
    p = (
      typeof db.transaction === "function"
        ? db.transaction(async tx => {
            await tx.query(WAIT_SQL);
            await applyFoundSchema(tx);
          })
        : (async () => {
            await db.query("begin");
            try {
              await db.query(WAIT_SQL);
              await applyFoundSchema(db);
              await db.query("commit");
            } catch (e) {
              try {
                await db.query("rollback");
              } catch {
                /* the first error is the one */
              }
              throw e;
            }
          })()
    ).catch(e => {
      ready.delete(db);
      throw e;
    });
    ready.set(db, p);
  }
  return p;
}
