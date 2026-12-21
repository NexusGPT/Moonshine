/* Routes: add a pending member to the partner's team (J12.5), with either role; withdraw a pending invitation, remove a
   member and change a member's role (usecases/team/withdraw-invitation.mjs, remove-member.mjs, change-role.mjs). */
import { actionRoute } from "./_action.mjs";
import { addMember } from "../../usecases/team/add-member.mjs";
import { withdrawInvitation } from "../../usecases/team/withdraw-invitation.mjs";
import { removeMember } from "../../usecases/team/remove-member.mjs";
import { changeRole } from "../../usecases/team/change-role.mjs";

export const routes = [
  actionRoute("add-member", addMember),
  actionRoute("withdraw-invitation", withdrawInvitation),
  actionRoute("remove-member", removeMember),
  actionRoute("change-role", changeRole)
];
