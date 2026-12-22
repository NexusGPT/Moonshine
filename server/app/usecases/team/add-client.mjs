/* Action add-client: a partner adds a client to the list of their own unit (signed choice 4). A client
   of that unit with the same name that was removed (ownClient false) comes back with the new
   values; one still on the list is refused. */

/** @import { TeamArgs, ActionInput } from "../types.ts" */
/** @import { Rows } from "../../db/database.mjs" */
import { insertRecord, newId, change, refuse } from "./write.mjs";
import { myUnit, OWN_UNIT_ONLY } from "./scope.mjs";

/** @param {TeamArgs<ActionInput<"add-client">>} args */
export async function addClient({ tx, me, input }) {
  const unit = myUnit(me);
  if (input.unit !== unit) throw refuse("forbidden", OWN_UNIT_ONLY, "unit");
  const name = input.name.trim();
  /** @type {Rows<{ id: string, decider: string | null, ownClient: boolean }>} */
  const { rows } = await tx.query(
    "select id, decider, own_client from client where unit = $1 and lower(name) = lower($2) order by id limit 1 for update",
    [unit, name]
  );
  const old = rows[0];
  if (old && old.ownClient) throw refuse("conflict", "This client is already on the list.", "name");
  if (old) {
    await tx.query("update client set own_client = $2, decider = $3 where id = $1", [
      old.id,
      input.ownClient,
      input.decider
    ]);
    return {
      changes: [
        change("client", old.id, "ownClient", false, input.ownClient),
        change("client", old.id, "decider", old.decider, input.decider)
      ],
      undoId: null,
      touched: [],
      created: { clientId: old.id }
    };
  }
  const c = await insertRecord(tx, "client", {
    id: newId("client"),
    name,
    unit,
    decider: input.decider,
    earlierPlacements: 0,
    ownClient: input.ownClient,
    sample: false
  });
  return {
    changes: [change("client", c.id, "name", null, c.name)],
    undoId: null,
    touched: [],
    created: { clientId: c.id }
  };
}
