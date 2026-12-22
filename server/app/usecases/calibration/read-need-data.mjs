// The port of the calibration use cases to the database: everything about ONE need, in ONE statement.

/**
 * The need is chosen by its id, or, with no id, the caller's latest open need. Scope (from the signed-in
 * person, never from the request body): the need's owner is the caller, or the caller is a partner and the
 * owner's membership in force is in the caller's team.
 * People = the need's evaluation rows joined to person, minus people ruled out and not brought back.
 */
export const NEED_DATA_SQL = `
with n as (
  select nd.id, nd.owner_member_id, nd.client_id, nd.client_text
  from need nd
  where (($4::text is not null and nd.id = $4::text) or ($4::text is null and nd.owner_member_id = $1::text and nd.status = 'open'))
    and (nd.owner_member_id = $1::text or ($2::text = 'partner' and exists (
      select 1 from membership m
      where m.member_id = nd.owner_member_id and m.team_id = $3::text and m.effective_from <= current_date
        and not exists (select 1 from membership m2 where m2.member_id = m.member_id and m2.effective_from <= current_date
          and (m2.effective_from > m.effective_from or (m2.effective_from = m.effective_from and m2.id > m.id))))))
  order by nd.created_at desc, nd.id desc
  limit 1
)
select
  n.id as need_id,
  n.owner_member_id,
  n.client_text as need_text,
  (select c.name from client c where c.id = n.client_id) as client_name,
  coalesce((select json_agg(json_build_object('id', cr.id, 'text', cr.text, 'priority', cr.priority, 'factor', cr.factor) order by cr.id)
    from criterion cr where cr.need_id = n.id), '[]'::json) as criteria,
  coalesce((select json_agg(json_build_object(
      'person', json_build_object('id', p.id, 'firstName', p.first_name, 'lastName', p.last_name, 'headline', p.headline,
        'location', p.location, 'languages', p.languages, 'experiences', p.experiences, 'education', p.education),
      'marks', e.marks, 'factorMarks', e.factor_marks) order by e.person_id)
    from evaluation e join person p on p.id = e.person_id
    where e.need_id = n.id
      and not exists (select 1 from ruled_out r where r.need_id = n.id and r.person_id = e.person_id
        and (r.brought_back is null or r.brought_back = 'null'::jsonb))), '[]'::json) as people,
  coalesce((select json_agg(json_build_object('id', a.id, 'personAId', a.person_a_id, 'personBId', a.person_b_id, 'pick', a.pick,
      'memberId', a.member_id, 'at', to_char(a.at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')) order by a.at, a.id)
    from pair_answer a where a.need_id = n.id), '[]'::json) as answers,
  coalesce((select json_agg(json_build_object('id', l.id, 'factor', l.factor, 'importance', l.importance, 'weight', l.weight, 'setBy', l.set_by) order by l.factor)
    from factor_level l where l.need_id = n.id), '[]'::json) as levels,
  coalesce((select json_agg(json_build_object('id', s.id, 'personId', s.person_id, 'value', s.value,
      'calibratedAt', to_char(s.calibrated_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')) order by s.person_id)
    from score s where s.need_id = n.id), '[]'::json) as scores
from n`;

/**
 * @typedef {{ id: string, personAId: string, personBId: string, pick: 'a' | 'b' | 'unsure', memberId: string, at: string }} AnswerRow
 * @typedef {import('../../domain/calibration/map-levels.mjs').Level} Level  a level row before it is stored
 * @typedef {Level & { id: string }} LevelRow
 * @typedef {import('zod').infer<typeof import('../../../../src/contracts/screens/api-calibration.mjs').calibrationPersonSchema>} PersonRow
 * @typedef {import('zod').infer<typeof import('../../../../src/contracts/screens/api-calibration.mjs').calibrationCriterionSchema>} CriterionRow
 * @typedef {{ needId: string, ownerMemberId: string, needText: string | null, clientName: string | null, criteria: CriterionRow[],
 *   people: PersonRow[], answers: AnswerRow[], levels: LevelRow[], scores: { id: string, personId: string, value: number, calibratedAt: string | null }[] }} NeedData
 */

/**
 * The database or a transaction; each query names the row its statement gives.
 * @typedef {{ query: <Row>(text: string, params?: unknown[]) => Promise<{ rows: Row[] }> }} Db
 * @typedef {Db & { transaction: <T>(fn: (tx: Db) => Promise<T>) => Promise<T> }} AppDb
 */

/**
 * @param {Db} db
 * @param {{ memberId: string, role: string, teamId: string | null, needId: string | null }} scope
 * @returns {Promise<NeedData | null>} null when no need is visible to the caller
 */
export async function readNeedData(db, { memberId, role, teamId, needId }) {
  /** @type {{ rows: NeedData[] }} */
  const { rows } = await db.query(NEED_DATA_SQL, [memberId, role, teamId, needId]);
  return rows[0] ?? null;
}
