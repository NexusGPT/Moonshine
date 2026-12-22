// Moonshine contracts, lane api-pipeline: the screen payloads of pipeline, pipeline-list, weekly-review,
// candidate-crm and home. Built from the shared schemas only; owned by lane api-pipeline
// (docs/CONTRACT.md "Screen read envelope").
import { z } from "zod";
import {
  idSchema,
  isoTimeSchema,
  isoDateSchema,
  filledTextSchema,
  stageSchema,
  STAGES,
  PRODUCTS,
  CONNECTION_STATES,
  ONBOARDING_STATUSES
} from "../base.mjs";
import { screenReadSchema } from "../envelopes.mjs";

const count = z.number().int().nonnegative();
const nullableText = z.string().nullable();
const nameRef = z.object({ id: idSchema, name: filledTextSchema }).strict();

/** Scopes of the pipeline reads: the caller, the caller's team, every member. Default `me`. */
export const PIPELINE_SCOPES = /** @type {const} */ (["me", "team", "all"]);
/** Days without a move after which a card is stuck (J21.1 "no move for 7 days"). */
export const STUCK_DAYS = 7;
/** Signed choice 12: at most two people presented per client request (need). */
export const PRESENTED_MAX = 2;
/** The refusal of a third presentation: the contract word, after the drawing's "Two profiles at most." */
export const THIRD_PRESENTATION_REFUSAL = "Two profiles at most. Ask the client for a third place";
/** The test id part of each stage column: `pipeline-column-<key>`. @type {Record<typeof STAGES[number], string>} */
export const STAGE_KEYS = {
  Sourced: "sourced",
  Contacted: "contacted",
  Replied: "replied",
  Interview: "interview",
  "In the CRM": "in-the-crm",
  Presented: "presented",
  Accepted: "accepted"
};

/** The CRM state of one card or record: the chip reads "In CRM <day> · sample". */
export const crmChipSchema = z
  .object({
    crmId: idSchema,
    recordedAt: isoTimeSchema,
    lastInterview: isoDateSchema.nullable(),
    label: filledTextSchema,
    sample: z.boolean()
  })
  .strict();

/**
 * One card of the board, one row of the list, one person of the weekly review.
 * daysInStage = whole days since the latest stage date · stuck = not stopped and no move for STUCK_DAYS days.
 * stopped = the latest decision of the person for the need is a Skip (its reason is the "Lost" reason).
 */
export const pipelineCardSchema = z
  .object({
    entryId: idSchema,
    personId: idSchema,
    name: filledTextSchema,
    headline: nullableText,
    needId: idSchema,
    needTitle: filledTextSchema,
    clientName: nullableText,
    member: nameRef,
    stage: stageSchema,
    stageDates: z.partialRecord(stageSchema, isoTimeSchema),
    lastMoveAt: isoTimeSchema,
    daysInStage: count,
    stuck: z.boolean(),
    interviewAt: isoTimeSchema.nullable(),
    notes: nullableText,
    score: z.number().nullable(),
    crm: crmChipSchema.nullable(),
    stopped: z.object({ reason: filledTextSchema, at: isoTimeSchema }).strict().nullable(),
    sample: z.boolean()
  })
  .strict();

export const pipelineStuckSchema = z.object({ days: count, count, label: filledTextSchema }).strict();
export const pipelineInterviewsSchema = z.object({ count, target: count, label: filledTextSchema }).strict();
export const pipelineNeedSchema = z
  .object({
    id: idSchema,
    title: filledTextSchema,
    clientName: nullableText,
    presented: count,
    presentedMax: count,
    full: z.boolean()
  })
  .strict();

const boardBase = {
  scope: z.enum(PIPELINE_SCOPES),
  needId: idSchema.nullable(),
  needs: z.array(pipelineNeedSchema),
  stuck: pipelineStuckSchema,
  interviews: pipelineInterviewsSchema,
  stopped: z.array(pipelineCardSchema),
  empty: z.boolean()
};

/** GET /api/screens/pipeline ?scope=me|team|all &needId= : seven columns in board order. */
export const pipelineReadSchema = screenReadSchema(
  z
    .object({
      ...boardBase,
      columns: z
        .array(
          z.object({ stage: stageSchema, key: filledTextSchema, count, cards: z.array(pipelineCardSchema) }).strict()
        )
        .length(STAGES.length)
    })
    .strict()
);

/** GET /api/screens/pipeline-list ?scope= &needId= &filter=stuck : the same people grouped by stage. */
export const pipelineListReadSchema = screenReadSchema(
  z
    .object({
      ...boardBase,
      filter: z.enum(["stuck"]).nullable(),
      groups: z
        .array(z.object({ stage: stageSchema, count, rows: z.array(pipelineCardSchema) }).strict())
        .length(STAGES.length)
    })
    .strict()
);

/** One line of the weekly review's summary: what happened to a reviewed person during the session. */
export const weeklyReviewOutcomeSchema = z
  .object({
    entryId: idSchema,
    name: filledTextSchema,
    outcome: z.enum(["moved", "Lost", "note"]),
    stage: stageSchema,
    reason: nullableText,
    at: isoTimeSchema
  })
  .strict();

/**
 * GET /api/screens/weekly-review ?scope= &session=<review session id>
 * queue = the cards stuck at the session's start (no session: stuck now) · reviewed = queue cards with a
 * move, a decision or a note after the session's start · current = the first queue card not reviewed.
 */
export const weeklyReviewReadSchema = screenReadSchema(
  z
    .object({
      scope: z.enum(PIPELINE_SCOPES),
      session: z
        .object({ id: idSchema, startedAt: isoTimeSchema, endedAt: isoTimeSchema.nullable(), ledBy: nameRef })
        .strict()
        .nullable(),
      queue: z.array(pipelineCardSchema.extend({ reviewed: z.boolean() }).strict()),
      current: idSchema.nullable(),
      progress: z.object({ reviewed: count, total: count, label: filledTextSchema }).strict(),
      summary: z.array(weeklyReviewOutcomeSchema)
    })
    .strict()
);

/**
 * GET /api/screens/candidate-crm ?personId= &needId=
 * Signed choice 17: the notes stay in Moonshine (pipeline_entry.notes) and go to CRM; after the record the
 * CRM values win (`notes.shown` = CRM's notes, `notes.source` = 'crm').
 */
export const candidateCrmReadSchema = screenReadSchema(
  z
    .object({
      person: z.object({ id: idSchema, name: filledTextSchema, headline: nullableText }).strict(),
      need: z.object({ id: idSchema, title: filledTextSchema, clientName: nullableText }).strict(),
      entry: z
        .object({
          id: idSchema,
          stage: stageSchema,
          stageDates: z.partialRecord(stageSchema, isoTimeSchema),
          interviewAt: isoTimeSchema.nullable()
        })
        .strict(),
      notes: z
        .object({ app: nullableText, crm: nullableText, shown: nullableText, source: z.enum(["app", "crm"]) })
        .strict(),
      crm: z
        .object({
          crmId: idSchema,
          kind: z.enum(["consultant", "past candidate"]).nullable(),
          name: nullableText,
          unit: nullableText,
          benchEnd: isoDateSchema.nullable(),
          lastInterview: isoDateSchema.nullable(),
          recordedAt: isoTimeSchema.nullable(),
          chip: crmChipSchema.nullable(),
          undoUntil: isoTimeSchema.nullable(),
          sample: z.boolean()
        })
        .strict(),
      presented: z.object({ count, max: count, full: z.boolean() }).strict()
    })
    .strict()
);

/** One open account problem shown as Home's warning (J7.1). */
export const homeWarningSchema = z
  .object({
    connectionId: idSchema,
    product: z.enum(PRODUCTS),
    state: z.enum(CONNECTION_STATES),
    since: isoTimeSchema.nullable(),
    reason: nullableText
  })
  .strict();

/**
 * GET /api/screens/home. Every figure is computed at read; a figure whose tables hold no row reads 0.
 * newPeople = shared number new-people per campaign of the caller · repliesWaiting, interviews, lastContact =
 * the shared numbers · stageCounts = shared number stage-count for the caller · team = the partner's team part.
 */
export const homeReadSchema = screenReadSchema(
  z
    .object({
      me: z
        .object({
          memberId: idSchema,
          name: filledTextSchema,
          firstName: filledTextSchema,
          role: z.enum(["member", "partner"]).nullable(),
          teamId: idSchema.nullable()
        })
        .strict(),
      newPeople: z
        .object({
          total: count,
          campaigns: z.array(
            z
              .object({
                campaignId: idSchema,
                needId: idSchema.nullable(),
                title: filledTextSchema,
                count,
                people: count,
                faces: z.array(filledTextSchema).max(3)
              })
              .strict()
          )
        })
        .strict(),
      repliesWaiting: count,
      replyFirst: z.object({ threadId: idSchema, personId: idSchema, name: filledTextSchema }).strict().nullable(),
      keptNames: z.array(filledTextSchema).max(3),
      interviews: pipelineInterviewsSchema,
      stageCounts: z.array(z.object({ stage: stageSchema, count }).strict()).length(STAGES.length),
      stuck: count,
      openNeeds: count,
      keptNotContacted: count,
      lastContactAt: isoTimeSchema.nullable(),
      accounts: z.object({ connected: count, total: count, lastTestAt: isoTimeSchema.nullable() }).strict(),
      warnings: z.array(homeWarningSchema),
      setup: z
        .object({
          open: z.boolean(),
          steps: z
            .array(z.object({ step: z.number().int().min(1).max(3), status: z.enum(ONBOARDING_STATUSES) }).strict())
            .length(3),
          accountsMissing: z.array(z.enum(PRODUCTS))
        })
        .strict(),
      notices: z.array(
        z.object({ alertId: idSchema, kind: filledTextSchema, from: nameRef.nullable(), at: isoTimeSchema }).strict()
      ),
      unreadAlerts: count,
      team: z
        .object({
          teamId: idSchema,
          decisionsWaiting: count,
          decisionsLabel: filledTextSchema,
          underPace: z.array(nameRef),
          underPaceLabel: filledTextSchema,
          accountsStopped: count,
          accountsStoppedLabel: filledTextSchema
        })
        .strict()
        .nullable()
    })
    .strict()
);
