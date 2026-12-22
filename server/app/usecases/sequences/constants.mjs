/* Every constant of the sequences part, once, with where it comes from. Numbers shared with other parts
   are imported, never retyped. */

import { DEFAULT_SEQUENCE } from "../settings/constants.mjs";
import { DEFAULT_CASE_WITH_NEED, SAID_NO_MONTHS, WRITE_STEP } from "../outreach/constants.mjs";
import { productName } from "../../../settings/load.mjs";

export { DEFAULT_SEQUENCE, DEFAULT_CASE_WITH_NEED, SAID_NO_MONTHS, WRITE_STEP };

export const TIME_ZONE = "Europe/Brussels";

export const TICK_SECRET_HEADER = "x-app-tick-secret";
export const TICK_SECRET_VAR = "APP_TICK_SECRET";

/** The channels LinkedIn's 3 to 28 day rule binds (FIELD-FACTS A: "LinkedIn allows 3 to 28"). */
export const LINKEDIN_CHANNELS = Object.freeze(["LinkedIn", "InMail"]);

/** Days of the "Coming days" strip of Follow-ups due (drawing outreach, followups: 5 days). */
export const COMING_DAYS = 5;
/** A sent follow-up stays on Follow-ups due this many hours (same window as outreach-send). */
export const SENT_SHOWN_HOURS = 24;

/** Ids derived from the natural key, so a repeated tick or send writes the same row once. */
export const IDS = Object.freeze({
  sequence: (/** @type {string} */ needId) => `seq-${needId}`,
  step: (/** @type {string} */ sequenceId, /** @type {number} */ number) => `${sequenceId}-step-${number}`,
  enrolment: (/** @type {string} */ sequenceId, /** @type {string} */ personId) => `${sequenceId}-enr-${personId}`,
  followUp: (/** @type {string} */ enrolmentId, /** @type {number} */ step) => `fu-${enrolmentId}-${step}`,
  alert: (/** @type {string} */ enrolmentId, /** @type {number} */ step) => `alert-fu-${enrolmentId}-${step}`
});

export const SAY = Object.freeze({
  noText: (/** @type {number} */ n) => `Step ${n} has no text. Fix it to publish.`,
  noSteps: "Add a step to publish.",
  linkedInDays: (/** @type {number} */ n, /** @type {number} */ days) =>
    `Step ${n} waits ${days} days; LinkedIn allows ${DEFAULT_SEQUENCE.minDays} to ${DEFAULT_SEQUENCE.maxDays}. Fix it to publish.`,
  stopsWhen: "Stops when the person replies",
  notYours: "This sequence is not one of yours",
  stepGap: (/** @type {number} */ max) => `Add the steps in order: the next step is ${max + 1}`,
  noSequence: "Name the sequence: ?id=<sequence id>",
  firstSignIn: "finish your first sign-in: you have no team yet",
  noAccess: `no access: you are not in the ${productName()} group`,
  tickUnset: `The tick is not configured: the environment variable ${TICK_SECRET_VAR} is not set`,
  tickRefused: `The tick needs the header ${TICK_SECRET_HEADER} with the shared secret`
});
