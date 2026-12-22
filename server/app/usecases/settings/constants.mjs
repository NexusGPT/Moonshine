/* Every constant of the settings part, once, with where it comes from. */

import { ALERT_KINDS } from "../../../../src/contracts/index.mjs";

/** The person's time zone. */
export const DEFAULT_TIME_ZONE = "Europe/Brussels";

/** The signature editor shows "n of 150 characters" (drawing settings, FIELD-FACTS section F). */
export const SIGNATURE_MAX = 150;

/** Default sequence line of the drawing: follow-up after 7 days (signed choice 8, records.mjs sequence),
    a member picks 3 to 28 (FIELD-FACTS, drawing settings). */
export const DEFAULT_SEQUENCE = Object.freeze({ delayDays: 7, minDays: 3, maxDays: 28 });

/** Kinds that reach the person at once, even in quiet hours (drawing settings-alerts: "A stopped account
    still tells you at once"). */
export const AT_ONCE_KINDS = Object.freeze(["account stopped"]);

/** The window a first switch-off of "Alerts at night" proposes (drawing settings-alerts, state quiet). */
export const DEFAULT_QUIET_HOURS = Object.freeze({ from: "19:00", to: "08:00" });

/** The preference of a person with no row yet ("the defaults at first sign-in", DATA-MAP preference).
    Weekly target 5 interviews: CONTRACT.md shared number interviews-this-week. Sending hours, language,
    alerts all on and no quiet hours: the seed's defaults (server/app/seed/builders/org.mjs). */
export const DEFAULT_PREFERENCE = Object.freeze({
  signature: "",
  language: "en",
  sendingHours: Object.freeze({ from: "09:00", to: "18:00" }),
  weeklyTargets: Object.freeze({ interviews: 5 }),
  alerts: Object.freeze(Object.fromEntries(ALERT_KINDS.map(k => [k, true]))),
  quietHours: null
});

/** The fields a save may change (the input of action save-preference), in screen order.
    @type {readonly ("signature" | "language" | "sendingHours" | "weeklyTargets" | "alerts" | "quietHours")[]} */
export const PREFERENCE_FIELDS = Object.freeze([
  "signature",
  "language",
  "sendingHours",
  "weeklyTargets",
  "alerts",
  "quietHours"
]);

/** The three first sign-in steps (onboarding-step.step). */
export const ONBOARDING_STEPS = Object.freeze([1, 2, 3]);

/** The screens whose read changes, per record (envelopes.mjs ACTIONS). */
export const PREFERENCE_SCREENS = Object.freeze(["settings", "settings-alerts"]);
export const ONBOARDING_SCREENS = Object.freeze(["onboarding", "home"]);
