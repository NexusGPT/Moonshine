/* Action create-team (J12.10): a partner creates a team under an existing entity, with a partner or none.
   Entities are read only (signed choices 2 and 4: set once by the seed): an unknown entity is refused,
   never created. No membership is written: the partner keeps their own team; the new team has 0 members. */

/** @import { TeamArgs, ActionInput } from "../types.ts" */
import { insertRecord, newId, change, refuse } from "./write.mjs";
import { productName } from "../../../settings/load.mjs";

/** @param {TeamArgs<ActionInput<"create-team">>} args */
export async function createTeam({ tx, input }) {
  const entity = await tx.query("select id from entity where id = $1", [input.entityId]);
  if (!entity.rows.length)
    throw refuse("not-found", `This entity is not in ${productName()}. Entities are set once at setup.`, "entityId");
  if (input.partnerId !== null) {
    const p = await tx.query("select id from member where id = $1", [input.partnerId]);
    if (!p.rows.length) throw refuse("not-found", `This partner is not in ${productName()}.`, "partnerId");
  }
  const name = input.name.trim();
  const dup = await tx.query("select id from team where lower(name) = lower($1)", [name]);
  if (dup.rows.length) throw refuse("conflict", "A team with this name exists.", "name");
  const team = await insertRecord(tx, "team", {
    id: newId("team"),
    name,
    entityId: input.entityId,
    partnerId: input.partnerId,
    sample: false
  });
  return {
    changes: [change("team", team.id, "name", null, team.name)],
    undoId: null,
    touched: [],
    created: { teamId: team.id }
  };
}
