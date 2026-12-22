// Moonshine contracts: the screen payloads of the api-dashboard lane (Dashboard A "Flow").
// Screens: dash-a, dash-a-drill, dash-a-build, dash-a-review. Owned by lane api-dashboard.
// Regenerate the declarations after an edit: node src/contracts/scripts/gen.mjs --file screens/api-dashboard.mjs
import { z } from "zod";
import {
  idSchema,
  isoTimeSchema,
  isoDateSchema,
  stageSchema,
  roleSchema,
  CHART_TYPES,
  TEAM_DECISION_OUTCOMES,
  REVIEW_KINDS,
  REVIEW_SCOPES,
  MARKS,
  CRITERION_PRIORITIES
} from "../base.mjs";
import { screenReadSchema } from "../envelopes.mjs";

/** The three views of the dashboard: the member alone, the member's team, every team. */
export const DASH_SCOPES = /** @type {const} */ (["me", "team", "all"]);
export const dashScopeSchema = z.enum(DASH_SCOPES);
/** The words of the scope switch, in this order (keys 1, 2, 3). */
export const DASH_SCOPE_LABELS = /** @type {const} */ ({ me: "Me", team: "My team", all: "All teams" });

/** The measures a person can put on a tile ("Add an insight"); one word each. */
export const DASH_MEASURES = /** @type {const} */ ([
  "Replies per need",
  "People per stage",
  "Waiting for a team decision",
  "Candidate interviews this week",
  "Messages sent this week",
  "Reply rate",
  "Message credits left"
]);
export const dashMeasureSchema = z.enum(DASH_MEASURES);
/** The splits a tile may take; null = no split. */
export const DASH_SPLITS = /** @type {const} */ (["need", "Member", "stage"]);
export const dashSplitSchema = z.enum(DASH_SPLITS);
/** The words of a team decision as the review shows them. */
export const TEAM_DECISION_LABELS = /** @type {const} */ ({
  keep: "Keep for the need",
  skip: "Skip",
  "ask a third place": "Ask the client for a third place"
});
/** The drawn floor of the reply rate (LinkedIn), in percent. */
export const REPLY_RATE_FLOOR = 13;

const named = z.object({ id: idSchema, name: z.string() }).strict();
const teamDecisionOutcomeSchema = z.enum(TEAM_DECISION_OUTCOMES);

/** One figure as a tile draws it: one value, or one value per key of its split. */
export const dashFigureSchema = z
  .object({
    measure: dashMeasureSchema,
    split: dashSplitSchema.nullable(),
    chart: z.enum(CHART_TYPES),
    unit: z.enum(["people", "percent", "credits", "interviews", "messages"]),
    total: z.number().nullable(),
    values: z.array(z.object({ key: z.string(), label: z.string(), value: z.number() }).strict())
  })
  .strict();

/** A tile of the person's dashboard with its figure computed at read. `figure` null = it could not load. */
export const dashTileSchema = z
  .object({
    id: idSchema,
    owner: z.enum(["member", "team"]),
    measure: z.string(),
    split: z.string().nullable(),
    chart: z.enum(CHART_TYPES),
    position: z.number().int().nonnegative(),
    mine: z.boolean(),
    figure: dashFigureSchema.nullable(),
    error: z.string().nullable(),
    sample: z.boolean()
  })
  .strict();

/** One funnel column: rows of pipeline_entry with this stage in the scope (shared number stage-count). */
export const dashFunnelColumnSchema = z
  .object({
    stage: stageSchema,
    count: z.number().int().nonnegative(),
    /** People in the scope whose current stage is this one or a later one (they got at least this far). */
    reached: z.number().int().nonnegative(),
    /** round(100 * reached / reached of the stage before); null for the first stage or when the stage before has 0. */
    keptFromPrevious: z.number().int().min(0).max(100).nullable(),
    /** Median days the people of this column have stood in it; null when nobody stands in it. */
    medianDaysInStage: z.number().nonnegative().nullable(),
    byNeed: z.array(z.object({ needId: idSchema, count: z.number().int().positive() }).strict())
  })
  .strict();

export const dashNeedRowSchema = z
  .object({
    needId: idSchema,
    title: z.string(),
    client: named.nullable(),
    owner: named,
    members: z.array(named),
    deadline: isoDateSchema.nullable(),
    daysLeft: z.number().int().nullable(),
    status: z.string(),
    counts: z.array(
      z
        .object({ stage: stageSchema, count: z.number().int().nonnegative(), reached: z.number().int().nonnegative() })
        .strict()
    ),
    waiting: z.number().int().nonnegative(),
    sample: z.boolean()
  })
  .strict();

export const dashWaitingPersonSchema = z
  .object({
    personId: idSchema,
    name: z.string(),
    headline: z.string().nullable(),
    needId: idSchema,
    needTitle: z.string(),
    member: named,
    stage: stageSchema.nullable(),
    keptAt: isoTimeSchema,
    sample: z.boolean()
  })
  .strict();

export const dashAPayloadSchema = z
  .object({
    scope: dashScopeSchema,
    me: z.object({ memberId: idSchema, name: z.string(), role: roleSchema }).strict(),
    team: named.nullable(),
    /** Leading figures before the stages: people judged for the needs in scope, people whose latest decision is Keep. */
    found: z.number().int().nonnegative(),
    kept: z.number().int().nonnegative(),
    funnel: z.array(dashFunnelColumnSchema).length(7),
    needs: z.array(dashNeedRowSchema),
    kpis: z
      .object({
        replyRate: z
          .object({
            replied: z.number().int(),
            contacted: z.number().int(),
            percent: z.number().int().nullable(),
            floor: z.number(),
            aboveFloor: z.boolean().nullable()
          })
          .strict(),
        interviewsThisWeek: z.object({ count: z.number().int(), target: z.number().int() }).strict(),
        creditsLeft: z
          .object({ left: z.number().int().nullable(), of: z.number().int(), seats: z.number().int() })
          .strict(),
        /** No data source yet (drawing's open question): always null. */
        clientMeetings: z.null()
      })
      .strict(),
    waiting: z
      .object({ count: z.number().int().nonnegative(), label: z.string(), people: z.array(dashWaitingPersonSchema) })
      .strict(),
    tiles: z.array(dashTileSchema),
    updatedAt: isoTimeSchema,
    empty: z.boolean()
  })
  .strict();
export const dashAReadSchema = screenReadSchema(dashAPayloadSchema);

/** Figures a drill opens: a stage column, the leading Kept, the waiting list, or one need. */
export const DASH_FIGURE_RE =
  /^(stage:(Sourced|Contacted|Replied|Interview|In the CRM|Presented|Accepted)|kept|waiting|need:.+)$/;
export const dashFigureKeySchema = z.string().regex(DASH_FIGURE_RE);

export const dashDrillPersonSchema = z
  .object({
    personId: idSchema,
    name: z.string(),
    headline: z.string().nullable(),
    needId: idSchema,
    needTitle: z.string(),
    member: named,
    stage: stageSchema.nullable(),
    daysInStage: z.number().int().nonnegative().nullable(),
    score: z.number().nullable(),
    decision: z.enum(["keep", "skip"]).nullable(),
    teamDecision: z
      .object({ outcome: teamDecisionOutcomeSchema, label: z.string(), decidedBy: named, at: isoTimeSchema })
      .strict()
      .nullable(),
    sample: z.boolean()
  })
  .strict();
export const dashADrillPayloadSchema = z
  .object({
    scope: dashScopeSchema,
    figure: z.object({ key: dashFigureKeySchema, label: z.string(), count: z.number().int().nonnegative() }).strict(),
    byNeed: z.array(z.object({ needId: idSchema, title: z.string(), count: z.number().int().positive() }).strict()),
    people: z.array(dashDrillPersonSchema)
  })
  .strict();
export const dashADrillReadSchema = screenReadSchema(dashADrillPayloadSchema);

export const dashMeasureOptionSchema = z
  .object({
    measure: dashMeasureSchema,
    splits: z.array(dashSplitSchema),
    proposedSplit: dashSplitSchema.nullable(),
    proposedChart: z.enum(CHART_TYPES),
    why: z.string()
  })
  .strict();
export const dashABuildPayloadSchema = z
  .object({
    scope: dashScopeSchema,
    measures: z.array(dashMeasureOptionSchema),
    charts: z.array(z.enum(CHART_TYPES)),
    tiles: z.array(dashTileSchema),
    preview: dashFigureSchema.nullable(),
    nextPosition: z.number().int().nonnegative()
  })
  .strict();
export const dashABuildReadSchema = screenReadSchema(dashABuildPayloadSchema);

export const dashReviewItemSchema = z
  .object({
    personId: idSchema,
    name: z.string(),
    headline: z.string().nullable(),
    city: z.string().nullable(),
    need: z
      .object({ id: idSchema, title: z.string(), deadline: isoDateSchema.nullable(), client: z.string().nullable() })
      .strict(),
    member: named,
    stage: stageSchema.nullable(),
    score: z.number().nullable(),
    reasonLine: z.string().nullable(),
    marks: z.array(
      z
        .object({
          criterionId: idSchema,
          text: z.string(),
          priority: z.enum(CRITERION_PRIORITIES),
          status: z.enum(MARKS),
          profileLine: z.string().nullable()
        })
        .strict()
    ),
    memberDecision: z
      .object({ kind: z.enum(["keep", "skip"]), reason: z.string().nullable(), by: named, at: isoTimeSchema })
      .strict()
      .nullable(),
    teamDecision: z
      .object({
        outcome: teamDecisionOutcomeSchema,
        label: z.string(),
        decidedBy: named,
        at: isoTimeSchema,
        reviewSessionId: idSchema
      })
      .strict()
      .nullable(),
    canDecide: z.boolean(),
    cannotDecideReason: z.string().nullable(),
    sample: z.boolean()
  })
  .strict();
export const dashAReviewPayloadSchema = z
  .object({
    scope: dashScopeSchema,
    session: z
      .object({
        id: idSchema,
        kind: z.enum(REVIEW_KINDS),
        scope: z.enum(REVIEW_SCOPES),
        ledBy: named,
        startedAt: isoTimeSchema,
        endedAt: isoTimeSchema.nullable(),
        peopleCovered: z.number().int().nonnegative()
      })
      .strict()
      .nullable(),
    progress: z
      .object({ decided: z.number().int().nonnegative(), total: z.number().int().nonnegative(), label: z.string() })
      .strict(),
    outcomes: z.array(z.object({ outcome: teamDecisionOutcomeSchema, label: z.string() }).strict()),
    items: z.array(dashReviewItemSchema)
  })
  .strict();
export const dashAReviewReadSchema = screenReadSchema(dashAReviewPayloadSchema);
