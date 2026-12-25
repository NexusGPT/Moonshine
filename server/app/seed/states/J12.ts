/* J12: the partner Hélène (Team Harbour), Ruben, Team Delta and the identities' industries: the team screen's state. */

import type { Moment } from "../builders/time.ts";
import { journeyBase } from "./common.ts";
import { industries } from "../builders/identities.ts";

export const build = (now: Moment) => [...journeyBase(now), ...industries()];
