/* Action remove-client: a partner takes a client off the list of their own unit. The row is never
   deleted: ownClient turns false, so the hard rule stops setting its people aside; add-client or
   update-client turns it back (the owner's standing rule: a removal is a state change that can be undone). */

/** @import { TeamArgs, ActionInput } from "../types.ts" */
import { change, refuse } from "./write.mjs";
import { clientOfMyUnit } from "./scope.mjs";

/** @param {TeamArgs<ActionInput<"remove-client">>} args */
export async function removeClient({ tx, me, input }) {
  const c = await clientOfMyUnit(tx, me, input.clientId);
  if (!c.ownClient) throw refuse("conflict", "This client is already off the list.", "clientId");
  await tx.query("update client set own_client = false where id = $1", [c.id]);
  return { changes: [change("client", c.id, "ownClient", true, false)], undoId: c.id, touched: [] };
}
