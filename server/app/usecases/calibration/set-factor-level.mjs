// Use case: the member sets one factor's level by hand; the scores of the need are recomputed.
/** @import { Db } from "./read-need-data.mjs" */
import { LEVEL_WEIGHTS } from "../../domain/ranking/constants.mjs";
import { readNeedData } from "./read-need-data.mjs";
import { writeLevels } from "./write-levels.mjs";
import { recomputeScores } from "./recompute-scores.mjs";
import { CalibrationRefusal } from "./save-pair-answer.mjs";
import { CAL_WORDS } from "./constants.mjs";

const LOCK_SQL = "select pg_advisory_xact_lock(hashtext($1)) as locked";

/**
 * In: the database, the caller's scope, the parsed input { needId, factor, importance } and now.
 * Computation, in ONE transaction (same lock per need as an answer):
 * 1. read the need's data; none visible → not-found.
 * 2. store the row (need, factor) with the importance, setBy `member` and weight = LEVEL_WEIGHTS[importance]
 *    (the weight the ranking gives a hand level), even when the importance is the same (it becomes "set by you").
 * 3. recompute every score of the need with the new rows.
 * Out: `{ changes }`.
 * @param {import('./read-need-data.mjs').AppDb} db
 * @param {{ scope: { memberId: string, role: string, teamId: string | null }, input: import('../../../../src/contracts/types.ts').ActionInput<'set-factor-level'>, now: Date }} args
 */
export async function setFactorLevel(db, { scope, input, now }) {
  return db.transaction(async (/** @type {Db} */ tx) => {
    await tx.query(LOCK_SQL, [`calibration:${input.needId}`]);
    const data = await readNeedData(tx, { ...scope, needId: input.needId });
    if (!data) throw new CalibrationRefusal("not-found", CAL_WORDS.noNeed, "needId");
    /** @type {import('./read-need-data.mjs').Level} */
    const wanted = {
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
