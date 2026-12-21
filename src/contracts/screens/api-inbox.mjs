// Moonshine contracts: the screen payloads of the api-inbox lane (inbox, inbox-mail, candidate-conversation).
// Owned by api-inbox. Built from the shared schemas; a consumer imports this file directly.
import { z } from "zod";
import {
  idSchema,
  isoTimeSchema,
  filledTextSchema,
  sampleSchema,
  stageSchema,
  sendModeSchema,
  roleSchema,
  SOURCE_KINDS,
  APPLICATION_SOURCES,
  SENIORITIES,
  CHANNELS,
  THREAD_STATUSES,
  PRODUCTS,
  CONNECTION_STATES,
  DRAFT_STATUSES
} from "../base.mjs";
import { screenReadSchema } from "../envelopes.mjs";

/** The person shown in a row or a pane: name parts, headline, place. */
export const inboxPersonSchema = z
  .object({
    id: idSchema,
    firstName: z.string(),
    lastName: z.string(),
    name: z.string(),
    headline: z.string().nullable(),
    city: z.string().nullable(),
    sample: sampleSchema
  })
  .strict();

/** Who took an application or owns a thread: the member id and name, and when (null for a thread owner). */
export const inboxTakerSchema = z
  .object({ memberId: idSchema, name: filledTextSchema, at: isoTimeSchema.nullable() })
  .strict();

/** The silence and refusal state of a thread (signed choice 7). */
export const contactStateSchema = z
  .object({
    /** Outgoing messages since the last incoming one (or since the start). */
    unanswered: z.number().int().nonnegative(),
    /** True from `silenceCount` unanswered messages: the screen shows "No answer to <n> messages". */
    silenceWarning: z.boolean(),
    /** The person said no: no new message before this moment (the no + `noBlockMonths`), else null. */
    blockedUntil: isoTimeSchema.nullable()
  })
  .strict();

/** The two numbers of signed choice 7, as the read used them. */
export const inboxLimitsSchema = z
  .object({
    silenceCount: z.number().int().positive(),
    noBlockMonths: z.number().int().positive()
  })
  .strict();

const lastMessageSchema = z
  .object({
    text: z.string(),
    at: isoTimeSchema,
    direction: z.enum(["in", "out"]),
    sendMode: sendModeSchema.nullable()
  })
  .strict();

/** One feed row: a thread or an application. */
export const inboxItemSchema = z.discriminatedUnion("kind", [
  z
    .object({
      kind: z.literal("thread"),
      threadId: idSchema,
      person: inboxPersonSchema,
      channel: z.enum(CHANNELS),
      source: z.enum(SOURCE_KINDS),
      status: z.enum(THREAD_STATUSES),
      owner: inboxTakerSchema.nullable(),
      ownedByMe: z.boolean(),
      connectionId: idSchema,
      product: z.enum(PRODUCTS).nullable(),
      lastMessage: lastMessageSchema.nullable(),
      waiting: z.boolean(),
      contact: contactStateSchema,
      /** The person has no open need with a stage row yet: the row reads "no match yet". */
      noMatchYet: z.boolean(),
      noteCount: z.number().int().nonnegative(),
      sample: sampleSchema
    })
    .strict(),
  z
    .object({
      kind: z.literal("application"),
      applicationId: idSchema,
      person: inboxPersonSchema,
      unit: z.string().nullable(),
      yearsExperience: z.number().nonnegative().nullable(),
      seniority: z.enum(SENIORITIES),
      source: z.enum(APPLICATION_SOURCES),
      arrivedAt: isoTimeSchema,
      taken: inboxTakerSchema.nullable(),
      takenByMe: z.boolean(),
      sample: z.literal(true)
    })
    .strict()
]);

const messageRowSchema = z
  .object({
    id: idSchema,
    threadId: idSchema,
    direction: z.enum(["in", "out"]),
    text: z.string(),
    at: isoTimeSchema,
    sendMode: sendModeSchema.nullable(),
    channel: z.enum(CHANNELS),
    connectionId: idSchema,
    /** The member whose account carried it (the author of an outgoing message). */
    author: inboxTakerSchema.nullable(),
    mine: z.boolean(),
    sample: sampleSchema
  })
  .strict();

const noteRowSchema = z
  .object({
    id: idSchema,
    text: filledTextSchema,
    author: inboxTakerSchema,
    at: isoTimeSchema,
    sample: sampleSchema
  })
  .strict();

const draftRowSchema = z
  .object({
    id: idSchema,
    text: z.string(),
    channel: z.enum(CHANNELS),
    status: z.enum(DRAFT_STATUSES),
    step: z.number().int().positive(),
    sample: sampleSchema
  })
  .strict();

const stageRowSchema = z
  .object({ needId: idSchema, needTitle: z.string(), stage: stageSchema, memberId: idSchema })
  .strict();

/** The open thread: every message of it, the colleagues' messages to the same person, notes, stage, draft. */
export const openThreadSchema = z
  .object({
    threadId: idSchema,
    person: inboxPersonSchema,
    channel: z.enum(CHANNELS),
    source: z.enum(SOURCE_KINDS),
    status: z.enum(THREAD_STATUSES),
    owner: inboxTakerSchema.nullable(),
    ownedByMe: z.boolean(),
    connectionId: idSchema,
    product: z.enum(PRODUCTS).nullable(),
    connectionState: z.enum(CONNECTION_STATES).nullable(),
    messages: z.array(messageRowSchema),
    colleagueMessages: z.array(messageRowSchema),
    contact: contactStateSchema,
    notes: z.array(noteRowSchema),
    stages: z.array(stageRowSchema),
    draft: draftRowSchema.nullable(),
    sample: sampleSchema
  })
  .strict();

/** The open application. */
export const openApplicationSchema = z
  .object({
    applicationId: idSchema,
    person: inboxPersonSchema,
    unit: z.string().nullable(),
    yearsExperience: z.number().nonnegative().nullable(),
    seniority: z.enum(SENIORITIES),
    source: z.enum(APPLICATION_SOURCES),
    arrivedAt: isoTimeSchema,
    taken: inboxTakerSchema.nullable(),
    takenByMe: z.boolean(),
    sample: z.literal(true)
  })
  .strict();

const meSchema = z.object({ memberId: idSchema, name: filledTextSchema, role: roleSchema.nullable() }).strict();
const accountSchema = z
  .object({
    connectionId: idSchema,
    product: z.enum(PRODUCTS),
    state: z.enum(CONNECTION_STATES),
    lastSyncAt: isoTimeSchema.nullable(),
    sample: sampleSchema
  })
  .strict();

/** GET /api/screens/inbox[?thread=<id>|?application=<id>] */
export const inboxPayloadSchema = z
  .object({
    me: meSchema,
    limits: inboxLimitsSchema,
    /** waiting = replies-waiting (CONTRACT "Shared numbers"); all = every row of the feed. */
    counts: z.object({ waiting: z.number().int().nonnegative(), all: z.number().int().nonnegative() }).strict(),
    /** Rows per source mark, every mark present (0 shows greyed). */
    sourceCounts: z.array(z.object({ source: z.enum(SOURCE_KINDS), count: z.number().int().nonnegative() }).strict()),
    items: z.array(inboxItemSchema),
    accounts: z.array(accountSchema),
    openThread: openThreadSchema.nullable(),
    openApplication: openApplicationSchema.nullable()
  })
  .strict();
export const inboxReadSchema = screenReadSchema(inboxPayloadSchema);

/** GET /api/screens/inbox-mail?thread=<id> */
export const inboxMailPayloadSchema = z
  .object({ me: meSchema, limits: inboxLimitsSchema, thread: openThreadSchema })
  .strict();
export const inboxMailReadSchema = screenReadSchema(inboxMailPayloadSchema);

/** GET /api/screens/candidate-conversation?person=<id> */
export const candidateConversationPayloadSchema = z
  .object({
    me: meSchema,
    person: inboxPersonSchema,
    limits: inboxLimitsSchema,
    messages: z.array(messageRowSchema),
    contact: contactStateSchema
  })
  .strict();
export const candidateConversationReadSchema = screenReadSchema(candidateConversationPayloadSchema);
