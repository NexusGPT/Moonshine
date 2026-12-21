// Moonshine contracts, lane api-outreach: the payloads of the screens `outreach` and `outreach-send`,
// and the shapes of the AI task `app-write-message` (no shared file holds them yet: see the handoff).
// Regenerate after an edit: node src/contracts/scripts/gen.mjs --file screens/api-outreach.mjs
import { z } from "zod";
import {
  idSchema,
  isoTimeSchema,
  isoDateSchema,
  filledTextSchema,
  stageSchema,
  sendModeSchema,
  CHANNELS,
  DRAFT_STATUSES,
  TEMPLATE_CASES,
  LANGUAGES,
  SOURCE_KINDS,
  CONNECTION_STATES,
  PRODUCTS
} from "../base.mjs";
import { markSchema } from "../records.mjs";
import { screenReadSchema } from "../envelopes.mjs";

const languageSchema = z.enum(LANGUAGES);
const languageNameSchema = z.enum(["English", "French", "Dutch"]);
/** Why nothing may be written to a person: a rule of contact, or a "no" in the last 6 months. */
export const outreachBlockSchema = z
  .object({ kind: z.enum(["rule of contact", "said no"]), label: filledTextSchema })
  .strict();
/** Signed choice 5: a colleague wrote this calendar month. A warning; it never blocks. */
export const outreachWarningSchema = z
  .object({ label: filledTextSchema, memberName: filledTextSchema, at: isoTimeSchema })
  .strict();
const personFactsSchema = z
  .object({
    id: idSchema,
    firstName: z.string(),
    lastName: z.string(),
    name: z.string(),
    headline: z.string().nullable(),
    city: z.string().nullable(),
    country: z.string().nullable(),
    sample: z.boolean()
  })
  .strict();
const templateRefSchema = z.object({ id: idSchema, case: z.enum(TEMPLATE_CASES), language: languageSchema }).strict();
export const outreachDraftSchema = z
  .object({
    id: idSchema,
    step: z.number().int().positive(),
    channel: z.enum(CHANNELS),
    text: z.string(),
    status: z.enum(DRAFT_STATUSES),
    template: templateRefSchema.nullable(),
    language: languageSchema.nullable(),
    languageName: languageNameSchema.nullable(),
    sample: z.boolean()
  })
  .strict();
const accountSchema = z
  .object({
    connectionId: idSchema,
    product: z.enum(PRODUCTS),
    state: z.enum(CONNECTION_STATES),
    from: filledTextSchema
  })
  .strict();

export const outreachRowSchema = z
  .object({
    person: personFactsSchema,
    needId: idSchema,
    personLanguage: languageSchema,
    personLanguageName: languageNameSchema,
    languageGuessed: z.boolean(),
    source: z.enum(SOURCE_KINDS).nullable(),
    stage: stageSchema.nullable(),
    replied: z.boolean(),
    reasonLine: z.string().nullable(),
    marks: z.array(markSchema),
    block: outreachBlockSchema.nullable(),
    warning: outreachWarningSchema.nullable(),
    draft: outreachDraftSchema.nullable(),
    sample: z.boolean()
  })
  .strict()
  .refine(r => r.block === null || r.draft === null || r.draft.status === "sent", {
    message: "a blocked person shows no open draft",
    path: ["draft"]
  });

/** GET /api/screens/outreach?people=<id,id>&needId=<id> */
export const outreachPayloadSchema = z
  .object({
    rows: z.array(outreachRowSchema),
    counts: z
      .object({
        drafts: z.number().int().nonnegative(),
        approved: z.number().int().nonnegative(),
        blocked: z.number().int().nonnegative(),
        warned: z.number().int().nonnegative()
      })
      .strict(),
    steps: z.array(
      z
        .object({ number: z.number().int().positive(), label: filledTextSchema, day: z.number().int().positive() })
        .strict()
    ),
    templates: z.array(templateRefSchema),
    account: accountSchema.nullable(),
    creditsLeft: z.number().int().nonnegative().nullable(),
    perSendMax: z.number().int().positive(),
    signature: z.string().nullable()
  })
  .strict();
export const outreachReadSchema = screenReadSchema(outreachPayloadSchema);

export const outreachSendRecipientSchema = z
  .object({
    draftId: idSchema,
    needId: idSchema,
    person: personFactsSchema,
    channel: z.enum(CHANNELS),
    text: z.string(),
    status: z.enum(DRAFT_STATUSES),
    stage: stageSchema.nullable(),
    languageName: languageNameSchema.nullable(),
    warning: outreachWarningSchema.nullable(),
    block: outreachBlockSchema.nullable(),
    sent: z.object({ at: isoTimeSchema, sendMode: sendModeSchema, line: filledTextSchema }).strict().nullable()
  })
  .strict();

/** GET /api/screens/outreach-send */
export const outreachSendPayloadSchema = z
  .object({
    /** The signed-in person: the screen signs the send confirm with `memberId`. */
    me: z.object({ memberId: idSchema, name: z.string() }).strict(),
    recipients: z.array(outreachSendRecipientSchema),
    account: accountSchema.nullable(),
    accountProblem: z.string().nullable(),
    creditsLeft: z.number().int().nonnegative().nullable(),
    perSendMax: z.number().int().positive(),
    checks: z
      .object({
        approved: z.number().int().nonnegative(),
        sent: z.number().int().nonnegative(),
        blocked: z.number().int().nonnegative(),
        warned: z.number().int().nonnegative()
      })
      .strict(),
    sendMode: sendModeSchema
  })
  .strict();
export const outreachSendReadSchema = screenReadSchema(outreachSendPayloadSchema);

// ---- app-write-message (lane's reading; no shared shape exists yet) ----

/** One draft for one person. No client name: the need goes in as its criteria only.
    `person.currentCompany` is the employer of the open experience; `role` and `sector` describe the need
    (no client name either). All three may be absent or null. The task returns its text WITHOUT the signature. */
export const writeMessageInputSchema = z
  .object({
    language: languageSchema,
    step: z.number().int().positive(),
    channel: z.enum(CHANNELS),
    template: z.object({ case: z.enum(TEMPLATE_CASES), text: z.string() }).strict(),
    person: z
      .object({
        firstName: z.string(),
        lastName: z.string(),
        headline: z.string().nullable(),
        currentRole: z.string().nullable(),
        currentCompany: z.string().nullable().optional()
      })
      .strict(),
    role: z.string().nullable().optional(),
    sector: z.string().nullable().optional(),
    criteria: z.array(filledTextSchema),
    signature: z.string(),
    today: isoDateSchema
  })
  .strict();
export const writeMessageOutputSchema = z
  .object({ language: languageSchema, subject: z.string().nullable(), text: filledTextSchema })
  .strict();
