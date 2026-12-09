/* Route: move a member to another team from an effective date (J12.3). */
import { actionRoute } from "./_action.mjs";
import { moveMembership } from "../../usecases/team/move-membership.mjs";

export const routes = [actionRoute("move-membership", moveMembership)];
