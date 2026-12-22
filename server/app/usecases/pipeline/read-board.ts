/* The board facts shared by the `pipeline` and `pipeline-list` reads: ONE statement.
   Out: { cards[] (every card in scope, board order then oldest move first), needs[], interviews, stuck }.
   - needs: the needs of the cards in scope; presented = rows of the need at Presented or Accepted (all members:
     the limit is per client request), full = presented >= PRESENTED_MAX (signed choice 12).
   - interviews: shared number interviews-this-week of the CALLER: pipeline rows with interviewAt from Monday
     00:00 to Sunday 24:00 (Europe/Brussels, the team part's WEEK_CTE), against preference.weeklyTargets.interviews
     (default 5). */

import type { Database, Rows } from "../../db/database.ts";
import type { Me, Payload } from "../types.ts";
import type { Scope } from "./sql-parts.ts";
export type PipelineData = Payload<
  typeof import("../../../../src/contracts/screens/api-pipeline.ts").pipelineReadSchema
>;
import { CARD_CTES, cardParams } from "./sql-parts.ts";
import { WEEK_CTE, DEFAULT_INTERVIEW_TARGET } from "../team/sql-parts.ts";
import { PRESENTED_MAX, STUCK_DAYS } from "../../../../src/contracts/screens/api-pipeline.ts";
import { STAGES } from "../../../../src/contracts/base.ts";

const SQL = `with ${CARD_CTES}, ${WEEK_CTE}
select
  coalesce((select jsonb_agg(card order by array_position($6::text[], stage), last_move asc, id) from card_json), '[]'::jsonb) as cards,
  coalesce((select jsonb_agg(jsonb_build_object(
      'id', nn.need_id, 'title', nn.title, 'clientName', nn.client_name,
      'presented', nn.presented, 'presentedMax', ${PRESENTED_MAX}, 'full', nn.presented >= ${PRESENTED_MAX}) order by nn.title, nn.need_id)
    from (select distinct on (cj.need_id) cj.need_id, cj.card->>'needTitle' as title, cj.client_name,
                 (select count(*)::int from pipeline_entry x where x.need_id = cj.need_id and x.stage in ('Presented', 'Accepted')) as presented
            from card_json cj order by cj.need_id) nn), '[]'::jsonb) as needs,
  (select count(*)::int from card_json where is_stuck) as stuck,
  (select count(*)::int from pipeline_entry x, wk where x.member_id = $1::text and x.interview_at >= wk.week_start and x.interview_at < wk.week_end) as interviews,
  coalesce((select (p.weekly_targets->>'interviews')::int from preference p where p.member_id = $1::text), ${DEFAULT_INTERVIEW_TARGET}) as target`;

export async function readBoard({
  db,
  me,
  scope,
  now,
  needId
}: {
  db: Database;
  me: Me;
  scope: Scope;
  now: string;
  needId: string | null;
}) {
  const {
    rows
  }: Rows<{
    cards: PipelineData["stopped"];
    needs: PipelineData["needs"];
    stuck: number;
    interviews: number;
    target: number;
  }> = await db.query(SQL, [...cardParams({ me, scope, now, needId }), [...STAGES]]);
  const r = rows[0];
  return {
    cards: r.cards,
    needs: r.needs,
    stuck: {
      days: STUCK_DAYS,
      count: r.stuck,
      label: `no move for ${STUCK_DAYS} days: ${r.stuck} ${r.stuck === 1 ? "person" : "people"}`
    },
    interviews: { count: r.interviews, target: r.target, label: `${r.interviews} of ${r.target}` }
  };
}
