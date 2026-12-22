/*

   In: tx (the transaction port the route opens), nexusIdentity (from the session, never the body),
   input { name, unit } (already parsed, strict).
   Computation, in the one transaction:
   1. `unit` must be one of the units of the firm, as the onboarding read lists them (clients of the firm
      with a filled unit), else 400 naming `unit`;
   2. the team of that unit: the team whose name is the unit (the firm's units are its teams, seed
      builders/org.mjs), else 422 refused naming `unit` (a partner creates the team first);
   3. the member row { identity: the session's id, name, unit, sample: false }, inserted with
      `on conflict (identity_kind, identity) do nothing` (kind IDENTITY_KIND): a row already there (a double click, a race) is 409
      conflict and the transaction writes nothing;
   4. one membership { team: step 2, role: member (always the lowest role), effective_from: today }.
   Out: { memberId, changes }. */

/** @import { Queryable } from "../../db/database.mjs" */
import { randomUUID } from "node:crypto";
import { memberSchema, membershipSchema, ROLES } from "../../../../src/contracts/index.mjs";
import { SettingsRefusal } from "./refusal.mjs";
import { IDENTITY_KIND } from "../../db/index.mjs";
import { productName } from "../../../settings/load.mjs";

export const CREATE_PROFILE_ACTION = "create-profile";
export const ALREADY_HAS_PROFILE = `You already have a ${productName()} profile.`;
/** The lowest role: a new login is a member; a partner is made by a partner (move-membership). */
const NEW_PERSON_ROLE = ROLES[0];

/** The units of the firm, by the same rule as the onboarding read (read-onboarding.mjs, `units`). */
export const FIRM_UNITS_SQL = `
select distinct cl.unit from client cl
 where cl.own_client and cl.unit is not null and btrim(cl.unit) <> ''`;

const TEAM_OF_UNIT_SQL = "select id from team where name = $1 order by id limit 1";

const INSERT_MEMBER_SQL = `
insert into member (id, identity, identity_kind, name, unit, sample) values ($1, $2, $6, $3, $4, $5)
on conflict (identity_kind, identity) do nothing
returning id`;

const INSERT_MEMBERSHIP_SQL = `
insert into membership (id, member_id, team_id, role, effective_from, sample)
values ($1, $2, $3, $4, current_date, $5)
returning to_char(effective_from, 'YYYY-MM-DD') as effective_from`;

/** @param {Queryable} tx @param {string | null} nexusIdentity @param {{ name: string, unit: string }} input */
export async function createProfile(tx, nexusIdentity, input) {
  const units = (await tx.query(FIRM_UNITS_SQL)).rows.map(r => r.unit);
  if (!units.includes(input.unit))
    throw new SettingsRefusal("invalid", `unit: "${input.unit}" is not a unit of the firm`, "unit");
  const team = (await tx.query(TEAM_OF_UNIT_SQL, [input.unit])).rows[0];
  if (!team)
    throw new SettingsRefusal("refused", `No team for the unit ${input.unit} yet. A partner creates it first.`, "unit");

  const member = memberSchema.parse({
    id: `member-${randomUUID()}`,
    nexusIdentity,
    name: input.name,
    unit: input.unit,
    sample: false
  });
  const inserted = await tx.query(INSERT_MEMBER_SQL, [
    member.id,
    member.nexusIdentity,
    member.name,
    member.unit,
    member.sample,
    IDENTITY_KIND
  ]);
  if (inserted.rows.length === 0) throw new SettingsRefusal("conflict", ALREADY_HAS_PROFILE);

  const memId = `mem-${randomUUID()}`;
  const mem = await tx.query(INSERT_MEMBERSHIP_SQL, [memId, member.id, team.id, NEW_PERSON_ROLE, false]);
  membershipSchema.parse({
    id: memId,
    memberId: member.id,
    teamId: team.id,
    role: NEW_PERSON_ROLE,
    effectiveFrom: mem.rows[0].effectiveFrom,
    sample: false
  });

  return {
    memberId: member.id,
    changes: [
      { record: "member", id: member.id, field: "name", before: null, after: member.name },
      { record: "member", id: member.id, field: "unit", before: null, after: member.unit },
      { record: "membership", id: memId, field: "teamId", before: null, after: team.id }
    ]
  };
}
