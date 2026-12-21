/* The 29 named states: 'base', one per journey (J1 to J27) and 'demo' (base plus a living firm). */

import * as base from "./base.mjs";
import * as J1 from "./J1.mjs";
import * as J2 from "./J2.mjs";
import * as J3 from "./J3.mjs";
import * as J4 from "./J4.mjs";
import * as J5 from "./J5.mjs";
import * as J6 from "./J6.mjs";
import * as J7 from "./J7.mjs";
import * as J8 from "./J8.mjs";
import * as J9 from "./J9.mjs";
import * as J10 from "./J10.mjs";
import * as J11 from "./J11.mjs";
import * as J12 from "./J12.mjs";
import * as J13 from "./J13.mjs";
import * as J14 from "./J14.mjs";
import * as J15 from "./J15.mjs";
import * as J16 from "./J16.mjs";
import * as J17 from "./J17.mjs";
import * as J18 from "./J18.mjs";
import * as J19 from "./J19.mjs";
import * as J20 from "./J20.mjs";
import * as J21 from "./J21.mjs";
import * as J22 from "./J22.mjs";
import * as J23 from "./J23.mjs";
import * as J24 from "./J24.mjs";
import * as J25 from "./J25.mjs";
import * as J26 from "./J26.mjs";
import * as J27 from "./J27.mjs";
import * as demo from "./demo.mjs";

const MODULES = {
  base,
  J1,
  J2,
  J3,
  J4,
  J5,
  J6,
  J7,
  J8,
  J9,
  J10,
  J11,
  J12,
  J13,
  J14,
  J15,
  J16,
  J17,
  J18,
  J19,
  J20,
  J21,
  J22,
  J23,
  J24,
  J25,
  J26,
  J27,
  demo
};

export const STATES = Object.fromEntries(Object.entries(MODULES).map(([k, m]) => [k, m.build]));
export const STATE_NAMES = Object.keys(STATES);
