// Moonshine contracts: one zod schema per record of docs/DATA-MAP.md (49 rows, lines 20 to 68),
// plus the two technical records outside the signed map (search_job, message.send_mode).
// API field names are camelCase; the db lane maps them to snake_case columns (docs/CONTRACT.md "Names").
import { z } from "zod";
import {
  idSchema,
  isoTimeSchema,
  isoDateSchema,
  filledTextSchema,
  sampleSchema,
  clockSchema,
  jsonValueSchema,
  stageSchema,
  sendModeSchema,
  roleSchema,
  factorSchema,
  FACTORS,
  CRITERION_ORIGINS,
  NEED_STATUSES,
  CRITERION_PRIORITIES,
  MARKS,
  LEVELS,
  LEVEL_SETTERS,
  PAIR_PICKS,
  TEAM_DECISION_OUTCOMES,
  CAMPAIGN_STATES,
  SOURCE_KINDS,
  APPLICATION_SOURCES,
  SENIORITIES,
  CHANNELS,
  THREAD_STATUSES,
  DRAFT_STATUSES,
  TEMPLATE_CASES,
  LANGUAGES,
  SEQUENCE_STATUSES,
  ENROLMENT_STOPS,
  PROVIDERS,
  PRODUCTS,
  CONNECTION_STATES,
  TEST_EVENT_KINDS,
  CRM_KINDS,
  CHAT_AUTHORS,
  CHAT_STARTS,
  CHAT_RESULT_KINDS,
  CHART_TYPES,
  REVIEW_KINDS,
  REVIEW_SCOPES,
  NOTE_SUBJECTS,
  CONTACT_SCOPES,
  ALERT_KINDS,
  ONBOARDING_STATUSES,
  SEARCH_JOB_STATUSES
} from "./base.mjs";
import { screenIdSchema } from "./screens.mjs";

const nullableText = z.string().nullable();
/** A stored id that points at another record. */
const ref = idSchema;

export const teamSchema = z.object({
  id: idSchema,
  name: filledTextSchema,
  entityId: ref,
  partnerId: ref.nullable(),
  sample: sampleSchema
});
export const entitySchema = z.object({ id: idSchema, name: filledTextSchema, sample: sampleSchema });
export const membershipSchema = z.object({
  id: idSchema,
  memberId: ref,
  teamId: ref,
  role: roleSchema,
  effectiveFrom: isoDateSchema,
  sample: sampleSchema
});
/** No password and no secret: the Nexus identity is the login. */
export const memberSchema = z.object({
  id: idSchema,
  nexusIdentity: filledTextSchema,
  name: filledTextSchema,
  unit: nullableText,
  sample: sampleSchema
});
export const memberIndustrySchema = z.object({
  id: idSchema,
  memberId: ref,
  industry: filledTextSchema,
  focus: nullableText,
  sample: sampleSchema
});
/** `ownClient` drives the rule of contact. `earlierPlacements` is a count (sample until CRM). */
export const clientSchema = z.object({
  id: idSchema,
  name: filledTextSchema,
  unit: nullableText,
  decider: nullableText,
  earlierPlacements: z.number().int().nonnegative(),
  ownClient: z.boolean(),
  sample: sampleSchema
});

// ---- Needs, people, scoring ----

export const needSchema = z.object({
  id: idSchema,
  clientText: z.string(),
  clientId: ref.nullable(),
  unit: nullableText,
  ownerMemberId: ref,
  deadline: isoDateSchema.nullable(),
  status: z.enum(NEED_STATUSES),
  decider: nullableText,
  createdAt: isoTimeSchema,
  sample: sampleSchema
});
export const criterionSchema = z.object({
  id: idSchema,
  needId: ref,
  text: filledTextSchema,
  priority: z.enum(CRITERION_PRIORITIES),
  factor: factorSchema.nullable(),
  origin: z.enum(CRITERION_ORIGINS),
  quote: nullableText,
  confirmedByClient: z.boolean(),
  sample: sampleSchema
});
const personLanguageSchema = z.object({ name: filledTextSchema, level: nullableText });
const personExperienceSchema = z.object({
  title: z.string(),
  company: z.string(),
  location: nullableText,
  startDate: nullableText,
  endDate: nullableText,
  description: nullableText
});
/**
 * Invariant 2: last contact is derived from `message`, never stored here. The schema has no such key
 * and `.strict()` refuses one.
 */
export const personSchema = z
  .object({
    id: idSchema,
    firstName: z.string(),
    lastName: z.string(),
    headline: nullableText,
    location: z.object({ city: nullableText, country: nullableText }).nullable(),
    profileUrl: nullableText,
    languages: z.array(personLanguageSchema),
    experiences: z.array(personExperienceSchema),
    education: z.array(z.string()),
    notice: nullableText,
    fetchedAt: isoTimeSchema,
    sample: sampleSchema
  })
  .strict();
export const sourceSchema = z.object({
  id: idSchema,
  personId: ref,
  threadId: ref.nullable(),
  kind: z.enum(SOURCE_KINDS),
  detail: nullableText,
  at: isoTimeSchema,
  sample: sampleSchema
});
/** A mark: met, likely and not met quote a profile line; not stated has none. */
export const markSchema = z.union([
  z.object({ criterionId: ref, status: z.enum(["met", "likely", "not met"]), profileLine: filledTextSchema }).strict(),
  z.object({ criterionId: ref, status: z.literal("not stated"), profileLine: z.null() }).strict()
]);
export const traitSchema = z.object({ trait: filledTextSchema, basisLine: filledTextSchema }).strict();
/** A factor mark: 0 to 4 with its basis line, or null with none. */
export const factorMarkSchema = z.union([
  z.object({ factor: factorSchema, mark: z.number().int().min(0).max(4), basisLine: filledTextSchema }).strict(),
  z.object({ factor: factorSchema, mark: z.null(), basisLine: z.null() }).strict()
]);
/** Exactly 8 factor marks, one per factor, in the order of FACTORS. */
export const factorMarksSchema = z
  .array(factorMarkSchema)
  .length(FACTORS.length)
  .refine(fm => fm.every((m, i) => m.factor === FACTORS[i]), {
    message: "one factor mark per factor, in the order of FACTORS"
  });
/** Invariant 3: the evidence. No score key here; a new calibration never touches this row. */
export const evaluationSchema = z
  .object({
    id: idSchema,
    needId: ref,
    personId: ref,
    marks: z.array(markSchema),
    traits: z.array(traitSchema),
    factorMarks: factorMarksSchema,
    reasonLine: z.string(),
    computedAt: isoTimeSchema,
    sample: sampleSchema
  })
  .strict();
export const scoreSchema = z.object({
  id: idSchema,
  needId: ref,
  personId: ref,
  value: z.number().min(0).max(100),
  factors: z.array(z.object({ factor: factorSchema, weight: z.number() })),
  calibratedAt: isoTimeSchema.nullable(),
  computedAt: isoTimeSchema,
  sample: sampleSchema
});
const decisionBase = {
  id: idSchema,
  needId: ref,
  personId: ref,
  memberId: ref,
  at: isoTimeSchema,
  sample: sampleSchema
};
/** Invariant: a Skip carries a reason. A Keep may carry one. */
export const decisionSchema = z.discriminatedUnion("kind", [
  z.object({ ...decisionBase, kind: z.literal("keep"), reason: filledTextSchema.nullable() }),
  z.object({ ...decisionBase, kind: z.literal("skip"), reason: filledTextSchema })
]);
export const pairAnswerSchema = z
  .object({
    id: idSchema,
    needId: ref,
    personAId: ref,
    personBId: ref,
    pick: z.enum(PAIR_PICKS),
    memberId: ref,
    at: isoTimeSchema,
    sample: sampleSchema
  })
  .refine(a => a.personAId !== a.personBId, { message: "a pair needs two different people", path: ["personBId"] });
export const factorLevelSchema = z.object({
  id: idSchema,
  needId: ref,
  factor: factorSchema,
  importance: z.enum(LEVELS),
  weight: z.number().nonnegative(),
  setBy: z.enum(LEVEL_SETTERS),
  sample: sampleSchema
});

// ---- Campaigns ----

/** `needId` null: a campaign with no need runs and fills the pool (signed choice 9). */
export const campaignSchema = z.object({
  id: idSchema,
  needId: ref.nullable(),
  teamId: ref,
  schedule: filledTextSchema,
  state: z.enum(CAMPAIGN_STATES),
  poolFirst: z.boolean(),
  createdAt: isoTimeSchema,
  sample: sampleSchema
});
export const campaignMemberSchema = z.object({
  id: idSchema,
  campaignId: ref,
  memberId: ref,
  isOwner: z.boolean(),
  sample: sampleSchema
});
export const campaignPersonSchema = z.object({
  id: idSchema,
  campaignId: ref,
  personId: ref,
  sourceKind: z.enum(SOURCE_KINDS),
  at: isoTimeSchema,
  sample: sampleSchema
});
/** Run counts as written by the run; a failed run keeps its reason. New people never exceed people found. */
export const campaignRunSchema = z
  .object({
    id: idSchema,
    campaignId: ref,
    at: isoTimeSchema,
    peopleFound: z.number().int().nonnegative(),
    newPeople: z.number().int().nonnegative(),
    asked: nullableText,
    missed: nullableText,
    failureReason: nullableText,
    sample: sampleSchema
  })
  .refine(r => r.newPeople <= r.peopleFound, { message: "new people cannot exceed people found", path: ["newPeople"] });

// ---- Pipeline, applications, rules ----

/** Invariant 1: the stage of a person for a need lives only here; every count derives from these rows. */
export const pipelineEntrySchema = z.object({
  id: idSchema,
  personId: ref,
  needId: ref,
  memberId: ref,
  stage: stageSchema,
  stageDates: z.partialRecord(stageSchema, isoTimeSchema),
  interviewAt: isoTimeSchema.nullable(),
  notes: nullableText,
  sample: sampleSchema
});
const takenSchema = z.object({ by: ref, at: isoTimeSchema });
/** Taken: who and when together, or nobody. */
export const applicationSchema = z.object({
  id: idSchema,
  personId: ref,
  unit: nullableText,
  yearsExperience: z.number().nonnegative().nullable(),
  seniority: z.enum(SENIORITIES),
  source: z.enum(APPLICATION_SOURCES),
  arrivedAt: isoTimeSchema,
  taken: takenSchema.nullable(),
  sample: z.literal(true)
});
/** Brought back: who, when and why together, or not brought back. */
export const ruledOutSchema = z.object({
  id: idSchema,
  needId: ref,
  personId: ref,
  rule: filledTextSchema,
  reason: filledTextSchema,
  at: isoTimeSchema,
  broughtBack: z.object({ by: ref, at: isoTimeSchema, why: filledTextSchema }).nullable(),
  sample: sampleSchema
});

// ---- Conversations ----

export const threadSchema = z.object({
  id: idSchema,
  connectionId: ref,
  personId: ref,
  channel: z.enum(CHANNELS),
  sourceKind: z.enum(SOURCE_KINDS).nullable(),
  ownerMemberId: ref.nullable(),
  status: z.enum(THREAD_STATUSES),
  sample: sampleSchema
});
const messageBase = {
  id: idSchema,
  connectionId: ref,
  threadId: ref,
  text: z.string(),
  at: isoTimeSchema,
  sample: sampleSchema
};
/**
 * Invariant 5: an outgoing message in dry run has send mode 'dry run' and no Unipile id.
 * An incoming message comes from Unipile and has an id and no send mode.
 */
export const messageSchema = z.union([
  z
    .object({ ...messageBase, direction: z.literal("in"), sendMode: z.null(), providerMessageId: filledTextSchema })
    .strict(),
  z
    .object({
      ...messageBase,
      direction: z.literal("out"),
      sendMode: z.literal("dry run"),
      providerMessageId: z.null()
    })
    .strict(),
  z
    .object({
      ...messageBase,
      direction: z.literal("out"),
      sendMode: z.literal("live"),
      providerMessageId: filledTextSchema
    })
    .strict()
]);
/** Invariant 7: conversation-message is the old name of message, one table, one schema. */
export const conversationMessageSchema = messageSchema;
export const messageDraftSchema = z.object({
  id: idSchema,
  personId: ref,
  needId: ref.nullable(),
  step: z.number().int().positive(),
  channel: z.enum(CHANNELS),
  text: z.string(),
  status: z.enum(DRAFT_STATUSES),
  templateId: ref.nullable(),
  sample: sampleSchema
});
export const templateSchema = z.object({
  id: idSchema,
  case: z.enum(TEMPLATE_CASES),
  language: z.enum(LANGUAGES),
  ownerUnit: nullableText,
  text: z.string(),
  sample: sampleSchema
});
/** Default wait 7 days, changeable per sequence (signed choice 8). */
export const sequenceSchema = z.object({
  id: idSchema,
  needId: ref,
  status: z.enum(SEQUENCE_STATUSES),
  ownerMemberId: ref,
  defaultDelayDays: z.number().int().nonnegative(),
  sample: sampleSchema
});
/** A draft step may have no text yet; publishing refuses it (action publish-sequence). */
export const sequenceStepSchema = z.object({
  id: idSchema,
  sequenceId: ref,
  number: z.number().int().positive(),
  channel: z.enum(CHANNELS),
  daysAfterPrevious: z.number().int().nonnegative(),
  text: z.string(),
  stopRule: nullableText,
  sample: sampleSchema
});
export const sequenceEnrolmentSchema = z.object({
  id: idSchema,
  personId: ref,
  sequenceId: ref,
  currentStep: z.number().int().positive(),
  nextDueAt: isoTimeSchema.nullable(),
  stopped: z.enum(ENROLMENT_STOPS).nullable(),
  sample: sampleSchema
});

// ---- Connected accounts ----

/** Invariant 8: no password, cookie or mailbox secret. Unipile holds the session. `.strict()` refuses extra keys. */
/** messagingAccountId: the id of the account the messaging service gave. A connection document stored before carries it
    as unipileAccountId: readStoredConnection moves that name to messagingAccountId (the new name wins when both are there),
    then parses; nothing writes the old name. */
export const accountIdOfOldName = (/** @type {unknown} */ v) => {
  if (!v || typeof v !== "object" || Array.isArray(v) || !("unipileAccountId" in v)) return v;
  const { unipileAccountId, ...rest } = v;
  return Object.hasOwn(rest, "messagingAccountId") ? rest : { ...rest, messagingAccountId: unipileAccountId };
};
export const connectionSchema = z
  .object({
    id: idSchema,
    memberId: ref,
    provider: z.enum(PROVIDERS),
    product: z.enum(PRODUCTS),
    messagingAccountId: nullableText,
    state: z.enum(CONNECTION_STATES),
    lastSyncAt: isoTimeSchema.nullable(),
    lastTestAt: isoTimeSchema.nullable(),
    recruiterContract: nullableText,
    inmailCreditsLeft: z.number().int().nonnegative().nullable(),
    sample: sampleSchema
  })
  .strict();
/** A stored connection document, old field name included, read as the contract's connection. */
export const readStoredConnection = (/** @type {unknown} */ doc) => connectionSchema.parse(accountIdOfOldName(doc));
/** What one test read: own profile, one Recruiter search, the 5 newest mails. */
export const connectionTestDetailSchema = z.object({
  reads: z.array(z.object({ what: filledTextSchema, ok: z.boolean(), note: nullableText })).min(1)
});
const connectionEventBase = {
  id: idSchema,
  connectionId: ref,
  reason: nullableText,
  at: isoTimeSchema,
  sample: sampleSchema
};
/** Invariant 6: a test is a connection_event of kind test with a detail; other kinds have none. */
export const connectionEventSchema = z.discriminatedUnion("kind", [
  z.object({ ...connectionEventBase, kind: z.literal("connected"), detail: z.null() }),
  z.object({ ...connectionEventBase, kind: z.literal("stopped"), detail: z.null() }),
  z.object({ ...connectionEventBase, kind: z.literal("test passed"), detail: connectionTestDetailSchema }),
  z.object({ ...connectionEventBase, kind: z.literal("test failed"), detail: connectionTestDetailSchema })
]);
/** connection-test: the rows of connection_event of kind test (a view, no table). */
export const connectionTestSchema = z.object({
  ...connectionEventBase,
  kind: z.enum(TEST_EVENT_KINDS),
  detail: connectionTestDetailSchema
});
/** Invariant 9: CRM rows are sample until the connector exists. CRM wins. */
export const crmRecordSchema = z.object({
  id: idSchema,
  kind: z.enum(CRM_KINDS),
  name: filledTextSchema,
  unit: nullableText,
  benchEnd: isoDateSchema.nullable(),
  lastInterview: isoDateSchema.nullable(),
  interviewNotes: nullableText,
  recordedAt: isoTimeSchema.nullable(),
  sample: z.literal(true)
});

// ---- Chat with Moonshine ----

export const chatConversationSchema = z.object({
  id: idSchema,
  ownerMemberId: ref,
  title: z.string(),
  pinned: z.boolean(),
  needId: ref.nullable(),
  personId: ref.nullable(),
  startedIn: z.enum(CHAT_STARTS),
  deleted: z.boolean(),
  createdAt: isoTimeSchema,
  sample: sampleSchema
});
export const chatMessageSchema = z.object({
  id: idSchema,
  conversationId: ref,
  author: z.enum(CHAT_AUTHORS),
  text: z.string(),
  steps: z.array(z.object({ label: filledTextSchema, at: isoTimeSchema.nullable() })),
  documentsRead: z.array(ref),
  results: z.array(z.object({ kind: z.enum(CHAT_RESULT_KINDS), ref: ref })),
  at: isoTimeSchema,
  sample: sampleSchema
});
const shareBase = {
  id: idSchema,
  conversationId: ref,
  sharedBy: ref,
  at: isoTimeSchema,
  readOnly: z.literal(true),
  sample: sampleSchema
};
/** Shared with one colleague or one team, read only. */
export const chatShareSchema = z.union([
  z.object({ ...shareBase, withMemberId: ref, withTeamId: z.null() }),
  z.object({ ...shareBase, withMemberId: z.null(), withTeamId: ref })
]);
/** Invariant: a screen change carries the value before and after (both keys required; null is a value). */
export const screenChangeSchema = z.object({
  id: idSchema,
  screen: screenIdSchema,
  what: filledTextSchema,
  before: jsonValueSchema,
  after: jsonValueSchema,
  undone: z.boolean(),
  kept: z.boolean(),
  askedBy: ref,
  conversationId: ref.nullable(),
  at: isoTimeSchema,
  sample: sampleSchema
});

// ---- Dashboard and reviews ----

export const dashboardTileSchema = z.object({
  id: idSchema,
  owner: z.discriminatedUnion("kind", [
    z.object({ kind: z.literal("member"), memberId: ref }),
    z.object({ kind: z.literal("team"), teamId: ref })
  ]),
  measure: filledTextSchema,
  split: nullableText,
  chart: z.enum(CHART_TYPES),
  position: z.number().int().nonnegative(),
  sample: sampleSchema
});
export const reviewSessionSchema = z.object({
  id: idSchema,
  kind: z.enum(REVIEW_KINDS),
  scope: z.enum(REVIEW_SCOPES),
  ledBy: ref,
  startedAt: isoTimeSchema,
  endedAt: isoTimeSchema.nullable(),
  peopleCovered: z.number().int().nonnegative(),
  sample: sampleSchema
});
/** Invariant 4: the team decision is its own row; the member's decision stays beside it. */
export const teamDecisionSchema = z.object({
  id: idSchema,
  needId: ref,
  personId: ref,
  outcome: z.enum(TEAM_DECISION_OUTCOMES),
  decidedBy: ref,
  reviewSessionId: ref,
  at: isoTimeSchema,
  sample: sampleSchema
});

// ---- Notes, rules, preferences, alerts ----

export const noteSchema = z.object({
  id: idSchema,
  subject: z.object({ kind: z.enum(NOTE_SUBJECTS), id: ref }),
  authorId: ref,
  text: filledTextSchema,
  mentions: z.array(ref),
  at: isoTimeSchema,
  sample: sampleSchema
});
/** Who must never be contacted: a person or a whole client. Team scope names its team. */
export const ruleOfContactSchema = z
  .object({
    id: idSchema,
    target: z.discriminatedUnion("kind", [
      z.object({ kind: z.literal("person"), personId: ref }),
      z.object({ kind: z.literal("client"), clientId: ref })
    ]),
    reason: filledTextSchema,
    scope: z.enum(CONTACT_SCOPES),
    teamId: ref.nullable(),
    setBy: ref,
    at: isoTimeSchema,
    sample: sampleSchema
  })
  .refine(r => (r.scope === "team") === (r.teamId !== null), {
    message: "a team rule names its team; a firm rule names none",
    path: ["teamId"]
  });
const hoursSchema = z.object({ from: clockSchema, to: clockSchema });
export const preferenceSchema = z.object({
  id: idSchema,
  memberId: ref,
  signature: z.string(),
  language: z.enum(LANGUAGES),
  sendingHours: hoursSchema,
  weeklyTargets: z.object({ interviews: z.number().int().nonnegative() }),
  alerts: z.partialRecord(z.enum(ALERT_KINDS), z.boolean()),
  quietHours: hoursSchema.nullable(),
  sample: sampleSchema
});
export const alertSchema = z.object({
  id: idSchema,
  memberId: ref,
  kind: z.enum(ALERT_KINDS),
  target: z.object({ record: filledTextSchema, id: ref }),
  read: z.boolean(),
  at: isoTimeSchema,
  sample: sampleSchema
});

// ---- Lists, documents, merges, onboarding ----

/** ListState: filters, sort, group, fields, selection (People, pool and Inbox). */
export const listStateSchema = z.object({
  filters: z.array(
    z.object({
      field: filledTextSchema,
      op: z.enum(["is", "is not", "contains", "at least", "at most", "in"]),
      value: jsonValueSchema
    })
  ),
  sort: z.array(z.object({ field: filledTextSchema, dir: z.enum(["asc", "desc"]) })),
  group: nullableText,
  fields: z.array(filledTextSchema),
  selection: z.array(ref)
});
export const savedViewSchema = z.object({
  id: idSchema,
  ownerMemberId: ref,
  name: filledTextSchema,
  list: listStateSchema,
  sample: sampleSchema
});
/** The index row; the bytes live in the Nexus workspace at `workspacePath`. */
export const documentSchema = z.object({
  id: idSchema,
  name: filledTextSchema,
  ownerMemberId: ref,
  needId: ref.nullable(),
  workspacePath: filledTextSchema,
  sample: sampleSchema
});
export const personMergeSchema = z
  .object({
    id: idSchema,
    winnerPersonId: ref,
    mergedPersonId: ref,
    factsKept: z.array(z.string()),
    by: ref,
    at: isoTimeSchema,
    undone: z.boolean(),
    sample: sampleSchema
  })
  .refine(m => m.winnerPersonId !== m.mergedPersonId, {
    message: "a merge needs two different people",
    path: ["mergedPersonId"]
  });
export const onboardingStepSchema = z.object({
  id: idSchema,
  memberId: ref,
  step: z.number().int().min(1).max(3),
  status: z.enum(ONBOARDING_STATUSES),
  sample: sampleSchema
});

// ---- Outside the signed data map (data_model_notes) ----

/** OUTSIDE THE SIGNED DATA MAP: one background search, so a restart resumes it. */
export const searchJobSchema = z
  .object({
    id: idSchema,
    needId: ref,
    startedBy: ref,
    status: z.enum(SEARCH_JOB_STATUSES),
    profilesDone: z.number().int().nonnegative(),
    failureReason: nullableText,
    startedAt: isoTimeSchema,
    sample: sampleSchema
  })
  .refine(j => (j.status === "failed") === (j.failureReason !== null), {
    message: "a failed job carries its reason, and only a failed one",
    path: ["failureReason"]
  });

// ---- Read shapes shared by several screens ----

/** The People row: facts, rank, reason line, marks, source, decision, last contact (derived), ruled-out reason. */
export const personOfNeedRowSchema = z.object({
  person: personSchema,
  needId: ref,
  rank: z.number().int().positive(),
  reasonLine: z.string(),
  score: z.number().min(0).max(100).nullable(),
  marks: z.array(markSchema),
  sources: z.array(z.enum(SOURCE_KINDS)),
  decision: z.enum(["keep", "skip"]).nullable(),
  stage: stageSchema.nullable(),
  lastContactAt: isoTimeSchema.nullable(),
  ruledOutReason: nullableText,
  sample: sampleSchema
});

/** The 49 records of docs/DATA-MAP.md, by their map name. Order = the map's order. */
export const RECORD_SCHEMAS = {
  "team": teamSchema,
  "entity": entitySchema,
  "membership": membershipSchema,
  "member": memberSchema,
  "member-industry": memberIndustrySchema,
  "client": clientSchema,
  "need": needSchema,
  "criterion": criterionSchema,
  "person": personSchema,
  "source": sourceSchema,
  "evaluation": evaluationSchema,
  "score": scoreSchema,
  "decision": decisionSchema,
  "pair-answer": pairAnswerSchema,
  "factor-level": factorLevelSchema,
  "campaign": campaignSchema,
  "campaign-member": campaignMemberSchema,
  "campaign-person": campaignPersonSchema,
  "campaign-run": campaignRunSchema,
  "pipeline-entry": pipelineEntrySchema,
  "application": applicationSchema,
  "ruled-out": ruledOutSchema,
  "thread": threadSchema,
  "message": messageSchema,
  "conversation-message": conversationMessageSchema,
  "message-draft": messageDraftSchema,
  "template": templateSchema,
  "sequence": sequenceSchema,
  "sequence-step": sequenceStepSchema,
  "sequence-enrolment": sequenceEnrolmentSchema,
  "connection": connectionSchema,
  "connection-event": connectionEventSchema,
  "connection-test": connectionTestSchema,
  "crm-record": crmRecordSchema,
  "chat-conversation": chatConversationSchema,
  "chat-message": chatMessageSchema,
  "chat-share": chatShareSchema,
  "screen-change": screenChangeSchema,
  "dashboard-tile": dashboardTileSchema,
  "review-session": reviewSessionSchema,
  "team-decision": teamDecisionSchema,
  "note": noteSchema,
  "rule-of-contact": ruleOfContactSchema,
  "preference": preferenceSchema,
  "alert": alertSchema,
  "saved-view": savedViewSchema,
  "document": documentSchema,
  "person-merge": personMergeSchema,
  "onboarding-step": onboardingStepSchema
};
/** The technical records outside the signed data map. */
export const TECHNICAL_SCHEMAS = { "search-job": searchJobSchema };
