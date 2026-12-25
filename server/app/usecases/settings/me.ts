/* The caller inside a screen read's ONE statement. The identity part's own
   lookup (requirePerson) is a statement of its own, so a read embeds the identity part's query, PERSON_SQL,
   as the CTE `me` (imported, never copied) and decides access from its row with the identity part's rule:
   a member row with a membership in force (team found) = member; otherwise first sign-in. No identity and
   no access are answered by the identity part itself, with no statement. */

import { PERSON_SQL } from "../../identity/person-query.ts";
import { ACCESS_MEMBER, ACCESS_FIRST_SIGN_IN } from "../../identity/index.ts";

/** `with me as (...)`: one row (id, identity, name, unit, sample, membership_role, team_id, team_name,
    team_entity_id, team_partner_id, team_sample) for the caller's identity, passed as $1; none when Moonshine holds
    no member row. */
export const ME_CTE = `with me as (${PERSON_SQL})`;

/** Access of the caller from the `me` columns of a read row (null row or null member id: no member row). */
export const accessOf = (row: { memberId: string | null; teamId: string | null } | null | undefined) =>
  row && row.memberId && row.teamId !== null ? ACCESS_MEMBER : ACCESS_FIRST_SIGN_IN;
