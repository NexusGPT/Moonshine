/* Shared pieces of the read side of the CRM copy (the code behind GET/POST /api/v3/copy/*). Reads only: nothing here writes a line or makes a table.
   Labels come from adapters/crm/v3/codes.mjs by import; a value CRM did not give is null, never an invented value. */

import { COPY_TABLES } from "../schema.mjs";
import { plain } from "../common.mjs";
import { POSITIONING_STATE, POSITIONING_CLASS, POSITIONING_REASON } from "../../../../src/contracts/crm-connector.mjs";

export const NOT_HELD = "The copy does not hold this record";
export const EMPTY_COPY = "The copy is empty: no import has run yet";
export const NO_TEAM = "No team stated";
export const OUTCOME_CLASSES = ["idea", "sent", "meeting", "go", "declined-client", "declined-person", "unknown"];

/** A bad request: the route turns it into 400 `invalid` with the field's name. */
export class Invalid extends Error {
  constructor(field, message) {
    super(message);
    this.name = "Invalid";
    this.field = field;
  }
}

/** A body read through its zod schema: the parsed body, or Invalid naming the field of the first fault (the last name
    on its path: "ref" for the ref of a person of a list, "states" for an item of states). */
/**
 * @template {import("zod").ZodType} S
 * @param {S} schema
 * @param {unknown} body
 * @returns {import("zod").output<S>}
 */
export function parseWith(schema, body) {
  const r = schema.safeParse(body);
  if (r.success) return r.data;
  const issue = r.error.issues[0];
  const field =
    issue.code === "unrecognized_keys"
      ? issue.keys[0]
      : ([...issue.path].reverse().find(p => typeof p === "string") ?? null);
  throw new Invalid(field, issue.message);
}

const ready = new WeakSet();
/** True when the eight tables of the copy exist. A read route never makes them. A yes is remembered for the database object; a no never is. */
export async function copyReady(db) {
  if (ready.has(db)) return true;
  const {
    rows: [r]
  } = await db.query("select count(*) as n from unnest($1::text[]) t where to_regclass(t) is not null", [COPY_TABLES]);
  if (r.n !== COPY_TABLES.length) return false;
  ready.add(db);
  return true;
}

/** The words of a find text: no accent, lower case, only letters and digits, at most eight. */
export const wordsOf = q =>
  typeof q === "string"
    ? plain(q)
        .split(/[^\p{L}\p{N}]+/u)
        .filter(Boolean)
        .slice(0, 8)
    : [];

/** "first last", or null. */
export const fullName = (first, last) => {
  const t = `${first ?? ""} ${last ?? ""}`.trim();
  return t || null;
};
/** "YYYY-MM-DD" of an ISO moment, or null. */
export const dayOf = iso => (typeof iso === "string" && iso.length >= 10 ? iso.slice(0, 10) : null);
/** Today as CRM's days are written. */
export const todayIso = () => new Date().toISOString().slice(0, 10);
export const plusDays = (iso, n) => new Date(Date.parse(iso) + n * 86400000).toISOString().slice(0, 10);

/** The names of managers: Map "<crm number>" -> "first last" (null when that line is not in the copy). One query for all of them. */
export async function namesOf(db, ids) {
  const keys = [...new Set(ids.filter(i => typeof i === "string" && i !== ""))];
  const out = new Map(keys.map(k => [k, null]));
  if (!keys.length) return out;
  const { rows } = await db.query("select id, first_name, last_name from crm_person where id = any($1::text[])", [
    keys.map(k => `resource:${k}`)
  ]);
  for (const r of rows) out.set(r.id.slice("resource:".length), fullName(r.firstName, r.lastName));
  return out;
}
/** { id, name } of a manager id, or null when there is no id. */
export const personRef = (names, id) => (id ? { id, name: names.get(id) ?? null } : null);

/** { code, label, class } of a proposal's state (CRM's own words); a state outside the list keeps its code with label null and class "unknown". */
export function outcomeOf(state) {
  if (state === null || state === undefined) return { code: null, label: null, class: "unknown" };
  return { code: state, label: POSITIONING_STATE[state] ?? null, class: POSITIONING_CLASS[state] ?? "unknown" };
}
/** The reason of a proposal: the label when the stored reason is a number of the list of that state; else the stored text; else null. */
export function reasonOf(state, stored) {
  if (typeof stored !== "string" || stored.trim() === "") return null;
  const t = stored.trim();
  if (/^\d+$/.test(t)) {
    const label = POSITIONING_REASON[state]?.[t];
    if (label) return label;
  }
  return t;
}
/** The counts of proposals by outcome class, every class present. */
export const emptyByOutcome = () => Object.fromEntries(OUTCOME_CLASSES.map(c => [c, 0]));

/** The ended run of the newest `done` run: when the copy was last filled. */
export async function syncedAtOf(db) {
  const { rows } = await db.query(
    "select ended_at from crm_sync_run where state = 'done' and ended_at is not null order by ended_at desc limit 1"
  );
  return rows[0]?.endedAt ?? null;
}

/** Parameters of one statement: add(value) -> "$n". */
export function params() {
  const list = [];
  return {
    list,
    add: v => {
      list.push(v);
      return `$${list.length}`;
    }
  };
}
