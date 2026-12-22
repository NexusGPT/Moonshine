/* J6: Lena with her accounts not connected (LinkedIn, LinkedIn Recruiter, Outlook; the contract
   has no Sales Navigator product, see the handoff). CRM is the sample of base. */

/** @import { Moment } from "../builders/time.mjs" */
import { journeyBase } from "./common.mjs";
import { castClients } from "../builders/judged.mjs";
import { LENA } from "../builders/identities.mjs";

export const build = (/** @type {Moment} */ now) => [
  ...journeyBase(now, { [LENA]: { connections: "not connected" } }),
  ...castClients()
];
