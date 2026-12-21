// Moonshine contracts: the shared building blocks and the closed word lists.
// Plain ES module so the server (Node 20, no build step) and the UI (Vite) import the same file.
// Types: generated declarations next to this file (base.d.mts) and the derived types in types.ts.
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
/** @type {z.ZodType<JsonValue>} */
export const jsonValueSchema = z.lazy(() =>
  z.union([
    z.string(),
    z.number(),
    z.boolean(),
    z.null(),
    z.array(jsonValueSchema),
    z.record(z.string(), jsonValueSchema)
  ])
);
/** @typedef {string | number | boolean | null | JsonValue[] | { [key: string]: JsonValue }} JsonValue */

// ---- Closed word lists (one form each; docs/CONTRACT.md "Words") ----

/** Moonshine's seven pipeline stages, in board order (signed choice 12). */
export const STAGES = /** @type {const} */ ([
  "Sourced",
  "Contacted",
  "Replied",
  "Interview",
  "In the CRM",
  "Presented",
  "Accepted"
]);
export const stageSchema = z.enum(STAGES);

export const NEED_STATUSES = /** @type {const} */ (["open", "paused", "won", "lost"]);
export const CRITERION_PRIORITIES = /** @type {const} */ (["must-have", "nice-to-have"]);
/**
 * The status of one criterion for one person (the mark), in this order (docs/ai-tasks/task-shapes.md).
 * met: the profile states it (line required) · likely: not stated outright, one line makes it probable
 * (line required) · not met: the profile states the contrary (line required) · not stated: nothing on it (line null).
 */
export const MARKS = /** @type {const} */ (["met", "likely", "not met", "not stated"]);
/** The 8 factors, in this order. */
export const FACTORS = /** @type {const} */ ([
  "experience",
  "studies",
  "languages",
  "location",
  "certifications",
  "sector",
  "seniority",
  "availability"
]);
export const factorSchema = z.enum(FACTORS);
/** stated: the client's text says it · assumed: the task proposes it · added: a member typed it (never a task). */
export const CRITERION_ORIGINS = /** @type {const} */ (["stated", "assumed", "added"]);
/** The four levels of a factor. */
export const LEVELS = /** @type {const} */ (["Critical", "Important", "Minor", "Ignored"]);
export const LEVEL_SETTERS = /** @type {const} */ (["model", "member"]);
export const PAIR_PICKS = /** @type {const} */ (["a", "b", "unsure"]);
export const DECISION_KINDS = /** @type {const} */ (["keep", "skip"]);
export const TEAM_DECISION_OUTCOMES = /** @type {const} */ (["keep", "skip", "ask a third place"]);
export const CAMPAIGN_STATES = /** @type {const} */ (["running", "paused"]);
/** Where a person or a thread came from. One person can carry several. */
export const SOURCE_KINDS = /** @type {const} */ ([
  "campaign search",
  "proactive email",
  "website form",
  "LinkedIn inbound",
  "LinkedIn job post",
  "CRM",
  "reply"
]);
export const APPLICATION_SOURCES = /** @type {const} */ (["website form", "LinkedIn job post"]);
/** Senior from 10 years of experience, Medior from 5, else Junior (signed choice 6). */
export const SENIORITIES = /** @type {const} */ (["Senior", "Medior", "Junior"]);
export const CHANNELS = /** @type {const} */ (["LinkedIn", "InMail", "email"]);
export const THREAD_STATUSES = /** @type {const} */ (["open", "waiting", "closed", "refused"]);
/** The send mode of an outgoing message. Every send is a dry run unless the installation turns live sends on. */
export const SEND_MODES = /** @type {const} */ (["dry run", "live"]);
export const sendModeSchema = z.enum(SEND_MODES);
export const DRAFT_STATUSES = /** @type {const} */ (["draft", "approved", "sent"]);
export const TEMPLATE_CASES = /** @type {const} */ (["specific mission", "young graduate", "open to work", "general"]);
export const LANGUAGES = /** @type {const} */ (["nl", "en", "fr"]);
export const SEQUENCE_STATUSES = /** @type {const} */ (["draft", "published", "paused"]);
export const ENROLMENT_STOPS = /** @type {const} */ (["replied", "refused", "done"]);
export const PROVIDERS = /** @type {const} */ (["linkedin", "microsoft"]);
export const PRODUCTS = /** @type {const} */ (["LinkedIn", "LinkedIn Recruiter", "Outlook"]);
/** "out of date": the app flags an account that is no longer up to date. */
export const CONNECTION_STATES = /** @type {const} */ (["connected", "not connected", "stopped", "out of date"]);
export const CONNECTION_EVENT_KINDS = /** @type {const} */ (["connected", "stopped", "test passed", "test failed"]);
export const TEST_EVENT_KINDS = /** @type {const} */ (["test passed", "test failed"]);
export const CRM_KINDS = /** @type {const} */ (["consultant", "past candidate"]);
export const CHAT_AUTHORS = /** @type {const} */ (["member", "app"]);
export const CHAT_STARTS = /** @type {const} */ (["home", "panel"]);
export const CHAT_RESULT_KINDS = /** @type {const} */ (["people", "draft", "figure"]);
export const CHART_TYPES = /** @type {const} */ (["number", "funnel", "bar", "line", "table"]);
export const REVIEW_KINDS = /** @type {const} */ (["weekly", "team"]);
export const REVIEW_SCOPES = /** @type {const} */ (["me", "team", "all teams"]);
export const NOTE_SUBJECTS = /** @type {const} */ (["person", "client", "thread"]);
export const CONTACT_SCOPES = /** @type {const} */ (["firm", "team"]);
export const ALERT_KINDS = /** @type {const} */ ([
  "reply",
  "new people",
  "account stopped",
  "mention",
  "follow-up due",
  "remind"
]);
export const ONBOARDING_STATUSES = /** @type {const} */ (["done", "skipped", "open"]);
export const SEARCH_JOB_STATUSES = /** @type {const} */ (["queued", "running", "done", "failed"]);

/** Roles: a partner is a member with extra rights. */
export const ROLES = /** @type {const} */ (["member", "partner"]);
export const roleSchema = z.enum(ROLES);
/** The four partner-only action groups; every other action is open to a member and a partner. */
export const PARTNER_PERMISSIONS = /** @type {const} */ ([
  "lead-team-review",
  "edit-team",
  "manage-rules-of-contact",
  "see-team-accounts"
]);
export const permissionSchema = z.enum(PARTNER_PERMISSIONS);

/** The fixed words of the app (one form each). */
export const WORDS = /** @type {const} */ ({
  notSaved: "Not saved. Try again.",
  sample: "sample",
  dryRun: "dry run",
  soon: "soon",
  noAccess: "no access",
  thirdPlace: "Ask the client for a third place",
  notStated: "not stated, to check",
  /** Dry-run line; {time} is HH:MM in the person's time zone. */
  dryRunLine: "Not sent: dry run. Would go from your LinkedIn at {time}"
});
