/* J27: as J11 (6 decisions wait for the team), plus: Saskia's LinkedIn Recruiter line stopped
   (the one stopped account in the partner's team, Harbour; the Home read counts that team only), and Ruben the one member under the day's pace: his weekly target is 5
   interviews with none this week; every other identity has a target of 0, so nobody else is under. */

/** @import { Moment } from "../builders/time.mjs" */
import { journeyBase } from "./common.mjs";
import { teamPipeline } from "./J11.mjs";
import { LENA, RUBEN, JORIS, SASKIA, HELENE } from "../builders/identities.mjs";

export const build = (/** @type {Moment} */ now) => [
  ...journeyBase(now, {
    [LENA]: { preference: { interviews: 0 } },
    [RUBEN]: { preference: { interviews: 5 } },
    [JORIS]: { preference: { interviews: 0 } },
    [SASKIA]: { preference: { interviews: 0 }, connections: { "LinkedIn Recruiter": "stopped" } },
    [HELENE]: { preference: { interviews: 0 } }
  }),
  ...teamPipeline(now)
];
