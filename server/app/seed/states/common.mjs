/* The ground of every journey state: base without its sample need, plus the test identities.
   The sample need of 'base' is left out so a journey sees Lena's Hollisant need only (J1 starts with no
   need; J19 starts a new need from the past one). */

/** @import { Moment } from "../builders/time.mjs" */
import { baseCommon } from "./base.mjs";
import { identities } from "../builders/identities.mjs";

export const journeyBase = (/** @type {Moment} */ now, per = {}) => [...baseCommon(now), ...identities(now, per)];
