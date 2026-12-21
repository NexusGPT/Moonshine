// The constants of the ranking and the hard rules. Each value lives here and nowhere else.
import { LEVELS } from "../../../../src/contracts/index.mjs";

/** A calibrated weight replaces it. */
export const LEVEL_WEIGHTS = Object.freeze({ Critical: 4, Important: 2, Minor: 1, Ignored: 0 });

/** The level a factor takes when the need has no factor-level row for it yet (before any calibration). */
export const UNSET_FACTOR_LEVEL = "Important";

/** The top of a factor mark (factor marks run 0 to 4, docs/CONTRACT.md "AI tasks"). */
export const FACTOR_MARK_MAX = 4;

/** A profile is "thin" when this many criteria or more are marked `not stated`. */
export const THIN_PROFILE_NOT_STATED = 2;

/** A notice stated on the profile is long when it is MORE than this many weeks. */
export const LONG_NOTICE_WEEKS = 8;

/** Weeks in one month, to read a notice stated in months (52 weeks / 12 months). */
export const WEEKS_PER_MONTH = 52 / 12;

/** Legal forms dropped from the END of a company name before two names are compared. */
export const LEGAL_FORMS = Object.freeze([
  "nv",
  "sa",
  "bv",
  "bvba",
  "srl",
  "sprl",
  "scrl",
  "cvba",
  "cv",
  "vzw",
  "asbl",
  "sas",
  "sarl",
  "gmbh",
  "ltd",
  "llc",
  "inc",
  "plc",
  "se"
]);

/** The rule ids written to `ruled-out.rule`, in the order they are checked. */
export const RULES = Object.freeze({ atClient: "works-at-client", mustHave: "must-have-contradicted" });

/** The words shown for a rule (journey J16.1) and for a warning mark (test plan J22). */
export const RULE_REASONS = Object.freeze({
  atClient: "Works at a client of the agency",
  mustHave: "A must-have is contradicted by the profile"
});
export const WARNING_KINDS = Object.freeze({
  colleagueMessage: "colleague-message-this-month",
  longNotice: "long-notice"
});
export const WARNING_TEXTS = Object.freeze({
  colleagueMessage: "A colleague wrote this calendar month",
  longNotice: "Long notice stated on the profile: {weeks} weeks"
});

// Every level of the contract has a weight, and no other word does.
const weighted = Object.keys(LEVEL_WEIGHTS);
if (weighted.length !== LEVELS.length || !LEVELS.every(l => weighted.includes(l))) {
  throw new Error(`LEVEL_WEIGHTS must cover exactly the levels ${LEVELS.join(", ")}`);
}
if (!LEVELS.includes(UNSET_FACTOR_LEVEL)) throw new Error(`UNSET_FACTOR_LEVEL must be one of ${LEVELS.join(", ")}`);
