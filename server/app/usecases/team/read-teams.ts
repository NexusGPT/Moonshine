/* Screen read `teams` (All teams): every team with its partner and its totals over its members in force,
   the entities (read only, for the new-team form) and the people who hold the partner role. ONE statement.
   In: db (port: query), the viewer's team id. Out: { teams, totals, entities, partners }. */

import type { Rows, Queryable } from "../../db/database.ts";
import { WEEK_CTE, INFORCE_CTE, MOVES_CTE, memberRowsCte, nameRef } from "./sql-parts.ts";

export const READ_TEAMS_SQL = `
with ${WEEK_CTE}, ${INFORCE_CTE}, ${MOVES_CTE}, ${memberRowsCte("true")},
per_team as (
  select t.id, t.name, t.sample, ${nameRef("t.entity_id", "e.name")} as entity, ${nameRef("p.id", "p.name")} as partner,
         (select count(*) from member_rows mr where mr.team_id = t.id) as members,
         (select count(*) from member_rows mr where mr.team_id = t.id and mr.pending) as pending,
         coalesce((select sum((mr.row->'week'->>'openNeeds')::int) from member_rows mr where mr.team_id = t.id), 0) as open_needs,
         coalesce((select sum((mr.row->'week'->>'interviews')::int) from member_rows mr where mr.team_id = t.id), 0) as interviews,
         coalesce((select sum((mr.row->'week'->>'interviewTarget')::int) from member_rows mr where mr.team_id = t.id), 0) as interview_target,
         (select count(*) from campaign c where c.team_id = t.id and c.state = 'running') as campaigns_running
    from team t
    left join entity e on e.id = t.entity_id
    left join member p on p.id = t.partner_id
)
select jsonb_build_object(
  'teams', coalesce((select jsonb_agg(jsonb_build_object(
      'id', pt.id, 'name', pt.name, 'entity', pt.entity, 'partner', pt.partner, 'mine', pt.id = $1,
      'members', pt.members, 'pending', pt.pending, 'openNeeds', pt.open_needs, 'interviews', pt.interviews,
      'interviewTarget', pt.interview_target, 'campaignsRunning', pt.campaigns_running, 'sample', pt.sample)
      order by pt.id <> $1, pt.name, pt.id) from per_team pt), '[]'::jsonb),
  'totals', jsonb_build_object(
    'teams', (select count(*) from per_team),
    'openNeeds', coalesce((select sum(open_needs) from per_team), 0),
    'interviews', coalesce((select sum(interviews) from per_team), 0),
    'interviewTarget', coalesce((select sum(interview_target) from per_team), 0),
    'campaignsRunning', coalesce((select sum(campaigns_running) from per_team), 0)),
  'entities', coalesce((select jsonb_agg(jsonb_build_object('id', e.id, 'name', e.name) order by e.name, e.id) from entity e), '[]'::jsonb),
  'partners', coalesce((select jsonb_agg(jsonb_build_object('memberId', b.id, 'name', b.name, 'teamName', t.name) order by b.name, b.id)
                          from inforce i join member b on b.id = i.member_id left join team t on t.id = i.team_id
                         where i.role = 'partner'), '[]'::jsonb)
) as data`;

export async function readTeams(db: Queryable, viewerTeamId: string) {
  const { rows }: Rows<{ data: object }> = await db.query(READ_TEAMS_SQL, [viewerTeamId]);
  return rows[0].data;
}
