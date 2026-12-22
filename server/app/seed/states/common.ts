/* The ground of every journey state: base without its sample need, plus the test identities.
   The sample need of 'base' is left out so a journey sees Lena's Hollisant need only (J1 starts with no
   need; J19 starts a new need from the past one). */

import type { Moment } from "../builders/time.ts";
import { baseCommon } from "./base.ts";
import { identities } from "../builders/identities.ts";

export const journeyBase = (now: Moment, per = {}) => [...baseCommon(now), ...identities(now, per)];
