/* J6: Lena with her accounts not connected (LinkedIn, LinkedIn Recruiter, Outlook; the contract
   has no Sales Navigator product, see the handoff). CRM is the sample of base. */

import type { Moment } from "../builders/time.ts";
import { journeyBase } from "./common.ts";
import { castClients } from "../builders/judged.ts";
import { LENA } from "../builders/identities.ts";

export const build = (now: Moment) => [
  ...journeyBase(now, { [LENA]: { connections: "not connected" } }),
  ...castClients()
];
