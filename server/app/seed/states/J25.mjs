/* J25: J1's state and one draft in Outreach for Mathéo written before the save (the journey saves a
   new signature and a weekly target of 6; the next draft must carry the saved signature). */

/** @import { Moment } from "../builders/time.mjs" */
import { journeyBase } from "./common.mjs";
import { eliaJudged, ELIA_NEED } from "../builders/judged.mjs";
import { draft } from "../builders/outreach.mjs";
import { P } from "../builders/people.mjs";

export const build = (/** @type {Moment} */ now) => [
  ...journeyBase(now),
  ...eliaJudged(now),
  draft({
    id: "draft-matheo",
    personId: P.matheo,
    needId: ELIA_NEED,
    text: "Hello Mathéo,\n\nI am a Business Manager and I am looking for a Contract & Claim Manager for a client in energy.\n\nLena Marivaux, Business Manager"
  })
];
