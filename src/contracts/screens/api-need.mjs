// Moonshine contracts: the screen payloads of the api part `api-need` (screens need, need-criteria, needs,
// need-page, client). Owned by that part; built from the shared schemas (docs/CONTRACT.md "Screen read envelope").
// A need has no title column: `title` is derived at read (first line of the client's text, then ", <client name>").
// `limit` is derived from the client's text ("Maximum two profiles ..." -> "Two profiles at most"), null when absent.
import { z } from "zod";
import {
  idSchema,
  isoTimeSchema,
  isoDateSchema,
  sampleSchema,
  factorSchema,
  stageSchema,
  NEED_STATUSES,
  CRITERION_PRIORITIES,
  CRITERION_ORIGINS,
  CAMPAIGN_STATES,
  STAGES
} from "../base.mjs";
import { screenReadSchema } from "../envelopes.mjs";

const nullableText = z.string().nullable();
const memberRefSchema = z.object({ id: idSchema, name: z.string() }).strict();
const clientRefSchema = z.object({ id: idSchema, name: z.string(), unit: nullableText }).strict();
/** Rows of pipeline_entry per stage for one need (shared number `stage-count`), every stage present, 0 when none. */
export const stageCountsSchema = z
  .object(Object.fromEntries(STAGES.map(s => [s, z.number().int().nonnegative()])))
  .strict();
const campaignRefSchema = z
  .object({ id: idSchema, state: z.enum(CAMPAIGN_STATES), lastRunAt: isoTimeSchema.nullable() })
  .strict();

/** The head of one need, as every need screen shows it. */
export const needHeadSchema = z
  .object({
    id: idSchema,
    title: z.string(),
    clientText: z.string(),
    client: clientRefSchema.nullable(),
    unit: nullableText,
    owner: memberRefSchema,
    teamName: nullableText,
    deadline: isoDateSchema.nullable(),
    limit: nullableText,
    status: z.enum(NEED_STATUSES),
    decider: nullableText,
    createdAt: isoTimeSchema,
    sample: sampleSchema
  })
  .strict();

export const needCriterionRowSchema = z
  .object({
    id: idSchema,
    text: z.string(),
    priority: z.enum(CRITERION_PRIORITIES),
    factor: factorSchema.nullable(),
    origin: z.enum(CRITERION_ORIGINS),
    quote: nullableText,
    confirmedByClient: z.boolean(),
    sample: sampleSchema
  })
  .strict();

/** need: the composer. Past needs to start from (own team), and the clients to pick. */
export const needReadSchema = screenReadSchema(
  z
    .object({
      client: clientRefSchema.nullable(),
      pastNeeds: z.array(
        z
          .object({
            id: idSchema,
            title: z.string(),
            clientText: z.string(),
            client: clientRefSchema.nullable(),
            status: z.enum(NEED_STATUSES),
            createdAt: isoTimeSchema,
            sample: sampleSchema
          })
          .strict()
      ),
      clients: z.array(clientRefSchema)
    })
    .strict()
);

export const needCriteriaReadSchema = screenReadSchema(
  z
    .object({
      need: needHeadSchema,
      criteria: z.array(needCriterionRowSchema),
      pastCriteria: z.array(
        z
          .object({
            needId: idSchema,
            needTitle: z.string(),
            needCreatedAt: isoTimeSchema,
            text: z.string(),
            priority: z.enum(CRITERION_PRIORITIES),
            factor: factorSchema.nullable()
          })
          .strict()
      ),
      history: z
        .object({
          pastNeeds: z.number().int().nonnegative(),
          presented: z.number().int().nonnegative(),
          accepted: z.number().int().nonnegative(),
          notes: z.array(
            z
              .object({
                id: idSchema,
                author: memberRefSchema,
                text: z.string(),
                at: isoTimeSchema,
                sample: sampleSchema
              })
              .strict()
          )
        })
        .strict()
    })
    .strict()
);

const needCardSchema = z
  .object({
    id: idSchema,
    title: z.string(),
    client: clientRefSchema.nullable(),
    unit: nullableText,
    teamName: nullableText,
    status: z.enum(NEED_STATUSES),
    deadline: isoDateSchema.nullable(),
    owners: z.array(memberRefSchema),
    mine: z.boolean(),
    found: z.number().int().nonnegative(),
    kept: z.number().int().nonnegative(),
    stageCounts: stageCountsSchema,
    campaign: campaignRefSchema.nullable(),
    createdAt: isoTimeSchema,
    sample: sampleSchema
  })
  .strict();

/** needs: the cards of one scope (`me`, `team`, `all`); the screen splits open (open, paused) and closed (won, lost). */
export const NEEDS_SCOPES = /** @type {const} */ (["me", "team", "all"]);
export const needsReadSchema = screenReadSchema(
  z
    .object({
      scope: z.enum(NEEDS_SCOPES),
      needs: z.array(needCardSchema)
    })
    .strict()
);

/** need-page: where one need stands. */
export const needPageReadSchema = screenReadSchema(
  z
    .object({
      need: needHeadSchema,
      owners: z.array(memberRefSchema),
      criteria: z.array(needCriterionRowSchema.extend({ metCount: z.number().int().nonnegative() }).strict()),
      found: z.number().int().nonnegative(),
      kept: z.number().int().nonnegative(),
      stageCounts: stageCountsSchema,
      presented: z.array(
        z.object({ personId: idSchema, name: z.string(), headline: nullableText, stage: stageSchema }).strict()
      ),
      bestPeople: z.array(
        z.object({ personId: idSchema, name: z.string(), headline: nullableText, score: z.number() }).strict()
      ),
      campaign: campaignRefSchema.nullable()
    })
    .strict()
);

export const clientReadSchema = screenReadSchema(
  z
    .object({
      client: z
        .object({
          id: idSchema,
          name: z.string(),
          unit: nullableText,
          decider: nullableText,
          earlierPlacements: z.number().int().nonnegative(),
          ownClient: z.boolean(),
          sample: sampleSchema
        })
        .strict(),
      needs: z.array(
        z
          .object({
            id: idSchema,
            title: z.string(),
            status: z.enum(NEED_STATUSES),
            deadline: isoDateSchema.nullable(),
            owner: memberRefSchema,
            found: z.number().int().nonnegative(),
            interviews: z.number().int().nonnegative(),
            createdAt: isoTimeSchema,
            sample: sampleSchema
          })
          .strict()
      ),
      presented: z.number().int().nonnegative(),
      accepted: z.number().int().nonnegative(),
      byYear: z.array(
        z
          .object({
            year: z.number().int(),
            presented: z.number().int().nonnegative(),
            accepted: z.number().int().nonnegative()
          })
          .strict()
      ),
      notes: z.array(
        z
          .object({
            id: idSchema,
            author: memberRefSchema,
            text: z.string(),
            mentions: z.array(idSchema),
            at: isoTimeSchema,
            sample: sampleSchema
          })
          .strict()
      )
    })
    .strict()
);
