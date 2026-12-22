/* Use case: read "Add an insight" (screen dash-a-build): the measure catalogue, the person's tiles
   and the preview of the picked measure x split x chart, in one SQL statement (the flow facts).
   In: { db, me, scope, now, pick: { measure, split, chart } | null }. Out: contract dashABuildPayloadSchema. */

/** @import { Database } from "../../db/database.mjs" */
/** @import { Me } from "../types.ts" */
/** @import { Scope } from "./scope-sql.mjs" */
import { CHART_TYPES } from "../../../../src/contracts/base.mjs";
import { readFlowFacts } from "./flow-facts.mjs";
import { tileFigure, tilesWithFigures } from "./figures.mjs";
import { measureOptions, MEASURE_RULES } from "./measures.mjs";

/** @param {{ db: Database, me: Me, scope: Scope, now: string, pick: { measure: string, split?: string | null, chart?: string } | null }} args */
export async function readDashABuild({ db, me, scope, now, pick }) {
  const facts = await readFlowFacts(db, { me, scope, now });
  const tiles = tilesWithFigures(facts);
  let preview = null;
  if (pick?.measure && MEASURE_RULES[pick.measure]) {
    const rule = MEASURE_RULES[pick.measure];
    const split = pick.split === undefined ? rule.proposedSplit : pick.split;
    preview = tileFigure(facts, { measure: pick.measure, split, chart: pick.chart ?? rule.proposedChart }).figure;
  }
  return {
    scope,
    measures: measureOptions(),
    charts: [...CHART_TYPES],
    tiles,
    preview,
    nextPosition: tiles.filter(t => t.mine).reduce((m, t) => Math.max(m, t.position + 1), 0)
  };
}
