/* Use case: save one tile of the caller's own dashboard ("Add to dashboard", or a change in Edit).
   In: { db, me, input: { tileId | null, measure, split, chart, position }, now }.
   tileId null: a new tile owned by the caller. A tileId: that tile, only when the caller owns it.
   Out: { id, changes, notify }. Refusals: invalid (measure or split outside the catalogue),
   not-found (unknown tile), forbidden (another person's or a team's tile). One transaction. */

/** @import { Database, Queryable } from "../../db/database.mjs" */
/** @import { Me, ActionInput } from "../types.ts" */
/** @import { Rows } from "../../db/database.mjs" */
/** The columns read of a dashboard_tile row (owner is the json { kind: "member", memberId } or { kind: "team", teamId }).
    @typedef {{ id: string, owner: { kind?: string, memberId?: string, teamId?: string }, measure: string, split: string | null, chart: string, position: number }} TileRow */
import { randomUUID } from "node:crypto";
import { dashMeasureSchema } from "../../../../src/contracts/screens/api-dashboard.mjs";
import { splitAllowed } from "./measures.mjs";
import { refuse, change } from "./action-error.mjs";
import { productName } from "../../../settings/load.mjs";

/** @param {{ db: Database, me: Me, input: ActionInput<"save-dashboard-tile"> }} args */
export async function saveDashboardTile({ db, me, input }) {
  if (!dashMeasureSchema.safeParse(input.measure).success)
    refuse("invalid", `"${input.measure}" is not a measure ${productName()} can show.`, "measure");
  if (!splitAllowed(input.measure, input.split))
    refuse("invalid", `"${input.measure}" cannot be split by ${input.split ?? "nothing"}.`, "split");
  return db.transaction(async (/** @type {Queryable} */ tx) => {
    if (input.tileId === null) {
      const id = `tile-${randomUUID()}`;
      await tx.query(
        "insert into dashboard_tile (id, owner, measure, split, chart, position, sample) values ($1, $2, $3, $4, $5, $6, false)",
        [
          id,
          JSON.stringify({ kind: "member", memberId: me.member.id }),
          input.measure,
          input.split,
          input.chart,
          input.position
        ]
      );
      return {
        id,
        changes: [
          change("dashboard-tile", id, "measure", null, input.measure),
          change("dashboard-tile", id, "split", null, input.split),
          change("dashboard-tile", id, "chart", null, input.chart),
          change("dashboard-tile", id, "position", null, input.position)
        ],
        notify: [me.member.id]
      };
    }
    /** @type {Rows<TileRow>} */
    const { rows } = await tx.query(
      "select id, owner, measure, split, chart, position from dashboard_tile where id = $1 for update",
      [input.tileId]
    );
    const old = rows[0];
    if (!old) refuse("not-found", "This tile no longer exists.", "tileId");
    if (old.owner?.kind !== "member" || old.owner.memberId !== me.member.id)
      refuse("forbidden", "Only the person who added this tile can change it.", "tileId");
    await tx.query("update dashboard_tile set measure = $2, split = $3, chart = $4, position = $5 where id = $1", [
      old.id,
      input.measure,
      input.split,
      input.chart,
      input.position
    ]);
    /** @type {("measure" | "split" | "chart" | "position")[]} */
    const fields = ["measure", "split", "chart", "position"];
    const changes = fields
      .filter(f => old[f] !== input[f])
      .map(f => change("dashboard-tile", old.id, f, old[f], input[f]));
    return { id: old.id, changes, notify: [me.member.id] };
  });
}
