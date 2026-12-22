// Use case: the payload of the screen `calibration` (the pair questions) for one need.
import { readNeedData } from "./read-need-data.mjs";
import { roundOf } from "./round.mjs";
import { fitLevels, domainPeople } from "./fit-levels.mjs";
import { levelsNow, agreementOf } from "./levels-now.mjs";
import { MIN_PEOPLE_TO_CALIBRATE } from "./constants.mjs";
import { withPractice } from "./practice.mjs";

/**
 * In: the database, the caller's scope ({ memberId, role, teamId }) and the need id (or null).
 * Computation: ONE statement (readNeedData); the round (roundOf); when the round is done, the fit gives the agreement.
 * Out: the payload of calibrationPayloadSchema, or null when no need is visible to the caller.
 * @param {import('./read-need-data.mjs').Db} db
 * @param {{ memberId: string, role: string, teamId: string | null, needId: string | null }} scope
 */
export async function readCalibration(db, scope) {
  const raw = await readNeedData(db, scope);
  if (!raw) return null;
  const data = withPractice(raw, new Date());
  const round = roundOf({ people: domainPeople(data.people), answers: data.answers, queue: data.practice?.queue });
  const fit = round.state === "done" ? fitLevels(data).fit : null;
  const inRound = new Set(round.pairs.flatMap(p => [p.personAId, p.personBId]));
  return {
    need: { id: data.needId, ownerMemberId: data.ownerMemberId, clientName: data.clientName },
    state: round.state,
    peopleCount: data.practice ? data.realPeople.length : round.peopleCount,
    peopleNeeded: MIN_PEOPLE_TO_CALIBRATE,
    counter: { number: round.number, total: round.total },
    progress: { answered: round.answered, needed: round.needed },
    unsureCount: round.unsureCount,
    current: round.current,
    pairs: round.pairs,
    people: data.people.filter(p => inRound.has(p.person.id)),
    criteria: data.criteria,
    levels: levelsNow(data.levels),
    agreement: fit ? agreementOf(fit) : null,
    practice: data.practice !== null,
    practiceCount: data.practice ? data.people.length : 0,
    lastAnswerAt: data.answers.length ? data.answers[data.answers.length - 1].at : null
  };
}
