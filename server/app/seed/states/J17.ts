/* J17: the first sign-in. Saskia Delmotte is a member of Team Harbour added by the partner and
   "Pending, not signed in yet", as J12.5 leaves her: her member row and membership exist, her three
   onboarding steps are open, she has no preference and no connected account. No need yet. */

import type { Moment } from "../builders/time.ts";
import { journeyBase } from "./common.ts";
import { castClients } from "../builders/judged.ts";
import { SASKIA } from "../builders/identities.ts";

export const build = (now: Moment) => [
  ...journeyBase(now, { [SASKIA]: { onboarding: "open", preference: false, connections: false } }),
  ...castClients()
];
