// Use case: the payload of the screen `calibration-results` (what counts, who moves) for one need.
import { FACTORS } from "../../../../src/contracts/index.mjs";
import { orderPeople, markCounts } from "../../domain/ranking/order.mjs";
import { readNeedData } from "./read-need-data.mjs";
import { fitLevels, readDifferently } from "./fit-levels.mjs";
import { levelsNow, agreementOf } from "./levels-now.mjs";
import { scoresFor } from "./recompute-scores.mjs";
import { withPractice } from "./practice.mjs";

/**
 * The rank of each person for a set of level rows: scorePerson, then the ranking's order
 * (score, must-haves met, likely, id). Out: Map personId → { rank, score }.
 * @param {ReturnType<typeof withPractice>} data  (who moves: the real people only, never the practice round's)
 * @param {any[]} levels
 */
function ranksWith(data, levels) {
  const marks = new Map(data.realPeople.map(p => [p.person.id, p.marks]));
  const rows = scoresFor({ people: data.realPeople, levels }).map(s => ({
    personId: s.personId,
    score: s.value,
    ...markCounts({ criteria: data.criteria, marks: /** @type {any[]} */ (marks.get(s.personId)) })
  }));
  return new Map(orderPeople(rows).map(r => [r.personId, { rank: r.rank, score: r.score }]));
}

/**
 * In: the database, the caller's scope and the need id (or null).
 * Computation: ONE statement (readNeedData). Fit on every answer (fitLevels): agreement, the answers read the
 * other way, the level the answers give each factor, and each factor's share = round(100 × weight / sum of weights).
 * Who moves: rank with the stored levels against rank with no level row (the order before any calibration).
 * Out: the payload of calibrationResultsPayloadSchema, or null when no need is visible to the caller.
 * @param {{ query: Function }} db
 * @param {{ memberId: string, role: string, teamId: string | null, needId: string | null }} scope
 */
export async function readCalibrationResults(db, scope) {
  const raw = await readNeedData(db, scope);
  if (!raw) return null;
  const data = withPractice(raw, new Date());
  const { fit, mapped, answersSaid } = fitLevels(data);
  const weights = fit.status === "fitted" ? /** @type {number[]} */ (fit.weights) : null;
  const sum = weights ? weights.reduce((s, w) => s + w, 0) : 0;
  const now = levelsNow(data.levels);
  const factors = FACTORS.map((factor, i) => ({
    ...now[i],
    answersSaid: /** @type {any} */ (answersSaid[factor]),
    share: weights && sum > 0 ? Math.round((100 * weights[i]) / sum) : 0,
    informed: fit.status === "fitted" ? fit.informedFactors.includes(factor) : false,
    criteria: data.criteria.filter(c => c.factor === factor)
  }));
  const before = ranksWith(data, []);
  const after = ranksWith(data, data.levels);
  const moves = data.realPeople
    .map(p => {
      const a = /** @type {{ rank: number, score: number | null }} */ (after.get(p.person.id));
      const { id, firstName, lastName, headline } = p.person;
      return {
        person: { id, firstName, lastName, headline },
        rank: a.rank,
        was: /** @type {any} */ (before.get(p.person.id)).rank,
        score: a.score,
        marks: p.marks
      };
    })
    .sort((x, y) => x.rank - y.rank);
  const calibratedAt =
    data.scores
      .map(s => s.calibratedAt)
      .filter(Boolean)
      .sort()
      .at(-1) ?? null;
  return {
    need: { id: data.needId, ownerMemberId: data.ownerMemberId, clientName: data.clientName },
    fit: mapped.status,
    agreement: agreementOf(fit),
    readDifferently: /** @type {any[]} */ (readDifferently({ people: data.people, answers: data.answers, weights })),
    factors,
    moves,
    movedCount: moves.filter(m => m.rank !== m.was).length,
    peopleCount: data.realPeople.length,
    calibratedAt
  };
}
