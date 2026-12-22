/* The firm's members and their teams (GET /api/v3/crm/team, docs/CRM-MAP.md section 10). One searchResources
   call per resource type (the tool takes ONE `resourceTypes` number), each followed page by page, 50 rows a call, until
   CRM has given every row; at most TEAM_MAX_PAGES pages a type, else the read is refused (never a half list).
   A person CRM gives twice is kept once. Reads only.

   TeamPerson: { id: "resource:<id>", firstName, lastName, role: "member"|"senior_member"|"director",
                 managerId ("resource:<id>" of relationships.mainManager, the DIRECT manager, or null),
                 team (the id of the director the chain of managers reaches, or null),
                 me (true on the caller's own line, else false) }
   No email leaves this read (lane team-no-email): CRM's email1 is read only to find the caller. `me` is true on at most
   ONE person: the one whose email1 (trimmed, case ignored) equals `callerEmail`, the email of the caller's SESSION
   (routes/v3/crm.mjs passes resolveCaller's email, never a query or a body). No caller email: nobody is me. Two or
   more people with that email: the first by id is me (both ids numbers: as numbers; else as text), and one log line
   gives the count only.
   Team:       { id (the director's id), partnerId (the same id), name (the director's first and last name), members: [ids] }
   One team per director, the partner of the team (section 10: "each partner has a team of member under him"). A person's
   chain follows managerId upward until a director: that director is their team; a director's own team is their own id.
   The chain gives null when it ends at nobody, at someone outside the three lists, loops, or takes more than
   TEAM_MAX_STEPS steps. Members: every person whose team is that director, in `people` order, the director excluded;
   a director with nobody under them has members []. Order: directors, senior members, members, each in CRM's order; teams
   in the order of their director. Log lines name codes only (rule 3), via ../call.mjs. */

import { CrmAdapterError } from "../../../sample/lib/errors.mjs";
import { callCrm } from "../call.mjs";
import { MAX_ROWS } from "../constants.mjs";
import { checked, listOf, text, UNREADABLE } from "./map-common.mjs";

export const TEAM_TYPES = Object.freeze([
  { type: 3, role: "director" },
  { type: 8, role: "senior_member" },
  { type: 2, role: "member" }
]);
/** Pages read at most per type (50 rows a page): a guard against an answer that never ends. */
export const TEAM_MAX_PAGES = 40;
/** Steps of the walk up the managers at most (a chain longer than this, or a loop, gives team null). */
export const TEAM_MAX_STEPS = 10;

/** The rows of one resource type, page by page until CRM's total is reached or a page is short. */
/** @param {{ execute: import("../call.mjs").Execute }} deps @param {number} type */
async function rowsOfType(deps, type) {
  /** @type {unknown[]} */
  const rows = [];
  for (let page = 1; page <= TEAM_MAX_PAGES; page += 1) {
    const a = await callCrm(deps, "searchResources", {
      sort: "creationDate",
      order: "desc",
      page,
      maxResults: MAX_ROWS,
      resourceTypes: type
    });
    const got = listOf(a.data, "team").slice(0, MAX_ROWS);
    rows.push(...got);
    const total = Number(a.meta?.totals?.rows);
    if (got.length < MAX_ROWS || (Number.isFinite(total) && rows.length >= total)) return rows;
  }
  console.error(`[crm:v3] the team read of type ${type} did not end within ${TEAM_MAX_PAGES} pages`);
  throw new CrmAdapterError("internal", UNREADABLE);
}

/** TeamPerson without `team` and `me`. */
/** @typedef {{ id: string, firstName: string | null, lastName: string | null, role: string, managerId: string | null }} TeamPerson */
/** @param {unknown} raw @param {string} role @returns {TeamPerson} */
function toTeamPerson(raw, role) {
  const row = checked(raw, "resource");
  const a = row.attributes;
  const id = `resource:${row.id}`;
  const ref = row.relationships?.mainManager?.data;
  const managerId =
    ref && typeof ref === "object" && ref.id !== undefined && ref.id !== null && String(ref.id) !== ""
      ? `resource:${ref.id}`
      : null;
  return {
    id,
    firstName: text(a.firstName),
    lastName: text(a.lastName),
    role,
    managerId: managerId === id ? null : managerId
  };
}

/** An email made comparable: trimmed, lower case; anything else, or nothing left, is null. */
const emailKey = (/** @type {unknown} */ v) => (typeof v === "string" && v.trim() ? v.trim().toLowerCase() : null);

/** The comparable work email of a CRM row (email1), kept inside this read only. */
const workEmailKey = (/** @type {unknown} */ raw) => emailKey(checked(raw, "resource").attributes.email1);

/** Ids in "first by id" order: both numbers after "resource:" compare as numbers, else as text. */
function byIdOrder(/** @type {string} */ x, /** @type {string} */ y) {
  const a = x.slice(x.indexOf(":") + 1),
    b = y.slice(y.indexOf(":") + 1);
  if (/^\d+$/.test(a) && /^\d+$/.test(b)) return Number(a) - Number(b) || (a < b ? -1 : a > b ? 1 : 0);
  return x < y ? -1 : x > y ? 1 : 0;
}

/** The id of the caller's own line, or null (see the header). Logs a count, never the email, when several match. */
/** @param {TeamPerson[]} people @param {Map<string, string | null>} keys @param {string | null} callerEmail */
function meOf(people, keys, callerEmail) {
  const want = emailKey(callerEmail);
  if (want === null) return null;
  const hits = people
    .filter(p => keys.get(p.id) === want)
    .map(p => p.id)
    .sort(byIdOrder);
  if (hits.length > 1)
    console.error(
      `[crm:v3] GET /api/v3/crm/team: ${hits.length} people share the caller's email; the first by id is marked`
    );
  return hits[0] ?? null;
}

/** The id of the director a person's chain of managers reaches, else null (see the header). */
/** @param {TeamPerson} person @param {Map<string, TeamPerson>} byId */
export function partnerOf(person, byId) {
  if (person.role === "director") return person.id;
  const visited = new Set([person.id]);
  let at = person;
  for (let step = 1; step <= TEAM_MAX_STEPS; step += 1) {
    const next = at.managerId === null ? undefined : byId.get(at.managerId);
    if (!next || visited.has(next.id)) return null;
    if (next.role === "director") return next.id;
    visited.add(next.id);
    at = next;
  }
  return null;
}

/** @param {{ execute: import("../call.mjs").Execute }} deps @param {{ callerEmail?: string | null }} [opts] the email of the caller's session
    @returns {Promise<{ total: number, people: object[], teams: object[] }>} */
export async function readTeam(deps, { callerEmail = null } = {}) {
  /** @type {Map<string, TeamPerson>} */
  const seen = new Map();
  /** @type {Map<string, string | null>} */
  const keys = new Map();
  /** @type {Map<string, [TeamPerson, string | null][]>} */
  const byType = new Map();
  for (const { type, role } of [...TEAM_TYPES].reverse())
    byType.set(
      role,
      (await rowsOfType(deps, type)).map(r => [toTeamPerson(r, role), workEmailKey(r)])
    );
  for (const { role } of TEAM_TYPES)
    for (const [p, key] of byType.get(role) ?? [])
      if (!seen.has(p.id)) {
        seen.set(p.id, p);
        keys.set(p.id, key);
      }
  const people = [...seen.values()];
  const meId = meOf(people, keys, callerEmail);
  const out = people.map(p => ({ ...p, team: partnerOf(p, seen), me: p.id === meId }));
  const teams = out
    .filter(p => p.role === "director")
    .map(d => ({
      id: d.id,
      partnerId: d.id,
      name: text(`${d.firstName ?? ""} ${d.lastName ?? ""}`),
      members: out.filter(p => p.team === d.id && p.id !== d.id).map(p => p.id)
    }));
  return { total: out.length, people: out, teams };
}
