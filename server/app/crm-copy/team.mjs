/* GET /api/v3/copy/team (routes/v3/crm-copy.mjs).

   The answer has EXACTLY the shapes of the live read (adapters/crm/v3/team.mjs, its header):
     { people: [{ id: "resource:<n>", firstName, lastName, role: "director" | "senior_member" | "member", managerId, team, me }],
       teams: [{ id, partnerId, name, members }], total, at }
   Source: crm_person rows of kind 'resource', not removed, whose type_of is one of TEAM_TYPES (imported: the three numbers stay in
   one file). managerId: "resource:<main_manager_id>", null when empty or the person's own id. team: partnerOf of the live read (the one
   walk). One team per director, members in `people` order, the director excluded.
   me: true on at most one person, the one whose emails in the copy hold the caller's SESSION email (trimmed, case ignored); the emails are
   compared INSIDE the statement and never leave the database; no session email: nobody; several: the first by id.
   Order: directors, senior members, members; inside a role by last name, first name (case ignored, an empty name last), then id.
   at: the newest synced_at of those rows (ISO text), or null. ONE statement, no raw_ column. A log line holds a code and counts. */

import { TEAM_TYPES, partnerOf } from "../../../src/contracts/crm-connector.mjs";

/** @typedef {"director" | "senior_member" | "member"} TeamRole */
/** The kinds of a team member: the CRM's number of each and its role. @type {{ type: number, role: TeamRole }[]} */
const TYPES = TEAM_TYPES;

const LOG = "[crm-copy-team]";

/** A line of the log: a code and numbers, never a name or an email. @param {string} code @param {Record<string, unknown>} [counts] */
export function teamLog(code, counts = {}) {
  const extra = Object.entries(counts)
    .filter(([k, v]) => /^[a-zA-Z]+$/.test(k) && typeof v === "number" && Number.isFinite(v))
    .map(([k, v]) => ` ${k}=${Math.round(Number(v))}`)
    .join("");
  console.log(`${LOG} team: ${/^[a-z-]{1,20}$/.test(code) ? code : "ok"}${extra}`);
}

/** The caller's email made comparable: trimmed, lower case; anything else, or nothing left, is null. @param {unknown} v */
const emailKey = v => (typeof v === "string" && v.trim() ? v.trim().toLowerCase() : null);
/** @param {unknown} v */
const text = v => (typeof v === "string" && v.trim() ? v.trim() : null);

/* ONE statement: the columns the answer needs, and `mine` computed in the database (no email is selected). */
export const TEAM_SQL = `select p.id, p.first_name, p.last_name, p.type_of, p.main_manager_id, p.synced_at,
    ($2::text is not null and exists (select 1 from jsonb_array_elements_text(case when jsonb_typeof(p.emails) = 'array' then p.emails else '[]'::jsonb end) e
      where lower(btrim(e)) = $2::text)) as mine
  from crm_person p where p.kind = 'resource' and p.removed_at is null and p.type_of = any($1::int[])`;

/** Ids in "first by id" order: both numbers after "resource:" compare as numbers, else as text (the live read's rule). @param {string} x @param {string} y */
function byIdOrder(x, y) {
  const a = x.slice(x.indexOf(":") + 1),
    b = y.slice(y.indexOf(":") + 1);
  if (/^\d+$/.test(a) && /^\d+$/.test(b)) return Number(a) - Number(b) || (a < b ? -1 : a > b ? 1 : 0);
  return x < y ? -1 : x > y ? 1 : 0;
}
/** @param {string | null} x @param {string | null} y */
const nameOrder = (x, y) => {
  if (x === y) return 0;
  if (x === null) return 1;
  if (y === null) return -1;
  const a = x.toLowerCase(),
    b = y.toLowerCase();
  return a < b ? -1 : a > b ? 1 : 0;
};

/** { people, teams, total, at } of the copy for the caller's session email (or null).
    @param {import("../db/database.mjs").Queryable} db @param {{ callerEmail?: string | null }} [caller] */
export async function readCopyTeam(db, { callerEmail = null } = {}) {
  /** @type {Map<number, TeamRole>} */
  const roleOf = new Map(TYPES.map(({ type, role }) => [type, role]));
  /** @type {Map<TeamRole | undefined, number>} */
  const rank = new Map(TYPES.map(({ role }, i) => [role, i]));
  /** @type {import("../db/database.mjs").Rows<Pick<import("./schema.mjs").PersonRow, "id" | "firstName" | "lastName" | "typeOf" | "mainManagerId" | "syncedAt"> & { mine: boolean }>} */
  const { rows } = await db.query(TEAM_SQL, [TYPES.map(t => t.type), emailKey(callerEmail)]);
  /** @type {string | null} */
  let at = null;
  const people = rows
    .map(r => {
      const stamp = r.syncedAt ? new Date(r.syncedAt).toISOString() : null;
      if (stamp && (at === null || stamp > at)) at = stamp;
      const manager = text(r.mainManagerId) ? `resource:${text(r.mainManagerId)}` : null;
      return {
        id: r.id,
        firstName: text(r.firstName),
        lastName: text(r.lastName),
        role: roleOf.get(Number(r.typeOf)),
        managerId: manager === r.id ? null : manager,
        mine: r.mine === true
      };
    })
    .sort(
      (x, y) =>
        (rank.get(x.role) ?? NaN) - (rank.get(y.role) ?? NaN) ||
        nameOrder(x.lastName, y.lastName) ||
        nameOrder(x.firstName, y.firstName) ||
        byIdOrder(x.id, y.id)
    );
  const mine = people
    .filter(p => p.mine)
    .map(p => p.id)
    .sort(byIdOrder);
  if (mine.length > 1) teamLog("me-several", { count: mine.length });
  const byId = new Map(people.map(p => [p.id, p]));
  const out = people.map(({ mine: _m, ...p }) => ({ ...p, team: partnerOf(p, byId), me: p.id === (mine[0] ?? null) }));
  const teams = out
    .filter(p => p.role === "director")
    .map(d => ({
      id: d.id,
      partnerId: d.id,
      name: text(`${d.firstName ?? ""} ${d.lastName ?? ""}`),
      members: out.filter(p => p.team === d.id && p.id !== d.id).map(p => p.id)
    }));
  return { people: out, teams, total: out.length, at };
}
