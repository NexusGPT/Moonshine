/* The `pipeline` board read: one statement (readBoard), then the seven columns in board order.
   A stopped card (latest decision Skip) stands in `stopped`, never in a column. */

import type { Database } from "../../db/database.ts";
import type { Me } from "../types.ts";
import type { Scope } from "./sql-parts.ts";
import { readBoard } from "./read-board.ts";
import { STAGES } from "../../../../src/contracts/base.ts";
import { STAGE_KEYS } from "../../../../src/contracts/screens/api-pipeline.ts";

export async function readPipeline({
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
  const board = await readBoard({ db, me, scope, now, needId });
  const live = board.cards.filter(c => c.stopped === null);
  const columns = STAGES.map(stage => {
    const cards = live.filter(c => c.stage === stage);
    return { stage, key: STAGE_KEYS[stage], count: cards.length, cards };
  });
  return {
    scope,
    needId: needId ?? null,
    needs: board.needs,
    stuck: board.stuck,
    interviews: board.interviews,
    stopped: board.cards.filter(c => c.stopped !== null),
    empty: board.cards.length === 0,
    columns
  };
}
