/* Use case: read Dashboard A "Flow" (screen dash-a) for one person and one scope, in one SQL statement.
   In: { db, me, scope, now }. Out: the dash-a payload (contract dashAPayloadSchema). */

/** @import { Database } from "../../db/database.mjs" */
/** @import { Me } from "../types.ts" */
/** @import { Scope } from "./scope-sql.mjs" */
import { DASH_SCOPE_LABELS } from "../../../../src/contracts/screens/api-dashboard.mjs";
import { readFlowFacts } from "./flow-facts.mjs";
import { funnel, needRows, kpis, tilesWithFigures } from "./figures.mjs";

/** @param {{ db: Database, me: Me, scope: Scope, now: string }} args */
export async function readDashA({ db, me, scope, now }) {
  const facts = await readFlowFacts(db, { me, scope, now });
  const columns = funnel(facts);
  return {
    scope,
    me: { memberId: me.member.id, name: me.member.name, role: me.role },
    team: me.team ? { id: me.team.id, name: me.team.name } : null,
    found: facts.found,
    kept: facts.kept,
    funnel: columns,
    needs: needRows(facts, now),
    kpis: kpis(facts),
    waiting: {
      count: facts.waiting.length,
      label: `Waiting for a team decision: ${facts.waiting.length}`,
      people: facts.waiting.map(w => ({
        personId: w.personId,
        name: w.name,
        headline: w.headline,
        needId: w.needId,
        needTitle: w.needTitle,
        member: { id: w.memberId, name: w.memberName },
        stage: w.stage,
        keptAt: w.keptAt,
        sample: w.sample
      }))
    },
    tiles: tilesWithFigures(facts),
    updatedAt: now,
    empty: facts.found === 0 && columns.every(c => c.count === 0) && facts.waiting.length === 0
  };
}

export const scopeLabel = (/** @type {Scope} */ scope) => DASH_SCOPE_LABELS[scope];
