// Moonshine contracts: the screen payloads of the api lane `api-settings` (owned by that lane).
// Screens: settings (My preferences), settings-alerts (What Moonshine tells me), onboarding (First sign-in), signin (Sign in).
// Built from the shared schemas; after an edit run `node src/contracts/scripts/gen.mjs --file screens/api-settings.mjs`.
import { z } from "zod";
import {
  idSchema,
  isoTimeSchema,
  isoDateSchema,
  filledTextSchema,
  clockSchema,
  roleSchema,
  sampleSchema,
  ALERT_KINDS,
  ONBOARDING_STATUSES,
  PRODUCTS,
  CONNECTION_STATES,
  LANGUAGES
} from "../base.mjs";
import { screenReadSchema } from "../envelopes.mjs";

/**
 * Who is calling, as the sign-in and first sign-in screens branch on it. `member` and `no access` are the
 * contract's words (TwinSignInResponse.access); `first sign-in` is the identity part's word (its question 1);
 * `signed out` is this lane's word for a request with no identity (the Sign in page itself).
 */
export const ACCESS_STATES = /** @type {const} */ (["signed out", "no access", "first sign-in", "member"]);
export const accessStateSchema = z.enum(ACCESS_STATES);

const hoursSchema = z.object({ from: clockSchema, to: clockSchema }).strict();
const alertChoicesSchema = z.object(Object.fromEntries(ALERT_KINDS.map(k => [k, z.boolean()]))).strict();
const namedSchema = z.object({ id: idSchema, name: filledTextSchema }).strict();
const industrySchema = z
  .object({ id: idSchema, industry: filledTextSchema, focus: z.string().nullable(), sample: sampleSchema })
  .strict();

/** The person block of the settings and first sign-in screens: name, role and team from Moonshine, read only. */
const personBlockSchema = z
  .object({
    memberId: idSchema,
    name: filledTextSchema,
    unit: z.string().nullable(),
    role: roleSchema.nullable(),
    team: namedSchema.nullable(),
    partner: namedSchema.nullable(),
    industries: z.array(industrySchema),
    sample: sampleSchema
  })
  .strict();

/** The values of the preference record (or the defaults when the person has no row yet: `saved` false). */
const preferenceValuesSchema = z
  .object({
    signature: z.string(),
    language: z.enum(LANGUAGES),
    sendingHours: hoursSchema,
    weeklyTargets: z.object({ interviews: z.number().int().nonnegative() }).strict(),
    alerts: alertChoicesSchema,
    quietHours: hoursSchema.nullable(),
    saved: z.boolean(),
    sample: sampleSchema
  })
  .strict();

// ---- settings: My preferences ----

export const settingsPayloadSchema = z
  .object({
    person: personBlockSchema,
    preference: preferenceValuesSchema,
    /** The signature editor shows "n of <signatureMax> characters"; a longer signature is refused. */
    signatureMax: z.number().int().positive(),
    /** The default sequence line: a message, one follow-up after `delayDays` (a member picks minDays to maxDays), stops on a reply. */
    defaultSequence: z
      .object({
        delayDays: z.number().int().positive(),
        minDays: z.number().int().positive(),
        maxDays: z.number().int().positive()
      })
      .strict(),
    /** The time zone the sending hours and quiet hours are read in (IANA name). */
    timeZone: filledTextSchema,
    /** The "Mail" line: the state of the person's Outlook account, or null when there is none. */
    outlook: z.enum(CONNECTION_STATES).nullable()
  })
  .strict();
export const settingsReadSchema = screenReadSchema(settingsPayloadSchema);

// ---- settings-alerts: What Moonshine tells me ----

const latestAlertSchema = z
  .object({
    id: idSchema,
    kind: z.enum(ALERT_KINDS),
    target: z.object({ record: filledTextSchema, id: idSchema }).strict(),
    read: z.boolean(),
    at: isoTimeSchema,
    sample: sampleSchema
  })
  .strict();
const weekDaySchema = z
  .object({ day: isoDateSchema, replies: z.number().int().nonnegative(), sent: z.number().int().nonnegative() })
  .strict();

export const settingsAlertsPayloadSchema = z
  .object({
    memberId: idSchema,
    role: roleSchema.nullable(),
    /** One switch per alert kind ("In Moonshine"). */
    alerts: alertChoicesSchema,
    quietHours: hoursSchema.nullable(),
    /** The switch "Alerts at night": on while no quiet hours are set. */
    alertsAtNight: z.boolean(),
    /** The window a first switch-off proposes (the drawing's 19:00 to 08:00). */
    defaultQuietHours: hoursSchema,
    /** Kinds that reach the person at once, even in quiet hours ("A stopped account still tells you at once"). */
    atOnceKinds: z.array(z.enum(ALERT_KINDS)),
    /** True when the read moment falls in the quiet hours; `heldUntil` is then the morning hour (else null). */
    quietNow: z.boolean(),
    heldUntil: isoTimeSchema.nullable(),
    /** The "Mail" column: false shows "Outlook is not connected" and greys the mail switches. */
    outlookConnected: z.boolean(),
    /** The latest alert of each kind the person has (the "Last: ... replied" lines and the preview). */
    latest: z.array(latestAlertSchema),
    unread: z.number().int().nonnegative(),
    /** Replies and messages sent this week, Monday to Sunday in the person's time zone, over the person's accounts. */
    week: z.array(weekDaySchema).length(7),
    timeZone: filledTextSchema,
    saved: z.boolean()
  })
  .strict();
export const settingsAlertsReadSchema = screenReadSchema(settingsAlertsPayloadSchema);

// ---- onboarding: First sign-in ----

const stepSchema = z.object({ step: z.number().int().min(1).max(3), status: z.enum(ONBOARDING_STATUSES) }).strict();
const accountSchema = z
  .object({
    product: z.enum(PRODUCTS),
    connectionId: idSchema.nullable(),
    state: z.enum(CONNECTION_STATES),
    recruiterContract: z.string().nullable(),
    inmailCreditsLeft: z.number().int().nonnegative().nullable(),
    lastTestAt: isoTimeSchema.nullable()
  })
  .strict();
const teamMemberSchema = z
  .object({
    memberId: idSchema,
    name: filledTextSchema,
    role: roleSchema,
    industries: z.array(filledTextSchema),
    /** False = "Pending, not signed in yet": no onboarding step of theirs is done or skipped. */
    signedIn: z.boolean()
  })
  .strict();

export const onboardingPayloadSchema = z
  .object({
    access: z.enum(["first sign-in", "member"]),
    /** Null for a Nexus person Moonshine holds no member row for (nobody added them yet). */
    person: personBlockSchema.nullable(),
    /** Always the three steps, in order; a step with no row reads `open`. */
    steps: z.array(stepSchema).length(3),
    /** Steps done or skipped ("step 1 of 3"). */
    stepsFinished: z.number().int().min(0).max(3),
    /** True when no step is open (the setup shows "Ready"). */
    ready: z.boolean(),
    /** The three products, in the order of PRODUCTS; a product with no row reads `not connected`. */
    accounts: z.array(accountSchema).length(PRODUCTS.length),
    /** "1 of 3 connected". */
    accountsConnected: z.number().int().nonnegative(),
    /** The units of the firm and their clients ("Your unit"). */
    units: z.array(z.object({ unit: filledTextSchema, clients: z.array(filledTextSchema) }).strict()),
    /** The industries a person may tick: theirs and their team's. */
    industryChoices: z.array(filledTextSchema),
    /** The team in force, partner first ("Your team" of a partner). */
    team: z.array(teamMemberSchema),
    /** Needs the person owns ("Paste a client need" while 0). */
    needCount: z.number().int().nonnegative(),
    firstNeedId: idSchema.nullable(),
    weeklyTargets: z.object({ interviews: z.number().int().nonnegative() }).strict()
  })
  .strict();
export const onboardingReadSchema = screenReadSchema(onboardingPayloadSchema);

// ---- signin: Sign in ----

export const signinPayloadSchema = z
  .object({
    access: accessStateSchema,
    /** The Moonshine name when Moonshine knows the person; else null. */
    name: z.string().nullable(),
    /** The address the Nexus sign-in gave ("signed in to Nexus as ..." on the no-access page); null when none. */
    email: z.string().nullable(),
    /** Where the app goes after the sign-in: the first sign-in while a step is open, else Home; null = stay. */
    next: z.enum(["onboarding", "home"]).nullable(),
    openSteps: z.number().int().min(0).max(3)
  })
  .strict();
export const signinReadSchema = screenReadSchema(signinPayloadSchema);
