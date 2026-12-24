/* The Welcome of an empty installation.

   firstAccountOpen(db): true while the installation holds no person of its own (no member row with sample = false):
     the Welcome screen then offers the first account.
   createFirstTeam(tx, { identity, name, teamName }): the first account's Moonshine side, in one transaction:
     an entity and a team named teamName, the member row of the session's identity, and a membership with the
     role "partner" (the team lead) in force from today. Refused (409) when the installation already holds a person
     of its own, or this identity already has a member row (a second click). The caller checks first that the
     sign-in connector says this account is the administrator (routes/settings/welcome.ts), and adds the sample agency
     in the same transaction when it is asked for. */

import type { Database, Queryable } from "../../db/database.ts";
import { randomUUID } from "node:crypto";
import { memberSchema, membershipSchema, teamSchema, ROLES } from "../../../../src/contracts/index.ts";
import { IDENTITY_KIND } from "../../db/index.ts";
import { SettingsRefusal } from "./refusal.ts";
import { loadSettings } from "../../../settings/load.ts";

/** The team lead's role word of the records (contract ROLES: member, partner). */
export const LEAD_ROLE = ROLES[1];
export const FIRST_TEAM_TAKEN =
  "The first team of this installation exists already: ask your team lead for an invitation.";
/** The sample agency is asked for, and the settings name a CRM it is not made for. */
export const SAMPLE_NOT_WITH_THIS_CRM = "The sample agency is not available with this CRM.";
/** The sample agency is asked for, and the installation holds records of its own, or held the sample before. */
export const SAMPLE_TOO_LATE = "The sample agency can no longer be added: this installation already holds records.";
/** The words of a second click, with the product's name from the settings. */
export const alreadyIn = (productName: string) => `You already have a ${productName} profile.`;

const ANY_PERSON_SQL = "select exists (select 1 from member where not sample) as taken";

export async function firstAccountOpen(db: Database) {
  return !(await db.query(ANY_PERSON_SQL)).rows[0].taken;
}

export async function createFirstTeam(
  tx: Queryable,
  { identity, name, teamName }: { identity: string; name: string; teamName: string }
) {
  await tx.query("lock table member in share row exclusive mode");
  if ((await tx.query(ANY_PERSON_SQL)).rows[0].taken) {
    const mine = await tx.query("select 1 from member where identity_kind = $1 and identity = $2", [
      IDENTITY_KIND,
      identity
    ]);
    throw new SettingsRefusal("conflict", mine.rows.length ? alreadyIn(loadSettings().product.name) : FIRST_TEAM_TAKEN);
  }
  const memberId = `member-${randomUUID()}`,
    teamId = `team-${randomUUID()}`,
    entityId = `entity-${randomUUID()}`,
    memId = `mem-${randomUUID()}`;
  const member = memberSchema.parse({ id: memberId, nexusIdentity: identity, name, unit: null, sample: false });
  const team = teamSchema.parse({ id: teamId, name: teamName, entityId, partnerId: memberId, sample: false });
  await tx.query("insert into entity (id, name, sample) values ($1, $2, false)", [entityId, teamName]);
  await tx.query(
    "insert into member (id, identity, identity_kind, name, unit, sample) values ($1, $2, $3, $4, null, false)",
    [member.id, member.nexusIdentity, IDENTITY_KIND, member.name]
  );
  await tx.query("insert into team (id, name, entity_id, partner_id, sample) values ($1, $2, $3, $4, false)", [
    team.id,
    team.name,
    team.entityId,
    team.partnerId
  ]);
  const m = await tx.query(
    "insert into membership (id, member_id, team_id, role, effective_from, sample) values ($1, $2, $3, $4, current_date, false) returning to_char(effective_from, 'YYYY-MM-DD') as effective_from",
    [memId, memberId, teamId, LEAD_ROLE]
  );
  membershipSchema.parse({
    id: memId,
    memberId,
    teamId,
    role: LEAD_ROLE,
    effectiveFrom: m.rows[0].effectiveFrom ?? m.rows[0].effective_from,
    sample: false
  });
  return { memberId, teamId, role: LEAD_ROLE };
}
