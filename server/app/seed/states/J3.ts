/* J3: J1's state plus the Hollisant campaign that took the 12 people, owned by Lena (Team Harbour), with
   its first run. `inject(now)` gives the ONE run of 6 new invented people the twin injects during
   the test (it is NOT loaded with the state: the journey asserts the run arrives). */

import type { Moment } from "../builders/time.ts";
import { journeyBase } from "./common.ts";
import { eliaJudged, ELIA_NEED, judgedRows } from "../builders/judged.ts";
import { campaign, campaignPeople, campaignRun } from "../builders/campaigns.ts";
import { castPeople, invented, personRows } from "../builders/people.ts";
import { daysAgo, plusMinutes } from "../builders/time.ts";
import { LENA, TEAM_IDS } from "../builders/identities.ts";

export const CAMPAIGN = "camp-hollisant";

export function eliaCampaign(now: Moment) {
  const at = daysAgo(now, 1);
  return [
    ...campaign({
      id: CAMPAIGN,
      needId: ELIA_NEED,
      teamId: TEAM_IDS["Team Harbour"],
      ownerMemberId: LENA,
      createdAt: at
    }),
    ...campaignPeople(
      CAMPAIGN,
      castPeople().map(p => p.id),
      at
    ),
    campaignRun({
      id: `${CAMPAIGN}-run-1`,
      campaignId: CAMPAIGN,
      at,
      peopleFound: 12,
      newPeople: 12,
      asked: "Contract & Claim Manager, Belgium",
      missed: null
    })
  ];
}

export const build = (now: Moment) => [...journeyBase(now), ...eliaJudged(now), ...eliaCampaign(now)];

const NEW = [
  ["Jonas", "Velderhoek"],
  ["Amélie", "Duvancourt"],
  ["Ruth", "Kesselbeek"],
  ["Matthias", "Ornelaan"],
  ["Selin", "Akbarova-Peeters"],
  ["Gilles", "Tamerlin"]
];

/** The run the twin injects in J3: 6 new invented people, judged, taken into the campaign. */
export function inject(now: Date, { runId = `${CAMPAIGN}-run-2`, people = NEW } = {}) {
  const at = plusMinutes(now, 0);
  const persons = people.map(([firstName, lastName], i) =>
    invented({
      id: `${runId}-person-${i + 1}`,
      firstName,
      lastName,
      headline: "Contract Manager, infrastructure",
      company: "Invented Fennimoor NV",
      title: "Contract Manager",
      fetchedAt: at
    })
  );
  return [
    ...personRows(persons),
    ...judgedRows(now, ELIA_NEED, persons, { topScore: 70 }),
    ...campaignPeople(
      CAMPAIGN,
      persons.map(p => p.id),
      at
    ),
    campaignRun({
      id: runId,
      campaignId: CAMPAIGN,
      at,
      peopleFound: persons.length,
      newPeople: persons.length,
      asked: "Contract & Claim Manager, Belgium"
    })
  ];
}
