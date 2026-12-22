// Store factor-level rows of one need (inside the caller's transaction) and say what changed.
import { ID_PREFIX } from "./constants.mjs";
import { newId } from "./new-id.mjs";

const UPSERT_LEVEL_SQL = `
insert into factor_level (id, need_id, factor, importance, weight, set_by, sample)
values ($1, $2, $3, $4, $5, $6, false)
on conflict (need_id, factor) do update set importance = excluded.importance, weight = excluded.weight, set_by = excluded.set_by
returning id`;

/**
 * In: the transaction, the need id, the current rows and the wanted rows ({ factor, importance, weight, setBy }).
 * Computation: each wanted row that differs from its current row (importance, weight or setBy) is upserted
 * on the key (need, factor); an equal row is not written.
 * Out: the contract changes, one per field that moved (`importance`, `setBy`), with before and after.
 * @param {import('./read-need-data.mjs').Db} tx
 * @param {{ needId: string, current: import('./read-need-data.mjs').LevelRow[], wanted: import('./read-need-data.mjs').Level[], now: Date }} input
 */
export async function writeLevels(tx, { needId, current, wanted, now }) {
  const byFactor = new Map(current.map(r => [r.factor, r]));
  /** @type {import('../../../../src/contracts/types.ts').Change[]} */
  const changes = [];
  for (const w of wanted) {
    const was = byFactor.get(w.factor);
    if (was && was.importance === w.importance && was.weight === w.weight && was.setBy === w.setBy) continue;
    /** @type {{ rows: { id: string }[] }} */
    const { rows } = await tx.query(UPSERT_LEVEL_SQL, [
      was?.id ?? newId(ID_PREFIX.level, now),
      needId,
      w.factor,
      w.importance,
      w.weight,
      w.setBy
    ]);
    const id = rows[0].id;
    changes.push({
      record: "factor-level",
      id,
      field: "importance",
      before: was?.importance ?? null,
      after: w.importance
    });
    if ((was?.setBy ?? null) !== w.setBy)
      changes.push({ record: "factor-level", id, field: "setBy", before: was?.setBy ?? null, after: w.setBy });
  }
  return changes;
}
