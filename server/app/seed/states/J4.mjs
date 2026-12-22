/* J4 (and J5, J8, J10, J13, J14, J19, J26): J1's state. Lena owns the Hollisant need with its 12 judged
   people; Mathéo and Inès are Kept and stand under Sourced; Zoë is ruled out; Lucien is skipped.
   Lena's interviews this week: 0 of 5 (J5). CRM is the sample of base (C6). */

/** @import { Moment } from "../builders/time.mjs" */
import { journeyBase } from "./common.mjs";
import { eliaJudged } from "../builders/judged.mjs";

export const build = (/** @type {Moment} */ now) => [...journeyBase(now), ...eliaJudged(now)];
