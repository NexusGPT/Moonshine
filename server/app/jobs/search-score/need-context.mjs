/** @import { Database, Rows } from "../../db/database.mjs" */
/** @import { Criterion } from "../../domain/hard-rules/must-have-contradicted.mjs" */
/** @import { Client } from "../../domain/hard-rules/works-at-client.mjs" */
/** @import { FactorLevel } from "../../domain/ranking/score.mjs" */
/** What every step of a search needs of the need, read once per job.
    @typedef {{ needId: string, unit: string | null, needTitle: string, criteria: (Criterion & { text: string, factor: string | null })[],
      factorLevels: FactorLevel[], clients: Client[], broughtBack: string[] }} NeedContext */
const NEED_CONTEXT_SQL = `select n.id, n.client_text, n.unit,
  coalesce((select json_agg(json_build_object('id', c.id, 'text', c.text, 'priority', c.priority, 'factor', c.factor) order by c.id)
    from criterion c where c.need_id = n.id), '[]'::json) as criteria,
  coalesce((select json_agg(json_build_object('factor', f.factor, 'importance', f.importance, 'weight', f.weight, 'setBy', f.set_by) order by f.factor, f.id)
    from factor_level f where f.need_id = n.id), '[]'::json) as factor_levels,
  coalesce((select json_agg(json_build_object('id', cl.id, 'name', cl.name, 'ownClient', cl.own_client) order by cl.id)
    from client cl where cl.own_client), '[]'::json) as clients,
  coalesce((select json_agg(distinct r.person_id) from ruled_out r where r.need_id = n.id and r.brought_back is not null), '[]'::json) as brought_back
  from need n where n.id = $1`;

/** The need's title for the judge task: the first non-empty line of the client's text, at most 120 characters. */
/** @param {string | null | undefined} clientText */
export function needTitleOf(clientText) {
  const line = String(clientText ?? "")
    .split(/\r?\n/)
    .map(l => l.trim())
    .find(l => l.length > 0);
  return line ? line.slice(0, 120) : "Need";
}

/** @param {Database} db @param {string} needId @returns {Promise<NeedContext>} */
export async function loadNeedContext(db, needId) {
  /** @type {Rows<{ id: string, clientText: string, unit: string | null, criteria: NeedContext["criteria"], factorLevels: FactorLevel[], clients: Client[], broughtBack: string[] }>} */
  const { rows } = await db.query(NEED_CONTEXT_SQL, [needId]);
  const r = rows[0];
  if (!r) throw new Error(`the need ${needId} of this search no longer exists`);
  return {
    needId: r.id,
    unit: r.unit ?? null,
    needTitle: needTitleOf(r.clientText),
    criteria: r.criteria,
    factorLevels: r.factorLevels,
    clients: r.clients,
    broughtBack: r.broughtBack
  };
}
