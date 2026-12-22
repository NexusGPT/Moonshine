/* The steps of the search job (see run-job.ts for their order).
   prepare        the need's context, read once (need-context.ts).
   findProfiles   the people of the sources (sources.ts; injectable as `findPeople`).
   alreadyWritten the person ids this need already holds an evaluation for (write-person.ts).
   processProfile one profile:
     1. judge it (judge.ts: the AI step judge-profile through runStep, schema-checked, every criterion marked once);
        a failure keeps the profile as NOT SCORED: evaluation with every criterion "not stated", 8 null factor
        marks, reason line "Not scored: <the real reason>", no score row;
     2. write the rows in one transaction (write-person.ts);
     4. publish `record.changed { record: 'evaluation', id, screens: ['people'] }` to the person who started the job.
   The score is the ranking part's own number: imported, never computed here. */

import type { Database } from "../../db/database.ts";
import type { SearchJob, Mark, Trait, FactorMark } from "../../../../src/contracts/types.ts";
import type { NeedContext } from "./need-context.ts";
import type { Profile, SearchPerson } from "./sources.ts";
import type { Publish } from "../../usecases/types.ts";
/** What the job runs, step by step (run-job.ts). */
export type Steps = {
  sample: boolean;
  prepare: (a: { db: Database; job: SearchJob }) => Promise<NeedContext>;
  findProfiles: (a: { db: Database; job?: SearchJob | null; ctx: { unit: string | null } }) => Promise<Profile[]>;
  alreadyWritten: (a: { db: Database; job: SearchJob; ctx: NeedContext; profiles: Profile[] }) => Promise<Set<string>>;
  processProfile: (a: {
    db: Database;
    job: SearchJob;
    ctx: NeedContext;
    profile: Profile;
    publish: Publish;
  }) => Promise<{ outcome: string }>;
};
import { FACTORS } from "../../../../src/contracts/index.ts";
import { rankNeed } from "../../domain/ranking/rank-need.ts";
import { loadNeedContext } from "./need-context.ts";
import { samplePeople } from "./sources.ts";
import { judgeProfile } from "./judge.ts";
import { writePerson, heldPersonIds } from "./write-person.ts";
import { TIME_ZONE, NOT_SCORED_PREFIX, PEOPLE_SCREENS } from "./constants.ts";

const LOG = "[app:search-job]";

/** The evaluation of a profile the judge could not score. */
export function notScoredEvaluation(
  criteria: { id: string }[],
  reason: unknown
): { marks: Mark[]; traits: Trait[]; factorMarks: FactorMark[]; reasonLine: string } {
  return {
    marks: criteria.map(c => ({ criterionId: c.id, status: "not stated", profileLine: null })),
    traits: [],
    factorMarks: FACTORS.map(factor => ({ factor, mark: null, basisLine: null })),
    reasonLine: `${NOT_SCORED_PREFIX}${String(reason).slice(0, 300)}`
  };
}

/** The ranking part's verdict on one judged person: { ruledOut } or { score } (score null: no factor mark). */
export function decide({
  ctx,
  person,
  evaluation,
  viewerMemberId,
  now
}: {
  ctx: NeedContext;
  person: SearchPerson;
  evaluation: {
    marks: import("../../domain/hard-rules/must-have-contradicted.ts").Mark[];
    factorMarks: import("../../domain/ranking/score.ts").FactorMark[];
  };
  viewerMemberId: string;
  now: Date;
}) {
  const { ranked, ruledOut } = rankNeed({
    people: [
      {
        id: person.id,
        experiences: person.experiences ?? [],
        notice: person.notice ?? null,
        marks: evaluation.marks,
        factorMarks: evaluation.factorMarks,
        messages: []
      }
    ],
    criteria: ctx.criteria,
    factorLevels: ctx.factorLevels,
    clients: ctx.clients,
    broughtBack: ctx.broughtBack,
    viewerMemberId,
    now: now.toISOString(),
    timeZone: TIME_ZONE
  });
  if (ruledOut.length) return { ruledOut: { rule: ruledOut[0].rule, reason: ruledOut[0].reason }, score: null };
  const r = ranked[0];
  if (r.score === null) return { ruledOut: null, score: null };
  return {
    ruledOut: null,
    score: { value: r.score, factors: r.factors.map(f => ({ factor: f.factor, weight: f.weight })) }
  };
}

export function createSteps({
  runStep,
  findPeople = samplePeople,
  now = () => new Date()
}: {
  runStep?: import("./judge.ts").RunStep;
  findPeople?: (a: { db: Database; unit: string | null; now: () => Date }) => Promise<Profile[]>;
  now?: () => Date;
} = {}): Steps {
  return {
    sample: true,
    prepare: ({ db, job }) => loadNeedContext(db, job.needId),
    findProfiles: ({ db, ctx }) => findPeople({ db, unit: ctx.unit, now }),
    alreadyWritten: ({ db, job, profiles }) =>
      heldPersonIds(
        db,
        job.needId,
        profiles.map(p => p.key)
      ),
    processProfile: async ({ db, job, ctx, profile, publish }) => {
      const at = now();
      let evaluation;
      let outcome;
      try {
        evaluation = await judgeProfile({ runStep, ctx, person: profile.person, asOf: at.toISOString().slice(0, 10) });
        outcome = "judged";
      } catch (e) {
        console.error(`${LOG} job ${job.id}: profile ${profile.key} not scored: ${e instanceof Error ? e.message : e}`);
        evaluation = notScoredEvaluation(ctx.criteria, e instanceof Error ? e.message : e);
        outcome = "failed";
      }
      const verdict =
        outcome === "failed"
          ? { ruledOut: null, score: null }
          : decide({ ctx, person: profile.person, evaluation, viewerMemberId: job.startedBy, now: at });
      const res = await writePerson({
        db,
        needId: job.needId,
        profile,
        evaluation,
        score: verdict.score,
        ruledOut: verdict.ruledOut,
        now: at
      });
      if (!res.written) return { outcome: "already-held" };
      try {
        publish(job.startedBy, {
          event: "record.changed",
          payload: { record: "evaluation", id: res.evaluationId, screens: PEOPLE_SCREENS }
        });
      } catch (e) {
        console.error(
          `${LOG} job ${job.id}: the event for ${profile.key} was not published: ${e instanceof Error ? e.message : e}`
        );
      }
      return { outcome: outcome === "failed" ? "failed" : verdict.ruledOut ? "ruled-out" : "scored" };
    }
  };
}

/** The steps the route uses: the step runner the settings name and tonight's sample sources. */
export const defaultSteps = createSteps();
