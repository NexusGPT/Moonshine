/* The `pipeline-list` read: the board's statement (readBoard), the same people grouped by stage.
   filter 'stuck' keeps the stuck rows only (J21.2: the stuck ones marked). */

/** @import { Database } from "../../db/database.mjs" */
/** @import { Me } from "../types.ts" */
/** @import { Scope } from "./sql-parts.mjs" */
import { readBoard } from "./read-board.mjs";
import { STAGES } from "../../../../src/contracts/base.mjs";

/** @param {{ db: Database, me: Me, scope: Scope, now: string, needId: string | null, filter?: string | null }} args */
export async function readPipelineList({ db, me, scope, now, needId, filter }) {
  const board = await readBoard({ db, me, scope, now, needId });
  const live = board.cards.filter(c => c.stopped === null && (filter !== "stuck" || c.stuck));
  const groups = STAGES.map(stage => {
    const rows = live.filter(c => c.stage === stage);
    return { stage, count: rows.length, rows };
  });
  return {
    scope,
    needId: needId ?? null,
    needs: board.needs,
    stuck: board.stuck,
    interviews: board.interviews,
    stopped: board.cards.filter(c => c.stopped !== null),
    empty: board.cards.length === 0,
    filter: filter ?? null,
    groups
  };
}
