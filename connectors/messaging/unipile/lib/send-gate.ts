/* The live-send switch: every send is a dry run until APP_LIVE_SENDS, read at call time, is exactly "on". */

import { LIVE_SWITCH_ON, LIVE_SWITCH_VAR } from "./constants.ts";

/** True only for the exact value "on". */
export const liveSendsOn = (env = process.env) => env[LIVE_SWITCH_VAR] === LIVE_SWITCH_ON;
