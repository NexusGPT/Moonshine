/* POST pause-campaign / resume-campaign { campaignId }: only the campaign's members (or its team's partner) may
   change it (signed choice 9). Already in that state: no change, no row written. */

/** @import { Queryable } from "../../db/database.mjs" */
import { editableCampaign } from "./campaign-access.mjs";

/** @param {Queryable} tx @param {{ memberId: string, input: { campaignId: string }, state: string }} args */
export async function setCampaignState(tx, { memberId, input, state }) {
  const c = await editableCampaign(tx, memberId, input.campaignId);
  if (c.state === state) return { changes: [] };
  await tx.query("update campaign set state = $2 where id = $1", [c.id, state]);
  return { changes: [{ record: "campaign", id: c.id, field: "state", before: c.state, after: state }] };
}
