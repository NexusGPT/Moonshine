/* Use case: remove one tile of the caller's own dashboard (tile menu, "Remove the tile").
   In: { db, me, input: { tileId } }. Out: { id, changes, notify }. Refusals: not-found, forbidden
   (a tile the caller did not add). One transaction. */

/** @import { Database, Queryable } from "../../db/database.mjs" */
/** @import { Me, ActionInput } from "../types.ts" */
/** @import { Rows } from "../../db/database.mjs" */
/** @import { TileRow } from "./save-dashboard-tile.mjs" */
import { refuse, change } from "./action-error.mjs";

/** @param {{ db: Database, me: Me, input: ActionInput<"remove-dashboard-tile"> }} args */
export async function removeDashboardTile({ db, me, input }) {
  return db.transaction(async (/** @type {Queryable} */ tx) => {
    /** @type {Rows<Pick<TileRow, "id" | "owner" | "measure">>} */
    const { rows } = await tx.query("select id, owner, measure from dashboard_tile where id = $1 for update", [
      input.tileId
    ]);
    const old = rows[0];
    if (!old) refuse("not-found", "This tile no longer exists.", "tileId");
    if (old.owner?.kind !== "member" || old.owner.memberId !== me.member.id)
      refuse("forbidden", "Only the person who added this tile can remove it.", "tileId");
    await tx.query("delete from dashboard_tile where id = $1", [old.id]);
    return {
      id: old.id,
      changes: [change("dashboard-tile", old.id, "measure", old.measure, null)],
      notify: [me.member.id]
    };
  });
}
