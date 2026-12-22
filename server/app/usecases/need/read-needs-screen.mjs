/* Screen `needs`: the need cards of one scope, in ONE statement.
   In: caller member id, scope `me` (own needs) · `team` (own, the owner is in the caller's team, or the caller runs
   its campaign) · `all` (every need of the firm). Out: the payload of needsReadSchema; newest need first. */

/** @import { Database, Rows } from "../../db/database.mjs" */
/** @import { Payload } from "../types.ts" */
/** @import { NeedHeadRow } from "./derive.mjs" */
/** @typedef {Payload<typeof import("../../../../src/contracts/screens/api-need.mjs").needsReadSchema>} Data */
import { NEED_FROM, NEED_HEAD_COLUMNS, IN_TEAM_SCOPE, COUNTS } from "./sql-fragments.mjs";
import { needHeadOf, stageCountsOf } from "./derive.mjs";

export const NEEDS_SQL = `select ${NEED_HEAD_COLUMNS}, ${COUNTS("n")}
  from ${NEED_FROM}
  where $2 = 'all' or n.owner_member_id = $1 or ($2 = 'team' and ${IN_TEAM_SCOPE})
  order by n.created_at desc, n.id`;

/** @param {{ db: Database, memberId: string, scope: Data["scope"] }} args */
export async function readNeedsScreen({ db, memberId, scope }) {
  /** @type {Rows<NeedHeadRow & Pick<Data["needs"][number], "owners" | "found" | "kept" | "campaign"> & { stageCounts: { [stage: string]: number } }>} */
  const { rows } = await db.query(NEEDS_SQL, [memberId, scope]);
  return {
    scope,
    needs: rows.map(r => {
      const h = needHeadOf(r);
      return {
        id: h.id,
        title: h.title,
        client: h.client,
        unit: h.unit,
        teamName: h.teamName,
        status: h.status,
        deadline: h.deadline,
        owners: r.owners,
        mine: r.ownerMemberId === memberId,
        found: r.found,
        kept: r.kept,
        stageCounts: stageCountsOf(r.stageCounts),
        campaign: r.campaign ?? null,
        createdAt: h.createdAt,
        sample: h.sample
      };
    })
  };
}
