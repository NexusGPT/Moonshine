/* J20: J1's state, the Hollisant campaign of Lena, and ONE run today at 08:30 Brussels (07:30 UTC) that
   found 5 new invented people, judged and taken into the campaign, waiting for review. */

/** @import { Moment } from "../builders/time.mjs" */
import { journeyBase } from "./common.mjs";
import { eliaJudged } from "../builders/judged.mjs";
import { eliaCampaign, inject } from "./J3.mjs";
import { todayAt } from "../builders/time.mjs";

const FIVE = [
  ["Hanne", "Doorselaere"],
  ["Quentin", "Malvoisin"],
  ["Lies", "Ottergem"],
  ["Rayan", "Belkacemi-Wouters"],
  ["Fien", "Moerzeke"]
];

export const build = (/** @type {Moment} */ now) => {
  const runAt = new Date(todayAt(now, "07:30"));
  return [
    ...journeyBase(now),
    ...eliaJudged(now),
    ...eliaCampaign(now),
    ...inject(runAt, { runId: "camp-hollisant-run-0830", people: FIVE })
  ];
};
