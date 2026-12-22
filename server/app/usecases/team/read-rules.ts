/* Screen read `rules` (Rules of contact): the clients of the firm behind the fixed rule, every rule of
   contact with the names it points at and who set it, and the people the add box may pick. ONE statement.
   In: db (port: query). Out: { clients, rules, addable, addableTotal }. */

import type { Rows, Queryable } from "../../db/database.ts";
import { iso, nameRef } from "./sql-parts.ts";

/** The add box lists at most this many people (by last name); `addableTotal` counts them all. */
export const ADDABLE_LIMIT = 200;

export const READ_RULES_SQL = `
with addable as (
  select p.id, trim(p.first_name || ' ' || p.last_name) as name, p.headline, p.last_name, p.first_name
    from person p
   where not exists (select 1 from rule_of_contact r where r.target->>'kind' = 'person' and r.target->>'personId' = p.id)
)
select jsonb_build_object(
  'clients', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name, 'unit', c.unit, 'decider', c.decider,
                                                          'earlierPlacements', c.earlier_placements, 'ownClient', c.own_client,
                                                          'sample', c.sample)
                                        order by c.unit nulls last, c.name, c.id) from client c), '[]'::jsonb),
  'rules', coalesce((select jsonb_agg(jsonb_build_object(
      'id', r.id,
      'target', case when r.target->>'kind' = 'person'
                     then jsonb_build_object('kind', 'person', 'personId', r.target->>'personId',
                                             'name', coalesce(trim(pp.first_name || ' ' || pp.last_name), r.target->>'personId'))
                     else jsonb_build_object('kind', 'client', 'clientId', r.target->>'clientId', 'name', coalesce(rc.name, r.target->>'clientId')) end,
      'reason', r.reason, 'scope', r.scope, 'team', ${nameRef("r.team_id", "rt.name")},
      'setBy', ${nameRef("r.set_by", "sb.name")}, 'at', ${iso("r.at")}, 'sample', r.sample)
      order by r.at desc, r.id)
      from rule_of_contact r
      left join person pp on r.target->>'kind' = 'person' and pp.id = r.target->>'personId'
      left join client rc on r.target->>'kind' = 'client' and rc.id = r.target->>'clientId'
      left join team rt on rt.id = r.team_id
      left join member sb on sb.id = r.set_by), '[]'::jsonb),
  'addable', coalesce((select jsonb_agg(jsonb_build_object('id', a.id, 'name', a.name, 'headline', a.headline) order by a.last_name, a.first_name, a.id)
                         from (select * from addable order by last_name, first_name, id limit ${ADDABLE_LIMIT}) a), '[]'::jsonb),
  'addableTotal', (select count(*) from addable)
) as data`;

export async function readRules(db: Queryable) {
  const { rows }: Rows<{ data: { clients: unknown } }> = await db.query(READ_RULES_SQL);
  return rows[0].data;
}
