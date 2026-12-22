/* J21: Lena's pipeline for the Hollisant need (two profiles at most). Three people with no move for 7 days
   or more: Mathéo (Interview, ready for the interview today), Pieter-Jan (Contacted), Casper
   (Replied); Silvan already Presented, so Mathéo would be the second; Inès moved 2 days ago and waits
   in an earlier stage (Contacted), the refused third. All kept by Lena. */

/** @import { Moment } from "../builders/time.mjs" */
import { journeyBase } from "./common.mjs";
import { eliaJudged, ELIA_NEED, keep, pipelineRow } from "../builders/judged.mjs";
import { P } from "../builders/people.mjs";
import { plusMinutes } from "../builders/time.mjs";

export const build = (/** @type {Moment} */ now) => [
  ...journeyBase(now),
  ...eliaJudged(now, { pipeline: false }),
  keep(now, ELIA_NEED, P.pieterJan, undefined, 58),
  keep(now, ELIA_NEED, P.casper, undefined, 57),
  keep(now, ELIA_NEED, P.silvan, undefined, 56),
  pipelineRow(now, {
    needId: ELIA_NEED,
    personId: P.matheo,
    stage: "Interview",
    daysInStage: 8,
    interviewAt: plusMinutes(now, 60)
  }),
  pipelineRow(now, { needId: ELIA_NEED, personId: P.pieterJan, stage: "Contacted", daysInStage: 9 }),
  pipelineRow(now, { needId: ELIA_NEED, personId: P.casper, stage: "Replied", daysInStage: 10 }),
  pipelineRow(now, { needId: ELIA_NEED, personId: P.silvan, stage: "Presented", daysInStage: 3 }),
  pipelineRow(now, { needId: ELIA_NEED, personId: P.ines, stage: "Contacted", daysInStage: 2 })
];
