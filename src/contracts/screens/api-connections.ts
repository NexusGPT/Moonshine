// Moonshine contracts, screen payloads of the api part `api-connections` (owned by that part).
// Screens: connections, connect-signin, connections-team, connection-history (journeys J6, J7).
// No field here can hold a password, a cookie, a key or a sign-in link: Unipile holds the session.
import { z } from "zod";
import {
  idSchema,
  isoTimeSchema,
  filledTextSchema,
  PRODUCTS,
  CONNECTION_STATES,
  TEST_EVENT_KINDS,
  CONNECTION_EVENT_KINDS
} from "../base.ts";
import { connectionTestDetailSchema } from "../records.ts";
import { screenReadSchema } from "../envelopes.ts";

/** The lines of "My accounts": the three accounts, Sales Navigator as part of LinkedIn (signed choice 16). */
export const CONNECTION_LINE_KEYS = ["linkedin", "recruiter", "sales-navigator", "outlook"] as const;

/** Is Unipile configured on this server: `missing` names each unset environment variable (never a value). */
export const unipileConfigSchema = z.object({ ok: z.boolean(), missing: z.array(filledTextSchema) }).strict();

/** The latest test of one account: what each read did, and when. */
export const lastTestSchema = z
  .object({
    kind: z.enum(TEST_EVENT_KINDS),
    at: isoTimeSchema,
    reason: z.string().nullable(),
    detail: connectionTestDetailSchema
  })
  .strict();

/** One line of "My accounts". `connectionId` is null when the member never started a sign-in for that account. */
export const connectionLineSchema = z
  .object({
    key: z.enum(CONNECTION_LINE_KEYS),
    product: z.enum(PRODUCTS),
    label: filledTextSchema,
    partOf: z.enum(CONNECTION_LINE_KEYS).nullable(),
    connectionId: idSchema.nullable(),
    state: z.enum(CONNECTION_STATES),
    connectedAs: z.string().nullable(),
    lastSyncAt: isoTimeSchema.nullable(),
    lastTestAt: isoTimeSchema.nullable(),
    lastTest: lastTestSchema.nullable(),
    stoppedAt: isoTimeSchema.nullable(),
    stopReason: z.string().nullable(),
    recruiterContract: z.string().nullable(),
    inmailCreditsLeft: z.number().int().nonnegative().nullable(),
    messagesSentToday: z.number().int().nonnegative(),
    sample: z.boolean()
  })
  .strict();

export const connectionsPayloadSchema = z
  .object({
    memberId: idSchema,
    unipile: unipileConfigSchema,
    /** "Accounts: <connected> of <total> connected, tested <lastTestAt>": the three accounts, Sales Navigator not counted. */
    summary: z
      .object({
        connected: z.number().int().nonnegative(),
        total: z.number().int().positive(),
        needSignIn: z.number().int().nonnegative(),
        lastTestAt: isoTimeSchema.nullable(),
        allTestsPassed: z.boolean()
      })
      .strict(),
    lines: z.array(connectionLineSchema),
    /** CRM is linked once for the firm (signed choice 13); its rows are sample until the connector exists. */
    crm: z
      .object({ label: z.literal("CRM"), records: z.number().int().nonnegative(), sample: z.literal(true) })
      .strict()
  })
  .strict();
export const connectionsReadSchema = screenReadSchema(connectionsPayloadSchema);

export const connectSigninPayloadSchema = z
  .object({
    product: z.enum(PRODUCTS),
    /** The page the member signs in on: LinkedIn's or Microsoft's. Moonshine never sees the password. */
    provider: z.enum(["LinkedIn", "Microsoft"]),
    connectionId: idSchema.nullable(),
    state: z.enum(CONNECTION_STATES),
    /** `reconnect` when Unipile already knows this account (sign in again), else `create`. */
    kind: z.enum(["create", "reconnect"]),
    stoppedAt: isoTimeSchema.nullable(),
    stopReason: z.string().nullable(),
    unipile: unipileConfigSchema,
    /** A sign-in can start: the messaging service in use signs members in. */
    ready: z.boolean(),
    sample: z.boolean()
  })
  .strict();
export const connectSigninReadSchema = screenReadSchema(connectSigninPayloadSchema);

export const teamAccountLineSchema = z
  .object({
    memberId: idSchema,
    memberName: filledTextSchema,
    you: z.boolean(),
    product: z.enum(PRODUCTS),
    connectionId: idSchema.nullable(),
    state: z.enum(CONNECTION_STATES),
    needsSignIn: z.boolean(),
    lastSyncAt: isoTimeSchema.nullable(),
    lastTestAt: isoTimeSchema.nullable(),
    lastTestKind: z.enum(TEST_EVENT_KINDS).nullable(),
    /** Since when the account waits for a sign-in (the latest stop), null when it is connected. */
    since: isoTimeSchema.nullable(),
    reason: z.string().nullable(),
    inmailCreditsLeft: z.number().int().nonnegative().nullable(),
    sample: z.boolean()
  })
  .strict();
export const connectionsTeamPayloadSchema = z
  .object({
    teamId: idSchema.nullable(),
    teamName: z.string().nullable(),
    summary: z
      .object({
        connected: z.number().int().nonnegative(),
        total: z.number().int().nonnegative(),
        members: z.number().int().nonnegative(),
        needSignIn: z.number().int().nonnegative(),
        testsToday: z.number().int().nonnegative(),
        passedToday: z.number().int().nonnegative(),
        longestStopSince: isoTimeSchema.nullable()
      })
      .strict(),
    lines: z.array(teamAccountLineSchema)
  })
  .strict();
export const connectionsTeamReadSchema = screenReadSchema(connectionsTeamPayloadSchema);

export const historyEventSchema = z
  .object({
    id: idSchema,
    kind: z.enum(CONNECTION_EVENT_KINDS),
    at: isoTimeSchema,
    reason: z.string().nullable(),
    /** A `connected` event that follows a stop: "connected again". */
    again: z.boolean(),
    detail: connectionTestDetailSchema.nullable(),
    sample: z.boolean()
  })
  .strict();
export const connectionHistoryPayloadSchema = z
  .object({
    connectionId: idSchema,
    memberId: idSchema,
    memberName: filledTextSchema,
    you: z.boolean(),
    product: z.enum(PRODUCTS),
    state: z.enum(CONNECTION_STATES),
    connectedAs: z.string().nullable(),
    lastSyncAt: isoTimeSchema.nullable(),
    lastTestAt: isoTimeSchema.nullable(),
    /** Counted over the UTC day of the read. */
    today: z
      .object({
        tests: z.number().int().nonnegative(),
        passed: z.number().int().nonnegative(),
        stops: z.number().int().nonnegative()
      })
      .strict(),
    /** Newest first, the last 90 days (HISTORY_DAYS). */
    events: z.array(historyEventSchema),
    sample: z.boolean()
  })
  .strict();
export const connectionHistoryReadSchema = screenReadSchema(connectionHistoryPayloadSchema);
