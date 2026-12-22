/* Action update-client (outside the shared ACTIONS list, see the handoff): a partner edits a client of
   their own unit: name, who decides, on or off the list. An absent key leaves the field unchanged. */

/** @import { TeamArgs, TeamLaneInput } from "../types.ts" */
import { change, refuse } from "./write.mjs";
import { clientOfMyUnit } from "./scope.mjs";

/** @type {["name" | "decider" | "ownClient", string][]} */
const FIELDS = [
  ["name", "name"],
  ["decider", "decider"],
  ["ownClient", "own_client"]
];

/** @param {TeamArgs<TeamLaneInput<"update-client">>} args */
export async function updateClient({ tx, me, input }) {
  const c = await clientOfMyUnit(tx, me, input.clientId);
  if (input.name !== undefined && input.name.trim().toLowerCase() !== c.name.toLowerCase()) {
    const dup = await tx.query("select id from client where unit = $1 and lower(name) = lower($2) and id <> $3", [
      c.unit,
      input.name.trim(),
      c.id
    ]);
    if (dup.rows.length) throw refuse("conflict", "This client is already on the list.", "name");
  }
  const changes = [];
  for (const [field, column] of FIELDS) {
    if (input[field] === undefined) continue;
    const after = field === "name" ? (input.name ?? "").trim() : input[field];
    if (after === c[field]) continue;
    await tx.query(`update client set ${column} = $2 where id = $1`, [c.id, after]);
    changes.push(change("client", c.id, field, c[field], after));
  }
  return { changes, undoId: null, touched: [] };
}
