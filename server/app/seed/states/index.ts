/* The 29 named states: 'base', one per journey (J1 to J27) and 'demo' (base plus a living firm). */

import * as base from "./base.ts";
import * as J1 from "./J1.ts";
import * as J2 from "./J2.ts";
import * as J3 from "./J3.ts";
import * as J4 from "./J4.ts";
import * as J5 from "./J5.ts";
import * as J6 from "./J6.ts";
import * as J7 from "./J7.ts";
import * as J8 from "./J8.ts";
import * as J9 from "./J9.ts";
import * as J10 from "./J10.ts";
import * as J11 from "./J11.ts";
import * as J12 from "./J12.ts";
import * as J13 from "./J13.ts";
import * as J14 from "./J14.ts";
import * as J15 from "./J15.ts";
import * as J16 from "./J16.ts";
import * as J17 from "./J17.ts";
import * as J18 from "./J18.ts";
import * as J19 from "./J19.ts";
import * as J20 from "./J20.ts";
import * as J21 from "./J21.ts";
import * as J22 from "./J22.ts";
import * as J23 from "./J23.ts";
import * as J24 from "./J24.ts";
import * as J25 from "./J25.ts";
import * as J26 from "./J26.ts";
import * as J27 from "./J27.ts";
import * as demo from "./demo.ts";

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
