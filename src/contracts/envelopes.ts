// Moonshine contracts: the wire shapes. Error, screen read, action, live event, test twin, CRM adapter.
import { z } from "zod";
import {
  idSchema,
  isoTimeSchema,
  isoDateSchema,
  filledTextSchema,
  jsonValueSchema,
  stageSchema,
  sendModeSchema,
  roleSchema,
  PRODUCTS,
  CONNECTION_STATES,
  ALERT_KINDS,
  type PARTNER_PERMISSIONS
} from "./base.ts";
import { screenIdSchema } from "./screens.ts";

// ---- Error ----

export const ERROR_CODES = [
  "invalid",
  "unauthenticated",
  "forbidden",
  "not-found",
  "conflict",
  "refused",
  "unavailable",
  "internal"
] as const;
/** HTTP status per error code. */
export const ERROR_STATUS = {
  invalid: 400,
  unauthenticated: 401,
  forbidden: 403,
  "not-found": 404,
  conflict: 409,
  refused: 422,
  unavailable: 503,
  internal: 500
} as const;
/** The one error shape. `field` names the input field at fault, or null. `message` is shown to the person as is. */
export const apiErrorSchema = z
  .object({ code: z.enum(ERROR_CODES), message: filledTextSchema, field: z.string().nullable() })
  .strict();
export const errorBodySchema = z.object({ error: apiErrorSchema }).strict();

// ---- Screen read ----

/**
 * GET /api/screens/<screen id> answers `{ screen, at, data }` (200) or `{ error }`.
 * `data` is the screen's own payload (ScreenRead<id>), defined by the server lane that serves it.
 */
export const screenReadEnvelopeSchema = z
  .object({ screen: screenIdSchema, at: isoTimeSchema, data: jsonValueSchema })
  .strict();
/** Build the read schema of one screen from its payload schema. */
export const screenReadSchema = <D extends z.ZodTypeAny>(data: D) =>
  z.object({ screen: screenIdSchema, at: isoTimeSchema, data }).strict();

// ---- Actions ----

const o = <T extends z.ZodRawShape>(shape: T) => z.object(shape).strict();

/**
 * @param record the data-map record the action writes (the end of its name)
 * @param screens the screens whose read changes
 * @param permission partner-only group, or null (Member and partner)
 */
const act = <T extends z.ZodTypeAny>(
  record: string,
  screens: readonly string[],
  undoable: boolean,
  permission: null | (typeof PARTNER_PERMISSIONS)[number],
  input: T
) => ({ record, screens, undoable, permission, input });

/** The closed list of actions a click may run (the Team screen's own: screens/api-team.ts). Name = `<verb>-<record>`. */
export const ACTIONS = {
  "reply-message": act(
    "message",
    ["inbox", "candidate-conversation"],
    false,
    null,
    o({
      threadId: idSchema,
      text: filledTextSchema,
      key: z
        .string()
        .min(8)
        .max(255)
        .regex(/^[\x21-\x7e]+$/)
    })
  ),
  "connect-connection": act(
    "connection",
    ["connections", "connect-signin"],
    false,
    null,
    o({ product: z.enum(PRODUCTS) })
  )
};
export type ActionNameKey = keyof typeof ACTIONS;
const isActionName = (name: string): name is ActionNameKey => Object.hasOwn(ACTIONS, name);
export const ACTION_NAMES = Object.keys(ACTIONS).filter(isActionName);
export const actionNameSchema = z.enum(ACTION_NAMES);

/** One change an action made: what, the value before and after (both required). */
export const changeSchema = z
  .object({
    record: filledTextSchema,
    id: idSchema,
    field: filledTextSchema,
    before: jsonValueSchema,
    after: jsonValueSchema
  })
  .strict();
/** POST /api/actions/<name> answers 200 `{ ok: true, ... }` or the error status with `{ ok: false, error }`. */
export const actionResultSchema = z.discriminatedUnion("ok", [
  z
    .object({
      ok: z.literal(true),
      action: actionNameSchema,
      at: isoTimeSchema,
      changes: z.array(changeSchema),
      undoId: idSchema.nullable(),
      screens: z.array(screenIdSchema)
    })
    .strict(),
  z.object({ ok: z.literal(false), action: actionNameSchema, error: apiErrorSchema }).strict()
]);
/** The same table, said name by name, so the input of one action keeps its own type. */
const INPUTS: { [N in ActionNameKey]: { input: z.ZodType<z.output<(typeof ACTIONS)[N]["input"]>> } } = ACTIONS;
/** Parse one action's input; never coerces. */
export const parseActionInput = <N extends ActionNameKey>(name: N, input: unknown) =>
  INPUTS[name].input.safeParse(input);

// ---- Live stream ----

const ev = <N extends string, P extends z.ZodRawShape>(name: N, payload: P) =>
  z
    .object({
      seq: z.number().int().positive(),
      event: z.literal(name),
      at: isoTimeSchema,
      to: idSchema.nullable(),
      payload: z.object(payload).strict()
    })
    .strict();
/**
 * GET /api/stream (server-sent events). `seq` grows by one per connection target and is the
 * event id for resume (Last-Event-ID). `to` is the person it is for, or null for every allowed person.
 */
export const streamEventSchema = z.discriminatedUnion("event", [
  ev("heartbeat", {}),
  ev("record.changed", { record: filledTextSchema, id: idSchema, screens: z.array(screenIdSchema) }),
  ev("pipeline-entry.moved", {
    entryId: idSchema,
    needId: idSchema,
    personId: idSchema,
    from: stageSchema.nullable(),
    to: stageSchema
  }),
  ev("decision.saved", { needId: idSchema, personId: idSchema, kind: z.enum(["keep", "skip"]) }),
  ev("message.received", { threadId: idSchema, messageId: idSchema, personId: idSchema }),
  ev("message.sent", { threadId: idSchema, messageId: idSchema, sendMode: sendModeSchema }),
  ev("thread.taken", { threadId: idSchema, by: idSchema }),
  ev("application.arrived", { applicationId: idSchema }),
  ev("application.taken", { applicationId: idSchema, by: idSchema }),
  ev("connection.changed", { connectionId: idSchema, state: z.enum(CONNECTION_STATES) }),
  ev("campaign-run.finished", {
    campaignId: idSchema,
    runId: idSchema,
    newPeople: z.number().int().nonnegative(),
    failed: z.boolean()
  }),
  ev("search-job.progress", {
    jobId: idSchema,
    needId: idSchema,
    profilesDone: z.number().int().nonnegative(),
    status: z.enum(["queued", "running", "done", "failed"])
  }),
  ev("alert.raised", { alertId: idSchema, kind: z.enum(ALERT_KINDS) })
]);
export const HEARTBEAT_SECONDS = 15;

// ---- Test twin (only with APP_TWIN=1; 404 otherwise) ----

export const twinIdentitySchema = z
  .object({
    id: idSchema,
    name: filledTextSchema,
    role: roleSchema.nullable(),
    team: z.string().nullable(),
    inGroup: z.boolean(),
    email: filledTextSchema
  })
  .strict();
/** GET /api/test/identities: the shape of journeys/fixtures/app/identities.json. */
export const twinIdentitiesResponseSchema = z
  .object({ group: filledTextSchema, sample: z.literal(true), people: z.array(twinIdentitySchema) })
  .strict();
/** POST /api/test/sign-in */
export const twinSignInRequestSchema = z.object({ identity: idSchema }).strict();
export const twinSignInResponseSchema = z
  .object({ identity: idSchema, access: z.enum(["member", "no access"]), memberId: idSchema.nullable() })
  .strict()
  .refine(r => (r.access === "member") === (r.memberId !== null), {
    message: "a member has a member id; no access has none",
    path: ["memberId"]
  });
/** A state is named after a journey: J1 to J27. */
export const twinStateSchema = z.string().regex(/^J([1-9]|1\d|2[0-7])$/);
/** POST /api/test/reset (needs no session). */
export const twinResetRequestSchema = z.object({ state: twinStateSchema }).strict();
export const twinResetResponseSchema = z.object({ state: twinStateSchema, at: isoTimeSchema }).strict();

// ---- CRM adapter (contracts_spec.crm_adapter) ----

export const crmPersonSchema = z
  .object({
    id: idSchema,
    name: filledTextSchema,
    unit: z.string().nullable(),
    benchEnd: isoDateSchema.nullable(),
    lastInterview: isoDateSchema.nullable(),
    sample: z.boolean()
  })
  .strict();
export const crmAdapterRecordSchema = crmPersonSchema
  .extend({ interviewNotes: z.string().nullable(), recordedAt: isoTimeSchema.nullable() })
  .strict();
export const crmWriteResultSchema = z
  .object({ recordId: idSchema, recordedAt: isoTimeSchema, sample: z.boolean() })
  .strict();
/** undoRecord succeeds inside this many minutes after recordedAt, and is refused after. */
export const CRM_UNDO_MINUTES = 5;
/** True when an undo of a record made at `recordedAt` is still allowed at `now`. */
export const crmUndoAllowed = (recordedAt: string, now: string) =>
  Date.parse(now) - Date.parse(recordedAt) <= CRM_UNDO_MINUTES * 60_000 && Date.parse(now) >= Date.parse(recordedAt);
