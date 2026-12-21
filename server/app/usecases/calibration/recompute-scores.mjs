// Recompute the score of every person of one need from the factor levels (inside the caller's transaction).
// The evaluation rows are read, never written (CONTRACT "NOT enforced here": a new calibration leaves evaluation as it is).
import { scorePerson } from "../../domain/ranking/score.mjs";
import { ID_PREFIX } from "./constants.mjs";
import { newId } from "./new-id.mjs";

const UPSERT_SCORE_SQL = `
insert into score (id, need_id, person_id, value, factors, calibrated_at, computed_at, sample)
values ($1, $2, $3, $4, $5::jsonb, $6, $7, false)
on conflict (need_id, person_id) do update set value = excluded.value, factors = excluded.factors,
  calibrated_at = excluded.calibrated_at, computed_at = excluded.computed_at`;
const DELETE_SCORE_SQL = "delete from score where need_id = $1 and person_id = $2";

/**
 * Pure part. In: the people (factorMarks) and the factor-level rows.
 * Computation: scorePerson per person (domain-ranking: weight × mark / 4 over the factors not Ignored).
 * Out: `[{ personId, value: 0..100 | null, factors: [{ factor, weight }] }]` in person id order.
 * @param {{ people: import('./read-need-data.mjs').PersonRow[], levels: { factor: string, importance: string, weight: number, setBy: string }[] }} input
 */
export function scoresFor({ people, levels }) {
  return people.map(p => {
    const s = scorePerson({ factorMarks: p.factorMarks, factorLevels: /** @type {any} */ (levels) });
    return {
      personId: p.person.id,
      value: s.value,
      factors: s.factors.map(({ factor, weight }) => ({ factor, weight }))
    };
  });
}

/**
 * In: the transaction, the need, its people, the current score rows and the new level rows.
 * Computation: one upsert per person whose score is a number; a person whose score becomes null (no factor
 * counts) loses its score row, since a score row must hold a number. `calibratedAt` = now when any level row exists.
 * Out: the contract changes of `score.value` that moved.
 * @param {{ query: Function }} tx
 * @param {{ needId: string, people: import('./read-need-data.mjs').PersonRow[], scores: { id: string, personId: string, value: number }[],
 *   levels: { factor: string, importance: string, weight: number, setBy: string }[], now: Date }} input
 */
export async function recomputeScores(tx, { needId, people, scores, levels, now }) {
  const old = new Map(scores.map(s => [s.personId, s]));
  const at = now.toISOString();
  const calibratedAt = levels.length > 0 ? at : null;
  /** @type {{ record: string, id: string, field: string, before: any, after: any }[]} */
  const changes = [];
  for (const s of scoresFor({ people, levels })) {
    const was = old.get(s.personId);
    if (s.value === null) {
      if (was) {
        await tx.query(DELETE_SCORE_SQL, [needId, s.personId]);
        changes.push({ record: "score", id: was.id, field: "value", before: was.value, after: null });
      }
      continue;
    }
    const id = was?.id ?? newId(ID_PREFIX.score, now);
    await tx.query(UPSERT_SCORE_SQL, [id, needId, s.personId, s.value, JSON.stringify(s.factors), calibratedAt, at]);
    if (was?.value !== s.value)
      changes.push({ record: "score", id, field: "value", before: was?.value ?? null, after: s.value });
  }
  return changes;
}
