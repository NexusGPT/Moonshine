// Use case: the member sets one factor's level by hand; the scores of the need are recomputed.
import type { Db } from "./read-need-data.ts";
import { LEVEL_WEIGHTS } from "../../domain/ranking/constants.ts";
import { readNeedData } from "./read-need-data.ts";
import { writeLevels } from "./write-levels.ts";
import { recomputeScores } from "./recompute-scores.ts";
import { CalibrationRefusal } from "./save-pair-answer.ts";
import { CAL_WORDS } from "./constants.ts";

const LOCK_SQL = "select pg_advisory_xact_lock(hashtext($1)) as locked";

/**
 * In: the database, the caller's scope, the parsed input { needId, factor, importance } and now.
 * Computation, in ONE transaction (same lock per need as an answer):
 * 1. read the need's data; none visible → not-found.
 * 2. store the row (need, factor) with the importance, setBy `member` and weight = LEVEL_WEIGHTS[importance]
 * (the weight the ranking gives a hand level), even when the importance is the same (it becomes "set by you").
 * 3. recompute every score of the need with the new rows.
 * Out: `{ changes }`.
 */
export async function setFactorLevel(
  db: import("./read-need-data.ts").AppDb,
  {
    scope,
    input,
    now
  }: {
    scope: { memberId: string; role: string; teamId: string | null };
    input: import("../../../../src/contracts/types.ts").ActionInput<"set-factor-level">;
    now: Date;
  }
) {
  return db.transaction(async (tx: Db) => {
    await tx.query(LOCK_SQL, [`calibration:${input.needId}`]);
    const data = await readNeedData(tx, { ...scope, needId: input.needId });
    if (!data) throw new CalibrationRefusal("not-found", CAL_WORDS.noNeed, "needId");
    const wanted: import("./read-need-data.ts").Level = {
      factor: input.factor,
      importance: input.importance,
      weight: LEVEL_WEIGHTS[input.importance],
      setBy: "member"
    };
    const levelChanges = await writeLevels(tx, { needId: data.needId, current: data.levels, wanted: [wanted], now });
    const levels = [...data.levels.filter(l => l.factor !== input.factor), wanted];
    const scoreChanges = await recomputeScores(tx, {
      needId: data.needId,
      people: data.people,
      scores: data.scores,
      levels,
      now
    });
    return { changes: [...levelChanges, ...scoreChanges] };
  });
}
