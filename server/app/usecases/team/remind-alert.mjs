/* Action remind-alert (J12.6, J27.3): a partner reminds a member of their team. Writes exactly ONE alert of
   kind remind for that member; its target names the partner who sent it (Home shows who). */

/** @import { TeamArgs, ActionInput } from "../types.ts" */
import { memberOfMyTeam } from "./scope.mjs";
import { insertRecord, newId, change, refuse } from "./write.mjs";

export const REMIND_KIND = "remind";

/** @param {TeamArgs<ActionInput<"remind-alert">>} args */
export async function remindAlert({ tx, me, input, at }) {
  if (input.kind !== REMIND_KIND) throw refuse("invalid", "A reminder is an alert of kind remind.", "kind");
  const b = await memberOfMyTeam(tx, me, input.memberId);
  const alert = await insertRecord(tx, "alert", {
    id: newId("alert"),
    memberId: b.id,
    kind: REMIND_KIND,
    target: { record: "member", id: me.member.id },
    read: false,
    at,
    sample: false
  });
  return {
    changes: [change("alert", alert.id, "at", null, alert.at)],
    undoId: null,
    touched: [b.id],
    events: [{ to: b.id, event: { event: "alert.raised", payload: { alertId: alert.id, kind: REMIND_KIND } } }]
  };
}
