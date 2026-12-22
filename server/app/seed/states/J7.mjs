/* J7: Lena's LinkedIn Recruiter line stopped today at 09:12 Brussels (08:12 UTC), reason
   "credentials", with its alert; Ruben's Recruiter line is out of date, so the filter "Needs
   sign-in" still lists one account after Lena repairs hers. */

/** @import { Moment } from "../builders/time.mjs" */
import { row } from "../rows.mjs";
import { journeyBase } from "./common.mjs";
import { castClients } from "../builders/judged.mjs";
import { connectionId } from "../builders/connections.mjs";
import { todayAt } from "../builders/time.mjs";
import { LENA, RUBEN } from "../builders/identities.mjs";

export const stoppedRecruiter = { "LinkedIn Recruiter": "stopped" };

export const accountAlert = (/** @type {Moment} */ now, /** @type {string} */ memberId) =>
  row("alert", {
    id: `alert-${memberId}-account`,
    memberId,
    kind: "account stopped",
    target: { record: "connection", id: connectionId(memberId, "rec") },
    read: false,
    at: todayAt(now, "08:12"),
    sample: true
  });

export const build = (/** @type {Moment} */ now) => [
  ...journeyBase(now, {
    [LENA]: { connections: stoppedRecruiter },
    [RUBEN]: { connections: { "LinkedIn Recruiter": "out of date" } }
  }),
  ...castClients(),
  accountAlert(now, LENA)
];
