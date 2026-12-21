// Moonshine contracts: the screen payloads of the api lane `api-sequences` (owned by that lane).
// Screens: sequences (list), sequence (editor), sequence-people (people and stats), followups (Follow-ups due).
// Built from the shared schemas; after an edit run `node src/contracts/scripts/gen.mjs --file screens/api-sequences.mjs`.
import { z } from "zod";
import {
  idSchema,
  isoTimeSchema,
  filledTextSchema,
  stageSchema,
  sampleSchema,
  sendModeSchema,
  CHANNELS,
  SEQUENCE_STATUSES,
  ENROLMENT_STOPS,
  DRAFT_STATUSES,
  TEMPLATE_CASES,
  LANGUAGES,
  PRODUCTS,
  CONNECTION_STATES
} from "../base.mjs";
import { screenReadSchema } from "../envelopes.mjs";

const channelSchema = z.enum(CHANNELS);
const count = z.number().int().nonnegative();
/** The wait rule of a sequence: default 7 days, a member picks 3 to 28 (signed choice 8, FIELD-FACTS A). */
const waitRuleSchema = z.object({ defaultDays: count, minDays: count, maxDays: count }).strict();
const personFactsSchema = z
  .object({ id: idSchema, name: z.string(), headline: z.string().nullable(), sample: sampleSchema })
  .strict();
/** One problem that stops a publish, with the words the editor shows (J18.2 "Step 3 has no text. Fix it to publish."). */
export const sequenceProblemSchema = z
  .object({
    step: z.number().int().positive().nullable(),
    field: z.enum(["text", "daysAfterPrevious", "steps"]),
    message: filledTextSchema
  })
  .strict();
const replyRateSchema = z.object({ replied: count, of: count }).strict();

/** The head of one sequence: its label "<client or need>, <n> steps", its need, status and wait. */
export const sequenceHeadSchema = z
  .object({
    id: idSchema,
    label: filledTextSchema,
    needId: idSchema,
    needTitle: z.string(),
    clientName: z.string().nullable(),
    status: z.enum(SEQUENCE_STATUSES),
    ownerMemberId: idSchema,
    ownerName: z.string(),
    defaultDelayDays: count,
    sample: sampleSchema
  })
  .strict();

// ---- sequences: the list ----

export const sequenceRowSchema = sequenceHeadSchema
  .extend({
    steps: z.array(z.object({ number: z.number().int().positive(), channel: channelSchema }).strict()),
    peopleIn: count,
    active: count,
    replyRate: replyRateSchema,
    nextDue: z.object({ at: isoTimeSchema, personName: z.string(), count }).strict().nullable()
  })
  .strict();
const dueTodaySchema = z
  .object({
    person: personFactsSchema,
    sequenceId: idSchema,
    sequenceLabel: filledTextSchema,
    step: z.number().int().positive(),
    channel: channelSchema,
    draftId: idSchema.nullable(),
    dueAt: isoTimeSchema
  })
  .strict();
export const sequencesPayloadSchema = z
  .object({
    me: z.object({ memberId: idSchema, name: z.string() }).strict(),
    counts: z.object({ all: count, published: count, paused: count, draft: count }).strict(),
    peopleInSequences: count,
    dueToday: z.array(dueTodaySchema),
    rows: z.array(sequenceRowSchema),
    templates: z.array(z.object({ case: z.enum(TEMPLATE_CASES), languages: z.array(z.enum(LANGUAGES)) }).strict()),
    wait: waitRuleSchema,
    stopsWhen: filledTextSchema
  })
  .strict();
export const sequencesReadSchema = screenReadSchema(sequencesPayloadSchema);

// ---- sequence: the editor ----

export const sequenceStepRowSchema = z
  .object({
    id: idSchema,
    number: z.number().int().positive(),
    channel: channelSchema,
    daysAfterPrevious: count,
    /** The days this step really waits: its own days, or the sequence's default when it says 0 (step 1 never waits). */
    waitDays: count,
    text: z.string(),
    stopRule: z.string().nullable(),
    peopleHere: count,
    sample: sampleSchema
  })
  .strict();
export const sequencePayloadSchema = z
  .object({
    sequence: sequenceHeadSchema,
    steps: z.array(sequenceStepRowSchema),
    problems: z.array(sequenceProblemSchema),
    canPublish: z.boolean(),
    peopleIn: count,
    active: count,
    wait: waitRuleSchema,
    stopsWhen: filledTextSchema
  })
  .strict();
export const sequenceReadSchema = screenReadSchema(sequencePayloadSchema);

// ---- sequence-people: people and stats ----

export const sequencePersonRowSchema = z
  .object({
    enrolmentId: idSchema,
    person: personFactsSchema,
    stage: stageSchema.nullable(),
    currentStep: z.number().int().positive(),
    stepChannel: channelSchema.nullable(),
    stepCount: count,
    nextDueAt: isoTimeSchema.nullable(),
    due: z.boolean(),
    stopped: z.enum(ENROLMENT_STOPS).nullable(),
    followUp: z
      .object({ draftId: idSchema, status: z.enum(DRAFT_STATUSES), text: z.string() })
      .strict()
      .nullable(),
    sample: sampleSchema
  })
  .strict();
export const sequencePeoplePayloadSchema = z
  .object({
    sequence: sequenceHeadSchema,
    lane: z.array(z.object({ step: z.number().int().positive(), channel: channelSchema, people: count }).strict()),
    stoppedCounts: z.object({ replied: count, refused: count, done: count }).strict(),
    rows: z.array(sequencePersonRowSchema),
    waitingToStart: z.array(personFactsSchema),
    stats: z
      .object({
        replyRate: replyRateSchema,
        perStep: z.array(
          z.object({ step: z.number().int().positive(), channel: channelSchema, sent: count, replied: count }).strict()
        )
      })
      .strict()
  })
  .strict();
export const sequencePeopleReadSchema = screenReadSchema(sequencePeoplePayloadSchema);

// ---- followups: Follow-ups due ----

const accountSchema = z
  .object({ connectionId: idSchema, product: z.enum(PRODUCTS), state: z.enum(CONNECTION_STATES) })
  .strict();
export const followupRowSchema = z
  .object({
    draftId: idSchema,
    enrolmentId: idSchema,
    person: personFactsSchema,
    sequenceId: idSchema,
    sequenceLabel: filledTextSchema,
    step: z.number().int().positive(),
    stepCount: count,
    channel: channelSchema,
    text: z.string(),
    status: z.enum(DRAFT_STATUSES),
    dueAt: isoTimeSchema.nullable(),
    waitDays: count,
    firstMessageAt: isoTimeSchema.nullable(),
    account: accountSchema.nullable(),
    block: filledTextSchema.nullable(),
    /** Always true: a follow-up leaves only after the member's click (signed choice 8). */
    needsClick: z.literal(true),
    sample: sampleSchema
  })
  .strict();
export const followupSentRowSchema = z
  .object({
    draftId: idSchema,
    person: personFactsSchema,
    step: z.number().int().positive(),
    sent: z.object({ at: isoTimeSchema, sendMode: sendModeSchema, line: filledTextSchema }).strict(),
    next: z
      .object({
        step: z.number().int().positive().nullable(),
        dueAt: isoTimeSchema.nullable(),
        stopped: z.enum(ENROLMENT_STOPS).nullable()
      })
      .strict()
      .nullable()
  })
  .strict();
export const followupsPayloadSchema = z
  .object({
    me: z.object({ memberId: idSchema, name: z.string() }).strict(),
    today: z.string(),
    timeZone: filledTextSchema,
    rows: z.array(followupRowSchema),
    approveAllCount: count,
    sent: z.array(followupSentRowSchema),
    nextDue: z.object({ at: isoTimeSchema, personName: z.string() }).strict().nullable(),
    comingDays: z.array(z.object({ day: z.string(), count }).strict()),
    team: z.array(
      z.object({ memberId: idSchema, name: z.string(), due: count, channels: z.array(channelSchema) }).strict()
    ),
    repliesWaiting: count,
    wait: waitRuleSchema
  })
  .strict();
export const followupsReadSchema = screenReadSchema(followupsPayloadSchema);
