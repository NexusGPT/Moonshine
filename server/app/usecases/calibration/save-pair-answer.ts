// Use case: save one answer of the member on a pair; when it completes the round, fit the levels and recompute the scores.
import type { Db } from "./read-need-data.ts";
import { latestAnswers, pairKey } from "../../domain/calibration/index.ts";
import { readNeedData } from "./read-need-data.ts";
import { roundOf, isRoundPair } from "./round.ts";
import { fitLevels, domainPeople } from "./fit-levels.ts";
import { writeLevels } from "./write-levels.ts";
import { recomputeScores } from "./recompute-scores.ts";
import { newId } from "./new-id.ts";
import { withPractice } from "./practice.ts";
import { CAL_WORDS, ID_PREFIX } from "./constants.ts";

const LOCK_SQL = "select pg_advisory_xact_lock(hashtext($1)) as locked";
const INSERT_ANSWER_SQL = `insert into pair_answer (id, need_id, person_a_id, person_b_id, pick, member_id, at, sample)
values ($1, $2, $3, $4, $5, $6, $7, false)`;

/** A refusal the controller turns into the contract error. */
export class CalibrationRefusal extends Error {
  code: "not-found" | "refused";
  field: string | null;
  constructor(code: "not-found" | "refused", message: string, field: string | null) {
    super(message);
    this.code = code;
    this.field = field;
  }
}

/**
 * In: the database, the caller's scope, the parsed input { needId, personAId, personBId, pick } and now.
 * Computation, in ONE transaction (a lock per need serialises two answers of one need):
 * 1. read the need's data; none visible → not-found.
 * 2. both people on the need's list, at least 8 people, and the pair is the current question or an asked one → else refused.
 * 3. insert ONE pair_answer row (need, person A, person B, the pick or `unsure`, who = the caller, at = now).
 * 4. if the round is now done: fit + map the levels (a level set by the member stays), store the levels that moved,
 * and recompute every score of the need when a level moved.
 * Out: `{ answerId, changes, fitted }`.
 */
export async function savePairAnswer(
  db: import("./read-need-data.ts").AppDb,
  {
    scope,
    input,
    now
  }: {
    scope: { memberId: string; role: string; teamId: string | null };
    input: { needId: string; personAId: string; personBId: string; pick: "a" | "b" | "unsure" };
    now: Date;
  }
) {
  return db.transaction(async (tx: Db) => {
    await tx.query(LOCK_SQL, [`calibration:${input.needId}`]);
    const raw = await readNeedData(tx, { ...scope, needId: input.needId });
    if (!raw) throw new CalibrationRefusal("not-found", CAL_WORDS.noNeed, "needId");
    const data = withPractice(raw, now);
    const queue = data.practice?.queue;
    const known = new Set(data.people.map(p => p.person.id));
    if (!known.has(input.personAId)) throw new CalibrationRefusal("refused", CAL_WORDS.unknownPerson, "personAId");
    if (!known.has(input.personBId)) throw new CalibrationRefusal("refused", CAL_WORDS.unknownPerson, "personBId");
    const people = domainPeople(data.people);
    const round = roundOf({ people, answers: data.answers, queue });
    if (round.state === "few") throw new CalibrationRefusal("refused", CAL_WORDS.findMore, "needId");
    if (!isRoundPair(round, input.personAId, input.personBId))
      throw new CalibrationRefusal("refused", CAL_WORDS.notAQuestion, "personBId");

    const prev = latestAnswers(data.answers).get(pairKey(input.personAId, input.personBId));
    const before = !prev
      ? null
      : prev.pick === "unsure" || prev.personAId === input.personAId
        ? prev.pick
        : prev.pick === "a"
          ? "b"
          : "a";
    const answerId = newId(ID_PREFIX.answer, now);
    await tx.query(INSERT_ANSWER_SQL, [
      answerId,
      data.needId,
      input.personAId,
      input.personBId,
      input.pick,
      scope.memberId,
      now.toISOString()
    ]);
    const changes = [{ record: "pair-answer", id: answerId, field: "pick", before, after: input.pick }];

    const answers = [...data.answers, { id: answerId, ...input, memberId: scope.memberId, at: now.toISOString() }];
    if (roundOf({ people, answers, queue }).state !== "done") return { answerId, changes, fitted: false };
    const { mapped } = fitLevels({ people: data.people, answers, levels: data.levels });
    if (mapped.status !== "fitted") return { answerId, changes, fitted: false };
    const levelChanges = await writeLevels(tx, {
      needId: data.needId,
      current: data.levels,
      wanted: mapped.levels,
      now
    });
    const scoreChanges = levelChanges.length
      ? await recomputeScores(tx, {
          needId: data.needId,
          people: data.realPeople,
          scores: data.scores,
          levels: mapped.levels,
          now
        })
      : [];
    return { answerId, changes: [...changes, ...levelChanges, ...scoreChanges], fitted: true };
  });
}
