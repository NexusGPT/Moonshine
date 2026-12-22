/* Campaigns of the test states: a campaign with its owner, the people it took and its runs. */

import { row } from "../rows.mjs";

/** @param {{ id: string, needId: string | null, teamId: string, ownerMemberId: string, createdAt: string, schedule?: string, state?: string, poolFirst?: boolean }} args */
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

export const campaignPeople = (
  /** @type {string} */ campaignId,
  /** @type {string[]} */ personIds,
  /** @type {string} */ at,
  sourceKind = "campaign search"
) =>
  personIds.map(personId =>
    row("campaign-person", { id: `${campaignId}-p-${personId}`, campaignId, personId, sourceKind, at, sample: true })
  );

/** @param {{ id: string, campaignId: string, at: string, peopleFound: number, newPeople: number, asked?: string | null, missed?: string | null }} args */
export const campaignRun = ({ id, campaignId, at, peopleFound, newPeople, asked = null, missed = null }) =>
  row("campaign-run", { id, campaignId, at, peopleFound, newPeople, asked, missed, failureReason: null, sample: true });
