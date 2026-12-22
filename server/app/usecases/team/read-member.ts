/* Screen read `member` (One member): the member's row as on My team plus Nexus identity and team, open needs,
   campaigns, accounts, and the teams a move may go to. ONE statement.
   In: db (port: query), the member id. Out: { member, needs, campaigns, accounts, moveTargets } or null
   when the member has no row or no membership in force. */

import type { Rows, Queryable } from "../../db/database.ts";
import { WEEK_CTE, INFORCE_CTE, MOVES_CTE, memberRowsCte, nameRef, iso, day } from "./sql-parts.ts";

export const READ_MEMBER_SQL = `
with ${WEEK_CTE}, ${INFORCE_CTE}, ${MOVES_CTE}, ${memberRowsCte("b.id = $1")}
select jsonb_build_object(
  'member', mr.row || jsonb_build_object('nexusIdentity', b.identity, 'team', ${nameRef("t.id", "t.name")}),
  'needs', coalesce((select jsonb_agg(jsonb_build_object('id', n.id, 'clientName', cl.name, 'status', n.status,
                                                        'deadline', ${day("n.deadline")}, 'sample', n.sample)
                                      order by n.deadline nulls last, n.created_at desc, n.id)
                       from need n left join client cl on cl.id = n.client_id
                      where n.owner_member_id = b.id and n.status = 'open'), '[]'::jsonb),
  'campaigns', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'needId', c.need_id, 'clientName', cl.name,
                                                            'state', c.state, 'isOwner', cb.is_owner, 'sample', c.sample)
                                          order by c.created_at desc, c.id)
                           from campaign_member cb join campaign c on c.id = cb.campaign_id
                           left join need n on n.id = c.need_id left join client cl on cl.id = n.client_id
                          where cb.member_id = b.id), '[]'::jsonb),
  'accounts', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'product', c.product, 'state', c.state,
                                                           'lastSyncAt', ${iso("c.last_sync_at")}, 'sample', c.sample)
                                         order by c.product, c.id)
                          from connection c where c.member_id = b.id), '[]'::jsonb),
  'moveTargets', coalesce((select jsonb_agg(jsonb_build_object('id', ot.id, 'name', ot.name, 'partner', ${nameRef("op.id", "op.name")})
                                            order by ot.name, ot.id)
                             from team ot left join member op on op.id = ot.partner_id
                            where ot.id <> mr.team_id), '[]'::jsonb)
) as data
  from member_rows mr
  join member b on b.id = mr.member_id
  left join team t on t.id = mr.team_id`;

export async function readMember(db: Queryable, memberId: string) {
  const { rows }: Rows<{ data: { member: { team: { id: string } } } | null }> = await db.query(READ_MEMBER_SQL, [
    memberId
  ]);
  return rows[0]?.data ?? null;
}
