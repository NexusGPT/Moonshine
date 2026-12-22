/* Use case: the people behind one figure of the dashboard (screen dash-a-drill), in one SQL statement.
   Figure keys: stage:<Stage> (rows of pipeline_entry in that stage, the funnel column), kept (latest
   decision Keep), waiting (Keep with no team decision), need:<id> (rows of pipeline_entry of that need).
   In: { db, me, scope, now, figure }. Out: contract dashADrillPayloadSchema. The people are exactly
   the rows the figure counts: the same scope CTEs and the same filter. */

import { TEAM_DECISION_LABELS } from "../../../../src/contracts/screens/api-dashboard.mjs";
/** @import { Database, Rows } from "../../db/database.mjs" */
/** @import { Me } from "../types.ts" */
/** @import { Scope } from "./scope-sql.mjs" */
/** One person of the payload, before the team decision gets its label.
    @typedef {import("zod").output<typeof import("../../../../src/contracts/screens/api-dashboard.mjs").dashDrillPersonSchema>} DrillPerson
    @typedef {Omit<DrillPerson, "teamDecision"> & { teamDecision: Omit<NonNullable<DrillPerson["teamDecision"]>, "label"> | null }} DrillRow */
import { SCOPE_CTES, iso, needTitle, personName, scopeParams } from "./scope-sql.mjs";

const DRILL_SQL = `
with ${SCOPE_CTES},
fig as (
  select need_id, person_id, member_id, stage, stage_dates from pe
  where ($5::text = 'stage' and stage = $6::text) or ($5::text = 'need' and need_id = $6::text)
  union all
  select x.need_id, x.person_id, x.owner_id, x.stage, p.stage_dates from ldo x
  left join pipeline_entry p on p.need_id = x.need_id and p.person_id = x.person_id
  where x.kind = 'keep' and ($5::text = 'kept' or ($5::text = 'waiting'
    and not exists (select 1 from team_decision t where t.need_id = x.need_id and t.person_id = x.person_id)))
)
select coalesce(json_agg(json_build_object(
    'personId', f.person_id, 'name', coalesce(${personName("p")}, f.person_id), 'headline', p.headline,
    'needId', f.need_id, 'needTitle', ${needTitle("n")}, 'member', json_build_object('id', f.member_id, 'name', coalesce(b.name, f.member_id)),
    'stage', f.stage,
    'daysInStage', case when f.stage is null or not (f.stage_dates ? f.stage) then null
      else greatest(0, floor(extract(epoch from ($4::timestamptz - (f.stage_dates->>f.stage)::timestamptz)) / 86400))::int end,
    'score', s.value, 'decision', ld.kind,
    'teamDecision', case when td.outcome is null then null else json_build_object('outcome', td.outcome,
      'decidedBy', json_build_object('id', td.decided_by, 'name', coalesce(td.by_name, td.decided_by)), 'at', ${iso("td.at")}) end,
    'sample', coalesce(p.sample, true)
  ) order by s.value desc nulls last, f.need_id, ${personName("p")}, f.person_id), '[]') as people
from fig f
left join person p on p.id = f.person_id
left join need n on n.id = f.need_id
left join member b on b.id = f.member_id
left join score s on s.need_id = f.need_id and s.person_id = f.person_id
left join ld on ld.need_id = f.need_id and ld.person_id = f.person_id
left join lateral (
  select t.outcome, t.decided_by, t.at, db.name as by_name from team_decision t left join member db on db.id = t.decided_by
  where t.need_id = f.need_id and t.person_id = f.person_id order by t.at desc, t.id desc limit 1
) td on true`;

/** Parse a figure key into the statement's two parameters; null when it is not a figure.
    @param {string | null | undefined} key */
export function parseFigure(key) {
  if (key === "kept" || key === "waiting") return { kind: key, value: null };
  const m = /^(stage|need):(.+)$/.exec(key ?? "");
  return m ? { kind: m[1], value: m[2] } : null;
}

const labelOf = (/** @type {string} */ key, /** @type {DrillRow[]} */ people) => {
  if (key === "kept") return "Kept";
  if (key === "waiting") return "Waiting for a team decision";
  if (key.startsWith("stage:")) return key.slice(6);
  return people[0]?.needTitle ?? "This need";
};

/** @param {{ db: Database, me: Me, scope: Scope, now: string, figure: string }} args */
export async function readDashADrill({ db, me, scope, now, figure }) {
  const f = parseFigure(figure);
  if (!f) throw new TypeError(`${figure} is not a figure`);
  /** @type {Rows<{ people: DrillRow[] }>} */
  const { rows } = await db.query(DRILL_SQL, [...scopeParams({ me, scope, now }), f.kind, f.value]);
  const people = rows[0].people.map(p => ({
    ...p,
    teamDecision: p.teamDecision ? { ...p.teamDecision, label: TEAM_DECISION_LABELS[p.teamDecision.outcome] } : null
  }));
  /** @type {Map<string, { needId: string, title: string, count: number }>} */
  const byNeed = new Map();
  for (const p of people) {
    const g = byNeed.get(p.needId) ?? { needId: p.needId, title: p.needTitle, count: 0 };
    g.count += 1;
    byNeed.set(p.needId, g);
  }
  return {
    scope,
    figure: { key: figure, label: labelOf(figure, people), count: people.length },
    byNeed: [...byNeed.values()].sort((a, b) => b.count - a.count),
    people
  };
}
