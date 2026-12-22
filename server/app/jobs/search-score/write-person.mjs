/* The rows of ONE judged profile, in ONE transaction:
   - person: inserted when its id is new; an existing person row is left as it is (another need may hold it).
   - evaluation: on conflict (need_id, person_id) nothing. When this insert writes no row, the person is already
     on this need (a resumed job, two jobs racing): NOTHING else is written, so no person is written twice.
   - source: one row (kind and detail of the source), only with a new evaluation and only when the person has no
     source row of that kind yet (`source` has no need column: it says where a person came from, once per kind).
   - score: only for a KEPT scored person with a value (never for a ruled-out or a not-scored one).
   - ruled_out: only for a person set aside by the ranking part's rules, with its rule and reason.
   Out: { written: boolean, evaluationId }. */

/** @import { Database, Queryable, Rows } from "../../db/database.mjs" */
/** @import { Profile } from "./sources.mjs" */
import { randomBytes } from "node:crypto";

const id = (/** @type {string} */ prefix, /** @type {Date} */ now) =>
  `${prefix}-${String(now.getTime()).padStart(13, "0")}-${randomBytes(4).toString("hex")}`;
const j = (/** @type {unknown} */ v) => JSON.stringify(v);

const PERSON_SQL = `insert into person (id, first_name, last_name, headline, location, profile_url, languages, experiences, education, notice, fetched_at, sample)
  values ($1, $2, $3, $4, $5::jsonb, $6, $7::jsonb, $8::jsonb, $9::jsonb, $10, $11, $12) on conflict (id) do nothing`;
const EVALUATION_SQL = `insert into evaluation (id, need_id, person_id, marks, traits, factor_marks, reason_line, computed_at, sample)
  values ($1, $2, $3, $4::jsonb, $5::jsonb, $6::jsonb, $7, $8, $9) on conflict (need_id, person_id) do nothing returning id`;
const SOURCE_SQL = `insert into source (id, person_id, thread_id, kind, detail, at, sample)
  select $1, $2, null, $3, $4, $5, $6 where not exists (select 1 from source s where s.person_id = $2 and s.kind = $3)`;
const SCORE_SQL = `insert into score (id, need_id, person_id, value, factors, calibrated_at, computed_at, sample)
  values ($1, $2, $3, $4, $5::jsonb, null, $6, $7) on conflict (need_id, person_id) do nothing`;
const RULED_OUT_SQL = `insert into ruled_out (id, need_id, person_id, rule, reason, at, brought_back, sample) values ($1, $2, $3, $4, $5, $6, null, $7)`;

/**
 * @param {{ db: Database, needId: string, profile: Profile,
 *   evaluation: { marks: object[], traits: object[], factorMarks: object[], reasonLine: string, sample?: boolean },
 *   score: { value: number, factors: { factor: string, weight: number }[] } | null,
 *   ruledOut: { rule: string, reason: string } | null, now: Date }} a
 */
export async function writePerson({ db, needId, profile, evaluation, score, ruledOut, now }) {
  const p = profile.person;
  const at = now.toISOString();
  const sample = p.sample === true;
  return db.transaction(async (/** @type {Queryable} */ tx) => {
    await tx.query(PERSON_SQL, [
      p.id,
      p.firstName,
      p.lastName,
      p.headline ?? null,
      p.location ? j(p.location) : null,
      p.profileUrl ?? null,
      j(p.languages ?? []),
      j(p.experiences ?? []),
      j(p.education ?? []),
      p.notice ?? null,
      p.fetchedAt,
      sample
    ]);
    const evaluationId = id("ev", now);
    const ev = await tx.query(EVALUATION_SQL, [
      evaluationId,
      needId,
      p.id,
      j(evaluation.marks),
      j(evaluation.traits),
      j(evaluation.factorMarks),
      evaluation.reasonLine,
      at,
      sample || evaluation.sample === true
    ]);
    if (ev.rowCount === 0) return { written: false, evaluationId: null };
    await tx.query(SOURCE_SQL, [id("src", now), p.id, profile.sourceKind, profile.sourceDetail ?? null, at, sample]);
    if (ruledOut)
      await tx.query(RULED_OUT_SQL, [id("ro", now), needId, p.id, ruledOut.rule, ruledOut.reason, at, sample]);
    else if (score)
      await tx.query(SCORE_SQL, [
        id("sc", now),
        needId,
        p.id,
        score.value,
        j(score.factors),
        at,
        sample || evaluation.sample === true
      ]);
    return { written: true, evaluationId };
  });
}

/** The person ids among `keys` this need already holds an evaluation for (one statement). */
export async function heldPersonIds(
  /** @type {Database} */ db,
  /** @type {string} */ needId,
  /** @type {string[]} */ keys
) {
  if (keys.length === 0) return new Set();
  /** @type {Rows<{ personId: string }>} */
  const { rows } = await db.query(
    "select person_id from evaluation where need_id = $1 and person_id = any($2::text[])",
    [needId, keys]
  );
  return new Set(rows.map(r => r.personId));
}
