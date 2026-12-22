/* The one statement that turns a Nexus identity into Moonshine's person: the member row, the
   membership in force (latest effective_from on or before today, a move counts from its
   effective date) and its team. Scoped by the caller's own identity: it can return no one else. */

import { memberSchema, teamSchema, roleSchema } from "../../../src/contracts/index.ts";

import type { Member } from "../../../src/contracts/types.ts";
/** The person of an identity: role and team are null when no membership is in force, or its team row is missing. */
export type PersonRead = {
  member: Member | null;
  team: import("zod").output<typeof teamSchema> | null;
  role: "member" | "partner" | null;
};
export type PersonQueryRow = {
  id: string;
  nexusIdentity: string;
  name: string;
  unit: string | null;
  sample: boolean;
  membershipRole: string | null;
  teamId: string | null;
  teamName: string | null;
  teamEntityId: string | null;
  teamPartnerId: string | null;
  teamSample: boolean | null;
};
export type Queryable = import("../db/database.ts").Queryable;

const personSql = (keyColumn: "identity" | "id") => `
select b.id, b.identity, b.name, b.unit, b.sample,
       m.role as membership_role,
       t.id as team_id, t.name as team_name, t.entity_id as team_entity_id,
       t.partner_id as team_partner_id, t.sample as team_sample
  from member b
  left join lateral (
        select mm.team_id, mm.role
          from membership mm
         where mm.member_id = b.id and mm.effective_from <= current_date
         order by mm.effective_from desc, mm.id desc
         limit 1
       ) m on true
  left join team t on t.id = m.team_id
 where b.${keyColumn} = $1 and b.identity_kind not in ('local-pending', 'local-removed')`;

/** Keyed on the caller's Nexus identity (a person on the edge or the twin). */
export const PERSON_SQL = personSql("identity");
/** Keyed on a member id (the hosted probe door; its conditions are checked on the row it returns). */
export const PERSON_BY_MEMBER_ID_SQL = personSql("id");

export async function readPersonByIdentity(db: Queryable, nexusIdentity: string): Promise<PersonRead> {
  return readPerson(db, PERSON_SQL, nexusIdentity);
}

/** The same answer keyed on a member id, in one statement. */
export async function readPersonByMemberId(db: Queryable, memberId: string) {
  return readPerson(db, PERSON_BY_MEMBER_ID_SQL, memberId);
}

async function readPerson(db: Queryable, sql: string, key: string): Promise<PersonRead> {
  const { rows }: import("../db/database.ts").Rows<PersonQueryRow> = await db.query(sql, [key]);
  const r = rows[0];
  if (!r) return { member: null, team: null, role: null };
  const member = memberSchema.parse({
    id: r.id,
    nexusIdentity: r.nexusIdentity,
    name: r.name,
    unit: r.unit,
    sample: r.sample
  });
  if (r.teamId === null) return { member, team: null, role: null };
  const team = teamSchema.parse({
    id: r.teamId,
    name: r.teamName,
    entityId: r.teamEntityId,
    partnerId: r.teamPartnerId,
    sample: r.teamSample
  });
  return { member, team, role: roleSchema.parse(r.membershipRole) };
}
