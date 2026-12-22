/* J25: J1's state and one draft in Outreach for Mathéo written before the save (the journey saves a
   new signature and a weekly target of 6; the next draft must carry the saved signature). */

import type { Moment } from "../builders/time.ts";
import { journeyBase } from "./common.ts";
import { eliaJudged, ELIA_NEED } from "../builders/judged.ts";
import { draft } from "../builders/outreach.ts";
import { P } from "../builders/people.ts";

export const build = (now: Moment) => [
  ...journeyBase(now),
  ...eliaJudged(now),
  draft({
    id: "draft-matheo",
    personId: P.matheo,
    needId: ELIA_NEED,
    text: "Hello Mathéo,\n\nI am a Business Manager and I am looking for a Contract & Claim Manager for a client in energy.\n\nLena Marivaux, Business Manager"
  })
];
