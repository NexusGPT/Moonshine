// Moonshine contracts: the wire shapes. Error, screen read, action, live event, test twin, CRM adapter,
// the shared numbers and the escaping rule.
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
  CRITERION_PRIORITIES,
  NEED_STATUSES,
  LEVELS,
  PAIR_PICKS,
  SOURCE_KINDS,
  TEAM_DECISION_OUTCOMES,
  REVIEW_KINDS,
  REVIEW_SCOPES,
  NOTE_SUBJECTS,
  CONTACT_SCOPES,
  PRODUCTS,
  CHANNELS,
  CHART_TYPES,
  ONBOARDING_STATUSES,
  CONNECTION_STATES,
  ALERT_KINDS,
  PARTNER_PERMISSIONS,
  factorSchema
} from "./base.mjs";
import { screenIdSchema } from "./screens.mjs";
import { listStateSchema, preferenceSchema } from "./records.mjs";
/** @typedef {import('./base.mjs').JsonValue} JsonValue */

// ---- Error ----

export const ERROR_CODES = /** @type {const} */ ([
  "invalid",
  "unauthenticated",
  "forbidden",
  "not-found",
  "conflict",
  "refused",
  "unavailable",
  "internal"
]);
/** HTTP status per error code. */
export const ERROR_STATUS = /** @type {const} */ ({
  invalid: 400,
  unauthenticated: 401,
  forbidden: 403,
  "not-found": 404,
  conflict: 409,
  refused: 422,
  unavailable: 503,
  internal: 500
});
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
/**
 * @template {z.ZodTypeAny} D
 * @param {D} data
 */
export const screenReadSchema = data => z.object({ screen: screenIdSchema, at: isoTimeSchema, data }).strict();

// ---- Actions ----

const ids = z.array(idSchema).min(1);
/** A send carries the confirm of a person and a mode (invariant). */
export const sendConfirmSchema = z.object({ confirmed: z.literal(true), by: idSchema, at: isoTimeSchema }).strict();
const decisionInput = z.discriminatedUnion("kind", [
  z
    .object({ needId: idSchema, personId: idSchema, kind: z.literal("keep"), reason: filledTextSchema.nullable() })
    .strict(),
  z.object({ needId: idSchema, personId: idSchema, kind: z.literal("skip"), reason: filledTextSchema }).strict()
]);
/**
 * @template {z.ZodRawShape} T
 * @param {T} shape
 */
const o = shape => z.object(shape).strict();

/**
 * @template {z.ZodTypeAny} T
 * @param {string} record the data-map record the action writes (the end of its name)
 * @param {readonly string[]} screens the screens whose read changes
 * @param {boolean} undoable
 * @param {null | typeof PARTNER_PERMISSIONS[number]} permission partner-only group, or null (Member and partner)
 * @param {T} input
 */
const act = (record, screens, undoable, permission, input) => ({ record, screens, undoable, permission, input });

/** The closed list of actions a click or the assistant may run. Name = `<verb>-<record>`. */
export const ACTIONS = {
  "create-need": act(
    "need",
    ["need", "needs", "home"],
    true,
    null,
    o({ clientText: filledTextSchema, clientId: idSchema.nullable() })
  ),
  "read-need": act("need", ["need", "need-criteria"], false, null, o({ needId: idSchema })),
  "update-need": act(
    "need",
    ["need-page", "needs", "client"],
    true,
    null,
    o({
      needId: idSchema,
      status: z.enum(NEED_STATUSES).optional(),
      deadline: isoDateSchema.nullable().optional(),
      ownerMemberId: idSchema.optional()
    })
  ),
  "add-criterion": act(
    "criterion",
    ["need-criteria"],
    true,
    null,
    o({ needId: idSchema, text: filledTextSchema, priority: z.enum(CRITERION_PRIORITIES) })
  ),
  "update-criterion": act(
    "criterion",
    ["need-criteria", "need-page"],
    true,
    null,
    o({
      criterionId: idSchema,
      text: filledTextSchema.optional(),
      priority: z.enum(CRITERION_PRIORITIES).optional(),
      confirmedByClient: z.boolean().optional()
    })
  ),
  "remove-criterion": act("criterion", ["need-criteria"], true, null, o({ criterionId: idSchema })),
  "start-search-job": act("search-job", ["people", "need-criteria"], false, null, o({ needId: idSchema })),
  "save-decision": act(
    "decision",
    ["people", "candidate", "peek", "pipeline", "review-queue"],
    true,
    null,
    decisionInput
  ),
  "bring-back-ruled-out": act(
    "ruled-out",
    ["people", "candidate"],
    true,
    null,
    o({ ruledOutId: idSchema, why: filledTextSchema })
  ),
  "save-pair-answer": act(
    "pair-answer",
    ["calibration"],
    true,
    null,
    o({ needId: idSchema, personAId: idSchema, personBId: idSchema, pick: z.enum(PAIR_PICKS) })
  ),
  "set-factor-level": act(
    "factor-level",
    ["calibration-results", "people"],
    true,
    null,
    o({ needId: idSchema, factor: factorSchema, importance: z.enum(LEVELS) })
  ),
  "start-campaign": act(
    "campaign",
    ["campaigns", "campaign", "home"],
    true,
    null,
    o({
      needId: idSchema.nullable(),
      teamId: idSchema,
      schedule: filledTextSchema,
      poolFirst: z.boolean(),
      memberIds: ids
    })
  ),
  "pause-campaign": act("campaign", ["campaigns", "campaign"], true, null, o({ campaignId: idSchema })),
  "resume-campaign": act("campaign", ["campaigns", "campaign"], true, null, o({ campaignId: idSchema })),
  "start-campaign-run": act(
    "campaign-run",
    ["campaigns", "campaign", "campaign-run", "review-queue", "home"],
    false,
    null,
    o({ campaignId: idSchema })
  ),
  "add-campaign-person": act(
    "campaign-person",
    ["pool", "campaign", "review-queue"],
    true,
    null,
    o({ campaignId: idSchema, personIds: ids, sourceKind: z.enum(SOURCE_KINDS) })
  ),
  "move-pipeline-entry": act(
    "pipeline-entry",
    ["pipeline", "pipeline-list", "home", "dash-a", "candidate"],
    true,
    null,
    o({ entryId: idSchema, stage: stageSchema, interviewAt: isoTimeSchema.nullable().optional() })
  ),
  "write-crm-record": act(
    "crm-record",
    ["candidate-crm", "pipeline"],
    true,
    null,
    o({ personId: idSchema, needId: idSchema, notes: filledTextSchema })
  ),
  "undo-crm-record": act("crm-record", ["candidate-crm", "pipeline"], false, null, o({ recordId: idSchema })),
  "take-application": act("application", ["inbox", "inbox-mail"], true, null, o({ applicationId: idSchema })),
  "take-thread": act("thread", ["inbox", "candidate-conversation"], true, null, o({ threadId: idSchema })),
  "close-thread": act(
    "thread",
    ["inbox", "candidate-conversation"],
    true,
    null,
    o({ threadId: idSchema, refused: z.boolean() })
  ),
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
  "write-message-draft": act(
    "message-draft",
    ["outreach"],
    true,
    null,
    o({ personIds: ids, needId: idSchema.nullable(), templateId: idSchema.nullable(), channel: z.enum(CHANNELS) })
  ),
  "approve-message-draft": act("message-draft", ["outreach", "outreach-send"], true, null, o({ draftIds: ids })),
  "send-message": act(
    "message",
    ["outreach-send", "outreach", "pipeline", "inbox", "candidate-conversation"],
    false,
    null,
    o({ draftIds: ids, confirm: sendConfirmSchema, sendMode: sendModeSchema })
  ),
  "save-sequence-step": act(
    "sequence-step",
    ["sequence"],
    true,
    null,
    o({
      sequenceId: idSchema,
      number: z.number().int().positive(),
      channel: z.enum(CHANNELS),
      daysAfterPrevious: z.number().int().nonnegative(),
      text: z.string(),
      stopRule: z.string().nullable()
    })
  ),
  "publish-sequence": act("sequence", ["sequences", "sequence"], true, null, o({ sequenceId: idSchema })),
  "pause-sequence": act("sequence", ["sequences", "sequence"], true, null, o({ sequenceId: idSchema })),
  "tick-sequence-enrolment": act(
    "sequence-enrolment",
    ["followups", "sequence-people", "alerts"],
    false,
    null,
    o({ at: isoTimeSchema })
  ),
  "connect-connection": act(
    "connection",
    ["connections", "connect-signin"],
    false,
    null,
    o({ product: z.enum(PRODUCTS) })
  ),
  "test-connection": act(
    "connection",
    ["connections", "connection-history"],
    false,
    null,
    o({ connectionId: idSchema })
  ),
  "disconnect-connection": act("connection", ["connections"], false, null, o({ connectionId: idSchema })),
  "save-dashboard-tile": act(
    "dashboard-tile",
    ["dash-a", "dash-a-build"],
    true,
    null,
    o({
      tileId: idSchema.nullable(),
      measure: filledTextSchema,
      split: z.string().nullable(),
      chart: z.enum(CHART_TYPES),
      position: z.number().int().nonnegative()
    })
  ),
  "remove-dashboard-tile": act("dashboard-tile", ["dash-a", "dash-a-build"], true, null, o({ tileId: idSchema })),
  "start-review-session": act(
    "review-session",
    ["dash-a-review", "weekly-review"],
    false,
    null,
    o({ kind: z.enum(REVIEW_KINDS), scope: z.enum(REVIEW_SCOPES) })
  ),
  "end-review-session": act(
    "review-session",
    ["dash-a-review", "weekly-review"],
    false,
    null,
    o({ reviewSessionId: idSchema })
  ),
  "save-team-decision": act(
    "team-decision",
    ["dash-a-review", "dash-a"],
    true,
    null,
    o({ needId: idSchema, personId: idSchema, outcome: z.enum(TEAM_DECISION_OUTCOMES), reviewSessionId: idSchema })
  ),
  "add-note": act(
    "note",
    ["candidate-notes", "client", "candidate-conversation"],
    true,
    null,
    o({
      subject: o({ kind: z.enum(NOTE_SUBJECTS), id: idSchema }),
      text: filledTextSchema,
      mentions: z.array(idSchema)
    })
  ),
  "add-rule-of-contact": act(
    "rule-of-contact",
    ["rules"],
    true,
    "manage-rules-of-contact",
    o({
      target: z.discriminatedUnion("kind", [
        o({ kind: z.literal("person"), personId: idSchema }),
        o({ kind: z.literal("client"), clientId: idSchema })
      ]),
      reason: filledTextSchema,
      scope: z.enum(CONTACT_SCOPES),
      teamId: idSchema.nullable()
    })
  ),
  "remove-rule-of-contact": act("rule-of-contact", ["rules"], true, "manage-rules-of-contact", o({ ruleId: idSchema })),
  "save-preference": act(
    "preference",
    ["settings", "settings-alerts"],
    true,
    null,
    preferenceSchema.omit({ id: true, memberId: true, sample: true }).partial().strict()
  ),
  "read-alert": act("alert", ["alerts"], false, null, o({ alertId: idSchema })),
  "remind-alert": act(
    "alert",
    ["team", "member"],
    false,
    "edit-team",
    o({ memberId: idSchema, kind: z.enum(ALERT_KINDS) })
  ),
  "save-saved-view": act(
    "saved-view",
    ["people-views", "people"],
    true,
    null,
    o({ viewId: idSchema.nullable(), name: filledTextSchema, list: listStateSchema })
  ),
  "delete-saved-view": act("saved-view", ["people-views"], true, null, o({ viewId: idSchema })),
  "merge-person": act(
    "person-merge",
    ["pool-merge", "pool"],
    true,
    null,
    o({ winnerPersonId: idSchema, mergedPersonId: idSchema, factsKept: z.array(z.string()) })
  ),
  "undo-person-merge": act("person-merge", ["pool-merge", "pool"], false, null, o({ personMergeId: idSchema })),
  "move-membership": act(
    "membership",
    ["team", "teams", "member"],
    true,
    "edit-team",
    o({ memberId: idSchema, teamId: idSchema, role: roleSchema, effectiveFrom: isoDateSchema })
  ),
  "save-member-industry": act(
    "member-industry",
    ["member", "team"],
    true,
    "edit-team",
    o({ memberId: idSchema, industry: filledTextSchema, focus: z.string().nullable() })
  ),
  "create-team": act(
    "team",
    ["teams"],
    true,
    "edit-team",
    o({ name: filledTextSchema, entityId: idSchema, partnerId: idSchema.nullable() })
  ),
  "add-client": act(
    "client",
    ["client", "team"],
    true,
    "edit-team",
    o({ name: filledTextSchema, unit: z.string().nullable(), decider: z.string().nullable(), ownClient: z.boolean() })
  ),
  "remove-client": act("client", ["client", "team"], true, "edit-team", o({ clientId: idSchema })),
  "set-onboarding-step": act(
    "onboarding-step",
    ["onboarding", "home"],
    true,
    null,
    o({ step: z.number().int().min(1).max(3), status: z.enum(ONBOARDING_STATUSES) })
  ),
  "upload-document": act(
    "document",
    ["need-page"],
    false,
    null,
    o({ name: filledTextSchema, needId: idSchema.nullable(), workspacePath: filledTextSchema })
  )
};
/** @typedef {keyof typeof ACTIONS} ActionNameKey */
/** @param {string} name @returns {name is ActionNameKey} */
const isActionName = name => Object.hasOwn(ACTIONS, name);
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
/**
 * @template {z.ZodType} S
 * @param {S} schema
 * @param {unknown} input
 */
const safeParseWith = (schema, input) => schema.safeParse(input);
/**
 * Parse one action's input; never coerces.
 * @template {ActionNameKey} N
 * @param {N} name
 * @param {unknown} input
 * @returns {z.ZodSafeParseResult<z.output<(typeof ACTIONS)[N]["input"]>>}
 */
export const parseActionInput = (name, input) => safeParseWith(ACTIONS[name].input, input);

// ---- Live stream ----

/**
 * @template {string} N
 * @template {z.ZodRawShape} P
 * @param {N} name
 * @param {P} payload
 */
const ev = (name, payload) =>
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
export const STREAM_EVENT_NAMES = /** @type {const} */ ([
  "heartbeat",
  "record.changed",
  "pipeline-entry.moved",
  "decision.saved",
  "message.received",
  "message.sent",
  "thread.taken",
  "application.arrived",
  "application.taken",
  "connection.changed",
  "campaign-run.finished",
  "search-job.progress",
  "alert.raised"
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
/** One state per journey: J1 to J27. */
export const TWIN_STATES = Array.from({ length: 27 }, (_, i) => `J${i + 1}`);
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
export const crmUndoAllowed = (/** @type {string} */ recordedAt, /** @type {string} */ now) =>
  Date.parse(now) - Date.parse(recordedAt) <= CRM_UNDO_MINUTES * 60_000 && Date.parse(now) >= Date.parse(recordedAt);

// ---- Shared numbers: one definition each, one query each ----

/** Each figure shown in more than one place. Computed at read from its table; never stored as a count. */
export const SHARED_NUMBERS = /** @type {const} */ ({
  "stage-count": {
    from: "pipeline_entry",
    lane: "api-pipeline",
    definition:
      "Rows of pipeline_entry with stage S inside the scope (one need, one member, one team or all). The board, the funnel, Home and the Needs cards all count these rows."
  },
  "new-people": {
    from: "campaign_person, decision",
    lane: "api-campaigns",
    definition:
      "For a campaign with a need: rows of campaign_person of that campaign whose person has no decision row for that need. For a campaign with no need: the people taken into it by its last run."
  },
  "run-new-people": {
    from: "campaign_run",
    lane: "api-campaigns",
    definition:
      "campaign_run.newPeople of one run: the people that run found that were in no campaign_person row of the campaign before it. Written once by the run."
  },
  "last-contact": {
    from: "message, thread",
    lane: "api-people",
    definition:
      "The latest message.at over every thread of the person, either direction, any send mode. Never stored on person. No message: none."
  },
  "credits-left": {
    from: "connection",
    lane: "api-connections",
    definition:
      "connection.inmailCreditsLeft of the sending LinkedIn Recruiter connection, the count LinkedIn gave at its last sync. Moonshine never counts it down itself. Unknown: null."
  },
  "interviews-this-week": {
    from: "pipeline_entry, preference",
    lane: "api-pipeline",
    definition:
      "Rows of pipeline_entry of the member with interviewAt in the current week (Monday 00:00 to Sunday 24:00 in the person's time zone), shown against preference.weeklyTargets.interviews (default 5)."
  },
  "replies-waiting": {
    from: "thread, message",
    lane: "api-inbox",
    definition: "Threads owned by the member, status open, whose latest message has direction in."
  }
});

// ---- Escaping ----

/**
 * The escaping rule: every text from a record, a person, a vendor or the assistant is text, never markup.
 * React renders it as a text child. Code that builds HTML as a string (a PDF, a mail body, an SSE log line)
 * passes every such value through escapeHtml. dangerouslySetInnerHTML is never used on record text.
 */
export const escapeHtml = (/** @type {string} */ text) =>
  text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
