// Moonshine screen payloads of the api lane `api-people`: the People list of one need (people, people-board,
// people-split, people-views), the peek, and the candidate record (candidate, candidate-experience,
// candidate-activity, candidate-notes). Owned by api-people; built from the shared schemas only.
// After an edit: node src/contracts/scripts/gen.mjs --file screens/api-people.mjs
import { z } from "zod";
import {
  idSchema,
  isoTimeSchema,
  isoDateSchema,
  stageSchema,
  factorSchema,
  SOURCE_KINDS,
  CRM_KINDS,
  CRITERION_PRIORITIES,
  CRITERION_ORIGINS,
  NEED_STATUSES,
  NOTE_SUBJECTS,
  STAGES,
  MARKS
} from "../base.mjs";
import {
  personSchema,
  markSchema,
  traitSchema,
  factorMarkSchema,
  personOfNeedRowSchema,
  listStateSchema
} from "../records.mjs";
import { screenReadSchema } from "../envelopes.mjs";

const nullableText = z.string().nullable();

/** The status of a person on the list of a need: no decision yet, kept, skipped. */
export const PEOPLE_STATUSES = /** @type {const} */ (["To review", "Kept", "Skipped"]);
/** What the board groups by. */
export const BOARD_GROUPS = /** @type {const} */ (["status", "stage"]);
/** The tabs of the People list. */
export const PEOPLE_TABS = /** @type {const} */ (["all", "to review", "kept", "skipped", "ruled out"]);
/** Brought back: the words a row shows (J16.3). */
export const BROUGHT_BACK_WORDS = "Brought back by you";
export const PEOPLE_TIME_ZONE = "Europe/Brussels";

const memberRefSchema = z.object({ id: idSchema, name: z.string() }).strict();

/** The head of the need the list belongs to. `title` = first line of the client's text. */
export const peopleNeedSchema = z
  .object({
    id: idSchema,
    title: nullableText,
    clientName: nullableText,
    unit: nullableText,
    status: z.enum(NEED_STATUSES),
    deadline: isoDateSchema.nullable(),
    owner: memberRefSchema,
    sample: z.boolean(),
    criteria: z.array(
      z
        .object({
          id: idSchema,
          text: z.string(),
          priority: z.enum(CRITERION_PRIORITIES),
          factor: factorSchema.nullable(),
          origin: z.enum(CRITERION_ORIGINS)
        })
        .strict()
    )
  })
  .strict();

const ruleOutSchema = z
  .object({
    id: idSchema,
    rule: z.string(),
    ruleText: z.string(),
    reason: z.string(),
    at: isoTimeSchema,
    broughtBack: z
      .object({ by: memberRefSchema, at: isoTimeSchema, why: z.string(), byYou: z.boolean() })
      .strict()
      .nullable()
  })
  .strict();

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

/** One person of the need: the shared row plus who decided, the rule out, the CRM record and the order counts. */
export const peopleRowSchema = personOfNeedRowSchema.extend({
  /** The display name of the colleague who made the last contact (the owner of the thread of the latest message,
      as the pool reads it); null: never contacted. Optional so an older payload without it still parses. */
  lastContactBy: nullableText.optional(),
  status: z.enum(PEOPLE_STATUSES),
  decisionReason: nullableText,
  decisionBy: memberRefSchema.nullable(),
  decisionAt: isoTimeSchema.nullable(),
  ruledOut: ruleOutSchema.nullable(),
  crm: crmFactsSchema.nullable(),
  mustHavesMet: z.number().int().nonnegative(),
  likely: z.number().int().nonnegative(),
  notStated: z.number().int().nonnegative(),
  thin: z.boolean(),
  traits: z.array(traitSchema),
  factorMarks: z.array(factorMarkSchema)
});

/** A CRM person of the need's unit that no person on the list holds: shown with its source mark "CRM". */
export const peopleCrmRowSchema = z
  .object({
    crmId: idSchema,
    personId: idSchema.nullable(),
    name: z.string(),
    kind: z.enum(CRM_KINDS),
    unit: nullableText,
    benchEnd: isoDateSchema.nullable(),
    lastInterview: isoDateSchema.nullable(),
    sources: z.array(z.literal("CRM")),
    sample: z.literal(true)
  })
  .strict();

export const savedViewRowSchema = z
  .object({ id: idSchema, name: z.string(), list: listStateSchema, sample: z.boolean() })
  .strict();

const countsSchema = z
  .object({
    all: z.number().int().nonnegative(),
    toReview: z.number().int().nonnegative(),
    kept: z.number().int().nonnegative(),
    skipped: z.number().int().nonnegative(),
    ruledOut: z.number().int().nonnegative(),
    crm: z.number().int().nonnegative()
  })
  .strict();

const needChoiceSchema = z
  .object({ id: idSchema, title: nullableText, clientName: nullableText, status: z.enum(NEED_STATUSES) })
  .strict();

/** The list of one need. `need` null: the caller has no need yet (rows empty). */
const listSchema = z
  .object({
    need: peopleNeedSchema.nullable(),
    needs: z.array(needChoiceSchema),
    rows: z.array(peopleRowSchema),
    ruledOut: z.array(peopleRowSchema),
    crm: z.array(peopleCrmRowSchema),
    counts: countsSchema,
    views: z.array(savedViewRowSchema),
    timeZone: z.literal(PEOPLE_TIME_ZONE)
  })
  .strict();

export const peopleReadSchema = screenReadSchema(listSchema);

const boardColumnSchema = z
  .object({ key: z.string(), title: z.string(), count: z.number().int().nonnegative(), rows: z.array(peopleRowSchema) })
  .strict();
export const peopleBoardReadSchema = screenReadSchema(
  z
    .object({
      need: peopleNeedSchema.nullable(),
      group: z.enum(BOARD_GROUPS),
      columns: z.array(boardColumnSchema),
      counts: countsSchema,
      views: z.array(savedViewRowSchema)
    })
    .strict()
);

/** The fields the Fields box offers: the fixed columns, then one per criterion. */
const fieldSchema = z
  .object({
    key: z.string(),
    label: z.string(),
    kind: z.enum(["fact", "criterion"]),
    priority: z.enum(CRITERION_PRIORITIES).nullable()
  })
  .strict();
export const peopleViewsReadSchema = screenReadSchema(
  z
    .object({
      need: peopleNeedSchema.nullable(),
      views: z.array(savedViewRowSchema),
      fields: z.array(fieldSchema),
      sortFields: z.array(z.string()),
      groupFields: z.array(z.string()),
      statuses: z.array(z.enum(PEOPLE_STATUSES)),
      stages: z.array(stageSchema),
      defaultList: listStateSchema
    })
    .strict()
);

// ---- The candidate record ----

const markLineSchema = z
  .object({
    criterionId: idSchema,
    text: z.string(),
    priority: z.enum(CRITERION_PRIORITIES),
    status: z.enum(MARKS),
    profileLine: nullableText
  })
  .strict();
const sourceLineSchema = z.object({ kind: z.enum(SOURCE_KINDS), detail: nullableText, at: isoTimeSchema }).strict();
const atAgencySchema = z
  .object({
    needId: idSchema,
    title: nullableText,
    clientName: nullableText,
    stage: stageSchema.nullable(),
    decision: z.enum(["keep", "skip"]).nullable()
  })
  .strict();
const positionSchema = z
  .object({
    index: z.number().int().nonnegative(),
    total: z.number().int().nonnegative(),
    prevId: idSchema.nullable(),
    nextId: idSchema.nullable()
  })
  .strict();

/** The header and right column every tab of the record shows. */
const recordSchema = z
  .object({
    person: personSchema,
    need: peopleNeedSchema.nullable(),
    row: peopleRowSchema.nullable(),
    marks: z.array(markLineSchema),
    sources: z.array(sourceLineSchema),
    stageDates: z.partialRecord(stageSchema, isoTimeSchema),
    interviewAt: isoTimeSchema.nullable(),
    atAgency: z.array(atAgencySchema),
    position: positionSchema.nullable(),
    timeZone: z.literal(PEOPLE_TIME_ZONE)
  })
  .strict();

export const candidateReadSchema = screenReadSchema(recordSchema);

const experienceLineSchema = z
  .object({
    title: z.string(),
    company: z.string(),
    location: nullableText,
    startDate: nullableText,
    endDate: nullableText,
    description: nullableText,
    current: z.boolean(),
    years: z.number().nonnegative().nullable(),
    quotedBy: z.array(idSchema)
  })
  .strict();
export const candidateExperienceReadSchema = screenReadSchema(
  recordSchema
    .extend({
      experiences: z.array(experienceLineSchema),
      totalYears: z.number().nonnegative().nullable(),
      education: z.array(z.string()),
      languages: personSchema.shape.languages,
      notice: nullableText
    })
    .strict()
);

const ACTIVITY_KINDS = /** @type {const} */ ([
  "found",
  "decision",
  "stage",
  "ruled out",
  "brought back",
  "note",
  "message"
]);
const activityItemSchema = z
  .object({
    at: isoTimeSchema,
    day: isoDateSchema,
    time: z.string(),
    kind: z.enum(ACTIVITY_KINDS),
    by: memberRefSchema.nullable(),
    text: z.string()
  })
  .strict();
export const candidateActivityReadSchema = screenReadSchema(
  recordSchema
    .extend({
      items: z.array(activityItemSchema),
      days: z.array(z.object({ day: isoDateSchema, items: z.array(activityItemSchema) }).strict())
    })
    .strict()
);

export const noteRowSchema = z
  .object({
    id: idSchema,
    subject: z.object({ kind: z.enum(NOTE_SUBJECTS), id: idSchema }).strict(),
    author: memberRefSchema,
    text: z.string(),
    mentions: z.array(memberRefSchema),
    at: isoTimeSchema,
    sample: z.boolean()
  })
  .strict();
export const candidateNotesReadSchema = screenReadSchema(
  recordSchema
    .extend({
      notes: z.array(noteRowSchema),
      mentionable: z.array(memberRefSchema),
      emptyLine: z.string()
    })
    .strict()
);

/** The peek: the record's header, decision and marks, beside the list that stays in place. */
export const peekReadSchema = screenReadSchema(
  recordSchema
    .extend({
      decision: z
        .object({
          kind: z.enum(["keep", "skip"]),
          label: z.enum(["Kept", "Skipped"]),
          reason: nullableText,
          by: memberRefSchema,
          at: isoTimeSchema
        })
        .strict()
        .nullable(),
      latestNote: noteRowSchema.nullable()
    })
    .strict()
);

/** The split: the list on one side, the selected person's record on the other. */
export const peopleSplitReadSchema = screenReadSchema(
  listSchema
    .extend({
      selectedId: idSchema.nullable(),
      record: recordSchema.nullable()
    })
    .strict()
);

/** The stages of a pipeline, in board order (re-exported for the board columns). */
export const PEOPLE_STAGES = STAGES;
