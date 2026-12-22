// Moonshine contracts: the shared building blocks and the closed word lists.
// Node runs these .ts files as they are, with no build step; the derived types are in types.ts.
import { z } from "zod";

/** A record id: any non-empty string (seeds use readable ids such as "member-lena"). */
export const idSchema = z.string().min(1);
/** A moment: ISO 8601 in UTC with the trailing Z ("2026-12-03T08:12:00Z"). Shown in the person's time zone. */
export const isoTimeSchema = z.string().datetime();
/** A calendar day: ISO 8601 "YYYY-MM-DD". */
export const isoDateSchema = z.string().date();
/** A text a person must fill: trimmed, at least one character. */
export const filledTextSchema = z.string().trim().min(1);
/** Every row carries the sample flag; a sample row shows the chip "sample". */
export const sampleSchema = z.boolean();
/** A clock time "HH:MM" (24 h), used for sending hours and quiet hours. */
export const clockSchema = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);

/** A JSON value. Required key: `undefined` is refused, `null` is a value. */
export const jsonValueSchema: z.ZodType<JsonValue> = z.lazy(() =>
  z.union([
    z.string(),
    z.number(),
    z.boolean(),
    z.null(),
    z.array(jsonValueSchema),
    z.record(z.string(), jsonValueSchema)
  ])
);
export type JsonValue = string | number | boolean | null | JsonValue[] | { [key: string]: JsonValue };

// ---- Closed word lists (one form each; docs/CONTRACT.md "Words") ----

/** Moonshine's seven pipeline stages, in board order (signed choice 12). */
export const STAGES = ["Sourced", "Contacted", "Replied", "Interview", "In the CRM", "Presented", "Accepted"] as const;
export const stageSchema = z.enum(STAGES);

export const NEED_STATUSES = ["open", "paused", "won", "lost"] as const;
export const CRITERION_PRIORITIES = ["must-have", "nice-to-have"] as const;
/**
 * The status of one criterion for one person (the mark), in this order (docs/ai-tasks/task-shapes.md).
 * met: the profile states it (line required) · likely: not stated outright, one line makes it probable
 * (line required) · not met: the profile states the contrary (line required) · not stated: nothing on it (line null).
 */
export const MARKS = ["met", "likely", "not met", "not stated"] as const;
/** The 8 factors, in this order. */
export const FACTORS = [
  "experience",
  "studies",
  "languages",
  "location",
  "certifications",
  "sector",
  "seniority",
  "availability"
] as const;
export const factorSchema = z.enum(FACTORS);
/** stated: the client's text says it · assumed: the task proposes it · added: a member typed it (never a task). */
export const CRITERION_ORIGINS = ["stated", "assumed", "added"] as const;
/** The four levels of a factor. */
export const LEVELS = ["Critical", "Important", "Minor", "Ignored"] as const;
export const LEVEL_SETTERS = ["model", "member"] as const;
export const PAIR_PICKS = ["a", "b", "unsure"] as const;
export const DECISION_KINDS = ["keep", "skip"] as const;
export const TEAM_DECISION_OUTCOMES = ["keep", "skip", "ask a third place"] as const;
export const CAMPAIGN_STATES = ["running", "paused"] as const;
/** Where a person or a thread came from. One person can carry several. */
export const SOURCE_KINDS = [
  "campaign search",
  "proactive email",
  "website form",
  "LinkedIn inbound",
  "LinkedIn job post",
  "CRM",
  "reply"
] as const;
export const APPLICATION_SOURCES = ["website form", "LinkedIn job post"] as const;
/** Senior from 10 years of experience, Medior from 5, else Junior (signed choice 6). */
export const SENIORITIES = ["Senior", "Medior", "Junior"] as const;
export const CHANNELS = ["LinkedIn", "InMail", "email"] as const;
export const THREAD_STATUSES = ["open", "waiting", "closed", "refused"] as const;
/** The send mode of an outgoing message. Every send is a dry run unless the installation turns live sends on. */
export const SEND_MODES = ["dry run", "live"] as const;
export const sendModeSchema = z.enum(SEND_MODES);
export const DRAFT_STATUSES = ["draft", "approved", "sent"] as const;
export const TEMPLATE_CASES = ["specific mission", "young graduate", "open to work", "general"] as const;
export const LANGUAGES = ["nl", "en", "fr"] as const;
export const SEQUENCE_STATUSES = ["draft", "published", "paused"] as const;
export const ENROLMENT_STOPS = ["replied", "refused", "done"] as const;
export const PROVIDERS = ["linkedin", "microsoft"] as const;
export const PRODUCTS = ["LinkedIn", "LinkedIn Recruiter", "Outlook"] as const;
/** "out of date": the app flags an account that is no longer up to date. */
export const CONNECTION_STATES = ["connected", "not connected", "stopped", "out of date"] as const;
export const CONNECTION_EVENT_KINDS = ["connected", "stopped", "test passed", "test failed"] as const;
export const TEST_EVENT_KINDS = ["test passed", "test failed"] as const;
export const CRM_KINDS = ["consultant", "past candidate"] as const;
export const CHAT_AUTHORS = ["member", "app"] as const;
export const CHAT_STARTS = ["home", "panel"] as const;
export const CHAT_RESULT_KINDS = ["people", "draft", "figure"] as const;
export const CHART_TYPES = ["number", "funnel", "bar", "line", "table"] as const;
export const REVIEW_KINDS = ["weekly", "team"] as const;
export const REVIEW_SCOPES = ["me", "team", "all teams"] as const;
export const NOTE_SUBJECTS = ["person", "client", "thread"] as const;
export const CONTACT_SCOPES = ["firm", "team"] as const;
export const ALERT_KINDS = ["reply", "new people", "account stopped", "mention", "follow-up due", "remind"] as const;
export const ONBOARDING_STATUSES = ["done", "skipped", "open"] as const;
export const SEARCH_JOB_STATUSES = ["queued", "running", "done", "failed"] as const;

/** Roles: a partner is a member with extra rights. */
export const ROLES = ["member", "partner"] as const;
export const roleSchema = z.enum(ROLES);
/** The four partner-only action groups; every other action is open to a member and a partner. */
export const PARTNER_PERMISSIONS = [
  "lead-team-review",
  "edit-team",
  "manage-rules-of-contact",
  "see-team-accounts"
] as const;
export const permissionSchema = z.enum(PARTNER_PERMISSIONS);

/** The fixed words of the app (one form each). */
export const WORDS = {
  notSaved: "Not saved. Try again.",
  sample: "sample",
  dryRun: "dry run",
  soon: "soon",
  noAccess: "no access",
  thirdPlace: "Ask the client for a third place",
  notStated: "not stated, to check",
  /** Dry-run line; {time} is HH:MM in the person's time zone. */
  dryRunLine: "Not sent: dry run. Would go from your LinkedIn at {time}"
} as const;
