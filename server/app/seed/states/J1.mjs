/* J1 (also the ground of J2 and J23): Lena on a fresh twin, no need yet; the clients of C7 exist so
   the hard rule can set Zoë aside when the search returns the 12 people of C2/C3. */

/** @import { Moment } from "../builders/time.mjs" */
import { journeyBase } from "./common.mjs";
import { castClients } from "../builders/judged.mjs";

export const build = (/** @type {Moment} */ now) => [...journeyBase(now), ...castClients()];
