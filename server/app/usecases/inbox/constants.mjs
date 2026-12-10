import { productName } from "../../../settings/load.mjs";
/* Every number and fixed word of the Inbox part, with its source. */

/** Signed choice 6: Senior from 10 years of experience, Medior from 5, else Junior. */
export const SENIOR_FROM_YEARS = 10;
export const MEDIOR_FROM_YEARS = 5;

/** Signed choice 7 defaults: the warning after 3 messages with no answer; a "no" blocks for 6 months.
    A partner can change both (question 1 of the handoff: the record that stores the change). */
export const DEFAULT_LIMITS = Object.freeze({ silenceCount: 3, noBlockMonths: 6 });

/** J13.2 refusal word, then who took it. */
export const TAKEN_BY_COLLEAGUE = "A colleague took it a moment ago.";
export const NOT_YOURS_THREAD = `This conversation belongs to a colleague's account; ${productName()} shows you only your own accounts.`;

/** The source mark of an incoming message on a thread with no source of its own. */
export const REPLY_SOURCE = "reply";
