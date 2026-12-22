/* Campaigns of the test states: a campaign with its owner, the people it took and its runs. */

import { row } from "../rows.ts";

export function campaign({
  id,
  needId,
  teamId,
  ownerMemberId,
  createdAt,
  schedule = "Weekdays at 07:00",
  state = "running",
  poolFirst = false
}: {
  id: string;
  needId: string | null;
  teamId: string;
  ownerMemberId: string;
  createdAt: string;
  schedule?: string;
  state?: string;
  poolFirst?: boolean;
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

export const campaignPeople = (campaignId: string, personIds: string[], at: string, sourceKind = "campaign search") =>
  personIds.map(personId =>
    row("campaign-person", { id: `${campaignId}-p-${personId}`, campaignId, personId, sourceKind, at, sample: true })
  );

export const campaignRun = ({
  id,
  campaignId,
  at,
  peopleFound,
  newPeople,
  asked = null,
  missed = null
}: {
  id: string;
  campaignId: string;
  at: string;
  peopleFound: number;
  newPeople: number;
  asked?: string | null;
  missed?: string | null;
}) =>
  row("campaign-run", { id, campaignId, at, peopleFound, newPeople, asked, missed, failureReason: null, sample: true });
