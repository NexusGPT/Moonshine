// Moonshine screen payloads of the api lane `api-campaigns`: `campaigns`, `campaign`, `campaign-new`,
// `campaign-run`, `review-queue`, `compare`. Owned by api-campaigns; built from the shared schemas only.
// After an edit: node src/contracts/scripts/gen.mjs --file screens/api-campaigns.mjs
import { z } from "zod";
import {
  idSchema,
  isoTimeSchema,
  isoDateSchema,
  CAMPAIGN_STATES,
  SOURCE_KINDS,
  CRITERION_PRIORITIES,
  MARKS,
  DECISION_KINDS,
  stageSchema
} from "../base.mjs";
import { screenReadSchema } from "../envelopes.mjs";

const nullableText = z.string().nullable();
const count = z.number().int().nonnegative();

export const CAMPAIGN_TIME_ZONE = "Europe/Brussels";
/** The schedule a new campaign gets (signed choice 9: weekdays at 07:00). */
export const DEFAULT_CAMPAIGN_SCHEDULE = "Weekdays at 07:00";
/** Days in the "new people per day" strip of a campaign card (drawing campaigns). */
export const CAMPAIGN_STRIP_DAYS = 14;
/** At most this many people side by side (drawing compare, state limit). */
export const COMPARE_MAX = 3;
/** The scope tabs of the campaigns list: mine, my team, every team (signed choice 9: everyone reads every team). */
export const CAMPAIGN_SCOPES = /** @type {const} */ (["me", "team", "all"]);
/** The state of one run as the run screen draws it. */
export const RUN_STATES = /** @type {const} */ (["running", "run", "runpartial", "runfailed", "runnone"]);

const memberRefSchema = z.object({ memberId: idSchema, name: z.string(), isOwner: z.boolean() }).strict();

export const runRowSchema = z
  .object({
    id: idSchema,
    campaignId: idSchema,
    at: isoTimeSchema,
    peopleFound: count,
    newPeople: count,
    known: count,
    asked: nullableText,
    missed: nullableText,
    failureReason: nullableText,
    state: z.enum(RUN_STATES),
    sample: z.boolean()
  })
  .strict();

const dayCountSchema = z.object({ day: isoDateSchema, newPeople: count }).strict();

/** One campaign card. `name` = the need's title (first line of the client text, ", <client>"), or "Pool, <team>". */
export const campaignCardSchema = z
  .object({
    id: idSchema,
    name: z.string(),
    needId: idSchema.nullable(),
    clientName: nullableText,
    teamId: idSchema,
    teamName: nullableText,
    schedule: z.string(),
    state: z.enum(CAMPAIGN_STATES),
    poolFirst: z.boolean(),
    createdAt: isoTimeSchema,
    members: z.array(memberRefSchema),
    mine: z.boolean(),
    canEdit: z.boolean(),
    found: count,
    newPeople: count,
    kept: count,
    running: z.boolean(),
    lastRun: runRowSchema.nullable(),
    days: z.array(dayCountSchema),
    sample: z.boolean()
  })
  .strict();

const criterionSchema = z.object({ id: idSchema, text: z.string(), priority: z.enum(CRITERION_PRIORITIES) }).strict();
const teamRefSchema = z.object({ id: idSchema, name: z.string() }).strict();

export const campaignsReadSchema = screenReadSchema(
  z
    .object({
      scope: z.enum(CAMPAIGN_SCOPES),
      figures: z.object({ newToReview: count, running: count, paused: count, campaigns: count }).strict(),
      campaigns: z.array(campaignCardSchema),
      todayRuns: z.array(runRowSchema.extend({ campaignName: z.string() }).strict()),
      myTeam: teamRefSchema.nullable()
    })
    .strict()
);

const personLineSchema = z
  .object({
    personId: idSchema,
    name: z.string(),
    headline: nullableText,
    sourceKind: z.enum(SOURCE_KINDS),
    at: isoTimeSchema,
    score: z.number().nullable(),
    decision: z.enum(DECISION_KINDS).nullable(),
    sample: z.boolean()
  })
  .strict();

export const campaignReadSchema = screenReadSchema(
  z
    .object({
      campaign: campaignCardSchema,
      runs: z.array(runRowSchema),
      funnel: z
        .object({ found: count, newPeople: count, kept: count, contacted: count, replied: count, interview: count })
        .strict(),
      criteria: z.array(criterionSchema),
      people: z.array(personLineSchema)
    })
    .strict()
);

export const campaignNewReadSchema = screenReadSchema(
  z
    .object({
      need: z
        .object({
          id: idSchema,
          title: z.string(),
          clientName: nullableText,
          peopleCount: count,
          campaignId: idSchema.nullable()
        })
        .strict()
        .nullable(),
      defaultName: z.string(),
      defaultSchedule: z.string(),
      team: teamRefSchema.nullable(),
      teamMembers: z.array(z.object({ memberId: idSchema, name: z.string(), you: z.boolean() }).strict()),
      criteria: z.array(criterionSchema)
    })
    .strict()
);

export const campaignRunReadSchema = screenReadSchema(
  z
    .object({
      run: runRowSchema,
      campaign: z
        .object({ id: idSchema, name: z.string(), needId: idSchema.nullable(), canEdit: z.boolean() })
        .strict(),
      people: z.array(personLineSchema),
      toReview: count
    })
    .strict()
);

const markLineSchema = z
  .object({
    criterionId: idSchema,
    text: z.string(),
    priority: z.enum(CRITERION_PRIORITIES),
    status: z.enum(MARKS),
    profileLine: nullableText
  })
  .strict();

const queuePersonSchema = z
  .object({
    personId: idSchema,
    firstName: z.string(),
    lastName: z.string(),
    name: z.string(),
    headline: nullableText,
    score: z.number().nullable(),
    reasonLine: nullableText,
    marks: z.array(markLineSchema),
    sources: z.array(z.enum(SOURCE_KINDS)),
    at: isoTimeSchema,
    sample: z.boolean()
  })
  .strict();

export const reviewQueueReadSchema = screenReadSchema(
  z
    .object({
      campaign: z.object({ id: idSchema, name: z.string(), needId: idSchema.nullable() }).strict().nullable(),
      people: z.array(queuePersonSchema),
      reviewed: count,
      total: count
    })
    .strict()
);

export const compareReadSchema = screenReadSchema(
  z
    .object({
      need: z.object({ id: idSchema, title: z.string() }).strict().nullable(),
      criteria: z.array(criterionSchema),
      people: z.array(
        z
          .object({
            personId: idSchema,
            name: z.string(),
            headline: nullableText,
            score: z.number().nullable(),
            reasonLine: nullableText,
            marks: z.array(markLineSchema),
            decision: z.enum(DECISION_KINDS).nullable(),
            stage: stageSchema.nullable(),
            sample: z.boolean()
          })
          .strict()
      ),
      max: z.literal(COMPARE_MAX)
    })
    .strict()
);
