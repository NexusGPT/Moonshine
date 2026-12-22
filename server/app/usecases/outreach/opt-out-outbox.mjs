/* The do-not-contact outbox: each "said no" this app records, kept from the moment it is set until the messaging service has it on the
   team's own do-not-contact list (schedule/opt-outs.mjs delivers it). Append-only: one entry per LinkedIn handle, added once and never
   removed, whatever later happens to the record that set it (a conversation reopened, a rule taken off, a CRM mark lifted). Only its
   delivery moves: waiting, then sent, or parked after the service refused it PARK_AFTER times.
   Written where a "no" is set: a conversation closed as said no (usecases/inbox/close-thread.mjs) and a firm rule of contact on a person
   (usecases/team/add-rule-of-contact.mjs, in the rule's own transaction); the job also adds each "no" it reads at each tick (the CRM's
   mark, which only its sync changes, and any "no" older than this outbox).
   One app_state row, OUTBOX_KEY { entries: { <handle>: { at, why, state, tries, nextAt, sentAt?, parkedAt?, reason? } } }; a key starting
   "@" never reaches the screens' state (routes/v3/state.mjs). Each entry is written on its own (jsonb_set), so a write site and the job
   never overwrite each other's entries.
   shortcut: one row holds every entry (about 200 bytes each); move it to a table of its own past some thousands of people said no. */

/** @import { Queryable, Rows } from "../../db/database.mjs" */
/** One "no" of the outbox, by LinkedIn handle.
    @typedef {{ at: string, why: string, state: string, tries: number, nextAt: string | null, list?: string, sentAt?: string, parkedAt?: string, reason?: string }} Entry */
import { handleOfValue } from "../../found/identity.mjs";

export const OUTBOX_KEY = "@server/opt-outs";
/* the row's entries, made when the row has none, so jsonb_set always has its parent */
const ENTRIES = "(value || jsonb_build_object('entries', coalesce(value->'entries', '{}'::jsonb)))";
const ENSURE = `insert into app_state (key, value, updated_by) values ($1, '{"entries": {}}'::jsonb, $2) on conflict (key) do nothing`;
const ADD = `update app_state set value = jsonb_set(${ENTRIES}, array['entries', $2::text], $3::jsonb, true), updated_at = now(), updated_by = $4
  where key = $1 and not coalesce(value->'entries' ? $2::text, false)`;
const SET = `update app_state set value = jsonb_set(${ENTRIES}, array['entries', $2::text], $3::jsonb, true), updated_at = now(), updated_by = $4
  where key = $1`;
const iso = (/** @type {Date | string} */ d) => new Date(d).toISOString();

/** Record one "no" at the person's LinkedIn address: true when it is new, false when the outbox has it already or the address has no
    handle. `db` may be a transaction. */
/** @param {Queryable} db @param {{ url: string | null | undefined, why: string, at?: Date | string, by?: string }} args */
export async function recordSaidNo(db, { url, why, at = new Date(), by = "app" }) {
  const h = handleOfValue(url);
  if (!h) return false;
  await db.query(ENSURE, [OUTBOX_KEY, by]);
  const r = await db.query(ADD, [
    OUTBOX_KEY,
    h,
    JSON.stringify({ at: iso(at), why, state: "waiting", tries: 0, nextAt: null }),
    by
  ]);
  return (r?.rowCount ?? 0) > 0;
}

/** Every entry, by handle ({} when there is none). */
export async function readOutbox(/** @type {Queryable} */ db) {
  /** @type {Rows<{ value: { entries?: { [handle: string]: Entry } } }>} */
  const { rows } = await db.query("select value from app_state where key = $1", [OUTBOX_KEY]);
  const e = rows[0]?.value?.entries;
  return e && typeof e === "object" ? e : {};
}

/** Write one entry as given (its delivery moved). */
export async function setEntry(
  /** @type {Queryable} */ db,
  /** @type {string} */ handle,
  /** @type {Entry} */ entry,
  by = "app"
) {
  await db.query(SET, [OUTBOX_KEY, handle, JSON.stringify(entry), by]);
}
