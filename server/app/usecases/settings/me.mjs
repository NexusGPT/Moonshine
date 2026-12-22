/* The caller inside a screen read's ONE statement. The identity part's own
   lookup (requirePerson) is a statement of its own, so a read embeds the identity part's query, PERSON_SQL,
   as the CTE `me` (imported, never copied) and decides access from its row with the identity part's rule:
   a member row with a membership in force (team found) = member; otherwise first sign-in. No identity and
   no access are answered by the identity part itself, with no statement. */

import { PERSON_SQL } from "../../identity/person-query.mjs";
import { ACCESS_MEMBER, ACCESS_FIRST_SIGN_IN } from "../../identity/index.mjs";

/** `with me as (...)`: one row (id, identity, name, unit, sample, membership_role, team_id, team_name,
    team_entity_id, team_partner_id, team_sample) for the caller's identity, passed as $1; none when Moonshine holds
    no member row. */
export const ME_CTE = `with me as (${PERSON_SQL})`;

/** The `me` columns every read selects (PERSON_COLUMNS).
    @typedef {{ memberId: string | null, name: string, unit: string | null, memberSample: boolean, role: "member" | "partner" | null,
      teamId: string | null, teamName: string | null, partnerId: string | null, partnerName: string | null,
      industries: { id: string, industry: string, focus: string | null, sample: boolean }[] }} MeRow */

/** Access of the caller from the `me` columns of a read row (null row or null member id: no member row).
    @param {{ memberId: string | null, teamId: string | null } | null | undefined} row */
export const accessOf = row => (row && row.memberId && row.teamId !== null ? ACCESS_MEMBER : ACCESS_FIRST_SIGN_IN);

/** The person block (contract personBlockSchema) from the columns every read selects. @param {MeRow} row */
export function personBlock(row) {
  return {
    memberId: row.memberId,
    name: row.name,
    unit: row.unit,
    role: row.teamId === null ? null : row.role,
    team: row.teamId === null ? null : { id: row.teamId, name: row.teamName },
    partner: row.partnerId ? { id: row.partnerId, name: row.partnerName } : null,
    industries: row.industries,
    sample: row.memberSample
  };
}

/** The columns of the person block, for the select list (aliases match personBlock). */
export const PERSON_COLUMNS = `
  me.id as member_id, me.name, me.unit, me.sample as member_sample, me.membership_role as role, me.team_id, me.team_name,
  pb.id as partner_id, pb.name as partner_name,
  coalesce((select jsonb_agg(jsonb_build_object('id', i.id, 'industry', i.industry, 'focus', i.focus, 'sample', i.sample) order by i.industry, i.id)
              from member_industry i where i.member_id = me.id), '[]'::jsonb) as industries`;

/** The partner join for PERSON_COLUMNS. */
export const PARTNER_JOIN = "left join member pb on pb.id = me.team_partner_id";
