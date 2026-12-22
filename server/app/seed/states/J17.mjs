/* J17: the first sign-in. Saskia Delmotte is a member of Team Harbour added by the partner and
   "Pending, not signed in yet", as J12.5 leaves her: her member row and membership exist, her three
   onboarding steps are open, she has no preference and no connected account. No need yet. */

/** @import { Moment } from "../builders/time.mjs" */
import { journeyBase } from "./common.mjs";
import { castClients } from "../builders/judged.mjs";
import { SASKIA } from "../builders/identities.mjs";

export const build = (/** @type {Moment} */ now) => [
  ...journeyBase(now, { [SASKIA]: { onboarding: "open", preference: false, connections: false } }),
  ...castClients()
];
