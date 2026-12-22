// Moonshine contracts, lane api-search: the payloads of the screens palette, shortcuts, alerts, feedback, failures.
// Owned by the api-search lane. After an edit: node src/contracts/scripts/gen.mjs --file screens/api-search.mjs
import { z } from "zod";
import {
  idSchema,
  isoTimeSchema,
  isoDateSchema,
  filledTextSchema,
  stageSchema,
  ALERT_KINDS,
  CHANNELS,
  PRODUCTS,
  CONNECTION_STATES,
  NEED_STATUSES
} from "../base.mjs";
import { screenIdSchema } from "../screens.mjs";
import { screenReadSchema } from "../envelopes.mjs";

const nullableText = z.string().nullable();
/** A place a row opens: a screen and, when it opens on one record, that record's id. */
export const searchTargetSchema = z.object({ screen: screenIdSchema, id: idSchema.nullable() }).strict();

// ---- palette: one search over needs and people ----

export const PALETTE_SCOPES = /** @type {const} */ (["all", "people", "needs", "commands"]);
export const paletteGoSchema = z
  .object({ label: filledTextSchema, keys: z.string(), detail: z.string(), open: searchTargetSchema })
  .strict();
export const palettePersonSchema = z
  .object({
    personId: idSchema,
    name: filledTextSchema,
    headline: nullableText,
    city: nullableText,
    needId: idSchema.nullable(),
    score: z.number().min(0).max(100).nullable(),
    stage: stageSchema.nullable(),
    decision: z.enum(["keep", "skip"]).nullable(),
    reasonLine: nullableText,
    open: searchTargetSchema,
    sample: z.boolean()
  })
  .strict();
export const paletteNeedSchema = z
  .object({
    needId: idSchema,
    title: filledTextSchema,
    client: nullableText,
    deadline: isoDateSchema.nullable(),
    status: z.enum(NEED_STATUSES),
    /** found: people scored for the need · toReview: of those, with no decision · kept: latest decision keep · replied: stage Replied. */
    found: z.number().int().nonnegative(),
    toReview: z.number().int().nonnegative(),
    kept: z.number().int().nonnegative(),
    replied: z.number().int().nonnegative(),
    open: searchTargetSchema,
    sample: z.boolean()
  })
  .strict();
export const paletteCommandSchema = z
  .object({ label: filledTextSchema, keys: z.string(), detail: z.string(), open: searchTargetSchema })
  .strict();
export const paletteReadSchema = screenReadSchema(
  z
    .object({
      query: z.string(),
      scope: z.enum(PALETTE_SCOPES),
      goTo: z.array(paletteGoSchema),
      people: z.array(palettePersonSchema),
      needs: z.array(paletteNeedSchema),
      commands: z.array(paletteCommandSchema),
      found: z.number().int().nonnegative(),
      /** Set when the text matches no person, need or command (J24.1 on failure). */
      noResult: z
        .object({ line: filledTextSchema, alternatives: z.array(paletteCommandSchema) })
        .strict()
        .nullable()
    })
    .strict()
);

// ---- shortcuts: the keys of the screen the person is on, then the rest ----

export const shortcutKeySchema = z.object({ keys: filledTextSchema, does: filledTextSchema }).strict();
export const shortcutAreaSchema = z
  .object({ area: filledTextSchema, here: z.boolean(), keys: z.array(shortcutKeySchema).min(1) })
  .strict();
export const shortcutsReadSchema = screenReadSchema(
  z
    .object({
      on: screenIdSchema.nullable(),
      title: filledTextSchema,
      areas: z.array(shortcutAreaSchema).min(1),
      footer: z.array(filledTextSchema)
    })
    .strict()
);

// ---- alerts: unread first, newest first ----

export const alertRowSchema = z
  .object({
    alertId: idSchema,
    kind: z.enum(ALERT_KINDS),
    read: z.boolean(),
    at: isoTimeSchema,
    target: z.object({ record: filledTextSchema, id: idSchema }).strict(),
    /** Who or what the alert is about, as the row shows it (a person, a product, a need). */
    subject: nullableText,
    title: filledTextSchema,
    detail: nullableText,
    action: z.object({ label: filledTextSchema, open: searchTargetSchema }).strict(),
    sample: z.boolean()
  })
  .strict();
export const alertsReadSchema = screenReadSchema(
  z
    .object({
      unread: z.number().int().nonnegative(),
      tabs: z
        .object({
          all: z.number().int().nonnegative(),
          unread: z.number().int().nonnegative(),
          mentions: z.number().int().nonnegative(),
          accounts: z.number().int().nonnegative()
        })
        .strict(),
      rows: z.array(alertRowSchema),
      /** Shown when there is no alert at all. */
      emptyLine: filledTextSchema,
      nextRun: nullableText,
      accounts: z.object({ connected: z.number().int().nonnegative(), total: z.number().int().nonnegative() }).strict(),
      weeklyInterviews: z.number().int().nonnegative()
    })
    .strict()
);

// ---- feedback: toasts, the confirm box, the banner ----

export const TOAST_KINDS = /** @type {const} */ (["done", "saved", "warning", "failure"]);
export const toastRuleSchema = z
  .object({
    kind: z.enum(TOAST_KINDS),
    label: filledTextSchema,
    seconds: z.number().int().positive().nullable(),
    action: nullableText
  })
  .strict();
export const bannerSchema = z
  .object({
    connectionId: idSchema,
    product: z.enum(PRODUCTS),
    state: z.enum(CONNECTION_STATES),
    since: isoTimeSchema.nullable(),
    reason: nullableText,
    stillWorking: z.array(z.enum(PRODUCTS)),
    open: searchTargetSchema,
    sample: z.boolean()
  })
  .strict();
export const confirmBoxSchema = z
  .object({
    draftId: idSchema,
    channel: z.enum(CHANNELS),
    text: z.string(),
    words: z.number().int().nonnegative(),
    to: z.object({ personId: idSchema, name: filledTextSchema, headline: nullableText }).strict(),
    from: z
      .object({
        connectionId: idSchema,
        product: z.enum(PRODUCTS),
        state: z.enum(CONNECTION_STATES),
        lastSyncAt: isoTimeSchema.nullable()
      })
      .strict()
      .nullable(),
    /** The latest message to this person by anyone at the firm, any channel; null when nobody wrote. */
    before: z.object({ at: isoTimeSchema, byMember: nullableText }).strict().nullable(),
    toCheck: z.array(filledTextSchema),
    sample: z.boolean()
  })
  .strict();
export const feedbackReadSchema = screenReadSchema(
  z
    .object({
      toastRules: z.array(toastRuleSchema).length(4),
      undoSeconds: z.number().int().positive(),
      banners: z.array(bannerSchema),
      confirm: confirmBoxSchema.nullable(),
      words: z
        .object({
          undone: filledTextSchema,
          notSaved: filledTextSchema,
          dryRunLine: filledTextSchema,
          neverSendsAlone: filledTextSchema
        })
        .strict()
    })
    .strict()
);

// ---- failures: what still works and what to do ----

export const FAILURE_KINDS = /** @type {const} */ (["offline", "session", "notfound", "noaccess", "crash", "update"]);
export const failureCardSchema = z
  .object({
    kind: z.enum(FAILURE_KINDS),
    message: filledTextSchema,
    todo: filledTextSchema,
    button: filledTextSchema,
    stillWorks: z.array(filledTextSchema),
    waits: z.array(filledTextSchema)
  })
  .strict();
export const failuresReadSchema = screenReadSchema(
  z
    .object({
      me: z.object({ name: filledTextSchema, team: nullableText }).strict(),
      cards: z.array(failureCardSchema).length(FAILURE_KINDS.length),
      quickLinks: z.array(paletteGoSchema),
      /** Page not found: the open need closest to the broken link's words (query `path`), or null. */
      closestNeed: z
        .object({ needId: idSchema, title: filledTextSchema, client: nullableText, open: searchTargetSchema })
        .strict()
        .nullable(),
      /** No access: the locked need (query `needId`), who owns it and the request text, or null. */
      locked: z
        .object({
          needId: idSchema,
          title: filledTextSchema,
          client: nullableText,
          team: nullableText,
          owners: z.array(filledTextSchema),
          partner: nullableText,
          request: filledTextSchema
        })
        .strict()
        .nullable()
    })
    .strict()
);
