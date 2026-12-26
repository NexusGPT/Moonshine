/* Screen read `team` (My team): the team head, its members in force with industries, this week's figures,
   accounts, pending state, last reminder and planned move, and the totals. ONE statement.
   Each member line also carries who may come in, for the Team screen's one list:
     invited       true while the row is an invitation nobody has signed up with (identity_kind local-pending);
     email         the account's e-mail (the sign-in library's table "user"), or the invited e-mail;
     userId        the account of an active member: what a sequence keeps as its owner;
     access        "active" (the row is bound to an account, or to a Nexus identity), "invited" (its one-time code still
                   works: not taken, not past its end, fewer than ten wrong tries) or "ended" (the code ran out or closed);
     inviteEndsAt  the moment the invitation's code ends, while it is invited.
   The one-time code itself is never read here: only its row's end, use and tries (identity/invitations.ts).
   In: db (port: query), the team id to show. Out: { team, members, totals } or null when the team does not exist. */

import type { Rows, Queryable } from "../../db/database.ts";
import { WEEK_CTE, INFORCE_CTE, MOVES_CTE, memberRowsCte, nameRef, iso } from "./sql-parts.ts";

const OPEN_CODE = `v.identifier = 'moonshine-invite:' || b.identity and v."expiresAt" > now() and v.value like '%;u=0'
  and substring(v.value from ';t=([0-9]+);')::int < 10`;

export const READ_TEAM_SQL = `
with ${WEEK_CTE}, ${INFORCE_CTE}, ${MOVES_CTE}, ${memberRowsCte("i.team_id = $1")}
select jsonb_build_object(
  'team', jsonb_build_object('id', t.id, 'name', t.name, 'entity', ${nameRef("t.entity_id", "e.name")},
                             'partner', ${nameRef("p.id", "p.name")}, 'sample', t.sample),
  'members', coalesce((select jsonb_agg(mr.row || jsonb_build_object(
                                 'invited', b.identity_kind = 'local-pending',
                                 'email', case when b.identity_kind = 'local-pending' then b.identity
                                               else (select u.email from "user" u where u.id = b.identity) end,
                                 'userId', case when b.identity_kind <> 'local-pending' then b.identity end,
                                 'access', case when b.identity_kind <> 'local-pending' then 'active'
                                                when exists (select 1 from verification v where ${OPEN_CODE}) then 'invited'
                                                else 'ended' end,
                                 'inviteEndsAt', (select ${iso('v."expiresAt"')} from verification v where ${OPEN_CODE} limit 1))
                               order by mr.pending, mr.row->>'name', mr.member_id)
                         from member_rows mr join member b on b.id = mr.member_id), '[]'::jsonb),
  'totals', jsonb_build_object(
    'members', (select count(*) from member_rows),
    'pending', (select count(*) from member_rows where pending),
    'interviews', coalesce((select sum((row->'week'->>'interviews')::int) from member_rows), 0),
    'interviewTarget', coalesce((select sum((row->'week'->>'interviewTarget')::int) from member_rows), 0),
    'openNeeds', coalesce((select sum((row->'week'->>'openNeeds')::int) from member_rows), 0))
) as data
  from team t
  left join entity e on e.id = t.entity_id
  left join member p on p.id = t.partner_id
 where t.id = $1`;

export async function readTeam(db: Queryable, teamId: string) {
  const { rows }: Rows<{ data: object | null }> = await db.query(READ_TEAM_SQL, [teamId]);
  return rows[0]?.data ?? null;
}
