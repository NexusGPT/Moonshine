/* Action withdraw-invitation (hardening, 9 December 2026): a team lead withdraws a pending invitation of their own team.
   Input { memberId }: a pending member row (identity_kind PENDING_KIND) whose membership in force is in the caller's
   team. Its code is deleted (identity/invitations.mjs deleteInvitationCode): from now on it no longer works. The row
   is closed (identity_kind REMOVED_KIND, identity "withdrawn:<member id>"), so the e-mail can be invited again and the
   row has no membership in force (usecases/team/sql-parts.mjs INFORCE_CTE). A recruiter is refused by the action's
   own role check (partner); a team lead of another team by memberOfMyTeam (403). Not pending: 409. */

/** @import { TeamArgs, TeamLaneInput } from "../types.ts" */
import { change, refuse } from "./write.mjs";
import { memberOfMyTeam } from "./scope.mjs";
import { PENDING_KIND, REMOVED_KIND, deleteInvitationCode } from "../../identity/invitations.mjs";

export const NOT_PENDING = "This person has already signed up: remove them instead.";

/** @param {TeamArgs<TeamLaneInput<"withdraw-invitation">>} args */
export async function withdrawInvitation({ tx, me, input }) {
  const b = await memberOfMyTeam(tx, me, input.memberId);
  const row = (
    await tx.query("select identity as key_value, identity_kind from member where id = $1 for update", [b.id])
  ).rows[0];
  if (row.identityKind !== PENDING_KIND) throw refuse("conflict", NOT_PENDING, "memberId");
  await deleteInvitationCode(tx, row.keyValue);
  await tx.query("update member set identity = $1, identity_kind = $2 where id = $3", [
    `withdrawn:${b.id}`,
    REMOVED_KIND,
    b.id
  ]);
  return { changes: [change("member", b.id, "invitation", "pending", "withdrawn")], undoId: null, touched: [b.id] };
}
