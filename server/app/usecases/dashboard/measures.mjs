/* The measures a tile can show: which splits each takes, the chart Moonshine proposes and why.
   The words come from the contract (DASH_MEASURES, DASH_SPLITS); this file adds the rules. */

import { DASH_MEASURES } from "../../../../src/contracts/screens/api-dashboard.mjs";

/**
 * measure -> { splits (null = no split allowed), proposedSplit, proposedChart, why }
 * @type {Record<string, { splits: (string | null)[], proposedSplit: string | null, proposedChart: string, why: string }>}
 */
export const MEASURE_RULES = {
  "Replies per need": {
    splits: ["need", "Member"],
    proposedSplit: "need",
    proposedChart: "bar",
    why: "One count per need: bars show the order and the gap at a glance."
  },
  "People per stage": {
    splits: ["stage", "need", "Member"],
    proposedSplit: "stage",
    proposedChart: "funnel",
    why: "The stages follow each other: a funnel shows where people stop."
  },
  "Waiting for a team decision": {
    splits: [null, "need", "Member"],
    proposedSplit: null,
    proposedChart: "number",
    why: "One count the review brings to 0: a number reads fastest."
  },
  "Candidate interviews this week": {
    splits: ["Member", null],
    proposedSplit: "Member",
    proposedChart: "bar",
    why: "One count per member read against the same weekly target: bars show the order and the gap."
  },
  "Messages sent this week": {
    splits: ["Member", null],
    proposedSplit: "Member",
    proposedChart: "bar",
    why: "One count per member: bars compare them at a glance."
  },
  "Reply rate": {
    splits: [null],
    proposedSplit: null,
    proposedChart: "number",
    why: "One share read against the 13% floor: a number with its floor says it all."
  },
  "Message credits left": {
    splits: [null],
    proposedSplit: null,
    proposedChart: "number",
    why: "One amount left against the seats: a number with its total."
  }
};

if (DASH_MEASURES.some(m => !MEASURE_RULES[m]) || Object.keys(MEASURE_RULES).length !== DASH_MEASURES.length) {
  throw new Error("measures.mjs: MEASURE_RULES must hold exactly the measures of DASH_MEASURES");
}

/** True when the measure takes this split (null = no split).
    @param {string} measure @param {string | null | undefined} split */
export const splitAllowed = (measure, split) => Boolean(MEASURE_RULES[measure]?.splits.includes(split ?? null));

/** The catalogue as dash-a-build serves it. */
export const measureOptions = () =>
  DASH_MEASURES.map(measure => {
    const r = MEASURE_RULES[measure];
    return {
      measure,
      splits: r.splits.filter(s => s !== null),
      proposedSplit: r.proposedSplit,
      proposedChart: r.proposedChart,
      why: r.why
    };
  });
