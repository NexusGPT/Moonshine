/* Action remove-member (hardening, 9 December 2026): a team lead removes a person who signed up, from their own team.
   Input { memberId }: a member row bound to an account (identity_kind IDENTITY_KIND) whose membership in force is in the
   caller's team. The row is closed (identity_kind REMOVED_KIND; the identity, the name and every record that names the
   member stay), so no session finds a person for it any more (identity/person-query.ts) and it has no membership in
   force. After the commit (afterCommit, routes/team/_action.ts) the sign-in connector's endAccount, which ends the account's
   sessions at once and deletes the account (its password): the person's sign-in is refused, and the e-mail can be
   invited again (a new member row). The last administrator of the installation cannot be removed (409), nor the last team
   lead of a team (409).
   A recruiter is refused by the action's own role check (partner); a team lead of another team by memberOfMyTeam. */

import type { TeamArgs, TeamLaneInput } from "../types.ts";
import type { Rows } from "../../db/database.ts";
import { change, refuse } from "./write.ts";
import { keepsLead, memberOfMyTeam } from "./scope.ts";
import { IDENTITY_KIND } from "../../db/index.ts";
import { PENDING_KIND, REMOVED_KIND } from "../../identity/invitations.ts";
import { endAccount } from "../../identity/team-access.ts";
import { productName } from "../../../settings/load.ts";

export const LAST_ADMINISTRATOR = "The last administrator of this installation cannot be removed.";
/** The answer (503) when the member row is closed but the sign-in did not end the sessions: the team lead asks again. */
export const SESSIONS_NOT_ENDED = "The member is removed, but their open sessions could not be ended: try again.";
export const STILL_PENDING = "This person has not signed up yet: withdraw the invitation instead.";

export async function removeMember({ tx, me, input }: TeamArgs<TeamLaneInput<"remove-member">>) {
  const b = await memberOfMyTeam(tx, me, input.memberId);
  const found: Rows<{ keyValue: string; identityKind: string }> = await tx.query(
    "select identity as key_value, identity_kind from member where id = $1 for update",
    [b.id]
  );
  const row = found.rows[0];
  if (row.identityKind === PENDING_KIND) throw refuse("conflict", STILL_PENDING, "memberId");
  /* Asked again after the step after the commit failed (the row is closed, the sessions were not ended): only that step again. */
  if (row.identityKind === REMOVED_KIND && !String(row.keyValue).startsWith("withdrawn:")) {
    return {
      changes: [],
      undoId: null,
      touched: [b.id],
      afterCommit: () => endAccount(row.keyValue),
      afterCommitFailed: SESSIONS_NOT_ENDED
    };
  }
  if (row.identityKind !== IDENTITY_KIND)
    throw refuse("not-found", `This member is not in ${productName()}.`, "memberId");
  /* The administrators of the installation: the accounts of the sign-in library (step 0008) marked administrator. */
  const admins: Rows<{ meAdmin: boolean; admins: number }> = await tx.query(
    `select coalesce((select administrator from "user" where id = $1), false) as me_admin,
            (select count(*)::int from "user" u where u.administrator
               and not exists (select 1 from member x where x.identity = u.id and x.identity_kind = $2)) as admins`,
    [row.keyValue, REMOVED_KIND]
  );
  const admin = admins.rows[0];
  if (admin.meAdmin && admin.admins <= 1) throw refuse("conflict", LAST_ADMINISTRATOR, "memberId");
  await keepsLead(tx, b, "memberId");
  await tx.query("update member set identity_kind = $1 where id = $2", [REMOVED_KIND, b.id]);
  return {
    changes: [change("member", b.id, "access", "member", "removed")],
    undoId: null,
    touched: [b.id],
    afterCommit: () => endAccount(row.keyValue),
    afterCommitFailed: SESSIONS_NOT_ENDED
  };
}
