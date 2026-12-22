/* Every constant of the outreach part, once. */

import { WORDS } from "../../../../src/contracts/index.mjs";

/** The person's time zone for the dry-run line. Preference has no zone field yet: every test member is in Brussels. */
export const TIME_ZONE = "Europe/Brussels";
/** Signed choice 7: a person who said no is not written to for this many months. */
export const SAID_NO_MONTHS = 6;
/** Field facts (outreach drawing): 25 people at most per send. */
export const PER_SEND_MAX = 25;
/** A sent draft stays on the review screen for this many hours after its dry-run message. */
export const SENT_SHOWN_HOURS = 24;
/** The AI step that writes a draft (ai-steps/write-message/). */
export const WRITE_STEP = "write-message";
/** The template case a draft for a need gets when the member picked none. */
export const DEFAULT_CASE_WITH_NEED = "specific mission";
/** The stages in which a kept person still shows in Outreach. */
export const OUTREACH_STAGES = ["Sourced", "Contacted", "Replied"];

/** @type {Record<string, string>} */
export const LANGUAGE_NAMES = { en: "English", fr: "French", nl: "Dutch" };
export const STEP_LABELS = [
  { number: 1, label: "first message", day: 1 },
  { number: 2, label: "day 3", day: 3 },
  { number: 3, label: "day 7", day: 7 }
];

export const SAY = {
  colleague: "a colleague wrote this calendar month",
  doNotContact: (/** @type {string} */ reason) => `Do not contact: ${reason}`,
  saidNo: (/** @type {string} */ day) => `Said no on ${day}: no message for ${SAID_NO_MONTHS} months`,
  connectFirst: "Connect your LinkedIn first",
  expired: "Your LinkedIn connection has expired. Sign in again.",
  liveOff: "Not sent: every send is a dry run. Live sends are off until the installation switches them on",
  confirmNotYours: "Not sent: the confirm must come from the person who clicked",
  approveFirst: "Not sent: approve the draft first",
  alreadySent: "This draft was already sent",
  creditsLeft: (/** @type {number} */ n) => `${n} message credits left.`,
  perSend: `${PER_SEND_MAX} at most per send`,
  onlyLinkedIn: "Not sent: Outreach sends LinkedIn messages only for now",
  needYours: "This need is not one of yours",
  noDraft: "No draft of yours with this id",
  dryRunLine: WORDS.dryRunLine
};

/** SQL: a timestamptz as ISO UTC with Z, inside json_build_object (the db layer converts top-level columns only). */
export const ISO = (/** @type {string} */ x) => `to_char(${x} at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')`;
