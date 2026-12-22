/* Action move-membership (J12.3): a partner moves a member of their team to another team (or role) from an
   effective date. A new membership row is written; the old one stays (a history; the identity part
   reads the latest row on or before today). Signed choice 3: figures count in the new team from that
   date, and every need stays with its owner (nothing else is written). */

/** @import { TeamArgs, ActionInput } from "../types.ts" */
/** @import { Rows } from "../../db/database.mjs" */
import { memberOfMyTeam } from "./scope.mjs";
import { insertRecord, newId, change, refuse } from "./write.mjs";
import { productName } from "../../../settings/load.mjs";

/** @param {TeamArgs<ActionInput<"move-membership">>} args */
export async function moveMembership({ tx, me, input }) {
  const b = await memberOfMyTeam(tx, me, input.memberId);
  const team = (await tx.query("select id, name from team where id = $1", [input.teamId])).rows[0];
  if (!team) throw refuse("not-found", `This team is not in ${productName()}.`, "teamId");
  /** @type {Rows<{ d: string }>} */
  const day = await tx.query("select to_char(current_date, 'YYYY-MM-DD') as d");
  const today = day.rows[0].d;
  if (input.effectiveFrom < today) throw refuse("refused", "A move starts today or later.", "effectiveFrom");
  if (input.teamId === b.teamId && input.role === b.role)
    throw refuse("refused", "This member is already in this team with this role.", "teamId");
  const same = await tx.query("select id from membership where member_id = $1 and effective_from = $2", [
    b.id,
    input.effectiveFrom
  ]);
  if (same.rows.length)
    throw refuse("conflict", "A move from this date is already set for this member.", "effectiveFrom");
  const row = await insertRecord(tx, "membership", {
    id: newId("mem"),
    memberId: b.id,
    teamId: input.teamId,
    role: input.role,
    effectiveFrom: input.effectiveFrom,
    sample: false
  });
  return {
    changes: [
      change("membership", row.id, "teamId", b.teamId, row.teamId),
      change("membership", row.id, "role", b.role, row.role),
      change("membership", row.id, "effectiveFrom", null, row.effectiveFrom)
    ],
    undoId: null,
    touched: [b.id]
  };
}
