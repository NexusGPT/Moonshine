// Moonshine screen payloads of the api lane `api-pool`: `pool` (Candidate pool) and `pool-merge`
// (Two records of one person). Owned by api-pool; built from the shared schemas only.
// After an edit: node src/contracts/scripts/gen.mjs --file screens/api-pool.mjs
import { z } from "zod";
import { idSchema, isoTimeSchema, isoDateSchema, stageSchema, SOURCE_KINDS, CRM_KINDS, CHANNELS } from "../base.mjs";
import { screenReadSchema } from "../envelopes.mjs";

const nullableText = z.string().nullable();

/** A pool line points at a person row, or at a CRM record no person row holds yet. */
export const POOL_REF_KINDS = /** @type {const} */ (["person", "crm"]);
export const poolRefSchema = z.object({ kind: z.enum(POOL_REF_KINDS), id: idSchema }).strict();

/** The records joined into one pool line: a LinkedIn profile, a CRM record, or a record only Moonshine holds. */
export const POOL_RECORD_KINDS = /** @type {const} */ (["LinkedIn", "CRM", "Moonshine"]);

/** The pool tabs: everyone, the CRM bench, people interviewed before (CRM past candidates), people a campaign search found. */
export const POOL_TABS = /** @type {const} */ (["all", "bench", "interviewed", "sourced"]);

/** The facts the merge compares. CRM holds name, freeFrom, lastInterview and notes: when one record is a CRM record they win. */
export const MERGE_FACTS = /** @type {const} */ ([
  "name",
  "role",
  "since",
  "location",
  "languages",
  "freeFrom",
  "lastInterview",
  "notes"
]);
export const CRM_FACTS = /** @type {const} */ (["name", "freeFrom", "lastInterview", "notes"]);

/** Undo of a merge is open this many minutes after it (drawing pool-merge, state merged: "Undo is open for 30 minutes"). */
export const MERGE_UNDO_MINUTES = 30;

const crmFactsSchema = z
  .object({
    id: idSchema,
    kind: z.enum(CRM_KINDS),
    unit: nullableText,
    benchEnd: isoDateSchema.nullable(),
    lastInterview: isoDateSchema.nullable(),
    sample: z.literal(true)
  })
  .strict();

const lastContactSchema = z
  .object({
    at: isoTimeSchema,
    memberId: idSchema.nullable(),
    memberName: nullableText,
    channel: z.enum(CHANNELS),
    direction: z.enum(["in", "out"])
  })
  .strict();

const lastNeedSchema = z
  .object({
    needId: idSchema,
    needLabel: nullableText,
    clientName: nullableText
  })
  .strict();

/** One line of the pool. `twoRecords` names the other record of the same person (the chip "2 records"). */
export const poolRowSchema = z
  .object({
    ref: poolRefSchema,
    personId: idSchema.nullable(),
    firstName: z.string(),
    lastName: z.string(),
    role: nullableText,
    city: nullableText,
    sources: z.array(z.enum(SOURCE_KINDS)),
    records: z.array(z.enum(POOL_RECORD_KINDS)),
    crm: crmFactsSchema.nullable(),
    freeFrom: isoDateSchema.nullable(),
    lastNeed: lastNeedSchema.nullable(),
    lastContact: lastContactSchema.nullable(),
    stage: stageSchema.nullable(),
    score: z.number().min(0).max(100).nullable(),
    ruledOut: z.boolean(),
    campaignIds: z.array(idSchema),
    /** The active person-merge ids whose winner is this line (pool-merge?merge=<id>, undo-person-merge). */
    mergedFrom: z.array(idSchema),
    twoRecords: poolRefSchema.nullable(),
    sample: z.boolean()
  })
  .strict();

const sourceCountsSchema = z
  .object(
    /** @type {Record<typeof SOURCE_KINDS[number], z.ZodNumber>} */ (
      Object.fromEntries(SOURCE_KINDS.map(k => [k, z.number().int().nonnegative()]))
    )
  )
  .strict();

/** A campaign the caller is a member of, for the box "Add to a campaign". */
const poolCampaignSchema = z
  .object({
    id: idSchema,
    needId: idSchema.nullable(),
    needLabel: nullableText,
    clientName: nullableText,
    state: z.enum(["running", "paused"]),
    poolFirst: z.boolean(),
    people: z.number().int().nonnegative()
  })
  .strict();

export const poolPayloadSchema = z
  .object({
    query: z.object({ sources: z.array(z.enum(SOURCE_KINDS)), tab: z.enum(POOL_TABS), q: nullableText }).strict(),
    counts: z
      .object({
        everyone: z.number().int().nonnegative(),
        bench: z.number().int().nonnegative(),
        interviewed: z.number().int().nonnegative(),
        sourced: z.number().int().nonnegative(),
        bySource: sourceCountsSchema,
        crmRecords: z.number().int().nonnegative(),
        inView: z.number().int().nonnegative(),
        contactedInView: z.number().int().nonnegative(),
        averageScoreInView: z.number().nullable(),
        twoRecords: z.number().int().nonnegative()
      })
      .strict(),
    rows: z.array(poolRowSchema),
    campaigns: z.array(poolCampaignSchema),
    needsWithoutCampaign: z.array(
      z.object({ id: idSchema, needLabel: nullableText, clientName: nullableText }).strict()
    )
  })
  .strict();
export const poolReadSchema = screenReadSchema(poolPayloadSchema);

/** One of the two records side by side. */
const mergeRecordSchema = z
  .object({
    ref: poolRefSchema,
    personId: idSchema.nullable(),
    record: z.enum(POOL_RECORD_KINDS),
    sources: z.array(z.enum(SOURCE_KINDS)),
    fetchedAt: isoTimeSchema.nullable(),
    sample: z.boolean()
  })
  .strict();

/** One fact row: the value of each side, whether they differ, whether the member chooses, which side is kept. */
const mergeFactSchema = z
  .object({
    fact: z.enum(MERGE_FACTS),
    left: nullableText,
    right: nullableText,
    same: z.boolean(),
    choice: z.boolean(),
    keep: z.enum(["left", "right"]),
    from: z.enum(POOL_RECORD_KINDS).nullable()
  })
  .strict();

const mergeSignalSchema = z
  .object({
    signal: z.enum(["name", "town", "employers", "phone"]),
    match: z.boolean().nullable()
  })
  .strict();

const mergeStateSchema = z
  .object({
    id: idSchema,
    winnerPersonId: idSchema,
    mergedPersonId: idSchema,
    factsKept: z.array(z.string()),
    by: idSchema,
    byName: nullableText,
    at: isoTimeSchema,
    undone: z.boolean(),
    undoUntil: isoTimeSchema
  })
  .strict();

export const poolMergePayloadSchema = z
  .object({
    pair: z.union([
      z
        .object({
          left: mergeRecordSchema,
          right: mergeRecordSchema,
          winner: z.enum(["left", "right"]).nullable(),
          winnerReason: nullableText,
          facts: z.array(mergeFactSchema),
          signals: z.array(mergeSignalSchema),
          merge: mergeStateSchema.nullable()
        })
        .strict(),
      z.null()
    ])
  })
  .strict();
export const poolMergeReadSchema = screenReadSchema(poolMergePayloadSchema);
