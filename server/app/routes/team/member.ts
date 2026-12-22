/* Routes: add a pending member to the partner's team (J12.5), with either role; withdraw a pending invitation, remove a
   member and change a member's role (usecases/team/withdraw-invitation.ts, remove-member.ts, change-role.ts). */
import { actionRoute } from "./_action.ts";
import { addMember } from "../../usecases/team/add-member.ts";
import { withdrawInvitation } from "../../usecases/team/withdraw-invitation.ts";
import { removeMember } from "../../usecases/team/remove-member.ts";
import { changeRole } from "../../usecases/team/change-role.ts";

export const routes = [
  actionRoute("add-member", addMember),
  actionRoute("withdraw-invitation", withdrawInvitation),
  actionRoute("remove-member", removeMember),
  actionRoute("change-role", changeRole)
];
