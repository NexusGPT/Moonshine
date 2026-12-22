/* The marks of a person beside the need's criteria (criterion order: must-have first), as one jsonb array.
   e = the evaluation row alias, needExpr = the need id expression. */
export const MARKS_JSON = (
  /** @type {string} */ e,
  /** @type {string} */ needExpr
) => `coalesce((select jsonb_agg(jsonb_build_object('criterionId', cr.id, 'text', cr.text,
    'priority', cr.priority, 'status', coalesce(m->>'status', 'not stated'), 'profileLine', m->>'profileLine')
    order by (cr.priority = 'must-have') desc, cr.id)
  from criterion cr
  left join lateral (select x as m from jsonb_array_elements(coalesce(${e}.marks, '[]'::jsonb)) x where x->>'criterionId' = cr.id limit 1) mm on true
  where cr.need_id = ${needExpr}), '[]'::jsonb)`;
