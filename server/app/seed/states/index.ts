/* The named states: 'base', and one per part of the app a test or the test twin loads. */

import * as base from "./base.ts";
import * as J6 from "./J6.ts";
import * as J7 from "./J7.ts";
import * as J12 from "./J12.ts";
import * as J13 from "./J13.ts";

const MODULES = { base, J6, J7, J12, J13 };

export const STATES = Object.fromEntries(Object.entries(MODULES).map(([k, m]) => [k, m.build]));
export const STATE_NAMES = Object.keys(STATES);
