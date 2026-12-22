/* J7: Lena's LinkedIn Recruiter line stopped today at 09:12 Brussels (08:12 UTC), reason
   "credentials", with its alert; Ruben's Recruiter line is out of date, so the filter "Needs
   sign-in" still lists one account after Lena repairs hers. */

import type { Moment } from "../builders/time.ts";
import { row } from "../rows.ts";
import { journeyBase } from "./common.ts";
import { castClients } from "../builders/judged.ts";
import { connectionId } from "../builders/connections.ts";
import { todayAt } from "../builders/time.ts";
import { LENA, RUBEN } from "../builders/identities.ts";

export const stoppedRecruiter = { "LinkedIn Recruiter": "stopped" };

export const accountAlert = (now: Moment, memberId: string) =>
  row("alert", {
    id: `alert-${memberId}-account`,
    memberId,
    kind: "account stopped",
    target: { record: "connection", id: connectionId(memberId, "rec") },
    read: false,
    at: todayAt(now, "08:12"),
    sample: true
  });

export const build = (now: Moment) => [
  ...journeyBase(now, {
    [LENA]: { connections: stoppedRecruiter },
    [RUBEN]: { connections: { "LinkedIn Recruiter": "out of date" } }
  }),
  ...castClients(),
  accountAlert(now, LENA)
];
