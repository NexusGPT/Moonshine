/* Campaigns of the test states: a campaign with its owner, the people it took and its runs. */

import { row } from "../rows.mjs";

export function campaign({
  id,
  needId,
  teamId,
  ownerMemberId,
  createdAt,
  schedule = "Weekdays at 07:00",
  state = "running",
  poolFirst = false
}) {
  return [
    row("campaign", { id, needId, teamId, schedule, state, poolFirst, createdAt, sample: true }),
    row("campaign-member", {
      id: `${id}-member-${ownerMemberId}`,
      campaignId: id,
      memberId: ownerMemberId,
      isOwner: true,
      sample: true
    })
  ];
}

export const campaignPeople = (campaignId, personIds, at, sourceKind = "campaign search") =>
  personIds.map(personId =>
    row("campaign-person", { id: `${campaignId}-p-${personId}`, campaignId, personId, sourceKind, at, sample: true })
  );

export const campaignRun = ({ id, campaignId, at, peopleFound, newPeople, asked = null, missed = null }) =>
  row("campaign-run", { id, campaignId, at, peopleFound, newPeople, asked, missed, failureReason: null, sample: true });
